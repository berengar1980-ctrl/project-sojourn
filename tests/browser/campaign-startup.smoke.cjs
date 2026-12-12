'use strict';

/**
 * Optional Chromium smoke test (not part of npm test).
 * Run after installing Playwright's Chromium: node tests/browser/campaign-startup.smoke.cjs
 */
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const baseUrl = 'http://127.0.0.1:5187';
// Spawn Vite directly: killing npm would leave a child server running and hang CI.
const server = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5187', '--strictPort'],
  { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] }
);
let output = '';
for (const pipe of [server.stdout, server.stderr]) {
  pipe.on('data', (chunk) => {
    output += chunk.toString().slice(0, 10000);
  });
}

async function awaitServer() {
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw new Error('Vite exited: ' + output);
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch {
      // Vite has not opened its socket yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error('Vite did not start: ' + output);
}

async function stageSalvageArrival() {
  const { createGameController } = await import('/src/app/game-controller.ts');
  const { narrowsSector } = await import('/src/data/maps/narrows-sector.ts');
  const { createNavigationService } = await import('/src/systems/navigation/index.ts');
  const registry = await import('/src/systems/ships/ship-registry.ts');
  const { getShipDefinition, DEFAULT_PLAYER_SHIP_ID } = registry;
  const resume = await import('/src/app/game-controller-career-resume.ts');
  const { prepareControllerCareer } = resume;
  const { createPlayerProfile } = await import('/src/core/player-profile.ts');
  const root = globalThis.document.querySelector('#app');
  root.replaceChildren();
  const ship = getShipDefinition(DEFAULT_PLAYER_SHIP_ID);
  const initialNavigation = createNavigationService(
    narrowsSector,
    narrowsSector.startLocationId,
    ship.navigation.cruiseSpeed
  );
  const profile = createPlayerProfile({
    portraitId: 1,
    captainName: 'Testpilot',
    shipName: 'Bergungstest',
  });
  const initial = createGameController({
    root,
    ship,
    navigation: initialNavigation,
    playerProfile: profile,
    onReturnToMainMenu() {},
  });
  const snapshot = initial.careerSnapshot();
  initial.destroy();
  const prepared = prepareControllerCareer(snapshot);
  const { session } = prepared;
  const events = session.operations.salvageEvents;
  const event = events.playerVisible.find((entry) => entry.type === 'special-wreck');
  if (!event || !events.acceptForPlayer(event.id)) {
    throw new Error('Unable to accept special salvage mission in the test fixture');
  }
  const navigation = session.navigationWorld.navigation;
  const game = createGameController({
    root,
    ship,
    navigation,
    playerProfile: profile,
    restoredSession: session,
    onCareerContextReady: prepared.bindController,
    onReturnToMainMenu() {},
  });
  // Bypass long interstellar transit, not the actual campaign arrival/mount/tick path.
  const location = {
    id: event.id,
    name: event.title,
    kind: 'wreck',
    position: event.position,
    radius: 9,
    description: event.description,
    activities: { salvage: true },
    dangerLevel: 1,
  };
  if (
    !navigation.setWorld(
      { ...narrowsSector, locations: [...narrowsSector.locations, location] },
      event.id
    )
  ) {
    throw new Error('Unable to stage arrival at the salvage mission');
  }
  let frames = 0;
  function frame() {
    game.tick(1 / 60);
    if (globalThis.document.querySelector('.salvage-space-canvas')) frames += 1;
    if (frames < 180) globalThis.requestAnimationFrame(frame);
    else globalThis.document.body.dataset.salvageTestFrames = String(frames);
  }
  globalThis.requestAnimationFrame(frame);
  return event.id;
}

async function verifySalvageArrival(browser) {
  const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('crash', () => errors.push('Chromium renderer crashed'));
  try {
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.locator('.harrow-start').waitFor();
    const eventId = await page.evaluate(stageSalvageArrival);
    assert(eventId.startsWith('salvage-special-'));
    const canvas = page.locator('.salvage-space-canvas');
    await canvas.waitFor({ timeout: 60000 });
    await page.waitForFunction(
      () => globalThis.document.body.dataset.salvageTestFrames === '180',
      undefined,
      { timeout: 60000 }
    );
    assert(await canvas.evaluate((element) => element.width > 0 && element.height > 0));
    assert.deepEqual(errors, [], 'No browser crash or exception after salvage mission arrival');
    console.log('PASS browser: special wreck mission, campaign salvager, 180 frames');
  } catch (error) {
    console.error('Salvage browser errors:', errors);
    await page.screenshot({ path: 'career-browser-failure.png', fullPage: true }).catch(() => {});
    throw error;
  } finally {
    await page.close();
  }
}

async function setTestLighting(page, enabled, headlights = true) {
  await page.evaluate(
    async (preferences) => {
      const lighting = await import('/src/ui/space/detail-space-lighting.ts');
      lighting.setDetailLightingPreferences(0.18, preferences.headlights, preferences.enabled);
    },
    { enabled, headlights }
  );
}

async function stageKestrelArrival() {
  const { createGameController } = await import('/src/app/game-controller.ts');
  const { narrowsSector } = await import('/src/data/maps/narrows-sector.ts');
  const { createNavigationService } = await import('/src/systems/navigation/index.ts');
  const registry = await import('/src/systems/ships/ship-registry.ts');
  const { createPlayerProfile } = await import('/src/core/player-profile.ts');
  const root = globalThis.document.querySelector('#app');
  root.replaceChildren();
  const ship = registry.getShipDefinition(registry.DEFAULT_PLAYER_SHIP_ID);
  const navigation = createNavigationService(
    narrowsSector,
    narrowsSector.startLocationId,
    ship.navigation.cruiseSpeed
  );
  const game = createGameController({
    root,
    ship,
    navigation,
    playerProfile: createPlayerProfile({
      portraitId: 1,
      captainName: 'Testpilot',
      shipName: 'Kestreltest',
    }),
    onReturnToMainMenu() {},
  });
  const switcher = globalThis.document.querySelector('.ship-test-switcher__select');
  switcher.value = 'salvage-100m-player-03';
  switcher.dispatchEvent(new Event('change', { bubbles: true }));
  if (!navigation.setWorld(narrowsSector, 'kestrel-breaker')) {
    throw new Error('Unable to stage Kestrel Breaker arrival');
  }
  let frames = 0;
  function frame() {
    game.tick(1 / 60);
    if (globalThis.document.querySelector('.salvage-space-canvas')) {
      frames += 1;
      globalThis.document.body.dataset.kestrelFrames = String(frames);
    }
    globalThis.requestAnimationFrame(frame);
  }
  globalThis.requestAnimationFrame(frame);
}

async function verifyLightingFrames(page, headlights) {
  await setTestLighting(page, true, headlights);
  const start = await page.evaluate(() => Number(globalThis.document.body.dataset.kestrelFrames));
  const mode = headlights ? 'headlights' : 'ambient only';
  console.log('KESTREL: ' + mode + ' enabled');
  await page.waitForFunction(
    (previous) => Number(globalThis.document.body.dataset.kestrelFrames) >= previous + 120,
    start,
    { timeout: 60000 }
  );
  console.log('KESTREL: ' + mode + ', 120 frames');
}

async function verifyKestrelArrival(page, errors) {
  page.on('crash', () => errors.push('Chromium renderer crashed'));
  try {
    await page.setViewportSize({ width: 700, height: 824 });
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.locator('.harrow-start').waitFor();
    await setTestLighting(page, false);
    await page.evaluate(stageKestrelArrival);
    console.log('KESTREL: fresh career, developer switch, staged regular field arrival');
    const canvas = page.locator('.salvage-space-canvas');
    await canvas.waitFor({ timeout: 60000 });
    console.log('KESTREL: regular wreck field canvas mounted');
    await page.waitForFunction(
      () => Number(globalThis.document.body.dataset.kestrelFrames) >= 120,
      undefined,
      { timeout: 60000 }
    );
    assert(await canvas.evaluate((element) => element.width > 0 && element.height > 0));
    assert.deepEqual(errors, [], 'No browser crash or exception in regular salvage field');
    console.log('KESTREL: lighting off, 120 frames');
    await verifyLightingFrames(page, false);
    await verifyLightingFrames(page, true);
    assert(await canvas.evaluate((element) => element.width > 0 && element.height > 0));
    assert.deepEqual(errors, [], 'No browser crash or exception with detail lighting enabled');
    console.log('PASS browser: Kestrel Breaker, Salvager III, lighting off and on');
  } catch (error) {
    console.error('Kestrel browser errors:', errors);
    await page.screenshot({ path: 'career-browser-failure.png', fullPage: true }).catch(() => {});
    throw error;
  }
}

(async () => {
  let browser;
  try {
    await awaitServer();
    browser = await chromium.launch({
      headless: true,
      ...(process.env.SOJOURN_CHROME_CHANNEL ? { channel: 'chrome' } : {}),
      args: ['--disable-dev-shm-usage'],
    });
    const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.locator('.harrow-start__nav [data-action="campaign"]').waitFor();
    await page.locator('.harrow-start__nav [data-action="campaign"]').click();
    await page.locator('input[name="captainName"]').fill('Testkapitaen');
    await page.locator('input[name="shipName"]').fill('Integrationstest');
    assert(
      await page.locator('.character-editor__launch').isEnabled(),
      'Default skills should permit launching the campaign'
    );
    await page.locator('.character-editor__launch').click();
    await page.locator('.star-map-canvas').waitFor({ timeout: 60000 });
    await page.waitForTimeout(2500);
    const ui = await page.evaluate(() => ({
      exists: Boolean(globalThis.document.querySelector('.star-map-shell')),
      canvasWidth: globalThis.document.querySelector('.star-map-canvas')?.width ?? 0,
      canvasHeight: globalThis.document.querySelector('.star-map-canvas')?.height ?? 0,
    }));
    assert(ui.exists, 'A complete star map must mount after campaign initialization');
    assert(ui.canvasWidth > 0 && ui.canvasHeight > 0, 'The game must render into a sized canvas');
    assert.deepEqual(errors, [], 'No unhandled browser exceptions during campaign boot and ticks');
    console.log(
      'PASS browser: character editor, real campaign bootstrap, map canvas and running game loop'
    );
    await page.screenshot({ path: '/tmp/sojourn-campaign-startup.png', fullPage: true });
    await page.close();
    const kestrelPage = await browser.newPage({ viewport: { width: 700, height: 824 } });
    const kestrelErrors = [];
    kestrelPage.on('pageerror', (error) => kestrelErrors.push(error.message));
    await verifyKestrelArrival(kestrelPage, kestrelErrors);
    await kestrelPage.close();
    await verifySalvageArrival(browser);
  } finally {
    await browser?.close();
    server.kill('SIGTERM');
    server.stdout.destroy();
    server.stderr.destroy();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

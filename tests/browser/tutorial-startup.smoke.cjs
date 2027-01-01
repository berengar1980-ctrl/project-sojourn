'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function verifyStartSelection(browser, enabled) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.goto(process.env.SOJOURN_SMOKE_URL ?? 'http://127.0.0.1:5187');
    await page.getByText('Kampagnen', { exact: true }).click();
    const tutorial = page.getByRole('checkbox', { name: 'Tutorial-Kampagne aktivieren' });
    await tutorial.setChecked(enabled);
    await page.getByRole('button', { name: 'NEUES SPIEL →' }).click();
    await page.locator('.character-editor__launch').click();
    await page.locator('.star-map-canvas').waitFor({ timeout: 60000 });
    if (enabled) {
      await page.locator('.campaign-dialogue[open]').waitFor();
      const scene = page.locator('.campaign-dialogue');
      assert.equal(await scene.locator('img[alt="Voss"]').count(), 1);
      assert(
        (await scene.locator('.campaign-dialogue__narration').textContent()).includes('Zellentür')
      );
      assert.equal(await scene.evaluate((node) => node.scrollTop), 0);
      assert.equal(
        await scene.locator('.campaign-dialogue__body').evaluate((node) => node.scrollTop),
        0
      );
      // One local page advances, not the campaign; going back shows the opening sentence.
      await scene.getByRole('button', { name: 'Weiter', exact: true }).click();
      assert.equal(
        await scene
          .locator('.campaign-dialogue__progress')
          .textContent()
          .then((text) => text.split(' / ')[0]),
        '2'
      );
      await scene.getByRole('button', { name: 'Zurück', exact: true }).click();
      assert(
        (await scene.locator('.campaign-dialogue__narration').textContent()).includes('Zellentür')
      );
    } else {
      assert.equal(await page.locator('.campaign-dialogue[open]').count(), 0);
    }
    const title = await page.locator('.map-title strong').textContent();
    assert(title.includes(enabled ? 'Tutorial-System' : 'The Narrows'));
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

// Start Vite beforehand. Optional browser smoke verifies the production controller,
// not a separate demo or mock map.
async function run() {
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await verifyStartSelection(browser, true);
    await verifyStartSelection(browser, false);
    await page.goto(process.env.SOJOURN_SMOKE_URL ?? 'http://127.0.0.1:5187');
    await page.getByText('Tutorial-Kampagne', { exact: true }).click();
    await page.locator('.character-editor').waitFor({ timeout: 10000 });
    const result = await page.evaluate(async () => {
      const { tutorialScenario, mainScenario } =
        await import('/src/data/campaigns/campaign-scenarios.ts');
      const { createGameController } = await import('/src/app/game-controller.ts');
      const { createNavigationService } = await import('/src/systems/navigation/index.ts');
      const { createPlayerProfile } = await import('/src/core/player-profile.ts');
      const { getShipDefinition, DEFAULT_PLAYER_SHIP_ID } =
        await import('/src/systems/ships/ship-registry.ts');
      const { prepareControllerCareer } = await import('/src/app/game-controller-career-resume.ts');
      const { createCareerSaveStore } =
        await import('/src/systems/persistence/career-save-store.ts');
      const root = globalThis.document.querySelector('#app');
      const ship = getShipDefinition(DEFAULT_PLAYER_SHIP_ID);
      const profile = createPlayerProfile({
        portraitId: 1,
        captainName: 'Tutorialtest',
        shipName: 'Test',
      });
      const { world } = tutorialScenario;
      const navigation = createNavigationService(
        world,
        world.startLocationId,
        ship.navigation.cruiseSpeed
      );
      const makeOptions = (nav) => ({
        root,
        ship,
        navigation: nav,
        playerProfile: profile,
        scenario: tutorialScenario,
        onReturnToMainMenu() {},
      });
      const game = createGameController(makeOptions(navigation));
      for (let i = 0; i < 30; i++) game.tick(1 / 60);
      const saved = game.careerSnapshot();
      const tutorialStore = createCareerSaveStore(globalThis.localStorage, world.id);
      tutorialStore.save(saved);
      const mainAbsent = !createCareerSaveStore(
        globalThis.localStorage,
        mainScenario.world.id
      ).read().ok;
      game.destroy();
      const startup = prepareControllerCareer(tutorialStore.read().snapshot);
      if (startup.scenario.world.id !== world.id) throw new Error('Wrong restored scenario');
      const resumed = createGameController({
        ...makeOptions(startup.session.navigationWorld.navigation),
        restoredSession: startup.session,
        onCareerContextReady: startup.bindController,
      });
      for (let i = 0; i < 30; i++) resumed.tick(1 / 60);
      const restored = resumed.careerSnapshot();
      const before = saved.sections.player.player.credits;
      const after = restored.sections.player.player.credits;
      const worldId = restored.sections.npcs.worldId;
      const fieldIds = Object.keys(restored.sections.fields.fields);
      resumed.destroy();
      return {
        worldId,
        mainAbsent,
        before,
        after,
        fieldIds,
        npcs: restored.sections.npcs.npcs.length,
      };
    });
    assert.equal(result.worldId, 'tutorial-system');
    assert(result.mainAbsent);
    assert(result.npcs >= 8);
    assert.deepEqual(result.fieldIds.sort(), ['tutorial-belt-1', 'tutorial-belt-2']);
    assert.equal(result.before, result.after);
    assert.deepEqual(errors, []);
    console.log(
      'PASS browser: tutorial launch, real controller ticks and isolated save/reload',
      result
    );
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

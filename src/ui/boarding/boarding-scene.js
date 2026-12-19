/* global document, window, requestAnimationFrame, cancelAnimationFrame, console */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadSeparatedBoardingAssets } from './boarding-character-assets.js';
import { createBoardingWallKit, WALL_HEIGHT } from './boarding-wall-kit.js';
import { wallVisualLayout } from './boarding-wall-layout.js';
import {
  boardingHexBlocked,
  boardingInExtractionZone,
} from '../../systems/boarding/boarding-geometry';
import { boardingDeckPoint, insideBoardingDeck } from '../../core/boarding-deck-geometry';
import {
  boardingClips as clipNames,
  playBoardingClip,
  returnToBoardingIdle,
  setBoardingWeapon as weapon,
} from './boarding-animation.js';

const spacing = 2;
const radius = spacing / Math.sqrt(3);
const elevation = 1.1;
const directions = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];
const point = (hex) => {
  const { x, z } = boardingDeckPoint(hex);
  return new THREE.Vector3(x, 0, z);
};
const key = ({ q, r }) => q + ',' + r;
const distance = (a, b) =>
  Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r));
const baseUrl = import.meta.env.BASE_URL + 'boarding/sojourn_boarding_infantry_v49_poses.glb';

export function createBoardingScene(onHex, onIdle) {
  const host = document.createElement('div');
  host.className = 'boarding-scene';
  const toolbar = document.createElement('div');
  toolbar.className = 'boarding-scene-toolbar';
  const status = document.createElement('span');
  status.textContent = 'Infanteriemodell wird geladen …';
  toolbar.append(status);
  const viewport = document.createElement('div');
  viewport.className = 'boarding-scene-viewport';
  host.append(toolbar, viewport);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.localClippingEnabled = true;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x12191e);
  viewport.append(renderer.domElement);
  const labels = document.createElement('div');
  labels.className = 'boarding-scene-labels';
  viewport.append(labels);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdce9ee, 0x36404b, 2.2));
  const light = new THREE.DirectionalLight(0xffeed9, 2.4);
  light.position.set(-5, 12, 8);
  scene.add(light);
  const camera = new THREE.OrthographicCamera(-12, 12, 8, -8, 0.1, 150);
  const center = new THREE.Vector3();
  const mapGroup = new THREE.Group();
  scene.add(mapGroup);
  const actors = new Map();
  const cells = new Map();
  const doors = new Map();
  let extractionDoor = null;
  const pickables = [];
  const resources = new Set();
  const track = (resource) => {
    resources.add(resource);
    return resource;
  };
  const floorGeometry = track(new THREE.CylinderGeometry(radius * 0.985, radius * 0.985, 0.12, 6));
  const floorSideMaterial = track(
    new THREE.MeshStandardMaterial({ color: 0x36434b, roughness: 0.85 })
  );
  const wallKit = createBoardingWallKit(track);
  const coverGeometry = track(new THREE.BoxGeometry(1.05, 0.65, 0.22));
  const markerGeometry = track(new THREE.RingGeometry(0.47, 0.58, 24));
  const shadowGeometry = track(new THREE.CircleGeometry(0.42, 24));
  const coverMaterial = track(new THREE.MeshStandardMaterial({ color: 0x8c7958, roughness: 0.8 }));
  const shadowMaterial = track(
    new THREE.MeshBasicMaterial({
      color: 0x080a0c,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let snapshot = null;
  let reachable = {};
  let mapId = '';
  let asset = null;
  let pendingAsset = null;
  let loadId = 0;
  let destroyed = false;
  let azimuth = -0.45;
  let zoom = 1;
  let corners = [];
  let width = 1;
  let height = 1;
  let drag = null;
  let frame = 0;
  let previousTime = 0;
  let active = null;
  const queue = [];
  let wasBusy = false;
  let tracer = null;

  // CylinderGeometry groups: side, top cap, bottom cap. Share the four maps
  // and the untextured sides across all cells; only the cap tint is per cell.
  const floorTextures = new Map();
  const floorTextureLoader = new THREE.TextureLoader();
  for (const variant of ['steel', 'grate', 'maintenance', 'hazard']) {
    const texture = track(
      floorTextureLoader.load(
        import.meta.env.BASE_URL + 'boarding/floor/' + variant + '.webp',
        (loaded) => {
          if (destroyed) {
            loaded.dispose();
            return;
          }
          floorTextures.set(variant, loaded);
          for (const floor of cells.values()) {
            if (floor.userData.variant !== variant) continue;
            floor.material[1].map = loaded;
            floor.material[1].needsUpdate = true;
            setFloorTint(floor, floor.userData.tint);
          }
        },
        undefined,
        () => {
          // Keep the solid-color cap if an optional texture fails to load.
        }
      )
    );
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  }

  function floorVariant(map, hex) {
    if (map.walls.includes(key(hex))) return 'steel';
    if (map.doors.some((door) => key(door) === key(hex))) return 'hazard';
    if (map.cover.some((cover) => key(cover) === key(hex))) return 'hazard';
    const variation = (hex.q * 17 + hex.r * 31 + hex.q * hex.r * 7) % 20;
    if (variation < 2) return 'grate';
    if (variation < 4) return 'maintenance';
    return map.floorStyle ?? 'steel';
  }

  function setFloorTint(floor, tint) {
    floor.userData.tint = tint;
    const cap = floor.material[1];
    if (!cap.map) {
      cap.color.setHex(tint);
      cap.emissive.setHex(0x000000);
      return;
    }
    cap.color.setHex(0xb9c3c9);
    cap.emissive.setHex(tint === 0x36434b ? 0x000000 : tint);
    cap.emissiveIntensity = 0.75;
  }

  function mesh(geometry, material, parent, position) {
    const object = new THREE.Mesh(geometry, material);
    object.position.copy(position);
    parent.add(object);
    return object;
  }

  function disposeAsset(gltf) {
    if (!gltf) return;
    const seen = new Set();
    const scenes = gltf.variants
      ? [...gltf.variants.values()].map((variant) => variant.scene)
      : [gltf.scene];
    for (const root of scenes) {
      root.traverse((object) => {
        if (!object.isMesh) return;
        seen.add(object.geometry);
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          seen.add(material);
          for (const value of Object.values(material)) if (value?.isTexture) seen.add(value);
        }
      });
    }
    for (const resource of seen) resource.dispose();
  }

  function removeActor(actor) {
    actor.mixer?.stopAllAction();
    actor.mixer?.uncacheRoot(actor.model);
    actor.model?.traverse((object) => {
      if (object.isSkinnedMesh) object.skeleton.dispose();
    });
    actor.group.removeFromParent();
    actor.label.remove();
    for (const resource of actor.owned) resource.dispose();
  }

  function createActor(unit) {
    const group = new THREE.Group();
    group.position.copy(point(unit));
    scene.add(group);
    const color = unit.team === 'player' ? 0x48b8dc : 0xe06451;
    const markerMaterial = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const marker = mesh(markerGeometry, markerMaterial, group, new THREE.Vector3(0, 0.025, 0));
    marker.rotation.x = -Math.PI / 2;
    const shadow = mesh(shadowGeometry, shadowMaterial, group, new THREE.Vector3(0, 0.012, 0));
    shadow.rotation.x = -Math.PI / 2;
    const body = new THREE.Group();
    group.add(body);
    const label = document.createElement('span');
    label.className = 'boarding-scene-health';
    const health = document.createElement('span');
    label.append(health);
    labels.append(label);
    const actor = {
      id: unit.id,
      group,
      body,
      marker,
      label,
      health,
      hp: unit.hp,
      maxHp: unit.maxHp,
      ap: unit.ap,
      name: unit.name,
      hex: { q: unit.q, r: unit.r },
      mode: unit.weapon.range > 0 ? 'rifle' : 'melee',
      mixer: null,
      model: null,
      action: null,
      clips: [],
      separated: false,
      owned: [markerMaterial],
      dead: unit.hp <= 0,
    };
    actor.group.rotation.y = unit.team === 'player' ? Math.PI / 2 : -Math.PI / 2;
    if (asset) {
      const variantId = asset.byUnit?.[unit.id] ?? asset.byTeam?.[unit.team] ?? asset.defaultId;
      const variant = asset.variants?.get(variantId) ?? asset;
      actor.model = clone(variant.scene);
      actor.clips = variant.animations;
      actor.separated = Boolean(variant.separated);
      actor.body.add(actor.model);
      actor.mixer = new THREE.AnimationMixer(actor.model);
    } else {
      const geometry = new THREE.CapsuleGeometry(0.23, 0.85, 4, 8);
      const material = new THREE.MeshStandardMaterial({ color: 0x89979b });
      actor.owned.push(geometry, material);
      mesh(geometry, material, body, new THREE.Vector3(0, 0.68, 0));
    }
    actors.set(unit.id, actor);
    if (actor.dead) {
      play(actor, 'Death_Fall_Back', false);
      if (actor.action) {
        actor.action.time = actor.action.getClip().duration;
        actor.mixer.update(0);
      } else actor.body.rotation.x = -Math.PI / 2;
    } else idle(actor);
    return actor;
  }

  function play(actor, name, loop = true) {
    playBoardingClip(actor, actor.clips, name, loop);
  }

  function idle(actor) {
    if (actor.dead) return;
    actor.body.rotation.x = 0;
    play(actor, clipNames[actor.mode].idle);
  }

  function face(actor, hex) {
    const target = point(hex);
    const delta = target.sub(actor.group.position);
    if (delta.lengthSq() > 0.001) actor.group.rotation.y = Math.atan2(delta.x, delta.z);
  }

  function deckSegment(wall, start = 0, end = 1) {
    const dx = wall.x2 - wall.x1;
    const dz = wall.z2 - wall.z1;
    const length = Math.hypot(dx, dz) * (end - start);
    if (length < 0.001) return;
    const count = Math.max(1, Math.ceil(length / 2));
    for (let i = 0; i < count; i += 1) {
      const t = start + ((i + 0.5) * (end - start)) / count;
      const terminal = wall.pipes && count > 1 && (i === 0 || i === count - 1);
      const object = wallKit.make({
        kind: terminal ? 'terminal' : 'straight',
        pipes: wall.pipes && count > 1,
        inlet: i === 0 ? 'right' : 'left',
        turn: 0,
      });
      object.scale.x = length / count / 2;
      object.rotation.y = Math.atan2(-dz, dx);
      object.position.set(wall.x1 + dx * t, 0, wall.z1 + dz * t);
      mapGroup.add(object);
    }
  }

  function buildDeckWalls(next) {
    const bounds = next.map.deckBounds;
    const anchor = next.allowRetreat ? next.map.extraction : next.map.enemyEntry;
    const gate = anchor && bounds && next.map.extraction ? boardingDeckPoint(anchor) : null;
    const gateX = next.allowRetreat ? bounds.minX : bounds.maxX;
    for (const wall of next.map.deckWalls) {
      if (wall.doorId) {
        const door = next.map.doors.find((entry) => entry.id === wall.doorId);
        if (!door) continue;
        const dx = wall.x2 - wall.x1;
        const dz = wall.z2 - wall.z1;
        const object = wallKit.make({
          kind: 'door',
          pipes: false,
          turn: 0,
          width: Math.hypot(dx, dz),
        });
        object.rotation.y = Math.atan2(-dz, dx);
        object.position.set((wall.x1 + wall.x2) / 2, 0, (wall.z1 + wall.z2) / 2);
        object.userData.hex = { q: door.q, r: door.r };
        object.userData.doorId = door.id;
        mapGroup.add(object);
        doors.set(door.id, object);
        wallKit.setDoor(object, Boolean(next.doorStates[door.id]), true);
        pickables.push(object);
      } else if (gate && wall.x1 === gateX && wall.x2 === gateX) {
        const length = wall.z2 - wall.z1;
        const start = (gate.z - 0.8 - wall.z1) / length;
        const end = (gate.z + 0.8 - wall.z1) / length;
        deckSegment(wall, 0, Math.max(0, start));
        deckSegment(wall, Math.min(1, end), 1);
        extractionDoor = wallKit.make({ kind: 'airlock', rotationDegrees: 90 });
        extractionDoor.position.set(gateX, 0, gate.z);
        mapGroup.add(extractionDoor);
      } else {
        deckSegment(wall);
      }
    }
  }

  function rebuildMap(next) {
    for (const object of cells.values()) {
      object.material[1].dispose();
    }
    mapGroup.clear();
    cells.clear();
    doors.clear();
    extractionDoor = null;
    pickables.length = 0;
    mapId = next.map.id;
    const solid = new Set([...next.map.walls, ...next.map.doors.map(key)]);
    const bounds = next.map.deckBounds;
    let side = floorSideMaterial;
    let clip = [];
    if (bounds) {
      clip = [
        new THREE.Plane(new THREE.Vector3(1, 0, 0), -bounds.minX),
        new THREE.Plane(new THREE.Vector3(-1, 0, 0), bounds.maxX),
        new THREE.Plane(new THREE.Vector3(0, 0, 1), -bounds.minZ),
        new THREE.Plane(new THREE.Vector3(0, 0, -1), bounds.maxZ),
      ];
      side = track(floorSideMaterial.clone());
      side.clippingPlanes = clip;
      const geometry = track(
        new THREE.BoxGeometry(bounds.maxX - bounds.minX, 0.12, bounds.maxZ - bounds.minZ)
      );
      const base = mesh(geometry, floorSideMaterial, mapGroup, new THREE.Vector3());
      const centerX = (bounds.minX + bounds.maxX) / 2;
      const centerZ = (bounds.minZ + bounds.maxZ) / 2;
      base.position.set(centerX, -0.13, centerZ);
    }
    center.copy(point({ q: (next.map.columns - 1) / 2, r: (next.map.rows - 1) / 2 }));
    corners = [0, next.map.columns - 1].flatMap((q) =>
      [0, next.map.rows - 1].flatMap((r) => [0, WALL_HEIGHT].map((y) => point({ q, r }).setY(y)))
    );
    if (bounds) {
      center.set((bounds.minX + bounds.maxX) / 2, 0, (bounds.minZ + bounds.maxZ) / 2);
      corners = [];
      for (const x of [bounds.minX, bounds.maxX]) {
        for (const z of [bounds.minZ, bounds.maxZ]) {
          for (const y of [0, WALL_HEIGHT]) corners.push(new THREE.Vector3(x, y, z));
        }
      }
    }
    for (let r = 0; r < next.map.rows; r += 1) {
      for (let q = 0; q < next.map.columns; q += 1) {
        const hex = { q, r };
        const position = point(hex);
        if (bounds && !insideBoardingDeck(bounds, boardingDeckPoint(hex), -radius)) continue;
        const variant = floorVariant(next.map, hex);
        const cap = new THREE.MeshStandardMaterial({
          color: 0x36434b,
          roughness: 0.85,
          map: floorTextures.get(variant) || null,
          clippingPlanes: clip,
        });
        const floorPosition = position.clone().setY(-0.06);
        const floor = mesh(floorGeometry, [side, cap, side], mapGroup, floorPosition);
        floor.userData.hex = hex;
        floor.userData.variant = variant;
        setFloorTint(floor, 0x36434b);
        cells.set(key(hex), floor);
        pickables.push(floor);
        if (!bounds && next.map.walls.includes(key(hex))) {
          const layout = wallVisualLayout(next.map, hex, solid, directions);
          const wall = wallKit.make(layout);
          wall.position.copy(position);
          mapGroup.add(wall);
          wall.userData.hex = hex;
          pickables.push(wall);
        }
      }
    }
    if (bounds) buildDeckWalls(next);
    for (const door of bounds ? [] : next.map.doors) {
      const layout = wallVisualLayout(next.map, door, solid, directions, true);
      const object = wallKit.make(layout);
      object.position.copy(point(door));
      object.userData.hex = { q: door.q, r: door.r };
      mapGroup.add(object);
      doors.set(door.id, object);
      wallKit.setDoor(object, Boolean(next.doorStates[door.id]), true);
      pickables.push(object);
    }
    for (const id of next.map.pillars ?? []) {
      const [q, r] = id.split(',').map(Number);
      const object = wallKit.make({ kind: 'pillar', turn: 0, pipes: false });
      object.position.copy(point({ q, r }));
      object.userData.hex = { q, r };
      mapGroup.add(object);
      pickables.push(object);
    }
    if (!bounds && next.map.extraction) {
      const anchor = { ...next.map.extraction };
      if (!next.allowRetreat) anchor.q = next.map.columns - 1 - anchor.q;
      extractionDoor = wallKit.make({ kind: 'airlock', rotationDegrees: 90 });
      extractionDoor.position.copy(point(anchor));
      extractionDoor.position.x += next.allowRetreat ? -1.35 : 1.35;
      mapGroup.add(extractionDoor);
      corners.push(extractionDoor.position.clone().setY(WALL_HEIGHT));
      wallKit.setDoor(extractionDoor, false, true);
    }
    for (const cover of next.map.cover) {
      const direction = directions[cover.side];
      if (!direction) continue;
      const normal = point({ q: direction[0], r: direction[1] }).normalize();
      const position = point(cover).addScaledVector(normal, 0.78).setY(0.325);
      const object = mesh(coverGeometry, coverMaterial, mapGroup, position);
      object.rotation.y = Math.atan2(normal.x, normal.z);
    }
  }

  function sync() {
    if (!snapshot) return;
    if (mapId !== snapshot.map.id) rebuildMap(snapshot);
    const ids = new Set(snapshot.units.filter((unit) => !unit.withdrawn).map((unit) => unit.id));
    for (const [id, actor] of actors) {
      if (!ids.has(id)) {
        removeActor(actor);
        actors.delete(id);
      }
    }
    for (const unit of snapshot.units) {
      if (unit.withdrawn) continue;
      const actor = actors.get(unit.id) || createActor(unit);
      actor.group.position.copy(point(unit));
      actor.hex = { q: unit.q, r: unit.r };
      actor.hp = unit.hp;
      actor.ap = unit.ap;
      if (unit.hp <= 0 && !actor.dead) {
        actor.dead = true;
        play(actor, 'Death_Fall_Back', false);
        if (!actor.mixer) actor.body.rotation.x = -Math.PI / 2;
      }
      actor.marker.visible = !actor.dead;
      actor.marker.scale.setScalar(snapshot.selectedUnitId === unit.id ? 1.25 : 1);
    }
    for (const [id, object] of doors) {
      wallKit.setDoor(object, Boolean(snapshot.doorStates[id]));
    }
    if (extractionDoor) {
      wallKit.setDoor(
        extractionDoor,
        snapshot.units.some((unit) => unit.withdrawn)
      );
    }
    for (const [id, floor] of cells) {
      const hex = floor.userData.hex;
      const suppressed = snapshot.suppressionZones.some((zone) => distance(zone.center, hex) <= 1);
      const selected = snapshot.units.some(
        (unit) => unit.id === snapshot.selectedUnitId && key(unit) === id && unit.hp > 0
      );
      const extraction = boardingInExtractionZone(
        snapshot.map,
        hex,
        snapshot.allowRetreat ? 'player' : 'enemy'
      );
      const zoneTint = snapshot.allowRetreat ? 0x426b4c : 0x76513e;
      let tint = extraction ? zoneTint : 0x36434b;
      if (boardingHexBlocked(snapshot.map, snapshot.doorStates, hex.q, hex.r)) tint = 0x24292c;
      if (reachable[id] > 0) tint = 0x3c6662;
      if (
        snapshot.emergency?.loot.some((item) => !item.holderId && !item.secured && key(item) === id)
      )
        tint = 0xc49b32;
      if (suppressed) tint = 0x795b35;
      if (selected) tint = 0x447f94;
      setFloorTint(floor, tint);
    }
  }

  function installAsset(gltf) {
    for (const actor of actors.values()) removeActor(actor);
    actors.clear();
    disposeAsset(asset);
    asset = gltf;
    for (const clip of asset.animations) {
      clip.tracks = clip.tracks.filter(
        (track) => !/Weapon_(Rifle|Machete)\.scale$/.test(track.name)
      );
    }
    const meleeSequence = asset.animations.find((clip) => clip.name === 'Idle_Walk_Idle_Machete');
    if (meleeSequence) {
      asset.animations.push(
        THREE.AnimationUtils.subclip(meleeSequence, 'Machete_Start', 24, 49, 30),
        THREE.AnimationUtils.subclip(meleeSequence, 'Machete_Stop', 96, 121, 30)
      );
    }
    status.textContent = 'Mausrad: Zoom · Ziehen: Drehen';
    sync();
  }

  async function loadAsset(url) {
    const id = ++loadId;
    try {
      // Opt-in via public asset catalog. Keep the existing V49 fallback when
      // the new assets are absent or a catalog entry is invalid.
      let gltf = null;
      try {
        gltf = await loadSeparatedBoardingAssets(import.meta.env.BASE_URL);
      } catch (error) {
        console.warn('Enterkampf-Assetkatalog nicht verwendbar:', error);
      }
      gltf ??= await new GLTFLoader().loadAsync(url);
      if (destroyed || id !== loadId) {
        disposeAsset(gltf);
        return;
      }
      if (!gltf.animations.some((clip) => clip.name === 'Walk_Combat_InPlace')) {
        disposeAsset(gltf);
        throw new Error('V49-Animationsclips fehlen');
      }
      if (active || queue.length) {
        disposeAsset(pendingAsset);
        pendingAsset = gltf;
      } else installAsset(gltf);
    } catch (error) {
      if (!destroyed && id === loadId) {
        const detail = error instanceof Error ? error.message : String(error);
        status.textContent = 'Infanteriemodell konnte nicht geladen werden: ' + detail;
      }
    }
  }
  void loadAsset(baseUrl);

  function makeTracer(actor, aim, miss) {
    if (tracer) {
      scene.remove(tracer);
      tracer.geometry.dispose();
      tracer.material.dispose();
    }
    const start = actor.group.position.clone().setY(1.22);
    const target = point(aim).setY(1.05);
    if (miss) target.add(new THREE.Vector3(0.65, 0.35, 0.55));
    const delta = target.clone().sub(start).normalize();
    start.addScaledVector(delta, 0.55);
    tracer = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([start, target]),
      new THREE.LineBasicMaterial({ color: 0xffdd85, transparent: true, opacity: 0.9 })
    );
    scene.add(tracer);
  }

  function clearTracer() {
    if (!tracer) return;
    scene.remove(tracer);
    tracer.geometry.dispose();
    tracer.material.dispose();
    tracer = null;
  }

  function begin(event) {
    if (event.kind === 'door') {
      const door = doors.get(event.doorId);
      if (!door) return null;
      wallKit.setDoor(door, true);
      return { kind: 'door', elapsed: 0, duration: 0.65 };
    }
    const actor = actors.get(event.unitId);
    if (!actor || actor.dead) return null;
    if (event.kind === 'move') {
      const path = [event.to];
      while (queue[0]?.kind === 'move' && queue[0].unitId === actor.id) path.push(queue.shift().to);
      face(actor, path[0]);
      play(actor, actor.mode === 'rifle' ? 'Idle_To_Walk' : 'Machete_Start', false);
      if (actor.action) actor.action.setEffectiveTimeScale(2);
      return {
        kind: 'move',
        actor,
        path,
        from: point(event.from),
        index: 0,
        elapsed: 0,
        duration: 0.8,
        phase: 'start',
      };
    }
    weapon(actor, event.melee ? 'melee' : 'rifle');
    face(actor, event.aim);
    play(actor, clipNames[actor.mode].attack, false);
    const duration = actor.action?.getClip().duration ?? (event.melee ? 0.94 : 2.23);
    return {
      kind: 'attack',
      actor,
      event,
      elapsed: 0,
      impact: actor.separated ? duration * 0.55 : event.melee ? 0.49 : 1.2,
      duration,
      applied: false,
    };
  }

  function applyImpact(action) {
    action.applied = true;
    if (!action.event.melee)
      makeTracer(
        action.actor,
        action.event.aim,
        action.event.results.length > 0 && action.event.results.every((result) => !result.hit)
      );
    for (const result of action.event.results) {
      const target = actors.get(result.targetId);
      if (!target || !result.hit) continue;
      target.hp = result.targetHp;
      if (result.targetDefeated) {
        target.dead = true;
        target.marker.visible = false;
        play(target, 'Death_Fall_Back', false);
        if (!target.mixer) target.body.rotation.x = -Math.PI / 2;
        action.duration = Math.max(action.duration, action.elapsed + 1.6);
      } else {
        play(target, clipNames[target.mode].hit, false);
        action.duration = Math.max(action.duration, action.elapsed + 0.6);
      }
    }
  }

  function advance(dt) {
    if (!active && queue.length) active = begin(queue.shift());
    if (active) {
      active.elapsed += dt;
      const actor = active.actor;
      if (active.kind === 'door') {
        if (active.elapsed >= active.duration) active = null;
      } else if (active.kind === 'move') {
        if (active.phase === 'start') {
          if (active.elapsed >= 0.4) {
            active.phase = 'walk';
            active.elapsed = 0;
            play(actor, clipNames[actor.mode].walk);
          }
          return;
        }
        if (active.phase === 'stop') {
          if (active.elapsed >= 0.4) {
            idle(actor);
            active = null;
          }
          return;
        }
        const to = active.path[active.index];
        const destination = point(to);
        actor.group.position.lerpVectors(
          active.from,
          destination,
          Math.min(1, active.elapsed / active.duration)
        );
        if (active.elapsed >= active.duration) {
          actor.hex = { ...to };
          active.index += 1;
          if (active.index >= active.path.length) {
            active.phase = 'stop';
            active.elapsed = 0;
            play(actor, actor.mode === 'rifle' ? 'Walk_To_Idle' : 'Machete_Stop', false);
            if (actor.action) actor.action.setEffectiveTimeScale(2);
          } else {
            active.from = destination;
            active.elapsed = 0;
            face(actor, active.path[active.index]);
          }
        }
      } else {
        if (!active.applied && active.elapsed >= active.impact) applyImpact(active);
        if (tracer && active.elapsed > active.impact + 0.12) clearTracer();
        if (active.elapsed >= active.duration) {
          returnToBoardingIdle(actor, actor.clips);
          for (const result of active.event.results) {
            const target = actors.get(result.targetId);
            if (target && result.hit && target !== actor) {
              returnToBoardingIdle(target, target.clips);
            }
          }
          active = null;
        }
      }
    }
    if (!active && !queue.length && wasBusy) {
      wasBusy = false;
      if (pendingAsset) {
        const next = pendingAsset;
        pendingAsset = null;
        installAsset(next);
      }
      sync();
      onIdle();
    }
  }

  function draw(now) {
    if (destroyed) return;
    frame = requestAnimationFrame(draw);
    const dt = Math.min(0.05, previousTime ? (now - previousTime) / 1000 : 0);
    previousTime = now;
    for (const object of doors.values()) wallKit.advanceDoor(object, dt);
    if (extractionDoor) wallKit.advanceDoor(extractionDoor, dt);
    advance(dt);
    if (!host.isConnected || viewport.clientWidth < 2 || viewport.clientHeight < 2) return;
    const w = viewport.clientWidth;
    const h = viewport.clientHeight;
    if (w !== width || h !== height) {
      width = w;
      height = h;
      renderer.setSize(w, h, false);
    }
    const aspect = width / height;
    camera.position
      .copy(center)
      .add(
        new THREE.Vector3(
          Math.sin(azimuth) * Math.cos(elevation),
          Math.sin(elevation),
          Math.cos(azimuth) * Math.cos(elevation)
        ).multiplyScalar(55)
      );
    camera.lookAt(center);
    camera.updateMatrixWorld();
    const projected = corners.map((corner) =>
      corner.clone().applyMatrix4(camera.matrixWorldInverse)
    );
    const horizontal = Math.max(4, ...projected.map((corner) => Math.abs(corner.x))) + radius;
    const vertical = Math.max(4, ...projected.map((corner) => Math.abs(corner.y))) + radius;
    const span = (Math.max(horizontal / aspect, vertical) * 1.08) / zoom;
    camera.left = -span * aspect;
    camera.right = span * aspect;
    camera.top = span;
    camera.bottom = -span;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    for (const actor of actors.values()) {
      actor.mixer?.update(dt);
      const p = actor.group.position
        .clone()
        .setY(actor.dead ? 0.25 : 1.95)
        .project(camera);
      actor.label.style.left = ((p.x + 1) * width) / 2 + 'px';
      actor.label.style.top = ((1 - p.y) * height) / 2 + 'px';
      actor.label.hidden = actor.dead || Math.abs(p.x) > 1 || Math.abs(p.y) > 1;
      actor.health.style.transform = `scaleX(${THREE.MathUtils.clamp(actor.hp / actor.maxHp, 0, 1)})`;
    }
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(draw);

  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 && event.button !== 2) return;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      start: event.clientX,
      y: event.clientY,
      rotate: event.button === 2,
    };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - drag.start, event.clientY - drag.y) > 5) drag.rotate = true;
    if (drag.rotate) azimuth -= (event.clientX - drag.x) * 0.008;
    drag.x = event.clientX;
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const click = !drag.rotate;
    drag = null;
    if (!click || active || queue.length) return;
    const bounds = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      1 - ((event.clientY - bounds.top) / bounds.height) * 2
    );
    raycaster.setFromCamera(pointer, camera);
    const selectable = [...actors.values()].filter((actor) => !actor.dead);
    const targets = [
      ...pickables.filter((object) => object.visible),
      ...selectable.map((actor) => actor.group),
    ];
    const hit = raycaster.intersectObjects(targets, true)[0];
    if (!hit) return;
    let object = hit.object;
    while (object) {
      const actor = selectable.find((candidate) => candidate.group === object);
      if (actor) {
        onHex(actor.hex);
        return;
      }
      if (object.userData.hex) {
        onHex(object.userData.hex, object.userData.doorId);
        return;
      }
      object = object.parent;
    }
  });
  canvas.addEventListener('pointercancel', () => {
    drag = null;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      zoom = THREE.MathUtils.clamp(zoom * Math.exp(-event.deltaY * 0.001), 0.65, 3.5);
    },
    { passive: false }
  );

  return {
    host,
    get busy() {
      return Boolean(active || queue.length || wasBusy);
    },
    enqueue(event) {
      queue.push(event);
      wasBusy = true;
    },
    update(next, costs) {
      snapshot = next;
      reachable = costs;
      if (!active && !queue.length) sync();
    },
    reset() {
      queue.length = 0;
      active = null;
      wasBusy = false;
      clearTracer();
      for (const actor of actors.values()) removeActor(actor);
      actors.clear();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      clearTracer();
      for (const actor of actors.values()) removeActor(actor);
      for (const floor of cells.values()) floor.material[1].dispose();
      wallKit.destroy();
      for (const resource of resources) resource.dispose();
      disposeAsset(asset);
      disposeAsset(pendingAsset);
      renderer.dispose();
      host.remove();
    },
  };
}

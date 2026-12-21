'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const weapons = [
  'blaster',
  'rifle',
  'shotgun',
  'lgun',
  'mdriver',
  'chaingun',
  'prifle',
  'flamer',
  'lcannon',
  'psaw',
];

function readGlb(file) {
  const b = fs.readFileSync(file);
  assert.equal(b.toString('ascii', 0, 4), 'glTF');
  assert.equal(b.readUInt32LE(4), 2);
  assert.equal(b.readUInt32LE(8), b.length);
  const end = 20 + b.readUInt32LE(12);
  return { json: JSON.parse(b.toString('utf8', 20, end)), binary: b.subarray(end) };
}

function writeGlb(file, json, binary) {
  const text = Buffer.from(JSON.stringify(json));
  const pad = Buffer.alloc((4 - (text.length % 4)) % 4, 32);
  const header = Buffer.alloc(20);
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + text.length + pad.length + binary.length, 8);
  header.writeUInt32LE(text.length + pad.length, 12);
  header.write('JSON', 16);
  fs.writeFileSync(file, Buffer.concat([header, text, pad, binary]));
}

// V6 uses one uncompressed BIN chunk with no sparse accessors. Repack only
// the resources referenced by each half so animations and textures are not duplicated.
function compact(json, binary) {
  assert.equal(json.buffers.length, 1);
  assert(!json.extensionsUsed?.length);
  assert(!json.accessors.some((a) => a.sparse));
  const originalAccessors = json.accessors;
  const originalViews = json.bufferViews;
  const accessors = [];
  const views = [];
  const accessorIds = new Map();
  const viewIds = new Map();
  const chunks = [];
  let offset = 0;
  const view = (id) => {
    if (viewIds.has(id)) return viewIds.get(id);
    const old = originalViews[id];
    const pad = (4 - (offset % 4)) % 4;
    chunks.push(Buffer.alloc(pad));
    offset += pad;
    const start = 8 + (old.byteOffset ?? 0);
    chunks.push(binary.subarray(start, start + old.byteLength));
    const next = views.length;
    views.push({ ...old, byteOffset: offset });
    viewIds.set(id, next);
    offset += old.byteLength;
    return next;
  };
  const accessor = (id) => {
    if (accessorIds.has(id)) return accessorIds.get(id);
    const old = originalAccessors[id];
    const next = accessors.length;
    accessors.push({ ...old, bufferView: view(old.bufferView) });
    accessorIds.set(id, next);
    return next;
  };
  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives) {
      for (const key of Object.keys(primitive.attributes)) {
        primitive.attributes[key] = accessor(primitive.attributes[key]);
      }
      if (primitive.indices !== undefined) primitive.indices = accessor(primitive.indices);
      for (const target of primitive.targets ?? []) {
        for (const key of Object.keys(target)) target[key] = accessor(target[key]);
      }
    }
  }
  for (const skin of json.skins ?? [])
    skin.inverseBindMatrices = accessor(skin.inverseBindMatrices);
  for (const animation of json.animations ?? []) {
    for (const sampler of animation.samplers) {
      sampler.input = accessor(sampler.input);
      sampler.output = accessor(sampler.output);
    }
  }
  for (const image of json.images ?? []) image.bufferView = view(image.bufferView);
  json.accessors = accessors;
  json.bufferViews = views;
  json.buffers = [{ byteLength: offset }];
  chunks.push(Buffer.alloc((4 - (offset % 4)) % 4));
  const data = Buffer.concat(chunks);
  const header = Buffer.alloc(8);
  header.writeUInt32LE(data.length);
  header.write('BIN', 4);
  return Buffer.concat([header, data]);
}

function importAssets(source, target) {
  const { json, binary } = readGlb(path.join(source, 'character_v3.glb'));
  assert(json.nodes.some((n) => n.name === 'tag_weapon'));
  assert(json.animations.some((a) => a.name === 'psaw_attack'));
  assert(
    !json.nodes.some(
      (n) => n.mesh !== undefined && /^(rifle|shotugnbody01|Plane)$|saw_thirdperson/.test(n.name)
    )
  );
  for (const weapon of weapons) readGlb(path.join(source, weapon + '.glb'));
  const gripsPath = path.join(source, 'weapon_grips_v6.json');
  const grips = fs.existsSync(gripsPath)
    ? JSON.parse(fs.readFileSync(gripsPath, 'utf8'))
    : undefined;
  fs.mkdirSync(target, { recursive: true });
  const rig = structuredClone(json);
  delete json.animations;
  writeGlb(path.join(target, 'character.glb'), json, compact(json, binary));
  // Retain node indices/names and sampled channels, not any renderable geometry.
  for (const node of rig.nodes) {
    delete node.mesh;
    delete node.skin;
    delete node.weights;
  }
  for (const key of ['meshes', 'skins', 'materials', 'textures', 'images', 'samplers'])
    delete rig[key];
  writeGlb(path.join(target, 'animations.glb'), rig, compact(rig, binary));
  for (const weapon of weapons)
    fs.copyFileSync(path.join(source, weapon + '.glb'), path.join(target, weapon + '.glb'));
  if (fs.existsSync(path.join(source, 'source_notes')))
    fs.cpSync(path.join(source, 'source_notes'), path.join(target, 'source_notes'), {
      recursive: true,
    });
  fs.writeFileSync(
    path.join(target, 'manifest.json'),
    JSON.stringify({ version: 1, source: 'Sojourn Character Viewer V6', weapons, grips }) + '\n'
  );
}

if (require.main === module) {
  if (!process.argv[2])
    throw new Error('Usage: npm run boarding:import -- "path to extracted Viewer V6"');
  importAssets(
    path.resolve(process.argv[2]),
    path.resolve(__dirname, '../public/boarding/unvanquished-local')
  );
  console.log('Local boarding assets installed. Start Sojourn with npm run dev.');
}

module.exports = { importAssets, readGlb };

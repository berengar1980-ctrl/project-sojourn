'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const source = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const beam = source('src/ui/local-operations/work-beam-visual.ts');
const mining = source('src/ui/local-space/mining-beam-visuals.ts');
const salvage = source('src/ui/salvage/salvage-work-effect-renderer.ts');

assert(beam.includes('context.save()') && beam.includes('context.restore()'));
assert(beam.includes('context.shadowBlur = style.glowBlur'));
assert(beam.includes('context.lineWidth = style.glowWidth'));
assert(beam.includes('context.setLineDash([...style.coreDash])'));
assert(mining.includes('drawWorkBeam(context, start, end'));
assert(salvage.includes('drawWorkBeam(context, emitter, wreckPoint'));
assert(mining.includes('rgba(54, 229, 117'), 'mining tractor keeps its green palette');
assert(mining.includes('rgba(238, 62, 40'), 'mining laser keeps its red palette');
assert(salvage.includes('rgba(239, 187, 91'), 'resource salvage keeps its amber palette');
assert(salvage.includes('rgba(128, 220, 255'), 'component recovery keeps its cyan palette');
assert(salvage.includes('coreDash: [7, 5]'), 'salvage keeps its traveling inner line');

console.log('PASS mining and salvage use the shared layered work-beam painter');

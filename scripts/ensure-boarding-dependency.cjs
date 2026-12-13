'use strict';

const { spawnSync } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

function hasBoardingRenderer() {
  try {
    require.resolve('three');
    require.resolve('three/addons/loaders/GLTFLoader.js');
    require.resolve('three/addons/utils/SkeletonUtils.js');
    return true;
  } catch {
    return false;
  }
}

if (!hasBoardingRenderer()) {
  console.log('Installing missing Three.js dependency for the 3D boarding scene.');
  const result = spawnSync(
    process.execPath,
    [process.env.npm_execpath, 'install', '--no-audit', '--no-fund'],
    {
      cwd: root,
      stdio: 'inherit',
    }
  );
  if (result.status !== 0 || !hasBoardingRenderer()) {
    console.error('Three.js could not be installed. Run npm install in the project directory.');
    process.exitCode = 1;
  }
}

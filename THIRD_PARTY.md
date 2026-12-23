# Third-party notices

## 7paws

Source: https://github.com/7wdn/7paws
Pinned commit: 6aae51665d099b1f9db40452e40f15f68e34a4fb
Copyright (c) 2026 7wdn. MIT License: vendor/7paws/LICENSE.

The original renderer is retained in vendor/7paws/renderer.js. scripts/vendor.mjs generates a private module with local changes: instance-scoped pointer listeners, DSH task mood control, explicit pet release, resource disposal and private Three.js binding. No Tauri backend, global input hooks, updater, MCP server or audio assets are included.

## Three.js

The distribution bundled with the pinned 7paws source is in vendor/three/three.min.js, Copyright 2010–2021 Three.js Authors, MIT License (vendor/three/LICENSE). It is privately scoped in the generated renderer runtime, without replacing DSH's global THREE.

License notices remain with the distributed source and generated client. Generation command: node scripts/vendor.mjs.

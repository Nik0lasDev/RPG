import * as THREE from "three";

const root = document.querySelector("#game");

try {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x75c9ff);
  scene.fog = new THREE.Fog(0x75c9ff, 520, 1120);

  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 1600);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 1;
  root.prepend(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xeaf8ff, 0x52704d, 1.65));
  const sun = new THREE.DirectionalLight(0xfff4dc, 2.15);
  sun.position.set(-35, 65, 28);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -210; sun.shadow.camera.right = 210;
  sun.shadow.camera.top = 210; sun.shadow.camera.bottom = -210;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);

  // Cube-only island world: stepped terrain, a mountain ring and a surrounding ocean.
  const ocean = new THREE.Mesh(
    new THREE.BoxGeometry(900, 0.5, 900),
    new THREE.MeshStandardMaterial({ color: 0x21a9e8, roughness: 0.24, metalness: 0.02 })
  );
  ocean.position.y = -0.37;
  ocean.receiveShadow = true;
  scene.add(ocean);

  const terrainMaterials = {
    dirt: new THREE.MeshStandardMaterial({ color: 0x9b603e, roughness: 0.94 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x55bd45, roughness: 0.92 }),
    sand: new THREE.MeshStandardMaterial({ color: 0xf1d17b, roughness: 0.9 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x8997a7, roughness: 0.92 }),
    snow: new THREE.MeshStandardMaterial({ color: 0xf4fbff, roughness: 0.86 })
  };
  const cubeGeometry = new THREE.BoxGeometry(2, 0.5, 2);
  const terrainInstances = { dirt: [], grass: [], sand: [], stone: [], snow: [] };
  const surfaceHeights = new Map();
  const cellKey = (x, z) => `${x},${z}`;
  const mountainPeaks = [
    { x: -60, z: -30, height: 18, radius: 20 },
    { x: -36, z: 60, height: 20, radius: 21 },
    { x: 24, z: 66, height: 21, radius: 22 },
    { x: 66, z: 24, height: 19, radius: 20 },
    { x: 57, z: -45, height: 22, radius: 22 },
    { x: -9, z: -69, height: 18, radius: 20 }
  ];
  for (let ix = -68; ix <= 68; ix++) {
    for (let iz = -68; iz <= 68; iz++) {
      const x = ix * 2;
      const z = iz * 2;
      const distance = Math.hypot(x * 0.98, z * 1.04);
      const edgeNoise = Math.sin(ix * 1.73 + iz * 0.61) * 1.7 +
        Math.cos(iz * 1.31 - ix * 0.47) * 1.25;
      const islandRadius = 124 + edgeNoise * 1.8;
      if (distance > islandRadius) continue;

      const rolling = Math.max(0, Math.sin(ix * 0.72) * Math.cos(iz * 0.63) +
        Math.sin((ix + iz) * 0.39) * 0.55);
      let extraLayers = Math.floor(rolling * 2.2);
      let mountainHeight = 0;
      for (const peak of mountainPeaks) {
        const peakDistance = Math.hypot(x - peak.x, z - peak.z);
        const influence = Math.max(0, 1 - peakDistance / peak.radius);
        mountainHeight = Math.max(mountainHeight, influence * peak.height);
      }
      extraLayers += Math.floor(mountainHeight / 0.5);
      const shoreline = distance > 106 + edgeNoise * 0.6;
      const mountain = mountainHeight > 1.2;
      const topY = 0.38 + extraLayers * 0.5;
      const topMaterial = mountain
        ? (topY > 6.2 ? "snow" : "stone")
        : (shoreline ? "sand" : "grass");

      surfaceHeights.set(cellKey(ix, iz), topY);

      if (extraLayers > 0) terrainInstances.dirt.push({ x, y: 0.13, z });
      for (let layer = 0; layer < extraLayers; layer++) {
        const y = 0.63 + layer * 0.5;
        let material = mountain ? "stone" : "dirt";
        if (mountain && y > 6.2) material = "snow";
        if (!mountain && layer === extraLayers - 1) material = shoreline ? "sand" : "grass";
        terrainInstances[material].push({ x, y, z });
      }
      if (extraLayers === 0) terrainInstances[topMaterial].push({ x, y: 0.13, z });
    }
  }

  const instanceDummy = new THREE.Object3D();
  for (const [materialName, positions] of Object.entries(terrainInstances)) {
    if (!positions.length) continue;
    const mesh = new THREE.InstancedMesh(cubeGeometry, terrainMaterials[materialName], positions.length);
    positions.forEach((position, index) => {
      instanceDummy.position.set(position.x, position.y, position.z);
      instanceDummy.updateMatrix();
      mesh.setMatrixAt(index, instanceDummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // Four distant islands expand exploration beyond the starting island.
  // Their cells share the same surface map, so landing and ground movement
  // use the exact same height lookup as the main island.
  const islandDefinitions = [
    { x: 210, z: -38, radius: 34, height: 5, seed: 1 },
    { x: -218, z: -92, radius: 42, height: 9, seed: 2 },
    { x: 54, z: 226, radius: 38, height: 3, seed: 3 },
    { x: -82, z: -232, radius: 46, height: 13, seed: 4 }
  ];
  const islandInstances = { dirt: [], grass: [], sand: [], stone: [] };
  for (const island of islandDefinitions) {
    const centerX = Math.round(island.x / 2);
    const centerZ = Math.round(island.z / 2);
    const radiusCells = Math.ceil(island.radius / 2);
    for (let dx = -radiusCells; dx <= radiusCells; dx++) {
      for (let dz = -radiusCells; dz <= radiusCells; dz++) {
        const x = (centerX + dx) * 2;
        const z = (centerZ + dz) * 2;
        const distance = Math.hypot(dx, dz) * 2;
        const edge = Math.sin((dx + island.seed) * 1.7) * 1.4 +
          Math.cos((dz - island.seed) * 1.3) * 1.2;
        if (distance > island.radius + edge) continue;
        const slope = Math.max(0, 1 - distance / (island.radius + 5));
        const topY = island.height + Math.floor(slope * 2 + Math.sin(dx * 0.42) * Math.cos(dz * 0.38) * 1.2) * 0.5;
        const ix = centerX + dx;
        const iz = centerZ + dz;
        surfaceHeights.set(cellKey(ix, iz), topY);
        const layers = Math.max(0, Math.round((topY - 0.38) / 0.5));
        if (layers > 0) islandInstances.dirt.push({ x, y: 0.13, z });
        for (let layer = 0; layer < layers; layer++) {
          const y = 0.63 + layer * 0.5;
          const isTop = layer === layers - 1;
          const material = isTop
            ? (distance > island.radius * 0.78 ? "sand" : "grass")
            : (layer < 2 ? "stone" : "dirt");
          islandInstances[material].push({ x, y, z });
        }
        if (layers === 0) islandInstances.grass.push({ x, y: 0.13, z });
      }
    }
  }
  for (const [materialName, positions] of Object.entries(islandInstances)) {
    if (!positions.length) continue;
    const mesh = new THREE.InstancedMesh(cubeGeometry, terrainMaterials[materialName], positions.length);
    positions.forEach((position, index) => {
      instanceDummy.position.set(position.x, position.y, position.z);
      instanceDummy.updateMatrix();
      mesh.setMatrixAt(index, instanceDummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  const surfaceAt = (x, z) => {
    const ix = Math.round(x / 2);
    const iz = Math.round(z / 2);
    return surfaceHeights.get(cellKey(ix, iz)) ?? null;
  };

  // All vegetation and rocks are assembled only from rectangular cubes.
  const treeTrunk = new THREE.MeshStandardMaterial({ color: 0x87502e, roughness: 0.94 });
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x249b45, roughness: 0.92 });
  const leafLight = new THREE.MeshStandardMaterial({ color: 0x69d34b, roughness: 0.9 });
  const rockMat = terrainMaterials.stone;
  const addCube = (x, y, z, sx, sy, sz, material, parent = scene) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // A small spherical training world floats 100 units above the main island.
  const kaioPlanetCenter = new THREE.Vector3(0, 100, 0);
  const kaioPlanetRadius = 18;
  const kaioPlanet = new THREE.Group();
  kaioPlanet.position.copy(kaioPlanetCenter);
  const planetGrass = new THREE.MeshStandardMaterial({ color: 0x6eaa45, roughness: 1 });
  const planetSoil = new THREE.MeshStandardMaterial({ color: 0x76513b, roughness: 1 });
  const planetBody = new THREE.Mesh(new THREE.SphereGeometry(kaioPlanetRadius, 36, 28), planetGrass);
  planetBody.castShadow = true; planetBody.receiveShadow = true; kaioPlanet.add(planetBody);
  const planetLowerHalf = new THREE.Mesh(
    new THREE.SphereGeometry(kaioPlanetRadius + 0.035, 36, 28, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    planetSoil
  );
  planetLowerHalf.castShadow = true; kaioPlanet.add(planetLowerHalf); scene.add(kaioPlanet);
  const kaioPlanetSurfaceAt = (x, z) => {
    const dx = x - kaioPlanetCenter.x, dz = z - kaioPlanetCenter.z;
    const radialSq = dx * dx + dz * dz;
    return radialSq >= kaioPlanetRadius * kaioPlanetRadius
      ? null : kaioPlanetCenter.y + Math.sqrt(kaioPlanetRadius * kaioPlanetRadius - radialSq);
  };
  const kaioPlanetGroundAt = (x, z) => avatar.position.y < kaioPlanetCenter.y - 4
    ? null : kaioPlanetSurfaceAt(x, z);
  for (const [x, z, height] of [[-8,-5,2.1],[10,-7,1.8],[-10,8,1.6],[9,9,2.2]]) {
    const top = kaioPlanetSurfaceAt(x, z);
    if (top !== null) {
      addCube(x, top + height / 2 - kaioPlanetCenter.y, z, 0.55, height, 0.55, treeTrunk, kaioPlanet);
      addCube(x, top + height + 0.55 - kaioPlanetCenter.y, z, 2, 1.1, 2, leafDark, kaioPlanet);
    }
  }
  const kaioTutor = new THREE.Group();
  const kaioOrange = new THREE.MeshStandardMaterial({ color: 0xe77b35, roughness: 0.88 });
  const kaioBlue = new THREE.MeshStandardMaterial({ color: 0x315e9b, roughness: 0.88 });
  const kaioSkin = new THREE.MeshStandardMaterial({ color: 0xd9a878, roughness: 0.9 });
  const kaioFaceMat = new THREE.MeshStandardMaterial({ color: 0x49372f, roughness: 0.9 });
  const kaioWhite = new THREE.MeshStandardMaterial({ color: 0xe7e2d8, roughness: 0.92 });
  const kaioGlasses = new THREE.MeshStandardMaterial({ color: 0x252b35, metalness: 0.35, roughness: 0.3 });
  addCube(0, 1.75, 0, 1.05, 1.45, 0.72, kaioOrange, kaioTutor);
  addCube(0, 1.08, -0.015, 1.12, 0.16, 0.78, kaioBlue, kaioTutor);
  addCube(0, 0.72, 0, 0.88, 0.62, 0.7, kaioBlue, kaioTutor);
  for (const side of [-1,1]) {
    addCube(side*0.72, 2.12, 0, 0.42, 1.12, 0.52, kaioOrange, kaioTutor);
    addCube(side*0.72, 1.58, -0.015, 0.46, 0.18, 0.56, kaioBlue, kaioTutor);
    addCube(side*0.28, 0.22, -0.02, 0.46, 0.34, 0.72, kaioWhite, kaioTutor);
  }
  addCube(0, 3.05, 0, 0.95, 0.95, 0.9, kaioSkin, kaioTutor);
  addCube(-0.22, 3.12, -0.48, 0.28, 0.18, 0.06, kaioGlasses, kaioTutor);
  addCube(0.22, 3.12, -0.48, 0.28, 0.18, 0.06, kaioGlasses, kaioTutor);
  addCube(0, 3.12, -0.5, 0.18, 0.06, 0.05, kaioGlasses, kaioTutor);
  addCube(0, 2.76, -0.47, 0.42, 0.2, 0.12, kaioWhite, kaioTutor);
  addCube(-0.18, 2.83, -0.52, 0.2, 0.08, 0.06, kaioFaceMat, kaioTutor);
  addCube(0.18, 2.83, -0.52, 0.2, 0.08, 0.06, kaioFaceMat, kaioTutor);
  addCube(0, 3.62, 0, 1.12, 0.2, 1.02, kaioOrange, kaioTutor);
  addCube(0, 3.72, -0.02, 0.9, 0.08, 0.82, kaioBlue, kaioTutor);
  const kaioNpcX = 5, kaioNpcZ = 1;
  kaioTutor.position.set(kaioNpcX, (kaioPlanetSurfaceAt(kaioNpcX, kaioNpcZ) ?? 118) - kaioPlanetCenter.y, kaioNpcZ);
  kaioPlanet.add(kaioTutor);
  const kaioMarker = new THREE.Mesh(new THREE.OctahedronGeometry(0.38), new THREE.MeshBasicMaterial({ color: 0xffdc68 }));
  kaioMarker.position.set(kaioNpcX, kaioTutor.position.y + 4.5, kaioNpcZ); kaioPlanet.add(kaioMarker);

  const treeSpots = [];
  for (let ix = -58; ix <= 58; ix += 6) {
    for (let iz = -58; iz <= 58; iz += 6) {
      const x = ix * 2 + ((iz * 7) % 5);
      const z = iz * 2 + ((ix * 3) % 5);
      const distance = Math.hypot(x, z);
      const variation = Math.abs((ix * 17 + iz * 31) % 11);
      if (distance > 10 && distance < 108 && variation > 2) treeSpots.push([x, z]);
    }
  }
  const treeColliders = [];
  for (const [x, z] of treeSpots) {
    const groundY = surfaceAt(x, z);
    if (groundY === null || groundY > 2.2 || (Math.abs(x) < 4.5 && Math.abs(z) < 4.5)) continue;
    const height = 2.2 + ((Math.abs(x * 3 + z * 5) % 3) * 0.35);
    addCube(x, groundY + height / 2, z, 0.72, height, 0.72, treeTrunk);
    treeColliders.push({ x, z, radius: 1.2, minY: groundY, maxY: groundY + height + 2.0 });
    const crownY = groundY + height + 0.55;
    addCube(x, crownY, z, 2.3, 1.2, 2.3, leafDark);
    addCube(x - 0.85, crownY - 0.35, z, 1.2, 1.1, 1.2, leafLight);
    addCube(x + 0.85, crownY - 0.35, z, 1.2, 1.1, 1.2, leafLight);
    addCube(x, crownY + 0.85, z, 1.25, 0.9, 1.25, leafLight);
    addCube(x - 0.62, crownY + 0.48, z - 0.62, 0.9, 0.78, 0.9, leafLight);
    addCube(x + 0.62, crownY + 0.48, z + 0.62, 0.9, 0.78, 0.9, leafDark);
  }

  // Small cube outcrops make the low hills and coastline less uniform.
  for (const [x, z, size] of [[-65,8,3], [58,50,3.5], [-24,-64,2.8], [68,-12,3.2], [-72,-42,2.6], [12,72,3]]) {
    const groundY = surfaceAt(x, z);
    if (groundY !== null) addCube(x, groundY + size * 0.3, z, size, size * 0.6, size, rockMat);
  }

  // Training dummy hidden behind the north-west mountain, built only from cubes.
  const dummyX = -60;
  const dummyZ = -57;
  const dummyGround = surfaceAt(dummyX, dummyZ) ?? 0.38;
  const dummy = new THREE.Group();
  const dummyWood = new THREE.MeshStandardMaterial({ color: 0x98633b, roughness: 1 });
  const dummyDark = new THREE.MeshStandardMaterial({ color: 0x49352a, roughness: 1 });
  const dummyCloth = new THREE.MeshStandardMaterial({ color: 0x8a3028, roughness: 1 });
  const dummyHead = new THREE.MeshStandardMaterial({ color: 0xb9824d, roughness: 1 });
  addCube(0, 1.45, 0, 0.62, 1.35, 0.42, dummyCloth, dummy);
  addCube(0, 2.42, 0, 0.72, 0.62, 0.62, dummyHead, dummy);
  addCube(0, 0.08, 0, 0.72, 0.16, 0.72, dummyDark, dummy);
  addCube(0, 0.82, 0, 0.22, 1.5, 0.22, dummyWood, dummy);
  const dummyArms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.52, 1.92, 0);
    dummy.add(arm);
    addCube(0, -0.38, 0, 0.24, 0.9, 0.28, dummyWood, arm);
    dummyArms.push(arm);
  }
  addCube(0, 3.0, 0, 0.9, 0.16, 0.75, dummyDark, dummy);
  addCube(-0.22, 2.4, -0.32, 0.08, 0.08, 0.04, dummyDark, dummy);
  addCube(0.22, 2.4, -0.32, 0.08, 0.08, 0.04, dummyDark, dummy);
  dummy.position.set(dummyX, dummyGround, dummyZ);
  dummy.scale.setScalar(1.5);
  dummy.rotation.y = Math.PI;
  scene.add(dummy);

  // Spawn pad: beveled white tile and a restrained geometric sun emblem.
  const pad = new THREE.Group();
  const padBase = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 0.56, 5.2),
    new THREE.MeshStandardMaterial({ color: 0xe6e9ed, roughness: 0.7 })
  );
  padBase.position.y = 0.16;
  padBase.castShadow = true; padBase.receiveShadow = true;
  pad.add(padBase);
  const top = new THREE.Mesh(
    new THREE.BoxGeometry(4.92, 0.035, 4.92),
    new THREE.MeshStandardMaterial({ color: 0xf5f6f7, roughness: 0.78 })
  );
  top.position.y = 0.46;
  top.receiveShadow = true;
  pad.add(top);
  const emblem = new THREE.Group();
  const ink = new THREE.MeshStandardMaterial({ color: 0x202a33, roughness: 0.9 });
  const markBars = [
    [0,0.487,-0.88,1.8,0.035,0.12],
    [0,0.487,0.88,1.8,0.035,0.12],
    [-0.88,0.487,0,0.12,0.035,1.8],
    [0.88,0.487,0,0.12,0.035,1.8]
  ];
  for (const [x,y,z,w,h,d] of markBars) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), ink);
    bar.position.set(x,y,z);
    emblem.add(bar);
  }
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.58,0.04,0.58), ink);
  core.position.set(0,0.49,0);
  emblem.add(core);
  pad.add(emblem);
  pad.position.set(0, 0, 0);
  scene.add(pad);

  // Simple block avatar: one rectangular prism for the torso and each limb.
  const avatar = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xf0b98a, roughness: 0.88 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0xf07828, roughness: 0.86 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x2459a8, roughness: 0.88 });
  const faceMat = new THREE.MeshStandardMaterial({ color: 0x454e5c, roughness: 0.9 });
  const box = (parent, w, h, d, mat, y=0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
    mesh.position.y = y; mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  };

  // One solid rectangular torso, with the shortened neck and lowered head.
  box(avatar, 1.42, 1.5, 0.68, shirt, 2.48);
  box(avatar, 0.36, 0.16, 0.36, skin, 3.22);
  box(avatar, 0.82, 0.82, 0.78, skin, 3.68);

  // Volumetric block hairstyle: a raised crown, staggered top locks and a
  // visible fringe/sideburns. Every lock is real geometry, not a head recolor.
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x30251f, roughness: 0.92 });
  const hairGroup = new THREE.Group();
  avatar.add(hairGroup);
  const hairBox = (w, h, d, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hairMat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    hairGroup.add(mesh);
    return mesh;
  };
  // Raised crown, clearly above the head silhouette.
  hairBox(0.88, 0.2, 0.84, 0, 4.17, 0);
  // Staggered rectangular tufts across the crown.
  hairBox(0.28, 0.16, 0.3, -0.29, 4.29, -0.12);
  hairBox(0.28, 0.16, 0.3, 0.02, 4.29, 0.08);
  hairBox(0.28, 0.16, 0.3, 0.3, 4.29, -0.1);
  hairBox(0.24, 0.12, 0.28, -0.16, 4.39, 0.12);
  hairBox(0.24, 0.12, 0.28, 0.16, 4.39, 0.12);
  // Uneven fringe on the face and short rectangular side locks.
  hairBox(0.3, 0.25, 0.18, -0.24, 3.98, -0.45);
  hairBox(0.28, 0.19, 0.18, 0.12, 4.01, -0.45);
  hairBox(0.18, 0.42, 0.72, -0.43, 3.83, 0);
  hairBox(0.18, 0.34, 0.72, 0.43, 3.87, 0);
  // Back of the hairstyle: layered rectangular locks covering the rear of the head.
  hairBox(0.3, 0.34, 0.18, -0.25, 3.78, 0.45);
  hairBox(0.3, 0.4, 0.18, 0.06, 3.81, 0.45);
  hairBox(0.3, 0.32, 0.18, 0.34, 3.76, 0.45);
  hairBox(0.42, 0.16, 0.18, -0.18, 3.53, 0.45);
  hairBox(0.42, 0.16, 0.18, 0.22, 3.55, 0.45);
  for (const x of [-0.19, 0.19]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.075,0.075,0.025), faceMat);
    eye.position.set(x,3.76,-0.405); avatar.add(eye);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.18,0.035,0.025), faceMat);
  mouth.position.set(0,3.52,-0.405); avatar.add(mouth);

  const limbs = [];
  function makeLeg(x) {
    const hip = new THREE.Group();
    hip.position.set(x,1.78,0);
    avatar.add(hip);
    box(hip, 0.54, 1.86, 0.58, pants, -0.85);
    box(hip, 0.62, 0.28, 0.68, new THREE.MeshStandardMaterial({ color: 0x26364d, roughness: 0.8 }), -1.62);
    limbs.push({ hip, side: x < 0 ? -1 : 1, leg: true });
  }
  function makeArm(x) {
    const shoulder = new THREE.Group();
    shoulder.position.set(x,3.3,0);
    avatar.add(shoulder);
    // One continuous rectangular arm with a clean horizontal material split.
    const armGeometry = new THREE.BoxGeometry(0.54, 1.3, 0.56, 1, 2, 1).toNonIndexed();
    armGeometry.clearGroups();
    const positions = armGeometry.attributes.position;
    let activeMaterial = -1;
    let groupStart = 0;
    for (let vertex = 0; vertex < positions.count; vertex += 3) {
      const centerY = (
        positions.getY(vertex) +
        positions.getY(vertex + 1) +
        positions.getY(vertex + 2)
      ) / 3;
      const materialIndex = centerY < 0 ? 1 : 0;
      if (materialIndex !== activeMaterial) {
        if (activeMaterial !== -1) {
          armGeometry.addGroup(groupStart, vertex - groupStart, activeMaterial);
        }
        activeMaterial = materialIndex;
        groupStart = vertex;
      }
    }
    armGeometry.addGroup(groupStart, positions.count - groupStart, activeMaterial);
    const arm = new THREE.Mesh(armGeometry, [shirt, skin]);
    arm.position.y = -0.65;
    arm.castShadow = true;
    arm.receiveShadow = true;
    shoulder.add(arm);
    addCube(0, -1.18, 0, 0.58, 0.18, 0.6, new THREE.MeshStandardMaterial({ color: 0x2859a0, roughness: 0.82 }), shoulder);
    limbs.push({ hip: shoulder, side: x < 0 ? -1 : 1, leg: false });
  }
  makeLeg(-0.27); makeLeg(0.27);
  makeArm(-0.91); makeArm(0.91);
  const giBelt = new THREE.MeshStandardMaterial({ color: 0x1f4f9b, roughness: 0.8 });
  box(avatar, 1.45, 0.2, 0.72, giBelt, 1.78);
  box(avatar, 0.24, 0.24, 0.08, new THREE.MeshStandardMaterial({ color: 0xffd34e, metalness: 0.18, roughness: 0.55 }), 1.78).position.z = -0.4;
  const trainingWeights = new THREE.Group();
  const weightMetal = new THREE.MeshStandardMaterial({ color: 0x4c5962, metalness: 0.72, roughness: 0.38 });
  const weightTrim = new THREE.MeshStandardMaterial({ color: 0xd2a94c, metalness: 0.65, roughness: 0.42 });
  for (const side of [-1, 1]) {
    addCube(side * 0.91, 2.68, 0, 0.66, 0.22, 0.64, weightMetal, trainingWeights);
    addCube(side * 0.91, 2.68, -0.01, 0.68, 0.06, 0.66, weightTrim, trainingWeights);
    addCube(side * 0.27, 0.22, 0, 0.66, 0.22, 0.66, weightMetal, trainingWeights);
    addCube(side * 0.27, 0.22, -0.01, 0.68, 0.06, 0.68, weightTrim, trainingWeights);
  }
  avatar.add(trainingWeights); trainingWeights.visible = false;
  const spawnPosition = new THREE.Vector3(0, 0.5575, 0);
  avatar.position.copy(spawnPosition);
  scene.add(avatar);

  // Browser-hosted multiplayer: the room owner relays WebRTC peer states.
  const multiplayerToggle = document.querySelector("#multiplayer-toggle");
  const multiplayerPanel = document.querySelector("#multiplayer-panel");
  const multiplayerClose = document.querySelector("#multiplayer-close");
  const multiplayerHostButton = document.querySelector("#multiplayer-host");
  const multiplayerJoinButton = document.querySelector("#multiplayer-join");
  const multiplayerCodeInput = document.querySelector("#multiplayer-code");
  const multiplayerRoom = document.querySelector("#multiplayer-room");
  const multiplayerRoomCode = document.querySelector("#multiplayer-room-code");
  const multiplayerStatus = document.querySelector("#multiplayer-status");
  const multiplayerCopyButton = document.querySelector("#multiplayer-copy");
  const multiplayerLeaveButton = document.querySelector("#multiplayer-leave");
  const remotePlayers = new Map();
  const peerConnections = new Map();
  let multiplayerPeer = null;
  let multiplayerHostConnection = null;
  let multiplayerRoomId = "";
  let multiplayerIsHost = false;
  let lastNetworkSend = 0;
  const remoteAbilityEffects = [];
  const beamClashEffects = [];

  function setMultiplayerPanel(open) {
    multiplayerPanel.inert = !open;
    multiplayerPanel.setAttribute("aria-hidden", String(!open));
    multiplayerToggle.setAttribute("aria-expanded", String(open));
  }
  function setMultiplayerStatus(message) {
    multiplayerStatus.textContent = message;
  }
  function broadcastAbility(kind, charge = 0) {
    if (!multiplayerPeer || multiplayerPeer.destroyed) return;
    sendToRoom({ type: "ability", id: multiplayerPeer.id, kind, charge, color: abilityColorInput.value });
  }
  function createRemotePlayer(id, state) {
    if (!id || id === multiplayerPeer?.id) return null;
    let remote = remotePlayers.get(id);
    if (!remote) {
      const model = avatar.clone(true);
      model.traverse(object => {
        if (!object.isMesh) return;
        if (Array.isArray(object.material)) object.material = object.material.map(material => material.clone());
        else if (object.material) object.material = object.material.clone();
      });
      model.scale.setScalar(0.94);
      scene.add(model);
      remote = { model, target: new THREE.Vector3(), yaw: 0 };
      remotePlayers.set(id, remote);
    }
    if (state && Number.isFinite(state.x) && Number.isFinite(state.y) && Number.isFinite(state.z)) {
      remote.target.set(
        THREE.MathUtils.clamp(state.x, -1000, 1000),
        THREE.MathUtils.clamp(state.y, -100, 300),
        THREE.MathUtils.clamp(state.z, -1000, 1000)
      );
      remote.yaw = Number.isFinite(state.yaw) ? state.yaw : 0;
    }
    return remote;
  }
  function removeRemotePlayer(id) {
    const remote = remotePlayers.get(id);
    if (!remote) return;
    scene.remove(remote.model);
    remote.model.traverse(object => {
      if (!object.isMesh) return;
      if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
      else object.material?.dispose?.();
    });
    remotePlayers.delete(id);
  }
  function getLocalNetworkState() {
    return {
      x: avatar.position.x, y: avatar.position.y, z: avatar.position.z,
      yaw: avatar.rotation.y, flying: isFlying === true
    };
  }
  function sendToRoom(message) {
    if (multiplayerIsHost) {
      for (const connection of peerConnections.values()) {
        if (connection.open) connection.send(message);
      }
    } else if (multiplayerHostConnection?.open) {
      multiplayerHostConnection.send(message);
    }
  }
  function handlePeerMessage(message, senderId) {
    if (!message || typeof message !== "object") return;
    if (message.type === "player-state" && typeof message.id === "string") {
      if (message.id === multiplayerPeer?.id) return;
      createRemotePlayer(message.id, message.state);
      return;
    }
    if (message.type === "player-left" && typeof message.id === "string") {
      removeRemotePlayer(message.id);
      return;
    }
    if (message.type === "ability" && typeof message.id === "string" && message.id !== multiplayerPeer?.id) {
      const kind = message.kind === "kame" ? "kame" : message.kind === "ki" ? "ki" : null;
      const charge = Number.isFinite(message.charge) ? THREE.MathUtils.clamp(message.charge, 0, 1.4) : 0;
      const color = typeof message.color === "string" && /^#[0-9a-f]{6}$/i.test(message.color) ? message.color : "#42bfff";
      if (kind) spawnRemoteAbility(message.id, kind, charge, color);
    }
  }
  function attachHostConnection(connection) {
    if (peerConnections.size >= 3) {
      connection.close();
      setMultiplayerStatus("Sala cheia. O limite atual é de 4 jogadores contando o anfitrião.");
      return;
    }
    peerConnections.set(connection.peer, connection);
    connection.on("open", () => {
      connection.send({ type: "player-state", id: multiplayerPeer.id, state: getLocalNetworkState() });
      for (const [id, remote] of remotePlayers) {
        connection.send({ type: "player-state", id, state: {
          x: remote.model.position.x, y: remote.model.position.y, z: remote.model.position.z,
          yaw: remote.model.rotation.y
        }});
      }
      setMultiplayerStatus("Sala ativa. Compartilhe o código para outros jogadores entrarem.");
    });
    connection.lastAttackAt = 0;
    connection.on("data", message => {
      if (!message || typeof message !== "object") return;
      if (message.type === "ability") {
        const now = performance.now();
        if (now - connection.lastAttackAt < 300 || !["ki","kame"].includes(message.kind)) return;
        const safeMessage = { type: "ability", id: connection.peer, kind: message.kind,
          charge: Number.isFinite(message.charge) ? THREE.MathUtils.clamp(message.charge, 0, 1.4) : 0,
          color: typeof message.color === "string" && /^#[0-9a-f]{6}$/i.test(message.color) ? message.color : "#42bfff" };
        connection.lastAttackAt = now;
        handlePeerMessage(safeMessage, connection.peer);
        sendToRoom(safeMessage);
        return;
      }
      if (message.type !== "state") return;
      const state = message.state;
      if (!state || ![state.x,state.y,state.z,state.yaw].every(Number.isFinite)) return;
      const safeState = {
        x: THREE.MathUtils.clamp(state.x, -1000, 1000),
        y: THREE.MathUtils.clamp(state.y, -100, 300),
        z: THREE.MathUtils.clamp(state.z, -1000, 1000),
        yaw: state.yaw,
        flying: state.flying === true
      };
      createRemotePlayer(connection.peer, safeState);
      sendToRoom({ type: "player-state", id: connection.peer, state: safeState });
    });
    const close = () => {
      peerConnections.delete(connection.peer);
      removeRemotePlayer(connection.peer);
      sendToRoom({ type: "player-left", id: connection.peer });
      setMultiplayerStatus("Um participante saiu da sala.");
    };
    connection.on("close", close);
    connection.on("error", error => setMultiplayerStatus("Falha na conexão: " + (error?.message || "erro de rede")));
  }
  function cleanupMultiplayer(message = "Conexão encerrada.") {
    const oldPeer = multiplayerPeer;
    multiplayerPeer = null;
    multiplayerHostConnection = null;
    multiplayerIsHost = false;
    multiplayerRoomId = "";
    for (const connection of peerConnections.values()) connection.close();
    peerConnections.clear();
    for (const id of [...remotePlayers.keys()]) removeRemotePlayer(id);
    if (oldPeer && !oldPeer.destroyed) oldPeer.destroy();
    multiplayerRoom.hidden = true;
    multiplayerLeaveButton.hidden = true;
    multiplayerHostButton.disabled = false;
    multiplayerJoinButton.disabled = false;
    multiplayerCodeInput.disabled = false;
    setMultiplayerStatus(message);
  }
  function createRoomCode() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    return [...bytes].map(value => alphabet[value % alphabet.length]).join("").toLowerCase();
  }
  function startHostRoom() {
    if (!window.Peer) {
      setMultiplayerStatus("Não foi possível carregar o módulo de conexão. Atualize a página.");
      return;
    }
    cleanupMultiplayer("Preparando sua sala...");
    const roomId = createRoomCode();
    multiplayerIsHost = true;
    multiplayerRoomId = roomId;
    multiplayerHostButton.disabled = true;
    multiplayerJoinButton.disabled = true;
    multiplayerCodeInput.disabled = true;
    setMultiplayerStatus("Conectando ao serviço de sinalização...");
    const peer = new Peer(roomId, { debug: 0 });
    multiplayerPeer = peer;
    peer.on("open", id => {
      multiplayerRoomCode.textContent = id.toUpperCase();
      multiplayerRoom.hidden = false;
      multiplayerLeaveButton.hidden = false;
      setMultiplayerStatus("Sala criada! Envie o código para seus amigos.");
    });
    peer.on("connection", attachHostConnection);
    peer.on("error", error => {
      const reason = error?.type === "unavailable-id" ? "Código ocupado. Tente criar outra sala." : "Falha ao criar sala: " + (error?.type || error?.message || "erro de conexão");
      cleanupMultiplayer(reason);
    });
    peer.on("disconnected", () => setMultiplayerStatus("Conexão de sinalização perdida. A sala pode ficar inacessível para novos jogadores."));
  }
  function joinRoom() {
    if (!window.Peer) {
      setMultiplayerStatus("Não foi possível carregar o módulo de conexão. Atualize a página.");
      return;
    }
    const roomId = multiplayerCodeInput.value.trim().toLowerCase();
    if (!/^[a-z2-9]{6}$/.test(roomId)) {
      setMultiplayerStatus("Digite um código válido de 6 caracteres.");
      return;
    }
    cleanupMultiplayer("Conectando à sala...");
    multiplayerHostButton.disabled = true;
    multiplayerJoinButton.disabled = true;
    multiplayerCodeInput.disabled = true;
    multiplayerRoomId = roomId;
    const peer = new Peer({ debug: 0 });
    multiplayerPeer = peer;
    peer.on("open", () => {
      const connection = peer.connect(roomId, { reliable: true });
      multiplayerHostConnection = connection;
      connection.on("open", () => {
        multiplayerRoomCode.textContent = roomId.toUpperCase();
        multiplayerRoom.hidden = false;
        multiplayerLeaveButton.hidden = false;
        connection.send({ type: "state", state: getLocalNetworkState() });
        setMultiplayerStatus("Conectado! Seu personagem está sincronizado com a sala.");
      });
      connection.on("data", message => handlePeerMessage(message, connection.peer));
      connection.on("close", () => cleanupMultiplayer("O anfitrião encerrou a sala ou perdeu a conexão."));
      connection.on("error", error => setMultiplayerStatus("Falha na conexão: " + (error?.message || "erro de rede")));
    });
    peer.on("error", error => {
      cleanupMultiplayer(error?.type === "peer-unavailable"
        ? "Sala não encontrada ou anfitrião offline. Confira o código e tente novamente."
        : "Não foi possível estabelecer a conexão: " + (error?.type || error?.message || "erro"));
    });
  }
  multiplayerToggle.addEventListener("click", () => setMultiplayerPanel(multiplayerPanel.getAttribute("aria-hidden") !== "false"));
  multiplayerClose.addEventListener("click", () => setMultiplayerPanel(false));
  multiplayerHostButton.addEventListener("click", startHostRoom);
  multiplayerJoinButton.addEventListener("click", joinRoom);
  multiplayerLeaveButton.addEventListener("click", () => cleanupMultiplayer(multiplayerIsHost ? "Sala encerrada pelo anfitrião." : "Você saiu da sala."));
  multiplayerCopyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(multiplayerRoomCode.textContent);
      setMultiplayerStatus("Código copiado. Envie para seus amigos!");
    } catch {
      setMultiplayerStatus("Não foi possível copiar automaticamente. Selecione o código e copie.");
    }
  });
  addEventListener("beforeunload", () => {
    if (multiplayerPeer && !multiplayerPeer.destroyed) multiplayerPeer.destroy();
  });
  // Quest NPCs and their island encounters.
  const questDefinitions = [
    { id: "island-1", island: 0, name: "Kaio", title: "Ameaça nas nuvens", enemyName: "Saqueador", hp: 110, reward: 180, color: 0x9a513b, offset: [14, 2] },
    { id: "island-2", island: 1, name: "Mestre Ryo", title: "Prova de força", enemyName: "Guardião de Pedra", hp: 190, reward: 260, color: 0x777d83, offset: [-14, 2] },
    { id: "island-3", island: 2, name: "Lina", title: "Perigo no santuário", enemyName: "Sentinela", hp: 280, reward: 360, color: 0x397c9e, offset: [2, -14] },
    { id: "island-4", island: 3, name: "Ancião Kaito", title: "O desafio final", enemyName: "Colosso Celeste", hp: 520, reward: 650, color: 0x8a4e9f, offset: [-2, 16], boss: true }
  ];
  const questCharacters = questDefinitions.map(q => {
    const island = islandDefinitions[q.island];
    const npc = new THREE.Group();
    const cloth = new THREE.MeshStandardMaterial({ color: [0x347fae,0x7655a5,0x397e62,0xb58a3b][q.island], roughness: 0.88 });
    const trim = new THREE.MeshStandardMaterial({ color: [0xd9e9f2,0xe5d4ff,0xd9efbd,0xffe0a0][q.island], metalness: 0.18, roughness: 0.55 });
    const npcBoots = new THREE.MeshStandardMaterial({ color: 0x34343d, roughness: 0.95 });
    addCube(0, 1.9, 0, 1.12, 1.72, 0.76, cloth, npc);
    addCube(0, 1.05, -0.015, 1.18, 0.12, 0.8, trim, npc);
    addCube(0, 2.85, 0, 0.88, 0.88, 0.82, skin, npc);
    addCube(0, 3.34, 0.015, 0.98, 0.22, 0.9, hairMat, npc);
    addCube(-0.2, 2.9, -0.425, 0.1, 0.11, 0.04, faceMat, npc);
    addCube(0.2, 2.9, -0.425, 0.1, 0.11, 0.04, faceMat, npc);
    addCube(0, 2.62, -0.43, 0.24, 0.055, 0.04, faceMat, npc);
    for (const side of [-1,1]) {
      addCube(side*0.76, 2.35, 0, 0.42, 0.5, 0.82, trim, npc);
      addCube(side*0.79, 1.78, 0, 0.34, 0.95, 0.48, cloth, npc);
      addCube(side*0.3, 0.43, 0, 0.42, 0.82, 0.54, npcBoots, npc);
      addCube(side*0.3, 0.12, -0.1, 0.48, 0.2, 0.72, trim, npc);
    }
    addCube(0, 1.1, -0.405, 0.24, 0.3, 0.08, trim, npc);
    const marker = new THREE.Group();
    const markerMat = new THREE.MeshBasicMaterial({ color: 0xffd34e });
    addCube(0, 0, 0, 0.22, 0.78, 0.22, markerMat, marker);
    addCube(0, -0.52, 0, 0.22, 0.22, 0.22, markerMat, marker);
    marker.position.y = 4.15; npc.add(marker);
    npc.position.set(island.x, (surfaceAt(island.x, island.z) ?? island.height) - 0.02, island.z);
    scene.add(npc);

    const enemy = new THREE.Group();
    const enemyMat = new THREE.MeshStandardMaterial({ color: q.color, roughness: 0.78, metalness: q.boss ? 0.28 : 0.08 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x252d38, roughness: 0.9 });
    const armor = new THREE.MeshStandardMaterial({ color: q.boss ? 0x33243f : 0x4c5660, metalness: 0.62, roughness: 0.38 });
    const eyes = new THREE.MeshStandardMaterial({ color: q.boss ? 0xffb34e : 0xff5c4d, emissive: q.boss ? 0x9a4210 : 0x8d1008, emissiveIntensity: 1.4 });
    const s = q.boss ? 1.65 : 1;
    addCube(0, 1.8*s, 0, 1.25*s, 1.6*s, 0.82*s, enemyMat, enemy);
    addCube(0, 2.95*s, 0, 1.02*s, 1.02*s, 0.9*s, enemyMat, enemy);
    addCube(-0.23*s, 3.05*s, -0.47*s, 0.14*s, 0.14*s, 0.06, eyes, enemy);
    addCube(0.23*s, 3.05*s, -0.47*s, 0.14*s, 0.14*s, 0.06, eyes, enemy);
    addCube(0, 2.62*s, -0.48*s, 0.34*s, 0.12*s, 0.08, dark, enemy);
    addCube(0, 1.95*s, -0.45*s, 0.62*s, 0.7*s, 0.12, armor, enemy);
    addCube(0, 1.95*s, -0.53*s, 0.22*s, 0.24*s, 0.08, eyes, enemy);
    for (const side of [-1,1]) {
      addCube(side*0.8*s, 1.9*s, 0, 0.48*s, 1.4*s, 0.58*s, enemyMat, enemy);
      addCube(side*0.34*s, 0.52*s, 0, 0.48*s, 1.0*s, 0.56*s, dark, enemy);
      addCube(side*0.82*s, 2.75*s, 0, 0.58*s, 0.42*s, 0.72*s, armor, enemy);
      addCube(side*0.52*s, 3.48*s, 0, 0.22*s, 0.62*s, 0.22*s, armor, enemy);
    }
    for (const side of [-1,1]) addCube(side*0.38*s, 3.48*s, -0.02, 0.24*s, 0.48*s, 0.24*s, armor, enemy);
    const hpFill = addCube(0, 4*s, -0.08, 1.8*s, 0.1, 0.05, new THREE.MeshBasicMaterial({color:0xf04455}), enemy);
    const ex = island.x + q.offset[0], ez = island.z + q.offset[1];
    const spawnOffsets = q.boss ? [[0,0],[9,-7]] : [[0,0],[-8,-6],[8,-7]];
    const mobs = spawnOffsets.map(([ox,oz], index) => {
      const model = index === 0 ? enemy : enemy.clone(true);
      const mx = ex + ox, mz = ez + oz;
      model.position.set(mx, surfaceAt(mx,mz) ?? island.height, mz);
      model.visible = true;
      scene.add(model);
      const bar = model === enemy ? hpFill : model.children.find(child => child.isMesh && child.geometry?.parameters?.height === 0.1);
      return { model, hp:q.hp, maxHp:q.hp, alive:true, respawnAt:0, attackCooldown:0.8 + index*0.35, hpFill:bar, homeX:mx, homeZ:mz };
    });
    const requiredKills = q.boss ? 2 : 3;
    return {...q, requiredKills, kills:0, npc, marker, enemy, mobs, npcX:island.x, npcZ:island.z, enemyX:ex, enemyZ:ez, hpFill, currentHp:q.hp, defeated:false};
  });

  // Orbit camera and keyboard movement.
  const keys = new Set();
  const pauseMenu = document.querySelector("#pause-menu");
  const pauseToggle = document.querySelector("#pause-toggle");
  const resumeButton = document.querySelector("#resume-game");
  const resetButton = document.querySelector("#reset-player");
  const sprintButton = document.querySelector("#sprint-button");
  let sprintRequested = false;
  let sprintToggleRequested = false;
  let sprintButtonHeld = false;
  let isSprinting = false;
  let isPaused = false;
  let yaw = 0.42, pitch = 0.3, distance = 14;
  let dragging = false, lastX = 0, lastY = 0;
  let grounded = true;
  let verticalVelocity = 0;
  let groundY = avatar.position.y;
  let isFlying = false;
  const flightUnlockLevel = 9;
  const flightSpeed = 22;
  const baseFlightCeiling = 60;
  const advancedFlightCeiling = 150;
  const highAltitudeQuestId = "island-4";
  const getFlightCeiling = () => completedQuestIds.includes(highAltitudeQuestId) ? advancedFlightCeiling : baseFlightCeiling;
  function toggleFlight() {
    if (isPaused || level < flightUnlockLevel) return;
    isFlying = !isFlying;
    verticalVelocity = 0;
    grounded = !isFlying;
    if (!isFlying) grounded = false;
    refreshAbilities();
  }
  const jumpSpeed = 8.5;
  const gravity = 22;
  const target = new THREE.Vector3();
  function setPaused(paused) {
    isPaused = paused;
    keys.clear();
    sprintRequested = false;
    sprintToggleRequested = false;
    sprintButtonHeld = false;
    isSprinting = false;
    sprintButton.setAttribute("aria-pressed", "false");
    sprintButton.textContent = "CORRER";
    dragging = false;
    pauseMenu.inert = !paused;
    pauseMenu.setAttribute("aria-hidden", String(!paused));
    pauseToggle.setAttribute("aria-label", paused ? "Abrir jogo" : "Pausar jogo");
    pauseToggle.querySelector("span").textContent = paused ? "▶" : "Ⅱ";
    pauseToggle.lastElementChild.textContent = paused ? "RETOMAR" : "PAUSAR";
    if (paused) resumeButton.focus();
    else pauseToggle.focus();
  }

  pauseToggle.addEventListener("click", () => setPaused(!isPaused));
  resumeButton.addEventListener("click", () => setPaused(false));
  const stopSprint = () => {
    sprintButtonHeld = false;
    sprintRequested = sprintToggleRequested || keys.has("ControlLeft") || keys.has("ControlRight");
    sprintButtonHeld = false;
    sprintButton.setAttribute("aria-pressed", "false");
    sprintButton.textContent = "CORRER";
  };
  sprintButton.addEventListener("pointerdown", event => {
    if (isPaused) return;
    event.preventDefault();
    sprintButtonHeld = true;
    sprintRequested = true;
    sprintButton.setPointerCapture(event.pointerId);
    sprintButton.setAttribute("aria-pressed", "true");
    sprintButton.textContent = "CORRENDO";
  });
  sprintButton.addEventListener("pointerup", stopSprint);
  sprintButton.addEventListener("pointercancel", stopSprint);
  sprintButton.addEventListener("lostpointercapture", stopSprint);
  resetButton.addEventListener("click", () => {
    avatar.position.copy(spawnPosition);
    avatar.rotation.set(0, 0, 0);
    grounded = true;
    verticalVelocity = 0;
    groundY = avatar.position.y;
    for (const limb of limbs) limb.hip.rotation.set(0, 0, 0);
    setPaused(false);
  });

  const keyDown = e => {
    if (e.target?.closest?.("input, textarea, select, [contenteditable=true]")) return;
    if (e.code === "Escape" || e.code === "KeyP") {
      e.preventDefault();
      if (!e.repeat) setPaused(!isPaused);
      return;
    }
    if (e.code === "Tab") {
      e.preventDefault();
      if (!isPaused && !e.repeat) {
        sprintToggleRequested = !sprintToggleRequested;
        sprintRequested = sprintToggleRequested || sprintButtonHeld || keys.has("ControlLeft") || keys.has("ControlRight");
      }
      return;
    }
    if (isPaused) {
      e.preventDefault();
      return;
    }
    if (["Space","KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","ControlLeft","ControlRight"].includes(e.code)) e.preventDefault();
    if (e.code === "Digit1" && !e.repeat) { e.preventDefault(); fireKi(); }
    if (e.code === "Digit2" && !e.repeat) { e.preventDefault(); startKameCharge(); }
    if (e.code === "Digit3" && !e.repeat) { e.preventDefault(); toggleKaioken(); }
    if (e.code === "Digit4" && !e.repeat) { e.preventDefault(); toggleSuperSaiyan(); }
    if (e.code === "KeyV" && !e.repeat) toggleFlight();
    if ((e.code === "ControlLeft" || e.code === "ControlRight") && !e.repeat) sprintRequested = true;
    if (e.code === "KeyE" && !e.repeat) { e.preventDefault(); interactWithQuestNpc(); }
    if (e.code === "Space" && !e.repeat && grounded) {
      grounded = false;
      verticalVelocity = jumpSpeed;
    }
    keys.add(e.code);
  };
  const keyUp = e => {
    keys.delete(e.code);
    if (e.code === "Digit2") releaseKameCharge();
    if (e.code === "ControlLeft" || e.code === "ControlRight") {
      if (!keys.has("ControlLeft") && !keys.has("ControlRight")) sprintRequested = sprintToggleRequested || sprintButtonHeld;
    }
  };
  addEventListener("keydown", keyDown);
  addEventListener("keyup", keyUp);
  addEventListener("blur", () => { keys.clear(); releaseKameCharge(); });
  const punchArm = limbs.find(limb => !limb.leg && limb.side === 1);
  const xpFill = document.querySelector("#xp-fill");
  const xpValue = document.querySelector("#xp-value");
  const levelValue = document.querySelector("#level-value");
  const energyFill = document.querySelector("#energy-fill");
  const energyValue = document.querySelector("#energy-value");
  const progressStorageKey = "teste-de-kamehameha:player-progress:v1";
  function loadPlayerProgress() {
    try {
      const raw = localStorage.getItem(progressStorageKey);
      if (!raw) return { xp: 0, level: 1, weights: false };
      const saved = JSON.parse(raw);
      const savedLevel = Number.isSafeInteger(saved.level) ? saved.level : 1;
      const savedXp = Number.isFinite(saved.xp) ? saved.xp : 0;
      return {
        level: THREE.MathUtils.clamp(savedLevel, 1, 100000),
        xp: THREE.MathUtils.clamp(savedXp, 0, 100000000),
        weights: saved.weights === true,
        equippedWeights: typeof saved.equippedWeights === "boolean" ? saved.equippedWeights : saved.weights === true,
        kiVariant: saved.kiVariant, kameVariant: saved.kameVariant, kaiokenVariant: saved.kaiokenVariant, saiyanVariant: saved.saiyanVariant
      };
    } catch {
      return { xp: 0, level: 1, weights: false };
    }
  }
  const savedProgress = loadPlayerProgress();
  let xp = savedProgress.xp;
  let level = savedProgress.level;
  let hasWeights = savedProgress.weights;
  let weightsEquipped = hasWeights && savedProgress.equippedWeights;
  trainingWeights.visible = weightsEquipped;
  let energy = 100;
  function savePlayerProgress() {
    try {
      localStorage.setItem(progressStorageKey, JSON.stringify({
        level, xp, weights: hasWeights, equippedWeights: weightsEquipped,
        kiVariant: selectedVariants?.ki ?? "balanced", kameVariant: selectedVariants?.kame ?? "standard",
        kaiokenVariant: selectedVariants?.kaioken ?? "x2", saiyanVariant: selectedVariants?.saiyan ?? "standard"
      }));
    } catch {
      // Progress remains playable if browser storage is disabled or full.
    }
  }
  addEventListener("pagehide", savePlayerProgress);
  let punchTime = 0;
  let dummyHitTime = 0;
  let cameraShake = 0;
  const punchDuration = 0.78;
  const chargeDuration = 0.42;
  const punchCost = 9;
  const shockwaves = [];
  const shockwaveGeometry = new THREE.TorusGeometry(0.58, 0.065, 7, 20);
  function requiredXp() { return 100 + (level - 1) * 50; }
  function refreshProgress() {
    const needed = requiredXp();
    xpFill.style.width = `${Math.min(100, xp / needed * 100)}%`;
    xpValue.textContent = `${xp} / ${needed}`;
    levelValue.textContent = String(level);
    energyFill.style.width = `${energy}%`;
    energyValue.textContent = `${Math.ceil(energy)} / 100`;
  }
  function gainPunchXp(amount = 20) {
    const awardedXp = Math.round(amount * (weightsEquipped ? 2.5 : 1));
    xp += awardedXp;
    while (xp >= requiredXp()) {
      xp -= requiredXp();
      level += 1;
      cameraShake = Math.max(cameraShake, 0.28 + level * 0.025);
    }
    savePlayerProgress();
    refreshProgress();
    return awardedXp;
  }
  const healthValue = document.querySelector("#health-value");
  const healthFill = document.querySelector("#health-fill");
  let playerHealth = 100, playerInvulnerability = 0;
  const questPanel = document.querySelector("#quest-panel");
  const questNpcName = document.querySelector("#quest-npc-name");
  const questTitle = document.querySelector("#quest-title");
  const questDescription = document.querySelector("#quest-description");
  const questStorageKey = "teste-de-kamehameha:quests:v1";
  const kaioTrainingStorageKey = "teste-de-kamehameha:kaio-training:v1";
  let kaioTraining = { accepted: false, completed: false };
  try {
    const savedTraining = JSON.parse(localStorage.getItem(kaioTrainingStorageKey) || "{}");
    kaioTraining = { accepted: savedTraining.accepted === true, completed: savedTraining.completed === true };
  } catch { /* Start the training again if its save is invalid. */ }
  let kaioTrainingTime = 0, kaiokenActive = false, nearbyKaioTutor = false;
  let completedQuestIds = [], activeQuestId = null, nearbyQuestNpc = null, savedQuestProgress = {};
  try {
    const saved = JSON.parse(localStorage.getItem(questStorageKey) || "{}");
    savedQuestProgress = saved;
    completedQuestIds = Array.isArray(saved.completed) ? saved.completed.filter(id => questDefinitions.some(q => q.id === id)) : [];
    activeQuestId = questDefinitions.some(q => q.id === saved.active) && !completedQuestIds.includes(saved.active) ? saved.active : null;
  } catch { completedQuestIds = []; activeQuestId = null; }
  const activeQuest = () => questCharacters.find(q => q.id === activeQuestId) ?? null;
  if (activeQuest()) {
    const q = activeQuest();
    q.kills = THREE.MathUtils.clamp(Number.isFinite(savedQuestProgress.kills) ? savedQuestProgress.kills : 0, 0, q.requiredKills);
    q.defeated = Boolean(savedQuestProgress.defeated) || q.kills >= q.requiredKills;
  }
  function saveQuests() {
    const q = activeQuest();
    try { localStorage.setItem(questStorageKey, JSON.stringify({active:activeQuestId,completed:completedQuestIds,kills:q?.kills,defeated:q?.defeated})); }
    catch { /* Optional persistence. */ }
  }
  function saveKaioTraining() {
    try { localStorage.setItem(kaioTrainingStorageKey, JSON.stringify(kaioTraining)); }
    catch { /* Optional persistence. */ }
  }
  function refreshQuestPanel() {
    if (nearbyKaioTutor) {
      questPanel.hidden = false;
      questNpcName.textContent = "SENHOR KAIO";
      questTitle.textContent = "Treinamento do Kaioken";
      if (level < 15) questDescription.textContent = "Alcance o nível 15 para receber os pesos e começar seu treinamento.";
      else if (kaioTraining.completed) questDescription.textContent = "Treinamento concluído! Kaioken desbloqueado. Pressione R para ativar.";
      else if (!hasWeights) questDescription.textContent = "Pressione E para receber os pesos de treino e iniciar sua missão.";
      else questDescription.textContent = kaiokenActive
        ? "Mantenha o Kaioken ativo por 8 segundos: " + kaioTrainingTime.toFixed(1) + " / 8.0 s."
        : "Missão: ative o Kaioken com R e mantenha a transformação por 8 segundos.";
      questPanel.classList.add("quest-nearby");
      return;
    }
    const q = nearbyQuestNpc || activeQuest(); questPanel.hidden = !q; if (!q) return;
    questNpcName.textContent = nearbyQuestNpc ? q.name : "MISSÃO ATIVA"; questTitle.textContent = q.title;
    if (completedQuestIds.includes(q.id)) questDescription.textContent = "Missão concluída. Obrigado pela ajuda!";
    else if (activeQuestId === q.id) questDescription.textContent = q.defeated ? "Objetivo concluído! Volte ao NPC e pressione E para receber a recompensa." : "Derrote " + q.enemyName + ": " + q.kills + " / " + q.requiredKills + ". Os inimigos restantes estão pela ilha.";
    else if (activeQuestId) questDescription.textContent = "Conclua sua missão atual antes de aceitar outra.";
    else questDescription.textContent = q.objective + " Pressione E para aceitar.";
    questPanel.classList.toggle("quest-nearby", Boolean(nearbyQuestNpc));
  }
  function interactWithKaio() {
    if (level < 15) {
      questDescription.textContent = "Volte quando alcançar o nível 15. Seu corpo ainda não está pronto para os pesos.";
      return;
    }
    if (!hasWeights) {
      hasWeights = true; weightsEquipped = true; trainingWeights.visible = true; savePlayerProgress();
      refreshEquipment();
    }
    if (!kaioTraining.accepted && !kaioTraining.completed) {
      kaioTraining.accepted = true; saveKaioTraining();
      questDescription.textContent = "Você recebeu os pesos! Ative o Kaioken com R e mantenha-o por 8 segundos.";
    } else if (kaioTraining.completed) questDescription.textContent = "Muito bem! Continue treinando o Kaioken com R.";
    else questDescription.textContent = "Missão em andamento: mantenha o Kaioken ativo por 8 segundos.";
    refreshAbilities();
  }
  let superSaiyanPresses = 0;
  let kaiokenPresses = 0;
  let transformationTime = 0;
  const transformationDuration = 1.45;
  const transformationClicksNeeded = () => Math.max(1, 20 - level);
  function beginTransformation() {
    transformationTime = transformationDuration;
    cameraShake = Math.max(cameraShake, 0.42);
  }
  function toggleSuperSaiyan() {
    if (isPaused || level < 10) return;
    if (superSaiyanActive) {
      superSaiyanActive = false;
      superSaiyanPresses = 0;
    } else {
      if (energy < 20) return;
      superSaiyanPresses++;
      if (superSaiyanPresses >= transformationClicksNeeded()) {
        superSaiyanPresses = 0;
        superSaiyanActive = true;
        kaiokenActive = false;
        kaiokenPresses = 0;
        beginTransformation();
      }
    }
    refreshAbilities();
  }
  function toggleKaioken() {
    if (isPaused || (!kaioTraining.accepted && !kaioTraining.completed)) return;
    if (kaiokenActive) {
      kaiokenActive = false;
      kaiokenPresses = 0;
      if (!kaioTraining.completed) kaioTrainingTime = 0;
    } else {
      if (playerHealth <= 10) return;
      kaiokenPresses++;
      if (kaiokenPresses >= transformationClicksNeeded()) {
        kaiokenPresses = 0;
        kaiokenActive = true;
        superSaiyanActive = false;
        superSaiyanPresses = 0;
        beginTransformation();
      }
    }
    refreshAbilities(); refreshQuestPanel();
  }
  function interactWithQuestNpc() {
    if (nearbyKaioTutor) { interactWithKaio(); refreshQuestPanel(); return; }
    if (!nearbyQuestNpc) return; const q = nearbyQuestNpc; let message;
    if (completedQuestIds.includes(q.id)) message = "Você já concluiu esta missão.";
    else if (activeQuestId && activeQuestId !== q.id) message = "Conclua a missão atual antes de aceitar outra.";
    else if (activeQuestId !== q.id) {
      activeQuestId=q.id; q.kills=0; q.defeated=false;
      message="Missão aceita: derrote "+q.requiredKills+" "+q.enemyName+" na ilha."; saveQuests();
    } else if (q.defeated) {
      completedQuestIds.push(q.id); activeQuestId=null;
      const awardedXp = gainPunchXp(q.reward);
      message="Missão concluída! +"+awardedXp+" XP."; saveQuests();
    } else message="Ainda falta derrotar "+q.enemyName+".";
    refreshQuestPanel(); questDescription.textContent=message;
  }
  function damageQuestEnemy(mob, amount) {
    if (!mob?.alive) return false;
    const q = questCharacters.find(entry => entry.mobs.includes(mob));
    if (!q) return false;
    mob.hp = Math.max(0, mob.hp - amount);
    const ratio = mob.hp / mob.maxHp;
    if (mob.hpFill) {
      mob.hpFill.scale.x = ratio;
      mob.hpFill.position.x = -(1-ratio) * 0.9 * (q.boss ? 1.65 : 1);
    }
    if (mob.hp <= 0) {
      mob.alive = false;
      mob.model.visible = false;
      mob.respawnAt = clock.elapsedTime + 5 + Math.random() * 2;
      if (activeQuestId === q.id && !q.defeated) {
        q.kills = Math.min(q.requiredKills, q.kills + 1);
        q.defeated = q.kills >= q.requiredKills;
        saveQuests();
        refreshQuestPanel();
      } else if (completedQuestIds.includes(q.id) || (activeQuestId === q.id && q.defeated)) {
        gainPunchXp(12);
      }
    }
    return true;
  }
  function questEnemyHitByShot(shot) {
    for (const q of questCharacters) for (const mob of q.mobs) {
      if (!mob.alive) continue;
      const dx=mob.model.position.x-avatar.position.x,dz=mob.model.position.z-avatar.position.z;
      if (shot.kind==="kame") {
        const along=dx*shot.direction.x+dz*shot.direction.z;
        const side=Math.abs(dx*shot.direction.z-dz*shot.direction.x);
        if(along>0.9&&along<0.9+shot.beamLength*(shot.lingerTime/2.6)&&side<2.8+shot.radius*(shot.lingerTime/2.6)&&mob.model.position.y+6>avatar.position.y+2.65&&mob.model.position.y<avatar.position.y+7) return mob;
      } else if (Math.hypot(shot.mesh.position.x-mob.model.position.x,shot.mesh.position.z-mob.model.position.z)<2.8+shot.radius&&shot.mesh.position.y>mob.model.position.y&&shot.mesh.position.y<mob.model.position.y+7) return mob;
    }
    return null;
  }
  function createShockwave() {
    const strength = 1 + (level - 1) * 0.16;
    const material = new THREE.MeshBasicMaterial({
      color: level >= 5 ? 0x9beaff : 0xffffff,
      transparent: true,
      opacity: 0.82,
      depthWrite: false
    });
    const wave = new THREE.Mesh(shockwaveGeometry, material);
    wave.position.set(0, 2.05, -1.12);
    wave.scale.setScalar(0.45);
    avatar.add(wave);
    shockwaves.push({ mesh: wave, material, age: 0, duration: 0.38 + Math.min(level, 10) * 0.025, strength });
  }
  function punch() {
    if (isPaused || punchTime > 0 || energy < punchCost) return;
    energy = Math.max(0, energy - punchCost);
    punchTime = punchDuration;
  }
  renderer.domElement.addEventListener("contextmenu", e => e.preventDefault());
  renderer.domElement.addEventListener("pointerdown", e => {
    if (e.button === 0) punch();
  });
  renderer.domElement.addEventListener("pointerdown", e => {
    if (isPaused) return;
    dragging = true; lastX=e.clientX; lastY=e.clientY;
    renderer.domElement.setPointerCapture(e.pointerId);
  });
  renderer.domElement.addEventListener("pointerup", () => dragging=false);
  renderer.domElement.addEventListener("pointercancel", () => dragging=false);
  renderer.domElement.addEventListener("pointermove", e => {
    if (!dragging) return;
    yaw -= (e.clientX-lastX)*0.005;
    pitch = THREE.MathUtils.clamp(pitch+(e.clientY-lastY)*0.004,-0.05,1.05);
    lastX=e.clientX; lastY=e.clientY;
  });
  renderer.domElement.addEventListener("wheel", e => {
    if (isPaused) return;
    distance=THREE.MathUtils.clamp(distance+e.deltaY*0.012,6,380);
  }, {passive:true});

  // Ability progression and player-selected energy color.
  const equipmentToggle = document.querySelector("#equipment-toggle");
  const equipmentMenu = document.querySelector("#equipment-menu");
  const equipmentClose = document.querySelector("#equipment-close");
  const weightsToggle = document.querySelector("#weights-toggle");
  const weightsDescription = document.querySelector("#weights-description");
  const equipmentStatus = document.querySelector("#equipment-status");
  function setEquipmentOpen(open) {
    equipmentMenu.inert = !open;
    equipmentMenu.setAttribute("aria-hidden", String(!open));
    equipmentToggle.setAttribute("aria-expanded", String(open));
  }
  function refreshEquipment() {
    weightsToggle.disabled = !hasWeights;
    weightsToggle.textContent = !hasWeights ? "AINDA NÃO OBTIDO" : (weightsEquipped ? "DESEQUIPAR" : "EQUIPAR");
    weightsToggle.setAttribute("aria-pressed", String(weightsEquipped));
    weightsDescription.textContent = hasWeights
      ? "Aumenta em 2,5× o XP recebido enquanto estiver equipado."
      : "Receba os pesos com o Senhor Kaio a partir do nível 15.";
    equipmentStatus.textContent = !hasWeights
      ? "Este item ainda não foi obtido."
      : (weightsEquipped ? "Pesos equipados: bônus de XP ativo." : "Pesos guardados: bônus de XP desativado.");
  }
  equipmentToggle.addEventListener("click", () => setEquipmentOpen(equipmentMenu.inert));
  equipmentClose.addEventListener("click", () => setEquipmentOpen(false));
  weightsToggle.addEventListener("click", () => {
    if (!hasWeights) return;
    weightsEquipped = !weightsEquipped;
    trainingWeights.visible = weightsEquipped;
    savePlayerProgress();
    refreshEquipment();
  });
  refreshEquipment();

  const abilitiesToggle = document.querySelector("#abilities-toggle");
  const abilitiesMenu = document.querySelector("#abilities-menu");
  const abilitiesClose = document.querySelector("#abilities-close");
  const abilityColorInput = document.querySelector("#ability-color");
  const kiFireButton = document.querySelector("#ki-fire");
  const kameFireButton = document.querySelector("#kame-fire");
  const abilityStatus = document.querySelector("#ability-status");
  const kaiokenStatus = document.querySelector("#kaioken-status");
  const kaiokenButton = document.querySelector("#kaioken-toggle");
  const superSaiyanButton = document.querySelector("#super-saiyan-toggle");
  const abilityProjectiles = [];
  const abilityColor = new THREE.Color(abilityColorInput.value);
  const variantControls = { ki: document.querySelector("#ki-variant"), kame: document.querySelector("#kame-variant"), kaioken: document.querySelector("#kaioken-variant"), saiyan: document.querySelector("#saiyan-variant") };
  const validVariants = { ki: ["balanced","rapid","heavy"], kame: ["standard","focused","wide"], kaioken: ["x2","x3"], saiyan: ["standard","ascended"] };
  const selectedVariants = Object.fromEntries(Object.entries(variantControls).map(([kind, control]) => {
    const saved = savedProgress[kind + "Variant"];
    const value = validVariants[kind].includes(saved) ? saved : control.value;
    control.value = value;
    return [kind, value];
  }));
  const getTransformationPower = () => ({ kaioken: selectedVariants.kaioken === "x3" ? 2.25 : 1.7, saiyan: selectedVariants.saiyan === "ascended" ? 1.9 : 1.5 });
  function createBeamTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 512;
    const context = canvas.getContext("2d");
    const radial = context.createLinearGradient(0, 0, canvas.width, 0);
    radial.addColorStop(0, "rgba(255,255,255,0)");
    radial.addColorStop(0.2, "rgba(255,255,255,0.16)");
    radial.addColorStop(0.42, "rgba(255,255,255,0.72)");
    radial.addColorStop(0.5, "rgba(255,255,255,1)");
    radial.addColorStop(0.58, "rgba(255,255,255,0.72)");
    radial.addColorStop(0.8, "rgba(255,255,255,0.16)");
    radial.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = radial;
    context.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 34; i++) {
      const x = 8 + ((i * 73) % 240);
      const width = 1 + (i % 4);
      const alpha = 0.12 + (i % 5) * 0.07;
      const streak = context.createLinearGradient(0, 0, 0, canvas.height);
      streak.addColorStop(0, "rgba(255,255,255,0)");
      streak.addColorStop(0.18, `rgba(255,255,255,${alpha})`);
      streak.addColorStop(0.5, "rgba(255,255,255,0.9)");
      streak.addColorStop(0.82, `rgba(255,255,255,${alpha})`);
      streak.addColorStop(1, "rgba(255,255,255,0)");
      context.fillStyle = streak;
      context.fillRect(x, 0, width, canvas.height);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  }
  const beamTexture = createBeamTexture();
  const abilityArms = limbs.filter(limb => !limb.leg);
  const abilityGlowMaterial = new THREE.MeshBasicMaterial({
    color: abilityColor, transparent: true, opacity: 0.62,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  const abilityGlow = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), abilityGlowMaterial);
  abilityGlow.position.set(0, 2.75, -1.2);
  abilityGlow.visible = false;
  avatar.add(abilityGlow);
  function createFlameTexture(mainColor, hotColor) {
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 192;
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 192, 0, 0);
    gradient.addColorStop(0, mainColor);
    gradient.addColorStop(0.38, mainColor);
    gradient.addColorStop(0.72, hotColor);
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(48, 192);
    ctx.bezierCurveTo(10, 148, 35, 124, 24, 91);
    ctx.bezierCurveTo(18, 62, 45, 48, 43, 4);
    ctx.bezierCurveTo(83, 51, 57, 75, 78, 103);
    ctx.bezierCurveTo(102, 139, 79, 169, 48, 192);
    ctx.closePath();
    ctx.fill();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
  function createTransformationAura(mainColor, hotColor, count = 22) {
    const group = new THREE.Group();
    group.position.y = 0.35;
    group.visible = false;
    const hazeMaterial = new THREE.MeshBasicMaterial({
      color: mainColor, transparent: true, opacity: 0.075,
      blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide
    });
    const haze = new THREE.Mesh(new THREE.SphereGeometry(0.78, 20, 16), hazeMaterial);
    haze.scale.set(1.05, 1.75, 0.78);
    group.add(haze);
    const flameTexture = createFlameTexture(mainColor, hotColor);
    const flames = [];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const radius = 0.92 + (i % 4) * 0.11;
      const spriteMaterial = new THREE.SpriteMaterial({
        map: flameTexture, color: 0xffffff,
        transparent: true, opacity: 0.48 + (i % 3) * 0.08,
        blending: THREE.AdditiveBlending, depthWrite: false,
        depthTest: true
      });
      const flame = new THREE.Sprite(spriteMaterial);
      const height = 1.55 + (i % 5) * 0.28;
      flame.scale.set(0.68 + (i % 3) * 0.13, height, 1);
      flame.position.set(Math.cos(angle) * radius, 0.8 + (i % 4) * 0.55, Math.sin(angle) * radius * 0.72);
      group.add(flame);
      flames.push({
        mesh: flame, angle, phase: i * 1.37,
        baseY: flame.position.y, radius, height
      });
    }
    avatar.add(group);
    return { group, haze, hazeMaterial, flames };
  }
  const kaiokenAura = createTransformationAura("#ff241b", "#fff2a0", 32);
  const superSaiyanAura = createTransformationAura("#ffb91f", "#fffbd0", 34);
  let superSaiyanActive = false;
  let abilityCastTime = 0;
  let abilityCastKind = null;
  let abilityCastCharge = 0;
  let kameCharging = false;
  let kameCharge = 0;
  let kamePointerHeld = false;
  const abilityUnlocks = { ki: 2, kame: 5 };
  const flightStatus = document.querySelector("#flight-status");
  function setAbilitiesOpen(open) {
    abilitiesMenu.inert = !open;
    abilitiesMenu.setAttribute("aria-hidden", String(!open));
    abilitiesToggle.setAttribute("aria-expanded", String(open));
  }
  abilitiesToggle.addEventListener("click", () => setAbilitiesOpen(abilitiesMenu.inert));
  abilitiesClose.addEventListener("click", () => setAbilitiesOpen(false));
  abilityColorInput.addEventListener("input", () => {
    abilityColor.set(abilityColorInput.value);
    abilityGlowMaterial.color.copy(abilityColor);
  });
  for (const [kind, control] of Object.entries(variantControls)) {
    control.addEventListener("change", () => {
      if (!validVariants[kind].includes(control.value)) return;
      selectedVariants[kind] = control.value;
      savePlayerProgress();
      refreshAbilities();
    });
  }
  function refreshAbilities() {
    const kiUnlocked = level >= abilityUnlocks.ki;
    const kameUnlocked = level >= abilityUnlocks.kame;
    kiFireButton.querySelector(".slot-name").textContent = kiUnlocked ? "ESFERA DE KI" : "NÍVEL 2";
    kiFireButton.querySelector(".slot-detail").textContent = kiUnlocked ? "20 ENERGIA" : "BLOQUEADA";
    kameFireButton.querySelector(".slot-name").textContent = kameUnlocked
      ? (kameCharging ? `CARREGANDO ${Math.round(kameCharge / 1.4 * 100)}%` : "KAMEHAMEHA")
      : "NÍVEL 5";
    kameFireButton.querySelector(".slot-detail").textContent = kameUnlocked ? "SEGURE PARA CARREGAR" : "BLOQUEADA";
    kiFireButton.disabled = !kiUnlocked || energy < 20;
    kameFireButton.disabled = !kameUnlocked || (!kameCharging && energy < 35);
    if (!kiUnlocked) abilityStatus.textContent = "Esferas de Ki: desbloqueia no nível 2.";
    else if (!kameUnlocked) abilityStatus.textContent = "Esferas de Ki disponíveis. Kamehameha desbloqueia no nível 5.";
    else abilityStatus.textContent = kameCharging ? "Segure para aumentar o poder. Solte para disparar!" : "Variações selecionadas no menu. Cada disparo usa uma única variação.";
    const clicksNeeded = transformationClicksNeeded();
    if (superSaiyanButton) {
      superSaiyanButton.querySelector(".slot-name").textContent = superSaiyanActive
        ? "SAIYAJIN: DESLIGAR"
        : (level < 10 ? "NÍVEL 10" : (superSaiyanPresses ? `TRANSFORMANDO ${superSaiyanPresses}/${clicksNeeded}` : "SUPER SAIYAJIN"));
      superSaiyanButton.querySelector(".slot-detail").textContent = level < 10 ? "BLOQUEADA" : (superSaiyanActive ? "ATIVA" : (selectedVariants.saiyan === "ascended" ? "ASCENDIDO · 13 ENERGIA/S" : "8 ENERGIA/S"));
      superSaiyanButton.setAttribute("aria-pressed", String(superSaiyanActive));
      superSaiyanButton.disabled = !superSaiyanActive && (level < 10 || energy < 20);
    }
    if (kaiokenButton) {
      kaiokenButton.querySelector(".slot-name").textContent = kaiokenActive
        ? "KAIÔ-KEN: DESLIGAR"
        : (!kaioTraining.accepted && !kaioTraining.completed ? "SENHOR KAIO" : (kaiokenPresses ? `ATIVANDO ${kaiokenPresses}/${clicksNeeded}` : "KAIÔ-KEN"));
      kaiokenButton.querySelector(".slot-detail").textContent = (!kaioTraining.accepted && !kaioTraining.completed) ? "TREINAMENTO" : (kaiokenActive ? "ATIVO · " : "") + (selectedVariants.kaioken === "x3" ? "X3 · DRENA 4,5 VIDA/S" : "X2 · DRENA 2,5 VIDA/S");
      kaiokenButton.disabled = !kaiokenActive && ((!kaioTraining.accepted && !kaioTraining.completed) || playerHealth <= 10);
      kaiokenButton.setAttribute("aria-pressed", String(kaiokenActive));
    }
    if (kaiokenStatus) {
      kaiokenStatus.textContent = kaioTraining.completed
        ? (kaiokenActive ? "KAIÔ-KEN ATIVO · dano aumentado · consome vida" : "KAIÔ-KEN DESBLOQUEADO · atalho 3 · consome vida")
        : (level >= 15 ? "Treinamento do Kaioken: encontre o Senhor Kaio na pequena esfera a 100 unidades de altura." : "Kaioken: disponível a partir do nível 15.");
    }
    if (flightStatus) {
      flightStatus.hidden = level < flightUnlockLevel;
      flightStatus.textContent = isFlying
        ? `VOO ATIVADO · LIMITE ${getFlightCeiling()} · V para pousar`
        : `VOO DESBLOQUEADO · ALTURA MÁX. ${getFlightCeiling()} · V para decolar`;
      flightStatus.classList.toggle("is-flying", isFlying);
    }
  }
  function playAbilityAnimation(kind, charge = 0) {
    abilityCastKind = kind;
    abilityCastCharge = charge;
    abilityCastTime = kind === "kame" ? 0.62 : 0.42;
  }
  function spawnRemoteAbility(ownerId, kind, charge, color) {
    const owner = remotePlayers.get(ownerId);
    if (!owner) return;
    const beam = kind === "kame";
    const power = beam ? 1 + charge / 1.4 * 2.2 : 1;
    const direction = new THREE.Vector3(-Math.sin(owner.yaw), 0, -Math.cos(owner.yaw));
    const length = 34 + charge * 12;
    const mesh = beam ? new THREE.Group() : new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 16, 12),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    if (beam) {
      mesh.add(
        new THREE.Mesh(new THREE.CylinderGeometry(0.48 * power, 0.78 * power, 1, 32, 1, true),
          new THREE.MeshBasicMaterial({ color, map: beamTexture, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })),
        new THREE.Mesh(new THREE.CylinderGeometry(0.18 * power, 0.3 * power, 1.005, 20, 1, true),
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }))
      );
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
      mesh.scale.set(1, length, 1);
    }
    scene.add(mesh);
    remoteAbilityEffects.push({ ownerId, kind, mesh, direction, age: 0, duration: beam ? 2.6 : 1.9, length, power, radius: beam ? 1.2 * power : 0.75, clashed: false });
  }
  function createBeamClash(position) {
    const material = new THREE.MeshBasicMaterial({ color: 0xf5fbff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true });
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, 1), material);
    mesh.position.copy(position);
    scene.add(mesh);
    beamClashEffects.push({ mesh, material, age: 0 });
    cameraShake = Math.max(cameraShake, 0.3);
    setMultiplayerStatus("CLASH DE KAMEHAMEHA! Os raios se encontraram.");
  }
  function spawnAbility(kind, charge = 0) {
    const isBeam = kind === "kame";
    const kiVariant = { balanced: { speed: 34, radius: 1, damage: 1 }, rapid: { speed: 48, radius: 0.72, damage: 0.78 }, heavy: { speed: 23, radius: 1.38, damage: 1.75 } }[selectedVariants.ki];
    const kameVariant = { standard: { width: 1, length: 1, damage: 1 }, focused: { width: 0.72, length: 1.12, damage: 1.5 }, wide: { width: 1.55, length: 0.9, damage: 0.82 } }[selectedVariants.kame];
    const transformationMultiplier = superSaiyanActive ? getTransformationPower().saiyan : (kaiokenActive ? getTransformationPower().kaioken : 1);
    const power = isBeam ? (1 + charge / 1.4 * 2.2) * transformationMultiplier * kameVariant.damage : transformationMultiplier * kiVariant.damage;
    const forward = new THREE.Vector3(-Math.sin(avatar.rotation.y), 0, -Math.cos(avatar.rotation.y));
    let projectile;
    let geometry;
    let material;
    let innerGeometry = null;
    let innerMaterial = null;
    const beamLength = 34 + charge * 12;
    if (isBeam) {
      projectile = new THREE.Group();
      geometry = new THREE.CylinderGeometry(0.48 * power * kameVariant.width, 0.78 * power * kameVariant.width, 1, 32, 1, true);
      material = new THREE.MeshBasicMaterial({
        color: abilityColor.clone(), map: beamTexture, transparent: true,
        opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide
      });
      projectile.add(new THREE.Mesh(geometry, material));
      innerGeometry = new THREE.CylinderGeometry(0.18 * power * kameVariant.width, 0.3 * power * kameVariant.width, 1.005, 20, 1, true);
      innerMaterial = new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.94,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      projectile.add(new THREE.Mesh(innerGeometry, innerMaterial));
      projectile.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), forward);
      projectile.scale.set(1, beamLength * kameVariant.length, 1);
      projectile.position.copy(avatar.position)
        .add(new THREE.Vector3(0, 2.65, 0))
        .addScaledVector(forward, 0.9 + beamLength * 0.5);
    } else {
      geometry = new THREE.SphereGeometry(0.48 * kiVariant.radius, 16, 12);
      material = new THREE.MeshBasicMaterial({
        color: abilityColor.clone(), transparent: true, opacity: 0.96,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      projectile = new THREE.Mesh(geometry, material);
      projectile.position.copy(avatar.position)
        .add(new THREE.Vector3(0, 2.45, 0))
        .addScaledVector(forward, 1.35);
    }
    scene.add(projectile);
    abilityProjectiles.push({
      mesh: projectile, material, geometry, innerMaterial, innerGeometry,
      direction: forward, speed: isBeam ? 0 : kiVariant.speed,
      distance: 0, maxDistance: isBeam ? beamLength : 62,
      radius: isBeam ? 1.2 * power * kameVariant.width : 0.75 * kiVariant.radius, kind, charge,
      hit: false, lingerTime: isBeam ? 2.6 : 0,
      beamLength: beamLength * (isBeam ? kameVariant.length : 1),
      power, damageMultiplier: isBeam ? kameVariant.damage : kiVariant.damage
    });
    cameraShake = Math.max(cameraShake, isBeam ? 0.22 + charge * 0.12 : 0.1);
  }
  function fireKi() {
    if (isPaused || level < abilityUnlocks.ki || energy < 20) return;
    energy -= 20;
    playAbilityAnimation("ki");
    spawnAbility("ki");
    broadcastAbility("ki");
    refreshProgress();
    refreshAbilities();
  }
  function startKameCharge() {
    if (isPaused || level < abilityUnlocks.kame || kameCharging || energy < 35) return;
    energy -= 35;
    kameCharging = true;
    playAbilityAnimation("kame");
    kameCharge = 0;
    refreshProgress();
    refreshAbilities();
  }
  function releaseKameCharge() {
    if (!kameCharging) return;
    kameCharging = false;
    const charge = kameCharge;
    energy = Math.max(0, energy - charge * 25);
    kameCharge = 0;
    playAbilityAnimation("kame", charge);
    spawnAbility("kame", charge);
    broadcastAbility("kame", charge);
    refreshProgress();
    refreshAbilities();
  }
  kiFireButton.addEventListener("click", fireKi);
  kaiokenButton.addEventListener("click", toggleKaioken);
  superSaiyanButton.addEventListener("click", toggleSuperSaiyan);
  kameFireButton.addEventListener("pointerdown", event => {
    if (kameFireButton.disabled) return;
    event.preventDefault();
    kamePointerHeld = true;
    kameFireButton.setPointerCapture(event.pointerId);
    startKameCharge();
  });
  for (const eventName of ["pointerup", "pointercancel", "lostpointercapture"]) {
    kameFireButton.addEventListener(eventName, () => {
      if (!kamePointerHeld) return;
      kamePointerHeld = false;
      releaseKameCharge();
    });
  }
  kameFireButton.addEventListener("contextmenu", event => event.preventDefault());
  kameFireButton.addEventListener("click", event => { if (event.detail === 0 && !kameCharging) startKameCharge(); });

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(),0.04);
    if (!isPaused) {
      const hasMoveInput = ["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].some(code => keys.has(code));
      const sprintActive = sprintToggleRequested || sprintButtonHeld || keys.has("ControlLeft") || keys.has("ControlRight");
      isSprinting = sprintActive && !isFlying && hasMoveInput && energy > 0;
      energy = Math.min(100, energy + 13 * dt);
      if (isSprinting) energy = Math.max(0, energy - 24 * dt);
      if (energy <= 0 && isSprinting) {
        isSprinting = false;
        if (!keys.has("ControlLeft") && !keys.has("ControlRight")) stopSprint();
      }
      sprintButton.disabled = energy <= 0;
      if (superSaiyanActive) {
        energy = Math.max(0, energy - (selectedVariants.saiyan === "ascended" ? 13 : 8) * dt);
        if (energy <= 0) { superSaiyanActive = false; refreshAbilities(); }
      }
      if (kaiokenActive) {
        playerHealth = Math.max(1, playerHealth - (selectedVariants.kaioken === "x3" ? 4.5 : 2.5) * dt);
        if (playerHealth <= 1) {
          kaiokenActive = false;
          if (!kaioTraining.completed) kaioTrainingTime = 0;
          refreshAbilities(); refreshQuestPanel();
        }
      }
      if (kaioTraining.accepted && !kaioTraining.completed && kaiokenActive) {
        kaioTrainingTime += dt;
        if (kaioTrainingTime >= 8) {
          kaioTraining.completed = true; kaioTrainingTime = 8; kaiokenActive = false;
          saveKaioTraining(); refreshAbilities();
        }
        refreshQuestPanel();
      }
    }
    if (kameCharging && !isPaused) {
      const chargeStep = Math.min(dt, 1.4 - kameCharge);
      const affordableStep = Math.min(chargeStep, energy / 25);
      kameCharge += affordableStep;
      energy = Math.max(0, energy - affordableStep * 25);
      if (kameCharge >= 1.4 || energy <= 0) releaseKameCharge();
      refreshAbilities();
    }
    if (punchTime > 0) {
      const previousTime = punchTime;
      punchTime = Math.max(0, punchTime - dt);
      const elapsed = punchDuration - previousTime;
      if (previousTime > chargeDuration && punchTime <= chargeDuration) {
        const dx = dummyX - avatar.position.x;
        const dz = dummyZ - avatar.position.z;
        const distanceToDummy = Math.hypot(dx, dz);
        const facingX = -Math.sin(avatar.rotation.y);
        const facingZ = -Math.cos(avatar.rotation.y);
        const facingDot = distanceToDummy > 0
          ? (facingX * dx + facingZ * dz) / distanceToDummy
          : 1;
        const hitDummy = distanceToDummy < 4.8 && facingDot > 0.35;
        if (hitDummy) dummyHitTime = 0.22;
        for (const group of questCharacters) for (const mob of group.mobs) {
          if (!mob.alive) continue;
          const dx=mob.model.position.x-avatar.position.x,dz=mob.model.position.z-avatar.position.z;
          const d=Math.hypot(dx,dz), dot=d>0?(facingX*dx+facingZ*dz)/d:1;
          if(d<5.8&&dot>0.35&&Math.abs(mob.model.position.y-avatar.position.y)<5)
            damageQuestEnemy(mob,Math.round(38*(kaiokenActive?getTransformationPower().kaioken:1)*(superSaiyanActive?getTransformationPower().saiyan:1)));
        }
        gainPunchXp(hitDummy ? 40 : 20);
        createShockwave();
        cameraShake = Math.max(cameraShake, 0.12 + level * 0.055);
      }
    }
    if (!isPaused) refreshProgress();
    sprintButton.classList.toggle("sprinting", isSprinting);
    sprintButton.setAttribute("aria-pressed", String(isSprinting));
    sprintButton.textContent = isSprinting ? "CORRENDO" : "CORRER";
    sprintButton.disabled = energy <= 0;
    refreshAbilities();
    if (abilityCastTime > 0) abilityCastTime = Math.max(0, abilityCastTime - dt);
    for (let i = remoteAbilityEffects.length - 1; i >= 0; i--) {
      const effect = remoteAbilityEffects[i];
      const owner = remotePlayers.get(effect.ownerId);
      effect.age += dt;
      const progress = Math.min(1, effect.age / effect.duration);
      if (!owner || progress >= 1) {
        scene.remove(effect.mesh);
        effect.mesh.traverse?.(part => {
          if (!part.isMesh) return;
          part.geometry?.dispose?.();
          if (Array.isArray(part.material)) part.material.forEach(material => material.dispose());
          else part.material?.dispose?.();
        });
        if (!effect.mesh.isGroup) {
          effect.mesh.geometry?.dispose?.();
          effect.mesh.material?.dispose?.();
        }
        remoteAbilityEffects.splice(i, 1);
        continue;
      }
      const forward = new THREE.Vector3(-Math.sin(owner.yaw), 0, -Math.cos(owner.yaw));
      effect.direction.copy(forward);
      if (effect.kind === "kame") {
        const shrink = 1 - progress;
        const activeLength = effect.length * shrink;
        effect.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), forward);
        effect.mesh.scale.set(shrink, activeLength, shrink);
        effect.mesh.position.copy(owner.model.position).add(new THREE.Vector3(0, 2.65, 0)).addScaledVector(forward, 0.9 + activeLength * 0.5);
      } else {
        effect.mesh.position.copy(owner.model.position).add(new THREE.Vector3(0, 2.45, 0)).addScaledVector(forward, 1.35 + Math.min(62, effect.age * 34));
      }
      if (effect.kind === "kame" && !effect.clashed) {
        for (const localShot of abilityProjectiles) {
          if (localShot.kind !== "kame" || localShot.lingerTime <= 0 || localShot.clashed) continue;
          if (localShot.direction.dot(effect.direction) < -0.72 &&
              localShot.mesh.position.distanceTo(effect.mesh.position) < localShot.radius + effect.radius + 5) {
            localShot.clashed = true;
            effect.clashed = true;
            localShot.lingerTime = Math.min(localShot.lingerTime, 0.75);
            effect.duration = Math.min(effect.duration, effect.age + 0.75);
            createBeamClash(localShot.mesh.position.clone().lerp(effect.mesh.position, 0.5));
            break;
          }
        }
      }
    }
    for (let i = beamClashEffects.length - 1; i >= 0; i--) {
      const clash = beamClashEffects[i];
      clash.age += dt;
      const progress = Math.min(1, clash.age / 0.7);
      clash.mesh.scale.setScalar(0.35 + progress * 2.2);
      clash.material.opacity = 0.9 * (1 - progress);
      if (progress >= 1) {
        scene.remove(clash.mesh);
        clash.mesh.geometry.dispose();
        clash.material.dispose();
        beamClashEffects.splice(i, 1);
      }
    }
    for (let i = abilityProjectiles.length - 1; i >= 0; i--) {
      const shot = abilityProjectiles[i];
      if (shot.kind === "kame") {
        shot.lingerTime = Math.max(0, shot.lingerTime - dt);
        const shrink = shot.lingerTime / 2.6;
        const currentLength = shot.beamLength * shrink;
        const forward = new THREE.Vector3(-Math.sin(avatar.rotation.y), 0, -Math.cos(avatar.rotation.y));
        shot.direction.copy(forward);
        shot.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), forward);
        shot.mesh.scale.set(shrink, currentLength, shrink);
        shot.mesh.position.copy(avatar.position)
          .add(new THREE.Vector3(0, 2.65, 0))
          .addScaledVector(forward, 0.9 + currentLength * 0.5);
        beamTexture.offset.y = (beamTexture.offset.y - dt * 2.8) % 1;
        shot.mesh.scale.x *= 1 + Math.sin(clock.elapsedTime * 24) * 0.035;
        shot.mesh.scale.z *= 1 + Math.cos(clock.elapsedTime * 21) * 0.035;
      } else {
        const step = Math.min(shot.speed * dt, shot.maxDistance - shot.distance);
        shot.mesh.position.addScaledVector(shot.direction, step);
        shot.distance += step;
      }
      const dx = dummyX - avatar.position.x;
      const dz = dummyZ - avatar.position.z;
      const alongBeam = dx * shot.direction.x + dz * shot.direction.z;
      const sideDistance = Math.abs(dx * shot.direction.z - dz * shot.direction.x);
      const beamActiveLength = shot.kind === "kame" ? shot.beamLength * (shot.lingerTime / 2.6) : 0;
      const hitDummy = shot.kind === "kame"
        ? alongBeam > 0.9 && alongBeam < 0.9 + beamActiveLength && sideDistance < 2.4 + shot.radius * (shot.lingerTime / 2.6) && dummyGround + 5.5 > avatar.position.y + 2.65 && dummyGround < avatar.position.y + 5.5
        : Math.hypot(shot.mesh.position.x - dummyX, shot.mesh.position.z - dummyZ) < 2.4 + shot.radius && shot.mesh.position.y < dummyGround + 5.5 && shot.mesh.position.y > dummyGround;
      const hitQuestEnemy=!shot.hit?questEnemyHitByShot(shot):null;
      if(!shot.hit&&hitDummy){
        dummyHitTime=0.22;gainPunchXp(shot.kind==="kame"?Math.round(55+shot.charge*25):30);shot.hit=true;
        if(shot.kind!=="kame")shot.distance=shot.maxDistance;
      }else if(hitQuestEnemy){
        damageQuestEnemy(hitQuestEnemy,Math.round((shot.kind==="kame"?90+shot.charge*55:48)*shot.damageMultiplier*(kaiokenActive?getTransformationPower().kaioken/1.7:1)*(superSaiyanActive?getTransformationPower().saiyan/1.5:1)));shot.hit=true;
        if(shot.kind!=="kame")shot.distance=shot.maxDistance;
      }
      if ((shot.kind === "kame" && shot.lingerTime <= 0) || (shot.kind !== "kame" && shot.distance >= shot.maxDistance)) {
        scene.remove(shot.mesh);
        shot.geometry.dispose();
        shot.material.dispose();
        shot.innerGeometry?.dispose();
        shot.innerMaterial?.dispose();
        abilityProjectiles.splice(i, 1);
      }
    }
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const effect = shockwaves[i];
      effect.age += dt;
      const progress = Math.min(1, effect.age / effect.duration);
      const scale = 0.45 + progress * (1.7 + effect.strength * 0.32);
      effect.mesh.scale.setScalar(scale);
      effect.material.opacity = 0.82 * (1 - progress);
      if (progress >= 1) {
        avatar.remove(effect.mesh);
        effect.material.dispose();
        shockwaves.splice(i, 1);
      }
    }
    if (dummyHitTime > 0) {
      dummyHitTime = Math.max(0, dummyHitTime - dt);
      dummy.rotation.x = -Math.sin((dummyHitTime / 0.22) * Math.PI) * 0.12;
    } else {
      dummy.rotation.x = THREE.MathUtils.damp(dummy.rotation.x, 0, 10, dt);
    }
    if (!isPaused) {
    // Persistent island enemies: pursue nearby players, attack at close range,
    // and respawn after a short delay. Mission progress is tracked separately.
    for (const group of questCharacters) for (const mob of group.mobs) {
      if (!mob.alive) {
        if (clock.elapsedTime >= mob.respawnAt) {
          mob.alive = true; mob.hp = mob.maxHp; mob.model.visible = true;
          mob.model.position.set(mob.homeX, surfaceAt(mob.homeX,mob.homeZ) ?? islandDefinitions[group.island].height, mob.homeZ);
          if (mob.hpFill) { mob.hpFill.scale.x = 1; mob.hpFill.position.x = 0; }
          mob.attackCooldown = 1.1;
        }
        continue;
      }
      const dx=avatar.position.x-mob.model.position.x,dz=avatar.position.z-mob.model.position.z;
      const distanceToPlayer=Math.hypot(dx,dz);
      mob.attackCooldown=Math.max(0,mob.attackCooldown-dt);
      if(distanceToPlayer<30 && Math.abs(avatar.position.y-mob.model.position.y)<18) {
        if(distanceToPlayer>2.8) {
          const step=Math.min(distanceToPlayer-2.8, (group.boss?3.1:2.5)*dt);
          const nextX=mob.model.position.x+dx/distanceToPlayer*step;
          const nextZ=mob.model.position.z+dz/distanceToPlayer*step;
          const floor=surfaceAt(nextX,nextZ);
          if(floor!==null) {
            mob.model.position.x=nextX;
            mob.model.position.z=nextZ;
            mob.model.position.y=THREE.MathUtils.damp(mob.model.position.y,floor,12,dt);
            mob.model.rotation.y=Math.atan2(-dx,-dz);
          }
        } else if(mob.attackCooldown<=0 && playerInvulnerability<=0 && Math.abs(avatar.position.y-mob.model.position.y)<5) {
          playerHealth=Math.max(0,playerHealth-(group.boss?14:8));
          playerInvulnerability=0.72; mob.attackCooldown=1.35;
          cameraShake=Math.max(cameraShake,0.16);
          if(playerHealth<=0) {
            avatar.position.copy(spawnPosition);
            playerHealth=100; energy=100; verticalVelocity=0; isFlying=false; grounded=true;
            cameraShake=Math.max(cameraShake,0.35);
          }
        }
      }
    }
    playerInvulnerability=Math.max(0,playerInvulnerability-dt);
    healthValue.textContent=playerHealth+" / 100";
    healthFill.style.width=playerHealth+"%";
    healthFill.parentElement.setAttribute("aria-label","Vida: "+playerHealth+" de 100");
    nearbyQuestNpc=questCharacters.filter(q=>!completedQuestIds.includes(q.id))
      .find(q=>Math.hypot(avatar.position.x-q.npcX,avatar.position.z-q.npcZ)<8)??null;
    nearbyKaioTutor = Math.hypot(avatar.position.x-kaioNpcX,avatar.position.z-kaioNpcZ)<9 &&
      Math.abs(avatar.position.y-(kaioPlanetCenter.y+kaioTutor.position.y))<9;
    kaioMarker.rotation.y += dt * 1.4;
    kaioMarker.scale.setScalar(1+Math.sin(clock.elapsedTime*4)*0.1);
    for(const q of questCharacters)q.marker.scale.setScalar(1+Math.sin(clock.elapsedTime*4)*0.08);
    refreshQuestPanel();
    const forward = new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
    const move = new THREE.Vector3();
    if(keys.has("KeyW")||keys.has("ArrowUp")) move.add(forward);
    if(keys.has("KeyS")||keys.has("ArrowDown")) move.sub(forward);
    if(keys.has("KeyD")||keys.has("ArrowRight")) move.add(right);
    if(keys.has("KeyA")||keys.has("ArrowLeft")) move.sub(right);
    if(move.lengthSq()>0) {
      move.normalize().multiplyScalar((isFlying ? flightSpeed : (isSprinting ? 15 : 7))*dt);
      const nextX = avatar.position.x + move.x;
      const nextZ = avatar.position.z + move.z;
      const collidesAt = (x, z) => treeColliders.some(tree =>
        Math.hypot(x - tree.x, z - tree.z) < tree.radius + 0.48
      );
      // Flight ignores terrain gaps; on foot, movement remains restricted to land.
      if (isFlying || ((surfaceAt(nextX, avatar.position.z) !== null || kaioPlanetGroundAt(nextX, avatar.position.z) !== null) && !collidesAt(nextX, avatar.position.z))) {
        avatar.position.x = nextX;
      }
      if (isFlying || ((surfaceAt(avatar.position.x, nextZ) !== null || kaioPlanetGroundAt(avatar.position.x, nextZ) !== null) && !collidesAt(avatar.position.x, nextZ))) {
        avatar.position.z = nextZ;
      }
      avatar.rotation.y = Math.atan2(-move.x,-move.z);
      const t=clock.elapsedTime*9;
      for(const limb of limbs) {
        const swing = Math.sin(t) * (limb.leg ? 0.48 : 0.38);
        limb.hip.rotation.x = swing * (limb.leg ? (limb.side === 1 ? 1 : -1) : -1);
      }
    } else {
      for(const limb of limbs) limb.hip.rotation.x = THREE.MathUtils.damp(limb.hip.rotation.x, 0, 9, dt);
    }
    // The avatar's front is local -Z. A positive X rotation swings the
    // downward arm forward, rather than behind the character.
    if (punchArm) {
      const elapsed = punchDuration - punchTime;
      const preparation = Math.min(1, elapsed / chargeDuration);
      const strikeProgress = Math.max(0, Math.min(1, (elapsed - chargeDuration) / (punchDuration - chargeDuration)));
      const preparationPose = -0.55 * preparation;
      const strikePose = Math.sin(strikeProgress * Math.PI) * (1.85 + Math.min(level - 1, 12) * 0.13);
      punchArm.hip.rotation.x = punchTime > 0
        ? (elapsed < chargeDuration ? preparationPose : strikePose)
        : THREE.MathUtils.damp(punchArm.hip.rotation.x, 0, 12, dt);
    }
    if (abilityCastTime > 0) abilityCastTime = Math.max(0, abilityCastTime - dt);
    const chargingPose = kameCharging ? 1 : 0;
    const castPose = abilityCastTime > 0 ? abilityCastTime / (abilityCastKind === "kame" ? 0.62 : 0.42) : 0;
    const pose = Math.max(chargingPose, castPose);
    for (const arm of abilityArms) {
      // Arms hang along local -Y; positive X rotation brings both hands
      // forward toward local -Z, matching the punch direction convention.
      arm.hip.rotation.x = THREE.MathUtils.damp(arm.hip.rotation.x, 1.12 * pose, 15, dt);
      // Bring both forearms toward the centerline so the hands meet
      // in front of the chest in the classic two-handed Kamehameha pose.
      arm.hip.rotation.z = THREE.MathUtils.damp(arm.hip.rotation.z, arm.side * -0.62 * pose, 15, dt);
    }
    // Flight pose: arms reach forward, legs trail behind, and the torso leans
    // slightly into the direction of travel. Smooth damping avoids snapping.
    avatar.rotation.x = THREE.MathUtils.damp(avatar.rotation.x, isFlying ? -0.16 : 0, 8, dt);
    if (isFlying) {
      const flightCycle = clock.elapsedTime * (move.lengthSq() > 0 ? 5.5 : 2.4);
      for (const limb of limbs) {
        const targetX = limb.leg
          ? -0.62 + Math.sin(flightCycle + (limb.side > 0 ? Math.PI : 0)) * 0.09
          : 1.02 + Math.sin(flightCycle * 0.65) * 0.045;
        limb.hip.rotation.x = THREE.MathUtils.damp(limb.hip.rotation.x, targetX, 9, dt);
        limb.hip.rotation.z = THREE.MathUtils.damp(
          limb.hip.rotation.z,
          limb.leg ? 0 : limb.side * -0.1,
          9,
          dt
        );
      }
    } else {
      for (const limb of limbs) {
        limb.hip.rotation.z = THREE.MathUtils.damp(limb.hip.rotation.z, 0, 10, dt);
      }
    }
    abilityGlow.visible = pose > 0.03;
    kaiokenAura.group.visible = kaiokenActive;
    superSaiyanAura.group.visible = superSaiyanActive;
    hairMat.color.set(superSaiyanActive ? 0xffd34e : 0x30251f);
    const animateAura = (aura, active, time, speed, opacity) => {
      if (!active) return;
      const expansion = transformationTime > 0 ? 1.18 + Math.sin((1 - transformationTime / transformationDuration) * Math.PI) * 0.38 : 1;
      aura.group.scale.setScalar(expansion);
      aura.haze.scale.set(
        1.32 + Math.sin(time * speed) * 0.1,
        1.2 + Math.sin(time * speed * 0.72) * 0.12,
        1.32 + Math.cos(time * speed) * 0.08
      );
      aura.hazeMaterial.opacity = 0.045 + (Math.sin(time * speed * 0.8) + 1) * 0.018;
      for (const flame of aura.flames) {
        const wave = Math.sin(time * speed + flame.phase);
        const rise = (time * (0.55 + (flame.phase % 0.3)) + flame.phase) % 1;
        const flicker = 0.82 + (wave + 1) * 0.14;
        flame.mesh.position.set(
          Math.cos(flame.angle + Math.sin(time * 2 + flame.phase) * 0.08) * flame.radius,
          0.2 + rise * 2.35,
          Math.sin(flame.angle + Math.sin(time * 2 + flame.phase) * 0.08) * flame.radius * 0.72
        );
        flame.mesh.scale.set(
          (0.42 + (wave + 1) * 0.09) * flicker,
          flame.height * (0.78 + (wave + 1) * 0.16),
          1
        );
        flame.mesh.material.opacity = opacity * (0.28 + (1 - rise) * 0.42) * flicker;
      }
    };
    animateAura(superSaiyanAura, superSaiyanActive, clock.elapsedTime, 8.5, 0.72);
    animateAura(kaiokenAura, kaiokenActive, clock.elapsedTime, 12, 0.78);
    if (transformationTime > 0) {
      transformationTime = Math.max(0, transformationTime - dt);
      const progress = 1 - transformationTime / transformationDuration;
      const powerUpPose = Math.sin(progress * Math.PI);
      avatar.rotation.x = THREE.MathUtils.damp(avatar.rotation.x, -0.1 * powerUpPose, 8, dt);
      for (const limb of limbs) {
        if (limb.leg) {
          limb.hip.rotation.z += limb.side * 0.28 * powerUpPose;
          limb.hip.rotation.x -= 0.18 * powerUpPose;
        } else {
          limb.hip.rotation.x = THREE.MathUtils.damp(limb.hip.rotation.x, 1.35 + powerUpPose * 0.7, 9, dt);
          limb.hip.rotation.z = THREE.MathUtils.damp(limb.hip.rotation.z, limb.side * (0.35 + powerUpPose * 0.42), 9, dt);
        }
      }
      // Aura expansion is applied in animateAura and smoothly returns to normal size.
    }
    if (abilityGlow.visible) {
      const chargeRatio = kameCharging ? kameCharge / 1.4 : (abilityCastKind === "kame" ? abilityCastCharge / 1.4 : 0);
      const pulse = 1 + Math.sin(clock.elapsedTime * 18) * 0.12;
      const glowScale = (0.35 + chargeRatio * 0.9 + (1 - pose) * 0.15) * pulse;
      abilityGlow.scale.setScalar(glowScale);
      abilityGlowMaterial.opacity = 0.35 + pose * 0.4;
    }
    // Keep the character on generated island cells; the surrounding ocean is not walkable.
    const planetSurface = kaioPlanetGroundAt(avatar.position.x, avatar.position.z);
    const terrainSurface = surfaceAt(avatar.position.x, avatar.position.z);
    const supportingSurface = Math.max(terrainSurface ?? -Infinity, planetSurface ?? -Infinity);
    const hasSupportingSurface = Number.isFinite(supportingSurface);
    const onSpawnPad =
      Math.abs(avatar.position.x) <= 2.6 &&
      Math.abs(avatar.position.z) <= 2.6;
    const surfaceY = onSpawnPad && !planetSurface ? 0.4775 : (hasSupportingSurface ? supportingSurface : 0.38);
    const desiredRootY = surfaceY + 0.08;
    groundY = THREE.MathUtils.damp(groundY, desiredRootY, 18, dt);

    if (isFlying) {
      const verticalInput = (keys.has("Space") ? 1 : 0) - (keys.has("ShiftLeft") || keys.has("ShiftRight") ? 1 : 0);
      avatar.position.y = THREE.MathUtils.clamp(avatar.position.y + verticalInput * flightSpeed * dt, groundY + 0.2, groundY + getFlightCeiling());
      verticalVelocity = 0;
      grounded = false;
    } else if (!grounded) {
      verticalVelocity -= gravity * dt;
      avatar.position.y += verticalVelocity * dt;
      if (avatar.position.y <= groundY) {
        avatar.position.y = groundY;
        verticalVelocity = 0;
        grounded = true;
      }
    } else {
      avatar.position.y = groundY;
    }
    }

    target.set(avatar.position.x,avatar.position.y+1.7,avatar.position.z);
    const horizontal=Math.cos(pitch)*distance;
    const shake = cameraShake > 0 ? cameraShake : 0;
    if (!isPaused) cameraShake = Math.max(0, cameraShake - dt * 1.8);
    const shakeX = shake ? (Math.random() - 0.5) * shake * 0.42 : 0;
    const shakeY = shake ? (Math.random() - 0.5) * shake * 0.32 : 0;
    camera.position.set(target.x+Math.sin(yaw)*horizontal+shakeX,target.y+Math.sin(pitch)*distance+shakeY,target.z+Math.cos(yaw)*horizontal);
    camera.lookAt(target.x+shakeX*0.35,target.y+shakeY*0.35,target.z);

    // Send movement snapshots at 10 Hz; the host relays peer states to the room.
    if (multiplayerPeer && !multiplayerPeer.destroyed && !isPaused) {
      const now = performance.now();
      if (now - lastNetworkSend >= 100) {
        lastNetworkSend = now;
        const state = getLocalNetworkState();
        if (multiplayerIsHost) {
          sendToRoom({ type: "player-state", id: multiplayerPeer.id, state });
        } else if (multiplayerHostConnection?.open) {
          multiplayerHostConnection.send({ type: "state", state });
        }
      }
    }
    for (const remote of remotePlayers.values()) {
      remote.model.position.lerp(remote.target, 0.35);
      remote.model.rotation.y = THREE.MathUtils.damp(remote.model.rotation.y, remote.yaw, 10, dt);
    }
    renderer.render(scene,camera);
  }
  animate();
  addEventListener("resize",()=>{
    camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth,innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  });
} catch (error) {
  console.error(error);
}
import * as THREE from "three";

const root = document.querySelector("#game");

try {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xa9d8e8);
  scene.fog = new THREE.Fog(0xa9d8e8, 95, 260);

  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 500);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  root.prepend(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xeaf8ff, 0x69717d, 2.0));
  const sun = new THREE.DirectionalLight(0xffffff, 2.3);
  sun.position.set(-35, 65, 28);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -55; sun.shadow.camera.right = 55;
  sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -55;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);

  // A broad, perfectly flat Roblox-inspired baseplate with subtle square seams.
  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(1000, 0.5, 1000),
    new THREE.MeshStandardMaterial({ color: 0x858d99, roughness: 0.94, metalness: 0.02 })
  );
  ground.position.y = -0.37; // Top surface stays at -0.12; the floor now has visible thickness.

  ground.receiveShadow = true;
  scene.add(ground);

  const grid = new THREE.GridHelper(1000, 200, 0x727c89, 0x7a8491);
  grid.position.y = -0.115;
  grid.material.transparent = true;
  grid.material.opacity = 0.25;
  scene.add(grid);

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
  const ink = new THREE.MeshBasicMaterial({ color: 0x202a33 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.075, 8, 48), ink);
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.487; emblem.add(ring);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const ray = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.95), ink);
    ray.position.set(Math.sin(a) * 1.12, 0.487, Math.cos(a) * 1.12);
    ray.rotation.y = -a;
    emblem.add(ray);
  }
  const core = new THREE.Mesh(new THREE.CircleGeometry(0.34, 8), ink);
  core.rotation.x = -Math.PI / 2; core.position.y = 0.489; emblem.add(core);
  pad.add(emblem);
  pad.position.set(0, 0, 0);
  scene.add(pad);

  // Simple block avatar: one rectangular prism for the torso and each limb.
  const avatar = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xc9a47d, roughness: 0.82 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x667b91, roughness: 0.88 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x454e5c, roughness: 0.9 });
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
    limbs.push({ hip: shoulder, side: x < 0 ? -1 : 1, leg: false });
  }
  makeLeg(-0.27); makeLeg(0.27);
  makeArm(-0.91); makeArm(0.91);
  const spawnPosition = new THREE.Vector3(0, 0.5575, 0);
  avatar.position.copy(spawnPosition);
  scene.add(avatar);

  // Orbit camera and keyboard movement.
  const keys = new Set();
  const pauseMenu = document.querySelector("#pause-menu");
  const pauseToggle = document.querySelector("#pause-toggle");
  const resumeButton = document.querySelector("#resume-game");
  const resetButton = document.querySelector("#reset-player");
  let isPaused = false;
  let yaw = 0.18, pitch = 0.28, distance = 14;
  let dragging = false, lastX = 0, lastY = 0;
  let grounded = true;
  let verticalVelocity = 0;
  let groundY = avatar.position.y;
  const jumpSpeed = 8.5;
  const gravity = 22;
  const target = new THREE.Vector3();
  function setPaused(paused) {
    isPaused = paused;
    keys.clear();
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
    if (e.code === "Escape" || e.code === "KeyP") {
      e.preventDefault();
      if (!e.repeat) setPaused(!isPaused);
      return;
    }
    if (isPaused) {
      if (e.code === "Tab") return;
      e.preventDefault();
      return;
    }
    if (["Space","KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code)) e.preventDefault();
    if (e.code === "Space" && !e.repeat && grounded) {
      grounded = false;
      verticalVelocity = jumpSpeed;
    }
    keys.add(e.code);
  };
  const keyUp = e => keys.delete(e.code);
  addEventListener("keydown", keyDown);
  addEventListener("keyup", keyUp);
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
    distance=THREE.MathUtils.clamp(distance+e.deltaY*0.012,7,32);
  }, {passive:true});

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(),0.04);
    if (!isPaused) {
    const forward = new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
    const move = new THREE.Vector3();
    if(keys.has("KeyW")||keys.has("ArrowUp")) move.add(forward);
    if(keys.has("KeyS")||keys.has("ArrowDown")) move.sub(forward);
    if(keys.has("KeyD")||keys.has("ArrowRight")) move.add(right);
    if(keys.has("KeyA")||keys.has("ArrowLeft")) move.sub(right);
    if(move.lengthSq()>0) {
      move.normalize().multiplyScalar(7*dt);
      avatar.position.add(move);
      avatar.rotation.y = Math.atan2(-move.x,-move.z);
      const t=clock.elapsedTime*9;
      for(const limb of limbs) {
        const swing = Math.sin(t) * (limb.leg ? 0.48 : 0.38);
        limb.hip.rotation.x = swing * (limb.leg ? (limb.side === 1 ? 1 : -1) : -1);
      }
    } else {
      for(const limb of limbs) limb.hip.rotation.x = THREE.MathUtils.damp(limb.hip.rotation.x, 0, 9, dt);
    }
    // Select the supporting surface from the character's world position.
    // The spawn pad is higher than the surrounding baseplate.
    const onSpawnPad =
      Math.abs(avatar.position.x) <= 2.6 &&
      Math.abs(avatar.position.z) <= 2.6;
    const surfaceY = onSpawnPad ? 0.4775 : -0.12;
    const desiredRootY = surfaceY + 0.08;
    groundY = THREE.MathUtils.damp(groundY, desiredRootY, 18, dt);

    // Jump physics: gravity acts only while airborne; landing uses the
    // currently selected surface height (spawn pad or surrounding floor).
    if (!grounded) {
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
    camera.position.set(target.x+Math.sin(yaw)*horizontal,target.y+Math.sin(pitch)*distance,target.z+Math.cos(yaw)*horizontal);
    camera.lookAt(target);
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
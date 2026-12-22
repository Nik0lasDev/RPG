import * as THREE from "three";

const root = document.querySelector("#game");
const status = document.querySelector("#status");
const errorBox = document.querySelector("#error");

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

  // Classic R15 proportions: segmented limbs with visible mechanical joints.
  const avatar = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xc9a47d, roughness: 0.82 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x667b91, roughness: 0.88 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x454e5c, roughness: 0.9 });
  const jointMat = new THREE.MeshStandardMaterial({ color: 0x454e5c, roughness: 0.9 });
  const faceMat = new THREE.MeshStandardMaterial({ color: 0xf0dfc8, roughness: 0.8 });
  const box = (parent, w, h, d, mat, y=0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
    mesh.position.y = y; mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  };
  const sphere = (parent, r, mat, pos) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
    mesh.position.set(...pos); mesh.castShadow = true; parent.add(mesh); return mesh;
  };

  // Root is at the feet; torso and head.
  const lowerTorso = box(avatar, 1.25, 0.72, 0.62, shirt, 2.08);
  const upperTorso = box(avatar, 1.42, 0.9, 0.68, shirt, 2.78);
  const neck = box(avatar, 0.36, 0.3, 0.36, skin, 3.32);
  const head = box(avatar, 0.82, 0.82, 0.78, skin, 3.82);
  // Face details point toward negative Z.
  for (const x of [-0.19, 0.19]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.075,0.075,0.025), jointMat);
    eye.position.set(x,3.9,-0.405); avatar.add(eye);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.18,0.035,0.025), jointMat);
  mouth.position.set(0,3.66,-0.405); avatar.add(mouth);

  const limbs = [];
  function makeLeg(x) {
    const hip = new THREE.Group(); hip.position.set(x,1.78,0); avatar.add(hip);
    sphere(hip,0.13,pants,[0,0,0]);
    box(hip,0.58,0.86,0.58,pants,-0.42);
    const knee = new THREE.Group(); knee.position.y = -0.82; hip.add(knee);
    sphere(knee,0.12,pants,[0,0,0]);
    box(knee,0.56,0.86,0.56,pants,-0.4);
    const ankle = new THREE.Group(); ankle.position.y=-0.8; knee.add(ankle);
    sphere(ankle,0.09,pants,[0,0,0]);
    box(ankle,0.56,0.24,0.72,pants,-0.12).position.z=-0.08;
    limbs.push({hip,knee,side:x<0?-1:1,leg:true});
  }
  function makeArm(x) {
    const shoulder = new THREE.Group(); shoulder.position.set(x,3.08,0); avatar.add(shoulder);
    sphere(shoulder,0.13,shirt,[0,0,0]);
    box(shoulder,0.54,0.78,0.56,shirt,-0.38);
    const elbow = new THREE.Group(); elbow.position.y=-0.76; shoulder.add(elbow);
    sphere(elbow,0.1,skin,[0,0,0]);
    box(elbow,0.52,0.78,0.54,skin,-0.36);
    const wrist = new THREE.Group(); wrist.position.y=-0.72; elbow.add(wrist);
    sphere(wrist,0.08,skin,[0,0,0]);
    box(wrist,0.5,0.3,0.52,skin,-0.13);
    limbs.push({hip:shoulder,knee:elbow,side:x<0?-1:1,leg:false});
  }
  makeLeg(-0.36); makeLeg(0.36);
  makeArm(-0.91); makeArm(0.91);
  avatar.position.set(0,0.5575,1.5);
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
    avatar.position.set(0, 0.5575, 1.5);
    avatar.rotation.set(0, 0, 0);
    grounded = true;
    verticalVelocity = 0;
    groundY = avatar.position.y;
    for (const limb of limbs) {
      limb.hip.rotation.set(0, 0, 0);
      limb.knee.rotation.set(0, 0, 0);
    }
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
        const swing=Math.sin(t)*(limb.leg?0.48:0.38);
        limb.hip.rotation.x=swing*(limb.side===1?1:-1);
        limb.knee.rotation.x=limb.leg?Math.max(0,Math.sin(t+(limb.side===1?0:Math.PI)))*0.7:0;
        if(!limb.leg) limb.knee.rotation.x=-swing*0.45;
      }
    } else {
      for(const limb of limbs) { limb.hip.rotation.x=THREE.MathUtils.damp(limb.hip.rotation.x,0,9,dt); limb.knee.rotation.x=THREE.MathUtils.damp(limb.knee.rotation.x,0,9,dt); }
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
  status.textContent="MUNDO 3D • R15";
  addEventListener("resize",()=>{
    camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth,innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  });
} catch (error) {
  console.error(error);
  errorBox.hidden=false;
  errorBox.textContent="Não foi possível iniciar o mundo 3D. Verifique a conexão e recarregue a página.";
  status.textContent="FALHA AO INICIAR";
}
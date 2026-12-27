/**
 * Procedural 3D FAQ robot (three.js). Loaded lazily by FaqRobot; nothing here runs on the server.
 * Built from separately animated parts: float (root), head (look/tilt), eyes (blink),
 * antennas (sway), arms (wave). Monochrome: ceramic white, glossy black visor, white eyes,
 * charcoal antennas, metallic grey joints. Transparent background.
 */
import {
  ACESFilmicToneMapping,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export interface RobotController {
  /** Pointer position relative to the robot centre, each axis roughly -1…1; null when not hovering. */
  setPointer(point: { x: number; y: number } | null): void;
  /** Small "got it" hop + wave, used on click. */
  acknowledge(): void;
  /** Start a greeting wave now (hover). */
  greet(): void;
  dispose(): void;
}

interface Options {
  reducedMotion: boolean;
  maxPixelRatio?: number;
}

const HEAD_SCALE = { x: 1.12, y: 0.92, z: 1 };
const HEAD_RADIUS = 0.85;

export function createRobot(container: HTMLElement, { reducedMotion, maxPixelRatio = 2 }: Options): RobotController {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
  renderer.domElement.style.display = "block";
  renderer.domElement.setAttribute("aria-hidden", "true");
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  // Soft studio reflections, generated once on the GPU (no network request).
  const pmrem = new PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTexture = pmrem.fromScene(roomEnv, 0.04).texture;
  scene.environment = envTexture;
  roomEnv.dispose();
  pmrem.dispose();

  scene.add(new HemisphereLight(0xffffff, 0x8a8a8a, 0.55));
  const key = new DirectionalLight(0xffffff, 1.6);
  key.position.set(-2.5, 4, 5);
  scene.add(key);
  const rim = new DirectionalLight(0xffffff, 0.9);
  rim.position.set(3, 2, -3);
  scene.add(rim);

  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0.35, 7.6);
  camera.lookAt(0, 0.3, 0);

  // ---- materials (shared) ----
  const ceramic = new MeshPhysicalMaterial({ color: new Color("#f3f3f1"), roughness: 0.28, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12 });
  const visor = new MeshPhysicalMaterial({ color: new Color("#050505"), roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03 });
  const eyeGlow = new MeshBasicMaterial({ color: new Color("#ffffff") });
  const charcoal = new MeshStandardMaterial({ color: new Color("#1b1b1b"), roughness: 0.45, metalness: 0.3 });
  const steel = new MeshStandardMaterial({ color: new Color("#9a9a9a"), roughness: 0.3, metalness: 0.85 });
  const materials: Material[] = [ceramic, visor, eyeGlow, charcoal, steel];
  const geometries: BufferGeometry[] = [];
  const mesh = (geometry: BufferGeometry, material: Material) => {
    geometries.push(geometry);
    return new Mesh(geometry, material);
  };

  // ---- body ----
  const root = new Group();
  scene.add(root);
  const body = mesh(new SphereGeometry(0.62, 48, 32), ceramic);
  body.scale.set(1, 1.12, 0.95);
  body.position.y = -0.62;
  root.add(body);
  const neck = mesh(new CylinderGeometry(0.2, 0.24, 0.14, 32), steel);
  neck.position.y = 0.02;
  root.add(neck);

  // ---- head ----
  const head = new Group();
  head.position.y = 0.66;
  root.add(head);
  const shell = mesh(new SphereGeometry(HEAD_RADIUS, 64, 48), ceramic);
  shell.scale.set(HEAD_SCALE.x, HEAD_SCALE.y, HEAD_SCALE.z);
  head.add(shell);
  // Curved glossy visor band across the front of the head.
  const visorBand = mesh(
    new SphereGeometry(HEAD_RADIUS * 1.012, 64, 32, Math.PI / 2 - 0.82, 1.64, Math.PI / 2 - 0.4, 0.8),
    visor,
  );
  visorBand.scale.copy(shell.scale);
  head.add(visorBand);

  // Eyes sit on the visor surface; blinking scales them vertically.
  const eyeGeometry = new SphereGeometry(0.155, 32, 16);
  geometries.push(eyeGeometry);
  const eyes: Mesh[] = [-1, 1].map((side) => {
    const eye = new Mesh(eyeGeometry, eyeGlow);
    const x = side * 0.31;
    const y = 0.02;
    const r = HEAD_RADIUS * 1.02;
    const z = Math.sqrt(Math.max(0, r * r - (x / HEAD_SCALE.x) ** 2 - (y / HEAD_SCALE.y) ** 2)) * HEAD_SCALE.z;
    eye.position.set(x, y, z - 0.035);
    eye.scale.set(0.72, 1.05, 0.28);
    eye.rotation.y = side * 0.32;
    head.add(eye);
    return eye;
  });

  // Side "ears": black discs with a metallic ring.
  for (const side of [-1, 1]) {
    const ear = mesh(new CylinderGeometry(0.2, 0.2, 0.1, 32), charcoal);
    ear.rotation.z = Math.PI / 2;
    ear.position.set(side * HEAD_RADIUS * HEAD_SCALE.x * 0.97, 0, 0);
    head.add(ear);
    const ring = mesh(new TorusGeometry(0.2, 0.025, 12, 32), steel);
    ring.rotation.y = Math.PI / 2;
    ring.position.copy(ear.position);
    head.add(ring);
  }

  // Antennas: pivot at the head surface so they sway from the base.
  const antennaStem = new CylinderGeometry(0.018, 0.022, 0.55, 12);
  antennaStem.translate(0, 0.275, 0);
  const antennaTip = new SphereGeometry(0.05, 16, 12);
  geometries.push(antennaStem, antennaTip);
  const antennas: Group[] = [-1, 1].map((side) => {
    const pivot = new Group();
    pivot.position.set(side * 0.38, HEAD_RADIUS * HEAD_SCALE.y * 0.86, 0.02);
    pivot.rotation.z = -side * 0.12;
    const stem = new Mesh(antennaStem, charcoal);
    const tip = new Mesh(antennaTip, charcoal);
    tip.position.y = 0.57;
    pivot.add(stem, tip);
    head.add(pivot);
    return pivot;
  });

  // Arms: pivot at the shoulder; the capsule hangs down from it.
  const armGeometry = new CapsuleGeometry(0.12, 0.34, 8, 16);
  armGeometry.translate(0, -0.29, 0);
  const shoulderGeometry = new SphereGeometry(0.1, 16, 12);
  geometries.push(armGeometry, shoulderGeometry);
  const REST_Z = 0.28;
  const arms: Group[] = [-1, 1].map((side) => {
    const pivot = new Group();
    pivot.position.set(side * 0.6, -0.3, 0.02);
    pivot.rotation.z = side * REST_Z;
    const joint = new Mesh(shoulderGeometry, steel);
    const arm = new Mesh(armGeometry, ceramic);
    pivot.add(joint, arm);
    root.add(pivot);
    return pivot;
  });

  // ---- sizing ----
  const resize = () => {
    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = `${width}px`;
    renderer.domElement.style.height = `${height}px`;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  resize();
  const resizeObserver = new ResizeObserver(() => {
    resize();
    if (reducedMotion) render();
  });
  resizeObserver.observe(container);

  // ---- animation state ----
  const rand = (min: number, max: number) => min + Math.random() * (max - min);
  let clock = 0;
  let last = performance.now();
  let nextBlink = rand(1.5, 3.5);
  let blinkStart = -1;
  let pendingDoubleBlink = false;
  let nextWave = rand(3, 6);
  let waveStart = -1;
  let waveSide = 1;
  let hop = 0;
  let pointer: { x: number; y: number } | null = null;
  const look = { x: 0, y: 0 };

  const WAVE_DURATION = 2.0;
  const BLINK_DURATION = 0.17;

  const startWave = (side?: number) => {
    if (waveStart >= 0) return;
    waveSide = side ?? (Math.random() < 0.65 ? 1 : -1);
    waveStart = clock;
  };

  const step = (dt: number) => {
    clock += dt;
    const t = clock;

    // Float: slow vertical drift with a hint of tilt; click hop decays on top.
    hop = Math.max(0, hop - dt * 1.6);
    root.position.y = Math.sin(t * 1.35) * 0.07 + Math.sin(Math.min(1, hop) * Math.PI) * 0.18;
    root.rotation.z = Math.sin(t * 0.8) * 0.035;
    root.rotation.y = Math.sin(t * 0.5) * 0.06;

    // Head: follow the pointer while hovered, otherwise a gentle idle glance.
    const targetX = pointer ? MathUtils.clamp(pointer.x, -1, 1) * 0.42 : Math.sin(t * 0.37) * 0.12;
    const targetY = pointer ? MathUtils.clamp(-pointer.y, -1, 1) * 0.22 : Math.sin(t * 0.53) * 0.04;
    look.x += (targetX - look.x) * Math.min(1, dt * 6);
    look.y += (targetY - look.y) * Math.min(1, dt * 6);
    head.rotation.y = look.x;
    head.rotation.x = -look.y;
    head.rotation.z = pointer ? -look.x * 0.18 : Math.sin(t * 0.7) * 0.04;

    // Antennas: independent, slightly irregular sway on two axes.
    antennas[0].rotation.x = Math.sin(t * 1.9) * 0.09 + Math.sin(t * 3.1) * 0.03;
    antennas[0].rotation.z = 0.12 + Math.sin(t * 1.4 + 0.6) * 0.1;
    antennas[1].rotation.x = Math.sin(t * 1.6 + 1.3) * 0.1 + Math.sin(t * 2.7) * 0.025;
    antennas[1].rotation.z = -0.12 + Math.sin(t * 1.15 + 2.1) * 0.11;

    // Blink every ~3–6 s, sometimes twice.
    if (blinkStart < 0 && t >= nextBlink) blinkStart = t;
    let lid = 1;
    if (blinkStart >= 0) {
      const p = (t - blinkStart) / BLINK_DURATION;
      if (p >= 1) {
        blinkStart = -1;
        if (!pendingDoubleBlink && Math.random() < 0.22) {
          pendingDoubleBlink = true;
          nextBlink = t + 0.12;
        } else {
          pendingDoubleBlink = false;
          nextBlink = t + rand(3, 6);
        }
      } else {
        lid = Math.max(0.08, Math.abs(Math.cos(p * Math.PI)));
      }
    }
    for (const eye of eyes) eye.scale.y = 1.05 * lid;

    // Wave every ~5–10 s: raise one arm, wave 2–3 times, lower it.
    if (waveStart < 0 && t >= nextWave) startWave();
    for (const [index, pivot] of arms.entries()) {
      const side = index === 0 ? -1 : 1;
      let z = side * (REST_Z + Math.sin(t * 1.35 + index) * 0.03);
      let x = 0;
      if (waveStart >= 0 && side === waveSide) {
        const p = (t - waveStart) / WAVE_DURATION;
        if (p >= 1) {
          waveStart = -1;
          nextWave = t + rand(5, 10);
        } else {
          const raise = p < 0.2 ? MathUtils.smootherstep(p, 0, 0.2) : p > 0.8 ? 1 - MathUtils.smootherstep(p, 0.8, 1) : 1;
          const wiggle = p > 0.2 && p < 0.8 ? Math.sin(((p - 0.2) / 0.6) * Math.PI * 5) * 0.32 : 0;
          z = side * (REST_Z + raise * 2.25 + wiggle);
          x = -raise * 0.25;
        }
      }
      pivot.rotation.z = z;
      pivot.rotation.x = x;
    }
  };

  const render = () => renderer.render(scene, camera);

  // ---- loop: paused while the tab is hidden; a single still frame for reduced motion ----
  let frame = 0;
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt);
    render();
    frame = requestAnimationFrame(tick);
  };
  const start = () => {
    if (reducedMotion || frame || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };
  const stop = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };
  const onVisibility = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVisibility);

  if (reducedMotion) {
    step(0);
    render();
  } else {
    start();
  }

  return {
    setPointer(point) {
      pointer = point;
      if (reducedMotion) {
        // Still frame, but let the head face the visitor.
        look.x = point ? MathUtils.clamp(point.x, -1, 1) * 0.42 : 0;
        look.y = point ? MathUtils.clamp(-point.y, -1, 1) * 0.22 : 0;
        head.rotation.y = look.x;
        head.rotation.x = -look.y;
        render();
      }
    },
    acknowledge() {
      if (reducedMotion) return;
      hop = 1;
      startWave(1);
    },
    greet() {
      if (!reducedMotion) startWave();
    },
    dispose() {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
      resizeObserver.disconnect();
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      envTexture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

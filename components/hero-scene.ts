// The three.js view at the top of the landing page. Lengths are in Mpc/h, centred on the halo.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import hero from '@/content/hero.json';
import { crowding, track } from '@/lib/method-data';
import { Cloud } from './method-scene';

const { moments } = hero;
/** Seconds from the first moment to the finished halo. */
const LENGTH = 24;
/** Part of the journey after which the halo has finished forming. */
const FORMED = 0.86;

async function load(part: (typeof hero.parts)[number]) {
  const response = await fetch(`/data/hero/${part.file}`);
  if (!response.ok || !response.body) throw new Error(`${part.file}: ${response.status}`);
  const plain = response.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(plain).arrayBuffer());
  // stored as differences between moments, low bytes first and then high bytes, to pack tightly
  const width = (part.web + part.halo) * 3;
  const total = width * moments;
  const values = new Int16Array(total);
  for (let i = 0; i < total; i++) {
    const step = bytes[i] | (bytes[total + i] << 8);
    values[i] = step + (i < width ? 0 : values[i - width]);
  }
  const cut = (from: number, count: number) =>
    Array.from({ length: moments }, (_, f) => {
      const start = f * width + from * 3;
      return Float32Array.from(values.subarray(start, start + count * 3), (v) => v * hero.unit);
    });
  return { web: cut(0, part.web), halo: cut(part.web, part.halo) };
}

export function redshiftAt(progress: number) {
  const v = Math.min(1, progress / FORMED) * (moments - 1);
  const i = Math.min(moments - 2, Math.floor(v));
  const a = hero.scaleFactors[i] + (v - i) * (hero.scaleFactors[i + 1] - hero.scaleFactors[i]);
  const z = 1 / a - 1;
  return z < 0.05 ? '0' : z.toFixed(z < 10 ? 1 : 0);
}

const smooth = (v: number) => {
  const c = Math.max(0, Math.min(1, v));
  return c * c * (3 - 2 * c);
};

export class HeroScene {
  progress = 0;
  playing = true;
  onMove: (progress: number) => void = () => {};
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 0.01, 200);
  private clouds: { cloud: Cloud; web: boolean }[] = [];
  /** Where the halo is at each moment, so the camera can follow it. */
  private path: THREE.CatmullRomCurve3 | null = null;
  private shown = 0;
  private pixels = 1000;
  private clock = 0;
  private spin = 0;
  private angle = { yaw: 0.9, pitch: 0.28 };
  private goal = { yaw: 0.9, pitch: 0.28 };
  private held: { id: number; x: number; y: number } | null = null;
  private undo: (() => void)[] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    private still: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
    this.renderer.setClearColor(new THREE.Color(0x030814).convertSRGBToLinear());
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.5, 0.45));
    this.composer.addPass(new OutputPass());

    const resize = new ResizeObserver(() => this.resize());
    resize.observe(canvas);
    const seen = new IntersectionObserver(([entry]) =>
      this.renderer.setAnimationLoop(entry.isIntersecting ? this.draw : null),
    );
    seen.observe(canvas);
    this.undo.push(
      () => resize.disconnect(),
      () => seen.disconnect(),
    );
    const listen = <K extends keyof HTMLElementEventMap>(
      name: K,
      run: (event: HTMLElementEventMap[K]) => void,
    ) => {
      canvas.addEventListener(name, run);
      this.undo.push(() => canvas.removeEventListener(name, run));
    };
    listen('pointerdown', (event) => {
      this.held = { id: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    });
    listen('pointermove', (event) => {
      if (this.held?.id !== event.pointerId) return;
      this.turn((event.clientX - this.held.x) * 0.005, (event.clientY - this.held.y) * 0.004);
      this.held = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    const release = () => {
      this.held = null;
    };
    listen('pointerup', release);
    listen('pointercancel', release);
    this.resize();
  }

  turn(x: number, y: number) {
    this.goal.yaw -= x;
    this.goal.pitch = Math.max(-1.3, Math.min(1.3, this.goal.pitch + y));
  }

  /** Loads the particles; small screens get the first part only. */
  async fill(small: boolean, open: () => boolean) {
    const parts = await Promise.all(hero.parts.slice(0, small ? 1 : undefined).map(load));
    if (!open()) return;
    const join = (key: 'web' | 'halo') =>
      Array.from({ length: moments }, (_, f) => {
        const pieces = parts.map((part) => part[key][f]);
        const all = new Float32Array(pieces.reduce((sum, piece) => sum + piece.length, 0));
        pieces.reduce((at, piece) => (all.set(piece, at), at + piece.length), 0);
        return all;
      });
    for (const web of [true, false]) {
      const frames = join(web ? 'web' : 'halo');
      const count = frames[0].length / 3;
      if (!web)
        this.path = new THREE.CatmullRomCurve3(
          track(frames, 0.25).map(([x, y, z]) => new THREE.Vector3(x, y, z)),
        );
      const each = (web ? hero.webVolume : hero.haloVolume) / count;
      const cloud = new Cloud(
        {
          frames,
          heat: frames.map((frame) =>
            web ? crowding(frame, 0.3, each, 0.3, 3) : crowding(frame, 0.07, each, 0.8, 4.8),
          ),
          kinds: new Float32Array(count).fill(web ? 1 : 2),
        },
        (web ? 0.06 : 0.02) * (small ? 1.25 : 1),
      );
      if (web) cloud.points.material.uniforms.haze.value = 0.92;
      this.clouds.push({ cloud, web });
      this.scene.add(cloud.points);
    }
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    for (const undo of this.undo) undo();
    for (const { cloud } of this.clouds) cloud.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, width < 700 ? 2 : 1.5);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(width, height);
    this.camera.aspect = width / height;
    // the halo sits beside the title on wide screens and above it on narrow ones
    const [x, y] = width > 900 ? [-0.17 * width, 0] : [0, 0.14 * height];
    this.camera.setViewOffset(width, height, x, y, width, height);
    this.pixels = (height * ratio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  }

  private draw = (now: number) => {
    const passed = Math.min(60, now - this.clock) / 1000;
    this.clock = now;
    if (!this.clouds.length) return;
    if (this.playing) {
      if (this.progress < 1) {
        this.progress = Math.min(1, this.progress + passed / LENGTH);
        this.onMove(this.progress);
      }
      if (!this.still && !this.held) this.spin += passed * 0.035;
    }
    const s = this.progress;
    const follow = this.still ? 1 : 1 - Math.exp(-passed / 0.18);
    this.angle.yaw += (this.goal.yaw - this.angle.yaw) * follow;
    this.angle.pitch += (this.goal.pitch - this.angle.pitch) * follow;
    this.shown += (1 - this.shown) * (this.still ? 1 : 1 - Math.exp(-passed / 0.9));

    // drift through the web while it forms, then close in on the finished halo
    const distance = Math.exp(
      THREE.MathUtils.lerp(Math.log(27), Math.log(9), smooth(s / 0.62)) +
        Math.log(1.9 / 9) * smooth((s - 0.5) / 0.5),
    );
    const yaw = this.angle.yaw + this.spin + s * 0.9;
    const { pitch } = this.angle;
    this.camera.position.set(
      distance * Math.cos(pitch) * Math.sin(yaw),
      distance * Math.sin(pitch),
      distance * Math.cos(pitch) * Math.cos(yaw),
    );
    const target = this.path?.getPoint(Math.min(1, s / FORMED)) ?? new THREE.Vector3();
    this.camera.position.add(target);
    this.camera.lookAt(target);
    this.camera.near = distance * 0.01;
    this.camera.updateProjectionMatrix();

    const near = smooth((s - 0.55) / 0.45);
    for (const { cloud, web } of this.clouds) {
      const { uniforms } = cloud.points.material;
      cloud.points.visible = true;
      cloud.time(Math.min(1, s / FORMED) * cloud.last);
      uniforms.pixels.value = this.pixels;
      uniforms.strength.value = this.shown * (web ? 2.1 - 0.7 * smooth(s / 0.4) - 0.8 * near : 0.34 - 0.22 * near);
    }
    this.composer.render();
  };
}

// The three.js scene behind the method page. Lengths are in Mpc/h, with the box centred on the origin.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Region, Vec } from '@/lib/regions';

export const BOX = 100;

const POINT_VERTEX = `
attribute vec3 before; attribute vec3 next; attribute vec3 after; attribute vec3 grid;
attribute float heat; attribute float nextHeat; attribute float kind;
uniform float t, amp, size, pixels, strength, haze; uniform vec3 groups;
varying vec3 tint;
vec3 cosmic(float h) {
  vec3 c = mix(vec3(0.03, 0.12, 0.30), vec3(0.10, 0.42, 0.85), smoothstep(0.0, 0.35, h));
  c = mix(c, vec3(0.95, 0.36, 0.66), smoothstep(0.35, 0.75, h));
  return mix(c, vec3(1.0, 0.86, 0.80), smoothstep(0.75, 1.0, h));
}
void main() {
  // smooth path through four saved moments
  vec3 a = 2.0 * position, b = next - before;
  vec3 c = 2.0 * before - 5.0 * position + 4.0 * next - after, d = 3.0 * position - before - 3.0 * next + after;
  vec3 p = 0.5 * (a + b * t + c * t * t + d * t * t * t);
  p = grid + (p - grid) * amp;
  vec4 eye = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * eye;
  float h = mix(heat, nextHeat, t);
  float shown = kind < 0.5 ? groups.x : kind < 1.5 ? groups.y : groups.z;
  vec3 colour = kind < 0.5 ? cosmic(h * 0.35 + 0.12) : kind < 1.5 ? cosmic(h) : cosmic(0.62 + 0.38 * h);
  float across = size * pixels / max(0.001, -eye.z);
  float drawn = clamp(across, 1.5, 60.0);
  // points smaller than a pixel get dimmer instead
  float dim = min(1.0, (across * across) / (drawn * drawn));
  gl_PointSize = drawn;
  tint = colour * shown * strength * (0.25 + 1.5 * h * h) * max(dim, 0.12) *
    (1.0 - haze * smoothstep(8.0, 40.0, across * 1000.0 / pixels)) * smoothstep(0.0, 0.02 * pixels / 1000.0, -eye.z);
}`;
const POINT_FRAGMENT = `
varying vec3 tint;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float glow = exp(-5.0 * r * r) - 0.0067;
  gl_FragColor = vec4(tint * glow, 1.0);
}`;
const RING_VERTEX = `
attribute float rank; attribute float chosen;
uniform float appear, narrow, ratio; varying float seen; varying float pick;
void main() {
  vec4 eye = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * eye;
  pick = chosen;
  float on = smoothstep(rank, rank + 0.08, appear * 1.08);
  seen = on * (chosen > 0.5 ? 1.0 : 1.0 - narrow);
  float pop = 1.0 + 1.6 * (1.0 - smoothstep(rank, rank + 0.2, appear * 1.2));
  gl_PointSize = ratio * (chosen > 0.5 ? mix(8.0, 17.0, narrow) : 6.0) * pop;
}`;
const RING_FRAGMENT = `
varying float seen; varying float pick; uniform float narrow;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float ring = smoothstep(0.66, 0.76, r) * (1.0 - smoothstep(0.86, 0.98, r));
  if (ring * seen < 0.01) discard;
  vec3 colour = mix(vec3(0.45, 0.72, 1.0), vec3(1.0, 0.50, 0.74), pick * narrow);
  gl_FragColor = vec4(colour * ring * seen * mix(0.2, 1.4, pick * narrow), 1.0);
}`;
const SHELL_VERTEX = `
varying vec3 normalEye; varying vec3 toEye;
void main() {
  vec4 eye = modelViewMatrix * vec4(position, 1.0);
  normalEye = normalize(normalMatrix * normal); toEye = normalize(-eye.xyz);
  gl_Position = projectionMatrix * eye;
}`;
const SHELL_FRAGMENT = `
uniform vec3 colour; uniform float shown; varying vec3 normalEye; varying vec3 toEye;
void main() {
  float edge = pow(1.0 - abs(dot(normalize(normalEye), normalize(toEye))), 2.5);
  gl_FragColor = vec4(colour * (0.004 + 0.11 * edge) * shown, 1.0);
}`;

const glow = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
} as const;

export interface CloudData {
  frames: Float32Array[];
  heat: Uint8Array[];
  /** 0 for heavy particles left outside, 1 inside the region, 2 in the halo. */
  kinds: Float32Array;
  /** Where each particle sat before it was displaced or split. */
  grid?: Float32Array;
}

/** Particles whose positions are known at several moments. */
export class Cloud {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private positions: THREE.BufferAttribute[];
  private heats: THREE.BufferAttribute[];
  private at = -1;

  constructor(data: CloudData, size: number) {
    const count = data.kinds.length;
    this.positions = data.frames.map((f) => new THREE.BufferAttribute(f, 3));
    this.heats = data.heat.map((h) => new THREE.BufferAttribute(h, 1, true));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('kind', new THREE.BufferAttribute(data.kinds, 1));
    geometry.setAttribute(
      'grid',
      new THREE.BufferAttribute(data.grid ?? new Float32Array(3 * count), 3),
    );
    const material = new THREE.ShaderMaterial({
      ...glow,
      vertexShader: POINT_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      uniforms: {
        t: { value: 0 },
        amp: { value: 1 },
        size: { value: size },
        pixels: { value: 1000 },
        strength: { value: 0 },
        // how far to fade particles that drift right past the camera
        haze: { value: 0 },
        groups: { value: new THREE.Vector3(1, 1, 1) },
      },
    });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.time(0);
  }

  get last() {
    return this.positions.length - 1;
  }

  /** Moves to a point between saved moments: 0 is the first, `last` the final one. */
  time(value: number) {
    const v = Math.max(0, Math.min(this.last, value));
    const i = Math.min(this.last - 1, Math.floor(v));
    if (i !== this.at) {
      this.at = i;
      const { geometry } = this.points;
      const pick = (n: number) => Math.max(0, Math.min(this.last, n));
      geometry.setAttribute('before', this.positions[pick(i - 1)]);
      geometry.setAttribute('position', this.positions[i]);
      geometry.setAttribute('next', this.positions[i + 1]);
      geometry.setAttribute('after', this.positions[pick(i + 2)]);
      geometry.setAttribute('heat', this.heats[i]);
      geometry.setAttribute('nextHeat', this.heats[i + 1]);
    }
    this.points.material.uniforms.t.value = v - i;
  }

  kinds(values: Float32Array) {
    this.points.geometry.setAttribute('kind', new THREE.BufferAttribute(values, 1));
  }

  dispose() {
    const { geometry } = this.points;
    // hand every saved moment back to the geometry so all of them are freed
    this.positions.forEach((p, i) => geometry.setAttribute(`p${i}`, p));
    this.heats.forEach((h, i) => geometry.setAttribute(`h${i}`, h));
    geometry.dispose();
    this.points.material.dispose();
  }
}

export interface Look {
  cloud: string;
  strength: number;
  time: number;
  amp?: number;
  groups?: Vec;
}
export interface Frame {
  target: Vec;
  distance: number;
  looks: Look[];
  walls: number;
  box: number;
  rings: { appear: number; narrow: number } | null;
  region: { shape: Region; origin: Vec; shown: number } | null;
  clear: { radius: number; origin: Vec; shown: number } | null;
  tags: boolean;
}

const ease = (now: number, goal: number, k: number) => now + (goal - now) * k;

export class MethodScene {
  zoom = 1;
  tags: { element: HTMLElement; position: Vec }[] = [];
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.02, 600);
  private controls: OrbitControls;
  private clouds = new Map<string, Cloud>();
  private walls: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private box: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private rings: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  private shells: Record<
    'ball' | 'cube' | 'clear',
    { group: THREE.Group; fill: THREE.ShaderMaterial; line: THREE.LineBasicMaterial }
  >;
  private frame: Frame | null = null;
  private distance = 300;
  private wallsShown = 0;
  private height = 1;
  private clock = 0;
  private observers: { disconnect(): void }[] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    private still: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
    // passes work in linear light, so the page's background colour is converted first
    this.renderer.setClearColor(new THREE.Color(0x030814).convertSRGBToLinear());
    // keeps the blues and pinks from washing out where particles pile up
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.4, 0.5));
    this.composer.addPass(new OutputPass());

    this.camera.position.set(0.62, 0.36, 0.7).multiplyScalar(300);
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.06,
      enablePan: false,
      enableZoom: false,
      rotateSpeed: 0.6,
      autoRotate: !still,
      autoRotateSpeed: 0.35,
    });

    this.box = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(BOX, BOX, BOX)),
      new THREE.LineBasicMaterial({ color: 0x5f86ad, transparent: true }),
    );
    this.scene.add(this.box);
    const loader = new THREE.TextureLoader();
    // each wall shows a slice through the box; rows run along `up`, columns along `right`
    for (const [normal, up, right] of [
      [0, 1, 2],
      [1, 0, 2],
      [2, 0, 1],
    ]) {
      const positions: number[] = [];
      const uv: number[] = [];
      for (const [r, c] of [
        [0, 0],
        [0, 1],
        [1, 1],
        [1, 0],
      ]) {
        const p = [0, 0, 0];
        p[normal] = 0;
        p[up] = (r - 0.5) * BOX;
        p[right] = (c - 0.5) * BOX;
        positions.push(...p);
        uv.push(c, 1 - r);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setIndex([0, 1, 2, 0, 2, 3]);
      const map = loader.load(`/data/method/wall-${normal}.webp`);
      map.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const wall = new THREE.Mesh(geometry, material);
      wall.renderOrder = -1;
      this.walls.push(wall);
      this.scene.add(wall);
    }

    const circles: number[] = [];
    for (const c of [-0.75, -0.4, 0, 0.4, 0.75])
      for (let i = 0; i < 96; i++)
        for (const n of [i, i + 1]) {
          const angle = (n / 96) * 2 * Math.PI;
          const r = Math.sqrt(1 - c * c);
          circles.push(r * Math.cos(angle), c, r * Math.sin(angle));
        }
    for (let m = 0; m < 6; m++)
      for (let i = 0; i < 96; i++)
        for (const n of [i, i + 1]) {
          const angle = (n / 96) * 2 * Math.PI;
          const turn = (m / 6) * Math.PI;
          circles.push(
            Math.cos(angle) * Math.cos(turn),
            Math.sin(angle),
            Math.cos(angle) * Math.sin(turn),
          );
        }
    const net = new THREE.BufferGeometry();
    net.setAttribute('position', new THREE.Float32BufferAttribute(circles, 3));
    const shell = (solid: THREE.BufferGeometry, lines: THREE.BufferGeometry, colour: number) => {
      const fill = new THREE.ShaderMaterial({
        ...glow,
        side: THREE.DoubleSide,
        vertexShader: SHELL_VERTEX,
        fragmentShader: SHELL_FRAGMENT,
        uniforms: { colour: { value: new THREE.Color(colour) }, shown: { value: 0 } },
      });
      const line = new THREE.LineBasicMaterial({
        color: colour,
        transparent: true,
        depthTest: false,
      });
      const group = new THREE.Group();
      group.add(new THREE.Mesh(solid, fill), new THREE.LineSegments(lines, line));
      group.matrixAutoUpdate = false;
      group.visible = false;
      this.scene.add(group);
      return { group, fill, line };
    };
    const ball = new THREE.SphereGeometry(1, 64, 40);
    const cube = new THREE.BoxGeometry(2, 2, 2);
    this.shells = {
      ball: shell(ball, net, 0xcfe4ff),
      cube: shell(cube, new THREE.EdgesGeometry(cube), 0xcfe4ff),
      clear: shell(ball, net, 0x8fe0c8),
    };

    const resize = new ResizeObserver(() => this.resize());
    resize.observe(canvas);
    // only draw while the view is on screen
    const seen = new IntersectionObserver(([entry]) =>
      this.renderer.setAnimationLoop(entry.isIntersecting ? this.draw : null),
    );
    seen.observe(canvas);
    this.observers.push(resize, seen);
    this.resize();
  }

  set(name: string, data: CloudData | null, size = 1) {
    const old = this.clouds.get(name);
    if (old) {
      this.scene.remove(old.points);
      old.dispose();
      this.clouds.delete(name);
    }
    if (!data) return;
    const cloud = new Cloud(data, size);
    this.clouds.set(name, cloud);
    this.scene.add(cloud.points);
  }

  recolour(name: string, kinds: Float32Array) {
    this.clouds.get(name)?.kinds(kinds);
  }

  place(name: string, origin: Vec) {
    this.clouds.get(name)?.points.position.set(...origin);
  }

  /** Halos to mark, heaviest first. */
  mark(positions: Float32Array, chosen: Float32Array) {
    const count = chosen.length;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('chosen', new THREE.BufferAttribute(chosen, 1));
    geometry.setAttribute(
      'rank',
      new THREE.BufferAttribute(
        Float32Array.from({ length: count }, (_, i) => (i / count) * 0.92),
        1,
      ),
    );
    this.rings = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        ...glow,
        vertexShader: RING_VERTEX,
        fragmentShader: RING_FRAGMENT,
        uniforms: { appear: { value: 0 }, narrow: { value: 0 }, ratio: { value: 1 } },
      }),
    );
    this.rings.frustumCulled = false;
    this.scene.add(this.rings);
  }

  show(frame: Frame) {
    this.frame = frame;
  }

  turn(x: number, y: number) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const angles = new THREE.Spherical().setFromVector3(offset);
    angles.theta -= x;
    angles.phi = Math.max(0.05, Math.min(Math.PI - 0.05, angles.phi - y));
    this.camera.position.copy(this.controls.target).add(offset.setFromSpherical(angles));
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    for (const observer of this.observers) observer.disconnect();
    this.controls.dispose();
    for (const name of [...this.clouds.keys()]) this.set(name, null);
    this.scene.traverse((item) => {
      if (
        item instanceof THREE.Mesh ||
        item instanceof THREE.Points ||
        item instanceof THREE.LineSegments
      ) {
        item.geometry.dispose();
        if (item.material instanceof THREE.MeshBasicMaterial) item.material.map?.dispose();
        item.material.dispose();
      }
    });
    this.composer.dispose();
    this.renderer.dispose();
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, width < 700 ? 2 : 1.75);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(width, height);
    this.camera.aspect = width / height;
    // keep the same scene in view on tall screens
    const half = Math.tan((19 * Math.PI) / 180);
    this.camera.fov =
      (2 * Math.atan(half / Math.min(1, this.camera.aspect)) * 180) / Math.PI;
    this.camera.updateProjectionMatrix();
    this.height =
      (height * ratio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  }

  private draw = (now: number) => {
    const { frame, controls, camera } = this;
    const passed = Math.min(60, now - this.clock);
    this.clock = now;
    if (!frame) return;
    const k = this.still ? 1 : 1 - Math.exp(-passed / 320);

    // the visitor sets the angle, the story sets where to look and how close
    const target = new THREE.Vector3(...frame.target);
    const away = camera.position.clone().sub(controls.target).normalize();
    this.distance *= (frame.distance / this.zoom / this.distance) ** k;
    // when diving into one halo, move across before going in
    controls.target.lerp(target, this.still ? 1 : 1 - Math.exp(-passed / 200));
    camera.position.copy(controls.target).addScaledVector(away, this.distance);
    camera.near = Math.max(0.01, this.distance * 0.01);
    camera.far = this.distance * 4 + 200;
    camera.updateProjectionMatrix();
    controls.update(passed / 1000);

    for (const [name, cloud] of this.clouds) {
      const look = frame.looks.find((item) => item.cloud === name);
      const { uniforms } = cloud.points.material;
      uniforms.strength.value = ease(uniforms.strength.value, look?.strength ?? 0, k);
      cloud.points.visible = uniforms.strength.value > 0.004;
      if (!look) continue;
      cloud.time(look.time * cloud.last);
      uniforms.amp.value = look.amp ?? 1;
      uniforms.pixels.value = this.height;
      const groups = uniforms.groups.value as THREE.Vector3;
      groups.lerp(new THREE.Vector3(...(look.groups ?? [1, 1, 1])), k);
    }

    this.wallsShown = ease(this.wallsShown, frame.walls, k);
    this.walls.forEach((wall, i) => {
      // the box repeats, so each slice can sit on whichever side is behind
      const side = camera.position.getComponent(i) > 0 ? -1 : 1;
      wall.position.setComponent(i, (side * BOX) / 2);
      wall.material.opacity = this.wallsShown;
      wall.visible = this.wallsShown > 0.01;
    });
    this.box.material.opacity = ease(this.box.material.opacity, frame.box, k);
    this.box.visible = this.box.material.opacity > 0.01;

    if (this.rings) {
      const { uniforms } = this.rings.material;
      this.rings.visible = !!frame.rings;
      uniforms.appear.value = frame.rings?.appear ?? 0;
      uniforms.narrow.value = frame.rings?.narrow ?? 0;
      uniforms.ratio.value = this.renderer.getPixelRatio();
    }

    const place = (
      shell: MethodScene['shells']['ball'],
      shown: number,
      origin: Vec,
      centre: Vec,
      axes: Region['axes'],
    ) => {
      shell.group.visible = shown > 0.01;
      shell.fill.uniforms.shown.value = shown;
      shell.line.opacity = 0.32 * shown;
      const basis = axes.map((axis) => new THREE.Vector3(...axis));
      shell.group.matrix
        .makeBasis(basis[0], basis[1], basis[2])
        .setPosition(origin[0] + centre[0], origin[1] + centre[1], origin[2] + centre[2]);
    };
    const { region, clear } = frame;
    this.shells.ball.group.visible = this.shells.cube.group.visible = false;
    this.shells.clear.group.visible = false;
    if (region)
      place(
        this.shells[region.shape.box ? 'cube' : 'ball'],
        region.shown,
        region.origin,
        region.shape.centre,
        region.shape.axes,
      );
    if (clear) {
      const r = clear.radius;
      place(this.shells.clear, clear.shown, clear.origin, [0, 0, 0], [
        [r, 0, 0],
        [0, r, 0],
        [0, 0, r],
      ]);
    }

    const spot = new THREE.Vector3();
    camera.updateMatrixWorld();
    for (const { element, position } of this.tags) {
      element.hidden = !frame.tags;
      if (!frame.tags) continue;
      spot.set(...position).project(camera);
      const x = ((spot.x + 1) / 2) * this.canvas.clientWidth;
      const y = ((1 - spot.y) / 2) * this.canvas.clientHeight;
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    this.composer.render();
  };
}

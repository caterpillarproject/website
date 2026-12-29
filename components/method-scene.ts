// Draws particle clouds with WebGL, and outlines and labels on a flat canvas above them.
import { type Region, type Vec } from '@/lib/regions';

export interface Cloud {
  count: number;
  /** One set of positions per moment. */
  frames: (Uint16Array | Int16Array | Float32Array)[];
  /** Periodic clouds hold the whole box; the others are offsets from `anchor`, in Mpc/h. */
  periodic: boolean;
  anchor: Vec;
  /** Colour group of each particle: 0 coarse, 1 inside the region, 2 in the halo. */
  kinds: Float32Array;
}

export interface Look {
  volume: number;
  halo: number;
  cell: number;
}

export interface Marker {
  position: Vec;
  label: string;
  strong: boolean;
}

export interface Drawing {
  origin: Vec;
  distance: number;
  /** Position between saved moments. */
  time: number;
  look: Look;
  /** Opacity of each colour group in the halo cloud. */
  groups: Vec;
  box: boolean;
  markers: Marker[];
  region: Region | null;
  sphere: { radius: number; label: string } | null;
  cube: number;
}

const BOX = 100;
const VERTEX = `
attribute vec3 a; attribute vec3 b; attribute float kind;
uniform mat4 view; uniform vec3 origin; uniform vec3 anchor; uniform float t; uniform float unit;
uniform bool periodic; uniform float size; uniform vec3 groups; uniform float strength;
varying vec4 tint;
void main() {
  vec3 p;
  if (periodic) {
    vec3 d = b - a;
    d -= floor(d + 0.5);
    p = a + d * t - origin / ${BOX}.0;
    p = (p - floor(p + 0.5)) * ${BOX}.0;
  } else {
    vec3 shift = (anchor - origin) / ${BOX}.0;
    p = mix(a, b, t) * unit + (shift - floor(shift + 0.5)) * ${BOX}.0;
  }
  gl_Position = view * vec4(p, 1.0);
  gl_PointSize = clamp(size / gl_Position.w, 1.5, 24.0);
  vec3 colour = kind < 0.5 ? vec3(0.16, 0.47, 0.76) : kind < 1.5 ? vec3(0.66, 0.55, 0.86) : vec3(0.95, 0.52, 0.70);
  float shown = kind < 0.5 ? groups.x : kind < 1.5 ? groups.y : groups.z;
  tint = vec4(colour, shown * strength);
}`;
const FRAGMENT = `
precision mediump float; varying vec4 tint;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float glow = max(0.0, 1.0 - r);
  gl_FragColor = vec4(tint.rgb * tint.a * glow, 1.0);
}`;

type Slot = keyof Look;
interface Loaded {
  cloud: Cloud;
  frames: WebGLBuffer[];
  kinds: WebGLBuffer;
}

const wrap = (d: number) => d - BOX * Math.round(d / BOX);

export class Scene {
  yaw = 0.6;
  pitch = 0.35;
  zoom = 1;
  private gl: WebGLRenderingContext;
  private flat: CanvasRenderingContext2D;
  private at: Record<string, number> = {};
  private uniform: Record<string, WebGLUniformLocation | null> = {};
  private clouds: Partial<Record<Slot, Loaded>> = {};
  private goal: Drawing | null = null;
  private now: Pick<Drawing, 'origin' | 'distance' | 'look' | 'groups'> | null = null;
  private request = 0;
  private last = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private overlay: HTMLCanvasElement,
    private instant: boolean,
  ) {
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
    const flat = overlay.getContext('2d');
    if (!gl || !flat) throw new Error('WebGL is not available');
    this.gl = gl;
    this.flat = flat;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('WebGL is not available');
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program) ?? 'Shader failed');
    gl.useProgram(program);
    for (const name of ['a', 'b', 'kind']) {
      this.at[name] = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(this.at[name]);
    }
    for (const name of [
      'view',
      'origin',
      'anchor',
      't',
      'unit',
      'periodic',
      'size',
      'groups',
      'strength',
    ])
      this.uniform[name] = gl.getUniformLocation(program, name);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.clearColor(0.012, 0.031, 0.078, 1);
  }

  load(slot: Slot, cloud: Cloud | null) {
    const { gl } = this;
    const old = this.clouds[slot];
    if (old && cloud && old.cloud.frames === cloud.frames) {
      // same particles, new colour groups
      old.cloud = cloud;
      gl.bindBuffer(gl.ARRAY_BUFFER, old.kinds);
      gl.bufferData(gl.ARRAY_BUFFER, cloud.kinds, gl.STATIC_DRAW);
      this.draw();
      return;
    }
    if (old) for (const buffer of [...old.frames, old.kinds]) gl.deleteBuffer(buffer);
    delete this.clouds[slot];
    if (cloud) {
      const store = (data: Cloud['frames'][number]) => {
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        return buffer;
      };
      this.clouds[slot] = { cloud, frames: cloud.frames.map(store), kinds: store(cloud.kinds) };
    }
    this.draw();
  }

  show(goal: Drawing) {
    this.goal = goal;
    this.now ??= {
      origin: goal.origin,
      distance: goal.distance,
      look: goal.look,
      groups: goal.groups,
    };
    this.draw();
  }

  draw = () => {
    if (!this.request) this.request = requestAnimationFrame(this.step);
  };

  dispose() {
    cancelAnimationFrame(this.request);
    this.request = -1;
  }

  private step = (time: number) => {
    this.request = 0;
    const { goal, now } = this;
    if (!goal || !now) return;
    const passed = Math.min(50, time - this.last);
    this.last = time;
    const k = this.instant ? 1 : 1 - Math.exp(-passed / 170);
    const near = (a: number, b: number) => a + (b - a) * k;
    const each = (a: Vec, b: Vec) => a.map((v, i) => near(v, b[i])) as Vec;
    now.origin = now.origin.map((v, i) => v + wrap(goal.origin[i] - v) * k) as Vec;
    now.distance *= (goal.distance / now.distance) ** k;
    now.groups = each(now.groups, goal.groups);
    now.look = {
      volume: near(now.look.volume, goal.look.volume),
      halo: near(now.look.halo, goal.look.halo),
      cell: near(now.look.cell, goal.look.cell),
    };
    this.render(goal, now);
    const moving =
      Math.abs(Math.log(goal.distance / now.distance)) > 0.002 ||
      now.origin.some((v, i) => Math.abs(wrap(goal.origin[i] - v)) > 0.001 * goal.distance) ||
      now.groups.some((v, i) => Math.abs(v - goal.groups[i]) > 0.01) ||
      (['volume', 'halo', 'cell'] as const).some(
        (slot) => Math.abs(now.look[slot] - goal.look[slot]) > 0.01,
      );
    if (moving) this.draw();
  };

  private render(goal: Drawing, now: NonNullable<Scene['now']>) {
    const { gl, canvas, overlay, flat } = this;
    const ratio = Math.min(2, devicePixelRatio);
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = overlay.width = width;
      canvas.height = overlay.height = height;
    }
    const distance = now.distance / this.zoom;
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const lens = 2.4;
    const fx = lens * Math.min(1, height / width);
    const fy = lens * Math.min(1, width / height);
    const rows = [
      [cy, 0, sy],
      [sp * sy, cp, -sp * cy],
      [-cp * sy, sp, cp * cy],
    ];
    // the last column keeps depth inside the clip range at every scale
    const view = new Float32Array(16);
    for (let c = 0; c < 3; c++) {
      view[4 * c] = rows[0][c] * fx;
      view[4 * c + 1] = rows[1][c] * fy;
      view[4 * c + 2] = 0;
      view[4 * c + 3] = -rows[2][c];
    }
    view[15] = distance;
    const project = (p: Vec) => {
      const [x, y, z] = rows.map((row) => row[0] * p[0] + row[1] * p[1] + row[2] * p[2]);
      const w = distance - z;
      return w > 0.02 * distance
        ? { x: ((x * fx) / w + 1) * (width / 2), y: (1 - (y * fy) / w) * (height / 2), w }
        : null;
    };

    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniformMatrix4fv(this.uniform.view, false, view);
    gl.uniform3fv(this.uniform.origin, now.origin);
    for (const slot of ['volume', 'halo', 'cell'] as const) {
      const loaded = this.clouds[slot];
      if (!loaded || now.look[slot] < 0.01) continue;
      const { cloud, frames, kinds } = loaded;
      const first = Math.min(frames.length - 1, Math.floor(goal.time));
      const second = Math.min(frames.length - 1, first + 1);
      const sample = cloud.frames[0];
      const type =
        sample instanceof Uint16Array
          ? gl.UNSIGNED_SHORT
          : sample instanceof Int16Array
            ? gl.SHORT
            : gl.FLOAT;
      for (const [name, index] of [
        ['a', first],
        ['b', second],
      ] as const) {
        gl.bindBuffer(gl.ARRAY_BUFFER, frames[index]);
        gl.vertexAttribPointer(this.at[name], 3, type, cloud.periodic, 0, 0);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, kinds);
      gl.vertexAttribPointer(this.at.kind, 1, gl.FLOAT, false, 0, 0);
      gl.uniform1i(this.uniform.periodic, cloud.periodic ? 1 : 0);
      gl.uniform3fv(this.uniform.anchor, slot === 'cell' ? now.origin : cloud.anchor);
      gl.uniform1f(this.uniform.unit, type === gl.SHORT ? 0.001 : 1);
      gl.uniform1f(this.uniform.t, second === first ? 0 : goal.time - first);
      gl.uniform3fv(this.uniform.groups, slot === 'halo' ? now.groups : [slot === 'cell' ? 0.9 / now.look.cell : 1, 1, 1]);
      gl.uniform1f(this.uniform.strength, now.look[slot]);
      const size = { volume: 3, halo: 7.5, cell: goal.cube > 4 ? 5 : 9 }[slot];
      // keep the same look whatever the size of the view
      const scale = Math.min(width, height) / 420;
      gl.uniform1f(this.uniform.size, size * scale * distance);
      gl.drawArrays(gl.POINTS, 0, cloud.count);
    }

    flat.clearRect(0, 0, width, height);
    flat.font = `500 ${13 * ratio}px ${getComputedStyle(canvas).fontFamily}`;
    const line = (points: Vec[], colour: string, thickness = 1) => {
      flat.strokeStyle = colour;
      flat.lineWidth = thickness * ratio;
      flat.beginPath();
      let pen = false;
      for (const point of points) {
        const at = project(point);
        if (at && pen) flat.lineTo(at.x, at.y);
        else if (at) flat.moveTo(at.x, at.y);
        pen = !!at;
      }
      flat.stroke();
    };
    const label = (text: string, x: number, y: number, colour = '#fff') => {
      const wide = flat.measureText(text).width;
      const left = Math.max(4 * ratio, Math.min(width - wide - 12 * ratio, x));
      flat.fillStyle = '#030814cc';
      flat.fillRect(left - 5 * ratio, y - 14 * ratio, wide + 10 * ratio, 20 * ratio);
      flat.fillStyle = colour;
      flat.fillText(text, left, y);
    };
    const cube = (half: number, centre: Vec, colour: string) => {
      const corner = (x: number, y: number, z: number): Vec => [
        centre[0] + x * half,
        centre[1] + y * half,
        centre[2] + z * half,
      ];
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          line([corner(-1, s, t), corner(1, s, t)], colour);
          line([corner(s, -1, t), corner(s, 1, t)], colour);
          line([corner(s, t, -1), corner(s, t, 1)], colour);
        }
    };

    if (goal.box) cube(BOX / 2, [0, 0, 0], '#6f8aa866');
    if (goal.cube) cube(0.5, [0, 0, 0], '#ee94ba');

    for (const { position, label: text, strong } of goal.markers) {
      const at = project(position.map((v, i) => wrap(v - now.origin[i])) as Vec);
      if (!at) continue;
      flat.strokeStyle = strong ? '#fff' : '#ee94ba';
      flat.lineWidth = (strong ? 2.5 : 1.5) * ratio;
      flat.beginPath();
      flat.arc(at.x, at.y, (strong ? 11 : 7) * ratio, 0, 2 * Math.PI);
      flat.stroke();
      if (strong) label(text, at.x + 18 * ratio, at.y + 5 * ratio);
    }

    const { region } = goal;
    if (region) {
      const { centre, axes } = region;
      const spot = (u: number, v: number, w: number) =>
        centre.map((c, i) => c + u * axes[0][i] + v * axes[1][i] + w * axes[2][i]) as Vec;
      if (region.box) {
        for (const s of [-1, 1])
          for (const t of [-1, 1]) {
            line([spot(-1, s, t), spot(1, s, t)], '#ffffffcc', 1.5);
            line([spot(s, -1, t), spot(s, 1, t)], '#ffffffcc', 1.5);
            line([spot(s, t, -1), spot(s, t, 1)], '#ffffffcc', 1.5);
          }
      } else {
        const turn = Array.from({ length: 73 }, (_, i) => (i / 72) * 2 * Math.PI);
        for (const c of [-0.8, -0.4, 0, 0.4, 0.8]) {
          const r = Math.sqrt(1 - c * c);
          const colour = c ? '#ffffff55' : '#ffffffcc';
          line(turn.map((a) => spot(r * Math.cos(a), r * Math.sin(a), c)), colour, 1.2);
          line(turn.map((a) => spot(r * Math.cos(a), c, r * Math.sin(a))), colour, 1.2);
          line(turn.map((a) => spot(c, r * Math.cos(a), r * Math.sin(a))), colour, 1.2);
        }
      }
    }

    if (goal.sphere) {
      const middle = project([0, 0, 0]);
      if (middle) {
        // outline of a sphere under perspective
        const { radius } = goal.sphere;
        const reach =
          ((radius / Math.sqrt(Math.max(1e-6, distance ** 2 - radius ** 2))) * lens *
            Math.min(width, height)) /
          2;
        flat.strokeStyle = '#ffffff';
        flat.lineWidth = 1.5 * ratio;
        flat.setLineDash([6 * ratio, 5 * ratio]);
        flat.beginPath();
        flat.arc(middle.x, middle.y, reach, 0, 2 * Math.PI);
        flat.stroke();
        flat.setLineDash([]);
        label(goal.sphere.label, middle.x - 60 * ratio, middle.y - reach - 10 * ratio);
      }
    }
  }

  /** The marker nearest a click, in element pixels. */
  pick(x: number, y: number) {
    const { goal, now, canvas } = this;
    if (!goal || !now) return -1;
    const distance = now.distance / this.zoom;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const lens = (2.4 * Math.min(width, height)) / 2;
    let best = -1;
    let close = 26;
    goal.markers.forEach(({ position }, index) => {
      const p = position.map((v, i) => wrap(v - now.origin[i]));
      const w = distance - (-cp * sy * p[0] + sp * p[1] + cp * cy * p[2]);
      const px = width / 2 + ((cy * p[0] + sy * p[2]) * lens) / w;
      const py = height / 2 - ((sp * sy * p[0] + cp * p[1] - sp * cy * p[2]) * lens) / w;
      const away = Math.hypot(px - x, py - y);
      if (away < close) {
        close = away;
        best = index;
      }
    });
    return best;
  }
}

import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TextureLoader,
  TorusGeometry,
  Vector3,
  type Material,
  type Texture,
} from 'three';
import { ingredient } from '../data/ingredients';
import { HOLE_CUT, HOLE_JOIN, HOLE_LEN, HOLE_RIM, type Course, type CourseObj, type Lane } from './course';
import { seeded } from './random';
import {
  bannerTexture,
  blobTexture,
  bumperTexture,
  checkerTexture,
  crateTexture,
  forkSignTexture,
  gooTexture,
  holeTexture,
  hazardTexture,
  groundTexture,
  padTexture,
  roadTexture,
  skyTexture,
  stripeTexture,
} from './textures';
import type { Scenery, Theme } from './themes';
import { SAIL } from './sim';
import { extrude, makeFrame, STEP, type Frame, type Track } from './track';

const loader = new TextureLoader();
const iconCache = new Map<string, Texture>();

/** Icon textures are shared between runs, so they are cached and never disposed. */
export function iconTexture(url: string): Texture {
  let texture = iconCache.get(url);
  if (!texture) {
    texture = loader.load(url);
    texture.colorSpace = SRGBColorSpace;
    iconCache.set(url, texture);
  }
  return texture;
}

export interface PickupVisual {
  sprite: Sprite;
  glow: Sprite;
  base: Vector3;
  up: Vector3;
}

/** Height of the arch a pendulum hangs from. */
export const PIVOT = 6.6;

export interface World {
  scene: Scene;
  sky: Mesh;
  padMap: Texture;
  crates: InstancedMesh;
  pins: InstancedMesh;
  sliders: InstancedMesh;
  spinners: InstancedMesh;
  balls: InstancedMesh;
  rods: InstancedMesh;
  rings: InstancedMesh;
  /** Windmill sails by course object index: turned every frame. */
  windmills: Map<number, Group>;
  /** For each course object: its instance index within the mesh for its kind. */
  instance: number[];
  pickups: Map<number, PickupVisual>;
  groundY: number;
  dispose(): void;
}

const M = new Matrix4();
const X = new Vector3();
const Y = new Vector3();
const Z = new Vector3();
const P = new Vector3();
const F = makeFrame();

/** Matrix that stands an object on the road facing the oncoming player: x right, y up, z back towards them. */
export function standing(track: Track, s: number, x: number, y: number, scale = 1, out = M): Matrix4 {
  track.at(s, F);
  X.copy(F.r).multiplyScalar(scale);
  Y.copy(F.u).multiplyScalar(scale);
  Z.copy(F.t).multiplyScalar(-scale);
  P.copy(F.p).addScaledVector(F.r, x).addScaledVector(F.u, y);
  return out.makeBasis(X, Y, Z).setPosition(P);
}

/** Matrix that lays an object flat on the road: x right, y forward, z up. */
export function lying(track: Track, s: number, x: number, y: number, out = M): Matrix4 {
  track.at(s, F);
  P.copy(F.p).addScaledVector(F.r, x).addScaledVector(F.u, y);
  return out.makeBasis(F.r, F.t, F.u).setPosition(P);
}

function place(object: Object3D, matrix: Matrix4): void {
  object.matrixAutoUpdate = false;
  object.matrix.copy(matrix);
}

/** Track surfaces glow a little with their own colour so they stay readable upside down in a loop. */
function trackMaterial(map: Texture, glow = 0.5): MeshLambertMaterial {
  return new MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: glow });
}

/** Blend two colours: 0 is all `a`, 1 is all `b`. */
function mix(a: string, b: string, amount: number): string {
  return `#${new Color(a).lerp(new Color(b), amount).getHexString()}`;
}

/**
 * The finish: a chunky candy-striped arch in the fruit's colour, crowned with the fruit itself between two
 * leaves, with smaller fruit studded round the curve and a plinth at each foot.
 */
function fruitArch(course: Course, fruitId: string): Group {
  const fruit = ingredient(fruitId);
  const half = course.track.half;
  const radius = half + 2.4;
  const arch = new Group();

  const stripes = bumperTexture(fruit.color, '#ffffff');
  stripes.repeat.set(14, 1);
  const hoop = new Mesh(new TorusGeometry(radius, 1.25, 12, 40, Math.PI), new MeshLambertMaterial({ map: stripes, emissive: 0xffffff, emissiveMap: stripes, emissiveIntensity: 0.35 }));
  // A white piping line round the front edge, for a cartoon outline.
  const piping = new Mesh(new TorusGeometry(radius, 0.3, 8, 40, Math.PI), new MeshBasicMaterial({ color: '#ffffff' }));
  piping.position.z = 1.15;
  arch.add(hoop, piping);

  const stone = new MeshLambertMaterial({ color: mix(fruit.color, '#ffffff', 0.25) });
  const cap = new MeshLambertMaterial({ color: '#ffffff' });
  for (const side of [-1, 1]) {
    const plinth = new Mesh(new CylinderGeometry(1.9, 2.2, 1.6, 14), stone);
    plinth.position.set(side * radius, 0.5, 0);
    const ball = new Mesh(new SphereGeometry(0.9, 12, 10), cap);
    ball.position.set(side * (radius + 1.5), 1.9, 0);
    arch.add(plinth, ball);
  }

  // Leaves and a stalk at the crown, behind the fruit.
  const leaf = new MeshLambertMaterial({ color: '#3fb54a', emissive: '#1d6b25', emissiveIntensity: 0.4 });
  for (const side of [-1, 1]) {
    const blade = new Mesh(new SphereGeometry(1, 12, 8), leaf);
    blade.scale.set(3.2, 0.5, 1.5);
    blade.position.set(side * 3.4, radius + 2.6, -0.3);
    blade.rotation.z = side * 0.5;
    arch.add(blade);
  }

  const icon = iconTexture(fruit.img);
  const crown = new Sprite(new SpriteMaterial({ map: icon, transparent: true }));
  crown.scale.setScalar(7.5);
  crown.position.set(0, radius + 3.2, 1.6);
  arch.add(crown);
  // Smaller fruit studded round the curve.
  for (const angle of [0.42, 0.95, Math.PI - 0.95, Math.PI - 0.42]) {
    const stud = new Sprite(new SpriteMaterial({ map: icon, transparent: true }));
    stud.scale.setScalar(2.6);
    stud.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 1.7);
    arch.add(stud);
  }

  place(arch, standing(course.track, course.finishS, 0, 0.2));
  return arch;
}

function wedgeGeometry(width: number, length: number, height: number): BufferGeometry {
  const w = width / 2;
  const l = length / 2;
  // Local z points back at the player, so the ramp is low at +z and high at -z.
  const a = [-w, 0, l];
  const b = [w, 0, l];
  const c = [w, 0, -l];
  const d = [-w, 0, -l];
  const e = [w, height, -l];
  const f = [-w, height, -l];
  const tris = [a, b, e, a, e, f, b, c, e, a, f, d, d, f, e, d, e, c];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(tris.flat(), 3));
  const uv = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0];
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function gate(track: Track, s: number, text: string, color: string): Group {
  const group = new Group();
  const reach = track.half + 1.7;
  const poleMap = bumperTexture(color, '#ffffff');
  poleMap.repeat.set(2, 5);
  const pole = new CylinderGeometry(0.55, 0.65, 9, 12);
  const poleMaterial = new MeshLambertMaterial({ map: poleMap });
  for (const side of [-1, 1]) {
    const mesh = new Mesh(pole, poleMaterial);
    mesh.position.set(side * reach, 4, 0);
    group.add(mesh);
    const cap = new Mesh(new SphereGeometry(0.85, 12, 10), new MeshLambertMaterial({ color }));
    cap.position.set(side * reach, 8.7, 0);
    group.add(cap);
  }
  const plain = new MeshLambertMaterial({ color });
  const face = new MeshLambertMaterial({ map: bannerTexture(text, color) });
  const banner = new Mesh(new BoxGeometry(reach * 2 + 1, 2.7, 0.5), [plain, plain, plain, plain, face, face]);
  banner.position.set(0, 7.4, 0);
  group.add(banner);
  place(group, standing(track, s, 0, 0));
  return group;
}

/** Is this point on the road surface of `track` somewhere between two distances along it? */
function onRoad(q: Vector3, track: Track, s0: number, s1: number, margin = -0.1): boolean {
  const i0 = Math.max(0, Math.floor(s0 / STEP));
  const i1 = Math.min(track.frames.length - 1, Math.ceil(s1 / STEP));
  for (let i = i0; i <= i1; i += 2) {
    const f = track.frames[i];
    P.subVectors(q, f.p);
    if (Math.abs(P.dot(f.t)) < 1.3 && Math.abs(P.dot(f.r)) < track.half + margin && Math.abs(P.dot(f.u)) < 1.5) return true;
  }
  return false;
}

/**
 * Stretches of a lane's kerb to actually build. Where a fork arm peels away the two roads overlap, and a kerb
 * there would be a wall across the other route, so it is left out until the roads have parted.
 */
function kerbRuns(lanes: Lane[], index: number, side: 1 | -1): [number, number][] {
  const track = lanes[index].track;
  const reach = 110;
  const near: { other: Track; mine: [number, number]; theirs: [number, number] }[] = [];
  lanes.forEach((lane, i) => {
    if (!lane.from) return;
    const { s0, s1 } = lane.from;
    const len = lane.track.length;
    if (index === 0) {
      near.push({ other: lane.track, mine: [s0 - 4, s0 + reach], theirs: [0, reach] });
      near.push({ other: lane.track, mine: [s1 - reach, s1 + 4], theirs: [len - reach, len] });
    } else if (i === index) {
      near.push({ other: lanes[0].track, mine: [0, reach], theirs: [s0 - 4, s0 + reach] });
      near.push({ other: lanes[0].track, mine: [len - reach, len], theirs: [s1 - reach, s1 + 4] });
    }
  });
  if (!near.length) return [[0, track.length]];
  // A kerb is left out while any of it would sit on the other road or on that road's kerb. On the side where
  // an arm lies almost on top of the main route as it leaves and rejoins, the arm's kerb runs right up to the
  // join and the main route's takes over there, so the edge is one unbroken line.
  const from = lanes[index].from;
  const margin = !from ? 0.75 : side === -from.side ? 1.0 : 1.05;

  const runs: [number, number][] = [];
  let open: number | null = null;
  const q = new Vector3();
  for (let i = 0; i < track.frames.length; i++) {
    const s = i * STEP;
    const f = track.frames[i];
    // Test the kerb's outer edge: it starts the moment the whole kerb is clear of the other road, no later.
    q.copy(f.p).addScaledVector(f.r, side * (track.half + 0.9));
    const covered = near.some((n) => s >= n.mine[0] && s <= n.mine[1] && onRoad(q, n.other, n.theirs[0], n.theirs[1], margin));
    if (!covered && open === null) open = s;
    if (covered && open !== null) {
      if (s - open > 2) runs.push([open, s]);
      open = null;
    }
  }
  if (open !== null) runs.push([open, track.length]);
  return runs;
}

/** The stretches of a lane that have road under them: everything except the gaps. */
function solidRuns(course: Course, index: number): [number, number][] {
  const length = course.lanes[index].track.length;
  const gaps = course.gaps.filter((g) => g.lane === index).sort((a, b) => a.s0 - b.s0);
  const runs: [number, number][] = [];
  let from = 0;
  for (const gap of gaps) {
    if (gap.s0 > from) runs.push([from, gap.s0]);
    from = gap.s1;
  }
  if (from < length) runs.push([from, length]);
  return runs;
}

/** How a picture lying flat on the road is drawn: over it, never fighting it for depth. */
const DECAL = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };

/** How deep the road's deck is where holes go through it, and how round its bottom edges are. */
const SLAB = 0.9;
const ROUND = 0.3;
/** How long the ordinary road's underside takes to rise to the deck's depth either side of a row of holes. */
const TAPER = 5;
/** Hazard stripes on the deck repeat this often per unit, along the road and across it alike. */
const STRIPES = 0.7;

/** A quarter round from straight down at (x, SLAB - ROUND) to flat along the bottom, bending towards `inward`. */
function roundedFoot(x: number, inward: 1 | -1, tie: number): [number, number, number][] {
  const points: [number, number, number][] = [];
  for (let i = 0; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2);
    points.push([x + inward * ROUND * (1 - Math.cos(a)), -SLAB + ROUND * (1 - Math.sin(a)), tie]);
  }
  return points;
}

/**
 * The rows of holes on a lane: where along the road the openings are, and where across it. Holes side by side make
 * one wide opening rather than leave a sliver of road between them.
 */
function holeRows(course: Course, index: number): { s0: number; s1: number; spans: [number, number][] }[] {
  const rows = new Map<number, { s0: number; s1: number; spans: [number, number][] }>();
  for (const o of course.objects) {
    if (o.kind !== 'hole' || o.lane !== index) continue;
    const half = (o.len ?? HOLE_LEN) / 2 - HOLE_RIM;
    const row = rows.get(o.s) ?? { s0: o.s - half, s1: o.s + half, spans: [] };
    row.spans.push([o.x - HOLE_CUT, o.x + HOLE_CUT]);
    rows.set(o.s, row);
  }
  for (const row of rows.values()) {
    row.spans.sort((a, b) => a[0] - b[0]);
    row.spans = row.spans.reduce<[number, number][]>((merged, span) => {
      const last = merged[merged.length - 1];
      if (last && span[0] - last[1] < HOLE_JOIN) last[1] = Math.max(last[1], span[1]);
      else merged.push([...span]);
      return merged;
    }, []);
  }
  return [...rows.values()].sort((a, b) => a.s0 - b.s0);
}

/**
 * A flat wall standing across the road at `s`, its outline given as [across, up] points, textured like the side
 * walls: the left of the picture at the road's surface, the right at the bottom of the slab.
 */
function acrossWall(track: Track, s: number, outline: [number, number][]): BufferGeometry {
  const f = track.at(s, makeFrame());
  const points = outline.flatMap(([x, y]) => new Vector3().copy(f.p).addScaledVector(f.r, x).addScaledVector(f.u, y).toArray());
  const wall = new BufferGeometry();
  wall.setAttribute('position', new Float32BufferAttribute(points, 3));
  wall.setAttribute('uv', new Float32BufferAttribute(outline.flatMap(([x, y]) => [x * STRIPES, y * STRIPES]), 2));
  const index: number[] = [];
  for (let i = 1; i < outline.length - 1; i++) index.push(0, i, i + 1);
  wall.setIndex(index);
  wall.computeVertexNormals();
  return wall;
}

/** The parts of `runs` outside every one of `spans`. */
function without(runs: [number, number][], spans: { s0: number; s1: number }[]): [number, number][] {
  let out = runs;
  for (const { s0, s1 } of spans) out = out.flatMap(([a, b]): [number, number][] => (s1 <= a || s0 >= b ? [[a, b]] : [...(s0 > a ? [[a, s0] as [number, number]] : []), ...(s1 < b ? [[s1, b] as [number, number]] : [])]));
  return out;
}

/**
 * A surface swept from `sA` to `sB` whose cross-section changes smoothly from the outline `from` to `to` (each
 * [across, up] points, the same number in each).
 */
function taper(track: Track, sA: number, sB: number, from: [number, number][], to: [number, number][]): BufferGeometry {
  const f = makeFrame();
  const steps = 8;
  const positions: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    track.at(sA + (sB - sA) * k, f);
    for (let j = 0; j < from.length; j++) {
      const x = from[j][0] + (to[j][0] - from[j][0]) * k;
      const y = from[j][1] + (to[j][1] - from[j][1]) * k;
      positions.push(...new Vector3().copy(f.p).addScaledVector(f.r, x).addScaledVector(f.u, y).toArray());
    }
  }
  const index: number[] = [];
  const n = from.length;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j;
      index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Keep only the parts of `runs` that fall inside `within`. */
function clip(runs: [number, number][], within: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [a0, a1] of runs) {
    for (const [b0, b1] of within) {
      const s0 = Math.max(a0, b0);
      const s1 = Math.min(a1, b1);
      if (s1 - s0 > 1) out.push([s0, s1]);
    }
  }
  return out;
}

interface TreeKind {
  trunk: BufferGeometry;
  trunkColor: string;
  /** Trunk centre as a fraction of tree height. */
  trunkLift: number;
  canopy: BufferGeometry;
  /** Canopy size relative to tree height: across, up. */
  spread: [number, number];
  /** Canopy centre as a fraction of tree height. */
  lift: number;
  dots: boolean;
  flat: boolean;
}

function treeKind(scenery: Scenery): TreeKind {
  const stick = new CylinderGeometry(0.07, 0.1, 0.42, 6);
  switch (scenery) {
    case 'pine':
      return { trunk: stick, trunkColor: '#7a5230', trunkLift: 0.2, canopy: new ConeGeometry(0.34, 0.85, 7), spread: [1, 1], lift: 0.62, dots: false, flat: true };
    case 'palm':
      return { trunk: new CylinderGeometry(0.035, 0.06, 0.8, 6), trunkColor: '#b08a52', trunkLift: 0.4, canopy: new IcosahedronGeometry(0.4, 1), spread: [1.5, 0.28], lift: 0.84, dots: true, flat: true };
    case 'mushroom':
      return { trunk: new CylinderGeometry(0.1, 0.14, 0.5, 8), trunkColor: '#fff3da', trunkLift: 0.24, canopy: new SphereGeometry(0.42, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), spread: [1.2, 1], lift: 0.45, dots: true, flat: false };
    case 'cactus':
      return { trunk: new CylinderGeometry(0.11, 0.12, 0.8, 8), trunkColor: '#5fae4a', trunkLift: 0.4, canopy: new SphereGeometry(0.13, 8, 6), spread: [1, 1], lift: 0.82, dots: false, flat: false };
    case 'crystal':
      return { trunk: stick, trunkColor: '#6a6a8a', trunkLift: 0.2, canopy: new OctahedronGeometry(0.34), spread: [0.8, 1.6], lift: 0.6, dots: false, flat: true };
    default:
      return { trunk: stick, trunkColor: '#8a5a33', trunkLift: 0.2, canopy: new IcosahedronGeometry(0.4, 1), spread: [1.15, 1], lift: 0.66, dots: true, flat: true };
  }
}

function addScenery(scene: Scene, course: Course, groundY: number): void {
  const { theme } = course;
  const rand = seeded(1234);
  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = new Vector3(-Infinity, -Infinity, -Infinity);
  const samples: Vector3[] = [];
  for (const lane of course.lanes) {
    lane.track.frames.forEach((f, i) => {
      min.min(f.p);
      max.max(f.p);
      if (i % 8 === 0) samples.push(f.p);
    });
  }
  const centre = new Vector3((min.x + max.x) / 2, groundY, (min.z + max.z) / 2);

  const ground = new Mesh(new CircleGeometry(1900, 48), new MeshLambertMaterial({ map: groundTexture(theme) }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.copy(centre);
  scene.add(ground);

  /** Lowest the track gets above this spot, or Infinity if it is not overhead. */
  const clearance = (x: number, z: number, reach: number) => {
    let lowest = Infinity;
    for (const p of samples) {
      const dx = p.x - x;
      const dz = p.z - z;
      if (dx * dx + dz * dz < reach * reach) lowest = Math.min(lowest, p.y - groundY);
    }
    return lowest;
  };

  const kind = treeKind(theme.scenery);
  const treeCount = 340;
  const trunks = new InstancedMesh(kind.trunk, new MeshLambertMaterial({ color: kind.trunkColor }), treeCount);
  const canopies = new InstancedMesh(kind.canopy, new MeshLambertMaterial({ flatShading: kind.flat }), treeCount);
  const dotsPerTree = 5;
  const dots = new InstancedMesh(new SphereGeometry(0.035, 7, 5), new MeshLambertMaterial({ color: theme.fruit }), treeCount * dotsPerTree);
  const color = new Color();
  let placed = 0;
  for (let attempt = 0; attempt < treeCount * 6 && placed < treeCount; attempt++) {
    const x = min.x - 180 + rand() * (max.x - min.x + 360);
    const z = min.z - 180 + rand() * (max.z - min.z + 360);
    const height = 9 + rand() * 9;
    if (clearance(x, z, 13) < height + 7) continue;
    M.makeScale(height, height, height).setPosition(x, groundY + height * kind.trunkLift, z);
    trunks.setMatrixAt(placed, M);
    M.makeScale(height * kind.spread[0], height * kind.spread[1], height * kind.spread[0]).setPosition(x, groundY + height * kind.lift, z);
    canopies.setMatrixAt(placed, M);
    canopies.setColorAt(placed, color.set(theme.canopy[Math.floor(rand() * theme.canopy.length)]));
    for (let n = 0; n < dotsPerTree; n++) {
      const a = rand() * Math.PI * 2;
      const up = rand() * 0.22;
      const r = 0.36 * kind.spread[0] * (1 - up * 1.4);
      M.makeScale(height, height, height).setPosition(x + Math.cos(a) * r * height, groundY + height * (kind.lift - 0.04 + up), z + Math.sin(a) * r * height);
      dots.setMatrixAt(placed * dotsPerTree + n, M);
    }
    placed++;
  }
  trunks.count = canopies.count = placed;
  dots.count = kind.dots ? placed * dotsPerTree : 0;
  scene.add(trunks, canopies, dots);

  // Rolling hills around the edge.
  const hills = new InstancedMesh(new SphereGeometry(1, 16, 10), new MeshLambertMaterial({ color: theme.groundDark }), 16);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rand() * 0.3;
    const reach = Math.max(max.x - min.x, max.z - min.z) / 2 + 260 + rand() * 200;
    const size = 100 + rand() * 120;
    M.makeScale(size, size * (0.3 + rand() * 0.25), size).setPosition(centre.x + Math.cos(a) * reach, groundY - 4, centre.z + Math.sin(a) * reach);
    hills.setMatrixAt(i, M);
  }
  scene.add(hills);

  // Puffy clouds.
  const puffs = 28;
  const clouds = new InstancedMesh(new SphereGeometry(1, 10, 8), new MeshBasicMaterial({ color: theme.cloud, fog: false }), puffs * 4);
  for (let i = 0; i < puffs; i++) {
    const x = min.x - 340 + rand() * (max.x - min.x + 680);
    const z = min.z - 340 + rand() * (max.z - min.z + 680);
    const y = max.y + 45 + rand() * 80;
    const size = 9 + rand() * 12;
    for (let n = 0; n < 4; n++) {
      const scale = size * (n === 0 ? 1 : 0.55 + rand() * 0.3);
      M.makeScale(scale * 1.3, scale * 0.75, scale).setPosition(x + (n - 1.5) * size * 0.9, y + (n % 2) * size * 0.2, z + (rand() - 0.5) * size);
      clouds.setMatrixAt(i * 4 + n, M);
    }
  }
  scene.add(clouds);

  // A few giant fruit as landmarks, and towers for the castle.
  const giant = new MeshLambertMaterial({ color: theme.fruit });
  const stalk = new MeshLambertMaterial({ color: '#6b4226' });
  const leaf = new MeshLambertMaterial({ color: '#3fae3a' });
  const stone = new MeshLambertMaterial({ color: '#d9c9e8' });
  const roof = new MeshLambertMaterial({ color: theme.kerbA });
  for (let i = 0; i < 12; i++) {
    const x = min.x - 70 + rand() * (max.x - min.x + 140);
    const z = min.z - 70 + rand() * (max.z - min.z + 140);
    const size = 7 + rand() * 6;
    const tower = theme.scenery === 'castle' && i % 2 === 0;
    if (clearance(x, z, size + 12) < size * (tower ? 6 : 2.6)) continue;
    const landmark = new Group();
    if (tower) {
      const shaft = new Mesh(new CylinderGeometry(size * 0.6, size * 0.7, size * 4, 12), stone);
      shaft.position.y = size * 2;
      const cap = new Mesh(new ConeGeometry(size * 0.85, size * 1.6, 12), roof);
      cap.position.y = size * 4.8;
      landmark.add(shaft, cap);
      landmark.position.set(x, groundY, z);
    } else {
      const flesh = new Mesh(new SphereGeometry(size, 20, 14), giant);
      flesh.scale.set(1, 0.9, 1);
      const stem = new Mesh(new CylinderGeometry(size * 0.06, size * 0.06, size * 0.5, 6), stalk);
      stem.position.y = size * 1.02;
      const blade = new Mesh(new SphereGeometry(size * 0.3, 10, 6), leaf);
      blade.scale.set(1, 0.18, 0.5);
      blade.position.set(size * 0.3, size * 1.15, 0);
      landmark.add(flesh, stem, blade);
      landmark.position.set(x, groundY + size * 0.82, z);
      landmark.rotation.y = rand() * 6;
    }
    scene.add(landmark);
  }
}

function addPillars(scene: Scene, course: Course, groundY: number): void {
  const track = course.track;
  const spots: Frame[] = [];
  const every = 72;
  const lower: Vector3[] = [];
  for (const lane of course.lanes) lane.track.frames.forEach((f, i) => i % 6 === 0 && lower.push(f.p));
  for (let i = every; i < track.frames.length - every; i += every) {
    const f = track.frames[i];
    const s = i * STEP;
    if (f.u.y < 0.93 || track.inSpan('loop', s) || track.inSpan('spiral', s) || track.inSpan('twist', s)) continue;
    if (course.gaps.some((g) => g.lane === 0 && s > g.s0 - 3 && s < g.s1 + 3)) continue;
    // Skip a pillar that would stab through a lower piece of track.
    const blocked = lower.some((p) => p.y < f.p.y - 4 && Math.hypot(p.x - f.p.x, p.z - f.p.z) < 9);
    if (!blocked) spots.push(f);
  }
  const pillars = new InstancedMesh(new CylinderGeometry(0.9, 1.3, 1, 10), new MeshLambertMaterial({ color: '#f4ead8' }), Math.max(1, spots.length));
  pillars.count = spots.length;
  spots.forEach((f, i) => {
    const top = f.p.y - 1.3;
    M.makeScale(1, top - groundY, 1).setPosition(f.p.x, (top + groundY) / 2, f.p.z);
    pillars.setMatrixAt(i, M);
  });
  scene.add(pillars);
}

function addTrack(scene: Scene, course: Course, theme: Theme): void {
  // The road changes colour in stretches: its own colour, then two tints of the level's fruit.
  const roads = [theme.road, mix(theme.road, theme.fruit, 0.38), mix(theme.road, theme.kerbA, 0.22)].map((road) => trackMaterial(roadTexture({ ...theme, road }), theme.glow));
  const STRETCH = 260;
  // The same tints, drawn from both sides, for the filler where fork roads touch.
  const fills = roads.map((road) => {
    const fill = road.clone();
    fill.side = DoubleSide;
    // Drawn behind both roads wherever they cover it, so the two never flicker against each other.
    fill.polygonOffset = true;
    fill.polygonOffsetFactor = 2;
    fill.polygonOffsetUnits = 8;
    return fill;
  });
  // Fork arms lie exactly on the main road where they overlap it. Rather than sink them, they are drawn just
  // behind it in depth: no ledge where the roads part, and no jagged shimmer where they overlap.
  const armRoads = roads.map((road) => {
    const arm = road.clone();
    arm.polygonOffset = true;
    arm.polygonOffsetFactor = 1;
    arm.polygonOffsetUnits = 4;
    return arm;
  });
  const forks = course.lanes.flatMap((lane) => (lane.from ? [lane.from] : []));
  /** Which tint the road has at `s` on the main route. A fork keeps one tint from before it parts until after it rejoins. */
  const tintAt = (s: number) => {
    const fork = forks.find((f) => s >= f.s0 - 14 && s <= f.s1 + 14);
    return Math.floor((fork ? fork.s0 - 14 : s) / STRETCH) % roads.length;
  };
  // Where the main road may change tint: every stretch, and either side of each fork.
  const marks = [...new Set([...forks.flatMap((f) => [f.s0 - 14, f.s1 + 14]), ...Array.from({ length: Math.ceil(course.track.length / STRETCH) }, (_, i) => i * STRETCH)])]
    .filter((s) => s > 0 && s < course.track.length)
    .map((s) => Math.round(s * 2) / 2)
    .sort((a, b) => a - b);
  // Kerbs keep glowing at midnight so the edges of the road can always be seen.
  const kerbMaterial = trackMaterial(stripeTexture(theme.kerbA, theme.kerbB), Math.max(theme.glow, 0.5));
  const underMaterial = new MeshLambertMaterial({ color: theme.under, emissive: theme.under, emissiveIntensity: theme.glow * 0.9 });
  // The deck round a hole is striped like a hazard, and carries some light of its own so it reads from any side.
  const stripes = hazardTexture();
  const slabMaterial = new MeshLambertMaterial({ map: stripes, emissive: '#ffffff', emissiveMap: stripes, emissiveIntensity: 0.4, side: DoubleSide });
  const capMaterial = new MeshLambertMaterial({ color: theme.under, emissive: theme.under, emissiveIntensity: theme.glow * 0.9, side: DoubleSide });
  course.lanes.forEach((lane, index) => {
    const track = lane.track;
    const half = track.half;
    // Fork arms sit a hair lower so they do not flicker where they overlap the main road.
    const dip = 0;
    const solid = solidRuns(course, index);
    const rows = holeRows(course, index);
    /** Road from s0 to s1, with the openings of any row of holes in it left out. */
    const lay = (s0: number, s1: number, material: MeshLambertMaterial) => {
      const row = rows.find((r) => s0 >= r.s0 - 0.01 && s1 <= r.s1 + 0.01);
      if (!row) {
        // The third number ties a point to the road's edge, so it follows where the road widens or narrows.
        scene.add(new Mesh(extrude(track, [[-half, dip, -1], [half, dip, 1]], { s0, s1, vScale: 0.1 }), material));
        return;
      }
      // Strips of road between the openings, each wearing its own part of the road's face, on a striped deck
      // with rounded bottom edges: down the side of the opening, or the outside below the kerb, and under.
      const strip = (a: number, b: number) => {
        const [ta, tb] = [a === -half ? -1 : 0, b === half ? 1 : 0];
        scene.add(new Mesh(extrude(track, [[a, dip, ta], [b, dip, tb]], { s0, s1, vScale: 0.1, uAcross: true }), material));
        const [xa, xb] = [a === -half ? -half - 0.9 : a, b === half ? half + 0.9 : b];
        const deck: [number, number, number][] = [
          ...(b === half ? [] : [[xb, 0, tb] as [number, number, number]]),
          ...roundedFoot(xb, -1, tb),
          ...roundedFoot(xa, 1, ta).reverse(),
          ...(a === -half ? [] : [[xa, 0, ta] as [number, number, number]]),
        ];
        scene.add(new Mesh(extrude(track, deck, { s0, s1, vScale: STRIPES, uScale: STRIPES, smooth: true }), slabMaterial));
      };
      let from = -half;
      for (const [x0, x1] of row.spans) {
        if (x0 > from) strip(from, x0);
        from = x1;
      }
      if (from < half) strip(from, half);
    };
    const rowCuts = rows.flatMap((r) => [r.s0, r.s1]);
    // An arm is one colour throughout: the main road's where it leaves.
    const tinted = (s: number) => (lane.from ? armRoads[tintAt(lane.from.s0)] : roads[tintAt(s)]);
    for (const [s0, s1] of solid) {
      const cuts = [...new Set([s0, ...(lane.from ? [] : marks).filter((m) => m > s0 && m < s1), ...rowCuts.filter((c) => c > s0 && c < s1), s1])].sort((a, b) => a - b);
      for (let i = 0; i < cuts.length - 1; i++) lay(cuts[i], cuts[i + 1], tinted((cuts[i] + cuts[i + 1]) / 2));
    }
    // Each opening goes down through the deck, open to the drop below. The deck is closed off across its full
    // width at both ends of the row, and so is the hollow under the ordinary road beyond.
    for (const row of rows) {
      for (const [x0, x1] of row.spans) {
        // Hazard stripes on the road all round the opening.
        const wide = x1 - x0 + HOLE_RIM * 2;
        const long = row.s1 - row.s0 + HOLE_RIM * 2;
        // The stripes reach a little over the edge of the opening, so no sliver of road shows between them and the wall.
        const lip = HOLE_RIM + 0.12;
        const rim = new Mesh(new PlaneGeometry(wide, long), new MeshBasicMaterial({ map: holeTexture(lip / wide, lip / long), ...DECAL }));
        place(rim, lying(track, (row.s0 + row.s1) / 2, (x0 + x1) / 2, 0.05));
        scene.add(rim);
      }
      const edge = half + 0.9;
      for (const s of [row.s0, row.s1]) {
        // The face of the slab across the full width below the road, and in each opening the end wall from the
        // surface down, so the far end of a hole is as deep as its sides.
        const face: [number, number][] = [...roundedFoot(edge, -1, 0).map(([x, y]): [number, number] => [x, y]), ...roundedFoot(-edge, 1, 0).reverse().map(([x, y]): [number, number] => [x, y])];
        scene.add(new Mesh(acrossWall(track, s, face), slabMaterial));
        for (const [x0, x1] of row.spans) scene.add(new Mesh(acrossWall(track, s, [[x0, 0], [x1, 0], [x1, -0.6], [x0, -0.6]]), slabMaterial));
      }
      // The ordinary road's underside rises to the deck's depth on the way into the row and drops again after it.
      const hollow: [number, number][] = [[edge, -0.6], [half * 0.55, -1.5], [-half * 0.55, -1.5], [-edge, -0.6]];
      const flat: [number, number][] = [[edge, -0.6], [half * 0.55, -SLAB], [-half * 0.55, -SLAB], [-edge, -0.6]];
      scene.add(new Mesh(taper(track, row.s0 - TAPER, row.s0, hollow, flat), capMaterial));
      scene.add(new Mesh(taper(track, row.s1, row.s1 + TAPER, flat, hollow), capMaterial));
    }
    const leftKerbs = clip(kerbRuns(course.lanes, index, -1), solid);
    const rightKerbs = clip(kerbRuns(course.lanes, index, 1), solid);
    for (const [s0, s1] of leftKerbs) {
      scene.add(new Mesh(extrude(track, [[-half - 0.9, -0.6, -1], [-half - 0.9, 0.6, -1], [-half, 0.6, -1], [-half, 0, -1]], { s0, s1, vScale: 0.25, stride: 2 }), kerbMaterial));
    }
    for (const [s0, s1] of rightKerbs) {
      scene.add(new Mesh(extrude(track, [[half, 0, 1], [half, 0.6, 1], [half + 0.9, 0.6, 1], [half + 0.9, -0.6, 1]], { s0, s1, vScale: 0.25, stride: 2 }), kerbMaterial));
    }
    // The underside reaches out to the foot of each kerb. Where a kerb is left out because another road lies
    // there, that lip is left out too: on a banked stretch it would otherwise stick up through the other road.
    const within = (runs: [number, number][], s: number) => runs.some(([a, b]) => s >= a && s <= b);
    // Not under a row of holes: there it would close the drop off.
    for (const [s0, s1] of without(solid, rows.map((row) => ({ s0: row.s0 - TAPER, s1: row.s1 + TAPER })))) {
      const cuts = [...new Set([s0, s1, ...[...leftKerbs, ...rightKerbs].flat().filter((c) => c > s0 && c < s1)])].sort((a, b) => a - b);
      for (let i = 0; i < cuts.length - 1; i++) {
        const middle = (cuts[i] + cuts[i + 1]) / 2;
        const profile: [number, number, number][] = [[half * 0.55, -1.5 + dip, 1], [-half * 0.55, -1.5 + dip, -1]];
        if (within(rightKerbs, middle)) profile.unshift([half + 0.9, -0.6 + dip, 1]);
        if (within(leftKerbs, middle)) profile.push([-half - 0.9, -0.6 + dip, -1]);
        scene.add(new Mesh(extrude(track, profile, { s0: cuts[i], s1: cuts[i + 1], stride: 2 }), underMaterial));
      }
    }
  });

  const noseGeometry = new CylinderGeometry(1.15, 1.3, 1.7, 14);
  // Where two roads part or meet there is a sliver between them that neither covers. Fill it with road, laid
  // from one centreline to the other just under both surfaces, only as far as the roads are still touching.
  const a = makeFrame();
  const b = makeFrame();
  for (const lane of course.lanes) {
    if (!lane.from) continue;
    for (const end of [0, 1]) {
      const at = end ? lane.from.s1 : lane.from.s0;
      const points: number[] = [];
      const uvs: number[] = [];
      let nose: Vector3 | null = null;
      for (let d = 0; d <= 70; d += 1) {
        course.track.at(end ? at - d : at + d, a);
        lane.track.at(end ? lane.track.length - d : d, b);
        // Stop where one road has climbed away from the other: there is nothing to join there.
        if (Math.abs(a.p.y - b.p.y) > 0.6) break;
        // Stop once both kerbs stand between the roads: from there on they cover the gap themselves, and
        // anything wider would show as a patch of road on the island.
        const apart = a.p.distanceTo(b.p);
        if (apart > course.track.half * 2 + 0.9 && !nose) nose = a.p.clone().add(b.p).multiplyScalar(0.5).addScaledVector(a.u, 0.75);
        if (apart > course.track.half * 2 + 2.1) break;
        for (const f of [a, b]) {
          points.push(f.p.x - f.u.x * 0.02, f.p.y - f.u.y * 0.02, f.p.z - f.u.z * 0.02);
          uvs.push(f === a ? 0.3 : 0.7, d * 0.1);
        }
      }
      if (points.length < 12) continue;
      const index: number[] = [];
      for (let i = 0; i < points.length / 3 - 2; i += 2) index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
      const fill = new BufferGeometry();
      fill.setAttribute('position', new Float32BufferAttribute(points, 3));
      fill.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
      fill.setIndex(index);
      fill.computeVertexNormals();
      scene.add(new Mesh(fill, fills[tintAt(lane.from.s0)]));
      // A bollard on the nose of the island, where the two kerbs meet, to finish the join off.
      if (nose) {
        const bollard = new Mesh(noseGeometry, kerbMaterial);
        bollard.position.copy(nose);
        bollard.quaternion.setFromUnitVectors(Y.set(0, 1, 0), a.u);
        scene.add(bollard);
      }
    }
  }

  // A sign on the island where each fork parts.
  const signFace = new MeshBasicMaterial({ map: forkSignTexture() });
  const wood = new MeshLambertMaterial({ color: '#8a5a2b' });
  for (const lane of course.lanes) {
    if (!lane.from) continue;
    const at = 46;
    const a = course.track.at(lane.from.s0 + at, makeFrame());
    const b = lane.track.at(at, makeFrame());
    const sign = new Group();
    const board = new Mesh(new BoxGeometry(4.6, 2.3, 0.3), [wood, wood, wood, wood, signFace, wood]);
    board.position.y = 4.2;
    const pole = new Mesh(new CylinderGeometry(0.25, 0.25, 6, 8), wood);
    pole.position.y = 0.6;
    sign.add(board, pole);
    X.copy(a.r);
    Y.copy(a.u);
    Z.copy(a.t).negate();
    P.copy(a.p).add(b.p).multiplyScalar(0.5);
    place(sign, M.makeBasis(X, Y, Z).setPosition(P));
    scene.add(sign);
  }
}

/** Build everything you can see for a course. `items` gives the ingredient held by each pickup; `fruitId` is the level's fruit. */
export function buildWorld(course: Course, items: (string | undefined)[], fruitId: string): World {
  const { track, theme, lanes } = course;
  const scene = new Scene();
  scene.fog = new Fog(theme.fog, 140, 620);

  scene.add(new HemisphereLight(0xffffff, 0xa8c98a, 1.2 * theme.light));
  const sun = new DirectionalLight(0xfff1d0, 1.5 * theme.light);
  sun.position.set(0.5, 1, 0.35);
  scene.add(sun);

  // Stars on a night course: they ride with the sky dome so they never get nearer.
  let stars: Points | null = null;
  if (course.mood === 'night' || course.mood === 'midnight') {
    const rand = seeded(5);
    const dots = new Float32Array(420 * 3);
    for (let i = 0; i < 420; i++) {
      const a = rand() * Math.PI * 2;
      const up = 0.08 + rand() * 0.9;
      const flat = Math.sqrt(1 - up * up);
      dots.set([Math.cos(a) * flat * 900, up * 900, Math.sin(a) * flat * 900], i * 3);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(dots, 3));
    stars = new Points(geometry, new PointsMaterial({ color: '#ffffff', size: 3.2, sizeAttenuation: false, fog: false, depthWrite: false }));
    stars.renderOrder = -9;
  }

  const sky = new Mesh(new SphereGeometry(1000, 24, 16), new MeshBasicMaterial({ map: skyTexture(theme), side: BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -10;
  if (stars) sky.add(stars);
  scene.add(sky);

  let lowest = Infinity;
  for (const lane of lanes) for (const f of lane.track.frames) lowest = Math.min(lowest, f.p.y);
  const groundY = lowest - 22;

  addTrack(scene, course, theme);

  // Tunnels.
  const half = track.half;
  const arch: [number, number][] = [];
  const radius = half + 1.3;
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI - (i / 14) * Math.PI;
    arch.push([Math.cos(a) * radius, Math.sin(a) * radius * 0.95 + 0.3]);
  }
  const tunnelMaterial = trackMaterial(stripeTexture(theme.tunnelA, theme.tunnelB), Math.max(theme.glow, 0.4));
  tunnelMaterial.side = DoubleSide;
  const portalGeometry = new TorusGeometry(radius + 0.3, 0.75, 8, 22, Math.PI);
  const portalMaterial = new MeshLambertMaterial({ color: '#ffffff' });
  for (const span of course.tunnels) {
    const on = lanes[span.lane].track;
    scene.add(new Mesh(extrude(on, arch, { s0: span.s0, s1: span.s1, vScale: 0.07, stride: 2, smooth: true }), tunnelMaterial));
    for (const s of [span.s0, span.s1]) {
      const portal = new Mesh(portalGeometry, portalMaterial);
      place(portal, standing(on, s, 0, 0.3));
      scene.add(portal);
    }
  }

  // Gaps get a launch lip; escalators get a moving belt and an arch at each end.
  const padMap = padTexture();
  const lipGeometry = wedgeGeometry(half * 2, 5, 1.4);
  const lipMaterial = new MeshLambertMaterial({ map: stripeTexture('#ff7a1a', '#ffffff'), side: DoubleSide });
  for (const gap of course.gaps) {
    const lip = new Mesh(lipGeometry, lipMaterial);
    const on = lanes[gap.lane].track;
    place(lip, standing(on, gap.s0 - 2.6, 0, 0).scale(X.set(on.halfAt(gap.s0) / half, 1, 1)));
    scene.add(lip);
  }
  const beltMaterial = new MeshBasicMaterial({ map: padMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const liftArch = new MeshLambertMaterial({ color: '#2fb344' });
  for (const lift of course.lifts) {
    const on = lanes[lift.lane].track;
    scene.add(new Mesh(extrude(on, [[-half + 0.4, 0.05], [half - 0.4, 0.05]], { s0: lift.s0, s1: lift.s1, vScale: 0.11 }), beltMaterial));
    for (const s of [lift.s0, lift.s1]) {
      const hoop = new Mesh(portalGeometry, liftArch);
      place(hoop, standing(on, s, 0, 0.3));
      scene.add(hoop);
    }
  }

  addPillars(scene, course, groundY);
  addScenery(scene, course, groundY);

  scene.add(gate(track, 44, 'GO!', '#2fb344'));
  scene.add(fruitArch(course, fruitId));
  const line = new Mesh(new PlaneGeometry(half * 2, 3), new MeshBasicMaterial({ map: checkerTexture() }));
  place(line, lying(track, course.finishS, 0, 0.04));
  scene.add(line);

  // Course objects.
  const count = (kind: CourseObj['kind']) => Math.max(1, course.objects.filter((o) => o.kind === kind).length);
  const decal = DECAL;
  const pads = new InstancedMesh(new PlaneGeometry(3.4, 6), new MeshBasicMaterial({ map: padMap, ...decal }), count('pad'));
  // Turbo pads share the scrolling chevrons, bigger and tinted hot.
  const turbos = new InstancedMesh(new PlaneGeometry(5.4, 10), new MeshBasicMaterial({ map: padMap, color: '#ff5a2a', ...decal }), count('turbo'));
  const goo = new InstancedMesh(new PlaneGeometry(3.7, 8), new MeshBasicMaterial({ map: gooTexture(theme.goo), ...decal }), count('goo'));
  const crates = new InstancedMesh(new BoxGeometry(2.3, 2.1, 2.1), new MeshLambertMaterial({ map: crateTexture() }), count('crate'));
  const pinMap = bumperTexture('#ff3d3d', '#ffffff');
  pinMap.repeat.set(1, 0.6);
  const pins = new InstancedMesh(new CylinderGeometry(0.2, 0.32, 1.5, 10), new MeshLambertMaterial({ map: pinMap }), count('pin'));
  const sliderMap = bumperTexture();
  sliderMap.repeat.set(3, 1.5);
  const sliders = new InstancedMesh(new CylinderGeometry(0.95, 1.15, 2.4, 16), new MeshLambertMaterial({ map: sliderMap }), count('slider'));
  const barMap = bumperTexture('#3d7bff', '#ffffff');
  barMap.repeat.set(4, 1);
  const spinners = new InstancedMesh(new BoxGeometry(6.4, 0.9, 0.8), new MeshLambertMaterial({ map: barMap }), count('spinner'));
  const hubs = new InstancedMesh(new CylinderGeometry(0.55, 0.7, 1.5, 12), new MeshLambertMaterial({ color: '#ffd23f' }), count('spinner'));
  const balls = new InstancedMesh(new SphereGeometry(1.1, 16, 12), new MeshLambertMaterial({ color: '#7b5cff', emissive: '#2a1a6e' }), count('pendulum'));
  const rods = new InstancedMesh(new CylinderGeometry(0.12, 0.12, 1, 6), new MeshLambertMaterial({ color: '#5a4a3a' }), count('pendulum'));
  const rings = new InstancedMesh(new TorusGeometry(1.9, 0.24, 8, 26), new MeshLambertMaterial({ color: '#ffd23f', emissive: '#a86a00' }), count('ring'));
  const rampMaterial = new MeshLambertMaterial({ map: stripeTexture('#7b5cff', '#ffffff'), side: DoubleSide });
  const rampGeometry = wedgeGeometry(4.4, 5.5, 1.5);
  const archMaterial = new MeshLambertMaterial({ color: '#7b5cff' });
  const glowMaterial = new SpriteMaterial({ map: blobTexture('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)'), transparent: true, depthWrite: false, blending: AdditiveBlending });

  const sailGeometry = new BoxGeometry(1.5, SAIL * 2, 0.35);
  const sailMaterial = new MeshLambertMaterial({ map: bumperTexture('#ff5a5a', '#ffffff') });
  const hubGeometry = new SphereGeometry(0.9, 12, 10);
  const hubMaterial = new MeshLambertMaterial({ color: '#ffd23f' });
  const windmills = new Map<number, Group>();

  const instance: number[] = [];
  const pickups = new Map<number, PickupVisual>();
  const used = { pad: 0, turbo: 0, goo: 0, crate: 0, pin: 0, slider: 0, spinner: 0, pendulum: 0, ring: 0 };
  const stretch = new Matrix4();
  course.objects.forEach((o, i) => {
    const on = lanes[o.lane].track;
    instance[i] = -1;
    switch (o.kind) {
      case 'pad':
        pads.setMatrixAt(used.pad++, lying(on, o.s, o.x, 0.05));
        break;
      case 'turbo':
        turbos.setMatrixAt(used.turbo++, lying(on, o.s, o.x, 0.055));
        break;
      case 'goo':
        goo.setMatrixAt(used.goo++, lying(on, o.s, o.x, 0.045).multiply(stretch.makeScale(1, (o.len ?? 8) / 8, 1)));
        break;
      case 'crate':
        instance[i] = used.crate;
        crates.setMatrixAt(used.crate++, standing(on, o.s, o.x, 1.05));
        break;
      case 'pin':
        instance[i] = used.pin;
        pins.setMatrixAt(used.pin++, standing(on, o.s, o.x, 0.75));
        break;
      case 'slider':
        instance[i] = used.slider;
        sliders.setMatrixAt(used.slider++, standing(on, o.s, o.x, 1.2));
        break;
      case 'spinner':
        instance[i] = used.spinner;
        hubs.setMatrixAt(used.spinner, standing(on, o.s, o.x, 0.75));
        spinners.setMatrixAt(used.spinner++, standing(on, o.s, o.x, 0.95));
        break;
      case 'pendulum': {
        instance[i] = used.pendulum;
        balls.setMatrixAt(used.pendulum, standing(on, o.s, o.x, 1.2));
        rods.setMatrixAt(used.pendulum++, standing(on, o.s, o.x, 4));
        const hoop = new Mesh(portalGeometry, archMaterial);
        place(hoop, standing(on, o.s, 0, 0.3));
        scene.add(hoop);
        break;
      }
      case 'windmill': {
        // Two crossed boards make four sails, turning on a hub at the top of an arch.
        const sails = new Group();
        const upright = new Mesh(sailGeometry, sailMaterial);
        const across = new Mesh(sailGeometry, sailMaterial);
        across.rotation.z = Math.PI / 2;
        sails.add(upright, across, new Mesh(hubGeometry, hubMaterial));
        place(sails, standing(on, o.s, 0, PIVOT + 0.4));
        scene.add(sails);
        windmills.set(i, sails);
        const hoop = new Mesh(portalGeometry, archMaterial);
        place(hoop, standing(on, o.s + 0.8, 0, 0.3));
        scene.add(hoop);
        break;
      }
      case 'ring':
        instance[i] = used.ring;
        rings.setMatrixAt(used.ring++, standing(on, o.s, o.x, o.y ?? 2));
        break;
      case 'jump': {
        const ramp = new Mesh(rampGeometry, rampMaterial);
        place(ramp, standing(on, o.s, o.x, 0));
        scene.add(ramp);
        break;
      }
      case 'pickup': {
        on.at(o.s, F);
        const base = F.p.clone().addScaledVector(F.r, o.x).addScaledVector(F.u, o.y ?? 1.3);
        const sprite = new Sprite(new SpriteMaterial({ map: iconTexture(ingredient(items[i]!).img), transparent: true }));
        sprite.scale.setScalar(2.2);
        sprite.position.copy(base);
        const glow = new Sprite(glowMaterial);
        glow.scale.setScalar(3.6);
        glow.position.copy(base);
        glow.renderOrder = -1;
        scene.add(glow, sprite);
        pickups.set(i, { sprite, glow, base, up: F.u.clone() });
        break;
      }
    }
  });
  pads.count = used.pad;
  turbos.count = used.turbo;
  goo.count = used.goo;
  crates.count = used.crate;
  pins.count = used.pin;
  sliders.count = used.slider;
  spinners.count = hubs.count = used.spinner;
  balls.count = rods.count = used.pendulum;
  rings.count = used.ring;
  // Moving things can stray outside the bounds they were first given.
  for (const mesh of [crates, pins, sliders, spinners, balls, rods]) mesh.frustumCulled = false;
  scene.add(pads, turbos, goo, crates, pins, sliders, spinners, hubs, balls, rods, rings);

  const dispose = () => {
    const shared = new Set(iconCache.values());
    scene.traverse((object) => {
      const mesh = object as Mesh;
      mesh.geometry?.dispose();
      const materials = (Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []) as (Material & { map?: Texture | null })[];
      for (const material of materials) {
        if (material.map && !shared.has(material.map)) material.map.dispose();
        material.dispose();
      }
    });
  };

  return { scene, sky, padMap, crates, pins, sliders, spinners, balls, rods, rings, windmills, instance, pickups, groundY, dispose };
}

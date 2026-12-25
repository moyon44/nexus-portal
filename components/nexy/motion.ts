import type { RobotTraits } from './robot';

/**
 * How Nexy moves. Every joint is a spring, so nothing starts or stops dead;
 * a gesture is a few key poses the springs run between, the way an animator
 * works from pose to pose. Three layers add up:
 *   base      breathing, balance, where it looks (the pointer, or around)
 *   gesture   one at a time: hello, stretch, dust off, point at an outage…
 *   touch     leaning into the pointer when stroked
 * robot.ts draws the pose; this file knows nothing about pixels.
 */

export interface Pose {
  /** Head, -1…1: right and up. The eyes run ahead of it. */
  lookX: number;
  lookY: number;
  /** Head tilt, radians; positive: toward the viewer's left. */
  roll: number;
  /** Telescopic neck, metres of robot (it stands 1.8 tall). */
  neck: number;
  /** Whole body, radians: sideways, forward, turned. */
  lean: number;
  bow: number;
  turn: number;
  /** Arms, seen from the front: raised sideways, swung forward. */
  armL: number;
  armR: number;
  swingL: number;
  swingR: number;
  /** Eyelids (times what the traits say) and eye size. */
  lidL: number;
  lidR: number;
  sizeL: number;
  sizeR: number;
  smile: number;
  worry: number;
}
type Joint = keyof Pose;

const REST: Pose = { lookX: 0, lookY: 0, roll: 0, neck: 0, lean: 0, bow: 0, turn: 0, armL: 0.04, armR: 0.04, swingL: 0, swingR: 0, lidL: 1, lidR: 1, sizeL: 1, sizeR: 1, smile: 0, worry: 0 };
const JOINTS = Object.keys(REST) as Joint[];
/** [speed (rad/s), damping (1: no overshoot)] */
const SPRING: Record<Joint, [number, number]> = {
  lookX: [9, 0.68], lookY: [9.5, 0.66], roll: [8.5, 0.5], neck: [15, 0.42],
  lean: [7.5, 0.46], bow: [8, 0.6], turn: [6.5, 0.66],
  armL: [13, 0.46], armR: [13, 0.46], swingL: [11, 0.42], swingR: [11, 0.42],
  lidL: [30, 1], lidR: [30, 1], sizeL: [20, 0.55], sizeR: [20, 0.55], smile: [16, 1], worry: [7, 1],
};
const LIMIT: Partial<Record<Joint, [number, number]>> = {
  lookX: [-1.3, 1.3], lookY: [-1.3, 1.2], roll: [-0.42, 0.42], neck: [-0.05, 0.13], lean: [-0.16, 0.16], bow: [-0.12, 0.2], turn: [-0.7, 0.7],
  armL: [0, 2.75], armR: [0, 2.75], swingL: [-0.7, 1.5], swingR: [-0.7, 1.5], lidL: [0, 1.2], lidR: [0, 1.2], sizeL: [0.7, 1.35], sizeR: [0.7, 1.35], smile: [0, 1], worry: [0, 1],
};

/** A key pose, held until the next one. Joints left out follow the base. */
type Key = { at: number; jump?: number; blink?: boolean } & Partial<Pose>;
type Gesture = { keys: Key[]; end: number };

const both = (raise: number, swing?: number): Partial<Pose> => ({ armL: raise, armR: raise, ...(swing === undefined ? {} : { swingL: swing, swingR: swing }) });
const lids = (v: number): Partial<Pose> => ({ lidL: v, lidR: v });
const size = (v: number): Partial<Pose> => ({ sizeL: v, sizeR: v });
/** `n` keys alternating between two poses. */
const swing = (from: number, step: number, n: number, a: Partial<Pose>, b: Partial<Pose>): Key[] => Array.from({ length: n }, (_, i) => ({ at: from + i * step, ...(i % 2 ? b : a) }));

/** `side`: where the page's content is, -1 left, 1 right (0: below). */
const GESTURES = {
  hello: () => ({
    end: 2.5,
    keys: [
      { at: 0, neck: 0.06, lookX: 0, lookY: 0.1, ...size(1.08) },
      ...swing(0.22, 0.17, 10, { armL: 2.05, roll: -0.13, lean: -0.035, neck: 0.05, smile: 1, lookX: 0, lookY: 0.1 }, { armL: 2.6, roll: -0.09, lean: -0.025, neck: 0.05, smile: 1, lookX: 0, lookY: 0.1 }),
      { at: 1.95, armL: 0.1, roll: 0.05, smile: 1, lookX: 0 },
    ],
  }),
  joy: () => ({
    end: 1.95,
    keys: [
      { at: 0, neck: -0.05, bow: 0.05, lookY: -0.25, ...both(0, -0.5) },
      { at: 0.2, jump: 0.95, neck: 0.07, smile: 1, lookY: 0.45, ...both(2.5, 0) },
      { at: 0.62, neck: -0.04, smile: 1, lookX: 0, ...both(1.7, 0) },
      { at: 0.78, jump: 0.75, neck: 0.06, smile: 1, lookX: 0, lookY: 0.35, roll: 0.14, ...both(2.4, 0) },
      { at: 1.25, smile: 1, lookX: 0, roll: -0.1, ...both(0.35, 0) },
    ],
  }),
  giggle: () => ({
    end: 1.35,
    keys: [
      ...swing(0, 0.11, 9, { neck: 0.045, roll: 0.09, smile: 1, lookX: 0, lookY: 0.2, ...both(0.42, 0.35) }, { neck: -0.02, roll: 0.05, smile: 1, lookX: 0, lookY: 0.05, ...both(0.3, 0.45) }),
      { at: 1.0, smile: 1, roll: -0.05, lookX: 0 },
    ],
  }),
  nod: () => ({ end: 1.15, keys: [{ at: 0, lookY: 0.22, lookX: 0 }, { at: 0.18, lookY: -0.55, lookX: 0, smile: 0.9 }, { at: 0.42, lookY: 0.12, lookX: 0, smile: 0.9 }, { at: 0.6, lookY: -0.42, lookX: 0, smile: 0.9 }, { at: 0.82, lookY: 0.05, lookX: 0, smile: 0.9 }] }),
  curious: () => {
    const s = Math.random() < 0.5 ? -1 : 1;
    const one = { sizeL: s < 0 ? 1.2 : 0.92, sizeR: s < 0 ? 0.92 : 1.2 };
    const two = { sizeL: one.sizeR, sizeR: one.sizeL };
    return { end: 2.9, keys: [{ at: 0, roll: 0.26 * s, neck: 0.055, lean: 0.03 * s, ...one }, { at: 1.35, blink: true, roll: -0.24 * s, neck: 0.075, lean: -0.03 * s, ...two }, { at: 2.45, roll: 0, neck: 0.02 }] };
  },
  stretch: () => ({
    end: 3.9,
    keys: [
      { at: 0, neck: -0.04, bow: 0.05, lookY: -0.4, lookX: 0, ...lids(0.5) },
      { at: 0.45, neck: 0.12, bow: -0.05, lookX: 0, lookY: 0.65, ...both(2.65), ...lids(0.04) },
      { at: 1.25, neck: 0.125, bow: -0.055, lean: 0.07, lookX: 0, lookY: 0.7, ...both(2.7), ...lids(0.04) },
      { at: 1.95, neck: -0.03, lookX: 0, lookY: -0.15, ...both(0.1), ...lids(0.5) },
      ...swing(2.35, 0.08, 7, { roll: 0.1, lookX: -0.3, ...both(0.3) }, { roll: -0.1, lookX: 0.3, ...both(0.2) }),
      { at: 2.95, blink: true, lookX: 0, lookY: 0.05, smile: 0.9 },
    ],
  }),
  /** Looks down at the lights on its chest, then up: « tu as vu ? » */
  chest: () => ({
    end: 3.1,
    keys: [
      { at: 0, lookX: 0, lookY: -1.25, bow: 0.05, neck: 0.03, ...both(0.32, 0.3) },
      { at: 0.75, lookX: 0.12, lookY: -1.25, bow: 0.05, neck: 0.03, armR: 0.12, swingR: 1.15 },
      { at: 1.5, blink: true, lookX: 0, lookY: 0.12, roll: 0.17, neck: 0.05, armR: 0.12, swingR: 1.0, sizeL: 1.12, sizeR: 1.12 },
    ],
  }),
  /** Shakes the dust off, then checks a shoulder. */
  dust: () => ({
    end: 3.3,
    keys: [
      { at: 0, lookX: 0.75, lookY: -0.7, roll: -0.08 },
      ...swing(0.7, 0.075, 12, { turn: 0.24, lean: 0.035, lookX: -0.35, roll: 0.09, ...lids(0.12), ...both(0.55) }, { turn: -0.24, lean: -0.035, lookX: 0.35, roll: -0.09, ...lids(0.12), ...both(0.4) }),
      { at: 1.65, blink: true, lookX: 0.8, lookY: -0.7 },
      { at: 2.5, lookX: 0, lookY: 0, roll: 0.12, lidL: 0.75, lidR: 0.75 },
    ],
  }),
  /** Rocks to a tune of its own. */
  hum: () => ({
    end: 4.4,
    keys: swing(0, 0.48, 9, { lean: 0.065, roll: -0.15, neck: 0.035, smile: 1, lookX: -0.12, armL: 0.42, armR: 0.14 }, { lean: -0.065, roll: 0.15, neck: 0.035, smile: 1, lookX: 0.12, armL: 0.14, armR: 0.42 }).flatMap((k, i) => (i < 8 ? [k, { ...k, at: k.at + 0.24, neck: -0.02 }] : [k])),
  }),
  /** Shows what the page says, and looks back at you. */
  point: (side: number) => {
    const arm = side < 0 ? { armL: 1.45, swingL: 0.35 } : { armR: 1.45, swingR: 0.35 };
    const to = side ? { lookX: side * 1.05, lookY: -0.05, turn: side * 0.3 } : { lookX: 0, lookY: -1, turn: 0 };
    return { end: 3.6, keys: [{ at: 0, ...to }, { at: 0.35, ...to, ...(side ? arm : both(0.5, 0.6)), neck: 0.04, lean: side * -0.03 }, { at: 1.35, blink: true, lookX: 0, lookY: 0.08, turn: side * 0.18, roll: side * 0.15, ...(side ? arm : both(0.5, 0.6)), ...size(1.06) }, { at: 2.15, ...to, ...(side ? arm : both(0.5, 0.6)) }, { at: 2.9, blink: true, lookX: 0, lookY: 0.05, roll: side * -0.1 }] };
  },
  peek: (side: number) => {
    const s = side || (Math.random() < 0.5 ? -1 : 1);
    return { end: 2.7, keys: [{ at: 0, lookX: s * 1.05, lookY: -0.1, lean: s * -0.075, turn: s * 0.24, neck: 0.075, ...size(1.08) }, { at: 1.1, blink: true, lookX: s * 1.05, lookY: -0.4, lean: s * -0.075, turn: s * 0.24, neck: 0.075 }, { at: 1.8, lookX: 0, lookY: 0, neck: 0.03, roll: s * 0.1 }] };
  },
  startle: () => ({
    end: 1.7,
    keys: [
      { at: 0, jump: 0.75, neck: 0.12, bow: -0.06, worry: 0, ...both(0.95), ...size(1.32) },
      { at: 0.4, neck: 0.06, worry: 0, ...both(0.4), ...size(1.25) },
      { at: 0.7, lookX: -0.8, neck: 0.06, ...size(1.15) },
      { at: 1.15, lookX: 0.8, neck: 0.04, ...size(1.1) },
    ],
  }),
  wink: () => ({ end: 0.95, keys: [{ at: 0, lookX: 0, lookY: 0.05, roll: 0.13, neck: 0.03, sizeL: 1.08 }, { at: 0.24, lookX: 0, lidR: 0, roll: 0.19, neck: 0.03, sizeL: 1.12 }, { at: 0.56, lookX: 0, roll: 0.1 }] }),
  /** Nobody around: it nods off, then catches itself. */
  doze: () => ({
    end: 7.6,
    keys: [
      { at: 0, lookX: 0, lookY: -0.2, ...lids(0.55) },
      { at: 1.4, lookX: 0.1, lookY: -0.5, neck: -0.015, ...lids(0.3) },
      { at: 2.6, lookX: 0.1, lookY: -0.95, neck: -0.04, roll: 0.13, bow: 0.05, ...lids(0.03) },
      { at: 5.2, lookX: 0, lookY: 0.35, neck: 0.09, roll: 0, ...both(0.6), ...size(1.2), ...lids(1.1) },
      { at: 5.6, lookX: -0.7, neck: 0.03 },
      { at: 6.2, lookX: 0.7, neck: 0.02 },
      { at: 6.8, blink: true, lookX: 0, smile: 0.9, roll: 0.08 },
    ],
  }),
  /** Asleep, and someone comes close: one eye. */
  oneEye: () => ({ end: 2.9, keys: [{ at: 0, lidL: 11, neck: 0.02 }, { at: 1.5, lidL: 6, neck: 0 }, { at: 2.1 }] }),
  dizzy: () => ({
    end: 2.9,
    keys: [
      ...Array.from({ length: 13 }, (_, i): Key => ({ at: i * 0.15, lookX: Math.cos(i * 1.25) * 0.75, lookY: Math.sin(i * 1.25) * 0.65, lean: Math.cos(i * 1.25 - 0.8) * 0.075, roll: Math.sin(i * 1.25) * 0.15, ...both(0.55), ...lids(0.6) })),
      ...swing(2.0, 0.08, 6, { lookX: 0.35, lookY: 0 }, { lookX: -0.35, lookY: 0 }),
      { at: 2.5, blink: true, lookX: 0, smile: 0.9 },
    ],
  }),
  /** Switched on: the eyes come up, it finds you. */
  boot: () => ({
    end: 1.75,
    keys: [
      { at: 0, lookX: 0, lookY: -1.05, neck: -0.05, bow: 0.05, ...lids(0) },
      { at: 0.45, lookX: 0, lookY: -0.95, neck: -0.05, ...lids(0.35) },
      { at: 0.75, lookX: 0, lookY: -0.8, neck: -0.04, ...lids(0) },
      { at: 0.9, lookX: 0, lookY: 0.15, neck: 0.075, ...lids(1.05), ...size(1.12) },
      { at: 1.4, blink: true, lookX: 0, lookY: 0.05, neck: 0.02 },
    ],
  }),
} satisfies Record<string, (side: number) => Gesture>;
export type GestureName = keyof typeof GESTURES;
export const GESTURE_NAMES = Object.keys(GESTURES) as GestureName[];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const GRAVITY = 5;
const STEP = 1 / 120;

export class Rig {
  pose: Pose = { ...REST };
  /** The eyes, ahead of the head. */
  eye = { x: 0, y: 0 };
  hop = 0;
  /** 1 open … 0 shut, on top of the lids. */
  blink = 1;
  /** Where the page's content is, for pointing and peeking. */
  side = 0;
  /** Reduced motion: it breathes, blinks and looks; no gesture. */
  gentle = false;
  time = 0;

  private vel = Object.fromEntries(JOINTS.map(j => [j, 0])) as unknown as Pose;
  private rise = 0;
  private lid = { at: 2.4, t: 1 };
  private aim = { x: 0, y: 0, near: 0, until: -1, seen: 0 };
  private glance = { x: 0, y: 0, next: 1.5 };
  private play_: { name: GestureName; g: Gesture; t: number; key: number } | null = null;
  private queue: GestureName[] = [];
  private nextIdle = 5;
  private before: GestureName | null = null;
  private stroke = 0;
  private strokeX = 0;
  private pokes: number[] = [];
  private asleep = false;
  /** Seconds since the outage: it frets, then gets used to it. The collar stays red. */
  private fret = 0;

  play(name: GestureName, now = true) {
    if (this.gentle) return;
    if (!now && this.play_) {
      if (this.queue.length < 2) this.queue.push(name);
      return;
    }
    this.play_ = { name, g: GESTURES[name](this.side), t: 0, key: -1 };
    if (now) this.queue = [];
  }
  get playing() {
    return this.play_?.name ?? null;
  }
  /** Something is moving fast: worth more frames. */
  get lively() {
    return !!this.play_ || this.hop > 0 || this.stroke > 0.2 || Math.abs(this.vel.lookX) > 0.6;
  }

  /** The pointer: direction from its visor, and how close (1: on it). */
  look(x: number, y: number, near: number) {
    const away = this.time - this.aim.seen;
    const moved = Math.abs(x - this.aim.x) + Math.abs(y - this.aim.y);
    if (near >= 1) {
      this.stroke = Math.min(1.6, this.stroke + moved * 0.9);
      this.strokeX = clamp(x * 3, -1, 1);
    }
    if (this.asleep && near > 0.8 && this.aim.near <= 0.8 && !this.play_) this.play('oneEye');
    // Back after a while: it had started to doze off.
    else if (!this.asleep && this.play_?.name === 'doze' && moved > 0.02) this.play('startle');
    this.aim = { x: clamp(x, -1, 1), y: clamp(y, -1, 1), near, until: this.time + (near > 0.5 ? 6 : 3.5), seen: moved > 0.003 ? this.time : this.time - away };
  }

  /** Clicked. Each time a little different; too often, its head spins. */
  poke() {
    this.pokes = [...this.pokes.filter(t => this.time - t < 3.5), this.time];
    if (this.asleep) return this.play('oneEye');
    if (this.pokes.length >= 5) {
      this.pokes = [];
      return this.play('dizzy');
    }
    const options = (['hello', 'joy', 'giggle', 'wink'] as GestureName[]).filter(n => n !== this.before);
    this.before = options[Math.floor(Math.random() * options.length)];
    this.play(this.before);
  }

  /** The server changed: it takes it personally. */
  react(from: RobotTraits, to: RobotTraits) {
    if (from.open < 0.2 && to.open >= 0.2) return this.play('stretch');
    if (to.open < 0.2) return;
    if (to.worry > from.worry + 0.3) {
      this.play('startle');
      this.queue = ['point'];
    } else if (from.worry > to.worry + 0.3) this.play('joy');
    else if (to.leds < from.leds) this.play('nod', false);
    else if (to.leds > from.leds) this.play('chest', false);
    else if (to.dust < from.dust - 0.1) this.play('dust', false);
  }

  /** One of the things it does when left alone, by what the server is like. */
  private idle(t: RobotTraits): GestureName {
    const following = this.time < this.aim.until;
    const alone = this.time - this.aim.seen > 100;
    const bag: [GestureName, number][] = [
      ['curious', 3], ['peek', following ? 0 : 2], ['stretch', following ? 0 : 1], ['wink', following ? 1.5 : 0.5],
      ['hum', t.worry > 0.4 || t.droop > 0.45 ? 0 : t.screen > 0.1 ? 4 : 2], ['nod', t.worry > 0.4 ? 0 : 0.7],
      ['chest', t.leds > 0 ? 1.8 : 0], ['dust', t.dust > 0.3 ? 1.5 : 0], ['point', this.fret && !following ? (t.worry > 0.5 ? 3 : 0.6) : 0], ['doze', alone ? 4 : 0],
    ];
    const open = bag.filter(([n, w]) => w > 0 && n !== this.before);
    let r = Math.random() * open.reduce((a, [, w]) => a + w, 0);
    for (const [n, w] of open) if ((r -= w) <= 0) return n;
    return 'curious';
  }

  step(dt: number, t: RobotTraits) {
    this.time += dt;
    const now = this.time;
    this.asleep = t.open < 0.2;
    this.fret = t.worry > 0.3 ? this.fret + dt : 0;
    t = { ...t, worry: t.worry * (0.25 + 0.75 * Math.exp(-Math.max(0, this.fret - 20) / 25)) };
    const pace = t.pace;

    // Its own time: a gesture every few seconds, never the same twice running.
    if (this.play_ && (this.play_.t += dt) >= this.play_.g.end) {
      this.play_ = null;
      this.nextIdle = now + 2.8 + Math.random() * 4.5;
      const next = this.queue.shift();
      if (next) this.play(next);
    }
    if (!this.play_ && !this.asleep && !this.gentle && now > this.nextIdle && this.stroke < 0.25) this.play((this.before = this.idle(t)));

    // Base: where it looks, breath, balance.
    if (now > this.glance.next) {
      const home = Math.random() < 0.45;
      this.glance = { x: home ? 0 : (Math.random() - 0.5) * 1.4, y: home ? 0 : (Math.random() - 0.45) * 0.7, next: now + 1.6 + Math.random() * 3 };
    }
    const following = now < this.aim.until && !this.asleep;
    const eyes = following ? this.aim : this.asleep ? { x: 0, y: 0 } : this.glance;
    const breath = Math.sin(now * (this.asleep ? 1.25 : 1.75));
    const want: Pose = {
      ...REST,
      lookX: eyes.x,
      lookY: eyes.y - t.droop * 0.95,
      roll: -eyes.x * 0.07 + t.worry * 0.05 + Math.sin(now * 0.41 * pace) * 0.022,
      neck: breath * (this.asleep ? 0.012 : 0.006) - t.droop * 0.03,
      lean: Math.sin(now * 0.53 * pace) * 0.012,
      bow: t.droop * 0.05,
      turn: eyes.x * 0.16 + Math.sin(now * 0.29 * pace) * 0.03,
      swingL: breath * 0.02,
      swingR: breath * 0.02,
      smile: t.smile,
      worry: t.worry,
    };
    // Someone is close: it stands up a little and leans in.
    if (following && this.aim.near > 0.3) {
      want.neck += 0.035 * this.aim.near;
      want.lean -= this.aim.x * 0.05 * this.aim.near;
      want.sizeL = want.sizeR = 1 + 0.06 * this.aim.near;
    }

    const p = this.play_;
    if (p) {
      while (p.key + 1 < p.g.keys.length && p.g.keys[p.key + 1].at <= p.t) {
        p.key += 1;
        const k = p.g.keys[p.key];
        if (k.jump) this.rise = k.jump;
        if (k.blink) this.lid.t = 0;
      }
      const k = p.g.keys[p.key];
      if (k) for (const j of JOINTS) if (k[j] !== undefined) want[j] = k[j]! + (j === 'lookY' ? -t.droop * 0.5 : 0);
    }

    // Stroked: eyes shut with pleasure, head into the hand, a faint purr.
    this.stroke = Math.max(0, this.stroke - dt * 0.55);
    const pet = this.asleep ? 0 : clamp((this.stroke - 0.45) * 2.2, 0, 1);
    if (pet > 0 && (!p || p.name === 'curious' || p.name === 'peek')) {
      want.smile = Math.max(want.smile, pet);
      want.worry *= 1 - pet;
      want.roll -= this.strokeX * 0.2 * pet;
      want.lean -= this.strokeX * 0.04 * pet;
      want.lookY = want.lookY * (1 - pet) + 0.3 * pet;
      if (!this.gentle) want.neck += Math.sin(now * 46) * 0.006 * pet;
    }
    if (this.gentle) for (const j of ['lean', 'turn', 'roll'] as const) want[j] *= 0.5;

    // Springs, in small steps so they hold at any frame rate.
    const n = Math.max(1, Math.ceil(dt / STEP));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      for (const j of JOINTS) {
        const [w, z] = SPRING[j];
        let goal = want[j];
        // Arms trail behind the body.
        if (j === 'armL') goal += Math.max(0, this.vel.lean * 0.25) + this.rise * -0.12;
        if (j === 'armR') goal += Math.max(0, -this.vel.lean * 0.25) + this.rise * -0.12;
        if (j === 'swingL' || j === 'swingR') goal += this.vel.turn * (j === 'swingL' ? 0.09 : -0.09);
        const damp = this.gentle ? 1 : z;
        this.vel[j] += (w * w * (goal - this.pose[j]) - 2 * damp * w * this.vel[j]) * h;
        this.pose[j] += this.vel[j] * h;
        const l = LIMIT[j];
        if (l && (this.pose[j] < l[0] || this.pose[j] > l[1])) {
          // The one-eyed look opens a lid the night keeps almost shut.
          if ((j === 'lidL' || j === 'lidR') && this.asleep && this.pose[j] > 1) continue;
          this.pose[j] = clamp(this.pose[j], l[0], l[1]);
          this.vel[j] *= -0.2;
        }
      }
      if (this.rise || this.hop > 0) {
        this.hop += this.rise * h;
        this.rise -= GRAVITY * h;
        if (this.hop <= 0) {
          // Landing: the neck takes the shock.
          this.vel.neck += this.rise * 0.75;
          this.vel.lookY += this.rise * 1.6;
          this.hop = 0;
          this.rise = 0;
        }
      }
    }
    const lead = 1 - Math.exp(-dt * 20);
    this.eye.x += (want.lookX - this.eye.x) * lead;
    this.eye.y += (want.lookY - this.eye.y) * lead;

    // A blink every few seconds, sometimes two; and when the look jumps.
    this.lid.t += dt / 0.17;
    if (Math.abs(want.lookX - this.pose.lookX) > 0.95 && this.lid.t > 6) this.lid.t = 0;
    if (now > this.lid.at) this.lid = { t: 0, at: now + (Math.random() < 0.2 ? 0.32 : 2.4 + Math.random() * 3.8) };
    this.blink = this.lid.t < 1 ? 1 - Math.sin(this.lid.t * Math.PI) : 1;
  }
}

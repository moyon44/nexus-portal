/**
 * Nexy as a desk robot: one fragment shader on one small canvas, raw WebGL2,
 * no library. A satin porcelain shell, a black glass visor, aluminium ears,
 * lit like a product photograph. The body is a distance field; light is a
 * studio (soft boxes), soft shadows and occlusion.
 *
 * How it moves is in motion.ts. Every trait is a reading of the server (lib/nexy.ts):
 *   collar      its status light: accent when all is well, amber, or red
 *   eyes        open and level; concerned with an outage; half shut under
 *               load; closed at night; smiling when petted
 *   chest       one light per image update waiting (five at most)
 *   dust        what Docker could clean up, settling on the shell
 *   droop       CPU load, a full disk
 *   trim        its stage: white, graphite, silver, then gold
 */

import { Rig } from './motion';

export interface RobotTraits {
  /** Status light (collar), and how bright. */
  light: [number, number, number];
  /** Eye opening, 0 closed … 1 open. */
  open: number;
  smile: number;
  /** Concern: the eyes lean toward each other. */
  worry: number;
  droop: number;
  dust: number;
  /** Lights on the chest, 0…5. */
  leds: number;
  /** 0 not hatched, 1 white, 2 graphite, 3 silver, 4 gold. */
  trim: number;
  pace: number;
  /** A film is playing: its glow on the visor. */
  screen: number;
  dark: number;
}

export const EYES: [number, number, number] = [0.6, 0.86, 1.0];
export const CALM: RobotTraits = { light: [0.16, 0.5, 1.0], open: 1, smile: 0.15, worry: 0, droop: 0, dust: 0, leds: 0, trim: 3, pace: 1, screen: 0, dark: 0 };

const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes, uGaze;
uniform float uTime, uSmile, uWorry, uDust, uLeds, uTrim, uScreen, uDark, uShadow, uZoom, uHop, uNeck;
uniform vec3 uLight, uEyes, uLook;
/** Arms (raised left, right; swung left, right); eyes (open left, right; size left, right). */
uniform vec4 uArms, uLids;
uniform mat3 uHead, uBody;

const float GROUND = -1.02;
const vec3 NECK = vec3(0.0, -0.02, 0.0);

float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float rbox(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float rrect(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
/** Cylinder along x, rounded edge. */
float disc(vec3 p, float r, float h, float e) { vec2 d = abs(vec2(length(p.yz), p.x)) - vec2(r, h) + e; return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - e; }
float tube(vec3 p, float r, float h, float e) { return disc(p.yxz, r, h, e); }
float capsule(vec3 p, vec3 a, vec3 b, float ra, float rb) { vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - mix(ra, rb, h); }

/** The body leans and turns about its foot; everything below is in its frame. */
vec3 toBody(vec3 p) { return uBody * (p - vec3(0.0, GROUND + uHop, 0.0)) + vec3(0.0, GROUND, 0.0); }
vec3 toHead(vec3 b) { return (uHead * (b - NECK - vec3(0.0, uNeck, 0.0))) / 0.93 - vec3(0.0, 0.485, 0.0); }
float visorMask(vec3 h) { return rrect(h.xy - vec2(0.0, -0.005), vec2(0.455, 0.262), 0.225); }

/** x distance, y material: 1 shell, 2 visor, 3 trim, 4 rubber, 5 collar, 6 chest glass. */
vec2 near(vec2 a, vec2 b) { return a.x < b.x ? a : b; }
vec2 field(vec3 p) {
  // Head: a pebble, slightly domed on top.
  vec3 b = toBody(p);
  vec3 h = toHead(b);
  vec2 r = vec2(1e3, 0.0);
  float ball = length(h) - 0.86;
  if (ball < 0.25) {
    vec3 q = h;
    q.y += 0.10 * q.x * q.x;
    q.z += 0.16 * q.x * q.x * step(0.0, q.z);
    float head = rbox(q, vec3(0.575, 0.405, 0.44), 0.335);
    float m = visorMask(h);
    float cut = h.z > 0.0 ? m : 1.0;
    r = vec2(smax(head, -(cut - 0.014), 0.014), 1.0);
    r = near(r, vec2(max(head + 0.006, cut), 2.0));
    // Ears: turned aluminium, a shallow dish.
    vec3 e = vec3(abs(h.x) - 0.575, h.y + 0.005, h.z + 0.01);
    float ear = disc(e, 0.158, 0.046, 0.016);
    ear = max(ear, -(disc(e - vec3(0.05, 0.0, 0.0), 0.112, 0.022, 0.01)));
    r = near(r, vec2(ear, 3.0));
    r = near(r, vec2(disc(e + vec3(0.02, 0.0, 0.0), 0.176, 0.034, 0.01), 4.0));
  } else r = vec2(ball, 1.0);
  r.x *= 0.93;

  // Neck: ribbed rubber that telescopes, then the light collar.
  float rib = 0.005 * sin(b.y * 130.0);
  r = near(r, vec2(tube(b - vec3(0.0, -0.02 + uNeck * 0.5, 0.0), 0.142 + rib, 0.12 + uNeck * 0.5, 0.02), 4.0));
  r = near(r, vec2(tube(b - vec3(0.0, -0.096, 0.0), 0.212, 0.0165, 0.015), 5.0));

  // Body: a tapered egg cut flat, one seam.
  vec3 q = b; q.z *= 1.12;
  float yy = (q.y + 0.60) / (q.y > -0.60 ? 0.545 : 0.47);
  float body = (length(q.xz) - 0.392 * pow(max(1.0 - pow(abs(yy), 2.4), 0.0001), 0.4167)) * 0.74;
  body = smax(body, b.y + 0.118, 0.05);
  body = smax(body, -(b.y + 0.93), 0.09);
  body += 0.007 * smoothstep(0.009, 0.004, abs(b.y + 0.735));
  float c = b.z > 0.0 ? rrect(b.xy - vec2(0.0, -0.375), vec2(0.122, 0.034), 0.034) : 1.0;
  r = near(r, vec2(smax(body, -(c - 0.007), 0.007), 1.0));
  r = near(r, vec2(max(body + 0.007, c), 6.0));
  r = near(r, vec2(tube(b - vec3(0.0, -0.955, 0.0), 0.268, 0.062, 0.02), 4.0));

  // Arms: raised sideways, then swung about the shoulder.
  float s = b.x < 0.0 ? -1.0 : 1.0;
  vec3 a = vec3(abs(b.x), b.yz) - vec3(0.380, -0.300, 0.0);
  vec2 t = s < 0.0 ? uArms.xz : uArms.yw;
  float cs = cos(t.x), sn = sin(t.x);
  a.xy = mat2(cs, -sn, sn, cs) * a.xy;
  cs = cos(t.y); sn = sin(t.y);
  a.yz = mat2(cs, sn, -sn, cs) * a.yz;
  r = near(r, vec2(disc(a, 0.040, 0.050, 0.01), 4.0));
  a.z *= 0.92;
  float arm = capsule(a, vec3(0.040, 0.0, 0.0), vec3(0.092, -0.355, 0.035), 0.068, 0.058);
  arm += 0.005 * smoothstep(0.008, 0.004, abs(a.y + 0.245));
  r = near(r, vec2(arm, 1.0));
  return r;
}
vec3 normal(vec3 p) {
  // A loop, so the field is compiled once here and not four times.
  vec3 n = vec3(0.0);
  for (int i = min(int(uRes.x), 0); i < 4; i++) {
    vec3 e = 0.5773 * (2.0 * vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) - 1.0);
    n += e * field(p + e * 0.0024).x;
  }
  return normalize(n);
}

float win(vec2 p, vec2 b, float s) { vec2 d = abs(p) - b; return 1.0 - smoothstep(-s, s, max(d.x, d.y)); }
/** The studio. blur 0 for glass, 1 for the satin shell. */
vec3 studio(vec3 d, float blur) {
  float up = d.y * 0.5 + 0.5;
  vec3 day = mix(vec3(0.44, 0.46, 0.49), vec3(0.98, 0.99, 1.0), smoothstep(0.12, 0.85, up));
  vec3 night = mix(vec3(0.02, 0.022, 0.028), vec3(0.16, 0.18, 0.22), smoothstep(0.15, 0.95, up));
  vec3 c = mix(day, night, uDark);
  float k = mix(0.03, 0.42, blur);
  if (d.z > -0.2) {
    float z = max(d.z, 0.12);
    c += win(d.xy / z - vec2(-0.95, 1.15), vec2(0.46, 0.34), k) * mix(2.4, 1.0, blur) * mix(1.0, 0.8, uDark);
    c += win(d.xy / z - vec2(1.85, 0.35), vec2(0.13, 0.95), k) * mix(1.5, 0.5, blur);
  }
  // Rim lights behind it, stronger in the dark.
  c += smoothstep(0.55, 1.0, abs(d.x)) * smoothstep(0.3, -0.6, d.z) * mix(0.25, 1.9, uDark) * vec3(0.92, 0.96, 1.0);
  return c;
}

float occlusion(vec3 p, vec3 n) {
  float a = 0.0, w = 1.0;
  for (int i = 1; i <= 5; i++) { float d = 0.035 * float(i) * float(i) * 0.6 + 0.012; a += w * max(d - min(field(p + n * d).x, p.y + n.y * d - GROUND), 0.0); w *= 0.62; }
  return clamp(1.0 - 1.9 * a, 0.0, 1.0);
}
float shadow(vec3 p, vec3 l) {
  float s = 1.0, t = 0.03;
  for (int i = 0; i < 18; i++) { float d = field(p + l * t).x; s = min(s, 0.5 + 0.5 * d / (0.11 * t)); if (s < 0.0) break; t += clamp(d, 0.03, 0.2); if (t > 2.4) break; }
  s = max(s, 0.0); return s * s * (3.0 - 2.0 * s);
}

/** One eye on the display under the glass (s: -1 left, 1 right). Signed distance. */
float eye(vec2 q, float s) {
  vec2 own = s < 0.0 ? uLids.xz : uLids.yw;
  vec2 l = (q - vec2(s * 0.172, 0.002) - uGaze) * vec2(s, 1.0) / own.y;
  // Concern: outer ends lower, never the angry slant (a slit leans the other way than a tall eye).
  float a = 0.30 * uWorry * mix(-1.0, 1.0, smoothstep(0.2, 0.8, own.x)); l = mat2(cos(a), -sin(a), sin(a), cos(a)) * l;
  float open = clamp(own.x, 0.0, 1.2);
  vec2 b = vec2(mix(0.072, 0.058, open), max(0.0125, 0.104 * open));
  float d = rrect(l, b, min(b.x, b.y));
  // Smile: it folds into an arch.
  vec2 k = l + vec2(0.0, 0.045);
  float arch = k.y > 0.0 ? abs(length(k) - 0.078) - 0.024 : length(vec2(abs(k.x) - 0.078, k.y)) - 0.024;
  return mix(d, arch, smoothstep(0.0, 1.0, uSmile)) * own.y;
}

vec3 shade(vec3 ro, vec3 rd, float t, float mat) {
  vec3 p = ro + rd * t, n = normal(p), v = -rd, w = reflect(rd, n);
  float nv = max(dot(n, v), 0.0);
  float fr = pow(1.0 - nv, 5.0);
  float ao = occlusion(p, n);
  vec3 key = normalize(vec3(-0.62, 0.92, 0.78));
  float lit = max(dot(n, key) * 0.86 + 0.14, 0.0);
  if (lit > 0.0) lit *= shadow(p + n * 0.006, key);
  // The collar lights what is around it.
  vec3 pb = toBody(p);
  vec3 toC = pb - vec3(0.0, -0.09, 0.0);
  float ring = length(vec2(length(toC.xz) - 0.21, toC.y));
  vec3 spill = uLight * exp(-ring * 12.0) * mix(0.42, 1.1, uDark);
  vec3 sky = mix(mix(vec3(0.33, 0.35, 0.39), vec3(0.60, 0.62, 0.65), n.y * 0.5 + 0.5), mix(vec3(0.035, 0.04, 0.05), vec3(0.12, 0.135, 0.165), n.y * 0.5 + 0.5), uDark);
  vec3 sun = mix(vec3(0.47, 0.46, 0.44), vec3(0.40, 0.405, 0.43), uDark);

  if (mat < 1.5) {
    vec3 base = vec3(0.90, 0.905, 0.91);
    // The cut around the visor and the chest is a dark seam, not a mirror.
    vec3 hs = toHead(pb);
    float lip = hs.z > 0.0 && pb.y > 0.0 ? smoothstep(0.030, 0.012, visorMask(hs)) : 0.0;
    base *= 1.0 - 0.72 * lip;
    lit *= 1.0 - 0.8 * lip;
    float up = smoothstep(0.35, 0.95, n.y);
    float grime = uDust * up * (0.35 + 0.65 * noise(pb * 26.0)) * (0.55 + 0.45 * noise(pb * 5.0));
    base = mix(base, vec3(0.56, 0.52, 0.46), clamp(grime * 0.8, 0.0, 0.75));
    vec3 c = base * (sky * ao + sun * lit);
    c += studio(w, 1.0) * (0.035 + mix(0.45, 0.8, uDark) * fr) * ao * (1.0 - 0.8 * grime) * (1.0 - lip);
    c += pow(max(dot(normalize(key + v), n), 0.0), 70.0) * 0.16 * lit * (1.0 - grime);
    // Wrap light on the far side keeps the edge readable on white.
    c *= 1.0 - (1.0 - uDark) * 0.16 * pow(1.0 - nv, 2.5);
    c += spill * (0.5 + 0.5 * ao);
    return c;
  }
  if (mat < 2.5) {
    vec3 h = toHead(pb), hd = uHead * (uBody * rd);
    vec3 c = vec3(0.012, 0.014, 0.018);
    // The display sits a few millimetres behind the glass.
    vec2 q = h.xy + hd.xy / max(-hd.z, 0.3) * 0.028;
    float dl = eye(q, -1.0), dr = eye(q, 1.0), d = min(dl, dr);
    float px = 2.2 / (uZoom * min(uRes.x, uRes.y));
    float on = smoothstep(px, -px, d);
    float core = smoothstep(0.0, -0.05, d);
    vec3 e = mix(uEyes * 1.25, vec3(1.35), 0.35 + 0.5 * core);
    c = mix(c, e, on);
    c += uEyes * ((exp(-max(dl, 0.0) * 26.0) + exp(-max(dr, 0.0) * 26.0)) * 0.34 + (exp(-max(dl, 0.0) * 8.0) + exp(-max(dr, 0.0) * 8.0)) * 0.08) * (1.0 - on) * (0.35 + 0.65 * min(max(uLids.x, uLids.y), 1.0));
    if (uScreen > 0.01) c += uScreen * vec3(0.10, 0.20, 0.42) * (0.55 + 0.45 * noise(vec3(uTime * 2.0, 3.0, q.x * 2.0))) * smoothstep(-0.28, 0.25, -q.y) * 0.6;
    vec3 refl = studio(w, 0.06);
    c += max(refl - mix(0.50, 0.05, uDark), 0.0) * (0.045 + 0.75 * fr) * mix(1.0, 0.55, on) * smoothstep(0.004, -0.018, visorMask(h));
    c += vec3(0.03) * smoothstep(0.0, 0.6, w.y);
    return c;
  }
  if (mat < 3.5) {
    vec3 metal = uTrim > 3.5 ? vec3(0.93, 0.72, 0.45) : uTrim > 2.5 ? vec3(0.80, 0.82, 0.85) : uTrim > 1.5 ? vec3(0.27, 0.29, 0.32) : vec3(0.90, 0.905, 0.91);
    return metal * (studio(w, 0.45) * 0.72 * ao + sun * lit * 0.35 + sky * 0.16) + spill * 0.3;
  }
  if (mat < 4.5) return vec3(0.055, 0.058, 0.065) * (sky * ao * 1.1 + sun * lit * 1.2) + studio(w, 1.0) * (0.012 + 0.10 * fr) * ao + spill * 0.35;
  if (mat < 5.5) return mix(uLight * 1.5, vec3(1.2), 0.06 + 0.16 * nv);
  // Chest glass: one small light per update waiting.
  vec2 q = pb.xy - vec2(0.0, -0.375);
  vec3 c = vec3(0.014, 0.016, 0.02);
  for (int i = 0; i < 5; i++) {
    float on = clamp(uLeds - float(i), 0.0, 1.0);
    float d = length(q - vec2((float(i) - 2.0) * 0.040, 0.0));
    c += mix(vec3(0.05), uEyes * 1.5, on) * smoothstep(0.0125, 0.0095, d);
    c += uEyes * on * exp(-d * 70.0) * 0.4;
  }
  return c + studio(w, 0.1) * (0.03 + 0.5 * fr);
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / min(uRes.x, uRes.y) / uZoom;
  vec3 at = uLook;
  vec3 ro = at + vec3(0.0, 0.52, 7.0);
  vec3 f = normalize(at - ro), r = normalize(cross(f, vec3(0, 1, 0))), u = cross(r, f);
  vec4 acc = vec4(0.0);
  for (int s = 0; s < 2; s++) {
    vec2 j = (s == 0 ? vec2(0.27, -0.27) : vec2(-0.27, 0.27)) * 2.0 / min(uRes.x, uRes.y) / uZoom;
    vec3 rd = normalize(f * 5.6 + r * (uv.x + j.x) + u * (uv.y + j.y));
    float t = 5.6, mat = 0.0; vec2 d;
    // A slab around it: most of the picture never marches.
    if (abs(uv.x) < 1.0) for (int i = 0; i < 72; i++) {
      d = field(ro + rd * t);
      if (d.x < 0.0009) { mat = d.y; break; }
      t += d.x * 0.92;
      if (t > 8.4) break;
    }
    vec4 c = vec4(0.0);
    if (mat > 0.0) {
      vec3 col = shade(ro, rd, t, mat);
      col = 1.0 - exp(-col * 1.62);
      col = pow(clamp(col / (1.0 - exp(-1.62)), 0.0, 1.0), vec3(1.10));
      c = vec4(col, 1.0);
    } else if (rd.y < 0.0 && uShadow > 0.0) {
      // The ground is the page: only the shadow and the collar's glow.
      vec3 p = ro + rd * ((GROUND - ro.y) / rd.y);
      vec2 k = p.xz - vec2(0.16, -0.12);
      float a = exp(-dot(p.xz, p.xz) * 13.0) * 0.55 + exp(-dot(p.xz, p.xz) * 5.5) * 0.18 + exp(-dot(k * vec2(1.0, 1.2), k * vec2(1.0, 1.2)) * 3.4) * 0.16;
      // Off the ground, the shadow lets go and softens.
      a = clamp(a * mix(1.0, 1.3, uDark), 0.0, 0.75) * uShadow / (1.0 + uHop * 9.0);
      c = vec4(mix(vec3(0.07, 0.09, 0.13), vec3(0.0), uDark) * a, a);
    }
    acc += c * 0.5;
  }
  o = acc;
}`;

const NAMES = ['uRes', 'uGaze', 'uTime', 'uSmile', 'uWorry', 'uDust', 'uLeds', 'uTrim', 'uScreen', 'uDark', 'uShadow', 'uZoom', 'uHop', 'uNeck', 'uArms', 'uLids', 'uLight', 'uEyes', 'uLook', 'uHead', 'uBody'] as const;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** World to part: the inverse of Ry(yaw) · Rx(pitch) · Rz(roll), column-major. */
function turned(yaw: number, pitch: number, roll: number) {
  const [cy, sy, cx, sx, cz, sz] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  return [
    cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx,
    cx * sz, cx * cz, -sx,
    -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx,
  ];
}

export class RobotEngine {
  private gl: WebGL2RenderingContext;
  private u = {} as Record<(typeof NAMES)[number], WebGLUniformLocation | null>;
  private now: RobotTraits;
  private goal: RobotTraits;
  /** Its joints and moods (motion.ts). */
  readonly rig = new Rig();
  private last = 0;
  private drawn = 0;
  private frame = 0;
  private running = false;
  private ready = false;
  private gone = false;
  /** Frames per second at rest, and while it moves. */
  fps: [number, number] = [30, 60];
  /** Every two seconds: the page's average frame, in ms. */
  onPace?: (ms: number) => void;
  private pace = { from: 0, n: 0 };

  constructor(canvas: HTMLCanvasElement, traits: RobotTraits, private opt: { shadow?: boolean; zoom?: number; still?: boolean; onReady?: () => void; onFail?: (why: string) => void } = {}) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: !!opt.still, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL2 indisponible');
    this.gl = gl;
    this.now = { ...traits, light: [...traits.light] };
    this.goal = traits;
    const make = (type: number, src: string) => {
      const x = gl.createShader(type)!;
      gl.shaderSource(x, src);
      gl.compileShader(x);
      return x;
    };
    const prog = gl.createProgram()!;
    const frag = make(gl.FRAGMENT_SHADER, FRAG);
    gl.attachShader(prog, make(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, frag);
    gl.linkProgram(prog);
    // Compiling takes a moment on some drivers: off the main thread where the
    // browser can, and nothing is asked of the program until it is done.
    const later = gl.getExtension('KHR_parallel_shader_compile');
    const finish = () => {
      if (this.gone) return;
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const why = gl.getShaderInfoLog(frag) || gl.getProgramInfoLog(prog) || 'shader';
        if (opt.onFail) return opt.onFail(why);
        throw new Error(why);
      }
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const n of NAMES) this.u[n] = gl.getUniformLocation(prog, n);
      this.ready = true;
      this.draw();
      opt.onReady?.();
    };
    const wait = () => {
      if (this.gone) return;
      if (gl.getProgramParameter(prog, later!.COMPLETION_STATUS_KHR)) finish();
      else window.setTimeout(wait, 40);
    };
    if (later && opt.onReady) wait();
    else finish();
  }

  set(traits: RobotTraits) {
    const before = this.goal;
    this.goal = traits;
    if (this.running) this.rig.react(before, traits);
    else {
      this.now = { ...traits, light: [...traits.light] };
      this.draw();
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.pace = { from: 0, n: 0 };
    const loop = (t: number) => {
      if (!this.running) return;
      this.frame = requestAnimationFrame(loop);
      if (!this.ready) return;
      const { pace } = this;
      if (!pace.from || t - this.last > 500) this.pace = { from: t, n: 0 };
      else if ((pace.n += 1) && t - pace.from > 2000) {
        this.onPace?.((t - pace.from) / pace.n);
        this.pace = { from: t, n: 0 };
      }
      if (t - this.drawn < 1000 / this.fps[this.rig.lively ? 1 : 0] - 3) return;
      this.drawn = t;
      this.step(Math.min(0.1, Math.max(0, t - this.last) / 1000));
      this.last = t;
      this.draw();
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  step(dt: number) {
    const k = 1 - Math.exp(-dt * 2.6);
    const a = this.now;
    const b = this.goal;
    a.light = a.light.map((v, i) => v + (b.light[i] - v) * k) as RobotTraits['light'];
    for (const key of ['open', 'smile', 'worry', 'droop', 'dust', 'pace', 'screen', 'dark'] as const) a[key] += (b[key] - a[key]) * k;
    a.leds += Math.sign(b.leds - a.leds) * Math.min(Math.abs(b.leds - a.leds), dt * 2);
    a.trim = b.trim;
    this.rig.step(dt, a);
  }

  draw() {
    if (!this.ready) return;
    const { gl, u, now: n, rig } = this;
    const { pose: q, eye } = rig;
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    const t = rig.time * n.pace;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(u.uRes, w, h);
    // The eyes lead: what is left once the head has turned.
    gl.uniform2f(u.uGaze, clamp(eye.x * 0.05 + (eye.x - q.lookX) * 0.06, -0.09, 0.09), clamp(eye.y * 0.03 + (eye.y - q.lookY) * 0.04, -0.055, 0.055));
    gl.uniform1f(u.uTime, t);
    gl.uniform1f(u.uSmile, clamp(q.smile, 0, 1));
    gl.uniform1f(u.uWorry, clamp(q.worry, 0, 1) * (1 - clamp(q.smile, 0, 1)));
    gl.uniform1f(u.uDust, n.dust);
    gl.uniform1f(u.uLeds, n.leds);
    gl.uniform1f(u.uTrim, n.trim);
    gl.uniform1f(u.uScreen, n.screen);
    gl.uniform1f(u.uDark, n.dark);
    gl.uniform1f(u.uShadow, this.opt.shadow === false ? 0 : 1);
    gl.uniform1f(u.uZoom, this.opt.zoom ?? 1);
    gl.uniform1f(u.uHop, rig.hop);
    gl.uniform1f(u.uNeck, q.neck);
    gl.uniform4f(u.uArms, q.armL, q.armR, q.swingL, q.swingR);
    gl.uniform4f(u.uLids, n.open * q.lidL * rig.blink, n.open * q.lidR * rig.blink, q.sizeL, q.sizeR);
    const beat = 0.92 + 0.08 * Math.sin(t * 1.4);
    gl.uniform3f(u.uLight, n.light[0] * beat, n.light[1] * beat, n.light[2] * beat);
    gl.uniform3f(u.uEyes, ...EYES);
    gl.uniform3f(u.uLook, 0, -0.045, 0);
    gl.uniformMatrix3fv(u.uBody, false, turned(q.turn, q.bow, q.lean));
    gl.uniformMatrix3fv(u.uHead, false, turned(q.lookX * 0.5, -q.lookY * 0.27, q.roll));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    this.stop();
    this.gone = true;
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

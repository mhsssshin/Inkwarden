// Shared GLSL for the baked art: noise, 2D shapes and an ink-wash shader.
// Sprites are painted in logical game units (1 unit = 1 px of the 1280x720 stage),
// y pointing down, and baked at a higher pixel density by bake.mjs.

export const HEAD = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
uniform vec2 RES;      // output size in pixels
uniform vec4 BOX;      // logical box: x0, y0, x1, y1
uniform float F;       // frame index (line boil)
uniform float V;       // variant
out vec4 OUT;
`;

export const LIB = /* glsl */ `
const float PI = 3.14159265;
// integer hash: float hashes turn blocky on some mobile GPUs
float h1(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p)) + 32768);
  uint h = q.x * 1597334677u ^ q.y * 3812015801u;
  h = (h ^ (h >> 16)) * 2246822519u;
  h ^= h >> 13;
  return float(h & 0xffffffu) / 16777215.0;
}
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { s += a * vn(p); p = m * p + 7.3; a *= 0.5; }
  return s;
}
float fbm3(vec2 p) {
  float s = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 3; i++) { s += a * vn(p); p = m * p + 3.1; a *= 0.5; }
  return s / 0.875;
}
// fibres: stretched noise along a direction
float fibre(vec2 p, float ang, float k) {
  vec2 d = vec2(cos(ang), sin(ang));
  vec2 q = vec2(dot(p, d), dot(p, vec2(-d.y, d.x)));
  return vn(vec2(q.x * k * 0.08, q.y * k));
}

float sdCircle(vec2 p, float r) { return length(p) - r; }
float sdEllipse(vec2 p, vec2 r) { float k = length(p / r); return (k - 1.0) * min(r.x, r.y); }
float sdBox(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
// segment with a radius that runs from ra to rb
float sdTaper(vec2 p, vec2 a, vec2 b, float ra, float rb) {
  vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h);
}
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x + s * p.y, -s * p.x + c * p.y); }
// quadratic curve as a chain of tapered segments
float sdCurve(vec2 p, vec2 a, vec2 c, vec2 b, float ra, float rb) {
  float d = 1e9; vec2 prev = a;
  for (int i = 1; i <= 8; i++) {
    float t = float(i) / 8.0;
    vec2 q = mix(mix(a, c, t), mix(c, b, t), t);
    d = min(d, sdTaper(p, prev, q, mix(ra, rb, (t - 0.125)), mix(ra, rb, t)));
    prev = q;
  }
  return d;
}

// straight-alpha "over"
vec4 over(vec4 b, vec4 t) {
  float a = t.a + b.a * (1.0 - t.a);
  if (a < 1e-5) return vec4(0.0);
  return vec4((t.rgb * t.a + b.rgb * b.a * (1.0 - t.a)) / a, a);
}

const vec3 SUMI = vec3(0.071, 0.062, 0.058);
const vec3 LIGHT = normalize(vec3(-0.5, -0.75, 0.62));

/**
 * Sumi-e ink body. d = signed distance (units, negative inside), g = its gradient,
 * R = how deep the body reads as a volume, seed decorrelates the noise.
 * Wet edges pool darker, the middle washes lighter, the outside bleeds into the fibres,
 * and a soft gloss shows the ink is still wet.
 */
vec4 wash(vec2 p, float d, vec2 g, vec3 col, float R, float seed, float gloss) {
  float t = F * 1.9;
  vec2 q = p + seed * 17.0;
  float e1 = fbm3(q * 0.11 + vec2(t, -t * 0.6)) - 0.5;
  float e2 = vn(q * 0.9 + t * 4.0) - 0.5;
  float dd = d + e1 * 1.8 + e2 * 0.5;
  float cov = smoothstep(0.45, -0.45, dd);
  // soft bloom where the wet ink wicked into the paper, with a few fibre runs
  float fib = fbm3(rot(q, 0.6) * vec2(1.4, 0.3) + t);
  float halo = exp(-max(dd, 0.0) / 1.1) * (0.16 + 0.22 * smoothstep(0.55, 0.85, fib));
  float inside = max(-dd, 0.0);
  float pool = exp(-inside / 1.4);
  float h = clamp(inside / R, 0.0, 1.0);
  // layered wash: lighter, mottled middle that darkens toward the pooled rim
  float tone = fbm(q * 0.07 - t * 0.4);
  float lift = h * smoothstep(0.3, 0.75, tone) * (1.0 - pool);
  vec3 c = mix(col, col * 0.2 + vec3(0.25, 0.23, 0.22), lift * 0.75);
  c *= 0.9 + 0.16 * vn(q * 2.8);
  vec2 gn = length(g) > 1e-4 ? normalize(g) : vec2(0.0);
  float slope = 2.2 * pow(1.0 - h, 1.4);
  vec3 n = normalize(vec3(gn * slope, 1.0));
  float spec = pow(max(dot(reflect(-LIGHT, n), vec3(0, 0, 1)), 0.0), 34.0) * gloss * smoothstep(0.05, 0.35, h);
  float sheen = pow(max(dot(reflect(-LIGHT, n), vec3(0, 0, 1)), 0.0), 6.0) * gloss * 0.18;
  c = mix(c, vec3(0.96, 0.94, 0.9), clamp(spec + sheen, 0.0, 1.0));
  float a = max(cov * (0.95 + 0.05 * pool), halo * (1.0 - cov));
  return vec4(c, a);
}
#define GRAD(S, p) (vec2(S(p + vec2(0.3, 0.0)) - S(p - vec2(0.3, 0.0)), S(p + vec2(0.0, 0.3)) - S(p - vec2(0.0, 0.3))) / 0.6)

// a glowing ember eye
vec4 eye(vec2 p, vec2 c, float r) {
  float d = length(p - c);
  float core = smoothstep(r, r * 0.7, d);
  float hot = smoothstep(r * 0.55, 0.0, length(p - c + vec2(r * 0.25, r * 0.25)));
  vec3 col = mix(vec3(0.78, 0.07, 0.04), vec3(1.0, 0.55, 0.25), smoothstep(r, 0.0, d));
  col = mix(col, vec3(1.0, 0.95, 0.8), hot);
  float glow = exp(-max(d - r, 0.0) / (r * 0.5)) * 0.45;
  return vec4(mix(vec3(0.9, 0.15, 0.05), col, core), max(core, glow * (1.0 - core)));
}

// beaten gold leaf: warm metal with crinkles and sparkle
vec3 goldLeaf(vec2 p, float shade) {
  float cr = fbm(p * 0.35);
  float sp = pow(vn(p * 3.1), 14.0);
  vec3 c = mix(vec3(0.55, 0.32, 0.06), vec3(0.98, 0.78, 0.32), clamp(shade * 0.7 + cr * 0.6, 0.0, 1.0));
  return c + sp * vec3(0.6, 0.5, 0.3);
}
`;

/** wraps a sprite body into a full fragment shader with 2x2 supersampling */
export function shader(body) {
  return (
    HEAD +
    LIB +
    body +
    /* glsl */ `
void main() {
  vec4 acc = vec4(0.0);
  vec2 px = gl_FragCoord.xy;
  px.y = RES.y - px.y;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i == 1 || i == 3 ? 0.75 : 0.25, i >= 2 ? 0.75 : 0.25) - 0.5;
    vec2 uv = (px + o) / RES;
    vec2 p = mix(BOX.xy, BOX.zw, uv);
    vec4 c = sprite(p);
    acc += vec4(c.rgb * c.a, c.a);
  }
  acc /= 4.0;
  OUT = acc.a > 1e-5 ? vec4(acc.rgb / acc.a, acc.a) : vec4(0.0);
}`
  );
}

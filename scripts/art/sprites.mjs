// Every baked image: GLSL bodies defining `vec4 sprite(vec2 p)` in logical units.
// SPRITES go into one atlas (sprites.webp); SHEETS are full images of their own.
// Creatures face +x (the game rotates them toward where they are heading).

const B = (glsl) => glsl; // tag for readability

// ------------------------------------------------------------------ enemies
const wisp = B(`
float S(vec2 p) {
  float k = smoothstep(-2.0, -28.0, p.x);
  vec2 q = vec2(p.x, p.y - sin(p.x * 0.24 + F * 1.57) * 3.0 * k);
  float head = sdEllipse(p - vec2(1.0, 0.0), vec2(11.0, 9.5));
  float tail = sdTaper(q, vec2(-3.0, 0.0), vec2(-29.0, 0.0), 7.5, 0.7);
  return smin(head, tail, 4.0);
}
vec4 sprite(vec2 p) {
  vec4 c = wash(p, S(p), GRAD(S, p), SUMI, 9.0, 1.3, 0.8);
  c = over(c, eye(p, vec2(5.5, -3.8), 2.3));
  return over(c, eye(p, vec2(5.5, 3.8), 2.3));
}`);

const spitter = B(`
float S(vec2 p) {
  float b = sdCircle(p, 15.5) + (fbm3(p * 0.15 + 3.0) - 0.5) * 2.0;
  for (int i = 0; i < 5; i++) {
    float a = PI + float(i - 2) * 0.5;
    vec2 d = vec2(cos(a), sin(a));
    vec2 tip = d * (27.0 + (i == 2 ? 3.0 : 0.0)) + vec2(-d.y, d.x) * sin(F * 1.57 + float(i)) * 1.6;
    b = smin(b, sdTaper(p, d * 11.0, tip, 4.6, 0.6), 3.0);
  }
  return b;
}
vec4 sprite(vec2 p) {
  vec4 c = wash(p, S(p), GRAD(S, p), SUMI, 13.0, 2.1, 0.8);
  float m = sdEllipse(p - vec2(11.0, 0.0), vec2(4.2, 3.6));
  c = over(c, vec4(mix(vec3(0.42, 0.05, 0.03), vec3(0.2, 0.02, 0.02), smoothstep(-3.0, 0.0, m)), smoothstep(0.6, -0.6, m)));
  c = over(c, eye(p, vec2(3.5, -7.5), 2.7));
  return over(c, eye(p, vec2(3.5, 7.5), 2.7));
}`);

const lancer = B(`
float S(vec2 p) {
  float w = sin(F * 1.57) * 1.5;
  float body = sdEllipse(p - vec2(3.0, 0.0), vec2(22.0, 9.0));
  float nose = sdTaper(p, vec2(8.0, 0.0), vec2(32.0, 0.0), 6.5, 0.3);
  float f1 = sdTaper(p, vec2(-12.0, 0.0), vec2(-22.0, -9.5 + w), 4.6, 0.9);
  float f2 = sdTaper(p, vec2(-12.0, 0.0), vec2(-22.0, 9.5 + w), 4.6, 0.9);
  float fin1 = sdTaper(p, vec2(2.0, -6.0), vec2(-8.0, -14.0 - w * 0.5), 2.8, 0.5);
  float fin2 = sdTaper(p, vec2(2.0, 6.0), vec2(-8.0, 14.0 - w * 0.5), 2.8, 0.5);
  return smin(smin(smin(body, nose, 4.0), min(f1, f2), 3.0), min(fin1, fin2), 2.0);
}
vec4 sprite(vec2 p) {
  vec4 c = wash(p, S(p), GRAD(S, p), SUMI, 8.0, 3.7, 0.9);
  c = over(c, eye(p, vec2(9.0, -3.6), 2.4));
  return over(c, eye(p, vec2(9.0, 3.6), 2.4));
}`);

const weaver = B(`
float S(vec2 p) {
  float b = sdCircle(p, 17.5) + (fbm3(p * 0.12 + 9.0) - 0.5) * 2.5;
  for (int i = 0; i < 6; i++) {
    float a = float(i) / 6.0 * 2.0 * PI + 0.52 + sin(F * 1.57 + float(i) * 1.3) * 0.16;
    vec2 d = vec2(cos(a), sin(a)), n = vec2(-d.y, d.x);
    vec2 A = d * 13.0, C = d * 29.0 + n * 9.0, E = d * 43.0 + n * 5.0 * sin(F * 1.57 + float(i));
    b = smin(b, sdCurve(p, A, C, E, 3.4, 0.6), 2.5);
  }
  return b;
}
vec4 sprite(vec2 p) {
  vec4 c = wash(p, S(p), GRAD(S, p), SUMI, 15.0, 4.2, 0.7);
  // gold-leaf web mark on the back
  float r = length(p);
  float web = abs(r - 9.0) - 0.7;
  web = min(web, abs(r - 4.5) - 0.5);
  float ang = atan(p.y, p.x);
  web = min(web, max(abs(sin(ang * 3.0)) * r - 0.6, r - 10.0));
  c = over(c, vec4(goldLeaf(p * 3.0, 0.6), smoothstep(0.5, -0.4, web) * 0.75 * smoothstep(13.0, 9.0, r)));
  c = over(c, eye(p, vec2(12.0, -5.0), 2.4));
  c = over(c, eye(p, vec2(12.0, 5.0), 2.4));
  return over(c, eye(p, vec2(15.5, 0.0), 1.9));
}`);

const nullifier = B(`
float S(vec2 p) {
  float a = atan(p.y, p.x);
  float r = 18.5 + 1.6 * cos(a * 8.0 + F * 0.4) + (fbm3(p * 0.2 + 5.0) - 0.5) * 1.6;
  return length(p) - r;
}
vec4 sprite(vec2 p) {
  vec4 c = wash(p, S(p), GRAD(S, p), SUMI, 16.0, 5.1, 0.85);
  // carved rings that read as paper showing through
  float r = length(p);
  float g = min(abs(r - 7.0), abs(r - 13.0)) - 0.9;
  g = min(g, max(abs(p.y) - 0.9, abs(p.x) - 13.0));
  g += (vn(p * 1.4) - 0.5) * 0.8;
  c = over(c, vec4(vec3(0.93, 0.88, 0.78), smoothstep(0.5, -0.5, g) * 0.55 * smoothstep(17.0, 14.0, r)));
  return over(c, eye(p, vec2(0.0), 3.6));
}`);

const mirror = B(`
float S(vec2 p) {
  float w = sin(F * 1.57) * 1.2;
  float b = sdEllipse(p, vec2(17.0, 15.0)) + (fbm3(p * 0.14 + 1.0) - 0.5) * 2.0;
  float h1 = sdCurve(p, vec2(-4.0, -11.0), vec2(-14.0, -22.0), vec2(-26.0, -18.0 + w), 3.8, 0.5);
  float h2 = sdCurve(p, vec2(-4.0, 11.0), vec2(-14.0, 22.0), vec2(-26.0, 18.0 + w), 3.8, 0.5);
  return smin(b, min(h1, h2), 3.0);
}
vec4 sprite(vec2 p) {
  vec4 c = wash(p, S(p), GRAD(S, p), SUMI, 13.0, 6.3, 0.85);
  c = over(c, eye(p, vec2(6.0, -6.0), 2.6));
  return over(c, eye(p, vec2(6.0, 6.0), 2.6));
}`);


// ------------------------------------------------------------------ bosses
const serpentHead = B(`
float S(vec2 p) {
  float w = sin(F * 1.57) * 1.5;
  float head = sdEllipse(p - vec2(8.0, 0.0), vec2(36.0, 24.0));
  float snout = sdTaper(p, vec2(16.0, 0.0), vec2(48.0, 0.0), 17.0, 5.0);
  float h1 = sdCurve(p, vec2(-4.0, -17.0), vec2(-22.0, -40.0), vec2(-44.0, -35.0 + w), 6.0, 0.8);
  float h2 = sdCurve(p, vec2(-4.0, 17.0), vec2(-22.0, 40.0), vec2(-44.0, 35.0 - w), 6.0, 0.8);
  float b = smin(head, snout, 8.0) + (fbm3(p * 0.06 + 2.0) - 0.5) * 3.0;
  return smin(b, min(h1, h2), 5.0);
}
vec4 sprite(vec2 p) {
  vec4 c = wash(p, S(p), GRAD(S, p), SUMI, 22.0, 8.1, 1.0);
  // gold brow ridges
  for (int s = -1; s <= 1; s += 2) {
    float r = sdCurve(p, vec2(4.0, float(s) * 6.0), vec2(14.0, float(s) * 18.0), vec2(28.0, float(s) * 15.0), 1.4, 0.5);
    c = over(c, vec4(goldLeaf(p * 3.0, 0.8), smoothstep(0.5, -0.5, r) * 0.9));
  }
  float jaw = sdEllipse(p - vec2(38.0, 0.0), vec2(9.0, 4.0));
  c = over(c, vec4(vec3(0.35, 0.04, 0.03), smoothstep(0.6, -0.6, jaw)));
  c = over(c, eye(p, vec2(16.0, -11.0), 5.0));
  return over(c, eye(p, vec2(16.0, 11.0), 5.0));
}`);

const serpentSeg = B(`
float S(vec2 p) { return sdCircle(p, 21.0) + (fbm3(p * 0.09 + F * 0.7) - 0.5) * 3.5; }
vec4 sprite(vec2 p) {
  vec4 c = wash(p, S(p), GRAD(S, p), SUMI, 18.0, 9.0 + F, 0.9);
  // fine darker scales and one gold crescent along the back
  vec2 q = rot(p, 0.0);
  float sc = abs(fract(q.x / 7.0 + 0.5 * floor(q.y / 6.0)) - 0.5) * 7.0 + abs(fract(q.y / 6.0) - 0.5) * 3.0 - 2.4;
  c.rgb *= 1.0 - 0.18 * smoothstep(0.6, -0.4, sc) * smoothstep(19.0, 12.0, length(p));
  float r = length(p - vec2(2.0, 5.0));
  float cres = max(abs(r - 12.5) - 1.6 * (1.0 - smoothstep(0.3, 1.1, abs(atan(p.y - 5.0, p.x - 2.0) + PI * 0.5))), -1.0);
  c = over(c, vec4(goldLeaf(p * 3.0, 0.75), smoothstep(0.4, -0.4, cres) * 0.9));
  return c;
}`);

const mothWingU = B(`
float S(vec2 p) {
  float a = sdEllipse(rot(p - vec2(62.0, -44.0), -0.55), vec2(62.0, 34.0));
  float b = sdEllipse(rot(p - vec2(30.0, -16.0), -0.3), vec2(34.0, 18.0));
  float scallop = sin(atan(p.y + 44.0, p.x - 62.0) * 9.0) * 1.8;
  return smin(a + scallop * smoothstep(40.0, 60.0, length(p - vec2(62.0, -44.0))), b, 10.0);
}
vec4 sprite(vec2 p) {
  float d = S(p);
  vec4 c = wash(p, d, GRAD(S, p), SUMI, 30.0, 11.0, 0.6);
  // the wing pales toward its outer edge, like a second, thinner wash
  float edge = smoothstep(-26.0, -4.0, d);
  c.rgb = mix(c.rgb, vec3(0.36, 0.32, 0.3), edge * 0.55 * smoothstep(20.0, 80.0, p.x));
  // veins in gold leaf
  float v = 1e9;
  for (int i = 0; i < 4; i++) {
    float an = -0.25 - float(i) * 0.28;
    vec2 e = vec2(cos(an), sin(an)) * (95.0 - float(i) * 12.0);
    v = min(v, sdCurve(p, vec2(4.0, -2.0), e * 0.5 + vec2(0.0, 6.0), e, 1.2, 0.4));
  }
  c = over(c, vec4(goldLeaf(p * 2.0, 0.7), smoothstep(0.5, -0.5, v) * 0.8 * smoothstep(2.0, -6.0, d)));
  // ember eye spot
  float r = length(p - vec2(80.0, -42.0));
  vec3 ec = mix(vec3(1.0, 0.85, 0.35), vec3(0.85, 0.1, 0.05), smoothstep(4.0, 9.0, r));
  ec = mix(ec, SUMI, smoothstep(12.0, 14.0, r));
  c = over(c, vec4(ec, smoothstep(15.5, 14.0, r)));
  return c;
}`);

const mothWingL = B(`
float S(vec2 p) {
  float a = sdEllipse(rot(p - vec2(48.0, 40.0), 0.75), vec2(46.0, 26.0));
  float tail = sdCurve(p, vec2(60.0, 60.0), vec2(76.0, 80.0), vec2(70.0, 90.0), 9.0, 2.0);
  return smin(smin(a, tail, 8.0), sdEllipse(p - vec2(10.0, 8.0), vec2(16.0, 10.0)), 8.0);
}
vec4 sprite(vec2 p) {
  float d = S(p);
  vec4 c = wash(p, d, GRAD(S, p), SUMI, 24.0, 12.0, 0.6);
  c.rgb = mix(c.rgb, vec3(0.36, 0.32, 0.3), smoothstep(-20.0, -3.0, d) * 0.5 * smoothstep(15.0, 60.0, p.x));
  float v = min(sdCurve(p, vec2(4.0, 4.0), vec2(40.0, 20.0), vec2(66.0, 66.0), 1.1, 0.4), sdCurve(p, vec2(4.0, 6.0), vec2(26.0, 34.0), vec2(36.0, 66.0), 1.1, 0.4));
  c = over(c, vec4(goldLeaf(p * 2.0, 0.7), smoothstep(0.5, -0.5, v) * 0.75 * smoothstep(2.0, -6.0, d)));
  float r = length(p - vec2(52.0, 46.0));
  c = over(c, vec4(mix(vec3(0.95, 0.3, 0.1), vec3(0.75, 0.08, 0.05), smoothstep(2.0, 7.0, r)), smoothstep(8.5, 7.0, r)));
  return c;
}`);

const mothBody = B(`
float S(vec2 p) {
  float th = sdEllipse(p - vec2(0.0, 4.0), vec2(12.0, 32.0));
  float hd = sdCircle(p - vec2(0.0, -28.0), 12.0);
  float a1 = sdCurve(p, vec2(-5.0, -36.0), vec2(-16.0, -58.0), vec2(-30.0, -56.0), 1.8, 0.7);
  float a2 = sdCurve(p, vec2(5.0, -36.0), vec2(16.0, -58.0), vec2(30.0, -56.0), 1.8, 0.7);
  return min(smin(th, hd, 5.0), min(a1, a2));
}
vec4 sprite(vec2 p) {
  vec4 c = wash(p, S(p), GRAD(S, p), SUMI, 10.0, 13.0, 1.0);
  // banded abdomen
  float band = abs(fract((p.y + 2.0) / 9.0) - 0.5) * 9.0 - 0.8;
  c = over(c, vec4(goldLeaf(p * 3.0, 0.6), smoothstep(0.5, -0.5, band) * 0.6 * smoothstep(-0.5, -4.0, sdEllipse(p - vec2(0.0, 8.0), vec2(10.0, 26.0)))));
  c = over(c, eye(p, vec2(-5.0, -29.0), 3.6));
  return over(c, eye(p, vec2(5.0, -29.0), 3.6));
}`);

const eraser = B(`
vec4 sprite(vec2 p) {
  vec4 c = vec4(0.0);
  // contact shadow
  float sh = sdEllipse(p - vec2(0.0, 52.0), vec2(96.0, 9.0));
  c = over(c, vec4(vec3(0.25, 0.17, 0.1), smoothstep(6.0, -6.0, sh) * 0.3));
  float d = sdBox(p, vec2(92.0, 50.0), 22.0) + (fbm3(p * 0.05) - 0.5) * 1.5;
  float inside = smoothstep(0.6, -0.6, d);
  // soft rubber: lit from the top left, rounded edges, crumbs of grey where it has been erasing
  float e = clamp(-d / 16.0, 0.0, 1.0);
  vec2 g = vec2(sdBox(p + vec2(0.5, 0.0), vec2(92.0, 50.0), 22.0) - sdBox(p - vec2(0.5, 0.0), vec2(92.0, 50.0), 22.0), sdBox(p + vec2(0.0, 0.5), vec2(92.0, 50.0), 22.0) - sdBox(p - vec2(0.0, 0.5), vec2(92.0, 50.0), 22.0));
  vec3 n = normalize(vec3(-g * (1.0 - e) * 1.6, 1.0));
  float dif = 0.62 + 0.45 * dot(n, LIGHT);
  vec3 rub = vec3(0.94, 0.87, 0.76) * dif;
  rub *= 0.94 + 0.08 * fbm(p * 0.3);
  float smudge = smoothstep(18.0, 40.0, p.y) * (0.5 + 0.5 * fbm(p * 0.08));
  rub = mix(rub, vec3(0.46, 0.4, 0.36), smudge * 0.65);
  float spec = pow(max(dot(reflect(-LIGHT, n), vec3(0, 0, 1)), 0.0), 12.0) * 0.25;
  rub += spec;
  // ink outline
  float line = smoothstep(-3.2, -1.6, d) * inside;
  rub = mix(rub, SUMI, line * 0.9);
  c = over(c, vec4(rub, inside));
  // black paper sleeve with a gold rune
  float sl = max(abs(p.x) - 36.0, abs(p.y) - 51.0) + (vn(p * 0.7) - 0.5) * 0.8;
  float sli = smoothstep(0.5, -0.5, sl) * inside;
  vec3 sc = SUMI * (0.85 + 0.5 * smoothstep(-36.0, 36.0, -p.x) * 0.4) + vec3(0.06) * pow(1.0 - abs(p.x + 18.0) / 36.0, 8.0);
  c = over(c, vec4(sc, sli));
  float rune = abs(length(p - vec2(0.0, -8.0)) - 17.0) - 1.6;
  rune = min(rune, sdSeg(p, vec2(-14.0, 24.0), vec2(14.0, 24.0)) - 1.6);
  rune = min(rune, sdSeg(p, vec2(0.0, -28.0), vec2(0.0, 10.0)) - 1.6);
  rune = min(rune, sdSeg(p, vec2(-8.0, -12.0), vec2(8.0, -4.0)) - 1.2);
  c = over(c, vec4(goldLeaf(p * 2.0, 0.8), smoothstep(0.6, -0.6, rune) * sli));
  c = over(c, eye(p, vec2(-62.0, -14.0), 7.5));
  return over(c, eye(p, vec2(62.0, -14.0), 7.5));
}`);

// ------------------------------------------------------------------ lantern (V0 lit, V1 dim)
const lantern = B(`
vec4 cap(vec2 p, vec2 c, vec2 hs) {
  float d = sdBox(p - c, hs, 3.0);
  float nx = clamp((p.x - c.x) / hs.x, -1.0, 1.0);
  vec3 n = normalize(vec3(nx, -0.2, sqrt(max(0.0, 1.0 - nx * nx))));
  float spec = pow(max(dot(reflect(-LIGHT, n), vec3(0, 0, 1)), 0.0), 22.0);
  vec3 col = vec3(0.09, 0.05, 0.04) * (0.7 + 0.5 * max(dot(n, LIGHT), 0.0)) + spec * vec3(0.9, 0.8, 0.7);
  float band = abs(p.y - c.y - hs.y * 0.55) - 0.9;
  col = mix(col, goldLeaf(p * 4.0, 0.6 + 0.4 * n.z), smoothstep(0.5, -0.5, band));
  return vec4(col, smoothstep(0.6, -0.6, d));
}
vec4 sprite(vec2 p) {
  float lit = V < 0.5 ? 1.0 : 0.0;
  vec4 c = vec4(0.0);
  float cord = sdSeg(p, vec2(0.0, -62.0), vec2(0.0, -44.0)) - 1.1;
  c = over(c, vec4(vec3(0.16, 0.09, 0.05), smoothstep(0.5, -0.5, cord)));
  float hook = abs(length(p - vec2(0.0, -60.0)) - 2.8) - 0.9;
  c = over(c, vec4(goldLeaf(p * 4.0, 0.8), smoothstep(0.5, -0.5, hook)));
  // paper body lit from inside
  vec2 e = p / vec2(32.0, 35.0);
  float rr = dot(e, e);
  float z = sqrt(max(0.0, 1.0 - rr));
  float body = smoothstep(1.0, 0.965, rr);
  vec3 n = normalize(vec3(e.x, e.y, z * 0.9));
  float ey = e.y - 0.05 * (1.0 - e.x * e.x);
  float rib = smoothstep(0.075, 0.03, abs(fract(ey * 4.5 + 0.5) - 0.5));
  float lon = asin(clamp(e.x / max(sqrt(1.0 - ey * ey), 0.05), -1.0, 1.0));
  float seam = smoothstep(0.05, 0.0, abs(fract(lon / (PI / 7.0)) - 0.5) * 2.0 - 0.95) * 0.0 + smoothstep(0.92, 1.0, abs(sin(lon * 3.5))) * 0.35;
  float fib = fbm(p * 0.45) - 0.5;
  float tr = pow(z, 0.8);
  vec3 litC = mix(vec3(0.72, 0.16, 0.05), vec3(1.0, 0.56, 0.2), smoothstep(0.0, 0.6, tr));
  litC = mix(litC, vec3(1.0, 0.93, 0.72), smoothstep(0.6, 1.0, tr) * 0.85);
  vec3 dimC = mix(vec3(0.3, 0.07, 0.04), vec3(0.62, 0.2, 0.08), tr);
  vec3 pc = mix(dimC, litC, lit);
  pc *= 1.0 + fib * 0.16;
  pc *= 1.0 - rib * 0.62 - seam * 0.3;
  // the outside light still touches the paper a little
  pc += vec3(0.08, 0.05, 0.03) * max(dot(n, LIGHT), 0.0) * (1.0 - lit * 0.5);
  // painted ward character, backlit so it reads dark red-brown
  float g = 1e9;
  g = min(g, sdTaper(p, vec2(-1.0, -22.0), vec2(1.5, -17.0), 2.4, 1.2));
  g = min(g, sdTaper(p, vec2(-13.0, -13.0), vec2(13.0, -11.0), 2.2, 1.6));
  g = min(g, sdTaper(p, vec2(-13.0, -13.0), vec2(-15.0, -7.0), 1.8, 0.8));
  g = min(g, sdTaper(p, vec2(13.0, -11.0), vec2(11.0, -6.0), 1.8, 0.7));
  g = min(g, sdTaper(p, vec2(-14.0, 1.0), vec2(15.0, -1.0), 2.3, 1.4));
  g = min(g, sdTaper(p, vec2(5.0, -6.0), vec2(5.0, 18.0), 2.7, 1.4));
  g = min(g, sdTaper(p, vec2(5.0, 18.0), vec2(0.0, 15.0), 1.6, 0.6));
  g = min(g, sdTaper(p, vec2(-6.0, 5.0), vec2(-3.0, 9.0), 2.6, 1.0));
  g += (vn(p * 1.5) - 0.5) * 0.7;
  pc = mix(pc, mix(vec3(0.18, 0.04, 0.03), vec3(0.4, 0.08, 0.04), lit * tr), smoothstep(0.5, -0.5, g) * 0.9);
  // brushed ink outline
  float ol = smoothstep(0.86, 0.97, rr) * (0.75 + 0.25 * vn(p * 0.8));
  pc = mix(pc, SUMI, ol);
  c = over(c, vec4(pc, body));
  c = over(c, cap(p, vec2(0.0, -39.0), vec2(19.0, 5.0)));
  c = over(c, cap(p, vec2(0.0, 37.0), vec2(16.0, 4.5)));
  return c;
}`);

// ------------------------------------------------------------------ mana pylon (V0 idle, V1 linked)
const pylon = B(`
vec4 sprite(vec2 p) {
  float live = V;
  vec4 c = vec4(0.0);
  // carved stone base
  float base = sdEllipse(p - vec2(0.0, 24.0), vec2(22.0, 8.0));
  float top = sdEllipse(p - vec2(0.0, 19.0), vec2(17.0, 5.5));
  vec3 st = vec3(0.47, 0.43, 0.38) * (0.85 + 0.3 * fbm(p * 0.4));
  st = mix(st, st * 0.6, smoothstep(19.0, 30.0, p.y));
  c = over(c, vec4(st, smoothstep(0.6, -0.6, min(base, smax(base, -top, 1.0)))));
  c = over(c, vec4(mix(st * 1.2, SUMI, smoothstep(-1.8, -0.4, base)), 0.0));
  float ring = abs(base) - 0.8;
  c = over(c, vec4(SUMI, smoothstep(0.5, -0.5, ring) * 0.8));
  c = over(c, vec4(st * 1.15, smoothstep(0.6, -0.6, top)));
  // crystal: a six-sided spire with flat facets
  vec2 q = p - vec2(0.0, -4.0);
  float hw = q.y < -8.0 ? mix(0.0, 12.0, clamp((q.y + 30.0) / 22.0, 0.0, 1.0)) : mix(12.0, 7.0, clamp((q.y + 8.0) / 26.0, 0.0, 1.0));
  float d = max(abs(q.x) - hw, max(-q.y - 30.0, q.y - 18.0));
  float inside = smoothstep(0.6, -0.6, d);
  float fx = q.x / max(hw, 0.01);
  float facet = fx < -0.35 ? 0.0 : fx > 0.35 ? 2.0 : 1.0;
  vec3 n = facet == 0.0 ? vec3(-0.75, -0.1, 0.65) : facet == 2.0 ? vec3(0.75, -0.1, 0.65) : vec3(0.0, -0.15, 1.0);
  if (q.y < -8.0) n.y -= 0.6;
  n = normalize(n);
  float dif = 0.45 + 0.6 * max(dot(n, LIGHT), 0.0);
  vec3 deep = mix(vec3(0.05, 0.12, 0.42), vec3(0.12, 0.32, 0.92), live);
  vec3 hi = mix(vec3(0.35, 0.55, 0.95), vec3(0.75, 0.9, 1.0), live);
  vec3 cc = mix(deep, hi, dif * 0.75);
  float core = exp(-length(q - vec2(0.0, -4.0)) / (7.0 + 6.0 * live));
  cc += core * mix(vec3(0.15, 0.3, 0.6), vec3(0.7, 0.85, 1.0), live);
  float spec = pow(max(dot(reflect(-LIGHT, n), vec3(0, 0, 1)), 0.0), 30.0);
  cc += spec * 0.8;
  float edges = smoothstep(0.06, 0.0, abs(abs(fx) - 0.35)) * 0.35 + smoothstep(1.0, 0.0, abs(q.y + 8.0)) * 0.25;
  cc = mix(cc, hi + 0.2, edges);
  float ol = smoothstep(-1.6, -0.5, d);
  cc = mix(cc, SUMI, ol * 0.85);
  c = over(c, vec4(cc, inside));
  return c;
}`);

// ------------------------------------------------------------------ shots
const drop = B(`
float S(vec2 p) { return smin(sdCircle(p, 7.5), sdTaper(p, vec2(0.0), vec2(-19.0, 0.0), 6.5, 0.4), 3.0); }
vec4 sprite(vec2 p) {
  vec3 col = V < 0.5 ? vec3(0.72, 0.07, 0.05) : vec3(0.95, 0.38, 0.06);
  vec4 c = wash(p, S(p), GRAD(S, p), col, 6.0, 20.0 + V, 1.2);
  float core = smoothstep(4.5, 0.0, length(p - vec2(1.5, 0.0)));
  c.rgb = mix(c.rgb, V < 0.5 ? vec3(0.4, 0.02, 0.02) : vec3(1.0, 0.9, 0.5), core * 0.7);
  return c;
}`);

const orb = B(`
vec4 sprite(vec2 p) {
  float r = length(p);
  float glow = exp(-max(r - 6.0, 0.0) / 2.6) * 0.55;
  vec3 gc = V < 0.5 ? vec3(1.0, 0.78, 0.3) : vec3(1.0, 0.5, 0.12);
  vec4 c = vec4(gc, glow * smoothstep(11.0, 8.0, r));
  float z = sqrt(max(0.0, 1.0 - (r * r) / 49.0));
  vec3 n = normalize(vec3(p / 7.0, z));
  float spec = pow(max(dot(reflect(-LIGHT, n), vec3(0, 0, 1)), 0.0), 20.0);
  vec3 col = goldLeaf(p * 4.0, 0.3 + 0.7 * max(dot(n, LIGHT), 0.0));
  if (V > 0.5) col = mix(col, vec3(1.0, 0.45, 0.1), 0.5);
  col += spec * vec3(1.0, 0.95, 0.8);
  col = mix(col, vec3(0.3, 0.15, 0.03), smoothstep(5.6, 7.0, r));
  return over(c, vec4(col, smoothstep(7.2, 6.4, r)));
}`);

const shard = B(`
vec4 sprite(vec2 p) {
  vec2 q = abs(p - vec2(1.0, 0.0));
  float d = (q.x / 12.0 + q.y / 7.0 - 1.0) * 6.0;
  float e = clamp(-d / 4.0, 0.0, 1.0);
  vec3 col = mix(vec3(0.8, 0.73, 0.6), vec3(0.95, 0.9, 0.8), (p.y < 0.0 ? 1.0 : 0.4) * e);
  col *= 0.92 + 0.1 * vn(p * 1.5);
  col = mix(col, SUMI, smoothstep(-1.6, -0.5, d));
  return vec4(col, smoothstep(0.5, -0.5, d));
}`);

// ------------------------------------------------------------------ splats, puffs, brush, leaf, inkwells
const splat = B(`
float S(vec2 p) {
  float s = V * 7.31;
  float a = atan(p.y, p.x);
  float r = 15.0 + 5.0 * (fbm3(vec2(a * 2.0, s)) - 0.5) * 2.0;
  float d = length(p) - r;
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float an = h1(vec2(fi, s)) * 2.0 * PI;
    float len = 22.0 + 12.0 * h1(vec2(fi + 9.0, s));
    vec2 dir = vec2(cos(an), sin(an));
    d = smin(d, sdTaper(p, dir * 8.0, dir * len, 3.6, 0.6), 3.0);
    d = min(d, sdCircle(p - dir * (len + 4.0 + 4.0 * h1(vec2(fi, s + 3.0))), 1.2 + 2.2 * h1(vec2(fi + 4.0, s))));
  }
  return d;
}
vec4 sprite(vec2 p) {
  vec3 col = V < 5.5 ? SUMI : vec3(0.45, 0.16, 0.07);
  vec4 c = wash(p, S(p), GRAD(S, p), col, 10.0, 30.0 + V, 0.0);
  float h = clamp(-S(p) / 12.0, 0.0, 1.0);
  c.a *= 1.0 - 0.45 * h * smoothstep(0.3, 0.7, fbm(p * 0.12 + V));
  return c;
}`);

const puff = B(`
vec4 sprite(vec2 p) {
  float n = fbm(p * 0.16 + V * 5.0);
  float d = length(p) / 15.0 - 0.55 - (n - 0.5) * 0.7;
  float a = smoothstep(0.45, -0.25, d) * (0.55 + 0.45 * n);
  return vec4(SUMI * 1.2, a);
}`);

const brush = B(`
vec4 sprite(vec2 p) {
  vec4 c = vec4(0.0);
  // bamboo handle with nodes
  float hd = sdBox(p - vec2(0.0, -30.0), vec2(3.2, 18.0), 1.6);
  float nx = clamp(p.x / 3.2, -1.0, 1.0);
  float lam = 0.6 + 0.5 * (-nx * 0.6 + 0.4);
  vec3 bam = vec3(0.62, 0.43, 0.2) * lam * (0.9 + 0.15 * vn(vec2(p.x * 2.0, p.y * 0.2)));
  float node = smoothstep(0.9, 0.0, abs(fract((p.y + 48.0) / 12.0) - 0.5) * 12.0 - 5.0);
  bam = mix(bam, vec3(0.35, 0.22, 0.1), node);
  c = over(c, vec4(bam, smoothstep(0.5, -0.5, hd)));
  float fe = sdBox(p - vec2(0.0, -10.0), vec2(3.8, 2.6), 1.0);
  c = over(c, vec4(goldLeaf(p * 4.0, 0.5 + 0.5 * (-nx)), smoothstep(0.5, -0.5, fe)));
  // wet ink tip
  float tip = sdTaper(p, vec2(0.0, -7.0), vec2(0.0, 6.0), 4.2, 0.4);
  c = over(c, wash(p, tip, vec2(sign(p.x), 0.3), SUMI, 3.0, 40.0, 1.2));
  return c;
}`);

const leaf = B(`
vec4 sprite(vec2 p) {
  vec2 q = rot(p, 0.5);
  float d = sdEllipse(q, vec2(5.5, 10.5));
  float v = abs(q.x) - 0.5;
  vec3 col = goldLeaf(q * 3.0, 0.35 + 0.6 * smoothstep(5.0, -5.0, q.x + q.y * 0.3));
  col = mix(col, vec3(0.45, 0.22, 0.03), smoothstep(0.5, -0.3, v) * 0.6);
  col = mix(col, vec3(0.4, 0.2, 0.03), smoothstep(-1.4, -0.3, d));
  return vec4(col, smoothstep(0.5, -0.5, d));
}`);

const well = B(`
vec4 sprite(vec2 p) {
  // squat glass inkwell, V: 0 obsidian, 1 ember, 2 aether
  vec3 ink = V < 0.5 ? vec3(0.07, 0.06, 0.06) : V < 1.5 ? vec3(0.8, 0.1, 0.07) : vec3(0.12, 0.3, 0.85);
  vec4 c = vec4(0.0);
  float sh = sdEllipse(p - vec2(0.0, 17.0), vec2(17.0, 3.5));
  c = over(c, vec4(vec3(0.2, 0.12, 0.05), smoothstep(3.0, -3.0, sh) * 0.35));
  float body = sdBox(p - vec2(0.0, 4.0), vec2(15.0, 12.0), 7.0);
  float neck = sdBox(p - vec2(0.0, -11.0), vec2(6.5, 5.0), 1.5);
  float d = smin(body, neck, 3.0);
  float nx = clamp(p.x / 15.0, -1.0, 1.0);
  vec3 n = normalize(vec3(nx, -0.15, sqrt(max(0.0, 1.0 - nx * nx))));
  // liquid inside the glass, its surface a little below the shoulder
  float liq = smoothstep(0.5, -0.5, body + 1.5) * smoothstep(-3.5, -2.5, p.y);
  vec3 glass = vec3(0.85, 0.88, 0.85) * 0.25;
  vec3 col = mix(glass, ink * (0.7 + 0.5 * max(dot(n, LIGHT), 0.0)), liq);
  float spec = pow(max(dot(reflect(-LIGHT, n), vec3(0, 0, 1)), 0.0), 26.0);
  col += spec * 0.9 + smoothstep(0.85, 1.0, abs(nx)) * 0.12;
  float a = smoothstep(0.5, -0.5, d) * mix(0.55, 1.0, max(liq, smoothstep(-1.6, -0.4, d)));
  col = mix(col, SUMI, smoothstep(-1.4, -0.4, d) * 0.85);
  c = over(c, vec4(col, a));
  float cork = sdBox(p - vec2(0.0, -17.5), vec2(5.0, 2.6), 1.2);
  c = over(c, vec4(vec3(0.55, 0.36, 0.18) * (0.8 + 0.3 * vn(p * 2.0)), smoothstep(0.5, -0.5, cork)));
  return c;
}`);

// a wide wet brush swash for banners
const swash = B(`
vec4 sprite(vec2 p) {
  float t = clamp((p.x + 270.0) / 540.0, 0.0, 1.0);
  float y0 = 3.0 * sin(p.x * 0.012) - 4.0 * (t - 0.5);
  float hw = 25.0 * smoothstep(0.0, 0.06, t) * (1.0 - 0.7 * smoothstep(0.55, 1.0, t)) + 2.0;
  float dy = abs(p.y - y0);
  float edge = hw + (fbm3(vec2(p.x * 0.03, p.y * 0.08)) - 0.5) * 6.0;
  float body = smoothstep(edge + 0.8, edge - 0.8, dy) * step(-262.0, p.x) * step(p.x, 272.0);
  body = max(body, smoothstep(0.8, -0.8, length(p - vec2(-246.0, y0)) - 25.0));
  float streak = vn(vec2(p.x * 0.008, p.y * 0.7)) * 0.6 + vn(vec2(p.x * 0.016, p.y * 1.5)) * 0.4;
  float dry = smoothstep(0.6, 1.0, t) * smoothstep(0.42, 0.62, streak) + smoothstep(0.8, 1.0, dy / max(hw, 1.0)) * smoothstep(0.45, 0.7, streak) * 0.7;
  float a = body * (1.0 - clamp(dry, 0.0, 1.0)) * (0.9 + 0.1 * fbm(p * 0.04));
  return vec4(SUMI * (0.9 + 0.3 * vn(p * 0.5)), a);
}`);

export const SPRITES = [
  { name: 'wisp', box: [-34, -18, 20, 18], frames: 4, glsl: wisp },
  { name: 'spitter', box: [-34, -32, 24, 32], frames: 4, glsl: spitter },
  { name: 'lancer', box: [-28, -20, 36, 20], frames: 4, glsl: lancer },
  { name: 'weaver', box: [-48, -48, 48, 48], frames: 4, glsl: weaver },
  { name: 'nullifier', box: [-26, -26, 26, 26], frames: 4, glsl: nullifier },
  { name: 'mirror', box: [-32, -28, 24, 28], frames: 4, glsl: mirror },
  { name: 'serpentHead', box: [-52, -46, 56, 46], frames: 4, glsl: serpentHead },
  { name: 'serpentSeg', box: [-28, -28, 28, 28], frames: 4, glsl: serpentSeg },
  { name: 'mothWingU', box: [-6, -98, 128, 16], glsl: mothWingU },
  { name: 'mothWingL', box: [-6, -6, 106, 102], glsl: mothWingL },
  { name: 'mothBody', box: [-34, -64, 34, 40], glsl: mothBody },
  { name: 'eraser', box: [-104, -60, 104, 64], glsl: eraser },
  { name: 'lantern', box: [-36, -66, 36, 44], scale: 2.5, variants: [0, 1], glsl: lantern },
  { name: 'pylon', box: [-26, -38, 26, 34], variants: [0, 1], glsl: pylon },
  { name: 'drop', box: [-24, -10, 10, 10], scale: 3, variants: [0, 1], glsl: drop },
  { name: 'orb', box: [-11, -11, 11, 11], scale: 3, variants: [0, 1], glsl: orb },
  { name: 'shard', box: [-13, -9, 15, 9], scale: 3, glsl: shard },
  { name: 'splat', box: [-40, -40, 40, 40], variants: [0, 1, 2, 3, 4, 5, 6, 7], glsl: splat },
  { name: 'puff', box: [-16, -16, 16, 16], variants: [0, 1, 2], glsl: puff },
  { name: 'brush', box: [-6, -50, 6, 8], scale: 3, glsl: brush },
  { name: 'leaf', box: [-12, -12, 12, 12], scale: 3, glsl: leaf },
  { name: 'well', box: [-20, -22, 20, 22], scale: 3, variants: [0, 1, 2], glsl: well },
  { name: 'swash', box: [-280, -34, 280, 34], scale: 1.5, glsl: swash },
];


// ------------------------------------------------------------------ full sheets
const paper = B(`
// one ink-wash mountain range: dark along the ridge, fading into mist below it
vec4 range(vec2 p, float base, float amp, float freq, float seed, float strength, float x0, float x1) {
  float x = p.x * freq + seed;
  float ridge = base - amp * (fbm(vec2(x, seed)) * 1.3 + 0.35 * pow(abs(sin(x * 1.7 + seed)), 3.0));
  float below = p.y - ridge;
  float body = smoothstep(-1.2, 1.2, below);
  float fall = exp(-max(below, 0.0) / (amp * 0.55));
  // soft wash texture, darker just under the ridge where the brush first touched
  float tex = fbm(p * vec2(0.018, 0.009) + seed);
  float dens = body * (0.22 + 0.78 * fall) * (0.7 + 0.6 * tex);
  dens += body * exp(-max(below, 0.0) / 5.0) * 0.35;
  float side = smoothstep(x0, x0 + 160.0, p.x) * smoothstep(x1, x1 - 160.0, p.x);
  return vec4(vec3(0.16, 0.16, 0.18), clamp(dens * strength * side, 0.0, 1.0));
}
vec4 sprite(vec2 p) {
  vec2 uv = p / vec2(1280.0, 720.0);
  float cen = length((uv - vec2(0.5, 0.46)) * vec2(1.3, 1.0));
  vec3 col = mix(vec3(0.975, 0.952, 0.9), vec3(0.9, 0.83, 0.69), smoothstep(0.22, 0.86, cen));
  float m = fbm(p * 0.0045), m2 = fbm(p * 0.016 + 5.0);
  col *= 0.955 + 0.06 * m + 0.035 * m2;
  col = mix(col, col * vec3(0.96, 0.9, 0.8), smoothstep(0.55, 0.82, fbm(p * 0.006 + 11.0)) * 0.4);
  // paper fibres in several directions, some darker, some catching light
  float fs = 0.0;
  for (int i = 0; i < 5; i++) {
    float f = fibre(p + float(i) * 91.0, float(i) * 1.27 + 0.4, 1.1);
    fs += smoothstep(0.74, 0.96, f) * (i % 2 == 0 ? -1.0 : 0.8);
  }
  col += fs * 0.02;
  col *= 0.982 + 0.034 * vn(p * 1.4);
  // foxing: small rust spots of age
  float fox = smoothstep(0.88, 0.97, vn(p * 0.03 + 40.0)) * smoothstep(0.5, 0.85, fbm3(p * 0.25));
  col = mix(col, col * vec3(0.86, 0.75, 0.6), fox * 0.35);
  // a pale gold-leaf sun behind the left mountains
  float sun = length(p - vec2(250.0, 505.0)) - 66.0 + (fbm3(p * 0.08) - 0.5) * 3.0;
  vec4 c = vec4(col, 1.0);
  c = over(c, vec4(goldLeaf(p * 0.8, 0.75), smoothstep(1.0, -1.0, sun) * 0.42));
  // distant range across the bottom, then nearer ranges in the corners
  c = over(c, range(p, 612.0, 70.0, 0.006, 3.0, 0.16, -200.0, 1480.0));
  c = over(c, vec4(vec3(0.97, 0.95, 0.9), smoothstep(600.0, 720.0, p.y) * 0.3));
  c = over(c, range(p, 655.0, 125.0, 0.009, 8.0, 0.5, -200.0, 470.0));
  c = over(c, range(p, 650.0, 118.0, 0.0085, 21.0, 0.48, 830.0, 1480.0));
  // mist band drifting through the near peaks
  float mist = smoothstep(18.0, 0.0, abs(p.y - 640.0 - 14.0 * sin(p.x * 0.01))) * smoothstep(0.35, 0.7, fbm(p * vec2(0.006, 0.03)));
  c = over(c, vec4(vec3(0.97, 0.95, 0.9), mist * 0.4));
  // three birds over the right peaks
  for (int i = 0; i < 3; i++) {
    vec2 o = vec2(1010.0 + float(i) * 34.0, 470.0 - float(i) * 18.0 + (i == 1 ? 10.0 : 0.0));
    vec2 q = (p - o) * (1.0 + float(i) * 0.15);
    float w = min(sdCurve(q, vec2(-9.0, 0.0), vec2(-4.0, -5.0), vec2(0.0, 1.0), 0.9, 0.4), sdCurve(q, vec2(9.0, -2.0), vec2(4.0, -6.0), vec2(0.0, 1.0), 0.9, 0.4));
    c = over(c, vec4(vec3(0.15), smoothstep(0.5, -0.5, w) * 0.5));
  }
  // ruled frame in faded vermilion, drawn by hand
  float jit = (fbm3(p * 0.05) - 0.5) * 1.2;
  float fr = min(abs(max(abs(p.x - 640.0) - 622.0, abs(p.y - 360.0) - 342.0)), abs(max(abs(p.x - 640.0) - 613.0, abs(p.y - 360.0) - 333.0)) + 0.4) + jit;
  c = over(c, vec4(vec3(0.62, 0.2, 0.12), smoothstep(1.0, 0.0, fr) * 0.32 * (0.7 + 0.3 * vn(p * 0.3))));
  // aged, scorched deckle edge
  float ed = min(min(p.x, 1280.0 - p.x), min(p.y, 720.0 - p.y));
  float rag = ed - 7.0 * fbm(p * 0.03) - 2.5 * vn(p * 0.4);
  c.rgb = mix(c.rgb, c.rgb * vec3(0.78, 0.66, 0.5), smoothstep(40.0, 0.0, rag) * 0.65);
  c.rgb = mix(c.rgb, vec3(0.32, 0.19, 0.09), smoothstep(5.0, 0.0, rag) * 0.85);
  c.rgb *= 1.0 - 0.22 * smoothstep(0.55, 1.0, cen);
  return vec4(c.rgb, 1.0);
}`);

// the seal stamp is drawn with a real brush font, then worn down
const paperPost = `
const g = c.getContext('2d');
g.save();
g.translate(1214 * k, 138 * k);
g.rotate(-0.04);
const S = 58 * k;
g.fillStyle = '#b3261e';
g.beginPath();
g.roundRect(-S / 2, -S / 2, S, S, 6 * k);
g.fill();
g.fillStyle = '#f6efe0';
g.font = 'bold ' + (24 * k) + 'px "SimSun","MS Mincho","Batang","Songti SC",serif';
g.textAlign = 'center';
g.textBaseline = 'middle';
g.fillText('墨', -12 * k, -13 * k);
g.fillText('守', 12 * k, -13 * k);
g.fillText('靈', -12 * k, 13 * k);
g.fillText('燈', 12 * k, 13 * k);
g.lineWidth = 2.2 * k;
g.strokeStyle = '#f6efe0';
g.strokeRect(-S / 2 + 4 * k, -S / 2 + 4 * k, S - 8 * k, S - 8 * k);
// wear: knock out speckles so the paper shows through
g.globalCompositeOperation = 'destination-out';
let seed = 11;
const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (let i = 0; i < 260; i++) {
  g.globalAlpha = 0.25 + r() * 0.6;
  g.beginPath();
  g.arc((r() - 0.5) * S, (r() - 0.5) * S, (0.4 + r() * 1.6) * k, 0, 7);
  g.fill();
}
g.restore();
`;

const sigil = B(`
vec4 sprite(vec2 p) {
  float r = length(p);
  float a = atan(p.y, p.x);
  float jit = (fbm3(p * 0.06) - 0.5) * 1.2;
  vec4 c = vec4(0.0);
  // rings in gold leaf
  float d = abs(r - 250.0) - 2.2;
  d = min(d, abs(r - 240.0) - 0.9);
  d = min(d, abs(r - 152.0) - 1.4);
  d = min(d, abs(r - 98.0) - 1.0);
  // ticks
  float seg = 2.0 * PI / 72.0;
  float ai = floor(a / seg + 0.5);
  float ta = a - ai * seg;
  bool major = mod(ai, 6.0) == 0.0;
  float tick = max(abs(ta * r) - (major ? 1.6 : 0.8), max(r - 240.0, (240.0 - (major ? 16.0 : 7.0)) - r));
  d = min(d, tick);
  // eight-point star
  for (int i = 0; i < 8; i++) {
    float a0 = float(i) * 3.0 / 8.0 * 2.0 * PI - PI / 2.0;
    float a1 = float(i + 1) * 3.0 / 8.0 * 2.0 * PI - PI / 2.0;
    d = min(d, sdSeg(p, vec2(cos(a0), sin(a0)) * 152.0, vec2(cos(a1), sin(a1)) * 152.0) - 0.9);
  }
  vec3 gold = goldLeaf(p * 0.9, 0.55 + 0.35 * sin(a * 3.0));
  c = over(c, vec4(gold, smoothstep(0.7, -0.7, d + jit)));
  // eight trigrams in ink between the rings
  for (int i = 0; i < 8; i++) {
    float an = float(i) / 8.0 * 2.0 * PI + PI / 8.0;
    vec2 q = rot(p, an);           // q.x radial, q.y tangential
    q -= vec2(196.0, 0.0);
    float t = 1e9;
    for (int b = 0; b < 3; b++) {
      bool broken = ((i >> b) & 1) == 1;
      vec2 bq = q - vec2(float(b - 1) * 9.0, 0.0);
      float bar = sdBox(bq, vec2(2.4, 15.0), 1.2);
      if (broken) bar = max(bar, 2.6 - abs(bq.y));
      t = min(t, bar);
    }
    t += (vn(p * 0.9) - 0.5) * 0.9;
    c = over(c, vec4(SUMI, smoothstep(0.6, -0.6, t) * 0.85));
  }
  return c;
}`);

const logo = B(`
vec4 sprite(vec2 p) {
  // one loaded brush swash behind the title: a round, wet start that thins and dries out to the right
  float t = clamp((p.x + 360.0) / 740.0, 0.0, 1.0);
  float y0 = 8.0 * sin(p.x * 0.006 + 0.6) + 8.0;
  float hw = 40.0 * smoothstep(-0.02, 0.07, t) * (1.0 - 0.6 * smoothstep(0.45, 1.0, t)) + 3.0;
  float dy = abs(p.y - y0);
  float edge = hw + (fbm3(vec2(p.x * 0.025, p.y * 0.05)) - 0.5) * 8.0;
  float body = smoothstep(edge + 1.0, edge - 1.0, dy) * step(-372.0, p.x) * step(p.x, 392.0);
  body = max(body, smoothstep(1.0, -1.0, length((p - vec2(-352.0, y0)) / vec2(1.0, 1.1)) - 40.0));
  float streak = vn(vec2(p.x * 0.006, p.y * 0.5)) * 0.6 + vn(vec2(p.x * 0.012, p.y * 1.2)) * 0.4;
  float dry = smoothstep(0.55, 1.0, t) * smoothstep(0.42, 0.62, streak) + smoothstep(0.82, 1.0, dy / max(hw, 1.0)) * smoothstep(0.45, 0.7, streak) * 0.7;
  float a = body * (1.0 - clamp(dry, 0.0, 1.0) * 0.95) * (0.86 + 0.14 * smoothstep(0.3, 0.7, fbm(p * 0.03)));
  vec3 col = SUMI * (0.9 + 0.3 * vn(p * 0.4));
  return vec4(col, a * 0.92);
}`);

const logoPost = `
const g = c.getContext('2d');
const W = c.width, H = c.height;
const txt = document.createElement('canvas');
txt.width = W; txt.height = H;
const t = txt.getContext('2d');
t.font = '900 ' + (112 * k) + 'px Cinzel';
t.textAlign = 'center';
t.textBaseline = 'middle';
t.letterSpacing = (6 * k) + 'px';
t.fillText('INKWARDEN', W / 2, H / 2 + 4 * k);
// gold leaf: warm gradient, crinkle speckles, a bright band across the top of the letters
t.globalCompositeOperation = 'source-in';
const gr = t.createLinearGradient(0, H / 2 - 50 * k, 0, H / 2 + 56 * k);
gr.addColorStop(0, '#fff3c2');
gr.addColorStop(0.32, '#f3c55a');
gr.addColorStop(0.52, '#b7731c');
gr.addColorStop(0.7, '#e7a63b');
gr.addColorStop(1, '#8a4b0e');
t.fillStyle = gr;
t.fillRect(0, 0, W, H);
let seed = 5;
const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
t.globalCompositeOperation = 'source-atop';
for (let i = 0; i < 3200; i++) {
  t.fillStyle = r() < 0.5 ? 'rgba(255,250,225,' + (r() * 0.45) + ')' : 'rgba(110,55,8,' + (r() * 0.3) + ')';
  t.beginPath();
  t.arc(r() * W, r() * H, (0.4 + r() * 1.1) * k, 0, 7);
  t.fill();
}
// dark ink edge under the gold, then the gold on top
g.save();
g.shadowColor = 'rgba(20,12,6,0.85)';
g.shadowBlur = 3 * k;
g.shadowOffsetY = 3 * k;
g.drawImage(txt, 0, 0);
g.restore();
g.drawImage(txt, 0, 0);
`;

export const SHEETS = [
  { name: 'paper', box: [0, 0, 1280, 720], scale: 1.5, glsl: paper, post: paperPost, quality: 0.84 },
  { name: 'sigil', box: [-260, -260, 260, 260], scale: 2, glsl: sigil, quality: 0.9 },
  { name: 'logo', box: [-440, -86, 440, 86], scale: 1.5, glsl: logo, post: logoPost, quality: 0.92 },
];

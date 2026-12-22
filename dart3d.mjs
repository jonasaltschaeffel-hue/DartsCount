// 3D check: a real dart (point, barrel, shaft, flight) stuck in the board, filmed in perspective; is the TIP scored?
import { scoreAt, SEGS, homography, apply, findDart } from './game.js';
const BP = [[0, 170], [170, 0], [0, -170], [-170, 0]];
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function camera(C, w = 400, h = 400, f = 1500, sh = [0, 0]) { // sh: picture shifted by (px), e.g. shake
  const fw = nrm(sub([0, 0, 0], C)), r = nrm(cross(fw, [0, 1, 0])), up = cross(r, fw);
  const ray = (u, v) => nrm(fw.map((x, i) => x + (u - sh[0] - w / 2) / f * r[i] - (v - sh[1] - h / 2) / f * up[i]));
  const proj = P => { const d = sub(P, C), z = dot(d, fw); return [w / 2 + sh[0] + f * dot(d, r) / z, h / 2 + sh[1] - f * dot(d, up) / z]; };
  const H = homography(BP.map(([x, y]) => proj([x, y, 0])).map(([x, y]) => [x / w, y / h]), BP), mask = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (Math.hypot(...apply(H, x / w, y / h)) < 260) mask.push(y * w + x);
  return { C, w, h, ray, proj, H, mask };
}
const parts = [[0, 30, 1.2, [175, 175, 175]], [30, 78, 3.6, [105, 105, 110]], [78, 112, 2.2, [40, 40, 40]], [108, 150, 13, [40, 90, 210]]];
let seed = +(process.env.SEED || 3); const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
export function render(cam, darts, noise = +(process.env.NOISE || 4)) {
  const { C, w, h, ray } = cam, px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const acc = [0, 0, 0];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const d = ray(x + (i + .5) / 3, y + (j + .5) / 3), tb = -C[2] / d[2], bx = C[0] + tb * d[0], by = C[1] + tb * d[1];
      let best = tb, col;
      const r = Math.hypot(bx, by), s = scoreAt(bx, by), odd = SEGS.indexOf(s.seg) % 2;
      col = r > 300 ? [190, 185, 175] : r > 225 ? [30, 30, 30] : !s.seg ? [25, 25, 25]
        : s.seg === 25 ? (s.mult === 2 ? [190, 35, 40] : [25, 120, 65]) : s.mult > 1 ? (odd ? [25, 120, 65] : [190, 35, 40]) : (odd ? [225, 210, 175] : [30, 30, 30]);
      for (const { tip, axis } of darts) for (const [s0, s1, rad, c] of parts) { // closest approach of the ray to the part's axis
        const A = tip.map((v, k) => v + axis[k] * s0), L = s1 - s0, w0 = sub(C, A), b = dot(d, axis), dd = dot(d, w0), e = dot(axis, w0);
        let sp = Math.min(L, Math.max(0, (e - b * dd) / (1 - b * b))); const t = b * sp - dd;
        const P = C.map((v, k) => v + t * d[k] - A[k] - sp * axis[k]);
        if (t > 0 && t < best && Math.hypot(...P) < rad) { best = t; col = c; }
      }
      col.forEach((v, k) => acc[k] += v / 9);
    }
    px.set([...acc.map(v => v + (rnd() - .5) * 2 * noise), 255], 4 * (y * w + x));
  }
  return px;
}
export const dart = (x, y, ax = 0, ay = 0) => ({ tip: [x, y, 0], axis: nrm([ax, ay, 1]) });
// same call as index.html tick() (RGBA frames): board mm of the new dart's tip, or "none" / "big"
export function tipOf(cam, g, ref) {
  const { w, h, H, mask } = cam, t = findDart(g, ref, mask, w, h);
  return t.kind === "dart" ? apply(H, (t.tip[0] + t.dx) / w, (t.tip[1] + t.dy) / h) : t.kind; // undo the shift, as the app does
}
if (process.argv[2] === 'run') {
  const cams = { frontal: [0, -250, 2000], 'seitlich 25°': [850, -150, 1850], 'oben seitlich': [-700, 500, 1900], 'unten 30°': [200, -1100, 1800] };
  const throws = [dart(0, 103, 0.05, 0.25), dart(166, 0, -0.1, 0.15), dart(-40, -120, 0.2, 0.3), dart(5, -3, -0.15, 0.2), dart(90, -140, 0, -0.1)];
  for (const [name, C] of Object.entries(cams)) {
    const cam = camera(C), base = render(cam, []), errs = [];
    for (const t of throws) { const p = tipOf(cam, render(cam, [t]), base); errs.push(Math.hypot(p[0] - t.tip[0], p[1] - t.tip[1])); }
    console.log(name.padEnd(14), errs.map(e => e.toFixed(1).padStart(5)).join(' '), 'mm');
  }
}

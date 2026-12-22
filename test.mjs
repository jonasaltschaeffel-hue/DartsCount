// Run: node test.mjs
import assert from 'node:assert/strict';
import { SEGS, detectBoard, boardBox, zoomFor, scoreAt, replay, homography, apply, findTip, botThrow, aimPoint, botAim, label, checkout } from './game.js';

// Scoring
assert.deepEqual(scoreAt(0, 0), { seg: 25, mult: 2 });
assert.deepEqual(scoreAt(0, 10), { seg: 25, mult: 1 });
assert.deepEqual(scoreAt(0, 103), { seg: 20, mult: 3 });
assert.deepEqual(scoreAt(166, 0), { seg: 6, mult: 2 });
assert.deepEqual(scoreAt(0, -130), { seg: 3, mult: 1 });
assert.deepEqual(scoreAt(-130, 0), { seg: 11, mult: 1 });
assert.deepEqual(scoreAt(0, 180), { seg: 0, mult: 0 });
const a = 72 * Math.PI / 180;
assert.equal(scoreAt(130 * Math.cos(a), 130 * Math.sin(a)).seg, 1); // 1 is clockwise next to 20
for (const s of [5, 17, 19]) assert.deepEqual(scoreAt(...aimPoint(s, 3)), { seg: s, mult: 3 });
assert.equal(label({ seg: 20, mult: 3 }), 'T20');

// X01
const D = (seg, mult = 1) => ({ seg, mult });
const cfg = { mode: 'x01', start: 101, doubleOut: true, players: [{ name: 'A' }, { name: 'B' }] };
const base = [D(20, 3), D(20), D(1), D(0), D(0), D(0)]; // A: 101 -> 20, B misses
let s = replay(cfg, base);
assert.equal(s.players[0].score, 20); assert.equal(s.cur, 0);
s = replay(cfg, [...base, D(20)]); // checkout without double -> bust
assert.equal(s.players[0].score, 20); assert.equal(s.last.bust, true); assert.equal(s.cur, 1);
s = replay(cfg, [...base, D(10), D(20)]); // bust mid-turn restores turn start and points
assert.equal(s.players[0].score, 20); assert.equal(s.players[0].points, 81);
s = replay(cfg, [...base, D(10, 2)]);
assert.equal(s.winner, 0);
assert.equal(replay({ ...cfg, doubleOut: false }, [...base, D(20)]).winner, 0);

// Around the clock
const atc = { mode: 'atc', players: [{ name: 'A' }] };
s = replay(atc, [D(1), D(2, 3), D(5)]);
assert.equal(s.players[0].score, 3);
const all = Array.from({ length: 20 }, (_, i) => D(i + 1)).concat(D(25, 2));
assert.equal(replay(atc, all).winner, 0);

const two = [{ name: 'A' }, { name: 'B' }], M = D(0, 0), miss3 = [M, M, M];

// X01 in/out rules
const din = { mode: 'x01', start: 101, inRule: 'double', out: 'double', players: two };
assert.equal(replay(din, [D(20), D(10, 2), D(20)]).players[0].score, 61); // S20 before the double doesn't count
const mo = { mode: 'x01', start: 60, out: 'master', players: two };
assert.equal(replay(mo, [D(20, 3)]).winner, 0);
assert.equal(replay({ ...mo, out: 'double' }, [D(20, 3)]).last.bust, true);
const co = (r, o, n) => checkout(r, o, n)?.map(label).join(' ') ?? null;
assert.equal(co(170, 'double'), 'T20 T20 Bull'); assert.equal(co(169, 'double'), null);
assert.equal(co(41, 'double', 1), null); assert.equal(co(32, 'double', 1), 'D16'); assert.equal(co(7, 'straight', 1), '7');

// Cricket
const cr = { mode: 'cricket', players: two };
s = replay(cr, [D(20, 3), D(20, 2), M, ...miss3]);
assert.equal(s.players[0].score, 40); assert.equal(s.players[0].marks[20], 3);
s = replay(cr, [D(20, 3), M, M, D(20, 3), M, M, D(20, 3)]); // B closed 20 -> no points for A
assert.equal(s.players[0].score, 0);
const closeAll = [D(20, 3), D(19, 3), D(18, 3), M, M, M, D(17, 3), D(16, 3), D(15, 3), M, M, M, D(25, 2), D(25)];
assert.equal(replay(cr, closeAll).winner, 0);
s = replay({ ...cr, cut: true }, [D(20, 3), D(20, 3)]);
assert.equal(s.players[1].score, 60); assert.equal(s.players[0].score, 0);

// Shanghai, High Score
assert.equal(replay({ mode: 'shanghai', players: two }, [D(1), D(1, 2), D(1, 3)]).winner, 0);
s = replay({ mode: 'highscore', players: [{ name: 'A' }] }, Array(30).fill(D(20, 3)));
assert.equal(s.winner, 0); assert.equal(s.players[0].score, 1800);

// Bob's 27
const bob = { mode: 'bobs27', players: [{ name: 'A' }] };
assert.equal(replay(bob, miss3).players[0].score, 25);
assert.equal(replay(bob, [D(1, 2), M, M]).players[0].score, 29);
s = replay(bob, Array(15).fill(M)); // 27-2-4-6-8-10 = -3 -> out after round 5
assert.equal(s.players[0].alive, false); assert.equal(s.winner, 0);

// Halve It
const hv = { mode: 'halveit', players: [{ name: 'A' }] };
assert.equal(replay(hv, miss3).players[0].score, 20);
assert.equal(replay(hv, [D(15), M, M]).players[0].score, 55);

// Killer
const kl = { mode: 'killer', numbers: [5, 7], players: two };
s = replay(kl, [D(5, 2), D(7, 2), D(7, 2), ...miss3, D(7, 2)]);
assert.equal(s.winner, 0); assert.equal(s.players[1].alive, false);
assert.equal(replay(kl, [D(7, 2)]).players[1].score, 3); // not a killer yet

// Bots finish every mode
for (const mode of ['x01', 'cricket', 'atc', 'shanghai', 'highscore', 'bobs27', 'halveit', 'killer']) {
  const c = { mode, start: 301, out: 'double', numbers: [3, 11], players: two };
  let st = replay(c, []), darts = [];
  for (let i = 0; i < 20000 && st.winner === null; i++) { darts.push(botThrow(botAim(c, st), 9)); st = replay(c, darts); }
  assert.notEqual(st.winner, null, mode);
}

// Homography round trip
const img = [[0.5, 0.1], [0.9, 0.45], [0.52, 0.95], [0.1, 0.5]], brd = [[0, 170], [170, 0], [0, -170], [-170, 0]];
const H = homography(img, brd);
img.forEach((p, i) => apply(H, ...p).forEach((v, k) => assert(Math.abs(v - brd[i][k]) < 1e-6)));

// Tip detection: thin shaft from (0,0) to (40,0), wide flight at x 40..50
const pts = [];
for (let x = 0; x <= 40; x++) pts.push([x, 0]);
for (let x = 40; x <= 50; x++) for (let y = -5; y <= 5; y++) pts.push([x, y]);
assert(Math.hypot(...findTip(pts)) < 2);
assert(Math.hypot(...findTip(pts.map(([x, y]) => [-y, -x]))) < 2); // rotated

// Bots: a pro scores more than a beginner on T20
const avg = sigma => { let t = 0; for (let i = 0; i < 5000; i++) { const d = botThrow(aimPoint(20, 3), sigma); t += d.seg * d.mult; } return t / 5000 * 3; };
assert(avg(9) > avg(45) + 20);
assert.deepEqual(scoreAt(...botAim(cfg, replay(cfg, base))), { seg: 10, mult: 2 }); // 20 left -> aims D10

// Automatic board detection on synthetic camera frames (tilted, rotated, with clutter)
const BP = [[0, 170], [170, 0], [0, -170], [-170, 0]];
function frame(w, h, toImg, clutter) {
  const Hb = homography(BP.map(toImg).map(([x, y]) => [x / w, y / h]), BP), px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [bx, by] = apply(Hb, (x + 0.5) / w, (y + 0.5) / h), r = Math.hypot(bx, by), d = scoreAt(bx, by);
    const odd = SEGS.indexOf(d.seg) % 2, col = r > 225 ? [128, 120, 110] : !d.seg ? [20, 20, 20]
      : d.seg === 25 ? (d.mult === 2 ? [200, 30, 40] : [20, 140, 70]) : d.mult > 1 ? (odd ? [20, 140, 70] : [200, 30, 40]) : (odd ? [235, 225, 200] : [25, 25, 25]);
    px.set([...(clutter && x < 25 && y < 60 ? [210, 20, 20] : col), 255], 4 * (y * w + x));
  }
  return px;
}
for (const [name, toImg, clutter] of [
  ['frontal', ([x, y]) => [200 + x * 0.8, 150 - y * 0.8]],
  ['schräg + 9° gedreht', ([x, y]) => { const a = 9 * Math.PI / 180, u = x * Math.cos(a) - y * Math.sin(a), v = x * Math.sin(a) + y * Math.cos(a); return [210 + u * 0.55 + v * 0.1, 140 - v * 0.75]; }, true],
  ['leichte Perspektive', ([x, y]) => [200 + x * (0.6 + y / 2000), 150 - y * 0.7]],
]) {
  const w = 400, h = 300, px = frame(w, h, toImg, clutter), pts = detectBoard(px, w, h);
  assert(pts, name + ': keine Scheibe gefunden');
  const Hd = homography(pts, BP), Hinv = homography(BP, BP.map(toImg).map(([x, y]) => [x / w, y / h]));
  for (const b of [[0, 103], [166, 0], [0, 0], [-60, -60], [0, -130], [100, 100]]) {
    const err = Math.hypot(...apply(Hd, ...apply(Hinv, ...b)).map((v, k) => v - b[k]));
    assert(err < 5, `${name}: ${b} um ${err.toFixed(1)} mm daneben`);
  }
}
assert.equal(detectBoard(new Uint8ClampedArray(400 * 300 * 4).fill(120), 400, 300), null); // empty wall

// Far away: board only ~16% of the frame width (0.25 px per mm) -> found roughly, then zoom + crop
for (const [cx, zoom] of [[400, 3.1], [650, 1.14]]) {
  const w = 800, h = 450, toImg = ([x, y]) => [cx + x * 0.25, 225 - y * 0.25], pts = detectBoard(frame(w, h, toImg), w, h);
  assert(pts, 'weit weg: keine Scheibe gefunden');
  const Hd = homography(pts, BP), Hinv = homography(BP, BP.map(toImg).map(([x, y]) => [x / w, y / h]));
  const err = Math.max(...[[0, 103], [166, 0], [0, 0]].map(b => Math.hypot(...apply(Hd, ...apply(Hinv, ...b)).map((v, k) => v - b[k]))));
  assert(err < 10, `weit weg: ${err.toFixed(1)} mm daneben`);
  const box = boardBox(homography(BP, pts));
  assert(Math.abs(box[0] - (cx - 65) / w) < 0.02 && Math.abs(box[3] - 290 / h) < 0.02, 'Ausschnitt falsch: ' + box);
  assert(Math.abs(zoomFor(box) - zoom) < 0.15, `Zoom ${zoomFor(box).toFixed(2)} statt ${zoom}`); // off-centre board: less zoom so it stays in view
}

// Realistic frames: dim/tinted light, sensor noise, wooden cabinet, perspective, all combined
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function realFrame({ light = 1, cast = [1, 1, 1], noise = 0, wood = false, s = 0.6, tilt = 1, persp = 0, rot = 0 }) {
  const w = 800, h = 450, a = rot * Math.PI / 180;
  const toImg = ([x, y]) => { const u = x * Math.cos(a) - y * Math.sin(a), v = x * Math.sin(a) + y * Math.cos(a), k = 1 + persp * u / 170; return [400 + u * s * tilt * k, 225 - v * s * k]; };
  const Hb = homography(BP.map(toImg).map(([x, y]) => [x / w, y / h]), BP), px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let acc = [0, 0, 0];
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const [bx, by] = apply(Hb, (x + (i + .5) / 2) / w, (y + (j + .5) / 2) / h), r = Math.hypot(bx, by), d = scoreAt(bx, by), odd = SEGS.indexOf(d.seg) % 2;
      const col = r > 300 ? [190, 185, 175] : r > 225 ? (wood ? [150, 100, 60] : [30, 30, 30]) : !d.seg ? [25, 25, 25]
        : d.seg === 25 ? (d.mult === 2 ? [190, 35, 40] : [25, 120, 65]) : d.mult > 1 ? (odd ? [25, 120, 65] : [190, 35, 40]) : (odd ? [225, 210, 175] : [30, 30, 30]);
      acc = acc.map((v, k) => v + col[k] / 4);
    }
    px.set([...acc.map((v, k) => v * light * cast[k] + (rnd() - .5) * 2 * noise), 255], 4 * (y * w + x));
  }
  return { px, toImg, w, h };
}
for (const [name, o] of Object.entries({
  "sehr dunkel": { light: 0.3 }, "warmes Licht": { cast: [1.15, 0.95, 0.7] }, Rauschen: { noise: 25 }, Holzrahmen: { wood: true },
  Perspektive: { persp: 0.15, tilt: 0.7 }, "alles zusammen": { light: 0.5, cast: [1.1, 0.95, 0.8], noise: 15, wood: true, tilt: 0.7, persp: 0.1, rot: 5, s: 0.4 },
})) {
  const { px, toImg, w, h } = realFrame(o), t0 = performance.now(), pts = detectBoard(px, w, h), ms = performance.now() - t0;
  assert(pts, name + ": keine Scheibe gefunden");
  const Hd = homography(pts, BP), Hi = homography(BP, BP.map(toImg).map(([x, y]) => [x / w, y / h]));
  const err = Math.max(...[[0, 103], [166, 0], [0, 0], [-100, -100]].map(b => Math.hypot(...apply(Hd, ...apply(Hi, ...b)).map((v, k) => v - b[k]))));
  assert(err < 4, `${name}: ${err.toFixed(1)} mm daneben`);
  assert(ms < 150, `${name}: Suche dauert ${ms.toFixed(0)} ms`);
}
const noiseImg = new Uint8ClampedArray(800 * 450 * 4).map(() => rnd() * 255); // colourful noise must not look like a board
assert.equal(detectBoard(noiseImg, 800, 450), null);

// 3D: real dart shape (thin steel point, barrel, shaft, wide flight) in perspective: the POINT must be scored
{
  const { camera, render, dart, tipOf } = await import("./dart3d.mjs");
  for (const C of [[0, -250, 2000], [850, -150, 1850]]) { // in front, and from the side
    const cam = camera(C), base = render(cam, []);
    for (const t of [dart(0, 103, 0.05, 0.25), dart(166, 0, -0.1, 0.15)]) {
      const [x, y] = tipOf(cam, render(cam, [t]), base), err = Math.hypot(x - t.tip[0], y - t.tip[1]);
      assert(err < 4, `Spitze ${err.toFixed(1)} mm daneben (Kamera ${C})`);
    }
  }
}
// camera effects without a new dart must not count as a throw (auto exposure, shake); with one, it still counts
{
  const { camera, render, dart, tipOf } = await import("./dart3d.mjs");
  const cam = camera([850, -150, 1850]), d1 = dart(0, 103, 0.05, 0.25), one = render(cam, [d1], 6), ref = one;
  const two = render(cam, [d1, dart(166, 0, -0.1, 0.15)], 6), shift = (g, s) => g.map((_, i) => g[Math.min(g.length - 1, i + 4 * s)]); // RGBA: s pixels
  const bright = px => px.map((v, i) => i % 4 === 3 ? v : v * 1.15);
  assert.equal(tipOf(cam, bright(one), ref), "none");
  assert.equal(tipOf(cam, shift(ref, cam.w + 1), ref), "none");
  assert.equal(tipOf(cam, render(camera([850.7, -149.6, 1850]), [d1], 6), ref), "none"); // sub-pixel shake
  for (const g of [bright(two), shift(two, cam.w)]) { const [x, y] = tipOf(cam, g, ref); assert(Math.hypot(x - 166, y) < 4, "D6 trotz Belichtung/Wackeln"); }
  for (const sh of [[0.5, 0.5], [1.7, -1.7], [2.5, 1.5]]) { // picture moved by a fraction of a pixel / a few pixels
    const c2 = camera([850, -150, 1850], 400, 400, 1500, sh);
    assert.equal(tipOf(cam, render(c2, [d1], 6), ref), "none", "Wackeln " + sh + " ist kein Wurf");
    const [x, y] = tipOf(cam, render(c2, [d1, dart(166, 0, -0.1, 0.15)], 6), ref);
    assert(Math.hypot(x - 166, y) < 4, "D6 trotz Wackeln " + sh);
  }
}
console.log('alle Tests ok');

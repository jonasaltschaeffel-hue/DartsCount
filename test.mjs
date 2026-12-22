// Run: node test.mjs
import assert from 'node:assert/strict';
import { scoreAt, replay, homography, apply, findTip, botThrow, aimPoint, botAim, label } from './game.js';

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

console.log('alle Tests ok');

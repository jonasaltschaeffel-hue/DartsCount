// Pure game + geometry logic (no DOM). Board coordinates are in mm, origin = bull, y points up.
export const SEGS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
export const R = { bull: 6.35, outer: 15.9, tIn: 99, tOut: 107, dIn: 162, dOut: 170 };
export const BOTS = { 1: { name: 'Anfänger', sigma: 45 }, 2: { name: 'Fortgeschritten', sigma: 28 }, 3: { name: 'Gut', sigma: 17 }, 4: { name: 'Profi', sigma: 9 } };

export function scoreAt(x, y) {
  const r = Math.hypot(x, y);
  if (r <= R.bull) return { seg: 25, mult: 2 };
  if (r <= R.outer) return { seg: 25, mult: 1 };
  if (r > R.dOut) return { seg: 0, mult: 0 };
  const deg = Math.atan2(y, x) * 180 / Math.PI;
  const seg = SEGS[Math.floor((((90 - deg + 9) % 360) + 360) % 360 / 18)];
  return { seg, mult: r >= R.dIn ? 2 : r >= R.tIn && r <= R.tOut ? 3 : 1 };
}

export const value = d => d.seg * d.mult;
export const label = d => !d.seg ? 'Miss' : d.seg === 25 ? (d.mult === 2 ? 'Bull' : '25') : (['', '', 'D', 'T'][d.mult] + d.seg);
export const avg = p => p.thrown ? (p.points / p.thrown * 3).toFixed(1) : '–';

export function aimPoint(seg, mult) {
  if (seg === 25) return mult === 2 ? [0, 0] : [0, 11];
  const a = (90 - SEGS.indexOf(seg) * 18) * Math.PI / 180, r = { 1: 134, 2: 166, 3: 103 }[mult];
  return [r * Math.cos(a), r * Math.sin(a)];
}

// ---------- Modes
// Each mode: init(cfg, i) -> player fields; dart(cfg, s, p, d) -> 'bust' | 'win' | 'end' | undefined;
// optional turnEnd (before p.turns++), over (winner index or null, checked after each turn), aim (bot), view (UI text).
const CR = [20, 19, 18, 17, 16, 15, 25];
const HALVE = [15, 16, 'D', 17, 18, 'T', 19, 20, 'B'];
const outRule = c => c.out ?? (c.doubleOut ? 'double' : 'straight'); // doubleOut: games saved by version 1
const closed = p => CR.every(n => (p.marks[n] || 0) >= 3);
const bestBy = (ps, f) => ps.reduce((b, p, i) => f(p) > f(ps[b]) ? i : b, 0);
const halveHit = (t, d) => t === 'D' ? d.mult === 2 : t === 'T' ? d.mult === 3 : t === 'B' ? d.seg === 25 : d.seg === t;
const tName = t => ({ D: 'Doppel', T: 'Triple', B: 'Bull', 25: 'Bull' })[t] ?? t;
function roundsOver(c, s) {
  const n = MODES[c.mode].rounds;
  return s.players.every(p => !p.alive || p.turns >= n) ? bestBy(s.players, p => p.score) : null;
}
const roundView = (c, p, tgt) => ({ big: p.score, sub: `Runde ${Math.min(p.turns + 1, MODES[c.mode].rounds)}/${MODES[c.mode].rounds} · Ziel ${tName(tgt)}` });
function hitLife(o) { if (--o.score <= 0) o.alive = false; }

export const MODES = {
  x01: {
    title: c => `${c.start}${c.inRule === 'double' ? ' · Double In' : ''}${{ straight: '', double: ' · Double Out', master: ' · Master Out' }[outRule(c)]}`,
    rules: 'Von der Startzahl auf genau 0 spielen. Bei Double Out muss der letzte Dart ein Doppel sein, bei Master Out Doppel oder Triple.',
    init: c => ({ score: c.start, opened: c.inRule !== 'double' }),
    dart(c, s, p, d) {
      if (!p.opened) { if (d.mult !== 2) return; p.opened = true; }
      const rest = p.score - value(d), out = outRule(c);
      const finish = out === 'straight' || d.mult === 2 || (out === 'master' && d.mult === 3);
      if (rest < 0 || (out !== 'straight' && rest === 1) || (rest === 0 && !finish)) return 'bust';
      p.score = rest; p.points += value(d);
      if (rest === 0) return 'win';
    },
    aim(c, s, p) {
      const rest = p.score, out = outRule(c);
      if (!p.opened) return aimPoint(20, 2);
      if (out === 'straight') {
        if (rest <= 20) return aimPoint(rest, 1);
        if (rest === 25 || rest === 50) return aimPoint(25, rest / 25);
        if (rest <= 60 && rest % 3 === 0) return aimPoint(rest / 3, 3);
        if (rest <= 40 && rest % 2 === 0) return aimPoint(rest / 2, 2);
        if (rest <= 60) return aimPoint(20, 1);
      } else {
        if (rest === 50) return aimPoint(25, 2);
        if (rest <= 40 && rest % 2 === 0) return aimPoint(rest / 2, 2);
        if (out === 'master' && rest <= 60 && rest % 3 === 0) return aimPoint(rest / 3, 3);
        if (rest <= 40) return aimPoint(1, 1); // odd: leave an even rest
        if (rest <= 60) return aimPoint(rest - 40, 1); // leave D20
      }
      return aimPoint(20, 3);
    },
    view: (c, p) => ({ big: p.score, sub: `${p.opened ? 'Ø ' + avg(p) : 'Braucht Doppel zum Start'} · ${p.thrown} Darts` }),
  },
  cricket: {
    title: c => c.cut ? 'Cut Throat Cricket' : 'Cricket',
    rules: '15 bis 20 und Bull je dreimal treffen (Doppel = 2, Triple = 3). Weitere Treffer auf eigenen geschlossenen Zahlen geben Punkte, solange ein Gegner sie offen hat. Bei Cut Throat gehen die Punkte an die Gegner, wenig Punkte gewinnt.',
    init: () => ({ score: 0, marks: {} }),
    dart(c, s, p, d) {
      if (CR.includes(d.seg)) {
        const have = p.marks[d.seg] || 0, extra = Math.max(0, have + d.mult - 3);
        p.marks[d.seg] = Math.min(3, have + d.mult);
        const open = s.players.filter(o => o !== p && (o.marks[d.seg] || 0) < 3);
        if (extra && c.cut) open.forEach(o => o.score += extra * d.seg);
        else if (extra && open.length) p.score += extra * d.seg;
      }
      if (closed(p) && s.players.every(o => o === p || (c.cut ? p.score <= o.score : p.score >= o.score))) return 'win';
    },
    aim(c, s, p) {
      const n = CR.find(n => (p.marks[n] || 0) < 3) ?? CR.find(n => s.players.some(o => (o.marks[n] || 0) < 3)) ?? 20;
      return n === 25 ? aimPoint(25, 2) : aimPoint(n, 3);
    },
    view: (c, p) => ({ big: p.score, sub: CR.map(n => `${n === 25 ? 'B' : n}${'·/X●'[p.marks[n] || 0]}`).join(' ') }),
  },
  atc: {
    title: () => 'Around the Clock',
    rules: '1 bis 20 der Reihe nach treffen, dann Bull. Wer zuerst durch ist, gewinnt.',
    init: () => ({ score: 1 }),
    dart(c, s, p, d) {
      if (d.seg === (p.score === 21 ? 25 : p.score)) p.score++;
      if (p.score === 22) return 'win';
    },
    aim: (c, s, p) => p.score === 21 ? aimPoint(25, 2) : aimPoint(p.score, 1),
    view: (c, p) => ({ big: p.score > 21 ? '✓' : tName(p.score === 21 ? 'B' : p.score), sub: `Ziel · ${p.thrown} Darts` }),
  },
  shanghai: {
    title: () => 'Shanghai', rounds: 7,
    rules: '7 Runden, in Runde n zählt nur die Zahl n (mit Multiplikator). Single, Doppel und Triple der Zahl in einer Aufnahme (Shanghai) gewinnt sofort, sonst die meisten Punkte.',
    init: () => ({ score: 0 }),
    dart(c, s, p, d) {
      const t = p.turns + 1;
      if (d.seg !== t) return;
      p.score += value(d);
      const m = s.turn.filter(x => x.seg === t).map(x => x.mult);
      if ([1, 2, 3].every(k => m.includes(k))) return 'win';
    },
    over: roundsOver,
    aim: (c, s, p) => aimPoint(p.turns + 1, 3),
    view: (c, p) => roundView(c, p, p.turns + 1),
  },
  highscore: {
    title: () => 'High Score', rounds: 10,
    rules: '10 Aufnahmen, alles zählt. Die meisten Punkte gewinnen.',
    init: () => ({ score: 0 }),
    dart(c, s, p, d) { p.score += value(d); p.points += value(d); },
    over: roundsOver,
    aim: () => aimPoint(20, 3),
    view: (c, p) => ({ big: p.score, sub: `Runde ${Math.min(p.turns + 1, 10)}/10 · Ø ${avg(p)}` }),
  },
  bobs27: {
    title: () => "Bob's 27", rounds: 21,
    rules: 'Start mit 27 Punkten. Runde für Runde auf D1 bis D20, dann Bull-Doppel. Jeder Treffer gibt den Wert des Doppels, eine Runde ohne Treffer zieht ihn ab. Wer auf 0 oder darunter fällt, scheidet aus.',
    init: () => ({ score: 27 }),
    dart(c, s, p, d) { const t = p.turns + 1, n = t === 21 ? 25 : t; if (d.seg === n && d.mult === 2) p.score += 2 * n; },
    turnEnd(c, s, p) {
      const t = p.turns + 1, n = t === 21 ? 25 : t;
      if (!s.turn.some(d => d.seg === n && d.mult === 2)) { p.score -= 2 * n; if (p.score <= 0) p.alive = false; }
    },
    over: roundsOver,
    aim: (c, s, p) => p.turns === 20 ? aimPoint(25, 2) : aimPoint(p.turns + 1, 2),
    view: (c, p) => p.alive ? roundView(c, p, (p.turns + 1 === 21 ? 'B' : 'D' + (p.turns + 1))) : { big: p.score, sub: 'Ausgeschieden' },
  },
  halveit: {
    title: () => 'Halve It', rounds: HALVE.length,
    rules: 'Start mit 40 Punkten. Jede Runde hat ein Ziel (15, 16, ein Doppel, 17, 18, ein Triple, 19, 20, Bull). Treffer zählen ihren Wert, eine Runde ohne Treffer halbiert die Punkte.',
    init: () => ({ score: 40 }),
    dart(c, s, p, d) { if (halveHit(HALVE[p.turns], d)) p.score += value(d); },
    turnEnd(c, s, p) { if (!s.turn.some(d => halveHit(HALVE[p.turns], d))) p.score = Math.ceil(p.score / 2); },
    over: roundsOver,
    aim(c, s, p) { const t = HALVE[p.turns]; return t === 'D' ? aimPoint(20, 2) : t === 'T' ? aimPoint(20, 3) : t === 'B' ? aimPoint(25, 2) : aimPoint(t, 3); },
    view: (c, p) => roundView(c, p, HALVE[Math.min(p.turns, HALVE.length - 1)]),
  },
  killer: {
    title: () => 'Killer', minPlayers: 2,
    rules: 'Jeder bekommt eine Zahl und 3 Leben. Wer sein eigenes Doppel trifft, wird Killer. Killer nehmen mit dem Doppel eines Gegners diesem ein Leben, das eigene Doppel kostet sie selbst eins. Wer zuletzt übrig ist, gewinnt.',
    init: (c, i) => ({ score: 3, num: c.numbers[i], killer: false }),
    dart(c, s, p, d) {
      if (d.mult !== 2) return;
      if (d.seg === p.num) { if (p.killer) hitLife(p); else p.killer = true; }
      else if (p.killer) s.players.filter(o => o.alive && o.num === d.seg).forEach(hitLife);
      const alive = s.players.filter(o => o.alive);
      if (alive.length === 1) s.winner = s.players.indexOf(alive[0]);
      if (!p.alive) return 'end';
    },
    aim(c, s, p) {
      if (!p.killer) return aimPoint(p.num, 2);
      const foes = s.players.filter(o => o !== p && o.alive);
      return aimPoint(foes.reduce((a, o) => o.score < a.score ? o : a).num, 2);
    },
    view: (c, p) => ({ big: p.alive ? '♥'.repeat(p.score) : '✕', sub: `Nummer ${p.num}${p.killer ? ' · Killer' : ''}${p.alive ? '' : ' · Raus'}` }),
  },
};

export function killerNumbers(n, rand = Math.random) {
  const a = SEGS.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}

// ---------- Game state is always rebuilt from the list of darts, so undo = drop the last dart.
export function newState(cfg) {
  return { cur: 0, turn: [], snap: null, last: null, winner: null,
    players: cfg.players.map((_, i) => ({ thrown: 0, points: 0, turns: 0, alive: true, ...MODES[cfg.mode].init(cfg, i) })) };
}

export function addDart(cfg, s, d) {
  if (s.winner !== null) return s;
  const p = s.players[s.cur];
  if (!s.turn.length) s.snap = JSON.parse(JSON.stringify(p));
  s.turn.push(d); p.thrown++;
  const res = MODES[cfg.mode].dart(cfg, s, p, d);
  if (res === 'bust') Object.assign(p, s.snap, { thrown: p.thrown });
  if (res === 'win') s.winner = s.cur;
  if (res || s.winner !== null || s.turn.length === 3) endTurn(cfg, s, res === 'bust');
  return s;
}

function endTurn(cfg, s, bust) {
  const m = MODES[cfg.mode], p = s.players[s.cur];
  m.turnEnd?.(cfg, s, p);
  p.turns++; p.lastTurn = s.turn; p.lastBust = bust;
  s.last = { player: s.cur, darts: s.turn, bust };
  s.turn = [];
  if (s.winner === null) s.winner = m.over?.(cfg, s) ?? null;
  if (s.winner !== null || !s.players.some(o => o.alive)) return;
  do s.cur = (s.cur + 1) % s.players.length; while (!s.players[s.cur].alive);
}

// X01 finish with at most n darts: fewest darts, high scores first; the last dart obeys the out rule. null if none.
const ALL = [...[3, 2, 1].flatMap(m => Array.from({ length: 20 }, (_, i) => ({ seg: 20 - i, mult: m }))), { seg: 25, mult: 2 }, { seg: 25, mult: 1 }]
  .sort((a, b) => value(b) - value(a));
export function checkout(rest, out, n = 3) {
  const fin = ALL.filter(d => out === "straight" || d.mult === 2 || (out === "master" && d.mult === 3))
    .sort((a, b) => (out === "straight" ? a.mult - b.mult : 0)); // straight out: finish on a single where possible
  const go = (r, k) => { const f = fin.find(d => value(d) === r); if (f) return [f]; if (k < 2) return null;
    for (const d of ALL) if (value(d) < r) { const t = go(r - value(d), k - 1); if (t) return [d, ...t]; } return null; };
  for (let k = 1; k <= n; k++) { const c = go(rest, k); if (c) return c; }
  return null;
}

export const replay = (cfg, darts) => darts.reduce((s, d) => addDart(cfg, s, d), newState(cfg));

// ---------- Bots: pick the mode's aim point, then scatter it with gaussian noise (sigma in mm).
export const botAim = (cfg, s) => MODES[cfg.mode].aim(cfg, s, s.players[s.cur]);

export function botThrow([ax, ay], sigma, rand = Math.random) {
  const g = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const x = ax + g() * sigma, y = ay + g() * sigma;
  return { ...scoreAt(x, y), x, y };
}

// ---------- Camera geometry
// 4-point homography (DLT): returns H (flat 3x3) mapping src[i] -> dst[i].
export function homography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  return [...solve(A, b), 1];
}

// Solves A x = b (gaussian elimination with partial pivoting); modifies A and b.
function solve(A, b) {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let m = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
    [A[c], A[m]] = [A[m], A[c]]; [b[c], b[m]] = [b[m], b[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const h = Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * h[k];
    h[r] = s / A[r][r];
  }
  return h;
}

// Normalised image box [x0, y0, x1, y1] around the board incl. flights sticking out (r = 260 mm), clamped to the frame.
export function boardBox(Hinv) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < 36; i++) {
    const a = i / 18 * Math.PI, [x, y] = apply(Hinv, 260 * Math.cos(a), 260 * Math.sin(a));
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return [Math.max(0, x0), Math.max(0, y0), Math.min(1, x1), Math.min(1, y1)];
}

// Camera zoom (around the frame centre) that makes the box fill ~90% of the frame without cutting it off.
export function zoomFor([x0, y0, x1, y1]) {
  const off = Math.max(0.5 - x0, x1 - 0.5, 0.5 - y0, y1 - 0.5);
  return Math.max(1, 0.45 / off);
}

// ---------- Automatic board detection (no manual calibration)
// Pixel class: 1 = red, 2 = green (the double/triple rings and the bull), 0 = anything else.
// Hue/saturation based, so it works in dim or tinted light; a light blur first evens out camera noise.
export function colorClass(px, w, h) {
  const c = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, v = k => 2 * px[4 * i + k] + px[4 * i - 4 + k] + px[4 * i + 4 + k] + px[4 * (i - w) + k] + px[4 * (i + w) + k]; // = 6x mean
    const r = v(0), g = v(1), b = v(2), mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
    if (mx < 6 * 20 || d < 6 * 22 || d < 0.35 * mx) continue; // too dark or too grey (black/white segments, wall, noise)
    const hue = mx === r ? ((g - b) / d + 6) % 6 * 60 : mx === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
    if (hue < 12 || hue > 335) c[i] = 1; // red; wood and skin (hue 20-30) stay out
    else if (hue > 75 && hue < 185) c[i] = 2; // green, also bluish under cold light
  }
  const out = new Uint8Array(w * h); // keep only pixels with a same-colour neighbour: rings are connected, noise is not
  for (let i = w; i < w * h - w; i++) if (c[i] && (c[i - 1] === c[i] || c[i + 1] === c[i] || c[i - w] === c[i] || c[i + w] === c[i])) out[i] = c[i];
  return out;
}

// Least-squares conic x² + Bxy + Cy² + Dx + Ey + F = 0 -> ellipse a·dx² + 2b·dx·dy + c·dy² = 1 around (x0, y0).
function fitEllipse(pts) {
  const N = Array.from({ length: 5 }, () => Array(5).fill(0)), v = Array(5).fill(0);
  for (const [x, y] of pts) {
    const row = [x * y, y * y, x, y, 1];
    for (let i = 0; i < 5; i++) { v[i] -= row[i] * x * x; for (let j = 0; j < 5; j++) N[i][j] += row[i] * row[j]; }
  }
  const [B, C, D, E, F] = solve(N, v), det = 4 * C - B * B;
  if (!(det > 0)) return null;
  const x0 = (B * E - 2 * C * D) / det, y0 = (B * D - 2 * E) / det;
  const k = -(x0 * x0 + B * x0 * y0 + C * y0 * y0 + D * x0 + E * y0 + F);
  return k > 0 ? { x0, y0, a: 1 / k, b: B / 2 / k, c: C / k } : null;
}

// Finds the board in an RGBA frame by its red/green rings. Returns the image points (normalised 0..1) of the
// outer double ring at 20, 6, 3 and 11 — the same 4 points `homography` expects — or null if no board is seen.
// diag (optional) receives the colour mask and why the search failed, for the on-screen hint.
// shortcut: assumes 20 is roughly at the top (±18°); perspective is only corrected when the red bull is visible.
export function detectBoard(px, w, h, diag = {}) {
  const cls = diag.cls = colorClass(px, w, h), xs = [], ys = [], fail = (reason, n) => { Object.assign(diag, { reason, n }); return null; };
  for (let i = 0; i < cls.length; i++) if (cls[i]) { xs.push(i % w); ys.push((i / w) | 0); }
  if (xs.length < w * h * 0.001) return fail("farbe", xs.length / (w * h)); // a far-away board covers only ~0.3% of the frame with red/green
  const med = a => a.sort((p, q) => p - q)[a.length >> 1];
  let cx = med(xs), cy = med(ys), e = null, good = [], seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; // fixed seed: same frame, same result
  const qOf = (f, x, y) => { const u = x - f.x0, v = y - f.y0; return Math.sqrt(f.a * u * u + 2 * f.b * u * v + f.c * v * v); };
  for (let pass = 0; pass < 2; pass++) { // second pass casts the rays from the fitted centre
    const cand = []; // [ray, x, y]: outer edge of a narrow coloured run with a run inside it at the triple ring's radius
    for (let k = 0; k < 120; k++) {
      const a = k / 60 * Math.PI, dx = Math.cos(a), dy = Math.sin(a), runs = [];
      for (let r = 0; ; r++) {
        const x = Math.round(cx + dx * r), y = Math.round(cy + dy * r);
        if (x < 0 || y < 0 || x >= w || y >= h) break;
        if (!cls[y * w + x]) continue;
        const last = runs[runs.length - 1];
        if (last && r - last[1] <= 2) last[1] = r; else runs.push([r, r]);
      }
      for (let j = 1; j < runs.length; j++) {
        const [d0, d] = runs[j]; // the double ring is 8 mm of 170 mm; wide bands are a frame, wall or cabinet
        if (d - d0 <= 0.12 * d + 2 && runs.slice(0, j).some(([, t]) => Math.abs(t / d - R.tOut / R.dOut) < 0.1)) cand.push([k, cx + dx * d, cy + dy * d]);
      }
    }
    if (cand.length < 12) return fail("ringe", cand.length);
    // RANSAC: the double ring is the ellipse most rays agree on; frames, wood or noise do not line up on one
    const inliers = f => {
      const byRay = new Map();
      for (const [k, x, y] of cand) { const err = Math.abs(qOf(f, x, y) - 1); if (err < 0.04 && !(byRay.get(k)?.[0] <= err)) byRay.set(k, [err, x, y]); }
      return [...byRay.values()].map(([, x, y]) => [x, y]);
    };
    let bestIn = [];
    for (let it = 0; it < 300; it++) {
      const f = fitEllipse(Array.from({ length: 5 }, () => cand[Math.floor(rnd() * cand.length)].slice(1)));
      if (!f) continue;
      const inl = inliers(f);
      if (inl.length > bestIn.length) bestIn = inl;
    }
    if (bestIn.length < 30) return fail("ringe", bestIn.length);
    e = fitEllipse(bestIn);
    if (!e) return fail("ringe", 0);
    good = inliers(e);
    e = fitEllipse(good) || e;
    cx = e.x0; cy = e.y0;
  }
  // Perspective: the bull (red centre) marks the true board centre. Its polar line w.r.t. the ring ellipse is the
  // image of the line at infinity; sending that line back to infinity (rect) leaves an affine view, which the
  // ellipse -> circle mapping below handles exactly. Without a visible bull this stays affine.
  let p = 0, q = 0, sx = 0, sy = 0, nb = 0, bx = 0, by = 0;
  const rb = 0.2 / Math.sqrt(Math.sqrt(e.a * e.c - e.b * e.b)); // 20% of the ring radius: only the bull is red there
  for (let y = Math.ceil(e.y0 - rb); y <= e.y0 + rb; y++) for (let x = Math.ceil(e.x0 - rb); x <= e.x0 + rb; x++)
    if (x >= 0 && y >= 0 && x < w && y < h && (x - e.x0) ** 2 + (y - e.y0) ** 2 < rb * rb && cls[y * w + x] === 1) { sx += x; sy += y; nb++; }
  if (nb >= 3) {
    bx = sx / nb; by = sy / nb;
    const D = -(e.a * e.x0 + e.b * e.y0), E = -(e.b * e.x0 + e.c * e.y0), F = e.a * e.x0 ** 2 + 2 * e.b * e.x0 * e.y0 + e.c * e.y0 ** 2 - 1;
    const l0 = e.a * bx + e.b * by + D, l1 = e.b * bx + e.c * by + E, lb = l0 * bx + l1 * by + D * bx + E * by + F; // polar line, value at the bull
    p = l0 / lb; q = l1 / lb; // rect keeps the bull fixed and undistorted there, so "20 at the top" still holds
    const er = fitEllipse(good.map(([x, y]) => { const k = p * (x - bx) + q * (y - by) + 1; return [(x - bx) / k, (y - by) / k]; }));
    if (er) e = er; else p = q = bx = by = 0;
  }
  const unrect = (u, v) => { const k = 1 - p * u - q * v; return [u / k + bx, v / k + by]; };
  // S = sqrt([[a,b],[b,c]]) maps the ellipse to the unit circle; board(u) = 170·Rot(phi)·Flip·S·(p - c)
  const s = Math.sqrt(e.a * e.c - e.b * e.b), t = Math.sqrt(e.a + e.c + 2 * s);
  const S = [(e.a + s) / t, e.b / t, (e.c + s) / t], dS = S[0] * S[2] - S[1] * S[1];
  const toImg = (bx, by, phi) => { // inverse map: board mm -> image px
    const c = Math.cos(-phi), sn = Math.sin(-phi), ux = (c * bx - sn * by) / R.dOut, uy = -(sn * bx + c * by) / R.dOut;
    return unrect(e.x0 + (S[2] * ux - S[1] * uy) / dS, e.y0 + (-S[1] * ux + S[0] * uy) / dS);
  };
  // rotation: match the red/green pattern of the doubles and triples (20 is red); one period = 36°
  const scores = [];
  for (let deg = -18; deg < 18; deg++) {
    let score = 0;
    for (let i = 0; i < 20; i++) for (const r of [166, 103]) for (const o of [-7, 0, 7]) {
      const a = (90 - i * 18 + o) * Math.PI / 180, [x, y] = toImg(r * Math.cos(a), r * Math.sin(a), deg * Math.PI / 180).map(Math.round);
      const want = i % 2 ? 2 : 1; // tolerate 1 px (perspective, blur): look at the pixel and its 4 neighbours
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1 && [0, 1, -1, w, -w].some(o => cls[y * w + x + o] === want)) score++;
    }
    scores.push([score, deg]);
  }
  const best = Math.max(...scores.map(s => s[0])), ties = scores.filter(s => s[0] === best).map(s => s[1]);
  if (best < 120 * 0.6) return fail("muster", best / 120); // too few matching ring samples: not a dartboard
  const phi = ties.reduce((a, b) => a + b, 0) / ties.length * Math.PI / 180; // centre of the best plateau
  // cross-check: the single areas between the rings must not be red/green, else the scale is wrong
  let plain = 0;
  for (let i = 0; i < 40; i++) for (const r of [60, 135]) {
    const a = (i * 9 + 4.5) * Math.PI / 180, [x, y] = toImg(r * Math.cos(a), r * Math.sin(a), phi).map(Math.round);
    if (x >= 0 && y >= 0 && x < w && y < h && !cls[y * w + x]) plain++;
  }
  if (plain < 80 * 0.8) return fail("muster", plain / 80);
  return [[0, R.dOut], [R.dOut, 0], [0, -R.dOut], [-R.dOut, 0]].map(([bx, by]) => { const [x, y] = toImg(bx, by, phi); return [x / w, y / h]; });
}

export function apply(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}

// Dart tip from the changed-pixel blob. Long blob (dart seen from the side): thin end along the main axis, the
// flight being the wide end. Short blob (seen from the front, flight covers most): the direction in which a thin
// point sticks out of the blob farthest; if none does, the dart is seen end-on and the flight hides the point.
// With the change map D (per pixel: how much it changed) it walks past the blob: the steel point is only 1-2 px
// wide and fails the blob threshold, so the blob alone ends at the barrel, up to 2 cm from where the point sits.
export function findTip(pts, D, w, h, thr = 14, W = D) { // W: stricter map for the faint (averaged) steps // thr: change that still counts as the point (above camera noise)
  const n = pts.length;
  let mx = 0, my = 0, cxx = 0, cyy = 0, cxy = 0;
  for (const [x, y] of pts) { mx += x; my += y; }
  mx /= n; my /= n;
  for (const [x, y] of pts) { cxx += (x - mx) ** 2; cyy += (y - my) ** 2; cxy += (x - mx) * (y - my); }
  const tr = cxx + cyy, det = cxx * cyy - cxy * cxy, s = Math.sqrt(Math.max(0, tr * tr / 4 - det)), long = tr / 2 + s > 6 * (tr / 2 - s);
  // step along (vx, vy); a change within 2 px of the line is still the point, and the walk re-centres on it, so a
  // slightly wrong direction still follows the point to its end. Returns the end and how far it got.
  // A pale point on a pale field is faint pixel by pixel, but not summed along its line: so a step also counts while
  // the last 6 steps average above half the threshold (soft; not while still choosing among directions).
  const walk = (x, y, vx, vy, soft = true) => {
    let cx = x, cy = y, tx = x, ty = y, len = 0;
    const recent = [];
    if (D) for (let k = 1, miss = 0; k < 80 && miss < 9; k++) {
      cx += vx; cy += vy;
      let best = 0, bo = 0, faint = 0;
      for (const o of [0, -1, 1, -2, 2]) {
        const px = Math.round(cx - o * vy), py = Math.round(cy + o * vx), i = py * w + px, ok = px >= 0 && py >= 0 && px < w && py < h;
        if (ok && D[i] > best) { best = D[i]; bo = o; }
        if (ok) faint = Math.max(faint, W[i]);
      }
      recent.push(Math.min(faint, 2 * thr)); if (recent.length > 6) recent.shift();
      const strong = best > thr, weak = soft && faint > thr / 2 && recent.length === 6 && recent.reduce((a, b) => a + b, 0) / 6 > thr / 2;
      if (!strong && !weak) { miss++; continue; }
      miss = 0;
      if (strong) { cx -= bo * vy * 0.5; cy += bo * vx * 0.5; } // re-centre only on a clear pixel
      tx = cx; ty = cy; len = k;
    }
    return [tx, ty, len];
  };
  // outermost blob pixel near the line from the centre in direction (vx, vy)
  const edge = (vx, vy) => pts.reduce((b, [x, y]) => { const t = (x - mx) * vx + (y - my) * vy; return Math.abs((x - mx) * vy - (y - my) * vx) <= 2 && t > b[2] ? [x, y, t] : b; }, [mx, my, -Infinity]);
  if (long) {
    const a = Math.atan2(2 * cxy, cxx - cyy) / 2;
    let vx = Math.cos(a), vy = Math.sin(a);
    const t = pts.map(([x, y]) => (x - mx) * vx + (y - my) * vy).sort((p, q) => p - q);
    const lo = t[0], hi = t[n - 1], band = (hi - lo) * 0.3;
    const nLo = t.filter(v => v < lo + band).length, nHi = t.filter(v => v > hi - band).length;
    // the tip end is where a thin line (the steel point) carries on out of the blob; the flight end has none. Only if
    // neither or both do, the narrower end wins (a flight over an older dart's flight can look narrow).
    const lo1 = t[Math.floor(n * 0.01)], hi1 = t[Math.ceil(n * 0.99) - 1];
    const atLo = walk(mx + lo1 * vx, my + lo1 * vy, -vx, -vy, false), atHi = walk(mx + hi1 * vx, my + hi1 * vy, vx, vy, false);
    const loIsTip = atLo[2] >= 4 && atHi[2] < 2 ? true : atHi[2] >= 4 && atLo[2] < 2 ? false : nLo < nHi;
    return (loIsTip ? walk(mx + lo1 * vx, my + lo1 * vy, -vx, -vy) : walk(mx + hi1 * vx, my + hi1 * vy, vx, vy)).slice(0, 2);
  }
  let best = { len: 0 };
  for (let k = 0; k < 24; k++) {
    const vx = Math.cos(k * Math.PI / 12), vy = Math.sin(k * Math.PI / 12), [x, y] = edge(vx, vy), len = walk(x, y, vx, vy, false)[2];
    if (len > best.len) best = { len, x, y, vx, vy };
  }
  if (best.len < 3) return [mx, my]; // nothing sticks out: seen end-on, the flight hides the point
  return walk(best.x, best.y, best.vx, best.vy).slice(0, 2);
}

// New dart between two still RGBA frames (px = now, rpx = before), only inside mask (pixel indices).
// Returns { kind: "dart" | "none" (nothing new) | "big" (light, person: take px as the new reference), tip (px), dx, dy (shift of
// the picture since rpx, px, to a fraction of a pixel) }. Colour, not grey: a grey barrel on the red double ring has almost the same brightness.
// The iPhone shifts the picture by a few pixels (shake, stabilisation) and re-exposes after an arm was in view;
// both would light up every edge of the board as "new", so rpx is first aligned to px in position and brightness.
export function findDart(px, rpx, mask, w, h) {
  const med = a => a.sort((p, q) => p - q)[a.length >> 1], lum = (a, i) => a[4 * i] * 0.3 + a[4 * i + 1] * 0.59 + a[4 * i + 2] * 0.11;
  let fit = { err: Infinity };
  const errs = new Map(), samp = []; // sample pixels far enough from the border for every shift tried
  for (let k = 0; k < mask.length; k += 19) { const x = mask[k] % w, y = (mask[k] / w) | 0; if (x > 4 && y > 4 && x < w - 5 && y < h - 5) samp.push(mask[k]); }
  const gain = med(samp.filter(i => lum(rpx, i) > 30).map(i => lum(px, i) / lum(rpx, i))) || 1; // exposure; a shift hardly changes it
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const o = dy * w + dx;
    let err = 0;
    for (const i of samp) err += Math.abs(lum(px, i) - gain * lum(rpx, i + o));
    err /= samp.length; // mean, not median: only edges tell shifts apart
    errs.set(dx + "," + dy, err);
    if (err < fit.err) fit = { err, dx, dy, gain };
  }
  fit.noise = med(samp.map(i => Math.abs(lum(px, i) - gain * lum(rpx, i + fit.dy * w + fit.dx))));
  // sub-pixel: vertex of the parabola through the errors left/right (up/down) of the best whole-pixel shift
  const sub = (a, b) => { const e0 = fit.err, e1 = errs.get(a), e2 = errs.get(b), c = e1 - 2 * e0 + e2; return !(c > 0) ? 0 : Math.max(-0.5, Math.min(0.5, (e1 - e2) / (2 * c))); };
  const dx = fit.dx + sub(fit.dx - 1 + "," + fit.dy, fit.dx + 1 + "," + fit.dy), dy = fit.dy + sub(fit.dx + "," + (fit.dy - 1), fit.dx + "," + (fit.dy + 1));
  const rc = new Float32Array(w * h * 3); // aligned reference, RGB, bilinear at the sub-pixel shift
  const ix = Math.floor(dx), iy = Math.floor(dy), fx = dx - ix, fy = dy - iy;
  for (let y = Math.max(0, -iy); y < Math.min(h, h - iy - 1); y++) for (let x = Math.max(0, -ix); x < Math.min(w, w - ix - 1); x++) {
    const j = 4 * ((y + iy) * w + x + ix), i = 3 * (y * w + x);
    for (let c = 0; c < 3; c++) rc[i + c] = fit.gain * ((rpx[j + c] * (1 - fx) + rpx[j + 4 + c] * fx) * (1 - fy) + (rpx[j + 4 * w + c] * (1 - fx) + rpx[j + 4 * w + 4 + c] * fx) * fy);
  }
  const dist = (i, j) => Math.max(Math.abs(px[4 * i] - rc[3 * j]), Math.abs(px[4 * i + 1] - rc[3 * j + 1]), Math.abs(px[4 * i + 2] - rc[3 * j + 2]));
  const rdist = (i, j) => Math.max(Math.abs(rc[3 * i] - rc[3 * j]), Math.abs(rc[3 * i + 1] - rc[3 * j + 1]), Math.abs(rc[3 * i + 2] - rc[3 * j + 2]));
  const thr = Math.max(30, 6 * fit.noise);
  // D: differs from EVERY pixel around its old place (a dart is new there, an edge moved by a fraction of a pixel is not).
  // E (finer, for the 1-2 px steel point): change minus what half a pixel of shift can do at an edge, and at most
  // twice D, so an edge left over from the shift (D about 0) never passes for the point.
  // W (for the faint, averaged steps of the point): change minus the whole edge, so no shift residue adds up.
  const D = new Float32Array(w * h), E = new Float32Array(w * h), W = new Float32Array(w * h), P = new Float32Array(w * h), on = new Uint8Array(w * h);
  for (const i of mask) P[i] = dist(i, i);
  const noise = med(Array.from({ length: mask.length / 13 | 0 }, (_, k) => P[mask[13 * k]])); // typical colour change of an unchanged pixel
  const thrTip = Math.max(14, 2.5 * noise); // < thr; D, E <= P, so below thrTip nothing can count
  for (const i of mask) {
    if (P[i] <= thrTip / 2) { D[i] = P[i]; continue; } // E only matters from half thrTip up (summed along the point)
    let m = Infinity, grad = 0;
    for (const j of [i, i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) { m = Math.min(m, dist(i, j)); grad = Math.max(grad, rdist(i, j)); }
    D[i] = m; E[i] = Math.min(P[i] - 0.25 * grad, 2 * m); W[i] = Math.min(P[i] - grad, 2 * m);
  }
  const out = kind => ({ kind, dx, dy });
  let total = 0;
  for (const i of mask) if (D[i] > thr && (D[i - 1] > thr) + (D[i + 1] > thr) + (D[i - w] > thr) + (D[i + w] > thr) >= 2) { on[i] = 1; total++; }
  const pxPerMm = Math.sqrt(mask.length / (Math.PI * 260 * 260)); // mask = 260 mm around the board
  if (total < mask.length * 0.001) return out("none");
  // one dart changes at most ~2200 mm² of the picture (simulated from all sides); more is a person, light, or darts pulled
  if (total > 3200 * pxPerMm ** 2) return out("big");
  // connected blobs; the dart is the biggest one plus pieces close to it (a flight over red can split it)
  const comps = [], seen = new Uint8Array(w * h);
  for (const i of mask) if (on[i] && !seen[i]) {
    const c = [i]; seen[i] = 1;
    for (let k = 0; k < c.length; k++) for (const j of [c[k] - 1, c[k] + 1, c[k] - w, c[k] + w]) if (on[j] && !seen[j]) { seen[j] = 1; c.push(j); }
    comps.push(c);
  }
  comps.sort((a, b) => b.length - a.length);
  // a dart covers at least ~2 cm² of the picture (seen end-on: the flight); compression and shake leave only crumbs
  if (comps[0].length < 200 * pxPerMm ** 2) return out("none");
  const box = c => { let x0 = w, y0 = h, x1 = 0, y1 = 0; for (const i of c) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; };
  // pieces of the same dart lie within a dart's length (16 cm) of the biggest piece: barrel and flight often split.
  // They are real pieces (a barrel alone can be 30 px); crumbs left by a shifted edge are smaller and would tilt the axis.
  const [x0, y0, x1, y1] = box(comps[0]), reach = 160 * pxPerMm, minPiece = Math.max(10, 0.04 * comps[0].length);
  const kept = comps.filter(c => { const [a, b, cc, dd] = box(c); return c.length >= minPiece && a < x1 + reach && cc > x0 - reach && b < y1 + reach && dd > y0 - reach; }).flat();
  // the strict map erodes the thin shaft and point, which tilts the axis: take the dart's pixels from the plain
  // difference, but only within 2 px of the blob (elsewhere it also holds edges moved by a fraction of a pixel)
  const near = new Uint8Array(w * h), pts = [], big = i => P[i] > thr;
  for (const i of kept) for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) near[i + oy * w + ox] = 1;
  for (const i of mask) if (near[i] && big(i) && big(i - 1) + big(i + 1) + big(i - w) + big(i + w) >= 2) pts.push([i % w, (i / w) | 0]);
  return { ...out("dart"), tip: findTip(pts, E, w, h, thrTip, W) };
}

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
  p.turns++;
  s.last = { player: s.cur, darts: s.turn, bust };
  s.turn = [];
  if (s.winner === null) s.winner = m.over?.(cfg, s) ?? null;
  if (s.winner !== null || !s.players.some(o => o.alive)) return;
  do s.cur = (s.cur + 1) % s.players.length; while (!s.players[s.cur].alive);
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
  const n = 8;
  for (let c = 0; c < n; c++) { // gaussian elimination with partial pivoting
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
  return [...h, 1];
}

export function apply(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}

// Dart tip = thin end of the changed-pixel blob along its main axis (the flight is the wide end).
export function findTip(pts) {
  const n = pts.length;
  let mx = 0, my = 0, cxx = 0, cyy = 0, cxy = 0;
  for (const [x, y] of pts) { mx += x; my += y; }
  mx /= n; my /= n;
  for (const [x, y] of pts) { cxx += (x - mx) ** 2; cyy += (y - my) ** 2; cxy += (x - mx) * (y - my); }
  const a = Math.atan2(2 * cxy, cxx - cyy) / 2, vx = Math.cos(a), vy = Math.sin(a);
  const t = pts.map(([x, y]) => (x - mx) * vx + (y - my) * vy).sort((p, q) => p - q);
  const lo = t[0], hi = t[n - 1], band = (hi - lo) * 0.3;
  const nLo = t.filter(v => v < lo + band).length, nHi = t.filter(v => v > hi - band).length;
  const tip = nLo < nHi ? t[Math.floor(n * 0.01)] : t[Math.ceil(n * 0.99) - 1];
  return [mx + tip * vx, my + tip * vy];
}

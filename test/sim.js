// Testy reguł + symulacje botami.  node test/sim.js [liczbaGier]
const ZT = require('../engine.js');
const IND = require('../industries.js');
const assert = require('assert');
let fails = 0;
const t = (name, fn) => { try { fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '\n       ', e.message); } };

console.log('Walidacja branż');
IND.list.forEach((ind) => t(ind.name, () => {
  const e = ZT.validateIndustry(ind);
  assert.deepStrictEqual(e, []);
  // każda kompetencja przy co najmniej 2 zadaniach (zalecenie części 1)
  const cnt = ind.comps.map(() => 0);
  ind.levels.forEach((L) => L.tasks.forEach((tk) => tk.req.forEach(([c]) => cnt[c]++)));
  cnt.forEach((n, c) => assert.ok(n >= 2, `„${ind.comps[c]}” tylko przy ${n} zadaniu`));
}));
t('dołączanie, edycja branży, usuwanie kompetencji przenumerowuje wymagania', () => {
  let s = ZT.newGame(IND.list[0], [], {}, 5);
  s = ZT.apply(s, { type: 'addPlayer', name: 'Ala', id: 'a' }).state;
  assert.ok(!ZT.apply(s, { type: 'addPlayer', name: 'ala' }).ok);
  s = ZT.apply(s, { type: 'addPlayer', name: 'Bot', bot: true }).state;
  assert.strictEqual(s.players.length, 2);
  s = ZT.apply(s, { type: 'indEdit', op: 'delComp', c: 0 }).state;
  assert.strictEqual(s.industry.comps.length, 9);
  assert.ok(s.industry.levels.every((L) => L.tasks.every((tk) => tk.req.every(([c]) => c >= 0 && c < 9))));
  s = ZT.apply(s, { type: 'indEdit', op: 'set', path: ['levels', 0, 'tasks', 0, 'value'], value: 4 }).state;
  assert.strictEqual(s.industry.levels[0].tasks[0].value, 4);
  assert.ok(!ZT.apply(s, { type: 'indEdit', op: 'set', path: ['settings'], value: 1 }).ok);
});
t('Pusty szablon zgłasza braki', () => assert.ok(ZT.validateIndustry(IND.blank()).length > 5));

console.log('Reguły');
const ind = IND.list[0];
const mk = (seed = 1) => {
  let s = ZT.newGame(ind, [{ name: 'Ala' }, { name: 'Bob' }, { name: 'Cyd' }], {}, seed);
  const comp = (arr) => { const v = ind.comps.map(() => 0); arr.forEach(([c, l]) => (v[c] = l)); return v; };
  const r1 = ZT.apply(s, { type: 'setComps', p: 'p0', comp: comp([[3, 2], [1, 1], [2, 2], [0, 1]]) }); s = r1.state;
  s = ZT.apply(s, { type: 'setComps', p: 'p1', comp: comp([[0, 2], [1, 2], [5, 2]]) }).state;
  s = ZT.apply(s, { type: 'setComps', p: 'p2', comp: comp([[4, 2], [2, 2], [3, 2]]) }).state;
  return ZT.apply(s, { type: 'start', leader: 0 }).state;
};
t('setComps: zła suma i pole 3 odrzucone', () => {
  const s = ZT.newGame(ind, [{}, {}], {}, 1);
  const v = ind.comps.map(() => 0); v[0] = 3; v[1] = 3;
  assert.ok(!ZT.apply(s, { type: 'setComps', p: 'p0', comp: v }).ok);
  v[0] = 2; v[1] = 2;
  assert.ok(/łącznie 6/.test(ZT.apply(s, { type: 'setComps', p: 'p0', comp: v }).error));
});
t('start wymaga gotowości wszystkich', () => {
  const s = ZT.newGame(ind, [{}, {}], {}, 1);
  assert.ok(!ZT.apply(s, { type: 'start' }).ok);
});
t('runda 1: 8 🅽, plansza 6/6/15, ruch lidera', () => {
  const s = mk();
  assert.strictEqual(s.phase, 'play'); assert.strictEqual(s.turn, 0);
  assert.ok(s.players.every((p) => p.n === 8));
  assert.deepStrictEqual(s.board, { vp: 0, mgr: 6, trn: 6, fund: 15 });
});
t('ruch poza kolejką odrzucony', () => assert.ok(!ZT.apply(mk(), { type: 'pass', p: 'p1' }).ok));
t('zadanie bez braków: punkty, żeton, kompetencja rośnie', () => {
  const s = ZT.apply(mk(), { type: 'task', p: 'p0', li: 0, ti: 0 }).state; // kasa: [3,2],[1,1], rośnie 3
  const p = s.players[0];
  assert.strictEqual(p.score, 2); assert.strictEqual(s.board.vp, 2); assert.strictEqual(p.n, 7);
  assert.strictEqual(p.comp[3], 3); assert.strictEqual(s.tokens[0][0], 5); assert.strictEqual(s.turn, 1);
});
t('szkolenie: koszt 🅽, fundusz, akcja przełożonego', () => {
  // komunikatywność (0) metodą Coaching (1): 2/2/P
  const s = ZT.apply(mk(), { type: 'train', p: 'p0', c: 0, m: 1 }).state;
  assert.strictEqual(s.players[0].comp[0], 2); assert.strictEqual(s.players[0].n, 6);
  assert.strictEqual(s.board.fund, 13); assert.strictEqual(s.board.mgr, 5);
});
t('niedozwolona metoda odrzucona', () => assert.ok(!ZT.apply(mk(), { type: 'train', p: 'p0', c: 0, m: 0 }).ok));
t('konsekwencja A: −1 pkt przy braku 1', () => {
  // Doradztwo przy półce [[2,2],[0,2],[1,2]] A, wartość 3; Ala ma 2/1/1 → brak 2 → −3 → min 1
  let s = mk();
  const ev = ZT.evalTask(s, 'p0', 0, 1, []); assert.strictEqual(ev.deficit, 2);
  s = ZT.apply(s, { type: 'task', p: 'p0', li: 0, ti: 1 }).state;
  assert.strictEqual(s.players[0].score, 1);
});
t('zespół: kompetencje się nie sumują (max), pomocnik płaci 1 🅽 i dostaje 1 pkt', () => {
  let s = mk();
  // reklamacja [[1,2],[5,2],[0,2]]: Ala 1/0/1 → brak 3; z Bobem (0:2,1:2,5:2) → 0
  assert.ok(!ZT.evalTask(s, 'p0', 0, 3, []).ok);
  const ev = ZT.evalTask(s, 'p0', 0, 3, ['p1']); assert.strictEqual(ev.deficit, 0);
  s = ZT.apply(s, { type: 'task', p: 'p0', li: 0, ti: 3, helpers: ['p1'] }).state;
  assert.ok(s.pending);
  assert.ok(!ZT.apply(s, { type: 'pass', p: 'p0' }).ok, 'ruch zablokowany podczas zaproszenia');
  s = ZT.apply(s, { type: 'accept', p: 'p1' }).state;
  assert.strictEqual(s.pending, null);
  assert.strictEqual(s.players[0].score, 4); assert.strictEqual(s.players[1].score, 1);
  assert.strictEqual(s.players[1].n, 7); assert.ok(s.players[0].teamed && s.players[1].teamed);
});
t('odrzucenie zaproszenia: ruch nadal należy do zapraszającego', () => {
  let s = ZT.apply(mk(), { type: 'task', p: 'p0', li: 0, ti: 3, helpers: ['p1'] }).state;
  s = ZT.apply(s, { type: 'decline', p: 'p1' }).state;
  assert.strictEqual(s.pending, null); assert.strictEqual(s.turn, 0);
});
t('konsekwencja C: rzut deterministyczny ziarnem', () => {
  const runs = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
    let s = mk(seed); s.players[0].comp[7] = 2; s.players[0].comp[4] = 2; s.players[0].level = 1; // grafik [[7,2],[4,3]] C, brak 1
    s = ZT.apply(s, { type: 'task', p: 'p0', li: 1, ti: 0 }).state;
    return s.last.roll;
  });
  assert.ok(runs.every((r) => r >= 1 && r <= 6)); assert.ok(new Set(runs).size > 1);
});
t('zadanie innego szczebla odrzucone', () => assert.ok(/szczebla II/.test(ZT.apply(mk(), { type: 'task', p: 'p0', li: 1, ti: 0 }).error)));
t('koniec rundy: lider przechodzi w lewo, faza lidera, punkty z toru', () => {
  let s = mk();
  for (let k = 0; k < 3; k++) s = ZT.apply(s, { type: 'pass', p: s.players[s.turn].id }).state;
  assert.strictEqual(s.phase, 'leader'); assert.strictEqual(s.leader, 1); assert.strictEqual(s.round, 2);
  assert.ok(!ZT.apply(s, { type: 'leaderSet', p: 'p0', mgr: 6, trn: 6, fund: 15 }).ok);
  assert.ok(!ZT.apply(s, { type: 'leaderSet', p: 'p1', mgr: 6, trn: 6, fund: 16 }).ok, 'fundusz tylko z szarych pól');
  s = ZT.apply(s, { type: 'leaderSet', p: 'p1', mgr: 2, trn: 9, fund: 30 }).state; // +7 −4 −7
  assert.strictEqual(s.board.vp, -4); assert.strictEqual(s.turn, 1); assert.strictEqual(s.phase, 'play');
});
t('awans: warunki i blokada przed spełnieniem', () => {
  let s = mk();
  for (let k = 0; k < 3; k++) s = ZT.apply(s, { type: 'pass', p: s.players[s.turn].id }).state;
  assert.ok(!ZT.apply(s, { type: 'promote', p: 'p0' }).ok);
  s.players[0].done = [{ lvl: 0, t: 0, clean: true }, { lvl: 0, t: 1, clean: false }, { lvl: 0, t: 0, clean: true }];
  // gotowość: 2 zadania szczebla II z brakiem najwyżej 1 poziomu
  [7, 4, 1, 5, 0].forEach((c) => (s.players[0].comp[c] = 2));
  const ps = ZT.promoStatus(s, 'p0'); assert.ok(ps.ok, JSON.stringify(ps.items));
  s = ZT.apply(s, { type: 'promote', p: 'p0' }).state;
  assert.strictEqual(s.players[0].level, 1);
  assert.ok(!ZT.apply(s, { type: 'promote', p: 'p0' }).ok, 'najwyżej 1 awans na rundę');
});
t('awans na III wymaga pracy w zespole', () => {
  const s = mk(); const p = s.players[0]; p.level = 1;
  p.done = [0, 1, 2].map((tt) => ({ lvl: 1, t: tt, clean: true })); p.comp = p.comp.map(() => 5);
  s.phase = 'leader';
  assert.ok(!ZT.promoStatus(s, 'p0').ok); p.teamed = true; assert.ok(ZT.promoStatus(s, 'p0').ok);
});

// ---------- symulacje ----------
function play(indu, nPlayers, seed, settings, promo) {
  if (promo) { indu = ZT.clone(indu); indu.promo = promo; }
  let s = ZT.newGame(indu, Array.from({ length: nPlayers }, (_, i) => ({ name: 'B' + i, bot: true })), settings, seed);
  let guard = 0, invalid = 0;
  while (s.phase !== 'end' && guard++ < 5000) {
    let acted = false;
    for (const q of s.players) {
      const a = ZT.botAction(s, q.id); if (!a) continue;
      const r = ZT.apply(s, a);
      if (!r.ok) { invalid++; if (invalid > 50) throw new Error('bot: ' + r.error + ' ' + JSON.stringify(a)); continue; }
      s = r.state; acted = true;
      if (a.type === 'leaderSet' || a.type === 'promote') break;
    }
    if (!acted && s.phase === 'setup') { const r = ZT.apply(s, { type: 'start' }); if (!r.ok) throw new Error(r.error); s = r.state; acted = true; }
    if (!acted) throw new Error('zakleszczenie w fazie ' + s.phase + ' tura ' + s.turn + ' pending ' + JSON.stringify(s.pending));
    // niezmienniki
    s.players.forEach((q) => { if (q.n < 0 || q.comp.some((c) => c < 0 || c > 5)) throw new Error('niezmiennik gracza'); });
    if (s.board.fund < 0 || s.board.mgr < 0 || s.board.trn < 0) throw new Error('niezmiennik planszy');
  }
  if (s.phase !== 'end') throw new Error('gra się nie skończyła');
  return s;
}

const N = +process.argv[2] || 200;
const SET = JSON.parse(process.env.SET || '{}');
const PROMO = process.env.PROMO ? JSON.parse(process.env.PROMO) : null;
if (process.env.ONLYSIM) { /* pomiń */ }
console.log(`\nSymulacje: ${N} gier na branżę, 3–5 botów, ${ZT.DEFAULT_SETTINGS.rounds} rund`);
const summary = [];
for (const indu of IND.list) {
  const st = { games: 0, l2: [], l3: [], lv: [0, 0, 0], vp: [], top: [], tasks: 0, team: 0, pen: 0, trains: 0, fail: 0, idle: 0 };
  t(`${indu.name}: ${N} gier bez błędów`, () => {
    for (let g = 0; g < N; g++) {
      const s = play(indu, 3 + (g % 3), 1000 + g, SET, PROMO);
      st.games++;
      s.players.forEach((q) => {
        st.lv[q.level]++;
        if (q.promos[0]) st.l2.push(q.promos[0]); if (q.promos[1]) st.l3.push(q.promos[1]);
      });
      st.vp.push(s.board.vp); st.top.push(ZT.ranking(s)[0].score);
      s.log.forEach((l) => { if (l.k === 'task') { st.tasks++; if (/zespół/.test(l.t)) st.team++; if (/brak/.test(l.t)) st.pen++; } if (l.k === 'train') st.trains++; if (l.k === 'fail') st.fail++; });
    }
  });
  const avg = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '–');
  const P = st.lv.reduce((a, b) => a + b, 0);
  summary.push({ branża: indu.name, 'awans II (runda)': avg(st.l2), 'awans III (runda)': avg(st.l3),
    'kończy na I/II/III %': st.lv.map((x) => Math.round(100 * x / P)).join('/'), 'wynik firmy': avg(st.vp), 'zwycięzca pkt': avg(st.top),
    'zadania z karą %': Math.round(100 * st.pen / st.tasks), 'w zespole %': Math.round(100 * st.team / st.tasks), 'nieudane C': st.fail });
}
console.table(summary);
console.log(fails ? `\n${fails} BŁĘDÓW` : '\nWszystkie testy przeszły.');
process.exit(fails ? 1 : 0);

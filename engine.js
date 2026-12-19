/* Zarządzanie talentami – silnik gry (wspólny dla przeglądarki i testów Node).
   Zasady wg „Gra Zarządzanie talentami, część 1 i 2” (M. Kalinowski) + domyślne zasady awansu. */
(function (root) {
  'use strict';

  const MGR_PTS = { 1: 10, 2: 7, 3: 4, 4: 2, 5: 1, 6: 0, 7: -1, 8: -2, 9: -4, 10: -7 };
  const FUND_PTS = { 3: 7, 6: 4, 9: 2, 12: 1, 15: 0, 18: -1, 21: -2, 24: -3, 27: -5, 30: -7, 33: -10, 36: -15, 39: -20 };
  const LEVEL_NAMES = ['I', 'II', 'III'];
  const VALUE_RANGE = [[1, 5], [3, 7], [6, 10]];
  const CONS = {
    A: { name: 'Niższa wartość rezultatu', d1: '−1 pkt za zadanie (min. 1)', d2: '−3 pkt za zadanie (min. 1)' },
    B: { name: 'Większy nakład pracy', d1: '+1 🅽', d2: '+3 🅽' },
    C: { name: 'Ryzyko niepowodzenia', d1: 'rzut kością: sukces przy 3+', d2: 'rzut kością: sukces przy 5+' },
    D: { name: 'Inne – strata dla firmy', d1: '−2 pkt na planszy głównej', d2: '−4 pkt na planszy głównej' }
  };
  const DEFAULT_PROMO = [
    { minTasks: 3, minDistinct: 2, minClean: 1, readyTasks: 2, slack: 1, needTeam: false },
    { minTasks: 3, minDistinct: 2, minClean: 1, readyTasks: 2, slack: 1, needTeam: true }
  ];
  const DEFAULT_SETTINGS = {
    rounds: 8, nPerRound: 8, startPoints: 6, startMax: 2,
    freqMode: 'runda',          // 'runda' – żetony zadań odnawiane co rundę; 'gra' – na całą grę
    helperCost: 1, helperPts: 1, // pomocnik w zespole wydaje 1 🅽 i dostaje 1 pkt
    startMgr: 6, startTrn: 6, startFund: 15
  };

  const clone = (o) => JSON.parse(JSON.stringify(o));

  function rand(state) { // mulberry32, ziarno w stanie (deterministyczne, synchronizowalne)
    let t = (state.rng = (state.rng + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /* ---------- walidacja branży (to, co wypełniają studenci w części 1) ---------- */
  function validateIndustry(ind) {
    const errs = [];
    const nc = ind.comps.length;
    if (nc < 2) errs.push('Podaj co najmniej 2 kompetencje.');
    if (nc > 20) errs.push('Najwyżej 20 kompetencji.');
    if (nc > 12) errs.push('Zasady zalecają nie więcej niż 12 kompetencji.');
    if (!ind.methods.length) errs.push('Podaj co najmniej 1 metodę szkolenia.');
    ind.levels.forEach((L, li) => {
      if (!L.name) errs.push(`Szczebel ${LEVEL_NAMES[li]}: brak nazwy stanowiska.`);
      L.tasks.forEach((t, ti) => {
        const id = `Zadanie ${li + 1}.${ti + 1}`;
        if (!t.name) errs.push(`${id}: brak nazwy.`);
        if (!(t.effort >= 1 && t.effort <= 3)) errs.push(`${id}: nakład musi być 1–3.`);
        const [a, b] = VALUE_RANGE[li];
        if (!(t.value >= a && t.value <= b)) errs.push(`${id}: wartość na szczeblu ${LEVEL_NAMES[li]} musi być ${a}–${b}.`);
        if (!(t.freq >= 3 && t.freq <= 6)) errs.push(`${id}: częstotliwość musi być 3–6.`);
        if (!(t.req.length >= 2 && t.req.length <= 3)) errs.push(`${id}: potrzebne 2 lub 3 kompetencje.`);
        t.req.forEach(([c, l]) => {
          if (!(c >= 0 && c < nc)) errs.push(`${id}: nieznana kompetencja.`);
          if (!(l >= 1 && l <= 5)) errs.push(`${id}: poziom kompetencji 1–5.`);
        });
        if (new Set(t.req.map((r) => r[0])).size !== t.req.length) errs.push(`${id}: ta sama kompetencja wpisana dwa razy.`);
        if (!CONS[t.cons]) errs.push(`${id}: konsekwencja A/B/C/D.`);
        if (t.grow != null && !(t.grow >= 0 && t.grow < nc)) errs.push(`${id}: nieznana kompetencja rosnąca.`);
      });
    });
    // wyższe stanowisko nie może mieć niższych wymagań: maks. wymóg danej kompetencji nie spada
    for (let li = 1; li < 3; li++) {
      for (let c = 0; c < nc; c++) {
        const lo = maxReq(ind.levels[li - 1], c), hi = maxReq(ind.levels[li], c);
        if (lo && hi && hi < lo) errs.push(`„${ind.comps[c]}”: na szczeblu ${LEVEL_NAMES[li]} wymagany niższy poziom (${hi}) niż na ${LEVEL_NAMES[li - 1]} (${lo}).`);
      }
    }
    ind.comps.forEach((name, c) => {
      const cells = (ind.train[c] || []).filter(Boolean);
      if (!cells.length) errs.push(`„${name}”: brak metody szkolenia – tej kompetencji nie da się rozwijać.`);
      if (cells.length > 3) errs.push(`„${name}”: najwyżej 3 metody szkolenia.`);
      cells.forEach((cell) => {
        if (!(cell.x >= 1 && cell.x <= 3) || !(cell.y >= 1 && cell.y <= 5) || !['P', 'S', '-'].includes(cell.z))
          errs.push(`„${name}”: pole szkolenia musi mieć postać x/y/z (x 1–3, y 1–5, z P/S/-).`);
      });
    });
    return errs;
  }
  function maxReq(L, c) { let m = 0; L.tasks.forEach((t) => t.req.forEach(([k, l]) => { if (k === c && l > m) m = l; })); return m; }

  /* ---------- nowa gra ---------- */
  function newGame(industry, players, settings, seed) {
    const s = Object.assign({}, DEFAULT_SETTINGS, settings || {});
    const ind = clone(industry);
    if (!ind.promo) ind.promo = clone(DEFAULT_PROMO);
    return {
      v: 1, phase: 'setup', round: 0, leader: 0, turn: 0,
      industry: ind, settings: s,
      players: players.map((p, i) => ({
        id: p.id || 'p' + i, name: p.name || 'Gracz ' + (i + 1), bot: !!p.bot,
        comp: ind.comps.map(() => 0), level: 0, n: 0, passed: false, ready: false,
        score: 0, done: [], teamed: false, promos: []
      })),
      board: { vp: 0, mgr: s.startMgr, trn: s.startTrn, fund: s.startFund },
      tokens: ind.levels.map((L) => L.tasks.map((t) => t.freq)),
      pending: null, rng: (seed == null ? Date.now() : seed) | 0, log: [], last: null
    };
  }

  function log(st, txt, kind) { st.log.push({ r: st.round, t: txt, k: kind || '' }); if (st.log.length > 400) st.log.shift(); }
  const pidx = (st, id) => st.players.findIndex((p) => p.id === id);

  /* ---------- zapytania ---------- */
  function teamLevels(st, ids) {
    const ps = ids.map((id) => st.players[pidx(st, id)]);
    return st.industry.comps.map((_, c) => Math.max(...ps.map((p) => p.comp[c])));
  }
  function evalTask(st, pid, li, ti, helpers) {
    helpers = helpers || [];
    const i = pidx(st, pid), p = st.players[i];
    const task = st.industry.levels[li].tasks[ti];
    const lv = teamLevels(st, [pid].concat(helpers));
    const missing = task.req.map(([c, l]) => ({ c, need: l, have: lv[c], gap: Math.max(0, l - lv[c]) }));
    const deficit = missing.reduce((a, m) => a + m.gap, 0);
    let cost = task.effort + (task.cons === 'B' ? (deficit === 1 ? 1 : deficit === 2 ? 3 : 0) : 0);
    const r = { task, deficit, missing, cost, ok: true, why: '' };
    const fail = (w) => { r.ok = false; r.why = r.why || w; };
    if (p.level !== li) fail(`To zadanie szczebla ${LEVEL_NAMES[li]}, a Twój szczebel to ${LEVEL_NAMES[p.level]}.`);
    if (st.tokens[li][ti] <= 0) fail('Wyczerpana częstotliwość tego zadania.');
    if (deficit > 2) fail(`Brakuje ${deficit} pkt kompetencji (dopuszczalne najwyżej 2).`);
    if (p.n < cost) fail(`Potrzeba ${cost} 🅽, masz ${p.n}.`);
    helpers.forEach((h) => {
      const hp = st.players[pidx(st, h)];
      if (!hp || h === pid) fail('Nieprawidłowy członek zespołu.');
      else if (hp.n < st.settings.helperCost) fail(`${hp.name} nie ma już 🅽 na pomoc.`);
    });
    if (helpers.length && new Set(helpers).size !== helpers.length) fail('Powtórzony członek zespołu.');
    return r;
  }
  function trainOptions(st, pid) {
    const p = st.players[pidx(st, pid)], out = [];
    st.industry.comps.forEach((name, c) => (st.industry.train[c] || []).forEach((cell, m) => {
      if (!cell) return;
      const why = p.comp[c] >= 5 ? 'Kompetencja ma już poziom 5.' : p.n < cell.x ? `Potrzeba ${cell.x} 🅽.` :
        st.board.fund < cell.y ? 'Za mało środków w funduszu szkoleń.' :
        cell.z === 'P' && st.board.mgr < 1 ? 'Przełożony nie ma już akcji w tej rundzie.' :
        cell.z === 'S' && st.board.trn < 1 ? 'Dział szkoleń nie ma już akcji w tej rundzie.' : '';
      out.push({ c, m, cell, ok: !why, why });
    }));
    return out;
  }
  function taskOptions(st, pid) {
    const p = st.players[pidx(st, pid)];
    return st.industry.levels[p.level].tasks.map((t, ti) => Object.assign({ li: p.level, ti }, evalTask(st, pid, p.level, ti, [])));
  }
  function canAct(st, pid) {
    const p = st.players[pidx(st, pid)];
    if (p.passed || p.n <= 0) return false;
    return trainOptions(st, pid).some((o) => o.ok) || taskOptions(st, pid).some((o) => o.ok) || helperPossible(st, pid);
  }
  function helperPossible(st, pid) { // czy jakieś zadanie stałoby się wykonalne z pomocą innych
    const others = st.players.filter((q) => q.id !== pid && q.n >= st.settings.helperCost).map((q) => q.id);
    if (!others.length) return false;
    return taskOptions(st, pid).some((o) => !o.ok && evalTask(st, pid, o.li, o.ti, others).ok);
  }

  function promoStatus(st, pid) {
    const p = st.players[pidx(st, pid)];
    if (p.level >= 2) return null;
    const cfg = st.industry.promo[p.level];
    const here = p.done.filter((d) => d.lvl === p.level);
    const distinct = new Set(here.map((d) => d.t)).size;
    const clean = here.filter((d) => d.clean).length;
    const next = st.industry.levels[p.level + 1];
    const readyList = next.tasks.map((t) => t.req.every(([c, l]) => p.comp[c] >= l - cfg.slack));
    const ready = readyList.filter(Boolean).length;
    const items = [
      { k: 'tasks', label: `Wykonane zadania szczebla ${LEVEL_NAMES[p.level]}`, have: here.length, need: cfg.minTasks },
      { k: 'distinct', label: 'w tym różnych zadań', have: distinct, need: cfg.minDistinct },
      { k: 'clean', label: 'w tym bez kary (pełne kompetencje)', have: clean, need: cfg.minClean },
      { k: 'ready', label: `Gotowość do zadań szczebla ${LEVEL_NAMES[p.level + 1]}` + (cfg.slack ? ` (dopuszczalny brak ${cfg.slack} poziomu)` : ' (pełne wymagania)'), have: ready, need: cfg.readyTasks }
    ];
    if (cfg.needTeam) items.push({ k: 'team', label: 'Praca w zespole z innym graczem', have: p.teamed ? 1 : 0, need: 1 });
    items.forEach((it) => (it.ok = it.have >= it.need));
    return { items, ok: items.every((x) => x.ok), readyList, already: p.promos.includes(st.round) };
  }

  /* ---------- akcje ---------- */
  function apply(state, a) {
    const st = clone(state);
    const err = (e) => ({ ok: false, error: e, state });
    const i = a.p != null ? pidx(st, a.p) : -1;
    const p = i >= 0 ? st.players[i] : null;
    if (a.p != null && !p) return err('Nieznany gracz.');

    switch (a.type) {
      case 'addPlayer': {
        if (st.phase !== 'setup') return err('Do gry można dołączyć tylko przed startem.');
        if (st.players.length >= 8) return err('Najwyżej 8 graczy.');
        const name = String(a.name || '').trim().slice(0, 30);
        if (!name) return err('Podaj imię.');
        if (st.players.some((q) => q.name.toLowerCase() === name.toLowerCase())) return err('Gracz o tym imieniu już jest.');
        const id = a.id || 'p' + Math.floor(rand(st) * 1e9).toString(36);
        if (st.players.some((q) => q.id === id)) return err('Ten gracz już dołączył.');
        st.players.push({ id, name, bot: !!a.bot, comp: st.industry.comps.map(() => 0), level: 0, n: 0, passed: false, ready: false, score: 0, done: [], teamed: false, promos: [] });
        log(st, `${name} dołącza do gry${a.bot ? ' (gracz komputerowy)' : ''}.`);
        break;
      }
      case 'removePlayer': {
        if (st.phase !== 'setup') return err('Graczy można usuwać tylko przed startem.');
        const j = pidx(st, a.target); if (j < 0) return err('Nie ma takiego gracza.');
        log(st, `${st.players[j].name} opuszcza grę.`); st.players.splice(j, 1);
        break;
      }
      case 'setSettings': {
        if (st.phase !== 'setup') return err('Ustawienia zmienia się przed startem.');
        const ns = Object.assign({}, st.settings, a.settings || {});
        if (!(ns.rounds >= 1 && ns.rounds <= 20)) return err('Liczba rund: 1–20.');
        if (!(ns.nPerRound >= 4 && ns.nPerRound <= 15)) return err('Znaczniki nakładu na rundę: 4–15.');
        if (!['runda', 'gra'].includes(ns.freqMode)) return err('Zły tryb częstotliwości.');
        st.settings = ns; break;
      }
      case 'indEdit': {
        if (st.phase !== 'setup') return err('Branżę można zmieniać tylko przed startem gry.');
        const ind = st.industry; let resetComps = false;
        if (a.op === 'load') { st.industry = clone(a.industry); if (!st.industry.promo) st.industry.promo = clone(DEFAULT_PROMO); resetComps = true; }
        else if (a.op === 'addComp') {
          if (ind.comps.length >= 20) return err('Najwyżej 20 kompetencji.');
          ind.comps.push(a.name || ''); ind.train.push(ind.methods.map(() => null)); resetComps = true;
        } else if (a.op === 'delComp') {
          const c = a.c; if (!(c >= 0 && c < ind.comps.length) || ind.comps.length <= 2) return err('Nie można usunąć tej kompetencji.');
          ind.comps.splice(c, 1); ind.train.splice(c, 1);
          ind.levels.forEach((L) => L.tasks.forEach((t) => {
            t.req = t.req.filter((r) => r[0] !== c).map((r) => [r[0] > c ? r[0] - 1 : r[0], r[1]]);
            if (t.grow === c) t.grow = null; else if (t.grow > c) t.grow--;
          }));
          resetComps = true;
        } else if (a.op === 'set') {
          const path = a.path;
          if (!Array.isArray(path) || !['name', 'firm', 'comps', 'methods', 'train', 'levels', 'promo'].includes(path[0])) return err('Niedozwolone pole.');
          let o = ind; for (let k = 0; k < path.length - 1; k++) { o = o[path[k]]; if (o == null || typeof o !== 'object') return err('Złe pole.'); }
          o[path[path.length - 1]] = clone(a.value === undefined ? null : a.value);
        } else return err('Nieznana zmiana branży.');
        if (resetComps) {
          st.players.forEach((q) => { q.comp = st.industry.comps.map(() => 0); q.ready = false; });
          st.tokens = st.industry.levels.map((L) => L.tasks.map((t) => t.freq));
        } else st.tokens = st.industry.levels.map((L) => L.tasks.map((t) => t.freq));
        break;
      }
      case 'setComps': {
        if (st.phase !== 'setup') return err('Kompetencje startowe ustala się przed grą.');
        const v = a.comp;
        if (!Array.isArray(v) || v.length !== st.industry.comps.length) return err('Zła liczba kompetencji.');
        if (v.some((x) => !(Number.isInteger(x) && x >= 0 && x <= st.settings.startMax))) return err(`Na starcie można zaznaczyć tylko pola 1 i 2.`);
        const sum = v.reduce((s, x) => s + x, 0);
        if (sum !== st.settings.startPoints) return err(`Zaznacz łącznie ${st.settings.startPoints} pól (masz ${sum}).`);
        p.comp = v.slice(); p.ready = true;
        log(st, `${p.name} ustalił(a) kompetencje startowe.`);
        break;
      }
      case 'start': {
        if (st.phase !== 'setup') return err('Gra już trwa.');
        if (st.players.length < 2) return err('Potrzeba co najmniej 2 graczy.');
        const notReady = st.players.filter((q) => !q.ready);
        if (notReady.length) return err('Kompetencji nie ustalili jeszcze: ' + notReady.map((q) => q.name).join(', '));
        const ve = validateIndustry(st.industry).filter((e) => !e.startsWith('Zasady zalecają'));
        if (ve.length) return err('Branża ma błędy: ' + ve[0]);
        st.tokens = st.industry.levels.map((L) => L.tasks.map((t) => t.freq));
        st.round = 1; st.leader = a.leader != null ? a.leader : Math.floor(rand(st) * st.players.length);
        st.players.forEach((q) => { q.n = st.settings.nPerRound; q.passed = false; });
        st.phase = 'play'; st.turn = st.leader;
        log(st, `Runda 1. Liderem jest ${st.players[st.leader].name}. Plansza główna: przełożony ${st.board.mgr}, dział szkoleń ${st.board.trn}, fundusz ${st.board.fund}$.`, 'round');
        break;
      }
      case 'promote': {
        if (st.phase !== 'leader') return err('Awansować można na początku rundy, zanim lider zatwierdzi planszę.');
        const ps = promoStatus(st, a.p);
        if (!ps) return err('Masz już najwyższy szczebel.');
        if (ps.already) return err('W tej rundzie już awansowałeś(-aś).');
        if (!ps.ok) return err('Nie spełniasz jeszcze warunków awansu.');
        p.level++; p.promos.push(st.round);
        log(st, `🎉 ${p.name} awansuje na stanowisko „${st.industry.levels[p.level].name}” (szczebel ${LEVEL_NAMES[p.level]}).`, 'promo');
        break;
      }
      case 'leaderSet': {
        if (st.phase !== 'leader') return err('To nie jest faza lidera.');
        if (i !== st.leader) return err('Planszę ustawia lider.');
        const { mgr, trn, fund } = a;
        if (!(MGR_PTS[mgr] != null && MGR_PTS[trn] != null)) return err('Tory przełożonego i działu szkoleń: 1–10.');
        if (FUND_PTS[fund] == null) return err('Wybierz jedno z szarych pól funduszu (3, 6, …, 39$).');
        const d = MGR_PTS[mgr] + MGR_PTS[trn] + FUND_PTS[fund];
        st.board.mgr = mgr; st.board.trn = trn; st.board.fund = fund; st.board.vp += d;
        st.phase = 'play'; st.turn = st.leader;
        log(st, `Lider ${p.name}: przełożony ${mgr}, dział szkoleń ${trn}, fundusz ${fund}$ → ${d >= 0 ? '+' : ''}${d} pkt dla firmy.`, 'leader');
        break;
      }
      case 'train': case 'task': case 'pass': {
        if (st.phase !== 'play') return err('Teraz nie można wykonywać ruchów.');
        if (st.pending) return err('Czekamy na odpowiedź na zaproszenie do zespołu.');
        if (i !== st.turn) return err('To nie Twój ruch.');
        if (p.passed) return err('Już spasowałeś(-aś) w tej rundzie.');
        if (a.type === 'pass') {
          log(st, `${p.name} pasuje` + (p.n ? ` (odrzuca ${p.n} 🅽).` : '.'));
          p.n = 0; p.passed = true; advance(st); break;
        }
        if (a.type === 'train') {
          const cell = (st.industry.train[a.c] || [])[a.m];
          if (!cell) return err('Ta metoda nie rozwija tej kompetencji.');
          const o = trainOptions(st, a.p).find((x) => x.c === a.c && x.m === a.m);
          if (!o.ok) return err(o.why);
          p.n -= cell.x; st.board.fund -= cell.y;
          if (cell.z === 'P') st.board.mgr--; if (cell.z === 'S') st.board.trn--;
          p.comp[a.c]++;
          st.last = { type: 'train', p: p.id, c: a.c, m: a.m };
          log(st, `${p.name}: szkolenie „${st.industry.methods[a.m]}” → ${st.industry.comps[a.c]} ${p.comp[a.c]} (−${cell.x} 🅽, −${cell.y}$${cell.z !== '-' ? ', akcja ' + (cell.z === 'P' ? 'przełożonego' : 'działu szkoleń') : ''}).`, 'train');
          afterMove(st, p); break;
        }
        // task
        const helpers = a.helpers || [];
        const ev = evalTask(st, a.p, a.li, a.ti, helpers);
        if (!ev.ok) return err(ev.why);
        if (helpers.length && !a.confirmed) {
          st.pending = { p: p.id, li: a.li, ti: a.ti, helpers: helpers.slice(), acc: [] };
          log(st, `${p.name} zaprasza do zespołu: ${helpers.map((h) => st.players[pidx(st, h)].name).join(', ')} – zadanie „${ev.task.name}”.`, 'team');
          break;
        }
        doTask(st, p, a.li, a.ti, helpers); break;
      }
      case 'accept': case 'decline': {
        const pd = st.pending;
        if (!pd) return err('Brak zaproszenia.');
        if (!pd.helpers.includes(a.p)) return err('To zaproszenie nie jest do Ciebie.');
        if (a.type === 'decline') { log(st, `${p.name} odrzuca zaproszenie.`, 'team'); st.pending = null; break; }
        if (!pd.acc.includes(a.p)) pd.acc.push(a.p);
        if (pd.acc.length === pd.helpers.length) {
          const ini = st.players[pidx(st, pd.p)];
          const ev = evalTask(st, pd.p, pd.li, pd.ti, pd.helpers);
          st.pending = null;
          if (!ev.ok) { log(st, 'Zadanie nie może już zostać wykonane: ' + ev.why, 'team'); break; }
          doTask(st, ini, pd.li, pd.ti, pd.helpers);
        }
        break;
      }
      case 'cancelInvite': {
        if (!st.pending || st.pending.p !== a.p) return err('Brak Twojego zaproszenia.');
        st.pending = null; log(st, `${p.name} wycofuje zaproszenie.`, 'team'); break;
      }
      default: return err('Nieznana akcja.');
    }
    return { ok: true, state: st };
  }

  function doTask(st, p, li, ti, helpers) {
    const ev = evalTask(st, p.id, li, ti, helpers);
    const t = ev.task, d = ev.deficit;
    p.n -= ev.cost;
    helpers.forEach((h) => { st.players[pidx(st, h)].n -= st.settings.helperCost; });
    let success = true, roll = null, value = t.value, firmLoss = 0;
    if (d > 0) {
      if (t.cons === 'A') value = Math.max(1, value - (d === 1 ? 1 : 3));
      if (t.cons === 'C') { roll = 1 + Math.floor(rand(st) * 6); success = roll >= (d === 1 ? 3 : 5); }
      if (t.cons === 'D') firmLoss = d === 1 ? 2 : 4;
    }
    const team = helpers.length ? ' (zespół: ' + helpers.map((h) => st.players[pidx(st, h)].name).join(', ') + ')' : '';
    st.last = { type: 'task', p: p.id, li, ti, roll, success, deficit: d };
    if (!success) {
      log(st, `${p.name}${team}: „${t.name}” – rzut ${roll}, nie udało się (−${ev.cost} 🅽).`, 'fail');
    } else {
      st.tokens[li][ti]--;
      p.score += value; st.board.vp += value - firmLoss;
      let grew = '';
      if (t.grow != null && p.comp[t.grow] < 5) { p.comp[t.grow]++; grew = `, ${st.industry.comps[t.grow]} → ${p.comp[t.grow]}`; }
      p.done.push({ lvl: li, t: ti, clean: d === 0, team: helpers.length > 0, r: st.round });
      if (helpers.length) {
        p.teamed = true;
        helpers.forEach((h) => { const hp = st.players[pidx(st, h)]; hp.teamed = true; hp.score += st.settings.helperPts; });
      }
      const pen = d === 0 ? '' : ` [brak ${d} pkt kompetencji: ${CONS[t.cons].name.toLowerCase()}${roll ? ', rzut ' + roll : ''}${firmLoss ? ', firma −' + firmLoss : ''}]`;
      log(st, `${p.name}${team}: „${t.name}” +${value} pkt (−${ev.cost} 🅽${grew})${pen}.`, 'task');
    }
    afterMove(st, p);
  }

  function afterMove(st, p) { if (p.n <= 0) { p.n = 0; p.passed = true; } advance(st); }

  function advance(st) {
    const P = st.players.length;
    for (let k = 1; k <= P; k++) {
      const j = (st.turn + k) % P, q = st.players[j];
      if (!q.passed && q.n > 0) { st.turn = j; return; }
    }
    endRound(st);
  }

  function endRound(st) {
    log(st, `Koniec rundy ${st.round}. Wynik firmy: ${st.board.vp} pkt.`, 'round');
    if (st.round >= st.settings.rounds) { st.phase = 'end'; log(st, 'Koniec gry.', 'round'); return; }
    st.round++;
    st.leader = (st.leader + 1) % st.players.length;
    st.players.forEach((q) => { q.n = st.settings.nPerRound; q.passed = false; });
    if (st.settings.freqMode === 'runda') st.tokens = st.industry.levels.map((L) => L.tasks.map((t) => t.freq));
    st.phase = 'leader'; st.turn = st.leader;
    log(st, `Runda ${st.round}. Liderem jest ${st.players[st.leader].name}.`, 'round');
  }

  /* ---------- gracz komputerowy (do testów i do gry z botami) ---------- */
  function botSetup(st, pid) {
    const nc = st.industry.comps.length, cnt = st.industry.comps.map(() => 0);
    st.industry.levels.forEach((L, li) => L.tasks.forEach((t) => t.req.forEach(([c, l]) => { cnt[c] += (li === 0 ? 3 : 1) * l; })));
    const order = cnt.map((v, c) => [v + rand(st) * 2, c]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
    const comp = Array(nc).fill(0); let left = st.settings.startPoints, k = 0;
    while (left > 0) { const c = order[k % Math.min(nc, 4)]; if (comp[c] < st.settings.startMax) { comp[c]++; left--; } k++; if (k > 100) break; }
    return { type: 'setComps', p: pid, comp };
  }
  function botAction(st, pid) {
    const p = st.players[pidx(st, pid)];
    if (st.phase === 'setup') return p.ready ? null : botSetup(st, pid);
    if (st.pending) {
      if (st.pending.helpers.includes(pid) && !st.pending.acc.includes(pid)) return { type: 'accept', p: pid };
      return null;
    }
    if (st.phase === 'leader') {
      const ps = promoStatus(st, pid);
      if (ps && ps.ok && !ps.already) return { type: 'promote', p: pid };
      if (pidx(st, pid) !== st.leader) return null;
      // lider: tym więcej wsparcia, im więcej graczy potrzebuje szkoleń
      const r = rand(st), P = st.players.length;
      const fund = Math.min(39, 3 * (4 + P) + (r < 0.3 ? 3 : 0)); // ok. 3–4$ na gracza
      return { type: 'leaderSet', p: pid, mgr: Math.min(10, 3 + P), trn: Math.min(10, 2 + P + (r < 0.5 ? 1 : 0)), fund };
    }
    if (st.phase !== 'play' || pidx(st, pid) !== st.turn) return null;
    const tasks = taskOptions(st, pid);
    const clean = tasks.filter((o) => o.ok && o.deficit === 0).sort((a, b) => b.task.value / b.cost - a.task.value / a.cost);
    if (clean.length && rand(st) < 0.8) return { type: 'task', p: pid, li: clean[0].li, ti: clean[0].ti };
    // szkolenie: kompetencja najczęściej brakująca do zadań obecnego i następnego szczebla
    const gap = st.industry.comps.map(() => 0);
    [p.level, Math.min(2, p.level + 1)].forEach((li, w) => st.industry.levels[li].tasks.forEach((t) =>
      t.req.forEach(([c, l]) => { if (p.comp[c] < l) gap[c] += (l - p.comp[c]) * (w ? 1.3 : 1); })));
    const tr = trainOptions(st, pid).filter((o) => o.ok && gap[o.c] > 0)
      .sort((a, b) => (gap[b.c] / b.cell.x - b.cell.y * 0.15) - (gap[a.c] / a.cell.x - a.cell.y * 0.15));
    if (tr.length && rand(st) < 0.75) return { type: 'train', p: pid, c: tr[0].c, m: tr[0].m };
    if (clean.length) return { type: 'task', p: pid, li: clean[0].li, ti: clean[0].ti };
    // zadanie z zespołem
    const others = st.players.filter((q) => q.id !== pid && q.n >= st.settings.helperCost);
    for (const o of tasks.filter((x) => !x.ok || x.deficit > 0)) {
      for (const q of others) {
        const ev = evalTask(st, pid, o.li, o.ti, [q.id]);
        if (ev.ok && ev.deficit === 0) return { type: 'task', p: pid, li: o.li, ti: o.ti, helpers: [q.id] };
      }
    }
    const risky = tasks.filter((o) => o.ok).sort((a, b) => a.deficit - b.deficit);
    if (risky.length) return { type: 'task', p: pid, li: risky[0].li, ti: risky[0].ti };
    if (tr.length) return { type: 'train', p: pid, c: tr[0].c, m: tr[0].m };
    const any = trainOptions(st, pid).filter((o) => o.ok);
    if (any.length) return { type: 'train', p: pid, c: any[0].c, m: any[0].m };
    return { type: 'pass', p: pid };
  }

  function ranking(st) {
    return st.players.map((q) => ({ id: q.id, name: q.name, score: q.score, level: q.level }))
      .sort((a, b) => b.score - a.score || b.level - a.level);
  }

  const api = {
    MGR_PTS, FUND_PTS, LEVEL_NAMES, VALUE_RANGE, CONS, DEFAULT_PROMO, DEFAULT_SETTINGS,
    validateIndustry, newGame, apply, evalTask, trainOptions, taskOptions, canAct, helperPossible,
    promoStatus, teamLevels, botAction, ranking, clone
  };
  root.ZT = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

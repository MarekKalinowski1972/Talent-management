/* Zarządzanie talentami – interfejs gry (jedno lub kilka urządzeń). */
{
'use strict';
const SB_URL = 'https://pzorerdwgbxizmkolfob.supabase.co';
const SB_KEY = 'sb_publishable_uBMLEaSkVNlApum2lgVl0g_auwzJb4X';
const IND = window.ZT_INDUSTRIES;
const L = ZT.LEVEL_NAMES;
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* brak pamięci */ } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* */ } } };

/* ---------- sieć ---------- */
const Net = {
  async rpc(fn, body) {
    const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('Błąd serwera (' + r.status + ')');
    return r.json();
  },
  create: (state) => Net.rpc('zt_create', { p_state: state }),
  async get(code) { const rows = await Net.rpc('zt_get', { p_code: code }); return rows && rows[0] ? rows[0] : null; },
  put: (code, version, state) => Net.rpc('zt_put', { p_code: code, p_version: version, p_state: state })
};

/* ---------- stan aplikacji ---------- */
const S = {
  mode: null, code: null, version: 0, me: null, host: false, state: null,
  screen: 'home', tab: 'gracze', viewP: null, chain: Promise.resolve(), poll: null, ch: null, sb: null,
  botTimer: null, deferred: false, passArm: false, err: '', draft: {}
};

function saveSession() {
  store.set('zt_session', { mode: S.mode, code: S.code, me: S.me, host: S.host });
  if (S.mode === 'local' && S.state) store.set('zt_local', S.state);
}
function toast(msg) {
  const t = $('#toast'); t.innerHTML = `<div class="toast" role="status">${esc(msg)}</div>`;
  clearTimeout(toast.h); toast.h = setTimeout(() => (t.innerHTML = ''), 3800);
}

async function dispatch(a) {
  if (S.mode === 'local') {
    const r = ZT.apply(S.state, a);
    if (!r.ok) { toast(r.error); return false; }
    S.state = r.state; saveSession(); render(); return true;
  }
  // tryb kilku urządzeń: optymistyczna współbieżność z ponawianiem
  const job = S.chain.then(async () => {
    for (let k = 0; k < 6; k++) {
      const r = ZT.apply(S.state, a);
      if (!r.ok) { toast(r.error); return false; }
      let v;
      try { v = await Net.put(S.code, S.version, r.state); } catch (e) { toast('Brak połączenia z serwerem gry. Spróbuj ponownie.'); return false; }
      if (v > 0) {
        S.state = r.state; S.version = v; render();
        try { S.ch && S.ch.send({ type: 'broadcast', event: 'v', payload: { v } }); } catch (e) { /* zostaje odpytywanie */ }
        return true;
      }
      await pull(true); // ktoś zmienił stan w międzyczasie – pobierz i zastosuj ruch jeszcze raz
    }
    toast('Nie udało się zapisać ruchu – spróbuj ponownie.'); return false;
  });
  S.chain = job.catch(() => false);
  return job;
}

async function pull(silent) {
  if (S.mode !== 'multi' || !S.code) return;
  try {
    const row = await Net.get(S.code);
    if (!row) { if (!silent) toast('Nie ma gry o tym kodzie.'); return; }
    if (row.version > S.version || !S.state) {
      S.state = row.state; S.version = row.version;
      const ae = document.activeElement;
      if (ae && $('#app').contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) S.deferred = true; else render();
    }
  } catch (e) { /* chwilowy brak sieci – kolejne odpytanie */ }
}
document.addEventListener('focusout', () => setTimeout(() => { if (S.deferred && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) { S.deferred = false; render(); } }, 50));

function connect() {
  clearInterval(S.poll);
  S.poll = setInterval(() => pull(true), window.supabase ? 3000 : 1500);
  try {
    if (window.supabase && !S.sb) S.sb = window.supabase.createClient(SB_URL, SB_KEY);
    if (S.sb) {
      if (S.ch) S.sb.removeChannel(S.ch);
      S.ch = S.sb.channel('zt-' + S.code, { config: { broadcast: { self: false } } });
      S.ch.on('broadcast', { event: 'v' }, () => pull(true)).subscribe();
    }
  } catch (e) { S.ch = null; }
}

/* ---------- kto działa ---------- */
const st = () => S.state;
const P = (id) => st().players.find((q) => q.id === id);
function actorId() {
  const s = st();
  if (S.mode === 'multi') return S.me;
  if (s.phase === 'leader') return s.players[s.leader].id;
  if (s.phase === 'play') return s.pending ? s.pending.p : s.players[s.turn].id;
  return null;
}
function mine(pid) { // czy na tym urządzeniu wolno grać tym graczem
  const p = P(pid); if (!p || p.bot) return false;
  return S.mode === 'local' ? true : pid === S.me;
}
const isHost = () => S.mode === 'local' || S.host;

/* ---------- gracze komputerowi (uruchamia urządzenie gospodarza) ---------- */
function runBots() {
  clearTimeout(S.botTimer);
  const s = st(); if (!s || !isHost() || s.phase === 'end') return;
  for (const q of s.players) {
    if (!q.bot) continue;
    const a = ZT.botAction(s, q.id);
    if (a) { S.botTimer = setTimeout(() => dispatch(a), s.phase === 'setup' ? 200 : 900); return; }
  }
}

/* ---------- widoki ---------- */
function render() {
  const app = $('#app');
  const ae = document.activeElement, keep = ae && ae.id ? { id: ae.id, s: ae.selectionStart, e: ae.selectionEnd } : null;
  if (!S.state || S.screen === 'home') app.innerHTML = vHome();
  else if (st().phase === 'setup') app.innerHTML = vLobby();
  else if (st().phase === 'end') app.innerHTML = vEnd();
  else app.innerHTML = vGame();
  if (keep) { const el = document.getElementById(keep.id); if (el) { el.focus(); try { if (keep.s != null) el.setSelectionRange(keep.s, keep.e); } catch (e) { /* */ } } }
  runBots();
}

const HERO = `<svg viewBox="0 0 420 300" role="img" aria-label="Ścieżka kariery: trzy stanowiska i pracownik wchodzący wyżej">
<rect x="20" y="230" width="120" height="50" rx="6" fill="var(--teal)"/><rect x="150" y="160" width="120" height="120" rx="6" fill="var(--teal)" opacity=".8"/><rect x="280" y="80" width="120" height="200" rx="6" fill="var(--claret)"/>
<text x="80" y="262" fill="#fff" font-size="22" font-weight="800" text-anchor="middle">I</text><text x="210" y="226" fill="#fff" font-size="22" font-weight="800" text-anchor="middle">II</text><text x="340" y="186" fill="#fff" font-size="22" font-weight="800" text-anchor="middle">III</text>
<g fill="var(--ink)"><circle cx="80" cy="186" r="12"/><rect x="70" y="200" width="20" height="30" rx="6"/><circle cx="210" cy="116" r="12"/><rect x="200" y="130" width="20" height="30" rx="6"/><circle cx="340" cy="36" r="12"/><rect x="330" y="50" width="20" height="30" rx="6"/></g>
<path d="M100 200 C130 170 160 150 190 130 M230 128 C260 100 290 80 320 52" stroke="var(--claret)" stroke-width="4" fill="none" stroke-dasharray="8 7"/>
<g font-size="13" fill="var(--ink)"><text x="20" y="298">szkolenia</text><text x="150" y="298">zadania</text><text x="280" y="298">awans</text></g></svg>`;

function vHome() {
  const sess = store.get('zt_session');
  const resume = sess && (sess.mode === 'local' ? store.get('zt_local') : sess.code);
  return `<section class="hero"><div>
    <h1>Zarządzanie talentami</h1>
    <p>Gra o ścieżce kariery: wykonujecie zadania na swoim stanowisku, rozwijacie kompetencje szkoleniami i awansujecie od szczebla I do III. Lider co rundę decyduje, ile wsparcia przełożonego, działu szkoleń i pieniędzy dostanie zespół.</p>
    <div class="choice">
      ${resume ? `<button id="hResume">Wróć do ostatniej gry${sess.code ? ' (' + esc(sess.code) + ')' : ''}</button>` : ''}
      <button id="hLocal" class="${resume ? 'sec' : ''}">Nowa gra na jednym urządzeniu</button>
      <button id="hMulti" class="sec">Nowa gra na kilku urządzeniach</button>
      <div class="card" style="margin:0"><h3>Dołącz do gry</h3><div class="row">
        <input id="jCode" placeholder="Kod gry" maxlength="5" style="width:120px;text-transform:uppercase" autocomplete="off">
        <input id="jName" placeholder="Twoje imię" maxlength="30" style="flex:1" autocomplete="given-name">
        <button id="hJoin">Dołącz</button></div><p id="jMsg" class="mute"></p></div>
    </div></div><div>${HERO}</div></section>`;
}

function vLobby() {
  const s = st(), host = isHost();
  const tabs = [['gracze', 'Gracze'], ['branza', 'Branża'], ['komp', 'Kompetencje startowe'], ['ustaw', 'Ustawienia i awanse']];
  let body = '';
  if (S.tab === 'gracze') body = vPlayers();
  if (S.tab === 'branza') body = vIndustry();
  if (S.tab === 'komp') body = vPickers();
  if (S.tab === 'ustaw') body = vSettings();
  return `<div class="card"><div class="row" style="justify-content:space-between">
      <div><h2>${esc(s.industry.name)}${s.industry.firm ? ' · ' + esc(s.industry.firm) : ''}</h2>
      <p class="mute">${S.mode === 'multi' ? 'Gra na kilku urządzeniach' : 'Gra na jednym urządzeniu'} · graczy: ${s.players.length} · rund: ${s.settings.rounds}</p></div>
      ${S.mode === 'multi' ? `<div style="text-align:right"><span class="mute">Kod gry</span><div class="code">${esc(S.code)}</div></div>` : ''}
    </div>
    <div class="tabs" role="tablist">${tabs.map(([k, n]) => `<button role="tab" data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${n}</button>`).join('')}
    <button class="sec" id="lExit" style="margin-left:auto">Wyjdź</button></div>
    ${body}</div>
    ${host ? vStartBox() : `<p class="mute">Grę rozpocznie prowadzący, gdy wszyscy ustalą kompetencje startowe.</p>`}`;
}

function vStartBox() {
  const s = st();
  const errs = ZT.validateIndustry(s.industry).filter((e) => !e.startsWith('Zasady zalecają'));
  const notReady = s.players.filter((q) => !q.ready);
  const probs = [];
  if (s.players.length < 2) probs.push('Potrzeba co najmniej 2 graczy.');
  if (notReady.length) probs.push('Kompetencji startowych nie ustalili: ' + notReady.map((q) => q.name).join(', ') + '.');
  if (errs.length) probs.push(`Branża ma ${errs.length} ${errs.length === 1 ? 'błąd' : 'błędów'} – zobacz zakładkę „Branża”.`);
  return `<div class="card"><h3>Start</h3>${probs.map((p) => `<p class="err">${esc(p)}</p>`).join('') || '<p class="okc">Wszystko gotowe.</p>'}
    <button id="lStart" ${probs.length ? 'disabled' : ''}>Rozpocznij grę</button></div>`;
}

function vPlayers() {
  const s = st(), host = isHost();
  const list = s.players.map((q) => `<tr><td>${esc(q.name)}${q.bot ? ' <span class="chip">komputer</span>' : ''}${q.id === S.me ? ' <span class="chip">Ty</span>' : ''}</td>
    <td>${q.ready ? '<span class="okc">gotowy</span>' : '<span class="mute">ustala kompetencje</span>'}</td>
    <td>${host || q.id === S.me ? `<button class="sec" data-rm="${esc(q.id)}" style="min-height:36px;padding:4px 10px">Usuń</button>` : ''}</td></tr>`).join('');
  const add = S.mode === 'local'
    ? `<div class="row"><input id="aName" placeholder="Imię gracza" maxlength="30" style="flex:1"><button id="aAdd">Dodaj gracza</button><button class="sec" id="aBot">Dodaj gracza komputerowego</button></div>`
    : `${S.me ? '' : `<div class="row"><input id="aName" placeholder="Twoje imię (jeśli też grasz)" maxlength="30" style="flex:1"><button id="aMe">Gram też ja</button></div>`}
       ${host ? '<div class="row" style="margin-top:8px"><button class="sec" id="aBot">Dodaj gracza komputerowego</button></div>' : ''}
       <p class="mute">Studenci wchodzą na tę stronę na swoich urządzeniach, wybierają „Dołącz do gry” i wpisują kod <b>${esc(S.code)}</b>.${host ? ' Gracze komputerowi wykonują ruchy z tego urządzenia, więc nie zamykaj go podczas gry.' : ''}</p>`;
  return `<table><thead><tr><th>Gracz</th><th>Status</th><th></th></tr></thead><tbody>${list || '<tr><td colspan="3" class="mute">Nikt jeszcze nie dołączył.</td></tr>'}</tbody></table><div style="margin-top:12px">${add}</div>`;
}

/* ---------- edytor branży (pola wypełniane przez studentów, część 1) ---------- */
function vIndustry() {
  const s = st(), ind = s.industry, host = isHost();
  const errs = ZT.validateIndustry(ind);
  const cards = IND.list.map((x) => `<button class="ind ${ind.id === x.id ? 'sel' : ''}" data-ind="${x.id}">${esc(x.name)}<small>${esc(x.firm)}</small><small>${x.levels.map((l) => esc(l.name)).join(' → ')}</small></button>`).join('')
    + `<button class="ind ${ind.id === 'wlasna' ? 'sel' : ''}" data-ind="wlasna">Własna branża<small>puste karty do wypełnienia przez zespół</small></button>`;
  const compOpts = (sel, none) => (none ? `<option value="">—</option>` : '') + ind.comps.map((c, i) => `<option value="${i}" ${sel === i ? 'selected' : ''}>${esc(c || 'Kompetencja ' + (i + 1))}</option>`).join('');
  const lvOpts = (sel, a, b) => Array.from({ length: b - a + 1 }, (_, k) => a + k).map((v) => `<option ${v === sel ? 'selected' : ''}>${v}</option>`).join('');
  const levels = ind.levels.map((Lv, li) => {
    const [va, vb] = ZT.VALUE_RANGE[li];
    return `<h3 style="margin-top:16px">Szczebel ${L[li]} <input class="lvname" data-path='["levels",${li},"name"]' value="${esc(Lv.name)}" placeholder="Nazwa stanowiska" style="max-width:280px"></h3>
    ${Lv.tasks.map((t, ti) => `<div class="task-ed"><label>Zadanie ${li + 1}.${ti + 1}<input data-path='["levels",${li},"tasks",${ti},"name"]' value="${esc(t.name)}" placeholder="np. sprzedaż towarów"></label>
      <div class="f">
        <label>Nakład (1–3)<select data-num data-path='["levels",${li},"tasks",${ti},"effort"]'>${lvOpts(t.effort, 1, 3)}</select></label>
        <label>Wartość (${va}–${vb})<select data-num data-path='["levels",${li},"tasks",${ti},"value"]'>${lvOpts(t.value, va, vb)}</select></label>
        <label>Częstotliwość (3–6)<select data-num data-path='["levels",${li},"tasks",${ti},"freq"]'>${lvOpts(t.freq, 3, 6)}</select></label>
        <label>Konsekwencja braku<select data-path='["levels",${li},"tasks",${ti},"cons"]'>${Object.keys(ZT.CONS).map((k) => `<option value="${k}" ${t.cons === k ? 'selected' : ''}>${k} – ${esc(ZT.CONS[k].name)}</option>`).join('')}</select></label>
        <label>Kompetencja, która rośnie<select data-grow data-path='["levels",${li},"tasks",${ti},"grow"]'>${compOpts(t.grow, true)}</select></label>
      </div>
      ${t.cons === 'D' ? `<label class="mute">Opis konsekwencji D<input data-path='["levels",${li},"tasks",${ti},"consText"]' value="${esc(t.consText || '')}" placeholder="np. utrata klienta"></label>` : ''}
      <div class="f">${[0, 1, 2].map((k) => {
        const r = t.req[k];
        return `<label>Wymagana kompetencja ${k + 1}${k === 2 ? ' (opcjonalna)' : ''}<span class="row" style="gap:4px;flex-wrap:nowrap"><select data-req="${li},${ti},${k}" data-part="c">${compOpts(r ? r[0] : null, true)}</select><select data-req="${li},${ti},${k}" data-part="l" class="num" aria-label="poziom">${lvOpts(r ? r[1] : 1, 1, 5)}</select></span></label>`;
      }).join('')}</div></div>`).join('')}`;
  }).join('');
  const mtx = `<div class="scroll"><table class="ed"><thead><tr><th>Kompetencja</th>${ind.methods.map((m, mi) => `<th><input data-path='["methods",${mi}]' value="${esc(m)}" aria-label="Metoda ${mi + 1}"></th>`).join('')}<th></th></tr></thead><tbody>
    ${ind.comps.map((c, ci) => `<tr><td><input data-path='["comps",${ci}]' value="${esc(c)}" placeholder="np. komunikatywność" style="min-width:170px"></td>
      ${ind.methods.map((m, mi) => { const cell = (ind.train[ci] || [])[mi]; return `<td><input data-cell="${ci},${mi}" value="${cell ? cell.x + '/' + cell.y + '/' + cell.z : ''}" placeholder="x/y/z" style="width:76px" aria-label="${esc(c)} – ${esc(m)}"></td>`; }).join('')}
      <td><button class="sec" data-delc="${ci}" style="min-height:36px;padding:2px 8px" aria-label="Usuń kompetencję">✕</button></td></tr>`).join('')}
    </tbody></table></div><button class="sec" id="eAddComp" style="margin-top:8px">Dodaj kompetencję</button>`;
  return `${host ? `<h3>Wybierz branżę</h3><div class="ind-list">${cards}</div>` : ''}
    <div class="row" style="margin:16px 0 6px"><h3 style="margin:0">Karta zadań i karta szkoleń</h3><button class="q" data-help="branza">?</button></div>
    <p class="mute">Każdą gotową branżę można zmienić, a „Własną branżę” zespół wypełnia od zera. Zmiany zapisują się od razu${S.mode === 'multi' ? ' i widzą je wszyscy gracze' : ''}.</p>
    <div class="row ed"><label class="f" style="flex:1"><span class="mute">Nazwa branży</span><input data-path='["name"]' value="${esc(ind.name)}"></label><label style="flex:1"><span class="mute">Firma</span><input data-path='["firm"]' value="${esc(ind.firm || '')}"></label></div>
    ${errs.length ? `<div class="card" style="background:var(--claret-bg)"><b>Do poprawienia (${errs.length})</b><ul>${errs.slice(0, 12).map((e) => `<li>${esc(e)}</li>`).join('')}</ul>${errs.length > 12 ? '<p class="mute">…i kolejne.</p>' : ''}</div>` : '<p class="okc">Branża jest kompletna i zgodna z zasadami.</p>'}
    <h3 style="margin-top:16px">Kompetencje i metody szkolenia</h3><p class="mute">W polu metody wpisz x/y/z: x – nakład szkolonego (1–3), y – koszt dla pracodawcy (1–5), z – wsparcie: P przełożony, S szkoleniowcy, - brak. Każdą kompetencję rozwijają 1–3 metody; puste pole = metoda nie pasuje.</p>
    <div class="ed">${mtx}</div><div class="ed">${levels}</div>
    <div class="row" style="margin-top:16px"><button class="sec" id="eCopy">Kopiuj branżę (do zapisania)</button><button class="sec" id="eLoadShow">Wczytaj zapisaną branżę</button></div>
    <div id="eLoadBox" hidden><textarea id="eJson" rows="4" style="width:100%;margin-top:8px" placeholder="Wklej tu skopiowaną branżę"></textarea><button id="eLoad">Wczytaj</button></div>`;
}

function vPickers() {
  const s = st();
  const who = s.players.filter((q) => mine(q.id));
  if (!who.length) return '<p class="mute">Dołącz jako gracz, aby ustalić swoje kompetencje startowe.</p>';
  return `<p>Zaznacz łącznie <b>${s.settings.startPoints}</b> pól: poziom 1, a przy wybranych kompetencjach także 2. Np. poziom 1 przy sześciu kompetencjach albo 2 przy trzech.<button class="q" data-help="start">?</button></p>` +
    who.map((q) => {
      const comp = S.draft[q.id] || q.comp;
      const sum = comp.reduce((a, b) => a + b, 0);
      return `<div class="card"><h3>${esc(q.name)} <span class="mute">– zaznaczono ${sum}/${s.settings.startPoints}${q.ready && !S.draft[q.id] ? ' · zapisane ✓' : ''}</span></h3>
      <table class="picker"><tbody>${s.industry.comps.map((c, ci) => `<tr><td>${esc(c)}</td><td><span class="lv">${[0, 1, 2].map((v) => `<button data-pick="${esc(q.id)},${ci},${v}" class="${comp[ci] === v ? 'on' : ''}" aria-label="${esc(c)} poziom ${v}">${v}</button>`).join('')}</span></td></tr>`).join('')}</tbody></table></div>`;
    }).join('');
}

function vSettings() {
  const s = st(), set = s.settings, pr = s.industry.promo, host = isHost();
  const dis = host ? '' : 'disabled';
  const num = (id, v, a, b) => `<input type="number" id="${id}" value="${v}" min="${a}" max="${b}" ${dis} style="width:90px">`;
  const promo = pr.map((c, k) => `<div class="card"><h3>Awans ${L[k]} → ${L[k + 1]}<button class="q" data-help="awans">?</button></h3><div class="f" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
    <label>Wykonane zadania szczebla ${L[k]}${num('pr' + k + 'minTasks', c.minTasks, 0, 20)}</label>
    <label>w tym różnych${num('pr' + k + 'minDistinct', c.minDistinct, 0, 4)}</label>
    <label>w tym bez kary${num('pr' + k + 'minClean', c.minClean, 0, 20)}</label>
    <label>Gotowość: liczba zadań szczebla ${L[k + 1]}${num('pr' + k + 'readyTasks', c.readyTasks, 0, 4)}</label>
    <label>Dopuszczalny brak poziomu przy gotowości${num('pr' + k + 'slack', c.slack, 0, 3)}</label>
    <label>Wymagana praca w zespole<select id="pr${k}needTeam" ${dis}><option value="0" ${!c.needTeam ? 'selected' : ''}>nie</option><option value="1" ${c.needTeam ? 'selected' : ''}>tak</option></select></label>
  </div></div>`).join('');
  return `<div class="f" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
    <label>Liczba rund${num('sRounds', set.rounds, 1, 20)}</label>
    <label>Znaczniki nakładu 🅽 na rundę${num('sN', set.nPerRound, 4, 15)}</label>
    <label>Częstotliwość zadań<select id="sFreq" ${dis}><option value="runda" ${set.freqMode === 'runda' ? 'selected' : ''}>odnawiana co rundę</option><option value="gra" ${set.freqMode === 'gra' ? 'selected' : ''}>na całą grę</option></select></label>
    <label>Pomocnik w zespole płaci 🅽${num('sHc', set.helperCost, 0, 3)}</label>
    <label>Pomocnik w zespole dostaje pkt${num('sHp', set.helperPts, 0, 5)}</label>
  </div><p class="mute">W symulacjach 3000 rozgrywek przy 8 rundach awans na II przychodzi zwykle w 3.–5. rundzie, a na III w 6.–8.</p>
  <h3 style="margin-top:16px">Warunki awansu (część 1, pkt 4.2)</h3><p class="mute">To ustawienia domyślne – zespół może je zmienić.</p>${promo}
  ${host ? '<button id="sSave">Zapisz ustawienia</button>' : '<p class="mute">Ustawienia zmienia prowadzący.</p>'}`;
}

/* ---------- gra ---------- */
function vGame() {
  const s = st(), b = s.board, me = actorId();
  if (!S.viewP || !P(S.viewP)) S.viewP = me || s.players[s.turn].id;
  if (S.mode === 'local' && S.lastActor !== me) { S.viewP = me; S.lastActor = me; }
  const view = P(S.viewP);
  const turnP = s.players[s.turn], leaderP = s.players[s.leader];
  let banner;
  if (s.phase === 'leader') banner = mine(leaderP.id) ? `${S.mode === 'local' ? esc(leaderP.name) + ', jesteś' : 'Jesteś'} liderem rundy ${s.round}: ustaw planszę główną.` : `Lider ${esc(leaderP.name)} ustawia planszę główną.`;
  else if (s.pending) banner = `Zaproszenie do zespołu – czekamy na: ${s.pending.helpers.filter((h) => !s.pending.acc.includes(h)).map((h) => esc(P(h).name)).join(', ')}.`;
  else banner = mine(turnP.id) ? `${S.mode === 'local' ? 'Ruch: ' + esc(turnP.name) : 'Twój ruch'} – szkolenie albo zadanie.` : `Ruch gracza ${esc(turnP.name)}.`;
  const myTurn = s.phase === 'play' && !s.pending && mine(turnP.id) && view.id === turnP.id;
  return `<div class="boardbar">
      <div class="stat"><span>Runda</span><b>${s.round}/${s.settings.rounds}</b></div>
      <div class="stat vp"><span>Wynik firmy</span><b>${b.vp}</b></div>
      <div class="stat"><span>Akcje przełożonego</span><b>${b.mgr}</b></div>
      <div class="stat"><span>Akcje działu szkoleń</span><b>${b.trn}</b></div>
      <div class="stat"><span>Fundusz szkoleń</span><b>${b.fund}$</b></div>
    </div>
    <div class="turn ${myTurn || (s.phase === 'leader' && mine(leaderP.id)) ? '' : 'wait'}" role="status">${banner}</div>
    <div class="grid2"><div>
      ${s.phase === 'leader' ? vLeader() : ''}
      ${s.pending ? vPending() : ''}
      ${vBoard(view, myTurn)}
    </div><div>
      <div class="card plist"><h3>Gracze</h3>${s.players.map((q, i) => `<div class="p ${i === s.turn && s.phase === 'play' ? 'cur' : ''} ${q.id === view.id ? 'view' : ''}" data-view="${esc(q.id)}" role="button" tabindex="0">
        <span class="dot ${i === s.turn && s.phase === 'play' ? 'on' : ''}"></span>
        <span><b>${esc(q.name)}</b>${i === s.leader ? ' <span class="chip">lider</span>' : ''}${q.bot ? ' <span class="chip">komputer</span>' : ''}<br><span class="mute">${esc(s.industry.levels[q.level].name)} (${L[q.level]}) · ${q.passed ? 'spasował(a)' : q.n + ' 🅽'}</span></span>
        <b>${q.score}</b></div>`).join('')}<p class="mute">Kliknij gracza, aby zobaczyć jego planszę.</p></div>
      <div class="card"><h3>Przebieg gry</h3><div class="log">${s.log.slice(-60).reverse().map((l) => `<p class="l-${esc(l.k)}">${esc(l.t)}</p>`).join('')}</div></div>
      <div class="row"><button class="sec" id="gExit">Wyjdź do menu</button>${S.mode === 'multi' ? `<span class="mute">Kod gry: <b>${esc(S.code)}</b></span>` : ''}</div>
    </div></div>`;
}

function vLeader() {
  const s = st(), leader = s.players[s.leader];
  const promos = s.players.filter((q) => mine(q.id)).map((q) => ({ q, ps: ZT.promoStatus(s, q.id) })).filter((x) => x.ps && x.ps.ok && !x.ps.already);
  const pr = promos.length ? `<div class="card" style="background:var(--teal-bg)"><h3>Możliwy awans!<button class="q" data-help="awans">?</button></h3>${promos.map(({ q }) => `<p>${esc(q.name)}: „${esc(s.industry.levels[q.level].name)}” → „${esc(s.industry.levels[q.level + 1].name)}”. <button data-promo="${esc(q.id)}">Awansuj</button></p>`).join('')}<p class="mute">Po awansie wykonujesz tylko zadania nowego szczebla (do zespołów możesz dołączać na każdym).</p></div>` : '';
  if (!mine(leader.id)) return pr;
  const d = S.ld || (S.ld = { mgr: 6, trn: 6, fund: 15 });
  const pts = ZT.MGR_PTS[d.mgr] + ZT.MGR_PTS[d.trn] + ZT.FUND_PTS[d.fund];
  const track = (k, opts, table, unit) => `<div class="track">${opts.map((v) => `<button data-ld="${k},${v}" class="${d[k] === v ? 'on' : ''}">${v}${unit}<small>${table[v] > 0 ? '+' : ''}${table[v]} pkt</small></button>`).join('')}</div>`;
  const awaiting = s.players.filter((q) => !mine(q.id) && (() => { const ps = ZT.promoStatus(s, q.id); return ps && ps.ok && !ps.already; })());
  return `${pr}<div class="card"><h3>Plansza główna – decyzja lidera<button class="q" data-help="lider">?</button></h3>
    <p class="mute">Więcej wsparcia ułatwia szkolenia, ale kosztuje firmę punkty. Mniej wsparcia daje punkty od razu.</p>
    <p><b>Akcje przełożonego</b> (szkolenia oznaczone P)</p>${track('mgr', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], ZT.MGR_PTS, '')}
    <p><b>Akcje działu szkoleń</b> (szkolenia oznaczone S)</p>${track('trn', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], ZT.MGR_PTS, '')}
    <p><b>Fundusz szkoleń</b> (koszt y szkoleń)</p>${track('fund', Object.keys(ZT.FUND_PTS).map(Number), ZT.FUND_PTS, '$')}
    <p style="font-size:20px">Zmiana wyniku firmy: <b class="${pts < 0 ? 'err' : 'okc'}">${pts > 0 ? '+' : ''}${pts} pkt</b></p>
    ${awaiting.length ? `<p class="mute">Awansować mogą jeszcze: ${awaiting.map((q) => esc(q.name)).join(', ')} – po zatwierdzeniu planszy awans będzie możliwy dopiero w następnej rundzie.</p>` : ''}
    <button id="ldOk">Zatwierdź planszę i zacznij rundę</button></div>`;
}

function vPending() {
  const s = st(), pd = s.pending, ini = P(pd.p), task = s.industry.levels[pd.li].tasks[pd.ti];
  const mineNow = pd.helpers.filter((h) => mine(h) && !pd.acc.includes(h));
  return `<div class="card" style="background:var(--teal-bg)"><h3>Zaproszenie do zespołu</h3>
    <p>${esc(ini.name)} zaprasza do wspólnego wykonania zadania <b>„${esc(task.name)}”</b>. Pomocnik wydaje ${s.settings.helperCost} 🅽 i dostaje ${s.settings.helperPts} pkt; kompetencje w zespole się nie sumują – liczy się najwyższy poziom.</p>
    ${mineNow.map((h) => `<p><b>${esc(P(h).name)}:</b> <button data-acc="${esc(h)}">Dołączam</button> <button class="sec" data-dec="${esc(h)}">Odmawiam</button></p>`).join('')}
    ${mine(pd.p) ? '<button class="sec" id="pCancel">Wycofaj zaproszenie</button>' : ''}</div>`;
}

function vBoard(p, myTurn) {
  const s = st(), ind = s.industry;
  const needs = {}; // podświetl kompetencje potrzebne do zadań szczebla gracza
  ind.levels[p.level].tasks.forEach((t) => t.req.forEach(([c, l]) => { needs[c] = Math.max(needs[c] || 0, l); }));
  const ps = ZT.promoStatus(s, p.id);
  const comps = ind.comps.map((c, ci) => `<div class="crow"><span>${esc(c)}</span><span class="cells" aria-label="poziom ${p.comp[ci]} z 5">${[1, 2, 3, 4, 5].map((v) => `<i class="${v <= p.comp[ci] ? 'f' : ''} ${needs[ci] === v && p.comp[ci] < v ? 'need' : ''}"></i>`).join('')}</span></div>`).join('');
  const tasks = ZT.taskOptions(s, p.id).map((o) => {
    const t = o.task;
    const help = !o.ok && myTurn && ZT.helperPossible(s, p.id) ? true : (o.ok && o.deficit > 0 && myTurn);
    const pen = o.deficit > 0 && o.deficit <= 2 ? `<span class="chip bad">brak ${o.deficit}: ${esc(o.deficit === 1 ? ZT.CONS[t.cons].d1 : ZT.CONS[t.cons].d2)}</span>` : '';
    return `<div class="task ${o.ok ? 'ok' : ''}"><h4>${esc(t.name)}</h4>
      <span class="meta">nakład ${t.effort} 🅽 · wartość ${t.value} pkt · zostało ${s.tokens[o.li][o.ti]}/${t.freq}</span>
      <div>${o.missing.map((m) => `<span class="chip ${m.gap ? 'bad' : ''}">${esc(ind.comps[m.c])} ${m.need}${m.gap ? ' (masz ' + m.have + ')' : ''}</span>`).join('')}</div>
      <span class="meta">Przy braku kompetencji: ${t.cons} – ${esc(t.cons === 'D' && t.consText ? t.consText : ZT.CONS[t.cons].name)}${t.grow != null ? ` · rośnie: ${esc(ind.comps[t.grow])}` : ''}</span>${pen}
      ${myTurn ? `<div class="act"><button data-task="${o.li},${o.ti}" ${o.ok ? '' : 'disabled'} title="${esc(o.why)}">Wykonaj (−${o.cost} 🅽)</button>${s.players.length > 1 ? `<button class="sec" data-team="${o.li},${o.ti}" ${help || !o.ok ? '' : ''}>Z zespołem…</button>` : ''}</div>${o.ok ? '' : `<span class="meta err">${esc(o.why)}</span>`}` : ''}</div>`;
  }).join('');
  let train = '';
  if (myTurn) {
    const opts = ZT.trainOptions(s, p.id);
    train = `<div class="card"><h3>Szkolenia<button class="q" data-help="szkolenia">?</button></h3><p class="mute">Pole x/y/z: x 🅽 z Twojej puli · y $ z funduszu · z wsparcie (P przełożony, S dział szkoleń). Szkolenie podnosi kompetencję o 1.</p>
      <div class="scroll"><table class="mtx"><thead><tr><th>Kompetencja</th>${ind.methods.map((m) => `<th>${esc(m)}</th>`).join('')}</tr></thead><tbody>
      ${ind.comps.map((c, ci) => `<tr><td>${esc(c)} <b>${p.comp[ci]}</b></td>${ind.methods.map((m, mi) => { const o = opts.find((x) => x.c === ci && x.m === mi); return `<td>${o ? `<button data-train="${ci},${mi}" ${o.ok ? '' : 'disabled'} title="${esc(o.why || 'Szkolenie: ' + m)}">${o.cell.x}/${o.cell.y}/${o.cell.z}</button>` : ''}</td>`; }).join('')}</tr>`).join('')}
      </tbody></table></div></div>`;
  }
  const can = myTurn && ZT.canAct(s, p.id);
  return `<div class="card pb"><div class="row" style="justify-content:space-between"><div><h2>${esc(p.name)}</h2><p class="mute">${esc(ind.levels[p.level].name)} · szczebel ${L[p.level]} · <b style="color:var(--ink)">${p.score} pkt</b></p></div>
      <div><span class="mute">Znaczniki nakładu</span><div class="pips">${Array.from({ length: s.settings.nPerRound }, (_, k) => `<i class="${k < p.n ? '' : 'e'}"></i>`).join('')}</div></div></div>
      <div class="comps">${comps}</div>
      ${ps ? `<details style="margin-top:10px" ${ps.ok ? 'open' : ''}><summary><b>Droga do awansu</b> na „${esc(ind.levels[p.level + 1].name)}”${ps.ok ? ' – <span class="okc">warunki spełnione</span>' : ''}</summary><ul class="promo-list">${ps.items.map((it) => `<li class="${it.ok ? 'okc' : ''}">${it.ok ? '✓' : '○'} ${esc(it.label)}: ${it.have}/${it.need}</li>`).join('')}</ul></details>` : '<p class="okc">Najwyższy szczebel kariery.</p>'}
    </div>
    <div class="card"><h3>Zadania – szczebel ${L[p.level]}<button class="q" data-help="zadania">?</button></h3><div class="tasks">${tasks}</div></div>
    ${train}
    ${myTurn ? `<div class="card">${can ? '' : '<p class="err">Nie masz już dostępnych ruchów – spasuj.</p>'}<button class="${S.passArm ? 'danger' : 'sec'}" id="gPass">${S.passArm ? `Na pewno? Odrzucasz ${p.n} 🅽` : 'Pasuję w tej rundzie'}</button></div>` : ''}`;
}

function vEnd() {
  const s = st(), r = ZT.ranking(s);
  return `<div class="card"><h1>Koniec gry</h1><p>Wynik firmy „${esc(s.industry.firm || s.industry.name)}”: <b style="font-size:28px;color:var(--claret)">${s.board.vp} pkt</b></p>
    <ol class="rank">${r.map((x) => `<li><b>${esc(x.name)}</b> – ${x.score} pkt · ${esc(s.industry.levels[x.level].name)} (${L[x.level]})</li>`).join('')}</ol>
    <p class="mute">Do omówienia: kto awansował i dlaczego, które szkolenia się opłaciły, jak decyzje liderów wpłynęły na wynik firmy, kiedy praca w zespole pomogła.</p>
    <div class="row">${isHost() ? '<button id="eAgain">Zagraj jeszcze raz w tej branży</button>' : ''}<button class="sec" id="gExit">Wyjdź do menu</button></div></div>
    <div class="card"><h3>Przebieg gry</h3><div class="log">${s.log.slice().reverse().map((l) => `<p class="l-${esc(l.k)}">${esc(l.t)}</p>`).join('')}</div></div>`;
}

/* ---------- okna: informacje, pomoc, zespół ---------- */
const HELP = {
  ogolne: ['Zasady w skrócie', `<p>Każda runda: gracze dostają po ${'8'} 🅽 (znaczników nakładu). Zaczynając od lidera, każdy po kolei wykonuje jedną akcję – <b>szkolenie</b> albo <b>zadanie</b> – aż skończą się 🅽 lub spasuje.</p><p>Za zadania dostajesz punkty (i firma też). Szkolenia podnoszą kompetencje. Gdy spełnisz warunki, na początku rundy awansujesz na wyższy szczebel, gdzie zadania są cenniejsze.</p><p>Od drugiej rundy lider ustawia planszę główną: ile akcji ma przełożony, ile dział szkoleń i jak duży jest fundusz szkoleń. Hojne wsparcie kosztuje firmę punkty.</p><p>Gra kończy się po ustalonej liczbie rund. Wygrywa gracz z największą liczbą punktów; wspólnym wynikiem jest wynik firmy.</p>`],
  zadania: ['Zadania', `<p>Możesz wykonywać tylko zadania swojego szczebla. Potrzebujesz wymaganych kompetencji na podanym poziomie i tylu 🅽, ile wynosi nakład.</p><p>Jeśli brakuje Ci łącznie 1 lub 2 punktów kompetencji, możesz wykonać zadanie, ale ponosisz konsekwencję:</p><ul>${Object.entries(ZT.CONS).map(([k, c]) => `<li><b>${k}</b> – ${c.name}: brak 1 → ${c.d1}; brak 2 → ${c.d2}</li>`).join('')}</ul><p>Przy większym braku zaproś innych do zespołu. Częstotliwość mówi, ile razy w rundzie można wykonać zadanie. Po wykonaniu rośnie wskazana kompetencja (doświadczenie).</p>`],
  zespol: ['Praca w zespole', '<p>Wykonujący zadanie zaprasza graczy z dowolnego szczebla. Kompetencje się nie sumują: dla każdej liczy się najwyższy poziom w zespole. Każdy pomocnik wydaje 1 🅽 i dostaje 1 pkt, wykonujący płaci nakład i dostaje wartość zadania. Na kilku urządzeniach zaproszeni muszą się zgodzić.</p>'],
  szkolenia: ['Szkolenia', '<p>Wybierz kompetencję i metodę. Zapis x/y/z: x – Twoje 🅽, y – pieniądze z funduszu szkoleń (wspólnego dla wszystkich), z – potrzebna akcja przełożonego (P) lub działu szkoleń (S). Gdy fundusz albo akcje się skończą, te metody są niedostępne do końca rundy. Najwyższy poziom kompetencji to 5.</p>'],
  lider: ['Lider i plansza główna', `<p>Lider zmienia się co rundę (przechodzi na następnego gracza). Od 2. rundy ustawia trzy tory. Każde pole daje firmie punkty albo je zabiera:</p><p><b>Przełożony i dział szkoleń:</b> ${Object.entries(ZT.MGR_PTS).map(([k, v]) => `${k}: ${v > 0 ? '+' : ''}${v}`).join(' · ')}</p><p><b>Fundusz:</b> ${Object.entries(ZT.FUND_PTS).map(([k, v]) => `${k}$: ${v > 0 ? '+' : ''}${v}`).join(' · ')}</p><p>W 1. rundzie obowiązuje 6 / 6 / 15$.</p>`],
  awans: ['Awans', '<p>Awansować można na początku rundy (przed zatwierdzeniem planszy przez lidera), najwyżej o jeden szczebel. Domyślne warunki:</p><ul><li><b>I → II:</b> 3 wykonane zadania szczebla I (w tym 2 różne i 1 bez kary) oraz gotowość do co najmniej 2 zadań szczebla II (brak najwyżej 1 poziomu przy każdej kompetencji).</li><li><b>II → III:</b> tak samo na szczeblu II, a do tego przynajmniej raz praca w zespole z innym graczem.</li></ul><p>Zespół może zmienić warunki w zakładce „Ustawienia i awanse”.</p>'],
  start: ['Kompetencje startowe', '<p>Na planszy gracza zaznaczasz łącznie 6 pól: przy wybranych kompetencjach pole 1, a przy niektórych także 2. Wyższych pól nie zaznacza się na starcie. Wybierz kompetencje potrzebne do zadań szczebla I.</p>'],
  branza: ['Karta zadań i karta szkoleń', '<p>Ustalcie trzy stanowiska (niższe, średnie, wyższe), po 4 zadania na każdym. Przy zadaniu: nakład 1–3, wartość (I: 1–5, II: 3–7, III: 6–10), 2–3 kompetencje z poziomem 1–5, konsekwencję A/B/C/D, kompetencję, która rośnie, i częstotliwość 3–6.</p><p>Najlepiej, gdy większość kompetencji pojawia się przy co najmniej dwóch zadaniach. Łącznie nie więcej niż 12 kompetencji. Wyższe stanowisko nie może mieć niższych wymagań.</p><p>Na karcie szkoleń przy każdej kompetencji wpiszcie 1–3 metody w postaci x/y/z.</p>']
};
function modal(html) { $('#modal').innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div>${html}<p style="margin-top:16px"><button id="mClose">Zamknij</button></p></div></div>`; $('#mClose').focus(); }
function help(topic) { const h = HELP[topic] || HELP.ogolne; modal(`<h2>${h[0]}</h2>${h[1]}`); }
function info() {
  modal(`<h2>O grze</h2><p><b>Zarządzanie talentami</b> – gra dydaktyczna o ścieżce kariery, rozwoju kompetencji i szkoleniach. Opracował: Marek Kalinowski (części 1 i 2, 2025).</p>
  <p>Wersja komputerowa pozwala grać na jednym urządzeniu albo na kilku naraz (każdy student na swoim). Zawiera 10 gotowych branż oraz puste karty do wypełnienia przez zespół, tak jak w części 1 ćwiczenia.</p>
  <p><b>Czego uczy:</b> łączenia zadań stanowiska z wymaganymi kompetencjami; doboru metod szkolenia (koszt pracownika, koszt pracodawcy, potrzebne wsparcie); skutków pracy poniżej wymaganych kompetencji; warunków awansu; kompromisu lidera między wsparciem rozwoju a bieżącym wynikiem firmy; pracy zespołowej, w której liczą się kompetencje najlepszego, a nie suma.</p>
  <p class="mute">Zasady awansu, liczba rund (8) i sposób liczenia częstotliwości (co rundę) to ustawienia domyślne wersji komputerowej, zmieniane w lobby.</p>`);
}
function teamModal(li, ti) {
  const s = st(), pid = s.players[s.turn].id, task = s.industry.levels[li].tasks[ti];
  const others = s.players.filter((q) => q.id !== pid);
  const sel = new Set();
  const draw = () => {
    const ev = ZT.evalTask(s, pid, li, ti, [...sel]);
    $('#tmEval').innerHTML = `${ev.missing.map((m) => `<span class="chip ${m.gap ? 'bad' : ''}">${esc(s.industry.comps[m.c])} ${m.need} (zespół: ${m.have})</span>`).join('')}
      <p>${ev.ok ? `<span class="okc">Można wykonać</span> – koszt ${ev.cost} 🅽${ev.deficit ? `, brak ${ev.deficit}: ${esc(ev.deficit === 1 ? ZT.CONS[task.cons].d1 : ZT.CONS[task.cons].d2)}` : ', bez kary'}` : `<span class="err">${esc(ev.why)}</span>`}</p>`;
    $('#tmOk').disabled = !ev.ok || !sel.size;
  };
  modal(`<h2>Zespół: ${esc(task.name)}<button class="q" data-help="zespol">?</button></h2><p class="mute">Zaznacz, kogo zapraszasz. Liczy się najwyższy poziom każdej kompetencji w zespole.</p>
    ${others.map((q) => `<label class="row" style="padding:6px 0"><input type="checkbox" data-tm="${esc(q.id)}" ${q.n < s.settings.helperCost ? 'disabled' : ''} style="width:24px;min-height:24px">
      <span><b>${esc(q.name)}</b> <span class="mute">${esc(s.industry.levels[q.level].name)} · ${q.n} 🅽</span><br><span class="mute">${task.req.map(([c]) => `${esc(s.industry.comps[c])} ${q.comp[c]}`).join(' · ')}</span></span></label>`).join('')}
    <div id="tmEval"></div><button id="tmOk">${S.mode === 'multi' ? 'Wyślij zaproszenie' : 'Wykonaj zadanie w zespole'}</button>`);
  $('#modal').addEventListener('change', (e) => { const id = e.target.dataset.tm; if (id) { e.target.checked ? sel.add(id) : sel.delete(id); draw(); } });
  $('#tmOk').onclick = () => {
    const hs = [...sel]; $('#modal').innerHTML = '';
    // na jednym urządzeniu wszyscy siedzą razem – zgoda ustna; zaproszenie do gracza komputerowego potwierdza komputer
    dispatch({ type: 'task', p: pid, li, ti, helpers: hs, confirmed: S.mode === 'local' });
  };
  draw();
}

/* ---------- akcje ekranów ---------- */
async function newGame(mode) {
  const seed = Math.floor(Math.random() * 2 ** 31);
  const state = ZT.newGame(IND.list[0], [], {}, seed);
  S.tab = 'branza'; S.screen = 'game';
  if (mode === 'local') { Object.assign(S, { mode, code: null, me: null, host: true, state, version: 0 }); saveSession(); render(); return; }
  try {
    const code = await Net.create(state);
    Object.assign(S, { mode, code, me: null, host: true, state, version: 1 }); saveSession(); connect(); render();
  } catch (e) { toast('Nie udało się utworzyć gry na serwerze. Sprawdź internet albo graj na jednym urządzeniu.'); S.screen = 'home'; render(); }
}
async function join() {
  const code = $('#jCode').value.trim().toUpperCase(), name = $('#jName').value.trim(), msg = $('#jMsg');
  if (code.length !== 5) { msg.textContent = 'Kod gry ma 5 znaków.'; return; }
  msg.textContent = 'Łączenie…';
  let row; try { row = await Net.get(code); } catch (e) { msg.textContent = 'Brak połączenia z serwerem gry.'; return; }
  if (!row) { msg.textContent = 'Nie ma gry o tym kodzie.'; return; }
  Object.assign(S, { mode: 'multi', code, host: false, state: row.state, version: row.version, screen: 'game', tab: 'komp' });
  const sess = store.get('zt_session');
  const known = sess && sess.code === code && sess.me && row.state.players.some((q) => q.id === sess.me);
  const byName = row.state.players.find((q) => !q.bot && q.name.toLowerCase() === name.toLowerCase());
  if (known) S.me = sess.me;
  else if (byName && row.state.phase !== 'setup') S.me = byName.id; // powrót na innym urządzeniu
  else if (row.state.phase === 'setup') {
    if (!name) { msg.textContent = 'Wpisz swoje imię.'; S.screen = 'home'; return; }
    const id = 'u' + Math.random().toString(36).slice(2, 10);
    connect();
    if (!(await dispatch({ type: 'addPlayer', name, id }))) { S.screen = 'home'; render(); return; }
    S.me = id;
  } else { msg.textContent = 'Gra już trwa. Wpisz dokładnie to samo imię, pod którym grasz.'; S.screen = 'home'; return; }
  saveSession(); connect(); render();
}
function resume() {
  const sess = store.get('zt_session'); if (!sess) return;
  Object.assign(S, { mode: sess.mode, code: sess.code, me: sess.me, host: sess.host, screen: 'game' });
  if (sess.mode === 'local') { S.state = store.get('zt_local'); render(); }
  else { S.state = null; S.version = 0; connect(); pull(false).then(render); }
}
function exitToMenu() { clearInterval(S.poll); clearTimeout(S.botTimer); S.screen = 'home'; S.state = null; render(); }

function commitPromo() {
  const s = st(), n = (id) => +$('#' + id).value;
  const settings = { rounds: n('sRounds'), nPerRound: n('sN'), freqMode: $('#sFreq').value, helperCost: n('sHc'), helperPts: n('sHp') };
  const promo = [0, 1].map((k) => ({ minTasks: n(`pr${k}minTasks`), minDistinct: n(`pr${k}minDistinct`), minClean: n(`pr${k}minClean`), readyTasks: n(`pr${k}readyTasks`), slack: n(`pr${k}slack`), needTeam: $(`#pr${k}needTeam`).value === '1' }));
  dispatch({ type: 'setSettings', settings }).then((ok) => ok && dispatch({ type: 'indEdit', op: 'set', path: ['promo'], value: promo })).then((ok) => ok && toast('Zapisano ustawienia.'));
  return s;
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('button,[data-view]'); if (!el) return;
  const d = el.dataset, s = st();
  if (el.id === 'bInfo') return info();
  if (el.id === 'bHelp') return help(s && s.phase === 'setup' ? 'branza' : 'ogolne');
  if (d.help) return help(d.help);
  if (el.id === 'mClose') { $('#modal').innerHTML = ''; return; }
  if (el.id === 'hLocal') return newGame('local');
  if (el.id === 'hMulti') return newGame('multi');
  if (el.id === 'hJoin') return join();
  if (el.id === 'hResume') return resume();
  if (el.id === 'lExit' || el.id === 'gExit') return exitToMenu();
  if (d.tab) { S.tab = d.tab; return render(); }
  if (el.id === 'aAdd' || el.id === 'aMe') {
    const name = $('#aName').value.trim(); if (!name) return toast('Wpisz imię.');
    const id = 'u' + Math.random().toString(36).slice(2, 10);
    return dispatch({ type: 'addPlayer', name, id }).then((ok) => { if (ok && el.id === 'aMe') { S.me = id; saveSession(); render(); } });
  }
  if (el.id === 'aBot') { const names = ['Ada', 'Borys', 'Celina', 'Damian', 'Ewa', 'Feliks', 'Gaja', 'Henryk']; const used = new Set(s.players.map((q) => q.name)); const nm = names.find((x) => !used.has(x + ' (komputer)')) || 'Bot'; return dispatch({ type: 'addPlayer', name: nm + ' (komputer)', bot: true }); }
  if (d.rm) return dispatch({ type: 'removePlayer', target: d.rm }).then((ok) => { if (ok && d.rm === S.me) { S.me = null; saveSession(); render(); } });
  if (el.id === 'lStart') return dispatch({ type: 'start' });
  if (d.ind) { const src = d.ind === 'wlasna' ? IND.blank() : IND.list.find((x) => x.id === d.ind); return dispatch({ type: 'indEdit', op: 'load', industry: src }); }
  if (el.id === 'eAddComp') return dispatch({ type: 'indEdit', op: 'addComp' });
  if (d.delc != null) return dispatch({ type: 'indEdit', op: 'delComp', c: +d.delc });
  if (el.id === 'eCopy') { const txt = JSON.stringify(s.industry); navigator.clipboard.writeText(txt).then(() => toast('Skopiowano. Wklej do pliku albo notatki, żeby zapisać branżę.'), () => { $('#eLoadBox').hidden = false; $('#eJson').value = txt; toast('Skopiuj tekst z pola poniżej.'); }); return; }
  if (el.id === 'eLoadShow') { $('#eLoadBox').hidden = false; return; }
  if (el.id === 'eLoad') {
    let ind; try { ind = JSON.parse($('#eJson').value); } catch (x) { return toast('To nie jest zapisana branża.'); }
    if (!ind || !Array.isArray(ind.comps) || !Array.isArray(ind.levels) || ind.levels.length !== 3) return toast('To nie jest zapisana branża.');
    return dispatch({ type: 'indEdit', op: 'load', industry: ind });
  }
  if (d.pick) {
    const [pid, ci, v] = d.pick.split(','); const p = P(pid);
    const comp = (S.draft[pid] || p.comp).slice(); comp[+ci] = +v;
    const sum = comp.reduce((a, b) => a + b, 0);
    if (sum > s.settings.startPoints) return toast(`Najwyżej ${s.settings.startPoints} pól – najpierw zmniejsz inną kompetencję.`);
    S.draft[pid] = comp;
    if (sum === s.settings.startPoints) return dispatch({ type: 'setComps', p: pid, comp }).then((ok) => { if (ok) { delete S.draft[pid]; render(); } });
    return render();
  }
  if (el.id === 'sSave') return commitPromo();
  if (d.view) { S.viewP = d.view; S.passArm = false; return render(); }
  if (d.ld) { const [k, v] = d.ld.split(','); S.ld = Object.assign({}, S.ld, { [k]: +v }); return render(); }
  if (el.id === 'ldOk') { const ld = S.ld || { mgr: 6, trn: 6, fund: 15 }; S.ld = null; return dispatch({ type: 'leaderSet', p: s.players[s.leader].id, mgr: ld.mgr, trn: ld.trn, fund: ld.fund }); }
  if (d.promo) return dispatch({ type: 'promote', p: d.promo });
  if (d.task) { const [li, ti] = d.task.split(',').map(Number); S.passArm = false; return dispatch({ type: 'task', p: s.players[s.turn].id, li, ti }); }
  if (d.team) { const [li, ti] = d.team.split(',').map(Number); return teamModal(li, ti); }
  if (d.train) { const [c, m] = d.train.split(',').map(Number); S.passArm = false; return dispatch({ type: 'train', p: s.players[s.turn].id, c, m }); }
  if (el.id === 'gPass') { if (!S.passArm) { S.passArm = true; return render(); } S.passArm = false; return dispatch({ type: 'pass', p: s.players[s.turn].id }); }
  if (d.acc) return dispatch({ type: 'accept', p: d.acc });
  if (d.dec) return dispatch({ type: 'decline', p: d.dec });
  if (el.id === 'pCancel') return dispatch({ type: 'cancelInvite', p: s.pending.p });
  if (el.id === 'eAgain') {
    const ns = ZT.newGame(s.industry, s.players.map((q) => ({ id: q.id, name: q.name, bot: q.bot })), s.settings, Math.floor(Math.random() * 2 ** 31));
    if (S.mode === 'local') { S.state = ns; S.tab = 'komp'; saveSession(); render(); return; }
    Net.put(S.code, S.version, ns).then((v) => { if (v > 0) { S.state = ns; S.version = v; S.tab = 'komp'; render(); try { S.ch && S.ch.send({ type: 'broadcast', event: 'v', payload: { v } }); } catch (x) { /* */ } } else pull(false); });
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#modal').innerHTML) $('#modal').innerHTML = '';
  if (e.key === 'Enter' && e.target.dataset && e.target.dataset.view) e.target.click();
  if (e.key === 'Enter' && (e.target.id === 'jCode' || e.target.id === 'jName')) join();
  if (e.key === 'Enter' && e.target.id === 'aName') { const b = $('#aAdd') || $('#aMe'); b && b.click(); }
});
// edytor branży: zapis po zmianie pola
document.addEventListener('change', (e) => {
  const el = e.target, s = st(); if (!s || s.phase !== 'setup' || el.closest('#modal')) return;
  if (el.dataset.path) {
    const path = JSON.parse(el.dataset.path);
    let v = el.value;
    if ('num' in el.dataset) v = +v;
    if ('grow' in el.dataset) v = v === '' ? null : +v;
    return dispatch({ type: 'indEdit', op: 'set', path, value: v });
  }
  if (el.dataset.cell) {
    const [ci, mi] = el.dataset.cell.split(',').map(Number);
    const raw = el.value.trim().toUpperCase().replace(/\s/g, '');
    let cell = null;
    if (raw) {
      const m = raw.match(/^([1-3])\/([1-5])\/([PS-])$/);
      if (!m) { toast('Wpisz x/y/z, np. 2/1/P (x 1–3, y 1–5, z P, S albo -).'); el.value = ''; return; }
      cell = { x: +m[1], y: +m[2], z: m[3] };
    }
    return dispatch({ type: 'indEdit', op: 'set', path: ['train', ci, mi], value: cell });
  }
  if (el.dataset.req) {
    const [li, ti, k] = el.dataset.req.split(',').map(Number);
    const box = el.closest('.f');
    const req = [0, 1, 2].map((j) => {
      const c = box.querySelector(`[data-req="${li},${ti},${j}"][data-part="c"]`).value;
      const l = +box.querySelector(`[data-req="${li},${ti},${j}"][data-part="l"]`).value;
      return c === '' ? null : [+c, l];
    }).filter(Boolean);
    void k;
    return dispatch({ type: 'indEdit', op: 'set', path: ['levels', li, 'tasks', ti, 'req'], value: req });
  }
});

window.addEventListener('error', (e) => { console.error(e.error || e.message); });
const sess = store.get('zt_session');
if (sess && sess.mode === 'local' && store.get('zt_local')) S.screen = 'home';
render();
window.__zt = S; // do testów
}

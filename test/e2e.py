# Testy w przeglądarce: jedno urządzenie i kilka urządzeń (serwer Supabase podmieniony na pamięć).
import json, re, sys, threading, random, time, http.server, socketserver, functools, os
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('ROOTDIR') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shots'); os.makedirs(OUT, exist_ok=True)
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
Handler.log_message = lambda *a: None
srv = socketserver.TCPServer(('127.0.0.1', 0), Handler); PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/index.html'

ROOMS = {}; lock = threading.Lock()
def fake_supabase(route):
    req = route.request; fn = req.url.rsplit('/', 1)[-1]; body = json.loads(req.post_data or '{}')
    with lock:
        if fn == 'zt_create':
            code = ''.join(random.choice('ABCDEFGHJKMNPQRSTUVWXYZ23456789') for _ in range(5))
            ROOMS[code] = {'state': body['p_state'], 'version': 1}; res = code
        elif fn == 'zt_get':
            r = ROOMS.get(body['p_code'].upper()); res = [r] if r else []
        elif fn == 'zt_put':
            r = ROOMS.get(body['p_code'].upper())
            if r and r['version'] == body['p_version']:
                r['version'] += 1; r['state'] = body['p_state']; res = r['version']
            else: res = -1
        else: return route.fulfill(status=404, body='{}')
    route.fulfill(status=200, content_type='application/json', body=json.dumps(res))

errors = []
def page_for(ctx, name):
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
    pg.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and errors.append(f'{name} console: {m.text}'))
    return pg

def setup_ctx(browser, w=1280, h=900):
    ctx = browser.new_context(viewport={'width': w, 'height': h})
    ctx.route(re.compile(r'.*supabase\.co/rest/v1/rpc/.*'), fake_supabase)
    ctx.route(re.compile(r'.*(jsdelivr|googleapis|gstatic).*'), lambda r: r.abort())
    return ctx

def S(pg): return pg.evaluate('window.__zt.state')

def pick_comps(pg):
    # w każdej karcie gracza zaznacz poziom 2 przy pierwszych 3 kompetencjach potrzebnych na szczeblu I
    for _ in range(12):
        st = S(pg)
        me = pg.evaluate('window.__zt.mode === "multi" ? window.__zt.me : null')
        mine = [q for q in st['players'] if not q['bot'] and not q['ready'] and (me is None or q['id'] == me)]
        if not mine: return
        q = mine[0]
        need = []
        for t in st['industry']['levels'][0]['tasks']:
            for c, l in t['req']:
                if c not in need: need.append(c)
        for c in need[:3]:
            pg.click(f'[data-pick="{q["id"]},{c},2"]'); pg.wait_for_timeout(60)
        pg.wait_for_timeout(150)

def take_turn(pg, me_ids, local):
    """Wykonuje jeden ruch, jeśli to ruch tego urządzenia. Zwraca True, gdy coś zrobiono."""
    st = S(pg)
    if not st or st['phase'] == 'end': return False
    if pg.locator('[data-acc]').count():
        pg.locator('[data-acc]').first.click(); return True
    if pg.locator('[data-promo]').count():
        pg.locator('[data-promo]').first.click(); return True
    if st['phase'] == 'leader':
        if pg.locator('#ldOk').count():
            opts = pg.locator('[data-ld^="fund,"]'); opts.nth(random.randint(3, 6)).click()
            pg.locator('[data-ld^="mgr,"]').nth(random.randint(4, 7)).click()
            pg.click('#ldOk'); return True
        return False
    if st['phase'] != 'play' or st['pending']: return False
    cur = st['players'][st['turn']]
    if cur['bot'] or (not local and cur['id'] not in me_ids): return False
    tasks = pg.locator('[data-task]:not([disabled])')
    trains = pg.locator('[data-train]:not([disabled])')
    r = random.random()
    if tasks.count() and (r < 0.6 or not trains.count()):
        tasks.nth(random.randrange(tasks.count())).click(); return True
    if trains.count():
        trains.nth(random.randrange(trains.count())).click(); return True
    pg.click('#gPass'); pg.wait_for_timeout(50); pg.click('#gPass'); return True

def check(cond, msg):
    print(('  ok   ' if cond else '  FAIL ') + msg)
    if not cond: errors.append(msg)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])

    # ---------- 1. jedno urządzenie ----------
    print('Jedno urządzenie')
    ctx = setup_ctx(browser); pg = page_for(ctx, 'local'); pg.goto(URL)
    pg.screenshot(path=f'{OUT}/01_start.png')
    pg.click('#hLocal')
    pg.click('[data-ind="it"]'); pg.wait_for_timeout(100)
    check('IT' in S(pg)['industry']['name'], 'wybór branży IT')
    pg.screenshot(path=f'{OUT}/02_branza.png', full_page=False)
    # edycja pola przez studentów
    pg.fill('[data-path=\'["levels",0,"tasks",0,"name"]\']', 'Poprawki błędów (zmienione)'); pg.press('[data-path=\'["levels",0,"tasks",0,"name"]\']', 'Tab')
    check(S(pg)['industry']['levels'][0]['tasks'][0]['name'] == 'Poprawki błędów (zmienione)', 'edycja nazwy zadania zapisana')
    pg.fill('[data-cell="0,0"]', '1/2/P'); pg.press('[data-cell="0,0"]', 'Tab')
    check(S(pg)["industry"]["train"][0][0] == {"x": 1, "y": 2, "z": "P"}, 'edycja pola karty szkoleń x/y/z')
    pg.click('[data-tab="gracze"]')
    for n in ['Ala', 'Bartek']:
        pg.fill('#aName', n); pg.click('#aAdd')
    pg.click('#aBot')
    pg.wait_for_timeout(600)
    check(len(S(pg)['players']) == 3, '3 graczy (w tym komputer)')
    pg.click('[data-tab="komp"]'); pick_comps(pg)
    pg.screenshot(path=f'{OUT}/03_kompetencje.png')
    pg.wait_for_timeout(500)
    check(all(q['ready'] for q in S(pg)['players']), 'wszyscy ustalili kompetencje')
    pg.click('[data-tab="ustaw"]'); pg.fill('#sRounds', '5'); pg.click('#sSave'); pg.wait_for_timeout(200)
    check(S(pg)['settings']['rounds'] == 5, 'zmiana liczby rund')
    pg.click('#lStart'); pg.wait_for_timeout(300)
    check(S(pg)['phase'] == 'play', 'gra rozpoczęta')
    pg.screenshot(path=f'{OUT}/04_gra.png', full_page=True)
    # zespół na jednym urządzeniu
    st = S(pg)
    if not st['players'][st['turn']]['bot']:
        pg.locator('[data-team]').first.click(); pg.wait_for_timeout(100)
        pg.screenshot(path=f'{OUT}/05_zespol.png')
        boxes = pg.locator('#modal input[type=checkbox]:not([disabled])')
        boxes.first.check(); pg.wait_for_timeout(100)
        if pg.locator('#tmOk:not([disabled])').count():
            before = S(pg)['log'][-1]['t']; pg.click('#tmOk'); pg.wait_for_timeout(200)
            check('zespół' in S(pg)['log'][-1]['t'] or S(pg)['log'][-1]['t'] != before, 'zadanie w zespole wykonane')
        else:
            pg.click('#mClose')
    t0 = time.time(); shot_leader = False
    while S(pg)['phase'] != 'end' and time.time() - t0 < 240:
        if S(pg)['phase'] == 'leader' and not shot_leader and pg.locator('#ldOk').count():
            pg.screenshot(path=f'{OUT}/06_lider.png', full_page=True); shot_leader = True
        if not take_turn(pg, [], True): pg.wait_for_timeout(250)
        else: pg.wait_for_timeout(40)
    st = S(pg)
    check(st['phase'] == 'end', f'gra lokalna dokończona (runda {st["round"]})')
    pg.screenshot(path=f'{OUT}/07_koniec.png', full_page=True)
    print('   wyniki:', [(q['name'], q['score'], q['level']) for q in st['players']], 'firma', st['board']['vp'])
    # telefon
    m = setup_ctx(browser, 390, 844); mp = page_for(m, 'mobile'); mp.goto(URL); mp.click('#hLocal'); mp.click('[data-tab="gracze"]')
    for n in ['Ola', 'Piotr']: mp.fill('#aName', n); mp.click('#aAdd')
    mp.click('[data-tab="komp"]'); pick_comps(mp); mp.click('#lStart'); mp.wait_for_timeout(300)
    mp.screenshot(path=f'{OUT}/08_telefon.png', full_page=True)
    sw = mp.evaluate('document.documentElement.scrollWidth')
    check(sw <= 392, f'brak poziomego przewijania na telefonie ({sw}px)')
    m.close(); ctx.close()

    # ---------- 2. kilka urządzeń ----------
    print('Kilka urządzeń')
    hctx = setup_ctx(browser); host = page_for(hctx, 'host'); host.goto(URL); host.click('#hMulti'); host.wait_for_timeout(400)
    code = host.evaluate('window.__zt.code'); check(bool(code) and len(code) == 5, f'utworzono pokój {code}')
    host.click('[data-ind="hotel"]'); host.wait_for_timeout(200)
    devs = []
    for n in ['Kasia', 'Tomek', 'Zosia']:
        c = setup_ctx(browser, 1100, 850); pg = page_for(c, n); pg.goto(URL)
        pg.fill('#jCode', code.lower()); pg.fill('#jName', n); pg.click('#hJoin'); pg.wait_for_timeout(500)
        devs.append((c, pg))
    host.wait_for_timeout(3500)
    check(len(S(host)['players']) == 3, 'trzech studentów dołączyło (widać u gospodarza)')
    host.click('[data-tab="gracze"]'); host.click('#aBot'); host.wait_for_timeout(600)
    # duplikat imienia
    c = setup_ctx(browser); dup = page_for(c, 'dup'); dup.goto(URL); dup.fill('#jCode', code); dup.fill('#jName', 'kasia'); dup.click('#hJoin'); dup.wait_for_timeout(600)
    check(len(S(host)['players']) == 4 or len(ROOMS[code]['state']['players']) == 4, 'drugie „Kasia” odrzucone')
    c.close()
    # równoczesne ustalanie kompetencji (konflikt wersji)
    for _, pg in devs: pg.wait_for_timeout(1600); pick_comps(pg)
    time.sleep(3)
    for _, pg in devs: pg.wait_for_timeout(1600)
    st = ROOMS[code]['state']
    check(all(q['ready'] for q in st['players']), 'wszyscy gotowi mimo równoczesnych zapisów')
    host.wait_for_timeout(1800); host.screenshot(path=f'{OUT}/09_lobby_gospodarz.png', full_page=True)
    host.click('#lStart'); host.wait_for_timeout(2500)
    check(ROOMS[code]['state']['phase'] == 'play', 'gra na kilku urządzeniach rozpoczęta')
    me = {pg: pg.evaluate('window.__zt.me') for _, pg in devs}
    # zaproszenie do zespołu
    invited = False; t0 = time.time()
    while not invited and time.time() - t0 < 30:
        for _, pg in devs:
            pg.wait_for_timeout(300); st = S(pg)
            if st['phase'] == 'play' and not st['pending'] and st['players'][st['turn']]['id'] == me[pg]:
                others = [q for q in st['players'] if q['id'] != me[pg] and not q['bot']]
                pg.locator('[data-team]').first.click(); pg.wait_for_timeout(100)
                pg.locator(f'#modal [data-tm="{others[0]["id"]}"]').check(); pg.wait_for_timeout(100)
                if pg.locator('#tmOk:not([disabled])').count():
                    pg.click('#tmOk'); invited = others[0]['id']; inviter = pg
                else: pg.click('#mClose')
                break
            elif st['phase'] == 'leader': take_turn(pg, [me[pg]], False)
        if not invited:
            for _, pg in devs: take_turn(pg, [me[pg]], False)
    if invited:
        helper = [pg for _, pg in devs if me[pg] == invited][0]
        helper.wait_for_timeout(3500)
        check(helper.locator('[data-acc]').count() == 1, 'zaproszony widzi zaproszenie na swoim urządzeniu')
        helper.screenshot(path=f'{OUT}/10_zaproszenie.png', full_page=True)
        helper.locator('[data-acc]').click(); helper.wait_for_timeout(500)
        st = ROOMS[code]['state']
        check(st['pending'] is None and any('zespół' in l['t'] for l in st['log']), 'zadanie zespołowe wykonane po zgodzie')
    # reszta gry – każdy klika tylko na swoim urządzeniu
    t0 = time.time()
    while ROOMS[code]['state']['phase'] != 'end' and time.time() - t0 < 420:
        acted = False
        for _, pg in devs:
            pg.wait_for_timeout(120)
            if take_turn(pg, [me[pg]], False): acted = True
        host.wait_for_timeout(100)
        if not acted: time.sleep(0.4)
    st = ROOMS[code]['state']
    check(st['phase'] == 'end', f'gra na kilku urządzeniach dokończona (runda {st["round"]}, wersja {ROOMS[code]["version"]})')
    time.sleep(3.5)
    for _ in range(10):
        finals = [S(pg)['phase'] for _, pg in devs] + [S(host)['phase']]
        if all(f == 'end' for f in finals): break
        time.sleep(1)
    check(all(f == 'end' for f in finals), f'wszystkie urządzenia pokazują koniec gry {finals} ' + str([pg.evaluate("[window.__zt.version, window.__zt.deferred, document.activeElement && document.activeElement.tagName]") for pg in [d[1] for d in devs] + [host]]))
    for _, pg in devs:
        x = S(pg); print('   DBG', pg.evaluate('window.__zt.me'), x['phase'], x['round'], x['turn'], len(x['log']), x['log'][-1]['t'][:80])
    x = ROOMS[code]['state']; print('   SRV', ROOMS[code]['version'], x['phase'], x['round'], len(x['log']), x['log'][-2]['t'][:80])
    devs[0][1].screenshot(path=f'{OUT}/11_koniec_multi.png', full_page=True)
    print('   wyniki:', [(q['name'], q['score'], q['level']) for q in st['players']], 'firma', st['board']['vp'])
    # powrót gracza na innym urządzeniu
    c = setup_ctx(browser); back = page_for(c, 'powrot'); back.goto(URL); back.fill('#jCode', code); back.fill('#jName', 'Tomek'); back.click('#hJoin'); back.wait_for_timeout(600)
    check(back.evaluate('window.__zt.me') == [me[pg] for _, pg in devs if S(pg)['players'] and True][1], 'powrót do trwającej gry pod tym samym imieniem')
    browser.close()

print('\nBłędy:' if errors else '\nWszystkie testy w przeglądarce przeszły.')
for e in errors[:30]: print('  ', e)
sys.exit(1 if errors else 0)

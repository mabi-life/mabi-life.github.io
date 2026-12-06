#!/usr/bin/env python3
"""마비노기 경매장 공유 시세 피드 생성기 (표준 라이브러리만 사용).

items.json의 모든 아이템에 대해:
  - auction/list → 최저 단가(min), 매물 수량(count), 시각(t)
  - auction/history → 이번 조회 창의 거래횟수(trades), 체결물량(volume)

공식 history는 대략 최근 1시간만 제공됨. 10분마다 돌면서 auction_buy_id로
중복을 제거해 docs/history_roll.json에 쌓고, 24시간 창의 trades24/volume24를
prices.json에 같이 넣는다.

한계(의도적 근사):
  - 워커가 멈추거나 주기가 1시간을 넘기면 그 사이 체결은 유실될 수 있음
  - 부분일치로 섞인 동명/유사명은 item_name 정확 일치로 걸러 냄
  - 아이템명·표시명·옵션에 '(미완성)'이 있으면 완성품 시세·체결에서 제외
  - 24h는 '수집된 고유 체결'이지 넥슨이 보장하는 공식 일일 통계가 아님
  - HOT 임계값(hotMinVolume)은 이번 피드 volume24의 대략 p80 (재료 알바/물교용)

키는 환경변수 NEXON_API_KEY에서만 읽음(로그에 키를 찍지 않음).
list 성공·history 실패 시 min/count는 유지하고 trades/volume만 비움(HOT off).
"""
import json, os, sys, time, datetime, math, zlib, threading, urllib.request, urllib.parse, urllib.error
from concurrent.futures import ThreadPoolExecutor
H = os.path.dirname(os.path.abspath(__file__))
KEY = os.environ.get('NEXON_API_KEY') or sys.exit('NEXON_API_KEY 환경변수가 필요합니다')
GAP = float(os.environ.get('GAP', '0.1'))
KST = datetime.timezone(datetime.timedelta(hours=9))
now = lambda: datetime.datetime.now(KST).isoformat(timespec='seconds')
UTC = datetime.timezone.utc
ROLL_HOURS = 24
items = json.load(open(f'{H}/items.json', encoding='utf-8'))
def recipe_names(path):
    """제작 도우미 레시피(완성품 + 중첩 재료 트리 + 마감재 fin) 이름 전부 — recipes.json이 단일 출처"""
    out = set()
    def walk(node):
        if isinstance(node, dict):
            if isinstance(node.get('n'), str): out.add(node['n'])
            for c in node.get('c') or []: walk(c)
            for g in node.get('fin') or []: walk(g)
        elif isinstance(node, list) and node:
            if isinstance(node[0], str):
                out.add(node[0])  # [이름, 수량, {하위 레시피}?]
                for x in node[2:]: walk(x)
            else:
                # fin 그룹 등: [[이름, 수량], ...] 또는 그 바깥 리스트
                for x in node: walk(x)
    try: data = json.load(open(path, encoding='utf-8'))
    except Exception: return out
    for r in data: walk(r)
    return out
base_names = {n for k, v in items.items() if not k.startswith('_') for n in v}
craft_names = recipe_names(f'{H}/docs/craft/recipes.json')
if '희미한 에너지 조각' not in craft_names:
    sys.exit('recipe_names()가 마감재(fin) 희미한 에너지 조각을 빠뜨렸습니다')
def cooking_names(path):
    """요리 레시피 페이지(docs/recipe/recipes.json) 요리 + 재료 이름 — 최저가·차익 표시용"""
    try: d = json.load(open(path, encoding='utf-8'))
    except Exception: return set()
    out = set()
    for r in d.get('recipes') or []:
        if r.get('name'): out.add(r['name'])
        for i in r.get('ingredients') or []:
            if i.get('name'): out.add(i['name'])
    return out
cook_names = cooking_names(f'{H}/docs/recipe/recipes.json')
# 요리 전용 이름은 prices.json(다른 도구가 통째로 읽음)을 키우지 않도록 recipe_prices.json 으로 따로 낸다
recipe_only = cook_names - (base_names | craft_names)
names = sorted(base_names | craft_names | cook_names)
print(f'names: items.json {len(base_names)} + craft {len(craft_names - base_names)} new + cooking {len(recipe_only)} new = {len(names)}')
out_p = f'{H}/docs/prices.json'
roll_p = f'{H}/docs/history_roll.json'
try: old = json.load(open(out_p, encoding='utf-8')).get('prices', {})
except Exception: old = {}
try: roll = json.load(open(roll_p, encoding='utf-8'))
except Exception: roll = {}
if not isinstance(roll.get('items'), dict):
    roll = {'items': {}}

def api_get(path_q):
    u = 'https://open.api.nexon.com/mabinogi/v1/' + path_q
    for a in range(4):
        try:
            r = urllib.request.urlopen(
                urllib.request.Request(u, headers={'x-nxopen-api-key': KEY, 'accept': 'application/json'}),
                timeout=25)
            return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 429 or e.code >= 500:
                time.sleep(min(30, 2 * 2 ** a)); continue
            if e.code == 400: return {}
            raise
        except Exception:
            time.sleep(3 * (a + 1))
    raise RuntimeError('retries exhausted')

def get_list(name):
    return api_get('auction/list?item_name=' + urllib.parse.quote(name))

def get_hist(name):
    return api_get('auction/history?item_name=' + urllib.parse.quote(name))

def unfinished(row):
    """미완성 매물: item_name은 완성품과 같고 item_display_name에 (미완성)이 붙는 경우가 많음."""
    for k in ('item_name', 'item_display_name'):
        if '(미완성)' in str(row.get(k) or '') or '미완성' in str(row.get(k) or ''):
            return True
    for opt in row.get('item_option') or []:
        for k in ('option_type', 'option_sub_type', 'option_value', 'option_value2', 'option_desc'):
            if '미완성' in str((opt or {}).get(k) or ''):
                return True
    return False


def extract_effects(rows):
    """경매 매물의 사용 효과를 option_sub_type 순으로 모은다. 품질이 더 높은 매물을 우선.
    효과가 있는 매물이 없으면 None (이번 조회에 매물이 없거나, 중간 재료처럼 효과가 없음)."""
    best = None
    for x in rows or []:
        q = 0
        eff = []
        for o in x.get('item_option') or []:
            if not o:
                continue
            typ = o.get('option_type') or ''
            if typ == '품질':
                try:
                    q = int(str(o.get('option_value') or '0'))
                except Exception:
                    q = 0
            elif typ == '사용 효과' and o.get('option_value'):
                try:
                    slot = int(o.get('option_sub_type') or 0)
                except Exception:
                    slot = 0
                eff.append((slot, str(o['option_value']).strip()))
        if not eff:
            continue
        eff.sort(key=lambda it: it[0])
        lines = [v for _, v in eff]
        if best is None or q > best[0]:
            best = (q, lines)
    return best[1] if best else None

def parse_buy_ts(s):
    """Nexon date_auction_buy → aware UTC datetime, or None."""
    if not s: return None
    try:
        s = str(s).replace('Z', '+00:00')
        dt = datetime.datetime.fromisoformat(s)
        if dt.tzinfo is None: dt = dt.replace(tzinfo=UTC)
        return dt.astimezone(UTC)
    except Exception:
        return None

def fingerprint(row):
    """Stable id: prefer auction_buy_id, else time+price+count."""
    bid = row.get('auction_buy_id')
    if bid is not None and str(bid) != '':
        return str(bid)
    return '%s|%s|%s' % (
        row.get('date_auction_buy') or '',
        row.get('auction_price_per_unit') or '',
        row.get('item_count') or '')

def prune_and_merge(name, rows, now_utc):
    bucket = dict(roll['items'].get(name) or {})
    cutoff = now_utc - datetime.timedelta(hours=ROLL_HOURS)
    # drop stale
    keep = {}
    for k, v in bucket.items():
        ts = parse_buy_ts((v or {}).get('t'))
        if ts and ts >= cutoff:
            keep[k] = v
    for row in rows:
        fid = fingerprint(row)
        ts = parse_buy_ts(row.get('date_auction_buy')) or now_utc
        if ts < cutoff:
            continue
        n = int(row.get('item_count') or 1)
        # keep earliest-seen n if already present (same id)
        if fid not in keep:
            keep[fid] = {'t': ts.isoformat().replace('+00:00', 'Z'), 'n': n, 'p': row.get('auction_price_per_unit')}
    roll['items'][name] = keep
    trades24 = len(keep)
    volume24 = sum(int((v or {}).get('n') or 0) for v in keep.values())
    # avg24: 24h 체결 단가의 수량가중 평균 (p 저장 이후 체결만)
    pv = [(int(v['n']), v['p']) for v in keep.values() if v.get('p')]
    q = sum(n for n, _ in pv)
    avg24_cache[name] = round(sum(n * p for n, p in pv) / q) if q else None
    return trades24, volume24

avg24_cache = {}

def pct(xs, p):
    if not xs: return None
    xs = sorted(xs)
    i = int(round((len(xs) - 1) * p / 100))
    return xs[max(0, min(len(xs) - 1, i))]

# NPC 상점가: Open API npcshop/list 가 조회해 주는 NPC만(식료품점 글리니스 등은 목록에 없음). 서버 하프·1채널 기준.
NPCSHOP_NPCS = ['델', '델렌', '상인 라누', '상인 피루', '모락', '상인 아루', '리나', '상인 누누', '상인 메루', '켄', '귀넥',
                '얼리', '데위', '테일로', '상인 세누', '상인 베루', '상인 에루', '상인 네루', '카디', '인장 상인', '피오나트']
NPCSHOP_SERVER, NPCSHOP_CH = '하프', 1
def _shop_rows(node, npc, tab=None):
    """응답 구조가 문서화돼 있지 않아 item_name + price 를 가진 dict 를 재귀로 찾는다."""
    if isinstance(node, dict):
        tab = node.get('shop_tab') or node.get('tab_name') or tab
        if isinstance(node.get('item_name'), str) and isinstance(node.get('price'), (int, float)):
            yield node['item_name'], int(node['price']), tab
        for v in node.values():
            if isinstance(v, (dict, list)): yield from _shop_rows(v, npc, tab)
    elif isinstance(node, list):
        for v in node: yield from _shop_rows(v, npc, tab)
def fetch_npcshop():
    """요리 재료로 쓰이는 이름만 추려 {이름: {price, npc}} (여러 NPC면 최저가). 실패는 조용히 비움."""
    out = {}
    shop_ok = [0]
    for npc in NPCSHOP_NPCS:
        try:
            q = 'npcshop/list?npc_name=%s&server_name=%s&channel=%d' % (urllib.parse.quote(npc), urllib.parse.quote(NPCSHOP_SERVER), NPCSHOP_CH)
            data = api_get(q)
            for name, price, tab in _shop_rows(data, npc):
                if name in cook_names and price > 0 and (name not in out or price < out[name]['price']):
                    out[name] = {'price': price, 'npc': npc}
        except Exception as ex:
            print(f'npcshop {npc}: {type(ex).__name__}', file=sys.stderr)
        else:
            shop_ok[0] += 1
        time.sleep(GAP)
    print(f'npcshop: ok {shop_ok[0]}/{len(NPCSHOP_NPCS)}, items {len(out)}')
    return out

prices, ok, fail, empty, streak = {}, 0, 0, 0, 0
fresh = set()  # 이번 실행에서 list 조회가 성공해 최저가가 확인된 이름
cook_listings = {}  # 요리명·재료의 이번 조회 매물 단가(이상치 필터용). prices.json 최저가는 그대로 둠.
cook_effects = {}  # 요리명 → 사용 효과 문구 목록. prices.json 에는 넣지 않음.
hist_ok, hist_fail = 0, 0
now_utc = datetime.datetime.now(UTC)

# ── 요리 전용 이름 주기 나누기 ──
# 요리 레시피가 늘어 매 10분 전부 조회하면 실행이 10분을 넘긴다. prices.json 대상(items.json·제작 도우미)은 그대로 매번 조회하고,
# 요리 전용 이름만 나눈다: 최근 24시간 체결이 있으면 매번, 나머지는 약 1시간에 한 번(마지막 조회 시각 순으로 실행마다 일부).
# 건너뛴 이름은 직전 recipe_prices.json 값을 그대로 쓴다. 공식 history가 최근 약 1시간을 주므로 1시간 주기여도 체결은 대부분 잡힌다.
# RECIPE_TIER=all 이면 전부 조회.
COLD_EVERY_MIN = 60
RECIPE_TIER = os.environ.get('RECIPE_TIER', 'auto')
WORKERS = max(1, int(os.environ.get('WORKERS', '4')))
nowm_run = int(time.time() // 60)
try: _rh0 = json.load(open(f'{H}/docs/recipe_history.json', encoding='utf-8'))
except Exception: _rh0 = {}
checked = _rh0.get('checked') if isinstance(_rh0.get('checked'), dict) else {}
try: prev_rp = (json.load(open(f'{H}/docs/recipe_prices.json', encoding='utf-8')).get('prices') or {})
except Exception: prev_rp = {}
def _traded24(n):
    cut = now_utc - datetime.timedelta(hours=ROLL_HOURS)
    for v in ((roll.get('items') or {}).get(n) or {}).values():
        ts = parse_buy_ts((v or {}).get('t'))
        if ts and ts >= cut: return True
    return (prev_rp.get(n) or {}).get('trades24', 0) > 0
skip = set()
if RECIPE_TIER != 'all':
    hot = {n for n in recipe_only if _traded24(n)}
    cold = sorted(recipe_only - hot, key=lambda n: (checked.get(n, 0), zlib.crc32(n.encode())))
    cap = math.ceil(len(cold) * 10 / COLD_EVERY_MIN) + 5
    due = [n for n in cold if nowm_run - checked.get(n, 0) >= COLD_EVERY_MIN - 5][:cap]
    skip = set(cold) - set(due)
    print(f'recipe tier: hot {len(hot)} cold {len(cold)} due {len(due)} skip {len(skip)}')
run_names = [n for n in names if n not in skip]

# 조회는 스레드 몇 개로 미리 받아 두고(요청 수는 같음), 처리 순서·결과는 예전과 같다.
_fail_run = [0]; _lock = threading.Lock()
def _call(fn, n):
    if _fail_run[0] >= 5: return RuntimeError('stopped after consecutive failures')
    try:
        r = fn(n)
        with _lock: _fail_run[0] = 0
        return r
    except Exception as e:
        with _lock: _fail_run[0] += 1
        return e
def _fetch_pair(n):
    a = _call(get_list, n); time.sleep(GAP)
    b = _call(get_hist, n); time.sleep(GAP)
    return a, b
t_fetch = time.time()
with ThreadPoolExecutor(WORKERS) as ex:
    fetched = dict(zip(run_names, ex.map(_fetch_pair, run_names)))
print(f'fetch: {len(run_names)} names x2 calls, workers {WORKERS}, {time.time() - t_fetch:.0f}s')
def _ok(r):
    if isinstance(r, Exception): raise r
    return r

for i, n in enumerate(names):
    if n in skip:
        pe = prev_rp.get(n) or {}
        entry = {k: pe[k] for k in ('min', 'count', 't', 'volume24', 'trades24') if pe.get(k) is not None}
        if n in roll['items']:
            entry['trades24'], entry['volume24'] = prune_and_merge(n, [], now_utc)
        if entry: prices[n] = entry
        continue
    if streak >= 5:  # 일일 한도 소진 등: 남은 항목은 이전 값 유지하고 중단
        if n in old: prices[n] = old[n]
        elif n in prev_rp: prices[n] = {k: v for k, v in prev_rp[n].items() if k in ('min', 'count', 't', 'volume24', 'trades24')}
        continue
    entry = dict(old.get(n) or {})
    list_ok = False
    cleared_unfin = False
    r_list, r_hist = fetched[n]
    try:
        raw = _ok(r_list).get('auction_item') or []
        its = [x for x in raw
               if x.get('item_name') == n and x.get('auction_price_per_unit') and not unfinished(x)]
        if its:
            entry['min'] = min(x['auction_price_per_unit'] for x in its)
            entry['count'] = sum(x.get('item_count', 1) for x in its)
            entry['t'] = now()
            ok += 1; streak = 0; list_ok = True; fresh.add(n)
            if n in recipe_only: checked[n] = nowm_run
            if n in cook_names:
                cook_listings[n] = [int(x['auction_price_per_unit']) for x in its]
                fx = extract_effects(its)
                if fx:
                    cook_effects[n] = fx
        else:
            empty += 1; streak = 0
            if n in recipe_only: checked[n] = nowm_run
            # 완성품은 없고 미완성만 있으면, 예전에 미완성 가격이 들어간 min을 남기지 않음
            if any(x.get('item_name') == n and unfinished(x) for x in raw):
                entry.pop('min', None)
                entry.pop('count', None)
                cleared_unfin = True
            # 그 외(매물 없음)는 이전 min/count 유지
    except Exception as e:
        fail += 1; streak += 1
        print(f'fail list {n}: {type(e).__name__} {getattr(e, "code", "")}', file=sys.stderr)

    # history: independent; failure → no trades/volume (HOT off), keep min
    try:
        hist = [x for x in (_ok(r_hist).get('auction_history') or [])
                if x.get('item_name') == n and not unfinished(x)]
        trades = len(hist)
        volume = sum(int(x.get('item_count') or 1) for x in hist)
        entry['trades'] = trades
        entry['volume'] = volume
        t24, v24 = prune_and_merge(n, hist, now_utc)
        entry['trades24'] = t24
        entry['volume24'] = v24
        if avg24_cache.get(n): entry['avg24'] = avg24_cache[n]
        else: entry.pop('avg24', None)
        hist_ok += 1
    except Exception as e:
        hist_fail += 1
        print(f'fail hist {n}: {type(e).__name__} {getattr(e, "code", "")}', file=sys.stderr)
        # drop stale window fields so HOT turns off; keep min/count/t
        for k in ('trades', 'volume'):
            entry.pop(k, None)
        # still prune old roll entries for this item (no new merges)
        if n in roll['items']:
            t24, v24 = prune_and_merge(n, [], now_utc)
            entry['trades24'] = t24
            entry['volume24'] = v24

    if entry.get('min') is not None:
        prices[n] = entry
    elif cleared_unfin:
        # 미완성만 있던 항목: min 없이 체결 정보만 남김 (이전 미완성 최저가 폐기)
        prices[n] = entry
    elif n in old:
        prices[n] = old[n]

    print(f'[{i+1}/{len(names)}] {n}: min={prices.get(n, {}).get("min")} vol={prices.get(n, {}).get("volume")} vol24={prices.get(n, {}).get("volume24")}')

if ok == 0 and old:
    print('no successful fetch; leaving file unchanged'); sys.exit(0)

# HOT threshold: ~p80 of volume24 among items with any 24h activity (materials-oriented)
vols = [p['volume24'] for p in prices.values()
        if isinstance(p.get('volume24'), int) and p['volume24'] > 0]
hot_min = pct(vols, 80)
if hot_min is None:
    hot_min = 300
else:
    hot_min = max(50, int(hot_min))

os.makedirs(f'{H}/docs', exist_ok=True)
roll['updated'] = now()
json.dump(roll, open(roll_p, 'w', encoding='utf-8'), ensure_ascii=False, indent=0, sort_keys=True)

payload = {
    'updated': now(),
    'source': 'Nexon Open API auction/list + auction/history (최저가·체결)',
    'hotMinVolume': hot_min,
    'hotNote': '🔥 = volume24(없으면 volume) ≥ hotMinVolume (이번 피드 p80 근사). count는 매물 수(참고용).',
    'prices': {k: v for k, v in prices.items() if k not in recipe_only},
}
json.dump(payload, open(out_p, 'w', encoding='utf-8'), ensure_ascii=False, indent=0, sort_keys=True)
# 균열의 편린 최저가 이력: 이상치도 절대 버리지 않고 추가 (연속 동일값만 생략, 14일 보관)
try:
    pe = prices.get('균열의 편린')
    if pe and pe.get('min', 0) > 0:
        ph_p = f'{H}/docs/pyeollin_history.json'
        try:
            ph = json.load(open(ph_p, encoding='utf-8'))
        except Exception:
            ph = {'item': '균열의 편린', 'points': []}
        pts = ph.get('points', [])
        t = datetime.datetime.now(KST).isoformat(timespec='minutes')
        if not pts or pts[-1].get('min') != pe['min']:
            pts.append({'t': t, 'min': int(pe['min'])})
        cut = datetime.datetime.now(KST) - datetime.timedelta(days=14)
        pts = [p for p in pts if datetime.datetime.fromisoformat(p['t']) >= cut]
        ph.update({'updated': now(), 'item': '균열의 편린', 'points': pts})
        json.dump(ph, open(ph_p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
except Exception as ex:
    print('pyeollin history error', ex)
# ── 요리 레시피 최저가: 이력(recipe_history.json) → 24h 중앙값(med24) → recipe_prices.json ──
# 이력은 값이 바뀔 때(또는 6시간마다 하트비트) [분 단위 epoch, 최저가]를 추가하고 7일 보관한다.
# med24 = 최근 24시간을 '값이 유지된 시간'으로 가중한 중앙값. 이력이 MED_MIN_HOURS 미만이면 넣지 않아 화면은 현재 최저가를 쓴다.
# 이상치: 상점가의 10배, 또는 (상점가로 걸러 낸) 최근 24h 체결 중앙값의 10배를 넘는 매물·체결은 버린다.
# 남는 값이 없으면 그 이름은 경매가 없음으로 둔다. 이 필터는 recipe_prices에만 적용하고 prices.json은 그대로 둔다.
MED_MIN_HOURS = 3
HIST_DAYS = 7
HEARTBEAT_MIN = 360
OUTLIER_MULT = 10
def weighted_median(segs):
    segs = sorted(segs)
    half = sum(w for _, w in segs) / 2
    acc = 0
    for v, w in segs:
        acc += w
        if acc >= half: return v
def _median(xs):
    xs = sorted(xs)
    n = len(xs)
    if not n: return None
    if n % 2: return xs[n // 2]
    return (xs[n // 2 - 1] + xs[n // 2]) / 2
def load_shop_ref(api_shop):
    """조사값 상점가를 읽고, API 값이 있으면 그쪽으로 덮어쓴다."""
    ref = {}
    try:
        d = json.load(open(f'{H}/docs/recipe/shop_prices.json', encoding='utf-8'))
        for name, it in (d.get('items') or {}).items():
            if isinstance((it or {}).get('price'), (int, float)) and it['price'] > 0:
                ref[name] = int(it['price'])
    except Exception:
        pass
    for name, sv in (api_shop or {}).items():
        if sv and sv.get('price'):
            ref[name] = int(sv['price'])
    return ref
def trade_prices(name, shop_ref):
    bucket = (roll.get('items') or {}).get(name) or {}
    out = []
    cap = OUTLIER_MULT * shop_ref[name] if shop_ref.get(name) else None
    for v in bucket.values():
        p = (v or {}).get('p')
        try: p = int(p)
        except (TypeError, ValueError): continue
        if p > 0 and (cap is None or p <= cap):
            out.append(p)
    return out
def is_sane(name, price, shop_ref):
    if not price or price <= 0: return False
    caps = []
    sp = shop_ref.get(name)
    if sp: caps.append(OUTLIER_MULT * sp)
    med = _median(trade_prices(name, shop_ref))
    if med: caps.append(OUTLIER_MULT * med)
    lists = list(cook_listings.get(name) or [])
    if sp: lists = [p for p in lists if p <= OUTLIER_MULT * sp]
    if len(lists) >= 3:
        m = _median(lists)
        if m: caps.append(OUTLIER_MULT * m)
    return True if not caps else price <= min(caps)
def sane_min(name, fallback, shop_ref):
    listings = cook_listings.get(name) or ([fallback] if fallback else [])
    kept = [int(p) for p in listings if is_sane(name, p, shop_ref)]
    return min(kept) if kept else None
def build_recipe_prices(shop_ref):
    rh_p = f'{H}/docs/recipe_history.json'
    try: rh = json.load(open(rh_p, encoding='utf-8'))
    except Exception: rh = {}
    hist = rh.get('items') if isinstance(rh.get('items'), dict) else {}
    nowm = int(time.time() // 60)
    cut = nowm - HIST_DAYS * 24 * 60
    win = nowm - 24 * 60
    out = {}
    dropped = 0
    for n in sorted(cook_names):
        e = prices.get(n) or {}
        new_min = sane_min(n, e.get('min'), shop_ref)
        if e.get('min') and not new_min: dropped += 1
        pts = [p for p in hist.get(n, []) if p[0] >= cut and is_sane(n, p[1], shop_ref)]
        if n in fresh and new_min:
            if not pts or pts[-1][1] != new_min or nowm - pts[-1][0] >= HEARTBEAT_MIN:
                pts.append([nowm, int(new_min)])
        if pts: hist[n] = pts
        else: hist.pop(n, None)
        row = {k: e[k] for k in ('count', 't', 'volume24', 'trades24') if e.get(k) is not None}
        if new_min: row['min'] = new_min
        segs, covered = [], 0
        for i, (t0, v) in enumerate(pts):
            t1 = pts[i + 1][0] if i + 1 < len(pts) else nowm
            a, b = max(t0, win), t1
            if b > a: segs.append((v, b - a)); covered += b - a
        if segs and covered >= MED_MIN_HOURS * 60:
            row['med24'] = weighted_median(segs)
            row['histH'] = round(covered / 60, 1)
        if row: out[n] = row
    live = set(cook_names)
    json.dump({'items': hist, 'checked': {k: v for k, v in checked.items() if k in live}}, open(rh_p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    if dropped: print(f'recipe_prices: dropped {dropped} names with no sane auction price')
    return out
try:
    shop = fetch_npcshop()
    shop_ref = load_shop_ref(shop)
    rp = build_recipe_prices(shop_ref)
    for n, sv in shop.items():
        rp.setdefault(n, {})['shop'] = sv
    def load_prev_effects():
        prev = {}
        for path in (f'{H}/docs/recipe_effects.json', f'{H}/docs/recipe/recipe_effects.json', f'{H}/docs/recipe_prices.json'):
            try:
                d = json.load(open(path, encoding='utf-8'))
            except Exception:
                continue
            if path.endswith('recipe_effects.json'):
                src = d.get('items') or {}
                for name, lines in src.items():
                    if isinstance(lines, list) and any(lines):
                        prev[name] = [str(x) for x in lines if x]
            else:
                for name, row in (d.get('prices') or {}).items():
                    lines = (row or {}).get('effects')
                    if name not in prev and isinstance(lines, list) and any(lines):
                        prev[name] = [str(x) for x in lines if x]
        return prev
    fx_all = load_prev_effects()
    fx_all.update(cook_effects)
    for name, lines in fx_all.items():
        rp.setdefault(name, {})['effects'] = lines
    json.dump({'updated': now(), 'source': 'Nexon Open API auction/list(최저가) · npcshop/list(상점가)', 'prices': rp},
              open(f'{H}/docs/recipe_prices.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    json.dump({'updated': now(), 'items': fx_all},
              open(f'{H}/docs/recipe_effects.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    print(f'recipe_prices: {len(rp)} names, med24 {sum(1 for v in rp.values() if "med24" in v)}, shop_api {len(shop)}, shop_ref {len(shop_ref)}, effects {len(fx_all)} (new {len(cook_effects)})')
except Exception as ex:
    print('recipe_prices error', ex)
print(f'ok {ok} empty {empty} fail {fail} hist_ok {hist_ok} hist_fail {hist_fail} '
      f'total {len(names)} fetched {len(run_names)} skipped {len(skip)} stored {len(prices)} hotMinVolume {hot_min}')

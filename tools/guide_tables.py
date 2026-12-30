"""가이드의 정적 표를 사이트 데이터에서 다시 만든다 (sync_excerpts.py 가 season6 다음에 부른다).

- guide/alba  <!--albatime:start-->…<!--albatime:end-->  : 알바 시간표 (docs/alba/app.js 의 DATA·SHOPKO)
- guide/craft <!--craftcount:start-->…<!--craftcount:end--> : 계산 대상 장비 수 (docs/craft/recipes.json)
- guide/craft <!--dusk:start-->…<!--dusk:end-->           : 더스크바운드 공정 1회 재료·마감재 표

표시가 없는 가이드는 건너뛴다. --check 면 파일을 쓰지 않고 바뀔 개수만 돌려준다.
"""
import datetime, html, json, os, re
KST = datetime.timezone(datetime.timedelta(hours=9))
e = html.escape
ULA = ['티르코네일', '두갈드 아일', '던바튼', '카브', '반호르', '이멘마하', '탈틴', '타라']

def _js_value(t, marker):
    i = t.index(marker) + len(marker)
    return json.JSONDecoder().raw_decode(t[i:].lstrip())[0]

def alba_block(docs):
    t = open(os.path.join(docs, 'alba/app.js'), encoding='utf-8').read()
    A = _js_value(t, '/*DATA*/const DATA=')
    shop = _js_value(t, 'const SHOPKO=')
    def reg(v): return '울라' if v in ULA else ('벨바스트' if v == '벨바스트' else '이리아')
    order = {'울라': 0, '이리아': 1, '벨바스트': 2}
    A = sorted(A, key=lambda a: (order[reg(a['village'])], ULA.index(a['village']) if a['village'] in ULA else 99, a['village'], a['start'], a['npc']))
    ex = next((a for a in A if a['id'] == 'Ascon'), A[0])
    RE = '23:00'  # 공식 아카이빙 센터: 모든 알바 보고 마감 에린 23:00
    rows = ''.join(
        f'<tr><td>{reg(a["village"])}</td><td>{e(a["village"])}</td><td>{e(a["npc"])}</td><td>{e(shop.get(a["type"], "—"))}</td>'
        f'<td>{a["start"]}~{a["end"]}</td><td>{a["report"]}부터</td><td>{e(a.get("note") or "")}</td></tr>' for a in A)
    nu = sum(1 for a in A if reg(a['village']) == '울라')
    return ('<!--albatime:start-->\n<h3>마비노기 알바 시간표는 어떻게 되나요?</h3>\n'
            f'<p>마비노기 알바는 NPC마다 정해진 모집 시간 안에 받고, 보고 시작 시각부터 에린 {RE}까지 보고합니다. 보고 마감은 모든 알바가 에린 {RE}로 같고, 이 시각을 넘기면 알바가 실패합니다. '
            f'예를 들어 {e(ex["village"])} {e(ex["npc"])}({e(shop.get(ex["type"], "—"))}) 알바는 에린 {ex["start"]}~{ex["end"]}에 받고 {ex["report"]}부터 {RE}까지 보고합니다. '
            f'알바 도우미가 다루는 {len(A)}곳(울라 {nu}곳)의 시간은 아래 표와 같습니다.</p>\n'
            '<p><b>모든 알바는 에린 23:00에 보고 마감됩니다.</b> 표의 보고 시간은 보고를 시작할 수 있는 시각입니다.</p>\n<div class="tw"><table class="gt"><thead><tr><th>대륙</th><th>마을</th><th>NPC</th><th>업종</th><th>모집 시간</th><th>보고 시간</th><th>비고</th></tr></thead><tbody>'
            + rows + '</tbody></table></div>\n'
            '<p class="src">출처: 보고 마감은 <a href="https://mabinogi.nexon.com/page/archive/guide_view.asp?id=4890806&amp;num=21" target="_blank" rel="noopener">마비노기 아카이빙 센터 아르바이트 안내</a> 기준이고, NPC별 모집·보고 시작 시각은 게임 안 아르바이트 게시판과 대조하고 있습니다. 게임 안 아르바이트 게시판 시간이 다르면 게시판을 따라 주세요.</p>\n'
            '<!--albatime:end-->')

def _recipes(docs):
    return json.load(open(os.path.join(docs, 'craft/recipes.json'), encoding='utf-8'))

def craftcount_block(docs):
    R = _recipes(docs)
    nb = sum(1 for r in R if r['n'].startswith('나이트브링어'))
    so = sum(1 for r in R if r['n'].startswith('소울'))
    du = sum(1 for r in R if r['n'].startswith('더스크'))
    return ('<!--craftcount:start-->\n<h3>마비노기 제작 재료 계산기는 어떤 장비를 계산하나요?</h3>\n'
            f'<p>마비노기 제작 도우미는 나이트브링어(나브) {nb}종, 소울 리버레이트 {so}종, 더스크바운드 {du}종의 제작 재료를 하위 재료까지 풀어서 계산합니다. '
            '목표 장비와 수량을 고르면 재료별 필요·보유·부족 수량과 함께 경매장 구매, 직접 제작, 구슬 교환 가운데 가장 싼 재료비를 보여 줍니다.</p>\n<!--craftcount:end-->')

def dusk_block(docs):
    R = [r for r in _recipes(docs) if r['n'].startswith('더스크')]
    def m(lst): return '·'.join(f'{e(c[0])} {c[1]}' for c in lst)
    def mk(lst): return ', '.join(f'{e(c[0])} {c[1]}개' for c in lst)
    rows = ''.join(
        f'<tr><td>{e(r["n"].replace("더스크바운드 ", ""))}</td><td>{e(r.get("skill") or "")}</td><td>{r.get("pct") or ""}%</td>'
        f'<td>{m(r["c"])}</td><td>{m((r.get("fin") or [[]])[0])}</td></tr>' for r in R)
    ex = R[0]
    steps = -(-100 // ex['pct']) if ex.get('pct') else 1
    return ('<!--dusk:start-->\n<h3>마비노기 더스크바운드 제작 재료는 무엇인가요?</h3>\n'
            f'<p>마비노기 더스크바운드는 공정마다 같은 재료 1세트가 들고, 공정률 100%를 채운 뒤 마감재를 넣어 완성합니다. '
            f'예를 들어 {e(ex["n"])}의 공정 1회 재료는 {mk(ex["c"])}이고, 1회 최대 진행률이 {ex["pct"]}%라 최소 {steps}회 공정 기준으로 계산하며, 마감재는 {mk((ex.get("fin") or [[]])[0])}입니다. '
            f'더스크바운드 {len(R)}종의 재료는 아래 표와 같습니다.</p>\n'
            '<div class="tw"><table class="gt"><thead><tr><th>장비</th><th>스킬</th><th>공정 1회 최대</th><th>공정 1회 재료</th><th>마감재</th></tr></thead><tbody>'
            + rows + '</tbody></table></div>\n<!--dusk:end-->')

BLOCKS = {'alba': [('albatime', alba_block)], 'craft': [('craftcount', craftcount_block), ('dusk', dusk_block)]}

def run(root, check=False, log=print):
    docs = os.path.join(root.rstrip('/'), 'docs')
    today = datetime.datetime.now(KST).date(); n = 0
    for g, blocks in BLOCKS.items():
        p = os.path.join(docs, 'guide', g, 'index.html'); t = open(p, encoding='utf-8').read(); nt = t
        for name, fn in blocks:
            rx = re.compile(r'<!--%s:start-->.*?<!--%s:end-->' % (name, name), re.S)
            if not rx.search(nt): continue
            b = fn(docs); nt = rx.sub(lambda m: b, nt)
        if nt != t:
            n += 1
            nt = re.sub(r'"dateModified": "[0-9-]+"', f'"dateModified": "{today}"', nt, count=1)
            nt = re.sub(r'최종 수정: \d+년 \d+월 \d+일', f'최종 수정: {today.year}년 {today.month}월 {today.day}일', nt, count=1)
            if not check:
                open(p, 'w', encoding='utf-8').write(nt)
                sp = os.path.join(docs, 'sitemap.xml'); st = open(sp, encoding='utf-8').read()
                st = re.sub(r'(<loc>https://mabi-life\.com/guide/%s/</loc><lastmod>)[0-9-]+' % g, r'\g<1>' + str(today), st)
                open(sp, 'w', encoding='utf-8').write(st)
            log('tables    ' + ('갱신 필요: ' if check else '갱신: ') + 'guide/' + g)
    if not n: log('tables    그대로')
    return n

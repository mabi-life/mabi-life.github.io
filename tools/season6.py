#!/usr/bin/env python3
"""이번 시즌 6티어 정적 문구 생성.

docs/barter/index.html 의 <script id="data"> (season·default6·goods) 를 읽어
  - 가이드 docs/guide/barter/index.html 의 <!--season6:start-->…<!--season6:end-->  (질문「마비노기 물교 6티어 품목은 무엇인가요?」)
  - 물교 페이지 docs/barter/index.html 의 #season 안 <!--season6:start-->…<!--season6:end-->  (JS 실행 전 정적 카드)
를 다시 쓴다. 바뀌면 가이드 최종 수정일·Article dateModified·sitemap lastmod 도 오늘(KST)로 올린다.
가이드 블록은 발췌(barter-faq) 안에 있으므로 sync_excerpts.py 가 물교 FAQ·FAQPage 로 옮긴다.
sync_excerpts.py 가 맨 처음 이 모듈을 부르고, --check 면 불일치 시 1로 끝난다.

사용: python3 tools/season6.py [--check]
"""
import datetime, html, json, os, re, sys
KST = datetime.timezone(datetime.timedelta(hours=9))
Q = '마비노기 물교 6티어 품목은 무엇인가요?'

def _data(t):
    return json.loads(re.search(r'<script id="data" type="application/json">(.*?)<\/script>', t, re.S).group(1))

def _kst(iso):
    return datetime.datetime.fromisoformat(iso).astimezone(KST)

def _long(iso):
    d = _kst(iso); return f'{d.year}년 {d.month}월 {d.day}일 {d:%H:%M}'

def picks(D):
    G = {g['id']: g for g in D['goods']}
    posts = [p for p in D['posts'] if any(g['post'] == p and g.get('tier') == 6 for g in D['goods'])]
    out = []
    for p in posts:
        gid = (D.get('default6') or {}).get(p)
        assert gid in G and G[gid]['post'] == p and G[gid].get('tier') == 6, f'default6 오류: {p} {gid}'
        out.append((p, G[gid]['name']))
    return out

def answer(D):
    s = D['season']
    items = ', '.join(f'{p} {n}' for p, n in picks(D))
    return f'{_long(s["start"])}부터 {_long(s["end"])}(한국 시간)까지 마비노기 물교 6티어 교역품은 {items}입니다.'

def guide_block(D):
    e = html.escape
    return f'<!--season6:start-->\n<h3>{e(Q, quote=False)}</h3>\n<p>{e(answer(D), quote=False)}</p>\n<!--season6:end-->'

def season_block(D, icons):
    e = html.escape; s = D['season']
    kd = lambda t: f'{_kst(t).month}/{_kst(t).day}'
    cards = ''
    for p, n in picks(D):
        i = icons.get(n)
        img = (f'<img class="s6ico" src="/assets/icons/{"2x" if i["w"] <= 24 else "orig"}/{i["id"]}.png" alt="" width="64" height="64">'
               if i else '<span class="s6ico" aria-hidden="true"></span>')
        cards += f'<div class="s6c">{img}<span class="s6p">{e(p)}</span><b class="s6n">{e(n)}</b></div>'
    return ('<!--season6:start--><div class="bxH"><h2 class="bxT">이번 시즌 6티어</h2>'
            f'<span class="mut s6d">{kd(s["start"])} ~ {kd(s["end"])}</span><span class="sp"></span>'
            f'<button class="sm" data-a="s6ed">바꾸기</button></div><div class="s6g">{cards}</div><!--season6:end-->')

def goods_block(D):
    """1~5티어 교역품·재료 표(가이드 FAQ용). 물교 데이터에서 그대로 만든다."""
    e = html.escape
    posts = [p for p in D['posts'] if any(g.get('post') == p and g.get('tier') for g in D['goods'])]
    rows = []; ex = None
    for p in posts:
        for g in sorted([g for g in D['goods'] if g.get('post') == p and g.get('tier') and g['tier'] <= 5], key=lambda g: (g['tier'], g['name'])):
            mats = '·'.join(f'{e(m[0])} {m[1]}' for m in g.get('mats') or [])
            if ex is None and g['tier'] == 1: ex = (p, g, mats)
            rows.append(f'<tr><td>{e(p)}</td><td>{g["tier"]}</td><td>{e(g["name"])}</td><td>{mats}</td><td>{g.get("limit") or ""}</td></tr>')
    p0, g0, m0 = ex
    m0s = ', '.join(f'{e(m[0])} {m[1]}개' for m in g0.get('mats') or [])
    return ('<!--goods:start-->\n<h3>마비노기 물교 재료는 무엇이 필요한가요?</h3>\n'
            f'<p>마비노기 물교(이리아 물물교환) 재료는 교역품마다 정해져 있고, 티어가 높을수록 재료 종류와 개수가 늘어납니다. '
            f'예를 들어 {e(p0)} 1티어 {e(g0["name"])}에는 {m0s}가 필요합니다. 1~5티어 교역품과 재료, 주간 교환 한도는 아래 표와 같고, 6티어는 달마다 바뀝니다.</p>\n'
            '<div class="tw"><table class="gt"><thead><tr><th>교역소</th><th>티어</th><th>교역품</th><th>재료(개수)</th><th>주간 한도</th></tr></thead><tbody>'
            + ''.join(rows) + '</tbody></table></div>\n<!--goods:end-->')

def run(root, check=False, log=print):
    docs = os.path.join(root.rstrip('/'), 'docs')
    bp = os.path.join(docs, 'barter/index.html'); gp = os.path.join(docs, 'guide/barter/index.html')
    bt = open(bp, encoding='utf-8').read(); gt = open(gp, encoding='utf-8').read()
    D = _data(bt)
    try: icons = json.load(open(os.path.join(docs, 'assets/icons/icons.json'), encoding='utf-8')).get('icons', {})
    except Exception: icons = {}
    rx = re.compile(r'<!--season6:start-->.*?<!--season6:end-->', re.S)
    assert len(rx.findall(gt)) == 1 and len(rx.findall(bt)) == 1, 'season6 표시가 가이드·물교 페이지에 하나씩 있어야 합니다'
    ng = rx.sub(lambda m: guide_block(D), gt); nb = rx.sub(lambda m: season_block(D, icons), bt)
    gx = re.compile(r'<!--goods:start-->.*?<!--goods:end-->', re.S)
    assert len(gx.findall(gt)) <= 1, 'goods 표시는 가이드에 하나만'
    ng = gx.sub(lambda m: goods_block(D), ng)
    changed = []
    today = datetime.datetime.now(KST).date()
    if ng != gt:
        changed.append('guide/barter')
        ng = re.sub(r'"dateModified": "[0-9-]+"', f'"dateModified": "{today}"', ng, count=1)
        ng = re.sub(r'최종 수정: \d+년 \d+월 \d+일', f'최종 수정: {today.year}년 {today.month}월 {today.day}일', ng, count=1)
    if nb != bt: changed.append('barter')
    if changed and not check:
        open(gp, 'w', encoding='utf-8').write(ng); open(bp, 'w', encoding='utf-8').write(nb)
        sp = os.path.join(docs, 'sitemap.xml')
        if os.path.exists(sp):
            st = open(sp, encoding='utf-8').read()
            for c in changed:
                st = re.sub(r'(<loc>https://mabi-life\.com/%s/</loc><lastmod>)[0-9-]+' % re.escape(c), r'\g<1>' + str(today), st)
            open(sp, 'w', encoding='utf-8').write(st)
    log('season6   ' + (('갱신 필요: ' if check else '갱신: ') + ', '.join(changed) if changed else '그대로') + ' — ' + answer(D))
    return len(changed)

if __name__ == '__main__':
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    sys.exit(1 if run(root, check='--check' in sys.argv) and '--check' in sys.argv else 0)

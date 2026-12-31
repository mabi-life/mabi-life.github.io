#!/usr/bin/env python3
"""가이드 글의 발췌 표시 구간을 도구 페이지 「자주 묻는 질문」으로 복사한다.

가이드 원본(docs/guide/<가이드>/index.html)에서
  <!--excerpt:start id=<도구>-...-->  <h3>질문</h3><p>답</p> ...  <!--excerpt:end-->
  <!--excerpt:start id=<도구>-... q="질문"-->  <p>답</p>  <!--excerpt:end-->   (q가 있으면 문단 하나를 답으로)
을 찾아, 도구 페이지(docs/<도구>/index.html)의
  <!--faq:start ...--> ... <!--faq:end-->        (보이는 질문·답 목록)
  <!--faqld:start--> ... <!--faqld:end-->        (FAQPage 구조화 데이터)
를 다시 채운다. 가이드만 고치고 이 스크립트를 돌리면 도구 페이지가 따라온다.

맨 먼저 tools/season6.py 로 「이번 시즌 6티어」 질문·정적 카드를 물교 데이터(season·default6)에서 다시 만든다.
매달 6티어를 바꾼 뒤에는 이 스크립트만 돌리면 가이드·물교 FAQ·FAQPage·정적 카드가 함께 바뀐다.

홈 dateModified도 업데이트 내역의 가장 최근 날짜로 맞춘다.

사용: python3 tools/sync_excerpts.py [저장소 경로]     (기본: 이 파일이 있는 저장소)
      --check  바뀔 게 있으면 1로 끝냄(파일은 안 고침, 6티어 문구 불일치 포함)
"""
import html, json, re, sys
args=[a for a in sys.argv[1:] if not a.startswith('--')]
CHECK='--check' in sys.argv
import os
REPO=(args[0] if args else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))).rstrip('/')
ROOT=REPO+'/docs/'
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import season6
# 도구 페이지 → 가이드 글
MAP={'alba':'alba','barter':'barter','schedule':'schedule','bunbae':'bunbae','auction':'auction','dungeon':'dungeon','horn':'horn','craft':'craft'}
EX=re.compile(r'<!--excerpt:start id=(\S+?)(?: q="([^"]*)")?-->(.*?)<!--excerpt:end-->',re.S)
def plain(h): return html.unescape(re.sub(r'\s+',' ',re.sub(r'<[^>]+>','',h))).strip()
def pairs(guide_html,tool):
    out=[]
    for m in EX.finditer(guide_html):
        eid,q,body=m.groups()
        if not eid.startswith(tool+'-'): continue
        if q:
            ps=re.findall(r'<p>(.*?)</p>',body,re.S); assert ps,eid
            out.append((html.escape(q,quote=False),' '.join(p.strip() for p in ps)))
        else:
            for qq,a in re.findall(r'<h3>(.*?)</h3>\s*<p>(.*?)</p>',body,re.S): out.append((qq.strip(),a.strip()))
    return out
def ld(items):
    o={"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":plain(q),"acceptedAnswer":{"@type":"Answer","text":plain(a)}} for q,a in items]}
    return '<script type="application/ld+json">'+json.dumps(o,ensure_ascii=False,separators=(',',':'))+'</script>'
changed=season6.run(REPO,check=CHECK)
import guide_tables
changed+=guide_tables.run(REPO,check=CHECK)
for tool,g in MAP.items():
    gp=ROOT+'guide/'+g+'/index.html'; tp=ROOT+tool+'/index.html'
    items=pairs(open(gp,encoding='utf-8').read(),tool)
    if not items: print('!! 발췌 없음:',tool); continue
    t=open(tp,encoding='utf-8').read()
    dl='<dl>'+''.join('<dt>%s</dt><dd>%s</dd>'%qa for qa in items)+'</dl>'
    n=re.sub(r'(<!--faq:start [^>]*-->).*?(<!--faq:end-->)',lambda m:m.group(1)+'\n'+dl+'\n'+m.group(2),t,count=1,flags=re.S)
    n=re.sub(r'<!--faqld:start-->.*?<!--faqld:end-->',lambda m:'<!--faqld:start-->'+ld(items)+'<!--faqld:end-->',n,count=1,flags=re.S)
    assert n.count('"FAQPage"')==1,tool
    if n!=t:
        changed+=1
        if not CHECK: open(tp,'w',encoding='utf-8').write(n)
    print('%-9s ← guide/%-9s 질문 %d개 %s'%(tool,g,len(items),'갱신' if n!=t else '그대로'))
# 가이드 글이 없는 도구: 페이지 안의 질문·답으로 구조화 데이터만 맞춘다
for tool in ['recipe']:
    tp=ROOT+tool+'/index.html'; t=open(tp,encoding='utf-8').read()
    m=re.search(r'<!--faq:start src=none[^>]*-->(.*?)<!--faq:end-->',t,re.S)
    if not m: continue
    items=re.findall(r'<dt>(.*?)</dt><dd>(.*?)</dd>',m.group(1),re.S)
    n=re.sub(r'<!--faqld:start-->.*?<!--faqld:end-->',lambda x:'<!--faqld:start-->'+ld(items)+'<!--faqld:end-->',t,count=1,flags=re.S)
    if n!=t:
        changed+=1
        if not CHECK: open(tp,'w',encoding='utf-8').write(n)
    print('%-9s ← (가이드 없음, 페이지 안 질문) %d개 %s'%(tool,len(items),'갱신' if n!=t else '그대로'))
import sync_home_date
changed+=sync_home_date.run(REPO,check=CHECK)
if CHECK and changed: sys.exit(1)

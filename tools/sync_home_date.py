#!/usr/bin/env python3
"""홈 업데이트 내역의 가장 최근 날짜를 홈 JSON-LD WebPage의 dateModified에 반영합니다.

사용: python3 tools/sync_home_date.py [저장소 경로] [--check] [--staged]
tools/sync_excerpts.py와 pre-commit 훅(tools/pre-commit-home-date)에서 실행됩니다.
"""
import argparse, datetime as dt, json, re, subprocess, sys
from pathlib import Path

KST = dt.timezone(dt.timedelta(hours=9))
SECTION = re.compile(r'<section\b[^>]*\baria-label="업데이트 내역"[^>]*>(.*?)</section>', re.S)
LD = re.compile(r'(<script\b[^>]*type=["\']application/ld\+json["\'][^>]*>)(.*?)(</script>)', re.S)
TIME = re.compile(r'<time\b([^>]*)>(.*?)</time>', re.S)
FULL = re.compile(r'(\d{4})[-./년]\s*(\d{1,2})[-./월]\s*(\d{1,2})일?')
SHORT = re.compile(r'(\d{1,2})[./월-]\s*(\d{1,2})일?')


def latest(s, today=None):
    today = today or dt.datetime.now(KST).date()
    m = SECTION.search(s)
    if not m:
        raise ValueError('홈에서 업데이트 내역을 찾지 못했습니다.')
    section = re.sub(r'<!--.*?-->', '', m.group(1), flags=re.S)
    dates, prev = [], None
    for e in TIME.finditer(section):
        attrs, text = e.group(1), e.group(2).strip()
        dm = re.search(r'\bdatetime=["\'](\d{4}-\d{2}-\d{2})', attrs)
        full = FULL.fullmatch(dm.group(1) if dm else text)
        if full:
            d = dt.date(*map(int, full.groups()))
        else:
            short = SHORT.fullmatch(text)
            if not short:
                raise ValueError('업데이트 날짜를 읽지 못했습니다: ' + text)
            mo, day = map(int, short.groups())
            # 업데이트 내역은 최신순입니다. 연도가 바뀌는 지점에서 이전 연도로 넘깁니다.
            if prev is None:
                year = today.year - (1 if (mo, day) > (today.month, today.day) else 0)
            else:
                year = prev.year - (1 if (mo, day) > (prev.month, prev.day) else 0)
            d = dt.date(year, mo, day)
        dates.append(d)
        prev = d
    if not dates:
        raise ValueError('홈 업데이트 내역에 날짜가 없습니다.')
    return max(dates).isoformat()


def transform(s, today=None):
    date = latest(s, today)
    count = 0

    def repl(m):
        nonlocal count
        d = json.loads(m.group(2))
        if isinstance(d, dict) and d.get('@type') == 'WebPage':
            count += 1
            body, n = re.subn(r'("dateModified"\s*:\s*")[^"]*(")',
                              lambda x: x.group(1) + date + x.group(2), m.group(2))
            if n != 1:
                raise ValueError('홈 WebPage에 dateModified가 하나 있어야 합니다.')
            return m.group(1) + body + m.group(3)
        return m.group(0)

    out = LD.sub(repl, s)
    if count != 1:
        raise ValueError('홈 JSON-LD에 WebPage가 하나 있어야 합니다.')
    return out


def run(root, check=False, log=print):
    p = Path(root) / 'docs/index.html'
    if not p.exists():
        return 0
    s = p.read_text(encoding='utf-8')
    n = transform(s)
    if n != s and not check:
        p.write_text(n, encoding='utf-8')
    log('home      ← 업데이트 내역 ' + latest(s) + (' (갱신 필요)' if check and n != s else ' (갱신)' if n != s else ' (그대로)'))
    return int(n != s)


def staged(root):
    def git(*args, data=None):
        return subprocess.check_output(['git', '-C', str(root), *args], input=data)

    path = 'docs/index.html'
    info = git('ls-files', '-s', '--', path).decode().split()
    if not info:
        return
    s = git('show', ':' + path).decode('utf-8')
    n = transform(s)
    if n == s:
        return
    p = Path(root) / path
    # 스테이징하지 않은 다른 변경은 커밋에 포함하지 않습니다.
    work = p.read_text(encoding='utf-8')
    new_work = transform(work)
    blob = git('hash-object', '-w', '--stdin', data=n.encode('utf-8')).decode().strip()
    git('update-index', '--cacheinfo', info[0] + ',' + blob + ',' + path)
    if new_work != work:
        p.write_text(new_work, encoding='utf-8')
    print('홈 dateModified 자동 갱신:', latest(n))


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('repo', nargs='?', default=str(Path(__file__).resolve().parents[1]))
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--staged', action='store_true')
    a = ap.parse_args()
    if a.staged:
        staged(a.repo)
    else:
        changed = run(a.repo, check=a.check)
        sys.exit(1 if a.check and changed else 0)

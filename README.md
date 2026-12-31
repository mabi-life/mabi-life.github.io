# mabi-life.github.io
마비노기 경매장 시세. 10분마다 GitHub Actions가 `items.json`의 아이템을
`auction/list`(최저가·매물수) + `auction/history`(체결)로 조회해 `prices.json`을 만든다.
history는 ~1시간 창이라 `history_roll.json`에 `auction_buy_id`로 쌓아 24h 근사(`trades24`/`volume24`).

수집 결과(NEXON Open API 데이터)는 공개 파일로 두지 않는다. 비공개 저장소 `mabi-life/mabi-data`
(`prices`·`horn` 브랜치, 매번 커밋 1개로 덮어씀)에 올리고, Worker `mabi-data`(cloudflare/data-worker)가
`https://mabi-life.com` 출처 요청에만 제공한다(그 외 403). 거뿔 내역은 Worker `mabi-horn`이 같은 방식으로 제공.

형식: `{updated, hotMinVolume, prices: {이름: {min, count, trades, volume, trades24, volume24, t}}}`

- `count` = 조회 시점 매물 수량 (참고)
- `trades`/`volume` = 이번 history 창의 거래횟수/체결물량
- `trades24`/`volume24` = 롤링 24h 근사 (중복 제거). 수집 공백 시 누락 가능
- 🔥 HOT = `volume24`(없으면 `volume`) ≥ `hotMinVolume` (피드 p80 근사, 알바·물교 재료용)

앱: 알바 도우미 https://mabi-life.github.io/alba/ · 물교 도우미 https://mabi-life.github.io/barter/ · 던전 도우미 https://mabi-life.github.io/dungeon/

## 뿔피리 갱신 주기 (update-horn.yml)
GitHub 스케줄은 10분 cron이어도 실제론 ~1시간 간격으로 밀림. 촘촘하게 하려면 외부 핑:
cron-job.org에서 10분마다 POST
`https://api.github.com/repos/mabi-life/mabi-life.github.io/actions/workflows/horn.yml/dispatches`
헤더 `Authorization: Bearer <fine-grained PAT, 이 repo Actions: write>`, `Accept: application/vnd.github+json`, 바디 `{"ref":"main"}`.

## 매달 물교 6티어 갱신 (매달 첫 목요일 07:00 KST)

1. `docs/barter/index.html`의 `<script id="data">`에서 `season.start`·`season.end`(+09:00, 07:00), `seasonLabel`, `default6`(교역소별 6티어 품목 id), `version`(예: `2027-01`)을 바꿉니다. `version`을 올려야 기존 방문자 브라우저에도 새 품목이 들어갑니다.
2. `python3 tools/sync_excerpts.py`를 돌립니다. 맨 먼저 `tools/season6.py`가 같은 데이터로 다음을 다시 만듭니다.
   - 물교 가이드 질문 「마비노기 물교 6티어 품목은 무엇인가요?」 (기간·품목을 날짜와 07:00까지 적은 합쇼체 답)
   - 물교 페이지 「이번 시즌 6티어」 박스 안 정적 카드(JS 실행 전에도 HTML에 품목이 있음)
   - 가이드 최종 수정일·Article dateModified·sitemap lastmod
   이어서 가이드 발췌가 물교 페이지 「자주 묻는 질문」과 FAQPage 구조화 데이터로 복사됩니다.
3. `python3 tools/sync_excerpts.py --check`가 0으로 끝나는지 확인합니다. 데이터와 가이드·물교 페이지 문구가 어긋나면 1로 끝납니다.
4. 커밋·배포합니다.

## 홈 수정일 자동 갱신

홈 JSON-LD의 `dateModified`는 홈 「업데이트 내역」의 가장 최근 날짜를 따릅니다.
`python3 tools/sync_excerpts.py` 또는 `python3 tools/sync_home_date.py`를 실행하면 갱신됩니다.
다음 명령으로 pre-commit 훅을 설치하면 홈을 커밋할 때마다 자동으로 갱신됩니다.

```sh
cp tools/pre-commit-home-date "$(git rev-parse --git-path hooks/pre-commit)"
chmod +x "$(git rev-parse --git-path hooks/pre-commit)"
```

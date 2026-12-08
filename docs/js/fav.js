/* 경매장 즐겨찾기: 경매장 별표·즐겨찾기 칸, 홈 박스가 같은 코드를 씁니다.
   저장은 이 브라우저(localStorage "mabiAuctionFav.v1")에만 하고, 주간 초기화와 상관없이 남아요.
   싸졌는지는 핫딜과 같은 방식(hotdeal.js의 pts·dropCount, 같은 floor_snaps 기록)으로 보되,
   즐겨찾기는 직접 고른 품목이라 시세 1천만 이상·토템 제외·체결 3건 이상 조건은 두지 않아요. */
(function (g) {
  'use strict';
  const KEY = 'mabiAuctionFav.v1';
  const MAX = 100;
  const UP = 0.2;           // 시세보다 20% 이상 비싸면 ▲
  const HD = g.HotDeal;
  const $ = id => document.getElementById(id);
  const isHome = !!$('fvHome');

  /* ── 저장 ── */
  function load() {
    try {
      const o = JSON.parse(localStorage.getItem(KEY) || 'null');
      return o && Array.isArray(o.items) ? o.items.filter(x => x && typeof x.id === 'string' && x.label) : [];
    } catch (e) { return []; }
  }
  function save(items) {
    try { localStorage.setItem(KEY, JSON.stringify({ v: 1, items: items })); } catch (e) { /* 저장 공간 부족 등은 조용히 넘김 */ }
  }
  const has = id => load().some(x => x.id === id);
  function toggle(e) {
    const items = load(), i = items.findIndex(x => x.id === e.id);
    if (i >= 0) items.splice(i, 1);
    else if (items.length < MAX) items.push({ id: e.id, tab: e.tab, label: e.label, kind: e.kind, at: Date.now() });
    save(items);
    changed();
  }

  /* ── 표시용 ── */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function man(p) {
    return p >= 1e8 ? (p / 1e8).toFixed(p % 1e8 ? 1 : 0).replace(/\.0$/, '') + '억'
      : p >= 1e4 ? (+(p / 1e4).toFixed(p >= 1e5 ? 0 : 1)) + '만' : Number(p).toLocaleString();
  }

  /* ── 품목 찾기: 화면에 올라온 시세 파일에서 즐겨찾기 id로 현재 최저가·시세를 뽑아요 ── */
  const eK = r => r.kind + '|' + r.affix + '|' + r.name + '|' + r.rank;
  const cK = r => r.c + '|' + r.a + '|' + r.l;
  const tK = r => r.name + '\t' + (r.fx || []).map(o => `${o.t}:${o.k || ''}=${o.v || ''}${o.v2 ? ':' + o.v2 : ''}${o.d ? '@' + o.d : ''}`).join('/');
  const eLabel = r => (r.kind === '전용' ? '전용 ' : '') + r.name + ' (' + r.affix + ' · 랭크 ' + r.rank + ')';
  const cLabel = r => (r.c ? r.c + ' ' : '') + (r.a || '각성 없음') + (r.a && r.l ? ' Lv' + r.l : '');
  const tLabel = r => {
    const fx = (r.fx || []).map(o => ((o.k || o.t) + ' ' + (o.v || '') + (o.v2 ? '/' + o.v2 : '')).trim()).join(', ');
    return r.name + (fx ? ' · ' + fx : '');
  };
  /* 시세 = 최근 체결 최대 10건의 중앙값. 핫딜과 달리 1건부터 계산하고, 건수는 rn에 남겨요. */
  function med(h) {
    if (!h || !h.length) return null;
    const k = h.slice(-10).map(x => x[1]).sort((a, b) => a - b), m = k.length, mid = m >> 1;
    return { v: m % 2 ? k[mid] : Math.round((k[mid - 1] + k[mid]) / 2), n: m };
  }
  function item(tab, id, label, kind, min, n, hist, keys, upd, extra) {
    const R = med(hist);
    return Object.assign({ tab, id, label, kind, min: min || null, n: n || 0, ref: R && R.v, rn: R ? R.n : 0, keys, upd }, extra);
  }
  /* ctx: { D, Hs, Idea, E, EH, Eup, C, CH, Cup, T, THI, Tup }  (T는 토템 탭을 불러온 경우만) */
  function build(ctx) {
    const M = new Map();
    const put = it => M.set(it.id, it);
    if (ctx.D && ctx.D.skills) ctx.D.skills.forEach(s => (s.options || []).forEach(o => Object.keys(o.lv || {}).forEach(l => {
      const v = o.lv[l], id = 'r|' + o.name + '|' + l;
      put(item('relic', id, o.name + ' Lv' + l, '유물', v && v[0], v && v[1], (ctx.Hs || {})[o.name + '|' + l], [id], ctx.D.updated, { arc: s.name, name: o.name, lv: +l }));
    })));
    if (ctx.Idea && ctx.Idea.floor !== undefined) {
      put(item('idea', 'idea', '무리아스의 유물(이데아)', '유물', ctx.Idea.floor, ctx.Idea.listings, ctx.Idea.t, ['idea'], ctx.Idea.updated || (ctx.D && ctx.D.updated)));
    }
    (ctx.E || []).forEach((r, i) => {
      const id = 'e|' + eK(r);
      put(item('enchant', id, eLabel(r), '인챈트', r.min, r.n, (ctx.EH || {})[eK(r)], [id], ctx.Eup, { idx: i, name: r.name }));
    });
    (ctx.C || []).forEach((r, i) => {
      const id = 'c|' + cK(r);
      put(item('echo', id, cLabel(r), '에코스톤', r.min, r.n, (ctx.CH || {})[cK(r)], HD.echoKeys(r), ctx.Cup, { idx: i, name: r.a || r.c || '', color: r.c }));
    });
    (ctx.T || []).forEach((r, i) => {
      const id = 't|' + tK(r);
      put(item('totem', id, tLabel(r), '토템', r.min, r.n, (ctx.THI || {})[tK(r)], [id], ctx.Tup, { idx: i, name: r.name, out: !!r.out }));
    });
    return M;
  }

  /* ── 상태 계산 ──
     ▼ 싸짐: 핫딜 규칙 그대로. 2시간 안에 최저가가 2번 이상 새로 내려갔거나(시세가 있으면 시세보다 싼 상태),
            1시간 안에 한 번 내려갔고 시세보다 10% 이상 쌈.
     ▲ 비쌈: 현재 최저가가 시세보다 10% 이상 비쌈.  그 외는 중립. */
  function status(it, snaps) {
    if (!it || !it.min) return { s: 'none', text: '지금 올라온 매물이 없어요' };
    if (it.out) return { s: 'nu', text: '이상 고가 매물이라 시세와 비교하지 않아요' };
    const T = HD.HOT, curT = Date.parse(it.upd) || Date.now();
    const p = HD.pts(snaps, it.keys, it.min, it.upd || '', it.tab);
    const d2 = HD.dropCount(p, curT - T.TWO), d1 = HD.dropCount(p, curT - T.HOUR);
    const ref = it.ref, fall = ref ? (ref - it.min) / ref : null;
    const pct = fall == null ? 0 : Math.round(Math.abs(fall) * 100);
    const few = ref && it.rn < 3 ? ' (체결 ' + it.rn + '건 기준)' : '';
    if (d2 >= T.DROPS && (!ref || it.min < ref)) {
      return { s: 'dn', drops: d2, pct, text: '2시간 동안 ' + d2 + '번 갱신' + (ref && pct >= 1 ? ' · 시세보다 ' + pct + '% 쌈' : '') + few };
    }
    if (ref && d1 >= 1 && fall >= T.FILL_FALL) {
      return { s: 'dn', drops: d1, pct, text: '1시간 동안 ' + d1 + '번 갱신 · 시세보다 ' + pct + '% 쌈' + few };
    }
    if (ref && it.min >= ref * (1 + UP)) {
      const x = it.min / ref;
      return { s: 'up', pct, text: (x >= 3 ? '시세의 ' + Math.round(x) + '배' : '시세보다 ' + pct + '% 비쌈') + few };
    }
    return { s: 'nu', text: ref ? '시세 ' + man(ref) + few : '체결 기록이 아직 없어요' };
  }
  const RANK = { dn: 0, up: 1, nu: 2, none: 3 };
  /* 즐겨찾기 전체를 상태까지 붙여 돌려줘요. 아직 불러오지 못한 탭은 s:'wait'. */
  function evaluate(favs, ctx, snaps, ready) {
    const M = build(ctx);
    const out = favs.map(f => {
      if (!ready(f.tab)) return { fav: f, it: null, st: { s: 'wait', text: '시세를 불러오는 중이에요' } };
      const it = M.get(f.id) || null;
      return { fav: f, it, st: status(it, snaps) };
    });
    out.sort((a, b) => (RANK[a.st.s] ?? 4) - (RANK[b.st.s] ?? 4)
      || (a.st.s === 'dn' ? (b.st.drops - a.st.drops) || (b.st.pct - a.st.pct) : a.st.s === 'up' ? b.st.pct - a.st.pct : 0)
      || a.fav.label.localeCompare(b.fav.label, 'ko'));
    return out;
  }
  const MARK = { dn: '▼', up: '▲', nu: '', none: '', wait: '' };
  const MARK_TX = { dn: '싸졌어요', up: '비싸졌어요' };
  const nChanged = rows => rows.filter(r => r.st.s === 'dn' || r.st.s === 'up').length;

  function priceLine(r) {
    const it = r.it;
    return it && it.min ? man(it.min) : '-';
  }
  function subLine(r) {
    const it = r.it;
    if (!it || !it.min) return '';
    return it.ref && (r.st.s === 'dn' || r.st.s === 'up') ? '시세 ' + man(it.ref) : '';
  }
  function markHtml(s) {
    return MARK[s] ? `<span class="fvMk ${s}" role="img" aria-label="${MARK_TX[s]}">${MARK[s]}</span>` : '';
  }

  /* ── 스타일 (다크 기준으로 쓰면 theme.js가 화이트 모드로 바꿔 줘요) ── */
  const css = `
.fs{display:inline-block;margin:0 4px 0 0;padding:0 2px;color:#5a5f6c;font-size:18px;line-height:1;cursor:pointer;vertical-align:-1px;user-select:none;-webkit-user-select:none;font-style:normal;font-weight:400}
.fs:hover{color:#f7d98b}.fs.on{color:#f7c948}
.fs:focus-visible{outline:2px solid #f7d98b;outline-offset:1px;border-radius:4px}
.eT th.fvCol,.eT td.fvCol{width:30px;min-width:30px;padding:0 2px 0 4px!important;text-align:center;vertical-align:top;box-sizing:border-box}
.eT td.fvCol{padding-top:1px!important}
.eT td.fvCol .fs{display:inline-flex;align-items:center;justify-content:center;width:26px;height:32px;margin:0;padding:0;font-size:18px;vertical-align:top}
.eT th.fvRk{white-space:nowrap}
.eT td .aff,.eT td .kd{white-space:nowrap}
.eT td .fvChips{display:inline-flex;flex-direction:column;align-items:flex-start;gap:2px;vertical-align:top}
.eT td .fvChips>.aff,.eT td .fvChips>.kd{margin:0;min-width:38px;text-align:center;box-sizing:border-box}
@media(max-width:600px){.eT th.fvCol,.eT td.fvCol{width:26px;min-width:26px;padding:0 0 0 2px!important}.eT td.fvCol .fs{width:24px;font-size:17px}}
.lv button{position:relative}.lv button .fs{position:absolute;top:0;right:0;margin:0;padding:3px 4px;font-size:14px;line-height:1;opacity:.55}
.lv button:hover .fs,.lv button .fs.on{opacity:1}
@media(hover:none){.lv button .fs{opacity:.7}}
.murHead .fs{flex:0 0 auto;margin:0 2px 0 0;padding:2px 3px;font-size:19px;vertical-align:middle}
.fvSec{margin:4px 0 16px;padding:12px 16px 12px;background:#1a1530;border:1px solid #3a2f66;border-radius:14px}
.fvSec .fvHd{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px;margin:0 0 8px}
.fvSec h2{margin:0;font-size:16px;font-weight:800;color:#f7d98b}
.fvSec .fvSum{font-size:13px;color:#ece8ff;font-weight:600}
.fvSec .fvNote{margin-left:auto;font-size:12px;color:#8a85b0}
.fvSec.fvEmpty{padding:9px 16px}
.fvSec .fvHint{margin:0;font-size:13.5px;color:#a9a2d6;line-height:1.5}
.fvGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:8px}
.fvCard{position:relative;display:block;width:100%;text-align:left;font:inherit;color:inherit;background:#140f28;border:1px solid #2f2756;border-left:3px solid #2f2756;border-radius:10px;padding:8px 10px 8px 10px;cursor:pointer}
.fvCard:hover{border-color:#f7d98b}
.fvCard.dn{border-left-color:#6cf08f;background:rgba(108,240,143,.07)}
.fvCard.up{border-left-color:#ff7a7a;background:rgba(255,122,122,.07)}
.fvCard.nu,.fvCard.none,.fvCard.wait{opacity:.92}
.fvCard .fvTop{display:flex;align-items:flex-start;gap:6px}
.fvCard .fvNm{flex:1;min-width:0;font-weight:700;font-size:14px;line-height:1.35;color:#ece8ff;word-break:keep-all;overflow-wrap:anywhere}
.fvCard .fs{margin:-2px -2px 0 0;font-size:17px;flex:0 0 auto}
.fvCard .fvPr{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 8px;margin-top:3px;font-variant-numeric:tabular-nums}
.fvCard .fvPr b{font-size:16px;font-weight:800;color:#f7d98b}
.fvCard.dn .fvPr b{color:#6cf08f}.fvCard.up .fvPr b{color:#ff7a7a}
.fvCard .fvPr small{font-size:12px;color:#a9a2d6}
.fvCard .fvSt{margin-top:2px;font-size:12.5px;line-height:1.45;color:#a9a2d6;word-break:keep-all}
.fvCard.dn .fvSt{color:#8fe9a8}.fvCard.up .fvSt{color:#f29b9b}
.fvMk{flex:0 0 auto;display:inline-block;min-width:14px;font-size:12px;font-weight:800;line-height:1.5;text-align:center}
.fvMk.dn{color:#6cf08f}.fvMk.up{color:#ff7a7a}
.fvMore{margin-top:8px;padding:5px 14px;border-radius:999px;border:1px solid #3a2f66;background:#140f28;color:#a9a2d6;font:inherit;font-size:13px;cursor:pointer}
.fvMore:hover{border-color:#f7d98b;color:#f7d98b}
.fvSec[hidden],.fvHome[hidden]{display:none}
html[data-theme=light] .fvSec,html[data-theme=light] .fvHome{background:#fff;border-color:#d8dbe2}
html[data-theme=light] .fvSec{box-shadow:0 4px 16px rgba(20,22,27,.06)}
html[data-theme=light] .fvSec h2,html[data-theme=light] .fvHome .fvH b{color:#7a5a12}
html[data-theme=light] .fvCard{background:#f7f8fb;border-color:#d8dbe2}
html[data-theme=light] .fvCard.dn{background:#eef8f1}html[data-theme=light] .fvCard.up{background:#fbf0ef}
html[data-theme=light] .fvCard.dn,html[data-theme=light] .fvCard.up{border-left-width:3px}
.fvHome{margin:0 0 16px;padding:8px 14px 8px 14px;background:#1a1530;border:1px solid #3a2f66;border-radius:10px;box-shadow:inset 4px 0 0 #3a2f66;font-size:14px;line-height:1.45}
.fvHome.hit{box-shadow:inset 4px 0 0 #e8873a}
.fvHome .fvH{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px}
.fvHome .fvH b{color:#f7d98b;font-size:14px}
.fvHome .fvH span{color:#a9a2d6;font-size:13px}
.fvHome .fvH a{margin-left:auto;color:#a9a2d4;font-size:12.5px;text-decoration:none}.fvHome .fvH a:hover{color:#ffe7a3}
.fvHome .fvL{display:flex;flex-direction:column;gap:2px;margin-top:6px}
.fvRow{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 10px;padding:4px 6px;border-radius:8px;color:#ece8ff;text-decoration:none}
.fvRow:hover{background:rgba(247,217,139,.08)}
.fvRow .fvNm{flex:1 1 220px;min-width:0;font-weight:600;word-break:keep-all;overflow-wrap:anywhere}
.fvRow .fvMk{align-self:baseline;margin-right:-4px}
.fvRow .fvPr{font-weight:800;font-variant-numeric:tabular-nums;color:#f7d98b}
.fvRow.dn .fvPr{color:#6cf08f}.fvRow.up .fvPr{color:#ff7a7a}
.fvRow .fvSt{flex:0 1 auto;font-size:13px;color:#a9a2d6;word-break:keep-all}
.fvRow.dn .fvSt{color:#8fe9a8}.fvRow.up .fvSt{color:#f29b9b}
.fvHome details{margin-top:2px}
.fvHome summary{cursor:pointer;color:#a9a2d6;font-size:13px;padding:3px 6px;list-style:none}
.fvHome summary::-webkit-details-marker{display:none}
.fvHome summary::before{content:"▸ "}.fvHome details[open] summary::before{content:"▾ "}
.fvHome summary:hover{color:#f7d98b}
`;
  function addCss() {
    if ($('fvCss')) return;
    const st = document.createElement('style');
    st.id = 'fvCss';
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* ───────── 경매장 페이지 ───────── */
  const P = { open: false, ready: false, jumped: false };
  function pageCtx() {
    /* 경매장 페이지의 전역 변수(D, Hs, E …)를 그대로 읽어요. 아직 안 불러온 건 비어 있어요. */
    return {
      D: typeof D !== 'undefined' ? D : null, Hs: typeof Hs !== 'undefined' ? Hs : {},
      Idea: typeof Idea !== 'undefined' ? Idea : null,
      E: typeof E !== 'undefined' && E ? E : [], EH: typeof EH !== 'undefined' ? EH : {}, Eup: typeof Eup !== 'undefined' ? Eup : '',
      C: typeof C !== 'undefined' && C ? C : [], CH: typeof CH !== 'undefined' ? CH : {}, Cup: typeof Cup !== 'undefined' ? Cup : '',
      T: typeof T !== 'undefined' && T ? T : [], THI: typeof THI !== 'undefined' ? THI : {}, Tup: typeof Tup !== 'undefined' ? Tup : ''
    };
  }
  function pageReady(tab) {
    const c = pageCtx(), f = typeof hotGot !== 'undefined' ? hotGot : {};
    if (!f.f) return false;
    if (tab === 'relic' || tab === 'idea') return !!(c.D && f.d);
    if (tab === 'enchant') return c.E.length > 0;
    if (tab === 'echo') return c.C.length > 0;
    if (tab === 'totem') return c.T.length > 0;
    return true;
  }
  function pageSnaps() { return (typeof Floor !== 'undefined' && Floor && Floor.snaps) || []; }
  function mount() {
    let el = $('fvSec');
    if (el) return el;
    const anchor = $('hotDeal');
    if (!anchor) return null;
    el = document.createElement('section');
    el.className = 'fvSec';
    el.id = 'fvSec';
    el.setAttribute('aria-label', '내 즐겨찾기');
    anchor.parentNode.insertBefore(el, anchor);
    el.addEventListener('click', e => {
      if (e.target.closest('.fs')) return;
      if (e.target.closest('.fvMore')) { P.open = !P.open; renderPage(); return; }
      const c = e.target.closest('.fvCard');
      if (!c) return;
      go(c.dataset.id);
    });
    el.addEventListener('keydown', e => {
      const c = e.target.closest && e.target.closest('.fvCard');
      if (c && (e.key === 'Enter' || e.key === ' ') && e.target === c) { e.preventDefault(); go(c.dataset.id); }
    });
    return el;
  }
  let lastRows = [];
  function go(id) {
    const r = lastRows.find(x => x.fav.id === id);
    if (!r || !r.it || typeof hotGo !== 'function') return;
    hotGo(r.it);
  }
  const SHOW = 8;
  function renderPage() {
    const el = mount();
    if (!el) return;
    const favs = load();
    if (!favs.length) {
      lastRows = [];
      el.className = 'fvSec fvEmpty';
      el.innerHTML = '<p class="fvHint">관심 있는 매물의 ☆를 눌러 두면, 싸지거나 비싸졌을 때 여기와 홈에서 알려 드려요. 이 브라우저에만 저장돼요.</p>';
      return;
    }
    el.className = 'fvSec';
    const rows = lastRows = evaluate(favs, pageCtx(), pageSnaps(), pageReady);
    const ch = nChanged(rows);
    const base = Math.max(SHOW, ch), shown = P.open ? rows : rows.slice(0, base);
    el.innerHTML = `<div class="fvHd"><h2>내 즐겨찾기</h2><span class="fvSum">${ch ? '변동 ' + ch + '개 · ' : ''}전체 ${rows.length}개</span><span class="fvNote">이 브라우저에만 저장돼요</span></div>`
      + `<div class="fvGrid">${shown.map(cardHtml).join('')}</div>`
      + (rows.length > base ? `<button type="button" class="fvMore">${P.open ? '접기' : '더보기 · ' + (rows.length - base) + '개 더'}</button>` : '');
    refreshStars();
  }
  function cardHtml(r) {
    const s = r.st.s, f = r.fav;
    return `<div class="fvCard ${s}" role="button" tabindex="0" data-id="${esc(f.id)}">`
      + `<div class="fvTop">${markHtml(s)}<span class="fvNm">${esc(f.label)}</span>`
      + `<span class="fs on" role="button" tabindex="0" aria-label="즐겨찾기 해제" title="즐겨찾기 해제" data-f="${esc(f.id)}" data-t="${esc(f.tab)}" data-n="${esc(f.label)}" data-k="${esc(f.kind)}">★</span></div>`
      + `<div class="fvPr"><b>${priceLine(r)}</b>${subLine(r) ? '<small>' + subLine(r) + '</small>' : ''}</div>`
      + `<div class="fvSt">${esc(r.st.text)}</div></div>`;
  }

  /* 표·버튼에 별 붙이기: 페이지가 목록을 다시 그릴 때마다 observer가 빠진 별을 채워요. */
  function starEl(id, tab, label, kind) {
    const s = document.createElement('span');
    s.className = 'fs' + (has(id) ? ' on' : '');
    s.textContent = has(id) ? '★' : '☆';
    s.setAttribute('role', 'button');
    s.tabIndex = 0;
    s.setAttribute('aria-label', has(id) ? '즐겨찾기 해제' : '즐겨찾기 추가');
    s.title = has(id) ? '즐겨찾기 해제' : '즐겨찾기 추가';
    s.dataset.f = id; s.dataset.t = tab; s.dataset.n = label; s.dataset.k = kind;
    return s;
  }
  /* 표(인챈트·에코스톤·토템)는 별 전용 칸을 맨 앞에 둬요. 구분 뱃지·이름 칸은 즐겨찾기 전과 같은 모습이에요.
     토템의 「주화」 보기는 즐겨찾기가 없으니 칸을 빼요(머리글이 다시 그려지면 observer가 맞춰요). */
  function coinView(tbody) { return tbody.id === 'tList' && typeof TView !== 'undefined' && TView === 'coin'; }
  function fixTable(tbody) {
    const table = tbody.closest('table');
    if (!table || !table.tHead || !table.tHead.rows.length) return;
    const hr = table.tHead.rows[0], has = !!(hr.firstElementChild && hr.firstElementChild.classList.contains('fvCol'));
    const want = !coinView(tbody);
    if (want && !has) {
      const th = document.createElement('th');
      th.className = 'fvCol';
      th.setAttribute('aria-label', '즐겨찾기');
      hr.insertBefore(th, hr.firstChild);
    } else if (!want && has) hr.firstElementChild.remove();
    if (tbody.id === 'eList') [...hr.cells].forEach(th => { if (th.textContent.trim() === '랭크') th.classList.add('fvRk'); });
    [...tbody.rows].forEach(tr => {
      const first = tr.firstElementChild;
      if (!first) return;
      const firstIs = first.classList.contains('fvCol');
      if (tr.classList.contains('r')) {
        if (want && !firstIs) {
          const td = document.createElement('td');
          td.className = 'fvCol';
          tr.insertBefore(td, first);
        } else if (!want && firstIs) first.remove();
      } else if (first.hasAttribute('colspan')) {
        /* 「검색 결과가 없습니다」 같은 안내 줄 */
        const base = +first.dataset.fvBase || (first.dataset.fvBase = first.colSpan);
        first.colSpan = base + (want ? 1 : 0);
      }
    });
  }
  function inject() {
    const c = pageCtx();
    document.querySelectorAll('#list .lv button:not([data-fv])').forEach(b => {
      b.dataset.fv = '1';
      const id = 'r|' + b.dataset.o + '|' + b.dataset.l;
      b.appendChild(starEl(id, 'relic', b.dataset.o + ' Lv' + b.dataset.l, '유물'));
    });
    const putStars = (sel, arr, mk) => document.querySelectorAll(sel).forEach(tb => {
      fixTable(tb);
      tb.querySelectorAll('tr.r:not([data-fv])').forEach(tr => {
        tr.dataset.fv = '1';
        const r = arr[+tr.dataset.i];
        if (!r) return;
        const m = mk(r);
        let cell = tr.firstElementChild;
        if (!cell.classList.contains('fvCol')) { cell = document.createElement('td'); cell.className = 'fvCol'; tr.insertBefore(cell, tr.firstElementChild); }
        cell.appendChild(starEl(m[0], m[1], m[2], m[3]));
      });
    });
    putStars('#eList', c.E, r => ['e|' + eK(r), 'enchant', eLabel(r), '인챈트']);
    /* 인챈트 구분 칸: 접두/접미와 전용 칩을 한 묶음으로 감싸 세로로 왼쪽 끝을 맞춰 쌓아요(.kd의 왼쪽 여백 제거). */
    document.querySelectorAll('#eList tr.r > td:not(.fvCol):not([data-fvc])').forEach(td => {
      const chips = [...td.children].filter(x => x.classList.contains('aff') || x.classList.contains('kd'));
      if (!chips.length || chips.length !== td.children.length) return;
      td.dataset.fvc = '1';
      const w = document.createElement('span');
      w.className = 'fvChips';
      chips.forEach(x => w.appendChild(x));
      td.appendChild(w);
    });
    putStars('#cList', c.C, r => ['c|' + cK(r), 'echo', cLabel(r), '에코스톤']);
    putStars('#tList', c.T, r => ['t|' + tK(r), 'totem', tLabel(r), '토템']);
    /* 이데아: 별을 제목 앞(요약 줄 맨 앞)에 둬요. 접기/펼치기 버튼 자리를 건드리지 않아요. */
    const sm = document.querySelector('#murSec .murHead');
    if (sm && !sm.querySelector('.fs')) sm.insertBefore(starEl('idea', 'idea', '무리아스의 유물(이데아)', '유물'), sm.firstChild);
  }
  function refreshStars() {
    document.querySelectorAll('.fs').forEach(s => {
      const on = has(s.dataset.f);
      s.classList.toggle('on', on);
      s.textContent = on ? '★' : '☆';
      s.title = on ? '즐겨찾기 해제' : '즐겨찾기 추가';
      s.setAttribute('aria-label', s.title);
    });
  }
  function watch() {
    let q = 0;
    const run = () => { q = 0; inject(); };
    const mo = new MutationObserver(() => { if (!q) q = requestAnimationFrame(run); });
    ['list', 'eList', 'cList', 'tList', 'tHead'].forEach(id => { const n = $(id); if (n) mo.observe(n, { childList: true, subtree: true }); });
    inject();
  }
  /* 홈에서 눌러 들어오면(#f=…) 시세 파일이 다 올라온 뒤 그 품목으로 이동 */
  function jump() {
    const m = /^#f=(.+)$/.exec(location.hash);
    if (!m || P.jumped) return;
    let id; try { id = decodeURIComponent(m[1]); } catch (e) { return; }
    const r = lastRows.find(x => x.fav.id === id);
    if (!r || !r.it) return;
    P.jumped = true;
    go(id);
  }
  function page() {
    if (isHome) return;
    addCss();
    renderPage();
    jump();
    inject();
  }

  /* ───────── 홈 ───────── */
  const needTotem = favs => favs.some(f => f.tab === 'totem');
  function renderHome(ctx) {
    const el = $('fvHome');
    if (!el) return;
    const favs = load();
    if (!favs.length) { el.hidden = true; el.innerHTML = ''; return; }
    const rows = evaluate(favs, ctx, ctx.Floor.snaps || [], () => true);
    const ch = nChanged(rows);
    const chRows = rows.filter(r => r.st.s === 'dn' || r.st.s === 'up'), rest = rows.filter(r => !(r.st.s === 'dn' || r.st.s === 'up'));
    const row = r => `<a class="fvRow ${r.st.s}" href="/auction/#f=${encodeURIComponent(r.fav.id)}">${markHtml(r.st.s)}<span class="fvNm">${esc(r.fav.label)}</span>`
      + `<span class="fvPr">${priceLine(r)}</span><span class="fvSt">${esc(r.st.text)}</span></a>`;
    el.className = 'fvHome' + (ch ? ' hit' : '');
    el.setAttribute('aria-label', '내 즐겨찾기');
    el.innerHTML = `<div class="fvH"><b>내 즐겨찾기</b><span>${ch ? '변동 ' + ch + '개' : '지금은 변동이 없어요'} · 전체 ${rows.length}개</span><a href="/auction/">경매장 ›</a></div>`
      + (chRows.length ? `<div class="fvL">${chRows.map(row).join('')}</div>` : '')
      + (rest.length ? `<details><summary>${chRows.length ? '변동 없는 ' + rest.length + '개 보기' : '목록 보기'}</summary><div class="fvL">${rest.map(row).join('')}</div></details>` : '');
    el.hidden = false;
  }
  function homeFetchTotem(ctx) {
    const q = HD.WT();
    return Promise.all([
      HD.getJ(HD.WD + 'auction/totem_data.json' + q).catch(() => null),
      HD.getJ(HD.WD + 'auction/totem_history.json' + q).catch(() => ({ t: {} }))
    ]).then(([d, h]) => Object.assign({}, ctx, {
      T: ((d && d.rows) || []).filter(r => !((r.name || '').includes('주화') && /브리 레흐|탈라\s?가흐/.test(r.name || ''))),
      THI: (h && h.t) || {}, Tup: (d && d.updated) || ''
    }));
  }
  function home() {
    const el = $('fvHome');
    if (!el || !HD || !HD.loadHome) return;
    addCss();
    const go = () => {
      const favs = load();
      if (!favs.length) { el.hidden = true; el.innerHTML = ''; return; }
      HD.loadHome().then(ctx => needTotem(favs) ? homeFetchTotem(ctx) : ctx).then(renderHome).catch(() => { el.hidden = true; });
    };
    go();
    g.addEventListener('storage', e => { if (e.key === KEY) go(); });
  }

  /* ── 공통 ── */
  function changed() {
    refreshStars();
    if (isHome) home(); else page();
  }
  document.addEventListener('click', e => {
    const s = e.target.closest && e.target.closest('.fs');
    if (!s) return;
    e.preventDefault(); e.stopPropagation();
    toggle({ id: s.dataset.f, tab: s.dataset.t, label: s.dataset.n, kind: s.dataset.k });
  }, true);
  document.addEventListener('keydown', e => {
    const s = e.target.closest && e.target.closest('.fs');
    if (!s || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); e.stopPropagation();
    toggle({ id: s.dataset.f, tab: s.dataset.t, label: s.dataset.n, kind: s.dataset.k });
  }, true);
  g.addEventListener('storage', e => { if (e.key === KEY && !isHome) page(); });

  g.AuctionFav = { page, status, build, evaluate, load, KEY };
  if (isHome) home();
  else if ($('hotDeal')) { addCss(); watch(); page(); }
})(window);

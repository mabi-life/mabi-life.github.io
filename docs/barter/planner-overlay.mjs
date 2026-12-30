/* 물교 플래너 확장 — app.js 위에 운송·추천 설정, 프리셋, 루트 카드(회차 탭·읽기/편집·끌어 옮기기)를 얹는다. */
import { CARRIERS as PC, capacity, recommendTrips, tripTotals, weeklyWarnings, applyTripEdit, unassigned, moveItem, setTripQty, parkedMap, parkItem, parkLeft, unparkItem, placeLeft } from './core/planner.mjs?v=6';

const ALLR = { id: 'all', name: '페라 → 칼리다 → 카루숲 → 오아시스 → 셀라·콘누스 항구', posts: ['페라', '칼리다', '카루숲', '오아시스'] };
const ROUTE_IDS = ['pk', 'ko'];
const TIERS = [[0, '전부 (고티어 먼저)'], [3, 'T3 이상만'], [4, 'T4 이상만'], [5, 'T5 이상만'], [6, 'T6만']];

function pvDef() {
  const d = { v: 1, carrierId: 'alpaca', customSlots: 10, customWeight: 1100, gm: true, cover: false, mode: 'high_tier', minTier: 0, scope: 'route', plans: {} };
  // 라이브 설정 이어받기: 기존 프리셋(그랜마+알파카 11/1200) = 알파카+그랜마, 직접 입력 = 직접 입력
  if (S.carrier === 1) { d.carrierId = 'custom'; d.customSlots = +S.cs || 0; d.customWeight = +S.cw || 0; d.gm = false; }
  return d;
}
const pv = () => { if (!S.pv || S.pv.v !== 1) S.pv = pvDef(); if (!S.pv.plans) S.pv.plans = {}; return S.pv; };
const cap = () => { const p = pv(); return capacity({ carrierId: p.carrierId, customSlots: p.customSlots, customWeight: p.customWeight, gmMerchant: !!p.gm, tradeCover: !!p.cover }); };
const syncCap = () => { const c = cap(); S.cw = c.weight; S.cs = c.slots; };
const scopeRoutes = () => pv().scope === 'all' ? [ALLR] : D.routes.filter(r => ROUTE_IDS.includes(r.id));
const routeById = id => id === 'all' ? ALLR : D.routes.find(r => r.id === id);
const minTierNow = () => pv().mode === 'high_tier' ? (+pv().minTier || 0) : 0; // high_then_low ignores minTier
/* 방치물품: plans[routeId].parked = [{goodsId, qty}] — 회차·남은 교환·추천·재료 체크에서 빠짐 */
const parkOf = id => parkedMap((pv().plans[id] || {}).parked);
const qtyMapOf = r => { const pk = parkOf(r.id); return Object.fromEntries(routeGoods(r).map(g => [g.id, Math.max(0, qtyOf(g) - (pk[g.id] || 0))])); };
// app.js 재료 체크(matNeed·matsLeft)용 훅: 지금 보이는 범위(루트별 = 두 루트, 전체 순회 = all)의 방치 수량
/* 자동 방치: 「담을 등급」(고등급 우선의 minTier)보다 낮은 품목 중 회차에 안 담긴 수량. 저장하지 않고 지금 설정에서 매번 계산
   → 등급을 바꾸면 자동분만 돌아오고(손으로 방치한 건 그대로), 손으로 회차에 넣은 수량은 실은 것으로 셈 */
const autoOf = id => {
  const mt = minTierNow(), r = routeById(id); if (!r || mt <= 1) return {};
  const P = pv().plans[id], qm = qtyMapOf(r);
  const left = P && P.trips ? Object.fromEntries(unassigned(P.trips, routeGoods(r), qm).map(x => [+x.goodsId, x.left])) : qm;
  const o = {}; for (const g of routeGoods(r)) if (g.tier && g.tier < mt && (left[g.id] || 0) > 0) o[g.id] = left[g.id];
  return o;
};
parkedOf = g => { const ids = pv().scope === 'all' ? ['all'] : ROUTE_IDS; let s = 0; for (const id of ids) s += (parkOf(id)[g.id] || 0) + (autoOf(id)[g.id] || 0); return s; };
const fpOf = r => { const c = cap(); return JSON.stringify({ c: [c.slots, c.weight], m: pv().mode, t: minTierNow(), g: routeGoods(r).map(g => [g.id, qtyOf(g)]) }); };
const copyItems = items => (items || []).map(x => ({ goodsId: +x.goodsId, qty: +x.qty }));

function freshRec(r) {
  return recommendTrips({ routePosts: r.posts, goods: routeGoods(r), mode: pv().mode, capacity: cap(), qtyMap: qtyMapOf(r), minTier: minTierNow(), maxRuns: 8 });
}
function remapT6List(items) {
  let ch = false;
  const out = [];
  for (const x of (items || [])) {
    const g = G[x.goodsId];
    const nid = g && g.tier === 6 && S.active6[g.post] && G[S.active6[g.post]] ? S.active6[g.post] : +x.goodsId;
    if (nid !== +x.goodsId) ch = true;
    const ex = out.find(y => y.goodsId === nid);
    if (ex) { ex.qty += +x.qty; ch = true; }
    else out.push({ goodsId: nid, qty: +x.qty });
  }
  return ch ? out : null;
}
function syncActive6InPlan(P, f) {
  if (!P) return;
  let ch = false;
  for (const t of (P.trips || [])) { const r = remapT6List(t.items); if (r) { t.items = r; ch = true; } }
  for (const t of (P.rec || [])) { const r = remapT6List(t.items); if (r) { t.items = r; ch = true; } }
  if (P.parked) { const r = remapT6List(P.parked); if (r) { P.parked = r; ch = true; } }
  if (ch) {
    try {
      const oF = JSON.parse(P.fp || "{}"), nF = JSON.parse(f);
      if (JSON.stringify(oF.c) === JSON.stringify(nF.c) && oF.m === nF.m && oF.t === nF.t) P.fp = f;
    } catch (e) {}
    saveSoon();
  }
}
function ensurePlan(r) {
  const p = pv(), f = fpOf(r), P = p.plans[r.id];
  if (!P || (P.fp !== f && !P.trips.some(t => t.customized))) {
    const rec = freshRec(r);
    const parked = P && P.parked ? (remapT6List(P.parked) || P.parked) : [];
    p.plans[r.id] = { fp: f, note: rec.note, parked, rec: rec.trips.map(t => ({ items: copyItems(t.items) })), trips: rec.trips.map(t => ({ items: copyItems(t.items), customized: false })) };
    if (P) saveSoon();
  } else {
    syncActive6InPlan(P, f);
    if (P && P.note && P.note !== freshRec(r).note) P.note = freshRec(r).note;
  }
  return p.plans[r.id];
}
const stale = r => { const P = pv().plans[r.id]; return !!P && P.fp !== fpOf(r); };

/* ---- 기존 plan()을 회차 카드(추천→편집) 기준으로 교체: 기존 1·2회차 카드/상세 팝업이 편집 결과를 그대로 보여 줌 */
plan = function (r) {
  const P = ensurePlan(r), c = cap();
  const runs = P.trips.map(t => {
    const L = []; let w = 0, s = 0;
    for (const it of t.items) { const g = G[it.goodsId], q = Math.max(0, +it.qty || 0); if (!g || !q) continue; L.push({ g, q }); w += q * (g.weight || 0); s += Math.ceil(q / (g.perSlot || 1)); }
    return { L, w, s };
  }).filter(ru => ru.L.length);
  const off = {};
  for (const ru of runs) for (const x of ru.L) { const o = off[x.g.id] || 0; x.off = o; x.dn = Math.max(0, Math.min(x.q, doneOf(x.g) - o)); x.fin = x.dn >= x.q ? 1 : 0; off[x.g.id] = o + x.q; }
  if (VIEW && VIEW.id === r.id && VIEW.n > 1 && runs[VIEW.n - 1]) { const k = VIEW.n - 1; return { runs: [runs[k], ...runs.filter((_, j) => j !== k)], W: c.weight, SL: c.slots }; }
  return { runs, W: c.weight, SL: c.slots };
};
let VIEW = null;


/* ---- 프리셋: 설정 조합만 저장(품목 목록은 저장 안 함). 선택 상태는 저장하지 않고 지금 설정과 비교해서 정함 */
const PRESETS = [
  { id: 'base', name: '고등급 먼저', who: '1티어까지 전부 실어요', cfg: { carrierId: 'alpaca', gm: true, cover: false, mode: 'high_tier', minTier: 0, scope: 'route' } },
  { id: 'two', name: '두 번만 돌기', who: '3티어 이상만, 덮개로 루트당 한 번에', cfg: { carrierId: 'alpaca', gm: true, cover: true, mode: 'high_tier', minTier: 3, scope: 'route' } },
  { id: 'sweep', name: '덜 돌아다니기', who: '1티어까지 전부 실어요', cfg: { carrierId: 'alpaca', gm: true, cover: false, mode: 'min_travel', minTier: 0, scope: 'route' } },
  { id: 'all4', name: '4개 교역소 다 돌기', who: '두 루트를 이어서 한 번에, 3티어 이상', cfg: { carrierId: 'alpaca', gm: true, cover: true, mode: 'high_tier', minTier: 3, scope: 'all' } }
];
const UPK = 'mabiBarter.presets.v1', UP_MAX = 3;
let UP = []; try { UP = JSON.parse(localStorage.getItem(UPK)) || []; if (!Array.isArray(UP)) UP = []; } catch (e) { UP = []; }
const saveUP = () => { try { localStorage.setItem(UPK, JSON.stringify(UP)); } catch (e) {} };
const cfgOf = p => {
  const o = { carrierId: p.carrierId || 'alpaca', gm: !!p.gm, cover: !!p.cover, mode: p.mode || 'high_tier', minTier: p.mode === 'high_tier' ? (+p.minTier || 0) : 0, scope: p.scope === 'all' ? 'all' : 'route' };
  if (o.carrierId === 'custom') { o.customSlots = +p.customSlots || 0; o.customWeight = +p.customWeight || 0; }
  return o;
};
const sameCfg = (a, b) => JSON.stringify(cfgOf(a)) === JSON.stringify(cfgOf(b));
const curPreset = () => { const p = pv(); return PRESETS.find(x => sameCfg(x.cfg, p)) || UP.find(x => sameCfg(x.cfg, p)) || null; };
const carName = id => { const c = PC.find(x => x.id === id); return c ? c.name.replace(/\s*\(.*\)$/, '').replace(/ 마차$/, '') : '?'; };
function cfgDesc(c) {
  const a = [c.carrierId === 'custom' ? `직접 입력 ${c.customSlots}칸·${fmt(c.customWeight)}` : carName(c.carrierId)];
  if (c.gm) a.push('그랜마'); if (c.cover) a.push('덮개');
  if (c.mode === 'high_tier') a.push(c.minTier ? `T${c.minTier} 이상` : '1티어까지 · 고등급부터');
  else if (c.mode === 'min_travel') a.push('1티어까지', '이동 최소화');
  else a.push('고등급 먼저 · 저티어 모아서');
  if (c.scope === 'all') a.push('4개 교역소 전체 순회');
  return a.join(' · ');
}
const capOf = c => capacity({ carrierId: c.carrierId, customSlots: c.customSlots, customWeight: c.customWeight, gmMerchant: !!c.gm, tradeCover: !!c.cover });
/* 이번 주 실시간 계산: 남은 수량(주간수량 − 완료 − 방치)으로 실제 추천 엔진을 돌림 */
function estimate(c) {
  const capc = capOf(c), rs = c.scope === 'all' ? [ALLR] : D.routes.filter(r => ROUTE_IDS.includes(r.id));
  let n = 0, cost = 0, rv = 0, sale = false, unk = 0, stops = 0; const per = [];
  for (const r of rs) {
    const pk = parkOf(r.id);
    const qm = Object.fromEntries(routeGoods(r).map(g => [g.id, Math.max(0, remOf(g) - (pk[g.id] || 0))]));
    const rec = recommendTrips({ routePosts: r.posts, goods: routeGoods(r), mode: c.mode, capacity: capc, qtyMap: qm, minTier: c.mode === 'high_tier' ? (+c.minTier || 0) : 0, maxRuns: 8 });
    const tr = rec.trips.filter(t => t.items.some(x => +x.qty > 0));
    per.push(tr.length); n += tr.length;
    for (const t of tr) stops += new Set(t.items.filter(x => +x.qty > 0).map(x => (G[x.goodsId] || {}).post)).size;
    for (const t of tr) for (const it of t.items) { const g = G[it.goodsId], q = +it.qty || 0; if (!g || !q) continue; const u = unitCost(g); cost += u.s * q; unk += u.u; rv += rev(g, q); if (hasSale(g)) sale = true; }
  }
  return { n, per, cost, rv, sale, unk, stops };
}
const estMoney = e => e.sale ? `예상 수익 약 ${e.rv - e.cost >= 0 ? '+' : ''}${gk(e.rv - e.cost)} 골드` : `재료비 약 ${gk(e.cost)} 골드${e.unk ? '+?' : ''}`;
const estRun = e => `${e.n}회차 · 교역소 ${e.stops}번 들름`;
const estTxt = e => !e.n ? '남은 교환 없음' : `${estRun(e)} · ${estMoney(e)}`;
function howLine(c, e) {
  const rs = D.routes.filter(r => ROUTE_IDS.includes(r.id)).map(r => r.name).join(', ');
  const once = e && e.per.length && e.per.every(x => x === 1);
  const go = c.scope === 'all' ? `${ALLR.name}를 한 번에 돌며` : `${rs}를 ${once ? '한 번씩 돌며' : '루트별로 돌면서'}`;
  const load = c.mode === 'min_travel' ? '1티어까지 모두 싣되 한 회차에 들르는 교역소를 줄여요' : c.mode === 'high_then_low' ? '앞 회차엔 3티어 이상, 남은 저티어는 모아서 실어요' : (c.minTier ? `${c.minTier}티어 이상만 실어요` : '1티어까지 모두 싣고 고등급부터 차례로 실어요');
  return (c.cover ? '덮개를 쓰고 ' : '') + go + ', ' + load + '.';
}
function presetsHtml() {
  const p = pv(), cur = curPreset(), c = cap(), me = cfgOf(p);
  const card = (x, user) => {
    const on = cur && cur.id === x.id, e = estimate(cfgOf(x.cfg));
    return `<div class="pCard${on ? ' on' : ''}${user ? ' user' : ''}" data-pv="preset" data-k="${esc(x.id)}" role="button" tabindex="0" aria-pressed="${on ? 'true' : 'false'}">
      <div class="pTop"><b class="pN">${esc(x.name)}</b>${on ? '<span class="pSel">선택됨</span>' : ''}${user ? `<button type="button" class="pDel ghost sm" data-pv="pdel" data-k="${esc(x.id)}" aria-label="${esc(x.name)} 삭제" title="삭제">✕</button>` : ''}</div>
      <div class="pV">${esc(x.who || '내가 저장한 설정')}</div>
      <div class="pC">${esc(cfgDesc(cfgOf(x.cfg)))}</div>
      <div class="pWk"><span class="pL">이번 주</span>${e.n ? `<b>${estRun(e)}</b><span>${estMoney(e)}</span>` : '<b>남은 교환 없음</b>'}</div></div>`;
  };
  const add = UP.length < UP_MAX ? `<button type="button" class="pCard pAdd" data-pv="psave"><b>＋ 내 설정 저장</b><small>${cur ? '세부 설정을 바꾼 뒤 저장할 수 있어요' : '지금 고른 세부 설정을 카드로 남겨요'}</small></button>` : '';
  const e = estimate(me);
  return `<div class="pGrid">${PRESETS.map(x => card(x, false)).join('')}${UP.map(x => card(x, true)).join('')}${add}</div>
  <div class="pHow"><b>${cur ? esc(cur.name) : '직접 설정'}</b> ${esc(howLine(me, e))}${cur ? '' : ` <span class="mut">(${esc(cfgDesc(me))} · 이번 주 ${estTxt(e)})</span>`}</div>
  <details class="pCfg" id="pvCfgBox"${UI.pvCfgOpen ? ' open' : ''}><summary><span class="chev" aria-hidden="true"></span><b>세부 설정</b><span class="sp"></span><span class="mut">적재 한도 <b>${c.slots}칸 · ${fmt(c.weight)}</b></span></summary>${cfgHtml()}</details>`;
}

/* ---- 세부 설정 (운송·추천) */
function cfgHtml() {
  const p = pv(), c = cap(), car = PC.find(x => x.id === p.carrierId) || PC[PC.length - 1];
  const opt = PC.map(x => `<option value="${x.id}" ${x.id === car.id ? 'selected' : ''}>${esc(x.name)}${x.slots != null ? ` · ${x.slots}칸 / ${fmt(x.weight)}` : ''}</option>`).join('');
  const tierSel = p.mode === 'high_tier' ? `<label class="pvSub">담을 등급 <select data-pv="minTier">${TIERS.map(([v, n]) => `<option value="${v}" ${+p.minTier === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : '';
  const kst = t => new Date(t).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' KST';
  const feedTs = Object.values(S.prices || {}).filter(x => x && x.src === 'feed' && x.t).map(x => +x.t || Date.parse(x.t)).filter(Boolean);
  const priceLine = feedTs.length ? `공유 시세 ${kst(Math.max(...feedTs))} 기준` : (SNAP && SNAP.t ? `기본 시세 ${kst(SNAP.t)} 기준 · 설정의 「시세 불러오기」로 최신화` : '시세 없음 · 설정의 「시세 불러오기」');
  return `<div class="pvCfg">
  <div class="pvRow"><b class="pvH">운송</b>
    <select data-pv="carrier" title="운송 수단" aria-label="운송 수단">${opt}</select>
    ${car.id === 'custom' ? `<label class="pvSub">슬롯 <input class="n" data-pv="cs" value="${p.customSlots}" inputmode="numeric"></label><label class="pvSub">무게 <input class="n" data-pv="cw" value="${p.customWeight}" inputmode="numeric"></label>` : ''}
    <label class="pvTg"><input type="checkbox" data-pv="gm" ${p.gm ? 'checked' : ''}> 그랜마 상인 <small>+1칸 · +100</small></label>
    <label class="pvTg"><input type="checkbox" data-pv="cover" ${p.cover ? 'checked' : ''}> 교역 확장 덮개 <small>+1칸 · +100</small></label>
    <span class="pvCap">적재 한도 <b>${c.slots}칸 · ${fmt(c.weight)}</b> <small>(기본 ${c.base.slots}칸·${fmt(c.base.weight)}${c.bonuses.length ? ' +' + (c.slots - c.base.slots) + '칸·+' + (c.weight - c.base.weight) : ''})</small></span>
  </div>
  <div class="pvRow"><b class="pvH">추천</b>
    <label class="pvRad"><input type="radio" name="pvMode" data-pv="mode" value="min_travel" ${p.mode === 'min_travel' ? 'checked' : ''}> 이동 최소화 <small>교역소 순서대로 채움</small></label>
    <label class="pvRad"><input type="radio" name="pvMode" data-pv="mode" value="high_tier" ${p.mode === 'high_tier' ? 'checked' : ''}> 고등급 우선 <small>여러 교역소를 돌며 고티어만 섞어 싣기</small></label>
    <label class="pvRad"><input type="radio" name="pvMode" data-pv="mode" value="high_then_low" ${p.mode === 'high_then_low' ? 'checked' : ''}> 고등급 먼저 · 저티어 모아서 <small>앞 회차 T3+ · 남은 T2 이하는 최소 회차로</small></label>
    ${tierSel}
    <span class="sp"></span><button class="sm" data-pv="regenAll" title="현재 설정으로 회차 추천을 새로 만듭니다">추천 다시 만들기</button>
  </div>
  <div class="pvMeta mut">시세: ${priceLine} · 추천 루트는 참고용이에요. 루트 카드의 「편집」으로 직접 다듬을 수 있어요.</div>
</div>`;
}

/* ---- 루트 카드: 루트 + 회차별 적재를 한 카드로. 평소엔 읽기, 「편집」을 누르면 그 카드에서 수량·끌어 옮기기 */
const allOf = (P, id) => P.trips.reduce((a, t) => a + t.items.filter(x => +x.goodsId === +id).reduce((b, x) => b + (+x.qty || 0), 0), 0);
function tripStates(P) {
  const off = {};
  return P.trips.map(tr => {
    const rows = []; let all = true;
    for (const it of tr.items || []) {
      const g = G[it.goodsId], q = +it.qty || 0; if (!g || !q) continue;
      const o = off[g.id] || 0, dn = Math.max(0, Math.min(q, doneOf(g) - o)); off[g.id] = o + q;
      rows.push({ g, q, off: o, dn, fin: dn >= q }); if (dn < q) all = false;
    }
    return { rows, fin: rows.length > 0 && all };
  });
}
const curTrip = (r, P) => Math.min(Math.max(1, +UI['pvRound_' + r.id] || 1), Math.max(1, P.trips.length));
function routeTitle(r) { const port = r.id === 'all' ? '셀라·콘누스' : r.name.split('→').pop().trim().replace(/\s*항구$/, ''); return r.posts.join(' → ') + ' → ' + port; }
function parkHtml(r, pk, ed, au) {
  const chips = pk.sort((a, b) => (b.g.tier || 0) - (a.g.tier || 0)).map(({ g, q }) => `<span class="pvChip pvPk" data-r="${r.id}" data-g="${g.id}" title="${ed ? '끌어서 회차 탭에 놓으면 다시 담겨요' : ''}"><span class="t t${g.tier || 0}">${g.tier ? 'T' + g.tier : '—'}</span>${iconHtml(g.name)}${esc(g.name)} <b>×${q}</b><button class="pvPkX ghost" data-pv="unpark" data-r="${r.id}" data-g="${g.id}" title="방치 해제" aria-label="${esc(g.name)} 방치 해제">✕</button></span>`).join('');
  au = (au || []).sort((a, b) => (b.g.tier || 0) - (a.g.tier || 0) || b.q - a.q);
  const mt = minTierNow(), MAX = 6, all = !!UI['pvAutoAll_' + r.id], shown = all || au.length <= MAX ? au : au.slice(0, MAX - 1);
  const achips = shown.map(({ g, q }) => `<span class="pvChip pvLf pvAuto" data-r="${r.id}" data-g="${g.id}" data-q="${q}" title="${ed ? '끌어서 회차 탭에 놓으면 다시 담겨요' : '담을 등급 설정으로 자동으로 빠졌어요'}"><span class="t t${g.tier || 0}">T${g.tier}</span>${iconHtml(g.name)}${esc(g.name)} <b>×${q}</b></span>`).join('')
    + (au.length > shown.length ? `<button type="button" class="pvMore ghost sm" data-pv="autoMore" data-r="${r.id}" aria-label="자동 방치 품목 모두 보기">+${au.length - shown.length}</button>` : (all && au.length > MAX ? `<button type="button" class="pvMore ghost sm" data-pv="autoMore" data-r="${r.id}">접기</button>` : ''));
  const agrp = au.length ? `<span class="pvAutoG" title="담을 등급이 ${mt}티어 이상이라 자동으로 빠진 품목이에요. 등급을 바꾸면 돌아오고, 편집에서 회차로 끌어 넣으면 실은 것으로 셈해요."><span class="pvAutoH">T${mt - 1} 이하 자동</span>${achips}</span>` : '';
  return `<div class="pvPark" data-r="${r.id}" aria-label="방치물품"><span class="pvPkH">방치물품</span>${chips}${agrp}${chips || agrp ? '' : `<span class="pvPkE mut">${ed ? '이번 주 안 할 품목을 여기로 끌어다 놓으세요' : '없음'}</span>`}</div>`;
}
function routeCard(r, label) {
  const P = ensurePlan(r), c = cap(), ed = !!UI['pvEd_' + r.id], ST = tripStates(P);
  const n = curTrip(r, P), i = n - 1, t = P.trips[i] || { items: [] }, st = ST[i] || { rows: [], fin: false };
  const tot = tripTotals(t.items, G), owned = C().owned;
  const ow = tot.weight - c.weight, os = tot.slots - c.slots;
  let cost = 0, unk = 0, rv = 0, sale = false;
  const rows = st.rows.map(x => {
    const g = x.g, u = unitCost(g); if (!x.fin) { cost += u.s * x.q; unk += u.u; rv += rev(g, x.q); if (hasSale(g)) sale = true; }
    const short = !x.fin && g.mats.some(([m, k]) => (owned[m] || 0) < k * x.q);
    const qc = ed && !x.fin ? `<input class="n pvQ" data-pv="qty" data-r="${r.id}" data-i="${i}" data-g="${g.id}" value="${x.q}" inputmode="numeric" aria-label="${esc(g.name)} 이번 회차 수량"><span class="pvMax">/ ${qtyOf(g)}</span>` : (x.dn && !x.fin ? `${x.dn}/${x.q}` : x.q);
    return `<tr class="pvItem${x.fin ? ' fin' : ''}" data-r="${r.id}" data-i="${i}" data-g="${g.id}"><td><span class="t t${g.tier || 0}">${g.tier ? 'T' + g.tier : '—'}</span></td><td class="pvPost">${esc(g.post)}</td><td class="gnm">${iconHtml(g.name)}<span>${esc(g.name)}</span>${short ? ' <span class="rcShort" title="보유 재료가 모자라요">재료 부족</span>' : ''}</td><td class="r pvQc" title="${esc(`전체 회차 합계 ${allOf(P, g.id)} / 주간수량 ${qtyOf(g)}`)}">${qc}</td><td class="c"><button type="button" class="a2Chk${x.fin ? ' on' : ''}" data-a="${x.fin ? 'unex' : 'ex'}" data-g="${g.id}" data-n="${x.fin ? x.off : x.off + x.q}" aria-pressed="${x.fin ? 'true' : 'false'}" aria-label="${esc(g.name)} 교환 완료" title="${x.fin ? '완료 해제 · 재료 복원' : '교환 완료 · 재료 차감'}"></button>${ed && !x.fin ? `<button class="ghost sm pvDel" data-pv="del" data-r="${r.id}" data-i="${i}" data-g="${g.id}" title="이 회차에서 빼기" aria-label="${esc(g.name)} 빼기">✕</button>` : ''}</td></tr>`;
  }).join('');
  const tabs = P.trips.map((tr, j) => `<button type="button" class="rcTab${j === i ? ' on' : ''}${ST[j].fin ? ' done' : ''}" data-pv="round" data-r="${r.id}" data-n="${j + 1}" data-trip="${j}" aria-pressed="${j === i ? 'true' : 'false'}">${j + 1}회차${ST[j].fin ? ' <small>완료</small>' : ''}</button>`).join('') + (ed ? `<button type="button" class="rcTab pvNew" data-pv="addTrip" data-r="${r.id}" title="회차 추가 · 품목을 끌어다 놓아도 돼요" aria-label="회차 추가">＋</button>` : '');
  const ww = weeklyWarnings(P.trips, G), warns = [];
  if (ow > 0) warns.push(`무게 초과 +${fmt(ow)}`); if (os > 0) warns.push(`슬롯 초과 +${os}칸`);
  const pk = Object.entries(parkOf(r.id)).map(([id, q]) => ({ g: G[id], q })).filter(x => x.g);
  const AU = autoOf(r.id), au = Object.entries(AU).map(([id, q]) => ({ g: G[id], q })).filter(x => x.g);
  let edit = '';
  if (ed) {
    const inTrip = new Set(t.items.map(x => +x.goodsId));
    const unAll = unassigned(P.trips, routeGoods(r), qtyMapOf(r)), left = Object.fromEntries(unAll.map(x => [x.goodsId, x.left])), un = unAll.filter(x => !AU[+x.goodsId]);
    const cands = routeGoods(r).filter(g => !inTrip.has(g.id)).sort((a, b) => (left[b.id] ? 1 : 0) - (left[a.id] ? 1 : 0) || (b.tier || 0) - (a.tier || 0));
    const hasRec = !!P.rec[i];
    edit = `<div class="pvAdd">${P.trips.length ? (cands.length ? `<select id="pvAdd_${r.id}_${i}" aria-label="추가할 교역품">${cands.map(g => `<option value="${g.id}">T${g.tier || '—'} ${esc(g.post)} · ${esc(g.name)}${left[g.id] ? ` (남음 ${left[g.id]})` : ''}</option>`).join('')}</select><input class="n" id="pvAddQ_${r.id}_${i}" placeholder="수량" inputmode="numeric" aria-label="추가 수량"><button class="sm" data-pv="add" data-r="${r.id}" data-i="${i}">추가</button>` : '<span class="mut">추가할 품목 없음</span>') : ''}<span class="sp"></span>${t.customized && hasRec ? `<button class="sm" data-pv="reset" data-r="${r.id}" data-i="${i}">추천으로 되돌리기</button>` : ''}${P.trips.length && !hasRec ? `<button class="sm" data-pv="dropTrip" data-r="${r.id}" data-i="${i}">이 회차 삭제</button>` : ''}</div>
    ${un.length ? `<div class="pvUn"><span class="pvPkH">회차에 안 담긴 교환</span>${un.map(x => `<span class="pvChip pvLf" data-r="${r.id}" data-g="${x.goodsId}" data-q="${x.left}" title="끌어서 회차 탭이나 방치물품에 놓을 수 있어요"><span class="t t${x.tier}">${x.tier ? 'T' + x.tier : '—'}</span>${esc(x.name)} ×${x.left}</span>`).join('')}</div>` : ''}
    <p class="pvHint mut">줄을 끌어 다른 회차 탭이나 「＋」에 놓으면 옮겨지고, 같은 표 안에서는 순서가 바뀌어요. 이번 주 안 할 품목은 방치물품에 놓으세요.</p>`;
  }
  const notes = [
    stale(r) ? `<div class="pvStale">운송·추천 설정이 바뀌었어요. 편집한 회차는 그대로 두었어요. <button class="sm" data-pv="regen" data-r="${r.id}">이 루트 추천 다시 만들기</button></div>` : '',
    ww.over.length ? `<div class="pvWarn">주간 교환 한도 초과: ${ww.over.map(o => `${esc(o.name)} <b>${o.used}/${o.limit}</b>`).join(' · ')}</div>` : '',
    warns.length ? `<div class="pvWarn">${n}회차 ${warns.join(' · ')} <small>편집한 수량은 그대로 두었어요.</small></div>` : ''
  ].join('');
  const body = P.trips.length && rows ? `<table class="rt pvT"><thead><tr><th>티어</th><th>교역소</th><th>품목</th><th class="r">수량</th><th class="c">완료</th></tr></thead><tbody>${rows}</tbody></table>`
    : `<div class="rcEmpty mut">${P.trips.length ? '이 회차에 담긴 품목이 없어요.' : '이번 주 남은 교환이 없어요.'}</div>`;
  return `<article class="rcard${ed ? ' ed' : ''}" data-r="${r.id}">
  <div class="rcH"><h3>${esc(routeTitle(r))}</h3><span class="rcN">${P.trips.length}회차</span><span class="mut rcL">${esc(label)}</span><span class="sp"></span><button class="sm" data-a="detail" data-r="${r.id}" title="재료비·판매가·손익 표">상세표</button><button class="sm${ed ? ' on' : ''}" data-pv="edit" data-r="${r.id}" aria-pressed="${ed ? 'true' : 'false'}">${ed ? '편집 끝' : '편집'}</button></div>
  ${P.trips.length ? `<div class="rcTabs" role="group" aria-label="회차">${tabs}</div>` : ''}
  <div class="pvTrip rcBody" data-trip="${i}" data-r="${r.id}">${body}</div>
  <div class="esum"><span>무게 <b class="${ow > 0 ? 'neg' : ''}">${fmt(tot.weight)} / ${fmt(c.weight)}</b></span><span>슬롯 <b class="${os > 0 ? 'neg' : ''}">${tot.slots} / ${c.slots}</b></span><span>재료비 <b>${gk(cost)}</b>${unk ? '<span class="warn">+?</span>' : ''}</span>${sale ? `<span>예상 <b class="${rv - cost >= 0 ? 'pos' : 'neg'}">${rv - cost >= 0 ? '+' : ''}${gk(rv - cost)}</b></span>` : ''}</div>
  ${notes}${edit}
  <div class="rcF">${st.rows.length ? `<button class="sm${st.fin ? ' on' : ''}" data-pv="tripDone" data-r="${r.id}" data-i="${i}" title="${st.fin ? '이 회차 완료를 풀고 재료를 복원해요' : '이 회차 품목을 모두 교환 완료로 표시하고 재료를 차감해요'}">${st.fin ? '완료 취소' : '이 회차 완료'}</button>` : ''}${parkHtml(r, pk, ed, au)}</div>
</article>`;
}
function rerenderCard(rid) { const el = document.querySelector(`.rcard[data-r="${rid}"]`); if (!el) return renderDash(); const rs = scopeRoutes(), j = rs.findIndex(x => x.id === rid); el.outerHTML = routeCard(routeById(rid), rs.length < 2 ? '전체 순회' : '루트 ' + 'AB'[j]); }

/* ---- 수량 자동 나누기 안내 */
function longToast(m) { toast(m); clearTimeout(toast.h); toast.h = setTimeout(() => { const el = $('#toast'); if (el) el.style.display = 'none'; }, 3800); }
const clampMsg = (g, res) => `${g.name}: 주간수량 ${qtyOf(g)}개 중 앞 회차에 ${qtyOf(g) - res.max}개 → 이번 회차는 최대 ${res.max}개`;
function splitMsg(g, res, i) {
  const parts = [];
  if (res.clamped) parts.push(`주간수량 안에서 최대 ${res.max}개로 맞춤`);
  for (const p of res.pulled) parts.push(`${p.from + 1}회차에서 ${p.qty}개 당겨옴`);
  // 품목별로 최종 도착 회차(들어온 양 − 다시 밀려난 양)를 계산해 요약
  const net = {}, order = [];
  for (const m of res.moves) {
    if (!net[m.goodsId]) { net[m.goodsId] = {}; order.push(m.goodsId); }
    net[m.goodsId][m.to] = (net[m.goodsId][m.to] || 0) + m.qty;
    if (m.from !== i || m.goodsId !== g.id || m.bumped) net[m.goodsId][m.from] = (net[m.goodsId][m.from] || 0) - m.qty;
  }
  for (const id of order) {
    const d = Object.entries(net[id]).filter(([r, q]) => q > 0 && +r !== i).sort((x, y) => x[0] - y[0]);
    if (!d.length) continue;
    const tot = d.reduce((a, x) => a + x[1], 0), gg = G[id];
    const where = d.length === 1 ? `${+d[0][0] + 1}회차` : d.map(([r, q]) => `${+r + 1}회차 ${q}개`).join('·');
    const own = +id === g.id && res.moves.some(m => m.goodsId === g.id && m.from === i && !m.bumped);
    parts.push(own ? `남은 ${tot}개 → ${where}` : `T${gg.tier || '—'} ${gg.name} ${tot}개 → ${where}`);
  }
  return parts.join(', ');
}


/* ---- 기존 렌더 함수에 얹기: 재료 체크(접기) → 루트 박스(프리셋 · 세부 설정 · 루트 카드 · 지도·배 시간) */
renderDash = function () {
  const pv0 = $('#paste2') ? $('#paste2').value : '';
  syncCap(); renderWeek();
  const rs = scopeRoutes();
  $('#dash').className = '';
  $('#dash').innerHTML = xMats() + `<section class="bx bRoute" id="routeBox" aria-labelledby="rbT"><div class="bxH"><h2 class="bxT" id="rbT">루트 A·B · 회차별 적재</h2><span class="mut">프리셋을 고르면 회차 추천이 바뀌어요</span></div>
  ${presetsHtml()}
  <div class="rcards${rs.length < 2 ? ' one' : ''}">${rs.map((r, j) => routeCard(r, rs.length < 2 ? '전체 순회' : '루트 ' + 'AB'[j])).join('')}</div>
  ${xRouteExtra()}</section>`;
  if ($('#paste2')) $('#paste2').value = pv0;
  document.dispatchEvent(new Event('barter:dash'));
};
const curRound = (r, pl) => { const n = Math.max(1, +UI['pvRound_' + r.id] || 1); return Math.min(n, Math.max(1, pl.runs.length)); };
cardHtml = function (r) { return routeCard(r, ''); };
const _detailHtml = detailHtml;
tqRoutes = function () { return pv().scope === 'all' ? [ALLR] : D.routes.filter(x => x.id !== 'sk'); };
const withSell = (r, n, html) => { const ru = plan(r).runs[n - 1]; const sh = ru ? tqSellHtml(r.id, n, ru.L.filter(x => x.q > 0)) : ''; return sh ? html.replace('</h2>', '</h2>' + sh) : html; };
detailHtml = function (r) { const n = curRound(r, plan(r)); return withSell(r, n, detailBase(r)); };
const detailBase = function (r) {
  const n = curRound(r, plan(r));
  if (n === 1) { const k = 'flip_' + r.id, o = UI[k]; UI[k] = false; try { return _detailHtml(r); } finally { UI[k] = o; } }
  const k = 'flip_' + r.id, o = UI[k]; UI[k] = false; VIEW = { id: r.id, n };
  try { return _detailHtml(r).replace('<span class="rtag">1회차</span>', `<span class="rtag">${n}회차</span>`).replace('1회차 남은 교환 없음', `${n}회차 남은 교환 없음`); }
  finally { VIEW = null; UI[k] = o; }
};
const _renderDetail = renderDetail;
renderDetail = function () {
  if (dOpen !== 'all') return _renderDetail();
  let el = $('#dmodal'); if (!el) { el = document.createElement('div'); el.id = 'dmodal'; document.body.appendChild(el); }
  el.innerHTML = `<div class="dbk" data-a="dclose"></div><div class="dbox" role="dialog" aria-modal="true">${detailHtml(ALLR)}</div>`;
};
const _renderLayer = renderLayer;
renderLayer = function () {
  _renderLayer();
  if (!(layer && layer.t === 'settings')) return;
  const sel = document.getElementById('carrier'), c = cap(), car = PC.find(x => x.id === pv().carrierId);
  if (sel) sel.closest('label').innerHTML = `운송 <span class="mut popCar">${esc(car ? car.name : '')}${c.bonuses.length ? ' + ' + esc(c.bonuses.join(' + ')) : ''}<br>루트 박스 「세부 설정」에서 바꿔요</span>`;
  for (const id of ['cw', 'cs']) { const e = document.getElementById(id); if (e) { e.disabled = true; e.value = id === 'cw' ? c.weight : c.slots; } }
};

/* 전체 순회 카드(가상 루트)의 1⇄2회차 전환은 기존 핸들러가 D.routes에서 못 찾으므로 여기서 처리 */
window.addEventListener('click', e => {
  const b = e.target.closest('[data-a="flip"][data-r="all"]'); if (!b) return;
  e.stopImmediatePropagation(); e.stopPropagation();
  const k = 'flip_all'; UI[k] = !UI[k]; try { localStorage.setItem(UIK, JSON.stringify(UI)); } catch (x) {}
  b.closest('.flip').outerHTML = cardHtml(ALLR);
}, true);

const P_ = id => ensurePlan(routeById(id));
const int = v => Math.max(0, Math.floor(+String(v).replace(/[^\d]/g, '') || 0));
document.addEventListener('change', e => {
  const t = e.target, k = t.dataset && t.dataset.pv; if (!k) return;
  const p = pv();
  if (k === 'carrier') return mut(() => { p.carrierId = t.value; syncCap(); }, '운송: ' + (PC.find(x => x.id === t.value) || {}).name);
  if (k === 'cs' || k === 'cw') return mut(() => { p[k === 'cs' ? 'customSlots' : 'customWeight'] = int(t.value); syncCap(); });
  if (k === 'gm' || k === 'cover') return mut(() => { p[k] = t.checked; syncCap(); }, `${k === 'gm' ? '그랜마 상인' : '교역 확장 덮개'} ${t.checked ? '켬' : '끔'}`);
  if (k === 'mode') return mut(() => { p.mode = t.value; }, t.value === 'high_tier' ? '고등급 우선 추천' : t.value === 'high_then_low' ? '고등급 먼저 · 저티어 모아서' : '이동 최소화 추천');
  if (k === 'minTier') return mut(() => { p.minTier = +t.value || 0; });
  if (k === 'scope') return mut(() => { p.scope = t.value; });
  if (k === 'qty') {
    const rid = t.dataset.r, P = P_(rid), i = +t.dataset.i, gid = +t.dataset.g, g = G[gid];
    const res = setTripQty(P.trips, { trip: i, goodsId: gid, qty: int(t.value), goodsById: G, capacity: cap(), weeklyMax: qtyOf(g) });
    if (res.trips === P.trips) { if (res.clamped) longToast(clampMsg(g, res)); t.value = res.qty != null ? res.qty : t.value; return; }
    mut(() => { pv().plans[rid].trips = res.trips; }); // 한 번의 되돌리기(↶)로 전체 넘김을 취소
    return longToast(splitMsg(g, res, i) || '회차 수량 수정');
  }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pv]'); if (!b || /INPUT|SELECT|TEXTAREA/.test(b.tagName)) return;
  const k = b.dataset.pv, rid = b.dataset.r, i = +b.dataset.i;
  if (k === 'autoMore') { UI['pvAutoAll_' + rid] = !UI['pvAutoAll_' + rid]; try { localStorage.setItem(UIK, JSON.stringify(UI)); } catch (x) {} return rerenderCard(rid); }
  if (k === 'round') { UI['pvRound_' + rid] = +b.dataset.n; try { localStorage.setItem(UIK, JSON.stringify(UI)); } catch (x) {} rerenderCard(rid); if (dOpen === rid) renderDetail(); return; }
  if (k === 'edit') { UI['pvEd_' + rid] = !UI['pvEd_' + rid]; try { localStorage.setItem(UIK, JSON.stringify(UI)); } catch (x) {} return rerenderCard(rid); }
  if (k === 'pdel') { e.stopPropagation(); const x = UP.find(y => y.id === b.dataset.k); if (!x) return; return pvConfirm('', { title: `「${x.name}」 카드를 지울까요?`, ok: '지우기', danger: true }).then(y => { if (!y) return; UP = UP.filter(z => z.id !== x.id); saveUP(); renderDash(); toast('내 설정을 지웠어요'); }); }
  if (k === 'preset') {
    const x = PRESETS.find(y => y.id === b.dataset.k) || UP.find(y => y.id === b.dataset.k); if (!x) return;
    const cur = curPreset(); if (cur && cur.id === x.id) return;
    return mut(() => { const p = pv(), c = cfgOf(x.cfg); Object.assign(p, { carrierId: c.carrierId, gm: c.gm, cover: c.cover, mode: c.mode, scope: c.scope }); if (c.mode === 'high_tier') p.minTier = c.minTier; if (c.carrierId === 'custom') { p.customSlots = c.customSlots; p.customWeight = c.customWeight; } syncCap(); }, '프리셋: ' + x.name);
  }
  if (k === 'psave') {
    if (curPreset()) return longToast('지금 설정은 「' + curPreset().name + '」와 같아요. 세부 설정을 바꾼 뒤 저장해 주세요');
    if (UP.length >= UP_MAX) return longToast(`내 설정은 ${UP_MAX}개까지 저장할 수 있어요`);
    const nm = (prompt('저장할 이름', '내 설정 ' + (UP.length + 1)) || '').trim().slice(0, 20); if (!nm) return;
    UP.push({ id: 'u' + Date.now().toString(36), name: nm, cfg: cfgOf(pv()) }); saveUP(); renderDash(); return toast(`「${nm}」 저장`);
  }
  if (k === 'tripDone') {
    const P = P_(rid), st = tripStates(P)[i], c = C(); if (!st || !st.rows.length) return;
    if (st.fin) return mut(() => { for (const x of st.rows) { const cur = c.done[x.g.id] || 0, nn = Math.min(cur, x.off); if (nn < cur) { c.done[x.g.id] = nn; for (const [m, q] of x.g.mats) c.owned[m] = (c.owned[m] || 0) + q * (cur - nn); } } }, `${i + 1}회차 완료 취소 · 재료 복원`);
    return mut(() => { for (const x of st.rows) { const cur = c.done[x.g.id] || 0, tg = Math.min(qtyOf(x.g), x.off + x.q); if (tg > cur) { c.done[x.g.id] = tg; for (const [m, q] of x.g.mats) c.owned[m] = Math.max(0, (c.owned[m] || 0) - q * (tg - cur)); } } }, `${i + 1}회차 완료 · 재료 차감`);
  }
  if (k === 'del') { const P = P_(rid), g = G[+b.dataset.g], q = (P.trips[i].items.find(x => +x.goodsId === +b.dataset.g) || {}).qty || 0; mut(() => { P.trips[i] = applyTripEdit(P.trips[i], { goodsId: +b.dataset.g, qty: 0 }); }); return longToast(`${g.name} ${q}개를 ${i + 1}회차에서 뺐어요 → 「회차에 안 담긴 교환」`); }
  if (k === 'add') {
    const P = P_(rid), sel = document.getElementById(`pvAdd_${rid}_${i}`), qe = document.getElementById(`pvAddQ_${rid}_${i}`);
    if (!sel || !sel.value) return;
    const gid = +sel.value, left = (unassigned(P.trips, routeGoods(routeById(rid)), qtyMapOf(routeById(rid))).find(x => x.goodsId === gid) || {}).left;
    if (!left) return longToast(`${G[gid].name}: 주간수량 ${qtyOf(G[gid])}개를 이미 모두 회차에 담았어요`);
    const q0 = int(qe && qe.value) || left, q = Math.min(q0, left);
    mut(() => { P.trips[i] = applyTripEdit(P.trips[i], { goodsId: gid, qty: q }); });
    return longToast(q0 > left ? `${G[gid].name}: 주간수량 안에서 남은 ${left}개만 추가했어요` : `${G[gid].name} ×${q} 추가`);
  }
  if (k === 'unpark') { const P = P_(rid), gid = +b.dataset.g, res = unparkItem(P.trips, P.parked, { goodsId: gid }); if (!res.qty) return; mut(() => { pv().plans[rid].parked = res.parked; }); return longToast(`${G[gid].name} ${res.qty}개 방치 해제 → 「회차에 안 담긴 교환」`); }
  if (k === 'addTrip') { const P = P_(rid); return mut(() => { P.trips.push({ items: [], customized: true }); }, '회차 추가'); }
  if (k === 'dropTrip') {
    const P = P_(rid), go = () => mut(() => { P.trips.splice(i, 1); }, '회차 삭제');
    if (!P.trips[i].items.length) return go();
    return pvConfirm(`담긴 품목 ${P.trips[i].items.length}종은 「회차에 안 담긴 교환」으로 돌아가요.`, { title: `${i + 1}회차를 삭제할까요?`, ok: '삭제', danger: true }).then(y => { if (y && P.trips[i]) go(); });
  }
  if (k === 'reset') {
    const P = P_(rid);
    return pvConfirm('이 회차에서 편집한 내용이 사라져요.', { title: `${i + 1}회차를 추천 내용으로 되돌릴까요?`, ok: '되돌리기', danger: true }).then(y => {
      if (!y || !P.trips[i]) return;
      const fresh = freshRec(routeById(rid)).trips[i];
      mut(() => { P.trips[i] = { items: copyItems(fresh ? fresh.items : P.rec[i].items), customized: false }; }, `${i + 1}회차 추천으로 되돌림`);
    });
  }
  if (k === 'regen' || k === 'regenAll') {
    const ids = k === 'regen' ? [rid] : scopeRoutes().map(x => x.id);
    const edited = ids.some(id => (pv().plans[id] || { trips: [] }).trips.some(t => t.customized));
    const go = () => mut(() => { for (const id of ids) { const pk = (pv().plans[id] || {}).parked; delete pv().plans[id]; if (pk && pk.length) pv().plans[id] = { parked: pk, trips: [] }; } for (const id of ids) ensurePlan(routeById(id)); }, '추천을 다시 만들었어요');
    if (!edited) return go();
    return pvConfirm('현재 설정으로 추천을 다시 만들면 편집한 회차의 내용이 사라져요.', { title: '추천을 다시 만들까요?', ok: '다시 만들기', danger: true }).then(y => { if (y) go(); });
  }
});

/* ---- 확인 창 (브라우저 confirm 대신, 사이트 팝업 스타일) ---- */
let pvDlg = null;
function pvConfirm(msg, { title = '확인', ok = '확인', cancel = '취소', danger = false } = {}) {
  if (pvDlg) pvDlg.close(false);
  return new Promise(resolve => {
    const prev = document.activeElement, root = document.createElement('div');
    root.id = 'pvConfirm';
    root.innerHTML = `<div class="pvCbk"></div><div class="pvCbox${danger ? ' pvDanger' : ''}" role="alertdialog" aria-modal="true" aria-labelledby="pvCt" aria-describedby="pvCm">
<h3 id="pvCt">${esc(title)}</h3>${msg ? `<p id="pvCm">${esc(msg)}</p>` : ''}
<div class="pvCbtn"><button type="button" data-c="0">${esc(cancel)}</button><button type="button" data-c="1" class="pvCok">${esc(ok)}</button></div></div>`;
    const btns = [...root.querySelectorAll('button')];
    const close = v => {
      if (!pvDlg) return; pvDlg = null;
      document.removeEventListener('keydown', onKey, true); root.remove();
      try { prev && prev.focus && prev.focus({ preventScroll: true }); } catch (x) {}
      resolve(v);
    };
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(false); }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); close(document.activeElement === btns[0] ? false : true); }
      else if (e.key === 'Tab') {
        e.preventDefault(); e.stopImmediatePropagation();
        const j = btns.indexOf(document.activeElement); btns[(j + (e.shiftKey ? btns.length - 1 : 1)) % btns.length].focus();
      } else if (e.key === ' ') { /* 포커스된 버튼 기본 동작 */ }
      else { e.stopImmediatePropagation(); if (e.ctrlKey || e.metaKey) e.preventDefault(); } /* 창이 떠 있는 동안 되돌리기 단축키 등 차단 */
    };
    root.addEventListener('click', e => {
      e.stopPropagation();
      if (e.target.classList.contains('pvCbk')) return close(false);
      const b = e.target.closest('button[data-c]'); if (b) close(b.dataset.c === '1');
    });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(root); pvDlg = { close };
    btns[1].focus({ preventScroll: true });
  });
}

document.addEventListener('toggle', e => { if (e.target && e.target.id === 'pvCfgBox') { UI.pvCfgOpen = e.target.open; try { localStorage.setItem(UIK, JSON.stringify(UI)); } catch (x) {} } }, true);
document.addEventListener('keydown', e => { const c = e.target && e.target.closest && e.target.closest('.pCard[data-pv="preset"]'); if (c && (e.key === 'Enter' || e.key === ' ') && e.target === c) { e.preventDefault(); c.click(); } });

/* ---- 드래그로 회차 편집 (Pointer Events: 마우스·펜·터치). 마우스는 줄 어디든 바로, 터치는 길게 눌러(0.35초) 시작.
   끌 수 있는 것: 회차 줄(tr.pvItem) · 방치 칩(.pvPk) · 남은 교환 칩(.pvLf). 놓는 곳: 회차 카드 · 「＋ 회차 추가」 · 「방치물품」 */
let drag = null, suppressClick = false, ghost = null, line = null;
function dragCleanup() {
  ghost && ghost.remove(); line && line.remove(); ghost = line = null;
  document.body.classList.remove('pvDragging');
  document.querySelectorAll('.pvDrop,.pvSrc').forEach(x => x.classList.remove('pvDrop', 'pvSrc'));
}
function startDrag(x, y) {
  drag.active = true; suppressClick = true;
  document.body.classList.add('pvDragging'); drag.row.classList.add('pvSrc');
  ghost = document.createElement('div'); ghost.className = 'pvGhost';
  const q = drag.row.querySelector('input.pvQ'), nm = drag.row.querySelector('.gnm'), g = G[drag.g];
  ghost.innerHTML = drag.kind === 'row' ? `${nm ? nm.innerHTML : ''} <b>×${q ? esc(q.value) : ''}</b>` : `${g ? iconHtml(g.name) + esc(g.name) : ''} <b>×${drag.q}</b>`;
  line = document.createElement('div'); line.className = 'pvLine'; line.style.display = 'none';
  document.body.append(ghost, line); moveDrag(x, y);
}
function moveDrag(x, y) {
  ghost.style.transform = `translate(${x + 14}px,${y + 10}px)`;
  document.querySelectorAll('.pvDrop').forEach(e => e.classList.remove('pvDrop'));
  const el = document.elementFromPoint(x, y);
  const tab = el && el.closest('.rcTab[data-trip]'), card = el && el.closest('.pvTrip[data-trip]'), nb = el && el.closest('.pvNew'), pk = el && el.closest('.pvPark');
  drag.to = null; drag.idx = null; line.style.display = 'none';
  if (tab && tab.dataset.r === drag.r) { tab.classList.add('pvDrop'); drag.to = +tab.dataset.trip; drag.idx = null; }
  else if (card && card.dataset.r === drag.r) {
    card.classList.add('pvDrop'); drag.to = +card.dataset.trip;
    const rows = [...card.querySelectorAll('tr.pvItem')];
    let idx = rows.filter(rw => { const b = rw.getBoundingClientRect(); return b.top + b.height / 2 < y; }).length;
    drag.idx = idx;
    const tb = card.querySelector('table.pvT');
    if (rows.length && tb) {
      const tr = tb.getBoundingClientRect(), ref = idx < rows.length ? rows[idx].getBoundingClientRect().top : rows[rows.length - 1].getBoundingClientRect().bottom;
      Object.assign(line.style, { display: 'block', left: tr.left + 'px', width: tr.width + 'px', top: (ref - 1) + 'px' });
    }
  } else if (nb && nb.dataset.r === drag.r) { nb.classList.add('pvDrop'); drag.to = 'new'; }
  else if (pk && pk.dataset.r === drag.r && drag.kind !== 'park') { pk.classList.add('pvDrop'); drag.to = 'park'; }
  if (y < 90) scrollBy(0, -14); else if (y > innerHeight - 40) scrollBy(0, 14);
}
function finishDrag(ok) {
  const d = drag; drag = null; dragCleanup();
  if (!ok || !d || !d.active || d.to == null) return;
  const P = P_(d.r), to = d.to === 'new' ? P.trips.length : d.to;
  const nm0 = (G[d.g] || {}).name || '';
  if (d.to === 'park') {
    if (d.kind === 'left') { const res = parkLeft(P.parked, { goodsId: d.g, qty: d.q }); if (!res.qty) return; return mut(() => { pv().plans[d.r].parked = res.parked; }, `${nm0} ${res.qty}개 → 방치물품`); }
    if (d.row.classList.contains('fin')) return longToast(`${nm0}: 이미 교환을 끝낸 줄은 방치할 수 없어요`);
    const res = parkItem(P.trips, P.parked, { from: d.i, goodsId: d.g }); if (!res.qty) return;
    return mut(() => { pv().plans[d.r].trips = res.trips; pv().plans[d.r].parked = res.parked; }, `${nm0} ${res.qty}개 → 방치물품 · 재료 체크에서도 빠졌어요`);
  }
  if (d.kind === 'park') {
    const res = unparkItem(P.trips, P.parked, { goodsId: d.g, to, index: d.idx }); if (!res.qty) return;
    return mut(() => { pv().plans[d.r].trips = res.trips; pv().plans[d.r].parked = res.parked; }, `${nm0} ${res.qty}개 방치 해제 → ${to + 1}회차`);
  }
  if (d.kind === 'left') { const nt = placeLeft(P.trips, { goodsId: d.g, qty: d.q, to, index: d.idx }); if (nt === P.trips) return; return mut(() => { pv().plans[d.r].trips = nt; }, `${nm0} ×${d.q} → ${to + 1}회차`); }
  const merge = to !== d.i && P.trips[to] && P.trips[to].items.some(x => +x.goodsId === d.g);
  const nt = moveItem(P.trips, { from: d.i, goodsId: d.g, to, index: d.idx });
  if (nt === P.trips) return;
  const nm = (G[d.g] || {}).name || '';
  mut(() => { pv().plans[d.r].trips = nt; }, to === d.i ? `${nm} 순서 바꿈` : `${nm} → ${to + 1}회차${merge ? ' (같은 품목 수량 합침)' : ''}`);
}
document.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const row = e.target.closest && e.target.closest('tr.pvItem,.pvPk,.pvLf'); if (!row || !row.closest('.rcard.ed')) return;
  if (e.target.closest('input,button,select,a,textarea')) return;
  const kind = row.matches('tr.pvItem') ? 'row' : row.matches('.pvPk') ? 'park' : 'left';
  const q = kind === 'park' ? (parkOf(row.dataset.r)[+row.dataset.g] || 0) : +row.dataset.q || 0;
  drag = { row, kind, q, r: row.dataset.r, i: kind === 'row' ? +row.dataset.i : -1, g: +row.dataset.g, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, id: e.pointerId, active: false, ready: e.pointerType !== 'touch', timer: null };
  if (e.pointerType === 'mouse') e.preventDefault(); // 글자 선택 방지
  if (!drag.ready) drag.timer = setTimeout(() => { if (drag && !drag.active) { drag.ready = true; startDrag(drag.lx, drag.ly); } }, 350);
});
window.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  drag.lx = e.clientX; drag.ly = e.clientY;
  if (!drag.active) {
    const dd = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
    if (!drag.ready) { if (dd > 10) { clearTimeout(drag.timer); drag = null; } return; } // 터치 스크롤로 판단
    if (dd < 6) return;
    startDrag(e.clientX, e.clientY);
  }
  e.preventDefault(); moveDrag(e.clientX, e.clientY);
}, { passive: false });
window.addEventListener('pointerup', e => { if (!drag || e.pointerId !== drag.id) return; clearTimeout(drag.timer); if (drag.active) { finishDrag(true); setTimeout(() => { suppressClick = false; }, 0); } else drag = null; });
window.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) { clearTimeout(drag.timer); finishDrag(false); } });
document.addEventListener('touchmove', e => { if (drag && drag.active) e.preventDefault(); }, { passive: false });
window.addEventListener('click', e => { if (suppressClick) { suppressClick = false; e.stopPropagation(); e.preventDefault(); } }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && drag) { clearTimeout(drag.timer); finishDrag(false); } });

syncCap(); save(); render();

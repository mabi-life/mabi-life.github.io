/* 물교: 맨 위 붙여넣기 칸 하나로 인벤/시세창을 자동 구분. 이미지 분석은 브라우저 안에서만 하고 어디에도 보내지 않음 */
const $ = s => document.querySelector(s);
const host = $('#tqHost');
const tqImg = tqOpen(host);
host.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('tqMore')) TQOPEN = e.target.open; }, true);

function refreshTq() {
  const b = $('#tqBody'); if (!b) return;
  const a = document.activeElement;
  if (a && host.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) return;
  b.innerHTML = tqBody();
}
document.addEventListener('barter:dash', refreshTq);

/* 판별: 시세창은 오른쪽 숫자 열(흰 글자+검은 테두리 4~5자리)이 여러 줄 나옴. 인벤은 수량이 1~3자리라 거의 안 나옴 */
async function detect(fl) {
  let best = 0;
  for (const f of [1, 0.5, 2 / 3, 1.5, 2]) {
    let I; try { I = await tqImgData(fl, f); } catch (e) { break; }
    if (I.W * I.H > 16e6) continue;
    const n = tqDigits(I.A, I.W, I.H).filter(r => r.price).length;
    if (n > best) best = n;
    if (best >= 8) break;
  }
  return best;
}
let last = null, forceNext = null;
const st = $('#rzSt');
const say = (h) => { st.innerHTML = h; };
async function handle(fl, force) {
  if (!fl || (fl.type && !fl.type.startsWith('image/'))) return;
  last = fl; delete st.dataset.kind;
  let kind = force, n = null;
  if (!kind) { say('<span class="mut">캡처 종류 확인 중…</span>'); n = await detect(fl); kind = n >= 6 ? 'tq' : 'inv'; }
  st.dataset.kind = kind; st.dataset.rows = n == null ? '' : String(n);
  if (kind === 'tq') {
    say('<b>' + (force ? '시세창으로 읽을게요' : '시세창으로 인식했어요') + '</b> <span class="mut">· 아래에서 품목과 숫자를 확인하고 담아 주세요. 인벤이면 「인벤 읽기」를 눌러 주세요.</span>');
    tqImg(fl);
  } else {
    say('<b>' + (force ? '인벤으로 읽을게요' : '인벤으로 인식했어요') + '</b> <span class="mut">· 재고 체크 창에서 확인하고 적용하면 재료 체크에 반영돼요. 시세창이면 「시세 읽기」를 눌러 주세요.</span>');
    const f = invOpen(); f(fl);
  }
}
document.addEventListener('barter:inv', e => {
  const n = e.detail && e.detail.n || 0;
  st.dataset.kind = 'inv';
  say(`<b>인벤으로 인식했어요</b> <span class="mut">· 재료 ${n}종을 읽었어요 · 아래 재료 체크에 반영했어요</span> <button type="button" class="sm" id="rzGoMats">재료 체크 보기 ↓</button>`);
  setMatFold(false);
});
st.addEventListener('click', e => { if (e.target.id === 'rzGoMats') { const m = $('#x-mats'); if (m) m.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
document.addEventListener('paste', e => {
  if (e.defaultPrevented) return;
  const ip = $('#invPop'); if (ip && ip.childElementCount) return;
  const it = [...(e.clipboardData?.items || [])].find(x => x.type.startsWith('image/'));
  if (!it) return;
  e.preventDefault(); handle(it.getAsFile());
});
const drop = $('#rzDrop'), file = $('#rzFile');
drop.addEventListener('click', e => { if (e.target === file || e.target.closest('button')) return; forceNext = null; file.click(); });
drop.addEventListener('keydown', e => { if (e.target !== drop) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); forceNext = null; file.click(); } });
file.addEventListener('change', () => { const f = file.files[0]; file.value = ''; handle(f, forceNext); forceNext = null; });
['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(t => drop.addEventListener(t, () => drop.classList.remove('over')));
drop.addEventListener('drop', e => { e.preventDefault(); const f = [...(e.dataTransfer?.files || [])].find(x => x.type.startsWith('image/')); if (f) handle(f); });
const force = k => { if (last) handle(last, k); else { forceNext = k; file.click(); } };
$('#rzInv').onclick = () => force('inv');
$('#rzTq').onclick = () => force('tq');

/* 재료 체크를 지나 내려가면 헤더 아래 얇은 띠로 부족 재료 요약 */
const bar = $('#matsBar');
function hdrH() { const k = document.querySelector('.kitBar'); if (!k) return 0; const cs = getComputedStyle(k); return /sticky|fixed/.test(cs.position) ? Math.max(0, k.getBoundingClientRect().bottom) : 0; }
function tickBar() {
  const m = $('#x-mats'); if (!m || !bar) return;
  const r = m.getBoundingClientRect(), top = hdrH();
  const show = r.bottom < top + 8 && +bar.dataset.n > 0;
  bar.style.top = top + 'px';
  bar.classList.toggle('on', show); bar.setAttribute('aria-hidden', show ? 'false' : 'true');
}
addEventListener('scroll', tickBar, { passive: true }); addEventListener('resize', tickBar);
bar.addEventListener('click', () => { const m = $('#x-mats'); if (m) m.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
updMatsBar(); tickBar();
window.__renew = { handle, detect, get last() { return last; } };

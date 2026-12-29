/* 물교 리뉴얼 미리보기: 박스 묶기 + 붙여넣기 칸 하나(인벤/시세창 자동 판별). 데이터는 어디에도 보내지 않음 */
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
function boxify() {
  const d = $('#dash'); if (!d || d.querySelector(':scope > .rRoute')) return;
  const mats = d.querySelector(':scope > #x-mats');
  const box = document.createElement('section');
  box.className = 'rbox rRoute';
  box.innerHTML = '<h2 class="rTitle">루트 A·B 회차별 적재</h2>';
  [...d.children].forEach(c => { if (c !== mats) box.appendChild(c); });
  d.insertBefore(box, mats || null);
  d.querySelectorAll('[data-a="tq"]').forEach(b => { b.textContent = '어디에 팔까 ↑'; b.title = '맨 위 어디에 팔까 칸으로 이동'; });
}
const rd0 = renderDash;
renderDash = function () { const r = rd0.apply(this, arguments); boxify(); refreshTq(); return r; };
boxify();

// 옛 「어디에 팔까」 팝업 버튼 → 위쪽 박스로 이동
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-a="tq"]');
  if (!b) return;
  e.stopImmediatePropagation(); e.preventDefault();
  $('#sellBox').scrollIntoView({ behavior: 'smooth', block: 'start' });
}, true);

// 판별: 시세창은 오른쪽 숫자 열(흰 글자+검은 테두리 4~5자리)이 10줄 넘게 나옴. 인벤은 수량이 1~3자리라 거의 안 나옴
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
async function handle(fl, force) {
  if (!fl || (fl.type && !fl.type.startsWith('image/'))) return;
  last = fl; delete st.dataset.kind;
  let kind = force, n = null;
  if (!kind) { st.textContent = '캡처 종류 확인 중…'; n = await detect(fl); kind = n >= 6 ? 'tq' : 'inv'; }
  st.dataset.kind = kind; st.dataset.rows = n == null ? '' : String(n);
  if (kind === 'tq') {
    st.innerHTML = '<b>' + (force ? '시세창으로 읽을게요' : '시세창으로 인식했어요') + '</b> <span class="mut">아래에서 품목·숫자를 확인하고 담아 주세요. 인벤이면 「인벤 읽기」를 눌러 주세요.</span>';
    tqImg(fl);
  } else {
    st.innerHTML = '<b>' + (force ? '인벤으로 읽을게요' : '인벤으로 인식했어요') + '</b> <span class="mut">재고 체크 창에서 확인 후 적용해 주세요. 시세창이면 「시세 읽기」를 눌러 주세요.</span>';
    const f = invOpen(); f(fl);
  }
}
document.addEventListener('paste', e => {
  if (e.defaultPrevented) return;
  const ip = $('#invPop'); if (ip && ip.childElementCount) return;
  const it = [...(e.clipboardData?.items || [])].find(x => x.type.startsWith('image/'));
  if (!it) return;
  e.preventDefault(); handle(it.getAsFile());
});
const drop = $('#rzDrop'), file = $('#rzFile');
drop.addEventListener('click', e => { if (e.target !== file) { forceNext = null; file.click(); } });
drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); forceNext = null; file.click(); } });
file.addEventListener('change', () => { const f = file.files[0]; file.value = ''; handle(f, forceNext); forceNext = null; });
['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(t => drop.addEventListener(t, () => drop.classList.remove('over')));
drop.addEventListener('drop', e => { e.preventDefault(); const f = [...(e.dataTransfer?.files || [])].find(x => x.type.startsWith('image/')); if (f) handle(f); });
const force = k => { if (last) handle(last, k); else { forceNext = k; file.click(); } };
$('#rzInv').onclick = () => force('inv');
$('#rzTq').onclick = () => force('tq');
window.__renew = { handle, detect, get last() { return last; } };

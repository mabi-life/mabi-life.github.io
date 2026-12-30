/* GA4 보조 스크립트
 * 1) 내 접속 제외: ?notrack=1 로 접속하면 이 브라우저에 플래그를 저장하고 GA를 끈다. ?notrack=0 이면 해제.
 *    (gtag('config') 호출보다 먼저 실행돼야 해서 head의 gtag 스니펫 바로 앞에서 로드한다.)
 * 2) 도구 사용 이벤트: 도구 페이지에서 실제로 쓴 행동만 tool_use 이벤트로 보낸다.
 *    파라미터는 tool(도구 slug), action(행동), target(고정 문자열, 선택)뿐이다. 입력값·개인정보는 보내지 않는다.
 *    같은 tool+action(+target)은 탭 세션당 한 번만 보낸다. */
(function (w, d) {
  'use strict';
  var FLAG = 'mabi_notrack', SEEN = 'mabi_ga_seen', MID = 'G-SJP2KJK2XP';
  try {
    var gs = d.querySelector('script[src*="googletagmanager.com/gtag/js"]');
    var gm = gs && gs.src.match(/[?&]id=(G-[A-Z0-9]+)/);
    if (gm) MID = gm[1];
  } catch (e) {}

  /* ---- 1) 내 접속 제외 ---- */
  var toastMsg = '';
  try {
    var u = new URL(location.href), q = u.searchParams.get('notrack');
    if (q === '1' || q === '0') {
      if (q === '1') { localStorage.setItem(FLAG, '1'); toastMsg = '이 브라우저는 방문 집계에서 제외돼요'; }
      else { localStorage.removeItem(FLAG); toastMsg = '이 브라우저도 방문 집계에 포함돼요'; }
      u.searchParams.delete('notrack');
      history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    }
  } catch (e) {}
  var off = false;
  try { off = localStorage.getItem(FLAG) === '1'; } catch (e) {}
  /* 운영 주소가 아니면(리뉴얼 미리보기·로컬 등) GA를 끔. 운영에서는 그대로라 바꿔치기 때 수정 불필요 */
  var prodHost = /^(www\.)?mabi-life\.com$/.test(location.hostname);
  if (!prodHost) off = true;
  if (off) w['ga-disable-' + MID] = true;

  if (toastMsg) {
    var showToast = function () {
      var t = d.createElement('div');
      t.textContent = toastMsg;
      t.setAttribute('role', 'status');
      t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;background:#241d45;color:#f3e7b3;border:1px solid #f7d98b;border-radius:10px;padding:10px 16px;font:600 14px/1.4 sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.4)';
      d.body.appendChild(t);
      setTimeout(function () { t.remove(); }, 3000);
    };
    if (d.body) showToast(); else d.addEventListener('DOMContentLoaded', showToast);
  }

  /* ---- 2) 도구 사용 이벤트 ---- */
  var seen = {};
  try { seen = JSON.parse(sessionStorage.getItem(SEEN)) || {}; } catch (e) {}
  function gt() { (w.dataLayer = w.dataLayer || []).push(arguments); }
  function send(tool, action, target) {
    if (w['ga-disable-' + MID]) return;
    var k = tool + ':' + action + (target ? ':' + target : '');
    if (seen[k]) return;
    seen[k] = 1;
    try { sessionStorage.setItem(SEEN, JSON.stringify(seen)); } catch (e) {}
    var p = { tool: tool, action: action };
    if (target) p.target = target;
    try { (typeof w.gtag === 'function' ? w.gtag : gt)('event', 'tool_use', p); } catch (e) {}
  }
  /* 도구 코드에서 직접 부를 때: window.mabiToolUse('horn','copy') */
  w.mabiToolUse = function (tool, action, target) { send(String(tool), String(action), target ? String(target) : ''); };

  /* 규칙: [이벤트, 선택자, action, target(선택)]. 선택자가 null이면 이미지 붙여넣기. */
  var RULES = {
    alba: [
      ['click', '[data-done]', 'check'],
      ['click', '[data-fav]', 'favorite'],
      ['click', '#bCombo', 'calc'],
      ['click', '#bPrice,#bFetch', 'price'],
      ['click', '[data-gk]', 'grade'],
      ['click', '#bRShare', 'share'],
      ['click', '#bRImp', 'import'],
      ['change', '#fImp', 'import'],
      ['click', '#bExp', 'export']
    ],
    bunbae: [
      ['input', '#price,#n', 'calc'],
      ['click', '[data-add],[data-n],[data-rate]', 'calc'],
      ['click', '#cpyPer', 'copy'],
      ['click', '#capBtn', 'capture'],
      ['click', '#saveBtn,#doneBtn,[data-fin]', 'save'],
      ['click', '[data-sh],#zShare,#zShareImg', 'share'],
      ['click', '#sImport', 'import'],
      ['click', '#refresh', 'price'],
      ['change', '#file', 'import_ocr'],
      ['paste', null, 'import_ocr']
    ],
    barter: [
      ['click', '[data-a=dot],[data-a=inc],[data-a=dec],[data-a=ex],[data-a=unex]', 'check'],
      ['click', '[data-a=rtab]', 'route'],
      ['change', '#route', 'route'],
      ['change', '[data-a=qty],[data-a=rq],[data-a=sale],[data-pv=carrier],[data-pv=cs],[data-pv=cw],[data-pv=gm],[data-pv=cover],#carrier,#cw,#cs,#drate', 'calc'],
      ['change', '[data-pv=mode],[data-pv=minTier],[data-pv=scope],[data-pv=qty]', 'plan'],
      ['click', '[data-pv=regen],[data-pv=regenAll],[data-pv=add],[data-pv=del],[data-pv=addTrip],[data-pv=dropTrip],[data-pv=unpark],[data-pv=reset]', 'plan'],
      ['click', '[data-a=pasteSet],[data-a=pasteAdd],[data-a=mchk],[data-a=ofill],[data-a=op],[data-a=om]', 'materials'],
      ['change', '[data-a=own]', 'materials'],
      ['click', '#priceBtn', 'price'],
      ['click', '#expBtn', 'export'],
      ['change', '#impFile', 'import'],
      ['change', '#invFile,#tqFile', 'import_ocr'],
      ['paste', null, 'import_ocr']
    ],
    craft: [
      ['click', '.craftAct button:not(.undo)', 'craft'],
      ['change', '#goalNav,#goalSoul,#goalDusk,#goalSel,select[data-series]', 'goal'],
      ['click', '#addGoalBtn', 'goal'],
      ['click', '#setPickOk', 'load_set'],
      ['change', '#goalQty', 'calc'],
      ['change', 'input[data-n]', 'stock'],
      ['input', '#own,#paste,#beadOv', 'coin_calc']
    ],
    dungeon: [
      ['click', '[data-act=slot],[data-act=useCarry],[data-act=unCarry],[data-act=rowClear]', 'record'],
      ['submit', 'form:has(#fName)', 'char_save'],
      ['click', '[data-act=wealthEdit]', 'wealth'],
      ['click', '[data-act=feed]', 'price'],
      ['click', '[data-act=export]', 'export'],
      ['click', '[data-act=import],[data-act=importMain]', 'import']
    ],
    auction: [
      ['click', '#tR', 'tab', 'relic'],
      ['click', '#tE', 'tab', 'enchant'],
      ['click', '#tC', 'tab', 'echo'],
      ['click', '#tT', 'tab', 'totem'],
      ['input', '#eq,#cq,#tq', 'search'],
      ['click', '#chips .chip,#pE button,#pC button,#pT button,#fE button,#fC button,#fT button', 'filter'],
      ['change', '#has,#pE select,#pE input[type=checkbox],#pC select,#pC input[type=checkbox],#pT select,#pT input[type=checkbox],#fE select,#fE input[type=checkbox],#fC select,#fC input[type=checkbox],#fT select,#fT input[type=checkbox]', 'filter'],
      ['click', 'tr.r,#list .lv button', 'detail'],
      ['click', '.hotCard', 'hotdeal']
    ],
    horn: [
      ['click', '#hSrv button,#hCat button', 'filter'],
      ['input', '#hQ', 'search'],
      ['click', '#hList .nm', 'copy']
    ],
    schedule: [
      ['submit', '#scForm', 'save'],
      ['click', '#scExport', 'export'],
      ['change', '#scImport', 'import'],
      ['change', '#scNoti', 'notify']
    ],
    recipe: [
      ['input', '#q', 'search'],
      ['click', '#tiles button[data-id]', 'view'],
      ['mousedown', '#ac button[data-i]', 'view'],
      ['click', '#stage [data-href]', 'view'],
      ['click', '#methods button', 'filter']
    ]
  };

  var tool = (location.pathname.split('/')[1] || '').toLowerCase();
  var rules = RULES[tool];
  if (!rules) return;
  var types = {};
  rules.forEach(function (r) { (types[r[0]] = types[r[0]] || []).push(r); });

  Object.keys(types).forEach(function (type) {
    d.addEventListener(type, function (e) {
      if (e.isTrusted === false) return;               // 코드가 대신 낸 이벤트는 제외
      var list = types[type], t = e.target;
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        if (r[1] === null) {                             // 이미지 붙여넣기
          var items = (e.clipboardData && e.clipboardData.items) || [];
          for (var j = 0; j < items.length; j++) {
            if (items[j].type && items[j].type.indexOf('image') === 0) { send(tool, r[2], r[3]); break; }
          }
          continue;
        }
        var el = t && t.closest ? t.closest(r[1]) : null;
        if (el && !el.disabled) send(tool, r[2], r[3]);
      }
    }, true);
  });
})(window, document);

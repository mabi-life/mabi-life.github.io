/* mabi-life A2 도구형 공통 동작 v1: 「사용법」 → 자주 묻는 질문 펼치기, 모바일 「전체 열 보기」, 패널 표시 따라가기 */
(function(){
var KEY="mabi-a2-allcols.v1";
function rd(){try{return JSON.parse(localStorage.getItem(KEY)||"{}")||{}}catch(e){return {}}}
function wr(o){try{localStorage.setItem(KEY,JSON.stringify(o))}catch(e){}}
function openFaq(){var d=document.getElementById("faqBox");if(!d)return;d.open=true;var s=document.getElementById("faq")||d;s.scrollIntoView({block:"start",behavior:"smooth"})}
function fade(sc){var end=sc.scrollLeft+sc.clientWidth>=sc.scrollWidth-2;sc.classList.toggle("end",end)}
function cols(){var st=rd();document.querySelectorAll(".a2Cols[data-a2-cols]").forEach(function(box){
  var k=box.getAttribute("data-a2-cols"),btn=box.querySelector(".a2ColsBtn"),sc=box.querySelector(".a2Scroll");
  function set(on){box.classList.toggle("all",on);if(btn){btn.setAttribute("aria-pressed",on?"true":"false");var t=btn.querySelector(".a2-tg");if(t)t.classList.toggle("on",on)}if(sc){sc.scrollLeft=0;fade(sc)}}
  set(!!st[k]);
  box._a2set=set;if(btn)btn.addEventListener("click",function(){var o=rd(),on=!box.classList.contains("all");if(on)o[k]=1;else delete o[k];wr(o);document.querySelectorAll('.a2Cols[data-a2-cols="'+k+'"]').forEach(function(x){if(x._a2set)x._a2set(on)})});
  if(sc){sc.addEventListener("scroll",function(){fade(sc)},{passive:true});if(window.ResizeObserver)new ResizeObserver(function(){fade(sc)}).observe(sc)}
})}
function mirror(){document.querySelectorAll("[data-a2-mirror]").forEach(function(el){
  var src=document.getElementById(el.getAttribute("data-a2-mirror"));if(!src)return;
  var f=function(){el.hidden=src.hidden};f();new MutationObserver(f).observe(src,{attributes:true,attributeFilter:["hidden"]})
})}
/* 알바 모바일(≤800px): 「보고 가능 · 곧 보고」 타임라인(#rail)을 한 줄 요약 버튼으로 접음. 기본 접힘, 상태는 mabi-a2-alba-fold.v1에 저장. PC는 버튼 숨김·항상 펼침 */
var FOLD_KEY="mabi-a2-alba-fold.v1";
function albaRailFold(){
  var rail=document.getElementById("rail");if(!rail||!document.body.classList.contains("a2t-alba"))return;
  return;/*step4c: 보고 가능 띠가 ★ 즐겨찾기만 짧게 보여 주므로 모바일 접기 버튼은 쓰지 않음*/
  var mq=window.matchMedia("(max-width:800px)");
  var open=false;try{open=localStorage.getItem(FOLD_KEY)==="open"}catch(e){}
  var btn=document.createElement("button");btn.type="button";btn.className="a2RailBtn a2-plain";btn.setAttribute("aria-controls","rail");
  btn.innerHTML='<span class="a2RailTx"></span><span class="a2RailAr" aria-hidden="true">▾</span>';
  function counts(){
    var ok=0,soon=0;
    rail.querySelectorAll(".bl").forEach(function(b){var m=(b.querySelector(".cap")||{}).textContent||"";var n=parseInt((m.split("·")[1]||"").trim(),10)||0;if(b.classList.contains("ok"))ok+=n;else if(b.classList.contains("soon"))soon+=n});
    var t=btn.querySelector(".a2RailTx"),h="보고 가능 <b>"+ok+"</b> · 곧 보고 <b>"+soon+"</b>";
    if(t.innerHTML!==h)t.innerHTML=h;
  }
  function place(){if(rail.firstChild!==btn)rail.insertBefore(btn,rail.firstChild)}
  function apply(){var mob=mq.matches;rail.classList.toggle("a2RailFold",mob&&!open);rail.classList.toggle("a2RailOpen",mob&&open);btn.setAttribute("aria-expanded",mob?(open?"true":"false"):"true");place();counts()}
  btn.addEventListener("click",function(){open=!open;try{localStorage.setItem(FOLD_KEY,open?"open":"closed")}catch(e){}apply()});
  new MutationObserver(function(){place();counts()}).observe(rail,{childList:true});
  if(mq.addEventListener)mq.addEventListener("change",apply);else if(mq.addListener)mq.addListener(apply);
  apply();
}
function go(){
  document.querySelectorAll("[data-a2-help]").forEach(function(b){b.addEventListener("click",openFaq)});
  if(location.hash==="#faq"||location.hash==="#guide")openFaq();
  cols();mirror();albaRailFold();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",go);else go();
})();

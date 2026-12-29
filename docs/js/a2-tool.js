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
function go(){
  document.querySelectorAll("[data-a2-help]").forEach(function(b){b.addEventListener("click",openFaq)});
  if(location.hash==="#faq"||location.hash==="#guide")openFaq();
  cols();mirror();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",go);else go();
})();

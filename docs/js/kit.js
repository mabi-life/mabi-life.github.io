(function(){var C={"홈":"#f7d98b","알바":"#d98bb8","물교":"#c8b46a","던전":"#e0a458","스케줄":"#5fc9b9","분배":"#6fb7ff","제작":"#7cc49a","레시피":"#e07a5f","경매장":"#9a8cf0","뿔피리":"#e8b86a","가이드":"#e6a3c8"},
I={"홈":"<svg class=\"a2ic\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M3.5 11 12 4l8.5 7\"/><path d=\"M5.5 9.5V20h13V9.5\"/><rect x=\"10\" y=\"14\" width=\"4\" height=\"6\" rx=\".6\"/></svg>",
"알바":"<svg class=\"a2ic\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"5\" y=\"4.5\" width=\"14\" height=\"16.5\" rx=\"2\"/><path d=\"M8.5 11h7M8.5 14.5h7M8.5 18h4\"/><circle cx=\"12\" cy=\"4.6\" r=\"2\"/></svg>",
"물교":"<svg class=\"a2ic\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"3\" y=\"8.5\" width=\"12\" height=\"6.5\" rx=\"1\"/><path d=\"M15 11.75h5.5\"/><circle cx=\"6.5\" cy=\"18\" r=\"2\"/><circle cx=\"12\" cy=\"18\" r=\"2\"/><rect x=\"5.5\" y=\"3.5\" width=\"6\" height=\"5\" rx=\".6\"/></svg>",
"던전":"<svg class=\"a2ic\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M5 21V11a7 7 0 0 1 14 0v10\"/><path d=\"M3 21h18\"/><circle cx=\"12\" cy=\"12.6\" r=\"2\"/><path d=\"M12 14.8v3.2\" style=\"stroke:var(--ia,currentColor)\"/></svg>",
"스케줄":"<svg class=\"a2ic\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"3.5\" y=\"5\" width=\"17\" height=\"15.5\" rx=\"2\"/><path d=\"M3.5 10h17M8 3v4M16 3v4\"/><rect x=\"7\" y=\"13\" width=\"3.8\" height=\"3.8\" rx=\".6\"/></svg>",
"분배":"<svg class=\"a2ic\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><circle cx=\"12\" cy=\"7\" r=\"3.5\"/><path d=\"M12 5.6v2.8M12 10.5v3L6.9 17M12 13.5 17.1 17\"/><circle cx=\"5.5\" cy=\"18.5\" r=\"2.3\"/><circle cx=\"18.5\" cy=\"18.5\" r=\"2.3\"/></svg>",
"제작":"<svg class=\"a2ic\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M3 8h14l4 1.2c-.8 1.6-2.6 2.3-5.5 2.3V13c0 1-.6 1.7-1.5 2l2 3.5H8l2-3.5c-.9-.3-1.5-1-1.5-2v-1.5H6.5C4.3 11.5 3 10.2 3 8z\"/><path d=\"M11 2.5v2.4M14.6 3.2l-1.3 1.9M7.4 3.2l1.3 1.9\" style=\"stroke:var(--ia,currentColor)\"/></svg>",
"레시피":"<svg class=\"a2ic\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M2.5 10.5h19\"/><path d=\"M5 10.5h14V16a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z\"/><path d=\"M9 3.2c-.9.9.9 1.9 0 2.9M12 3.2c-.9.9.9 1.9 0 2.9M15 3.2c-.9.9.9 1.9 0 2.9\" style=\"stroke:var(--ia,currentColor)\"/></svg>",
"경매장":"<svg class=\"a2ic\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"9\" y=\"5.2\" width=\"10\" height=\"4.6\" rx=\"1\" transform=\"rotate(45 14 7.5)\"/><path d=\"M12 9.5 4.2 17.3\"/><circle cx=\"17.5\" cy=\"17.5\" r=\"3.2\"/></svg>",
"뿔피리":"<svg class=\"a2ic\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M4.5 11c5 0 8.5-2 12.5-5.5h1.5v13H17c-4-3.5-7.5-5.5-12.5-5.5z\"/><path d=\"M2.8 10.2v3.6\"/><path d=\"M20.8 9.6a3.4 3.4 0 0 1 0 4.8\" style=\"stroke:var(--ia,currentColor)\"/></svg>",
"가이드":"<svg class=\"a2ic\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5c-3.5-.5-6.5 0-8.5 1.5z\"/><path d=\"M12 6.5V20\"/><path d=\"M15 5.4V11l1.75-1.3L18.5 11V5.2z\"/></svg>"},
P={"/":["홈","00",""],"/alba/":["알바","01"],"/barter/":["물교","02"],"/dungeon/":["던전","03","캐릭터별 던전 보상·전재산 기록"],"/schedule/":["스케줄","03b","파티 약속·고정 일정 체크"],"/bunbae/":["분배","04"],"/craft/":["제작","05"],"/recipe/":["레시피","05b","요리 이름과 재료 비율을 찾아 봐요"],"/auction/":["경매장","06"],"/horn/":["뿔피리","07"],"/guide/":["가이드","08"],"/guide/craft/":["가이드","08"],"/guide/alba/":["가이드","08"],"/guide/barter/":["가이드","08"],"/guide/dungeon/":["가이드","08"],"/guide/schedule/":["가이드","08"],"/guide/bunbae/":["가이드","08"],"/guide/auction/":["가이드","08"],"/guide/horn/":["가이드","08"]};

/* 도구별 블로그 사용기 주소. 값을 채우면 사용법 안내 끝에 링크가 보여요. 비우면 숨깁니다. */
var TOOL_BLOG={
  alba:"",
  barter:"https://blog.naver.com/forgetwulf/224479329911",
  dungeon:"",
  schedule:"",
  bunbae:"",
  craft:"",
  recipe:"",
  auction:"",
  horn:""
};
var TOOL_BLOG_LABEL="이 도구로 직접 해 본 이야기는 블로그에 있어요 →";
function applyToolBlog(path){
  var m=path.match(/^\/([a-z]+)\/?$/);
  if(!m||!(m[1] in TOOL_BLOG))return;
  var box=document.querySelector("details.toolGuide > section.toolAbout")||document.querySelector("#faq .a2FaqBody");
  if(!box)return;
  var url=TOOL_BLOG[m[1]];
  var p=box.querySelector("p.toolBlogLink");
  if(!url){
    if(p){p.hidden=true;p.innerHTML=""}
    return;
  }
  if(!p){p=document.createElement("p");p.className="toolBlogLink";box.appendChild(p)}
  p.hidden=false;
  p.innerHTML='<a href="'+url+'" target="_blank" rel="noopener">'+TOOL_BLOG_LABEL+"</a>";
}
/* 리뉴얼 미리보기 표시: 운영 주소(mabi-life.com)가 아니면 작은 배지를 띄움. 운영에서는 아무것도 안 함 */
function badge(){var h=location.hostname;if(h==="mabi-life.com"||h==="www.mabi-life.com"||document.getElementById("a2Badge"))return;var e=document.createElement("div");e.id="a2Badge";e.textContent="리뉴얼 미리보기";e.setAttribute("role","note");e.style.cssText="position:fixed;right:8px;bottom:8px;left:auto;z-index:3000;padding:2px 8px;border-radius:999px;background:#2f5bd3;color:#fff;font:600 11px/1.4 sans-serif;box-shadow:0 2px 6px rgba(0,0,0,.25);pointer-events:none;opacity:.92";document.body.appendChild(e)}
function go(){badge();var path=location.pathname.replace(/index\.html$/,"");var pg=P[path]||P["/"];var b=document.body;
b.style.setProperty("--kit",C[pg[0]]);var nav0=document.querySelector("nav.siteNav");if(!nav0){badge();return}
document.querySelectorAll("nav.siteNav a,nav.siteNav span").forEach(function(e){var t=e.textContent.trim();if(!C[t])return;e.style.setProperty("--c",C[t]);e.innerHTML='<i class="a2ico">'+I[t]+'</i><b class="a2lb">'+t+"</b>"});
if(!nav0.querySelector("a.a2Brand")){var br=document.createElement("a");br.className="a2Brand";br.href="/";br.setAttribute("aria-label","위즈니의 마비노기 도우미 홈");br.innerHTML='<i aria-hidden="true">'+I["홈"]+'</i><b>위즈니의 마비노기 도우미</b>';nav0.insertBefore(br,nav0.firstChild)}
var nav=document.querySelector("nav.siteNav");if(!nav)return;if(!nav.querySelector("a.navDiscord")){var dc=document.createElement("a");dc.className="navDiscord";dc.href="https://discord.gg/bmgq8hAgBN";dc.target="_blank";dc.rel="noopener noreferrer";dc.setAttribute("aria-label","위즈니의 마비라이프 디스코드");dc.innerHTML='<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><path fill="currentColor" d="M20.317 4.37a19.8 19.8 0 0 0-4.885-1.515.07.07 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.3 18.3 0 0 0-5.487 0 12.6 12.6 0 0 0-.617-1.25.08.08 0 0 0-.079-.037A19.7 19.7 0 0 0 3.677 4.37a.1.1 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.08.08 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.08.08 0 0 0 .084-.027 14 14 0 0 0 1.226-1.994.07.07 0 0 0-.041-.098 13.1 13.1 0 0 1-1.872-.892.08.08 0 0 1-.008-.132c.125-.094.25-.192.368-.291a.07.07 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.07.07 0 0 1 .078.01c.12.099.243.198.368.291a.08.08 0 0 1-.006.132 12.3 12.3 0 0 1-1.873.892.08.08 0 0 0-.041.099c.36.698.772 1.362 1.225 1.993a.08.08 0 0 0 .084.028 19.8 19.8 0 0 0 6.002-3.03.08.08 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.06.06 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg> 디스코드';nav.appendChild(dc);}var wrap=nav.parentElement;if(wrap&&wrap.clientWidth&&wrap.clientWidth<760)b.classList.add("kit-narrow");var mk=document.createElement("i");mk.style.display="none";nav.before(mk);var bar=document.createElement("div");bar.className="kitBar";b.insertBefore(bar,b.firstChild);bar.appendChild(nav);b.classList.add("kit-bar");var fit=function(){bar.style.marginLeft="0px";var l=bar.getBoundingClientRect().left+scrollX;bar.style.marginLeft=(-l)+"px";bar.style.width=document.documentElement.clientWidth+"px"};fit();addEventListener("resize",fit);addEventListener("load",fit);new ResizeObserver(fit).observe(document.documentElement);
applyToolBlog(path);var a2t=document.querySelector(".a2Title .ki");if(a2t){a2t.innerHTML=I[pg[0]]||"";return}if(path=="/alba/"||path=="/barter/")return;
var hd=document.querySelector(".head:not(.coinHead)")||document.querySelector(".wrap>.hd");if(!hd)return;
var h1=hd.querySelector("h1"),p=hd.querySelector("p");var d=document.createElement("div");d.className="kitHd";
d.innerHTML='<span class="ki">'+I[pg[0]]+'</span><div><b></b><div class="kp"></div></div>';
d.querySelector("b").innerHTML=path=="/"?"위즈니의 마비노기 생활도우미":(h1?h1.innerHTML:"");
d.querySelector(".kp").textContent=pg[2]||(p?p.textContent:"")||(hd.textContent.replace(h1?h1.textContent:"","").trim());
mk.after(d);b.classList.add("kit-hd")}
if(document.readyState=="loading")document.addEventListener("DOMContentLoaded",go);else go()})();

/* 홈 「이벤트 정보」 — events/events.json 의 기간으로 현재 이벤트만 표시. 공식 안내는 링크로. */
(function(){
"use strict";
var root=document.getElementById("events");
if(!root)return;

function kstNow(){return new Date(Date.now())}
function parseWhen(s){
 if(!s)return null;
 var t=Date.parse(s);
 return isNaN(t)?null:new Date(t);
}
function daysLeft(end){
 var ms=end.getTime()-Date.now();
 if(ms<=0)return 0;
 return Math.ceil(ms/864e5);
}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}

/* who 를 쉼표로 나누면 마리 수. 「복주머니 모모」는 1, 「모모, 모모」는 2 */
function momoCount(s){
 if(!s||!s.who)return 1;
 var n=String(s.who).split(",").map(function(x){return x.trim()}).filter(Boolean).length;
 return n||1;
}
function mulMark(s){
 var c=momoCount(s);
 return c>=2?'<em class="evMul" aria-hidden="true"><i>x</i><b>'+c+"</b></em>":"";
}

function phaseOf(ev, now){
 var start=parseWhen(ev.start), end=parseWhen(ev.end), shop=parseWhen(ev.shop_end);
 if(start&&now<start)return null;
 if(end&&now<end)return "live";
 if(shop&&now<shop)return "shop";
 return null;
}

function remainText(ev, phase){
 var end=parseWhen(phase==="shop"?ev.shop_end:ev.end);
 if(!end)return "";
 var n=daysLeft(end);
 if(n<=0)return "";
 if(n===1)return "내일까지";
 return n+"일 남음";
}

function spotFig(s, i, town, ti){
 var n=s.n||(i+1);
 var id=esc(spotId(town, ti, s, n));
 var who=s.who?'<span>'+esc(s.who)+"</span>":"";
 var isNew=s.tag==="new";
 var tag=isNew?'<em class="evAdded">'+esc(s.tag_label||"추가")+"</em>":"";
 var alt=esc("마비노기 "+(town.name||"")+" "+(s.name||"").replace(/\u00a0/g," ")+(s.who?" — "+s.who:""));
 return '<figure class="evSpot'+(isNew?" evSpotNew":"")+'" id="'+id+'">'+
  '<span class="evN" aria-hidden="true">'+esc(String(n))+"</span>"+mulMark(s)+
  (s.photo?'<img src="'+esc(s.photo)+'" alt="'+alt+'" width="800" height="800" loading="lazy" onerror="this.hidden=true">':"")+
  "<figcaption><strong>"+esc(s.name||"")+"</strong>"+who+tag+"</figcaption></figure>";
}

/* 던바튼은 예전 주소(#ev-spot-1)를 그대로, 다른 마을은 #ev-spot-<마을id>-1 */
function spotId(town, ti, s, n){
 var k=String(s.id||n);
 return (town&&town.id==="dunbarton")?"ev-spot-"+k:"ev-spot-"+(town.id||("t"+ti))+"-"+k;
}

/* 마을 목록 — events.json 의 towns[] (없으면 예전 map/spots 하나를 마을 하나로) */
function townsOf(ev){
 if(Array.isArray(ev.towns)&&ev.towns.length)return ev.towns;
 if(ev.map||Array.isArray(ev.spots))return [{name:(ev.map&&ev.map.caption||"").replace(/\s*모모 위치$/,""),map:ev.map,spots:ev.spots}];
 return [];
}

function galleryBlock(town, ti){
 var spots=Array.isArray(town.spots)?town.spots:[];
 var map=town.map||{};
 if(!map.src&&!spots.length)return "";
 /* 좌우 각 4장(2×2). 8장 미만은 반으로 나눔. 넘는 장은 지도 빈자리에 겹침.
    tag=new 인 추가는 고고한 모모 줄로 빼고, 핀은 전 목록을 그대로 쓴다 */
 var main=spots.filter(function(s){return s.tag!=="new"});
 var left,right,extra;
 if(main.length>8){
  left=main.slice(0,4);
  right=main.slice(4,8);
  extra=main.slice(8);
 }else{
  var mid=Math.ceil(main.length/2);
  left=main.slice(0,mid);
  right=main.slice(mid);
  extra=[];
 }
 var pins="";
 if(spots.length&&map.src){
  pins='<ol class="evPins" style="aspect-ratio:'+(Number(map.w)||462)+'/'+(Number(map.h)||410)+'">'+spots.map(function(s,i){
   var n=s.n||(i+1);
   var c=momoCount(s);
   var title=esc(n+". "+(s.name||"")+(c>=2?" · "+c+"마리":""));
   var acls=s.tag==="new"?' class="evPinNew"':"";
   var licls="evPin"+(c>=2?" evPinMul":"")+(Number(s.x)>=85?" evPinMulL":"");
   return '<li class="'+licls+'" style="left:'+Number(s.x)+'%;top:'+Number(s.y)+'%">'+
    '<a href="#'+esc(spotId(town, ti, s, n))+'"'+acls+' title="'+title+'">'+esc(String(n))+"</a>"+
    mulMark(s)+"</li>";
  }).join("")+"</ol>";
 }
 if(map.src&&Array.isArray(town.gogo)){
  pins=pins.replace(/<\/ol>$/,"");
  if(!pins)pins='<ol class="evPins" style="aspect-ratio:'+(Number(map.w)||462)+'/'+(Number(map.h)||410)+'">';
  pins+=town.gogo.filter(function(g){return g.x!=null&&g.y!=null}).map(function(g){return gogoPin(g,town,ti)}).join("")+"</ol>";
 }
 /* 마을 밖 고고한 모모: 위치 지도를 마을 지도 위 빈자리에 겹쳐 둠 (inset.pop = 지도 대비 %) */
 var pops=(map.src&&Array.isArray(town.gogo))?town.gogo.filter(function(g){return g.inset&&g.inset.src}).map(function(g){return gogoPop(g,town,ti)}).join(""):"";
 var popsM=pops?town.gogo.filter(function(g){return g.inset&&g.inset.src}).map(function(g){return gogoPop(g,town,ti,true)}).join(""):"";
 var over=extra.length?'<div class="evOver">'+extra.map(function(s,i){return spotFig(s,i+8,town,ti)}).join("")+"</div>":"";
 var mapHtml="";
 if(map.src){
  var cap=map.caption?'<figcaption>'+esc(map.caption)+"</figcaption>":"";
  mapHtml='<figure class="evMap"><div class="evMapBox"><img src="'+esc(map.src)+'" alt="'+esc(map.alt||map.caption||"지도")+'" width="'+(Number(map.w)||462)+'" height="'+(Number(map.h)||410)+'">'+pins+over+pops+"</div>"+popsM+cap+"</figure>";
 }
 if(!spots.length)return mapHtml?'<div class="evGallery evGallerySolo">'+mapHtml+"</div>":"";
 var L='<div class="evSpots evSpotsL">'+left.map(function(s,i){return spotFig(s,i,town,ti)}).join("")+"</div>";
 var R='<div class="evSpots evSpotsR">'+right.map(function(s,i){return spotFig(s,left.length+i,town,ti)}).join("")+"</div>";
 var gcls="evGallery"+(extra.length?" evGalleryOver":"");
 var tid=town.id?' data-town="'+esc(town.id)+'"':"";
 return '<div class="'+gcls+'"'+tid+">"+L+mapHtml+R+"</div>";
}

/* 고고한 모모 — 지도 위 초록 핀 + 「고고한 모모」 라벨. 번호는 마을별 기존 번호 뒤로 이어짐 */
function gogoId(town, ti, g){return "ev-gogo-"+(town.id||("t"+ti))+"-"+esc(String(g.n))}
function gogoPin(g, town, ti, flip){
 /* 라벨 방향: g.lab = "l"(왼쪽) · "r"(오른쪽) · "b"(아래). 없으면 오른쪽 끝에 가까울 때만 왼쪽 */
 var pos=g.lab||(flip!=null?(flip?"l":"r"):(Number(g.x)>=62?"l":"r"));
 return '<li class="evPin evPinG evPinG'+pos.toUpperCase()+'" style="left:'+Number(g.x)+'%;top:'+Number(g.y)+'%">'+
  '<a href="#'+gogoId(town,ti,g)+'" class="evPinGogo" title="'+esc(g.n+". "+(g.name||"")+" · 고고한 모모")+'">'+esc(String(g.n))+"</a>"+
  '<span class="evGLb" aria-hidden="true">고고한 모모</span></li>';
}
/* 마을 밖 위치 지도 팝업 — 핀 번호는 지도·카드와 같음 */
function gogoPop(g, town, ti, mob){
 var m=g.inset, p=m.pop||{};
 var st=mob?"":"left:"+(Number(p.x)||60)+"%;top:"+(Number(p.y)||55)+"%;width:"+(Number(p.w)||30)+"%";
 return '<figure class="evInset '+(mob?"evPopM":"evPop")+'" style="'+st+'"><div class="evInsetBox"><img src="'+esc(m.src)+'" alt="'+esc("마비노기 "+(town.name||"")+" "+(g.name||"")+" 위치")+'" width="'+(Number(m.w)||392)+'" height="'+(Number(m.h)||396)+'" loading="lazy">'+
  '<ol class="evPins" style="aspect-ratio:'+(Number(m.w)||392)+'/'+(Number(m.h)||396)+'">'+gogoPin({n:g.n,name:g.name,x:m.x,y:m.y},town,ti,false)+"</ol></div>"+
  (m.caption?"<figcaption>"+esc(m.caption)+"</figcaption>":"")+"</figure>";
}
function gogoBlock(town, ti){
 var list=Array.isArray(town.gogo)?town.gogo:[];
 if(!list.length)return "";
 /* 사진이 있는 곳은 번호 붙은 사진 카드, 없는 곳은 글 목록 */
 var shots=list.filter(function(g){return g.photo}).map(function(g){
  var d=g.desc?"<span>"+esc(g.desc)+"</span>":"";
  var alt=esc("마비노기 "+(town.name||"")+" "+(g.name||"")+" — 고고한 모모");
  return '<figure class="evSpot evGSpot" id="'+gogoId(town,ti,g)+'"><span class="evN" aria-hidden="true">'+esc(String(g.n))+"</span>"+
   '<img src="'+esc(g.photo)+'" alt="'+alt+'" width="460" height="460" loading="lazy" onerror="this.hidden=true">'+
   "<figcaption><strong>"+esc(g.name||"")+"</strong>"+d+"</figcaption></figure>";
 }).join("");
 var items=list.filter(function(g){return !g.photo}).map(function(g){
  var d=g.desc?"<em>"+esc(g.desc)+"</em>":"";
  return '<li id="'+gogoId(town,ti,g)+'"><span class="evGN" aria-hidden="true">'+esc(String(g.n))+"</span><span class=\"evGTx\"><strong>"+esc(g.name||"")+"</strong>"+d+"</span></li>";
 }).join("");
 return '<div class="evGogo"><div class="evGogoHd"><span class="evGogoDot" aria-hidden="true"></span><b>고고한 모모</b><small>'+list.length+'곳</small></div>'+
  '<div class="evGogoBody">'+(items?'<ul class="evGogoList">'+items+"</ul>":"")+
  (shots?'<div class="evGogoGrid">'+shots+"</div>":"")+"</div></div>";
}

/* tag=new 인 추가는 고고한 모모 초록 박스 옆에 모아 보여 준다 */
function addedBlock(town, ti, list){
 if(!list||!list.length)return "";
 var shots=list.map(function(s,i){return spotFig(s,i,town,ti)}).join("");
 return '<div class="evAdded"><div class="evAddedHd"><b>추가된 위치</b><small>'+list.length+"곳</small></div>"+
  '<div class="evAddedGrid">'+shots+"</div></div>";
}

/* 마을 하나 = 제목 줄 + 지도·사진. 주차가 늘면 같은 카드 안에서 아래로 쌓임 */
function townsBlock(ev){
 var towns=townsOf(ev);
 return towns.map(function(t,ti){
  var g=galleryBlock(t,ti);
  if(!g)return "";
  var added=(Array.isArray(t.spots)?t.spots:[]).filter(function(s){return s.tag==="new"});
  var below=gogoBlock(t,ti)+addedBlock(t,ti,added);
  if(below)g+='<div class="evBelow">'+below+"</div>";
  var tid=esc(t.id?"ev-town-"+t.id:"ev-town-"+ti);
  var since=t.since?'<span class="evTownWk">'+esc(t.since)+"</span>":"";
  var cnt=Array.isArray(t.spots)&&t.spots.length?'<span class="evTownCnt">'+t.spots.length+"곳 · 지도 번호 = 사진 번호</span>":"";
  return '<section class="evTown" id="'+tid+'"><div class="evTownHd"><h4>'+esc(t.name||"")+"</h4>"+since+cnt+"</div>"+g+"</section>";
 }).join("");
}


function weekIndex(weeks, ev){
 var evEnd=parseWhen(ev&&ev.end);
 if(evEnd&&Date.now()>=evEnd.getTime())return -1;
 var cur=-1;
 for(var i=0;i<weeks.length;i++){
  var s=parseWhen(weeks[i].start);
  if(s&&Date.now()>=s.getTime())cur=i;
 }
 return cur;
}

function weekTable(ev){
 var w=ev.weekly;
 if(!w||!Array.isArray(w.weeks)||!w.weeks.length)return "";
 var weeks=w.weeks;
 var cur=weekIndex(weeks, ev);
 function headCls(i){return i===cur?' class="on"':""}
 function cellCls(i, extra){
  var c=(i===cur?"on":"")+(extra?" "+extra:"");
  return c?' class="'+c.trim()+'"':"";
 }
 var heads="<tr><th>구분</th>"+weeks.map(function(wk,i){
  var tag=i===cur?"<small>이번 주</small>":"";
  return "<th"+headCls(i)+">"+esc(wk.label||"")+tag+"</th>";
 }).join("")+"</tr>";
 function row(label, key, kind){
  return "<tr><th>"+esc(label)+"</th>"+weeks.map(function(wk,i){
   var v=wk[key]==null?"":String(wk[key]);
   var extra=kind==="num"?(v==="-"||v==="—"?"dash num":"num"):"";
   return "<td"+cellCls(i, extra)+">"+esc(v)+"</td>";
  }).join("")+"</tr>";
 }
 return "<table><thead>"+heads+"</thead><tbody>"+
  row("등장 일시","when")+
  row("등장 지역","where")+
  row("모모","momo","num")+
  row("복주머니 모모","pouch","num")+
  "</tbody></table>";
}

function shortWhen(s){var d=parseWhen(s);if(!d)return "";var k=new Date(d.getTime()+9*3600e3);return (k.getUTCMonth()+1)+"."+k.getUTCDate()}
/* 주차 정보는 한 줄로 · 전체 표는 접어 둠 */
function weekLine(ev){
 var w=ev.weekly;
 if(!w||!Array.isArray(w.weeks)||!w.weeks.length)return "";
 var weeks=w.weeks, cur=weekIndex(weeks, ev);
 var parts=[];
 if(cur>=0)parts.push('<b>이번 주</b> '+esc(weeks[cur].where||"")+' <span class="mu">('+esc(weeks[cur].label||"")+")</span>");
 var nx=weeks[cur+1];
 if(nx)parts.push('<b>다음 주</b> '+esc(nx.where||"")+' <span class="mu">('+esc(shortWhen(nx.start))+" 점검 후)</span>");
 if(!parts.length)return "";
 return '<details class="evWeek"><summary><span class="evWeekLine">'+parts.join('<i aria-hidden="true">·</i>')+'</span><span class="evWeekMore">주차별 전체 보기</span></summary>'+weekTable(ev)+"</details>";
}

function card(ev, phase){
 var badge=phase==="shop"?"상점 연장":"진행 중";
 var badgeCls=phase==="shop"?"evBadge shop":"evBadge";
 var remain=remainText(ev, phase);
 var period=esc(ev.period_short||ev.period_label||"");
 if(remain)period+=' · <b>'+esc(remain)+"</b>";
 var points=Array.isArray(ev.points)?ev.points:[];
 if(phase==="shop"&&ev.shop_note){
  points=[ev.shop_note].concat(points.filter(function(p){return p!==ev.shop_note}));
 }
 var pts=points.map(function(p){return "<li>"+esc(p)+"</li>"}).join("");
 var href=esc(ev.official||"");
 var go=href?'<a class="evGo" href="'+href+'" target="_blank" rel="noopener noreferrer">공식 이벤트 안내</a>':"";
 var lead=ev.lead?'<p class="evLead">'+esc(ev.lead)+"</p>":"";
 /* 상점 연장 기간엔 안내가 먼저 보이게 펼쳐 둠 */
 var ptsBlock=pts?'<details class="evMore"'+(phase==="shop"?" open":"")+'><summary>참여 방법 · 보상 안내</summary><ul class="evPoints">'+pts+"</ul></details>":"";
 return '<li class="evCard">'+
  '<div class="evTop"><h3 class="evTitle">'+esc(ev.title||"")+'</h3><span class="'+badgeCls+'">'+badge+"</span>"+
  (period?'<p class="evPeriod">'+period+"</p>":"")+"</div>"+
  lead+
  weekLine(ev)+
  '<div class="evTowns">'+townsBlock(ev)+"</div>"+
  ptsBlock+
  '<div class="evFoot">'+go+'<p class="evSrc">넥슨 공식 안내 기준 · 이 사이트는 비공식 팬 도구입니다</p></div>'+
  "</li>";
}

/* 이벤트가 없으면 운세 칸이 혼자 넓게 (홈 위쪽 줄 레이아웃 전환) */
function setRow(has){
 var row=root.closest?root.closest(".homeTop"):null;
 if(row)row.classList.toggle("noEv",!has);
}

function render(data){
 var now=kstNow();
 var list=(data&&data.events||[]).map(function(ev){
  var ph=phaseOf(ev, now);
  return ph?{ev:ev,ph:ph}:null;
 }).filter(Boolean);
 if(!list.length){
  root.innerHTML="";
  root.hidden=true;
  setRow(false);
  return;
 }
 root.innerHTML='<div class="evHd"><h2>이벤트 정보</h2><small class="evNote">한국 서버 · 기간이 끝나면 자동으로 내려갑니다</small></div>'+
  '<ul class="evList">'+list.map(function(x){return card(x.ev,x.ph)}).join("")+"</ul>";
 root.hidden=false;
 setRow(true);
}

fetch("/events/events.json",{cache:"no-store"}).then(function(r){return r.ok?r.json():null}).then(function(d){render(d)}).catch(function(){render(null)});
})();

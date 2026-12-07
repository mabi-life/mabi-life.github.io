(function(){
  var CHO=["ㄱ","ㄲ","ㄴ","ㄷ","ㄸ","ㄹ","ㅁ","ㅂ","ㅃ","ㅅ","ㅆ","ㅇ","ㅈ","ㅉ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"];
  var CHOSET={}; CHO.forEach(function(c){CHOSET[c]=1});
  var METHOD_ORDER=["혼합","저미기","삶기","찌기","끓이기","볶기","튀기기","굽기","반죽","면 만들기","파이 만들기","발효","잼 만들기","파스타 만들기","피자 만들기","수비드"];
  var SEGS=["#e3b34d","#5fc9b9","#e07a5f"];
  var TOP_N=10;
  var PAGE=25;
  var SORTS=[{id:"profit",label:"차익순"},{id:"vol",label:"거래량순"},{id:"name",label:"가나다순"},{id:"new",label:"최신순"}];
  var FX_GROUPS=[
    {id:"vital", label:"생명력·마나·스태미나", stats:["생명력","마나","스태미나"]},
    {id:"stat", label:"스탯", stats:["체력","솜씨","지력","의지","행운"]},
    {id:"atk", label:"공격", stats:["대미지","최소대미지","마법 공격력"]},
    {id:"def", label:"방어·보호", stats:["방어","보호","마법 방어","마법 보호"]}
  ];
  var data=null, byName={}, icons={}, method="", fxGroup=null, fxStat=null, current=null, stack=[], expanded=false, incSetCache=null;
  var sortMode="profit", query="";
  var acHits=[], acIdx=-1, acOpen=false;
  var WORKER="https://mabi-data.mabilife.workers.dev/";
  var PR=null, PRT="", SH={}, FX={}, FXB={}, FEE=4, calcCache={}, hasPrices=false;
  try{ if(localStorage.getItem("mabi-recipe-fee")==="5") FEE=5; }catch(e){}

  function chosung(s){
    var out="", i, code;
    for(i=0;i<s.length;i++){
      if(/\s/.test(s.charAt(i))) continue;
      code=s.charCodeAt(i);
      if(code>=0xAC00&&code<=0xD7A3) out+=CHO[Math.floor((code-0xAC00)/588)];
      else out+=s.charAt(i);
    }
    return out;
  }
  function compact(s){return String(s||"").replace(/\s+/g,"").toLowerCase()}
  function isChosungQuery(s){
    var t=compact(s); if(!t) return false;
    for(var i=0;i<t.length;i++){ if(!CHOSET[t.charAt(i)]) return false; }
    return true;
  }
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  function escapeAttr(s){return escapeHtml(s)}
  function fmtRatio(v){return (Number.isInteger(v)?v:String(v))+"%"}
  function cssEscape(s){return (window.CSS&&CSS.escape)?CSS.escape(s):s.replace(/"/g,'\\"')}

  function nameMatch(r, query){
    if(!query) return false;
    var cn=compact(r.name), cq=compact(query);
    if(cn.indexOf(cq)!==-1) return true;
    var cs=chosung(r.name), cq2=chosung(query);
    if(!cq2) return false;
    if(isChosungQuery(query) || cq2.length>=2) return cs.indexOf(cq2)!==-1;
    return false;
  }
  function matchScore(r, query){
    var cn=compact(r.name), cq=compact(query);
    var cs=chosung(r.name), cq2=chosung(query);
    if(cn===cq) return 0;
    if(cq && cn.indexOf(cq)===0) return 1;
    if(cq && cn.indexOf(cq)!==-1) return 2;
    if(cq2 && cs.indexOf(cq2)===0) return 3;
    if(cq2 && cs.indexOf(cq2)!==-1) return 4;
    return 9;
  }
  function searchHits(query, limit){
    var list=(data&&data.recipes)||[];
    var hits=list.filter(function(r){return nameMatch(r, query)});
    hits.sort(function(a,b){
      var ds=matchScore(a,query)-matchScore(b,query);
      if(ds) return ds;
      var n=a.name.localeCompare(b.name,"ko");
      if(n) return n;
      return a.method.localeCompare(b.method,"ko");
    });
    return hits.slice(0, limit||8);
  }

  /* ---- 시세·원가·차익 ----
     최저가 = 24시간 중앙값(이력이 쌓였으면) 아니면 현재 최저가.
     헐값 = 현재 최저 매물이 중앙값의 50% 미만일 때만. 표시는 '헐값 매물 N G'(현재 매물가). 제작 원가는 판별에 쓰지 않음.
     상점가의 10배를 넘는 경매가는 이상치로 무시. 재료 상점가는 API 값을 우선, 없으면 shop_prices.json.
     원가는 상점·경매 중 싼 쪽, 하위 요리는 제작 원가와도 비교. */
  function fmtG(v){ return Math.round(v).toLocaleString("ko-KR")+" G"; }
  function fmtSign(v){ return (v>0?"+":v<0?"-":"")+Math.abs(Math.round(v)).toLocaleString("ko-KR"); }
  function shopPrice(name){
    var e=PR&&PR[name];
    if(e&&e.shop&&e.shop.price) return e.shop.price;
    var it=SH[name];
    return (it&&it.price)?it.price:null;
  }
  function aucInfo(name){
    var e=PR&&PR[name];
    if(!e) return null;
    var shop=shopPrice(name);
    function drop(v){ return !v || (shop && v>shop*10); }
    var cur=drop(e.min)?null:e.min, med=drop(e.med24)?null:(e.med24||null);
    if(!cur && !med) return null;
    var use=med||cur;
    return {cur:cur||use, med:med, use:use, low:!!(cur && med && cur<med*0.5)};
  }
  function recipeOf(name){
    var ids=byName[name];
    if(!ids||!ids.length) return null;
    return (data.recipes||[]).filter(function(r){return r.id===ids[0]})[0]||null;
  }
  /* 재료 하나의 원가: {cost, shop, auc, craft, miss} — cost 가 null 이면 miss 에 시세 없는 재료 이름 */
  function unitCost(name, stack){
    stack=stack||[];
    var shop=shopPrice(name), auc=aucInfo(name), craft=null, miss=[];
    var sub=recipeOf(name);
    if(sub && stack.indexOf(name)<0){
      var tot=0, ok=true;
      (sub.ingredients||[]).forEach(function(ing){
        var u=unitCost(ing.name, stack.concat([name]));
        if(u.cost==null){ ok=false; u.miss.forEach(function(m){ if(miss.indexOf(m)<0) miss.push(m); }); }
        else tot+=u.cost;
      });
      if(ok) craft=tot;
    }
    var c=[];
    if(shop!=null) c.push(shop);
    if(auc) c.push(auc.use);
    if(craft!=null) c.push(craft);
    if(c.length) return {cost:Math.min.apply(null,c), shop:shop, auc:auc, craft:craft, sub:!!sub, miss:[]};
    if(!miss.length) miss=[name];
    return {cost:null, shop:shop, auc:auc, craft:craft, sub:!!sub, miss:miss};
  }
  function calcRecipe(r){
    if(calcCache[r.id]) return calcCache[r.id];
    var cost=0, miss=[], rows=[];
    (r.ingredients||[]).forEach(function(ing){
      var u=unitCost(ing.name,[r.name]);
      rows.push({name:ing.name, u:u});
      if(u.cost==null){ u.miss.forEach(function(m){ if(miss.indexOf(m)<0) miss.push(m); }); }
      else cost+=u.cost;
    });
    var auc=aucInfo(r.name);
    var out={rows:rows, miss:miss, cost:miss.length?null:cost, auc:auc, profit:null};
    if(out.cost!=null && auc){
      var p=auc.use;
      out.profit=p-Math.floor(p*FEE/100)-out.cost;
    }
    calcCache[r.id]=out;
    return out;
  }
  function profitOf(r){
    if(!hasPrices) return null;
    return calcRecipe(r).profit;
  }
  function volOf(r){
    var e=PR&&PR[r.name];
    if(e && e.volume24!=null) return +e.volume24||0;
    if(r.vol_24h!=null) return r.vol_24h||0;
    return null;
  }
  function profitHtml(r){
    if(fxStat){
      var n=incAmount(r.name, fxStat);
      if(n!=null) return '<small class="pt up">+'+n+"</small>";
      return "";
    }
    if(!hasPrices) return "";
    var c=calcRecipe(r);
    if(c.profit!=null) return '<small class="pt '+(c.profit>=0?"up":"dn")+'">'+fmtSign(c.profit)+"</small>";
    if(c.auc) return '<small class="pt">'+Math.round(c.auc.use).toLocaleString("ko-KR")+"</small>";
    return "";
  }
  function fxLineHtml(r){
    if(fxStat||!fxGroup) return "";
    var hits=groupInc(r.name, fxGroup).slice().sort(function(a,b){ return b.n-a.n; });
    if(!hits.length) return "";
    var shown=hits.slice(0,2).map(function(h){ return escapeHtml(h.stat)+" +"+h.n; });
    if(hits.length>2) shown.push("외 "+(hits.length-2));
    return '<span class="fx">'+shown.join(" · ")+"</span>";
  }
  function tileHtml(r){
    var on=current&&current.id===r.id;
    var right=profitHtml(r);
    var fx=fxLineHtml(r);
    return '<button type="button" role="listitem" data-id="'+escapeAttr(r.id)+'"'+(on?' class="on" aria-current="true"':'')+' title="'+escapeAttr(r.name)+'">'+
      '<span class="hd"><span class="nm">'+escapeHtml(r.name)+"</span>"+right+"</span>"+fx+"</button>";
  }
  function stampText(){
    if(!PRT) return "";
    var m=/(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(PRT);
    return m?(m[2]+"."+m[3]+" "+m[4]+":"+m[5]+" 기준"):"";
  }
  function effectLines(name){
    var e=PR&&PR[name], loc=FX[name];
    if(e&&e.effects&&e.effects.length) return e.effects;
    if(loc&&loc.length) return loc;
    var base=FXB[name];
    return (base&&base.length)?base:null;
  }
  function parseEffect(s){
    var m=/^(최대)?(.+?)\s+(\d+)\s*(증가|감소)$/.exec(String(s||"").trim());
    if(!m) return null;
    return {stat:m[2], n:+m[3], up:m[4]==="증가"};
  }
  function incAmount(name, stat){
    var lines=effectLines(name), best=null, i, p;
    if(!lines) return null;
    for(i=0;i<lines.length;i++){
      p=parseEffect(lines[i]);
      if(p&&p.up&&p.stat===stat){ if(best==null||p.n>best) best=p.n; }
    }
    return best;
  }
  function incStatSet(){
    if(incSetCache) return incSetCache;
    var set={}, rows=(data&&data.recipes)||[], i, j, lines, p;
    for(i=0;i<rows.length;i++){
      lines=effectLines(rows[i].name);
      if(!lines) continue;
      for(j=0;j<lines.length;j++){
        p=parseEffect(lines[j]);
        if(p&&p.up) set[p.stat]=1;
      }
    }
    incSetCache=set;
    return set;
  }
  function closestGroup(stat){
    var i, g;
    for(i=0;i<FX_GROUPS.length;i++){
      if(FX_GROUPS[i].stats.indexOf(stat)>=0) return FX_GROUPS[i];
    }
    if(/대미지|공격/.test(stat)) return FX_GROUPS.filter(function(x){return x.id==="atk"})[0];
    if(/방어|보호/.test(stat)) return FX_GROUPS.filter(function(x){return x.id==="def"})[0];
    if(/생명력|마나|스태미나/.test(stat)) return FX_GROUPS.filter(function(x){return x.id==="vital"})[0];
    return FX_GROUPS.filter(function(x){return x.id==="stat"})[0];
  }
  function fxGroupById(id){
    var i;
    for(i=0;i<FX_GROUPS.length;i++) if(FX_GROUPS[i].id===id) return FX_GROUPS[i];
    return null;
  }
  function groupStats(g, present){
    var extra=[], s;
    if(!present) present=incStatSet();
    for(s in present){
      if(present[s] && closestGroup(s)===g && g.stats.indexOf(s)<0) extra.push(s);
    }
    return g.stats.filter(function(st){return present[st]}).concat(extra);
  }
  function groupInc(name, group){
    var g=typeof group==="string"?fxGroupById(group):group;
    if(!g) return [];
    var out=[], stats=groupStats(g, incStatSet()), i, n;
    for(i=0;i<stats.length;i++){
      n=incAmount(name, stats[i]);
      if(n!=null) out.push({stat:stats[i], n:n});
    }
    return out;
  }
  function availableGroups(){
    var present=incStatSet();
    return FX_GROUPS.filter(function(g){ return groupStats(g, present).length; });
  }
  function fxOn(){ return !!(fxGroup||fxStat); }
  function renderFxFilter(){
    var box=document.getElementById("fxFilter");
    var groupsEl=document.getElementById("fxGroups");
    var statsEl=document.getElementById("fxStats");
    if(!box||!groupsEl||!statsEl) return;
    var groups=availableGroups();
    if(!groups.length){ box.hidden=true; groupsEl.innerHTML=""; statsEl.innerHTML=""; statsEl.hidden=true; return; }
    box.hidden=false;
    var html=groups.map(function(g){
      var on=fxGroup===g.id;
      return '<button type="button" role="radio" data-group="'+escapeAttr(g.id)+'"'+(on?' class="on" aria-checked="true"':' aria-checked="false"')+(on?' title="다시 누르면 해제돼요"':'')+'>'+escapeHtml(g.label)+"</button>";
    }).join("");
    if(fxOn()) html+='<button type="button" class="fxClear" data-clear="1" title="효과 필터 해제">해제</button>';
    groupsEl.innerHTML=html;
    if(fxGroup){
      var g=fxGroupById(fxGroup), subs=groupStats(g, incStatSet());
      statsEl.hidden=false;
      statsEl.innerHTML=subs.map(function(s){
        var on=fxStat===s;
        return '<button type="button" role="radio" data-stat="'+escapeAttr(s)+'"'+(on?' class="on" aria-checked="true"':' aria-checked="false"')+(on?' title="다시 누르면 이 분류로 돌아가요"':'')+'>'+escapeHtml(s)+"</button>";
      }).join("");
    }else{
      statsEl.hidden=true;
      statsEl.innerHTML="";
    }
  }
  function applyList(){
    expanded=false;
    document.body.classList.remove("mob-detail");
    var list=tileList();
    if(current && list.some(function(r){return r.id===current.id})){
      renderFxFilter(); renderTiles(); renderWindow();
    }else{
      renderFxFilter();
      selectRecipe(list[0]||null, {mobileDetail:false});
      if(!list[0]){ current=null; stack=[]; renderTiles(); renderWindow(); setHash(null); }
    }
  }
  function effectHtml(r){
    var lines=effectLines(r.name);
    if(!lines||!lines.length) return "";
    var lis=lines.map(function(s){
      var cls=s.indexOf("감소")!==-1?"dn":(s.indexOf("증가")!==-1?"up":"");
      return "<li"+(cls?' class="'+cls+'"':'')+">"+escapeHtml(s)+"</li>";
    }).join("");
    return '<div class="fxBox"><div class="fxHd">효과</div><ul class="fxList">'+lis+'</ul><div class="fxNote">최대 수치 기준</div></div>';
  }
  function priceHtml(r){
    if(!hasPrices) return "";
    var c=calcRecipe(r), a=c.auc;
    var priceV, priceS="";
    if(a){
      priceV=fmtG(a.use);
      priceS=a.med?"24시간 시세":"현재 최저가";
      if(a.low) priceS+=' · <b class="warn">헐값 매물 '+fmtG(a.cur)+"</b>";
    }else{ priceV='<span class="na">매물 없음</span>'; }
    var costV=c.cost!=null?fmtG(c.cost):'<span class="na">계산 불가</span>';
    var profV, cls="";
    if(c.profit!=null){ profV=fmtSign(c.profit)+" G"; cls=c.profit>=0?" up":" dn"; }
    else profV='<span class="na">계산 불가</span>';
    var note=[];
    var st=stampText(); if(st) note.push(st);
    note.push('수수료 <button type="button" class="feeBtn" data-fee="'+(FEE===4?5:4)+'" title="눌러서 '+(FEE===4?"일반 5%":"멤버십 4%")+'로 바꿔요">'+FEE+'%</button> ('+(FEE===4?"멤버십, 일반은 5%":"일반, 멤버십은 4%")+')');
    var miss="";
    if(c.miss.length) miss='<div class="pMiss">시세 없음: '+c.miss.map(escapeHtml).join(", ")+"</div>";
    else if(!a) miss='<div class="pMiss">경매장에 올라온 매물이 없어요</div>';
    return '<div class="pBox"><div class="pCell"><span class="lb">최저가</span><span class="v">'+priceV+'</span><span class="s">'+priceS+'</span></div>'+
      '<div class="pCell"><span class="lb">원가</span><span class="v">'+costV+'</span><span class="s">재료 1개씩</span></div>'+
      '<div class="pCell main'+cls+'"><span class="lb">순차익</span><span class="v">'+profV+'</span><span class="s">수수료 뺀 값</span></div></div>'+
      miss+'<div class="pNote">'+note.join(" · ")+"</div>";
  }
  function costHtml(r){
    if(!hasPrices) return "";
    var c=calcRecipe(r);
    var rows=c.rows.map(function(x){
      var u=x.u, parts=[];
      if(u.shop!=null) parts.push("상점 "+fmtG(u.shop));
      if(u.auc) parts.push("경매 "+fmtG(u.auc.use)+(u.auc.low?' · <b class="warn">헐값 매물 '+fmtG(u.auc.cur)+"</b>":""));
      if(u.sub && u.craft!=null) parts.push("제작 "+fmtG(u.craft));
      var val=parts.length?parts.join(" · "):'<span class="na">시세 없음</span>';
      var best=(u.cost!=null&&parts.length>1)?'<span class="bst">'+fmtG(u.cost)+"</span>":"";
      return '<div class="cRow"><span class="cn">'+escapeHtml(x.name)+'</span><span class="cv">'+val+"</span>"+best+"</div>";
    }).join("");
    return '<div class="costList"><div class="cHd">재료 시세</div>'+rows+"</div>";
  }
  function loadPrices(){
    var ctl=window.AbortController?new AbortController():null;
    var tm=setTimeout(function(){ if(ctl) ctl.abort(); },8000);
    Promise.all([
      fetch(WORKER+"recipe_prices.json",{cache:"no-store",signal:ctl?ctl.signal:undefined}).then(function(r){return r.ok?r.json():null}).catch(function(){return null}),
      fetch("shop_prices.json?v=1").then(function(r){return r.ok?r.json():null}).catch(function(){return null}),
      fetch("recipe_effects.json?v=1").then(function(r){return r.ok?r.json():null}).catch(function(){return null}),
      fetch("effects_base.json?v=1").then(function(r){return r.ok?r.json():null}).catch(function(){return null})
    ]).then(function(res){
      clearTimeout(tm);
      SH=(res[1]&&res[1].items)||{};
      FX=(res[2]&&res[2].items)||{};
      FXB=(res[3]&&res[3].items)||{};
      if(res[0]&&res[0].prices){ PR=res[0].prices; PRT=res[0].updated||""; }
      hasPrices=!!(PR&&Object.keys(PR).length);
      calcCache={};
      incSetCache=null;
      renderFxFilter(); renderTiles(); renderWindow();
    });
  }

  function top10(){
    return (data.recipes||[]).slice().sort(function(a,b){
      var dv=(volOf(b)||0)-(volOf(a)||0);
      if(dv) return dv;
      return a.name.localeCompare(b.name,"ko");
    }).slice(0, TOP_N);
  }
  function methodList(m){
    return (data.recipes||[]).filter(function(r){return r.method===m});
  }
  function cmpName(a,b){
    var n=a.name.localeCompare(b.name,"ko");
    if(n) return n;
    return a.method.localeCompare(b.method,"ko");
  }
  function cmpSort(a,b){
    if(sortMode==="name") return cmpName(a,b);
    if(sortMode==="vol"){
      var dv=(volOf(b)||0)-(volOf(a)||0);
      if(dv) return dv;
      return cmpName(a,b);
    }
    if(sortMode==="new"){
      var di=(b.item_id||0)-(a.item_id||0);
      if(di) return di;
      return cmpName(a,b);
    }
    var pa=profitOf(a), pb=profitOf(b);
    var ha=pa!=null, hb=pb!=null;
    if(ha!==hb) return ha?-1:1;
    if(ha){
      var ta=(volOf(a)||0)>0, tb=(volOf(b)||0)>0;
      if(ta!==tb) return ta?-1:1;
      var d=pb-pa;
      if(d) return d;
    }
    return cmpName(a,b);
  }
  function tileList(){
    var list;
    if(query){
      list=(data.recipes||[]).filter(function(r){return nameMatch(r, query)});
    }else{
      list=method ? methodList(method) : ((data.recipes||[]).slice());
    }
    if(fxStat){
      list=list.filter(function(r){ return incAmount(r.name, fxStat)!=null; });
      list=list.slice().sort(function(a,b){
        var db=(incAmount(b.name,fxStat)||0)-(incAmount(a.name,fxStat)||0);
        if(db) return db;
        return cmpSort(a,b);
      });
    }else if(fxGroup){
      list=list.filter(function(r){ return groupInc(r.name, fxGroup).length; });
      list=list.slice().sort(cmpSort);
    }else{
      list=list.slice().sort(cmpSort);
    }
    return list;
  }
  function visibleTiles(){
    var rows=tileList();
    if(expanded || rows.length<=PAGE) return rows;
    var head=rows.slice(0, PAGE);
    if(current && !head.some(function(r){return r.id===current.id}) && rows.some(function(r){return r.id===current.id})){
      head=head.concat([current]);
    }
    return head;
  }
  function findByHash(hash){
    if(!hash||!data) return null;
    if(hash.indexOf("n-")===0){
      var name=hash.slice(2);
      var ids=byName[name]||[];
      return (data.recipes||[]).filter(function(r){return r.id===ids[0] || r.name===name})[0]||null;
    }
    return (data.recipes||[]).filter(function(r){return r.id===hash})[0]||null;
  }
  function linkedIds(cur, name){
    var ids=byName[name];
    if(!ids||!ids.length) return null;
    var others=ids.filter(function(id){return !cur || id!==cur.id});
    if(!others.length && ids.length===1 && cur && ids[0]===cur.id) return null;
    return ids;
  }

  function iconHtml(name){
    var i=icons[name];
    if(!i) return '<span class="ph" aria-hidden="true"></span>';
    return '<img class="ico" src="/assets/icons/2x/'+encodeURIComponent(i.id)+'.png" alt="" width="40" height="40" loading="lazy">';
  }

  function renderMethods(){
    var set={};
    (data.recipes||[]).forEach(function(r){set[r.method]=1});
    var methods=METHOD_ORDER.filter(function(m){return set[m]});
    Object.keys(set).forEach(function(m){ if(methods.indexOf(m)<0) methods.push(m); });
    var box=document.getElementById("methods");
    var btns=[{v:"",t:"전체"}].concat(methods.map(function(m){return {v:m,t:m}}));
    box.innerHTML=btns.map(function(b){
      return '<button type="button" role="tab" data-method="'+escapeAttr(b.v)+'"'+(b.v===method?' class="on" aria-selected="true"':' aria-selected="false"')+'>'+escapeHtml(b.t)+'</button>';
    }).join("");
  }

  function renderSort(){
    var box=document.getElementById("sortSeg");
    if(!box) return;
    box.innerHTML=SORTS.map(function(s){
      var on=sortMode===s.id;
      return '<button type="button" role="radio" data-sort="'+s.id+'"'+(on?' class="on" aria-checked="true"':' aria-checked="false"')+">"+s.label+"</button>";
    }).join("");
  }
  function renderTiles(){
    var all=tileList();
    var rows=visibleTiles();
    var meta=document.getElementById("listMeta");
    var scope=query?"검색 · ":(method?method+" · ":"");
    if(fxStat){
      meta.textContent=scope+fxStat+" 증가 "+all.length+"개 · 수치 높은 순";
    }else if(fxGroup){
      var gl=fxGroupById(fxGroup);
      meta.textContent=scope+(gl?gl.label:fxGroup)+" "+all.length+"개";
    }else if(query){
      meta.textContent="검색 결과 "+all.length+"개";
    }else if(!method) meta.textContent="전체 "+all.length+"개";
    else meta.textContent=method+" "+all.length+"개";
    var box=document.getElementById("tiles");
    box.innerHTML=rows.map(tileHtml).join("");
    var more=document.getElementById("moreBtn");
    if(!more) return;
    if(all.length>PAGE){
      more.hidden=false;
      if(expanded){
        more.setAttribute("data-more","collapse");
        more.setAttribute("aria-expanded","true");
        more.textContent="접기";
      }else{
        more.setAttribute("data-more","expand");
        more.setAttribute("aria-expanded","false");
        more.textContent="더보기 ("+(all.length-PAGE)+"개)";
      }
    }else{
      more.hidden=true;
      more.removeAttribute("data-more");
    }
  }

  function cookHtml(r){
    var ings=r.ingredients||[];
    var slots="";
    var btns="";
    var i, ing, color, ids, href, link;
    for(i=0;i<3;i++){
      ing=ings[i];
      color=SEGS[i];
      if(!ing){
        slots+='<div class="slot empty" style="--seg:#333846"><span class="no">재료 '+ (i+1) +'</span><span class="ph" aria-hidden="true"></span><span class="nm">비어 있음</span></div>';
        btns+='<button type="button" class="putBtn" disabled>재료 넣기</button>';
        continue;
      }
      ids=linkedIds(r, ing.name);
      href=ids?(ids.length===1?("#"+ids[0]):("#n-"+ing.name)):"";
      link=!!href;
      slots+='<div class="slot'+(link?" link":"")+'" style="--seg:'+color+'"'+(link?' data-href="'+escapeAttr(href)+'" role="link" tabindex="0"':'')+">"+
        '<span class="no">재료 '+(i+1)+"</span>"+iconHtml(ing.name)+
        '<span class="nm">'+escapeHtml(ing.name)+"</span></div>";
      btns+='<button type="button" class="putBtn'+(link?" link":"")+'"'+(link?' data-href="'+escapeAttr(href)+'"':'disabled')+">재료 넣기</button>";
    }

    var bar={sum:0, segs:[]}, acc=0;
    ings.forEach(function(ing, idx){
      var start=acc, visStart=Math.min(start,100), visEnd=Math.min(start+ing.ratio,100);
      var vis=Math.max(0, visEnd-visStart);
      bar.segs.push({ing:ing, idx:idx, start:start, visStart:visStart, vis:vis});
      acc+=ing.ratio;
    });
    bar.sum=acc;
    var segs="", ticks="";
    bar.segs.forEach(function(seg){
      if(seg.vis<=0) return;
      var cls="seg"+(seg.vis<18?" tight":"")+(seg.vis<10?" tiny":"");
      segs+='<div class="'+cls+'" style="left:'+seg.visStart+"%;width:"+seg.vis+"%;--seg:"+SEGS[seg.idx]+'"><span class="lbl"><span class="pct">'+fmtRatio(seg.ing.ratio)+'</span></span></div>';
      if(seg.visStart+seg.vis>0 && seg.visStart+seg.vis<100){
        ticks+='<span class="tick" style="left:'+(seg.visStart+seg.vis)+'%"></span>';
      }
    });
    var legend=ings.map(function(ing,idx){
      return '<span><i class="sw" style="--seg:'+SEGS[idx]+'"></i>'+escapeHtml(ing.name)+" "+fmtRatio(ing.ratio)+"</span>";
    }).join("");

    var masterBadge=r.master?'<span class="master">명장 전용</span>':"";
    var toolTxt=(r.tools||[]).join(", ");
    var facTxt=(r.facilities||[]).join(", ");
    var shown=toolTxt && facTxt ? (toolTxt+" · "+facTxt) : (toolTxt||facTxt);
    var toolVal=shown?escapeHtml(shown):"—";
    var v=volOf(r); var volVal=(v!=null)?(v+"개"):"—";

    var aria="비율 바. "+ings.map(function(ing){return ing.name+" "+fmtRatio(ing.ratio)}).join(", ");

    return (
      '<section class="cook" data-id="'+escapeAttr(r.id)+'" aria-label="'+escapeAttr(r.name)+' 요리창">'+
        '<div class="cookHd"><b>요리</b><button type="button" class="cookClose" data-close-id="'+escapeAttr(r.id)+'" aria-label="닫기">×</button></div>'+
        '<div class="field"><span class="lb">요리 방법</span><div class="val">'+escapeHtml(r.method)+"</div></div>"+
        '<div class="field"><span class="lb">요리 종류</span><div class="val">'+escapeHtml(r.name)+" "+masterBadge+"</div></div>"+
        '<div class="field"><span class="lb">필요 도구</span><div class="val tools">'+toolVal+"</div></div>"+
        '<div class="field"><span class="lb">24시간 거래</span><div class="val">'+escapeHtml(volVal)+"</div></div>"+
        effectHtml(r)+
        priceHtml(r)+
        '<div class="winBox"><div class="slotRow">'+slots+'</div><div class="btnRow">'+btns+"</div>"+
        '<div class="gaugeWrap">'+
          '<div class="gauge" role="img" aria-label="'+escapeAttr(aria)+'"><div class="gaugeTrack">'+segs+"</div>"+ticks+"</div>"+
          '<div class="gaugeLab"><b>비율</b><span>재료 넣기 버튼 위치 기준</span></div>'+
          '<div class="legend">'+legend+"</div>"+costHtml(r)+
        "</div></div>"+
      "</section>"
    );
  }

  function stackClass(n){
    if(n<=0) return "";
    if(n===1) return "cookStack stack-1";
    if(n===2) return "cookStack stack-2";
    return "cookStack stack-n";
  }

  function setHash(rec){
    if(!rec){
      if(location.hash) history.replaceState(null,"",location.pathname+location.search);
      return;
    }
    var href="#"+rec.id;
    if((location.hash||"")!==href) history.replaceState(null,"",href);
  }

  function cardEl(id){
    var stage=document.getElementById("stage");
    return stage.querySelector('.cook[data-id="'+cssEscape(id)+'"]');
  }

  function flashCard(id){
    var el=cardEl(id);
    if(!el) return;
    el.classList.remove("flash");
    void el.offsetWidth;
    el.classList.add("flash");
    el.scrollIntoView({block:"nearest",inline:"nearest",behavior:"smooth"});
  }

  function renderWindow(){
    var stage=document.getElementById("stage");
    stage.className=stackClass(stack.length);
    if(!stack.length){
      stage.innerHTML='<p class="emptyPick">요리를 고르면 재료와 비율이 여기에 나와요.</p>';
      return;
    }
    stage.innerHTML=stack.map(cookHtml).join("");
  }

  function selectRecipe(rec, opts){
    if(!rec) return;
    opts=opts||{};
    var already=-1, i;
    for(i=0;i<stack.length;i++){ if(stack[i].id===rec.id){ already=i; break; } }
    if(opts.append){
      if(already>=0){
        current=stack[already];
        setHash(current);
        renderTiles();
        flashCard(current.id);
        return;
      }
      stack.push(rec);
    }else if(already>=0 && !opts.replace){
      current=stack[already];
      setHash(current);
      renderTiles();
      renderWindow();
      flashCard(current.id);
      if(opts.mobileDetail && window.matchMedia("(max-width:760px)").matches){
        document.body.classList.add("mob-detail");
      }
      return;
    }else{
      stack=[rec];
    }
    current=rec;
    setHash(rec);
    renderTiles();
    renderWindow();
    if(opts&&opts.mobileDetail && window.matchMedia("(max-width:760px)").matches){
      document.body.classList.add("mob-detail");
    }
    if(opts.append || (opts.mobileDetail && window.matchMedia("(max-width:760px)").matches)){
      var cook=cardEl(rec.id);
      if(cook) cook.scrollIntoView({block:"start",behavior:"smooth"});
    }
  }

  function closeCard(id){
    stack=stack.filter(function(r){return r.id!==id});
    current=stack.length?stack[stack.length-1]:null;
    if(!current) document.body.classList.remove("mob-detail");
    setHash(current);
    renderTiles();
    renderWindow();
  }

  function goHref(href){
    if(!href||href.charAt(0)!=="#") return;
    var rec=findByHash(decodeURIComponent(href.slice(1)));
    if(rec) selectRecipe(rec, {append:true, mobileDetail:true});
  }

  function closeAc(){
    acOpen=false; acIdx=-1;
    var ac=document.getElementById("ac");
    var q=document.getElementById("q");
    ac.hidden=true; ac.innerHTML="";
    q.setAttribute("aria-expanded","false");
  }
  function renderAc(){
    var ac=document.getElementById("ac");
    var q=document.getElementById("q");
    if(!acHits.length){
      ac.hidden=false; acOpen=true;
      ac.innerHTML='<div class="none">맞는 요리가 없어요.</div>';
      q.setAttribute("aria-expanded","true");
      return;
    }
    ac.innerHTML=acHits.map(function(r,i){
      return '<button type="button" role="option" id="ac-'+i+'" data-i="'+i+'"'+(i===acIdx?' class="on" aria-selected="true"':' aria-selected="false"')+'><span class="nm">'+escapeHtml(r.name)+'</span><span class="md">'+escapeHtml(r.method)+'</span></button>';
    }).join("");
    ac.hidden=false; acOpen=true;
    q.setAttribute("aria-expanded","true");
    if(acIdx>=0) q.setAttribute("aria-activedescendant","ac-"+acIdx);
    else q.removeAttribute("aria-activedescendant");
  }
  function moveAc(dir){
    if(!acHits.length) return;
    if(acIdx<0) acIdx=dir>0?0:acHits.length-1;
    else acIdx=(acIdx+dir+acHits.length)%acHits.length;
    renderAc();
  }
  function pickAc(i){
    var rec=acHits[i];
    if(!rec) return;
    document.getElementById("q").value=rec.name;
    closeAc();
    selectRecipe(rec, {mobileDetail:true});
  }

  function bind(){
    var q=document.getElementById("q");
    var ac=document.getElementById("ac");
    q.addEventListener("input",function(){
      var v=q.value.trim();
      query=v;
      expanded=false;
      renderTiles();
      if(!v){ closeAc(); return; }
      acHits=searchHits(v,8);
      acIdx=acHits.length?0:-1;
      renderAc();
    });
    q.addEventListener("keydown",function(e){
      if(e.key==="ArrowDown"){ e.preventDefault(); if(!acOpen){ if(q.value.trim()){acHits=searchHits(q.value.trim(),8);acIdx=0;renderAc();} } else moveAc(1); }
      else if(e.key==="ArrowUp"){ e.preventDefault(); if(acOpen) moveAc(-1); }
      else if(e.key==="Enter"){
        if(acOpen&&acHits.length){ e.preventDefault(); pickAc(acIdx>=0?acIdx:0); }
      }else if(e.key==="Escape"){ closeAc(); }
    });
    ac.addEventListener("mousedown",function(e){
      var b=e.target.closest("button[data-i]"); if(!b) return;
      e.preventDefault();
      pickAc(+b.getAttribute("data-i"));
    });
    q.addEventListener("blur",function(){ setTimeout(closeAc,120); });

    document.getElementById("methods").addEventListener("click",function(e){
      var b=e.target.closest("button"); if(!b) return;
      method=b.getAttribute("data-method")||"";
      renderMethods();
      applyList();
    });
    document.getElementById("fxGroups").addEventListener("click",function(e){
      if(e.target.closest("[data-clear]")){ fxGroup=null; fxStat=null; applyList(); return; }
      var b=e.target.closest("button[data-group]"); if(!b) return;
      var id=b.getAttribute("data-group")||"";
      if(fxGroup===id){ fxGroup=null; fxStat=null; }
      else { fxGroup=id; fxStat=null; }
      applyList();
    });
    document.getElementById("fxStats").addEventListener("click",function(e){
      var b=e.target.closest("button[data-stat]"); if(!b) return;
      var s=b.getAttribute("data-stat")||"";
      fxStat=(s && s!==fxStat)?s:null;
      applyList();
    });
    document.getElementById("sortSeg").addEventListener("click",function(e){
      var b=e.target.closest("button[data-sort]"); if(!b) return;
      var id=b.getAttribute("data-sort")||"profit";
      if(sortMode===id) return;
      sortMode=id;
      expanded=false;
      renderSort();
      renderTiles();
    });
    document.getElementById("moreBtn").addEventListener("click",function(){
      var btn=document.getElementById("moreBtn");
      expanded=btn.getAttribute("data-more")==="expand";
      renderTiles();
    });
    document.getElementById("tiles").addEventListener("click",function(e){
      var b=e.target.closest("button[data-id]"); if(!b) return;
      var rec=(data.recipes||[]).filter(function(r){return r.id===b.getAttribute("data-id")})[0];
      selectRecipe(rec, {mobileDetail:true});
    });
    document.getElementById("stage").addEventListener("click",function(e){
      var fb=e.target.closest("[data-fee]");
      if(fb){
        e.preventDefault();
        FEE=+fb.getAttribute("data-fee")===5?5:4;
        try{ localStorage.setItem("mabi-recipe-fee",String(FEE)); }catch(err){}
        calcCache={}; renderTiles(); renderWindow();
        return;
      }
      var close=e.target.closest("[data-close-id]");
      if(close){
        e.preventDefault();
        closeCard(close.getAttribute("data-close-id"));
        return;
      }
      var el=e.target.closest("[data-href]"); if(!el) return;
      e.preventDefault();
      goHref(el.getAttribute("data-href"));
    });
    document.getElementById("stage").addEventListener("keydown",function(e){
      if(e.key!=="Enter"&&e.key!==" ") return;
      var el=e.target.closest("[data-href]"); if(!el) return;
      e.preventDefault();
      goHref(el.getAttribute("data-href"));
    });
    document.getElementById("backList").addEventListener("click",function(){
      document.body.classList.remove("mob-detail");
      document.getElementById("tiles").scrollIntoView({block:"start",behavior:"smooth"});
    });
    addEventListener("hashchange",function(){
      var rec=findByHash(decodeURIComponent((location.hash||"").replace(/^#/,"")));
      if(rec) selectRecipe(rec, {mobileDetail:true});
    });
  }

  Promise.all([
    fetch("recipes.json?v=7").then(function(r){return r.json()}),
    fetch("/assets/icons/icons.json").then(function(r){return r.ok?r.json():null}).catch(function(){return null})
  ]).then(function(res){
    data=res[0];
    if(res[1]&&res[1].icons) icons=res[1].icons;
    byName={};
    (data.recipes||[]).forEach(function(r){
      (byName[r.name]=byName[r.name]||[]).push(r.id);
    });
    bind();
    renderMethods();
    renderSort();
    var rec=findByHash(decodeURIComponent((location.hash||"").replace(/^#/,"")));
    if(!rec) rec=top10()[0]||null;
    if(rec && rec.method && method && rec.method!==method) method="";
    selectRecipe(rec, {mobileDetail:false});
    loadPrices();
  }).catch(function(){
    document.getElementById("stage").innerHTML='<p class="emptyPick">레시피 자료를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>';
  });
})();

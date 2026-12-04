(function(){
  var CHO=["ㄱ","ㄲ","ㄴ","ㄷ","ㄸ","ㄹ","ㅁ","ㅂ","ㅃ","ㅅ","ㅆ","ㅇ","ㅈ","ㅉ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"];
  var CHOSET={}; CHO.forEach(function(c){CHOSET[c]=1});
  var METHOD_ORDER=["혼합","저미기","삶기","찌기","끓이기","볶기","튀기기","굽기","반죽","면 만들기","파이 만들기","발효","잼 만들기","파스타 만들기","피자 만들기","수비드"];
  var SEGS=["#e3b34d","#5fc9b9","#e07a5f"];
  var TOP_N=10;
  var data=null, byName={}, icons={}, method="", current=null, stack=[], expanded=false;
  var acHits=[], acIdx=-1, acOpen=false;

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

  function top10(){
    return (data.recipes||[]).slice().sort(function(a,b){
      var dv=(b.vol_24h||0)-(a.vol_24h||0);
      if(dv) return dv;
      return a.name.localeCompare(b.name,"ko");
    }).slice(0, TOP_N);
  }
  function hasVol(r){ return r.vol_24h!=null; }
  function methodSort(a,b){
    var av=hasVol(a), bv=hasVol(b);
    if(av!==bv) return av?-1:1;
    if(av){
      var dv=(b.vol_24h||0)-(a.vol_24h||0);
      if(dv) return dv;
    }
    return a.name.localeCompare(b.name,"ko");
  }
  function methodList(m){
    return (data.recipes||[]).filter(function(r){return r.method===m}).sort(methodSort);
  }
  function tileList(){
    return method ? methodList(method) : top10();
  }
  function visibleTiles(){
    var rows=tileList();
    if(!method || expanded || rows.length<=TOP_N) return rows;
    var head=rows.slice(0, TOP_N);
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

  function renderTiles(){
    var all=tileList();
    var rows=visibleTiles();
    var meta=document.getElementById("listMeta");
    if(!method) meta.textContent="최근 24시간 거래 상위 "+all.length+"개";
    else meta.textContent=method+" "+all.length+"개";
    var box=document.getElementById("tiles");
    var html=rows.map(function(r){
      var on=current&&current.id===r.id;
      var label=escapeHtml(r.name);
      return '<button type="button" role="listitem" data-id="'+escapeAttr(r.id)+'"'+(on?' class="on" aria-current="true"':'')+">"+label+"</button>";
    }).join("");
    if(method && all.length>TOP_N){
      if(expanded){
        html+='<button type="button" class="more" data-more="collapse" aria-expanded="true">접기</button>';
      }else{
        html+='<button type="button" class="more" data-more="expand" aria-expanded="false">더보기 (+'+(all.length-rows.length)+')</button>';
      }
    }
    box.innerHTML=html;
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
    var volVal=(r.vol_24h!=null)?(r.vol_24h+"개"):"—";

    var aria="비율 바. "+ings.map(function(ing){return ing.name+" "+fmtRatio(ing.ratio)}).join(", ");

    return (
      '<section class="cook" data-id="'+escapeAttr(r.id)+'" aria-label="'+escapeAttr(r.name)+' 요리창">'+
        '<div class="cookHd"><b>요리</b><button type="button" class="cookClose" data-close-id="'+escapeAttr(r.id)+'" aria-label="닫기">×</button></div>'+
        '<div class="field"><span class="lb">요리 방법</span><div class="val">'+escapeHtml(r.method)+"</div></div>"+
        '<div class="field"><span class="lb">요리 종류</span><div class="val">'+escapeHtml(r.name)+" "+masterBadge+"</div></div>"+
        '<div class="field"><span class="lb">필요 도구</span><div class="val tools">'+toolVal+"</div></div>"+
        '<div class="field"><span class="lb">24시간 거래</span><div class="val">'+escapeHtml(volVal)+"</div></div>"+
        '<div class="winBox"><div class="slotRow">'+slots+'</div><div class="btnRow">'+btns+"</div>"+
        '<div class="gaugeWrap">'+
          '<div class="gauge" role="img" aria-label="'+escapeAttr(aria)+'"><div class="gaugeTrack">'+segs+"</div>"+ticks+"</div>"+
          '<div class="gaugeLab"><b>비율</b><span>재료 넣기 버튼 위치 기준</span></div>'+
          '<div class="legend">'+legend+"</div>"+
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
      expanded=false;
      document.body.classList.remove("mob-detail");
      renderMethods();
      var list=tileList();
      if(current && list.some(function(r){return r.id===current.id})){
        renderTiles(); renderWindow();
      }else{
        selectRecipe(list[0]||null, {mobileDetail:false});
        if(!list[0]){ current=null; stack=[]; renderTiles(); renderWindow(); setHash(null); }
      }
    });
    document.getElementById("tiles").addEventListener("click",function(e){
      var more=e.target.closest("button[data-more]");
      if(more){
        expanded=more.getAttribute("data-more")==="expand";
        renderTiles();
        return;
      }
      var b=e.target.closest("button[data-id]"); if(!b) return;
      var rec=(data.recipes||[]).filter(function(r){return r.id===b.getAttribute("data-id")})[0];
      selectRecipe(rec, {mobileDetail:true});
    });
    document.getElementById("stage").addEventListener("click",function(e){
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
    fetch("recipes.json?v=5").then(function(r){return r.json()}),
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
    var rec=findByHash(decodeURIComponent((location.hash||"").replace(/^#/,"")));
    if(!rec) rec=top10()[0]||null;
    if(rec && rec.method && method && rec.method!==method) method="";
    selectRecipe(rec, {mobileDetail:false});
  }).catch(function(){
    document.getElementById("stage").innerHTML='<p class="emptyPick">레시피 자료를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>';
  });
})();

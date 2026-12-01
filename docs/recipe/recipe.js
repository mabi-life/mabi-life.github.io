(function(){
  var CHO=["ㄱ","ㄲ","ㄴ","ㄷ","ㄸ","ㄹ","ㅁ","ㅂ","ㅃ","ㅅ","ㅆ","ㅇ","ㅈ","ㅉ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"];
  var CHOSET={}; CHO.forEach(function(c){CHOSET[c]=1});
  var METHOD_ORDER=["혼합","저미기","삶기","끓이기","볶기","굽기","반죽","발효","잼 만들기","파스타 만들기","피자 만들기"];
  var data=null, byName={}, q="", method="", sort="name", timer=null;

  function chosung(s){
    var out="", i, c, code;
    for(i=0;i<s.length;i++){
      c=s.charAt(i);
      if(/\s/.test(c)) continue;
      code=s.charCodeAt(i);
      if(code>=0xAC00&&code<=0xD7A3) out+=CHO[Math.floor((code-0xAC00)/588)];
      else out+=c;
    }
    return out;
  }
  function compact(s){return String(s||"").replace(/\s+/g,"").toLowerCase()}
  function isChosungQuery(s){
    var t=compact(s); if(!t) return false;
    for(var i=0;i<t.length;i++){ if(!CHOSET[t.charAt(i)]) return false; }
    return true;
  }
  function matches(r, query){
    if(!query) return true;
    var n=r.name, cn=compact(n), cq=compact(query);
    if(cn.indexOf(cq)!==-1) return true;
    if(chosung(n).indexOf(chosung(query))!==-1 && (isChosungQuery(query) || chosung(query).length>=2)) return true;
    for(var i=0;i<r.ingredients.length;i++){
      var nm=r.ingredients[i].name;
      if(compact(nm).indexOf(cq)!==-1) return true;
      if(isChosungQuery(query) && chosung(nm).indexOf(chosung(query))!==-1) return true;
    }
    if(compact(r.method).indexOf(cq)!==-1) return true;
    return false;
  }
  function fmtRatio(v){
    return (Number.isInteger(v)?v:String(v))+"%";
  }
  function ingLink(cur, ing){
    var ids=byName[ing.name];
    if(!ids||!ids.length) return escapeHtml(ing.name);
    var others=ids.filter(function(id){return id!==cur.id});
    if(!others.length && ids.length===1 && ids[0]===cur.id) return escapeHtml(ing.name);
    var href=(ids.length===1)?("#"+ids[0]):("#n-"+ing.name);
    return '<a href="'+escapeAttr(href)+'">'+escapeHtml(ing.name)+"</a>";
  }
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  function escapeAttr(s){return escapeHtml(s)}

  function visible(){
    var list=(data&&data.recipes)||[];
    var rows=list.filter(function(r){
      if(method && r.method!==method) return false;
      return matches(r,q);
    });
    rows.sort(function(a,b){
      if(sort==="vol"){
        var dv=(b.vol_24h||0)-(a.vol_24h||0);
        if(dv) return dv;
      }
      var n=a.name.localeCompare(b.name,"ko");
      if(n) return n;
      return a.method.localeCompare(b.method,"ko");
    });
    return rows;
  }

  function render(){
    var rows=visible();
    var box=document.getElementById("list");
    var cnt=document.getElementById("cnt");
    var total=(data.recipes||[]).length;
    cnt.textContent= rows.length===total ? "레시피 "+total+"개" : total+"개 가운데 "+rows.length+"개";
    if(!rows.length){
      box.innerHTML='<li class="empty">조건에 맞는 레시피가 없어요. 검색어나 방법을 바꿔 보세요.</li>';
      return;
    }
    box.innerHTML=rows.map(function(r){
      var sum=r.ingredients.reduce(function(a,i){return a+i.ratio},0);
      var ings=r.ingredients.map(function(ing){
        return "<tr><td>"+ingLink(r,ing)+"</td><td>"+fmtRatio(ing.ratio)+' <span class="src">출처 표기값</span></td></tr>';
      }).join("");
      var badges='<span class="badge warn">게임 확인 전</span>';
      if(r.master) badges+='<span class="badge master">명장 전용</span>';
      badges+='<span class="badge method">'+escapeHtml(r.method)+"</span>";
      var vol=r.vol_24h==null?"":'<p class="vol">최근 24시간 거래 '+r.vol_24h+"개</p>";
      var sumNote=sum===100?"":'<p class="sumNote">비율 합 '+fmtRatio(sum)+" · 출처 표기값을 그대로 두었어요.</p>";
      var masterNote=r.master&&r.master_note?'<p class="masterNote">'+escapeHtml(r.master_note)+"</p>":"";
      return '<li class="card" id="'+escapeAttr(r.id)+'" data-name="'+escapeAttr(r.name)+'">'+
        '<div class="badges">'+badges+"</div>"+
        "<h2>"+escapeHtml(r.name)+"</h2>"+vol+
        '<table class="ings"><thead><tr><th>재료</th><th>비율 (출처 표기값)</th></tr></thead><tbody>'+ings+"</tbody></table>"+
        sumNote+masterNote+"</li>";
    }).join("");
    applyHash(false);
  }

  function revealHash(scroll){
    var hash=decodeURIComponent((location.hash||"").replace(/^#/,""));
    if(!hash || !data){ applyHash(scroll); return; }
    var names=[];
    if(hash.indexOf("n-")===0) names.push(hash.slice(2));
    else {
      var rec=(data.recipes||[]).filter(function(r){return r.id===hash})[0];
      if(rec) names.push(rec.name);
    }
    var shown=visible();
    var ok=names.some(function(name){
      return shown.some(function(r){return r.name===name || r.id===hash});
    });
    if(!ok && names.length){
      q=""; method=""; sort=document.getElementById("sort").value;
      document.getElementById("q").value="";
      document.querySelectorAll("#methods button").forEach(function(x){
        x.classList.toggle("on",(x.getAttribute("data-method")||"")==="");
      });
      render();
    }
    applyHash(scroll);
  }

  function applyHash(scroll){

    var hash=decodeURIComponent((location.hash||"").replace(/^#/,""));
    document.querySelectorAll(".card.hi").forEach(function(el){el.classList.remove("hi")});
    if(!hash) return;
    var targets=[];
    if(hash.indexOf("n-")===0){
      var name=hash.slice(2);
      document.querySelectorAll('.card[data-name="'+cssEscape(name)+'"]').forEach(function(el){targets.push(el)});
    }else{
      var el=document.getElementById(hash);
      if(el) targets.push(el);
    }
    targets.forEach(function(el){el.classList.add("hi")});
    if(scroll && targets[0]) targets[0].scrollIntoView({block:"start",behavior:"smooth"});
  }
  function cssEscape(s){
    if(window.CSS&&CSS.escape) return CSS.escape(s);
    return s.replace(/"/g,'\\"');
  }

  function renderMethods(){
    var set={};
    (data.recipes||[]).forEach(function(r){set[r.method]=1});
    var methods=METHOD_ORDER.filter(function(m){return set[m]});
    Object.keys(set).forEach(function(m){ if(methods.indexOf(m)<0) methods.push(m); });
    var box=document.getElementById("methods");
    var btns=[{v:"",t:"전체"}].concat(methods.map(function(m){return {v:m,t:m}}));
    box.innerHTML=btns.map(function(b){
      return '<button type="button" data-method="'+escapeAttr(b.v)+'"'+(b.v===method?' class="on"':'')+">"+escapeHtml(b.t)+"</button>";
    }).join("");
  }

  function bind(){
    document.getElementById("q").addEventListener("input",function(e){
      q=e.target.value;
      clearTimeout(timer);
      timer=setTimeout(render,80);
    });
    document.getElementById("sort").addEventListener("change",function(e){
      sort=e.target.value; render();
    });
    document.getElementById("methods").addEventListener("click",function(e){
      var b=e.target.closest("button"); if(!b) return;
      method=b.getAttribute("data-method")||"";
      document.querySelectorAll("#methods button").forEach(function(x){x.classList.toggle("on",x===b)});
      render();
    });
    document.getElementById("list").addEventListener("click",function(e){
      var a=e.target.closest("a"); if(!a) return;
      var href=a.getAttribute("href")||"";
      if(href.charAt(0)!=="#") return;
      e.preventDefault();
      history.replaceState(null,"",href);
      revealHash(true);
    });
    addEventListener("hashchange",function(){revealHash(true)});
  }

  fetch("recipes.json?v=1").then(function(r){return r.json()}).then(function(j){
    data=j;
    byName={};
    (j.recipes||[]).forEach(function(r){
      (byName[r.name]=byName[r.name]||[]).push(r.id);
    });
    renderMethods();
    bind();
    render();
    if(location.hash) revealHash(true);
  }).catch(function(){
    document.getElementById("list").innerHTML='<li class="empty">레시피 자료를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</li>';
  });
})();

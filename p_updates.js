/* 업데이트 현황: 다음 버전 대기 → 검토 중 → 올라간 것(버전별)을 한 줄씩 보고 "봤어요"를 표시한다.
   내용 원본은 data/updates.json (sync_hub.py가 올림). 강제 업데이트 번호만 지금 값을 바로 읽는다. */
(function(){
  var KEY='ss_updates_seen', filter='all', open={};
  // ponytail: "봤어요"는 이 기기에만 저장(localStorage). 폰·PC에서 함께 보려면 서버 저장 함수를 더한다.
  function load(){try{return JSON.parse(localStorage.getItem(KEY))||{}}catch(e){return {}}}
  var ST={next:['다음 버전 대기','warn'],review:['검토 중','warn'],live:['게시됨','good'],old:['옛 버전','']};
  window.PAGES.updates={render:async function(root,ctx){
    var esc=ctx.esc, doc=await ctx.getDoc('updates',true), d=doc.body||{}, V=d.versions||[], seen=load();
    var force=null, ideas=[];
    try{var r=await ctx.sb.rpc('get_app_update');if(!r.error&&r.data)force=r.data}catch(e){}
    try{ideas=((await ctx.getDoc('roadmap',true)).body||{}).items||[]}catch(e){}
    function id(v,it){return (v.code||'next')+'|'+it.t}
    function first(s){var x=V.filter(function(v){return v.state===s})[0];return x?(x.code?x.code+'번':x.items.length+'가지'):'없음'}
    if(!Object.keys(open).length) V.forEach(function(v,i){if(v.state==='next'||v.state==='review'||(v.state==='live'&&V[i-1]&&V[i-1].state!=='live'))open[v.code||'next']=true});
    function draw(){
      var h='<style>'+
        '.up-v{margin-bottom:8px;padding:0}.up-v summary{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:12px 14px;cursor:pointer}'+
        '.up-v summary b{font-size:15px}.up-v summary .cnt{margin-left:auto;font-size:12px;font-variant-numeric:tabular-nums;color:var(--ink-soft)}'+
        '.up-log{padding:0 14px 8px;font-size:12.5px;color:var(--ink-soft)}'+
        '.up-i{display:flex;gap:12px;align-items:flex-start;padding:10px 14px;border-top:1px solid var(--line);cursor:pointer}.up-i:hover{background:var(--surface-2)}'+
        '.up-i input{width:20px;height:20px;flex:none;margin:1px 0 0;accent-color:var(--accent)}.up-i small{display:block;color:var(--ink-soft);font-size:12.5px;margin-top:2px}'+
        '.up-i.on .tx{color:var(--ink-soft);text-decoration:line-through}'+
        '.up-fl{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0 10px}.up-fl button{border:1px solid var(--line);border-radius:99px;padding:5px 13px;font-size:12.5px;font-weight:600;background:var(--surface);color:var(--ink-soft)}.up-fl button[aria-pressed="true"]{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}'+
        '</style>'+
        '<h1 class="pt">업데이트 현황</h1><p class="sub">버전 상태를 마지막으로 확인한 때: '+esc(d.checked||'-')+' · "봤어요" 표시는 이 기기에만 남아요</p>'+
        '<div class="grid g4">'+
          '<div class="tile"><b>다음 버전 대기</b><span>'+first('next')+'</span></div>'+
          '<div class="tile"><b>앱 가게 검토 중</b><span>'+first('review')+'</span></div>'+
          '<div class="tile"><b>가장 새로 게시됨</b><span>'+first('live')+'</span></div>'+
          '<div class="tile"><b>강제 업데이트 번호(지금)</b><span>'+(force?esc(force.min)+'번':'못 읽음')+'</span></div></div>'+
        '<div class="up-fl">'+[['all','전체'],['unseen','아직 안 본 것'],['next','다음 버전 대기'],['review','검토 중'],['live','게시됨'],['old','옛 버전']].map(function(f){return '<button type="button" data-f="'+f[0]+'" aria-pressed="'+(f[0]===filter)+'">'+f[1]+'</button>'}).join('')+'</div>';
      var shown=0;
      V.forEach(function(v){
        if(filter!=='all'&&filter!=='unseen'&&v.state!==filter) return;
        var items=v.items.filter(function(it){return filter!=='unseen'||!seen[id(v,it)]});
        if(filter==='unseen'&&!items.length) return;
        shown++;
        var k=v.code||'next', n=v.items.filter(function(it){return seen[id(v,it)]}).length, s=ST[v.state]||['',''];
        h+='<details class="card up-v" data-k="'+k+'"'+(open[k]?' open':'')+'><summary><b>'+(v.code?v.code+'번 ('+esc(v.name)+')':esc(v.name))+'</b><span class="chip '+s[1]+'">'+s[0]+'</span><span class="muted" style="font-size:12px">'+esc(v.date)+'</span><span class="cnt">본 것 '+n+' / '+v.items.length+'</span></summary>'+
          '<div class="up-log">'+esc(v.log)+'</div>'+
          (items.length?items.map(function(it){var on=!!seen[id(v,it)];return '<label class="up-i'+(on?' on':'')+'"><input type="checkbox" data-id="'+esc(id(v,it))+'"'+(on?' checked':'')+'><span><span class="tx">'+esc(it.t)+'</span>'+(it.w?'<small>보는 곳: '+esc(it.w)+'</small>':'')+'</span></label>'}).join(''):'<div class="up-i muted">눈에 띄는 변화 없음</div>')+
          '</details>';
      });
      if(!shown) h+='<p class="muted">해당하는 것이 없어요.</p>';
      h+='<div class="sec-h">「업데이트 예정」에 적어 둔 것 '+ideas.length+'개</div><div class="card">'+(ideas.length?ideas.map(function(i){return '<div style="padding:3px 0">'+esc(i[0])+'</div>'}).join(''):'<span class="muted">없음</span>')+'<a href="#/roadmap">자세한 내용 보기</a></div>';
      root.innerHTML=h;
      root.querySelectorAll('.up-fl button').forEach(function(b){b.onclick=function(){filter=b.dataset.f;draw()}});
      root.querySelectorAll('details[data-k]').forEach(function(x){x.ontoggle=function(){open[x.dataset.k]=x.open}});
      root.querySelectorAll('input[data-id]').forEach(function(c){c.onchange=function(){
        if(c.checked)seen[c.dataset.id]=1;else delete seen[c.dataset.id];
        try{localStorage.setItem(KEY,JSON.stringify(seen))}catch(e){}
        draw();
      }});
    }
    draw();
  }};
})();

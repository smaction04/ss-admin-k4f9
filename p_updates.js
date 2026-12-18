/* 앱 버전: 아직 안 올림 → 검토 중 → 업데이트 대기 중 → 현재 버전 → 지난 버전을 한 줄씩 보고 "봤어요"를 표시한다.
   내용 원본은 data/updates.json (sync_hub.py가 올림). 현재 버전은 updates.json의 cur, 꼭 업데이트 설정은 지금 값을 바로 읽는다. */
(function(){
  var KEY='ss_updates_seen', filter='wait', open={};
  // ponytail: "봤어요"는 이 기기에만 저장(localStorage). 폰·PC에서 함께 보려면 서버 저장 함수를 더한다.
  function load(){try{return JSON.parse(localStorage.getItem(KEY))||{}}catch(e){return {}}}
  var ST={next:['아직 안 올림','warn'],review:['검토 중','warn'],wait:['업데이트 대기 중','warn'],cur:['현재 버전','good'],old:['지난 버전','']};
  window.PAGES.updates={render:async function(root,ctx){
    var esc=ctx.esc, doc=await ctx.getDoc('updates',true), d=doc.body||{}, V=d.versions||[], seen=load();
    var min=await ctx.getMin(), cur=d.cur||0;
    // 12/18: 업데이트 뒤 앱에 한 번 뜨는 "바뀐 것" 창의 글. 대표가 [확인]을 눌러야 앱에 보인다(db/0189).
    var notes=[];try{var nr=await ctx.sb.rpc('admin_release_note_list');notes=nr.data||[]}catch(e){}
    var nextCode=Math.max.apply(null,V.map(function(v){return v.code||0}).concat([cur]))+1;
    function kind(v){if(v.state!=='live')return v.state;return cur&&v.code>cur?'wait':cur&&v.code===cur?'cur':'old'}
    function id(v,it){return (v.code||'next')+'|'+it.t}
    function first(s){var x=V.filter(function(v){return v.state===s})[0];return x?(x.code?'v'+x.code:x.items.length+'가지'):'없음'}
    if(!Object.keys(open).length) V.forEach(function(v,i){if(kind(v)!=='old')open[v.code||'next']=true});
    function draw(){
      var vi=ctx.verInfo(V,cur), wait=V.filter(function(v){return v.state==='next'})[0];
      var h='<style>'+
        '.up-v{margin-bottom:8px;padding:0}.up-v summary{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:12px 14px;cursor:pointer}'+
        '.up-v summary b{font-size:15px}.up-v summary .cnt{margin-left:auto;font-size:12px;font-variant-numeric:tabular-nums;color:var(--ink-soft)}'+
        '.up-log{padding:0 14px 8px;font-size:12.5px;color:var(--ink-soft)}'+
        '.up-i{display:flex;gap:12px;align-items:flex-start;padding:10px 14px;border-top:1px solid var(--line);cursor:pointer}.up-i:hover{background:var(--surface-2)}'+
        '.up-i input{width:20px;height:20px;flex:none;margin:1px 0 0;accent-color:var(--accent)}.up-i small{display:block;color:var(--ink-soft);font-size:12.5px;margin-top:2px}'+
        '.up-i.on .tx{color:var(--ink-soft);text-decoration:line-through}'+
        '.up-fl{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0 10px}.up-fl button{border:1px solid var(--line);border-radius:99px;padding:5px 13px;font-size:12.5px;font-weight:600;background:var(--surface);color:var(--ink-soft)}.up-fl button[aria-pressed="true"]{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}'+
        '</style>'+
        '<h1 class="pt">'+esc(vi.label)+'</h1><p class="sub">버전 상태를 마지막으로 확인한 때: '+esc(d.checked||'-')+(min?' · v'+min+'보다 낮은 앱은 꼭 업데이트해야 해요':'')+' · "봤어요" 표시는 이 기기에만 남아요</p>'+
        '<div class="grid g4">'+
          '<div class="tile"><b>현재 버전</b><span>'+vi.c+'</span></div>'+
          '<div class="tile"><b>업데이트 대기 중</b><span>'+vi.w+'</span></div>'+
          '<div class="tile"><b>아직 안 올림</b><span>'+vi.n+' · '+(wait?wait.items.length:0)+'가지</span></div>'+
          '<div class="tile"><b>앱 가게 검토 중</b><span>'+first('review')+'</span></div></div>'+
        (function(){var n=notes.filter(function(x){return x.code===nextCode})[0], nv=V.filter(function(v){return v.state==='next'})[0];
          var txt=n?n.body:(nv?nv.items.map(function(it){return '· '+it.t}).join('\n'):'');
          return '<div class="card" id="rn"><b>v'+nextCode+' 업데이트 뒤 앱에 한 번 뜨는 창</b> '+(n&&n.approved_at?'<span class="chip good">확인함 · 손님에게 보임</span>':'<span class="chip warn">확인 전 · 손님에게 안 보임</span>')+
          '<div class="muted sm">[확인]은 대표 계정만 누를 수 있어요. 새 버전으로 처음 켠 손님에게 "이번 업데이트에서 바뀐 것" 제목으로 한 번 떠요. 글을 고치면 다시 확인을 눌러야 보여요. 1000자까지.</div>'+
          '<textarea id="rn_body" maxlength="1000" rows="6" style="width:100%;margin-top:8px;padding:8px;box-sizing:border-box">'+esc(txt)+'</textarea>'+
          '<div style="margin-top:8px"><button class="btn" id="rn_save">글만 저장</button> <button class="btn" id="rn_ok">확인 — 손님에게 보이기</button></div></div>'})()+
        '<div class="up-fl">'+[['wait','현재·대기 중'],['unseen','아직 안 본 것'],['old','지난 버전'],['all','전체']].map(function(f){return '<button type="button" data-f="'+f[0]+'" aria-pressed="'+(f[0]===filter)+'">'+f[1]+'</button>'}).join('')+'</div>';
      var shown=0;
      V.forEach(function(v){
        if(filter!=='all'&&filter!=='unseen'&&(filter==='wait')===(kind(v)==='old')) return;
        var items=v.items.filter(function(it){return filter!=='unseen'||!seen[id(v,it)]});
        if(filter==='unseen'&&!items.length) return;
        shown++;
        var k=v.code||'next', n=v.items.filter(function(it){return seen[id(v,it)]}).length, s=ST[kind(v)]||['',''];
        h+='<details class="card up-v" data-k="'+k+'"'+(open[k]?' open':'')+'><summary><b>'+(v.code?'v'+v.code:vi.n)+'</b><span class="chip '+s[1]+'">'+s[0]+'</span><span class="muted" style="font-size:12px">'+esc(v.date)+'</span><span class="cnt">본 것 '+n+' / '+v.items.length+'</span></summary>'+
          '<div class="up-log">'+esc(v.log)+'</div>'+
          (items.length?items.map(function(it){var on=!!seen[id(v,it)];return '<label class="up-i'+(on?' on':'')+'"><input type="checkbox" data-id="'+esc(id(v,it))+'"'+(on?' checked':'')+'><span><span class="tx">'+esc(it.t)+'</span>'+(it.w?'<small>보는 곳: '+esc(it.w)+'</small>':'')+'</span></label>'}).join(''):'<div class="up-i muted">눈에 띄는 변화 없음</div>')+
          '</details>';
      });
      if(!shown) h+='<p class="muted">해당하는 것이 없어요.</p>';
      root.innerHTML=h;
      ['rn_save','rn_ok'].forEach(function(k){var x=root.querySelector('#'+k);if(x)x.onclick=async function(){
        var body=root.querySelector('#rn_body').value.trim();if(!body){alert('글을 적어 주세요');return}
        var r=await ctx.sb.rpc('admin_release_note_save',{p_code:nextCode,p_body:body,p_approve:k==='rn_ok'});
        if(r.error){alert('저장 못 함: '+r.error.message);return}
        notes=(await ctx.sb.rpc('admin_release_note_list')).data||[];draw()}});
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

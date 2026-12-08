/* 협업: 선민·태욱이 같이 보는 할 일 판(2026-12-08). 화면을 반으로 나눠 왼쪽 선민·오른쪽 태욱.
   맨 위 "서로 확인": 한 사람이 "확인 요청"으로 올린 일을 다른 사람이 통과(→끝) 또는 다시 고쳐 줘(→하는 중).
   같은 화면을 다른 사람이 이미 "하는 중"이면 저장 전에 경고. 서버 함수 admin_collab_*(db/0132·0133).
   내 이름은 collab_people(이메일→이름)에서 온다. 30초마다 새로 불러오고, 입력 중이면 쉰다. */
(function(){
  var PEOPLE=['선민','태욱'];
  var ST=[['doing','하는 중','warn'],['review','확인 요청','bad'],['todo','할 일','']];
  window.PAGES.collab={render:async function(root,ctx){
    var esc=ctx.esc,sb=ctx.sb,list=[],me=null,timer=null,busy=false;
    function dt(s){return s?new Date(s).toLocaleString('ko-KR',{hour12:false,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):''}
    function other(n){return n==='선민'?'태욱':'선민'}
    function same(a,b){return a&&b&&a.trim().toLowerCase()===b.trim().toLowerCase()}
    function clash(id,screen,owner,status){
      if(status!=='doing'||!(screen||'').trim())return null;
      return list.find(function(x){return x.id!==id&&x.status==='doing'&&same(x.screen,screen)&&x.owner!==owner})||null;
    }
    function opts(arr,cur){return arr.map(function(v){return '<option'+(v===cur?' selected':'')+'>'+esc(v)+'</option>'}).join('')}
    function stOpts(cur){return ST.map(function(s){return '<option value="'+s[0]+'"'+(s[0]===cur?' selected':'')+'>'+s[1]+'</option>'}).join('')}
    async function save(id,title,screen,owner,status){
      var c=clash(id,screen,owner,status);
      if(c&&!confirm('"'+c.screen+'" 화면은 '+c.owner+' 님이 이미 하는 중이에요 ("'+c.title+'").\n겹칠 수 있어요. 그래도 저장할까요?'))return false;
      var r=await sb.rpc('admin_collab_save',{p_id:id,p_title:title,p_screen:screen,p_owner:owner,p_status:status});
      if(r.error){alert('저장하지 못했어요: '+r.error.message);return false}
      return true;
    }
    function comments(t){
      return (t.comments||[]).map(function(m){
        return '<div class="cm"><span class="muted sm">'+esc(m.author_name||String(m.author||'').split('@')[0])+' · '+esc(dt(m.created_at))+'</span><div class="cm-b">'+ctx.md(m.body)+'</div></div>';
      }).join('');
    }
    function card(t){
      var c=clash(t.id,t.screen,t.owner,t.status),done=t.status==='done';
      return '<div class="card cb p-'+(t.owner==='태욱'?'t':'s')+'" data-id="'+t.id+'">'+
        '<div><b class="cb-title">'+esc(t.title)+'</b>'+(t.screen?' <span class="chip">화면 '+esc(t.screen)+'</span>':'')+
        (c?' <span class="chip bad">겹침: '+esc(c.owner)+' 님도 하는 중</span>':'')+
        (done?' <span class="chip good">끝'+(t.checked_by?' · '+esc(t.checked_by)+' 확인':'')+'</span>':'')+'</div>'+
        '<div class="muted sm">'+esc(dt(t.updated_at))+' 바뀜</div>'+
        '<div class="cb-row">'+(done?'':'<label class="sm muted">상태 <select data-k="status">'+stOpts(t.status)+'</select></label>')+
        '<label class="sm muted">담당 <select data-k="owner">'+opts(PEOPLE,t.owner)+'</select></label>'+
        '<button class="btn" data-a="del">지우기</button></div>'+comments(t)+
        '<div class="cb-row"><textarea data-k="cm" rows="1" maxlength="2000" placeholder="댓글 남기기"></textarea><button class="btn" data-a="cm">보내기</button></div></div>';
    }
    function reviewHalf(checker){
      var g=list.filter(function(t){return t.status==='review'&&t.owner===other(checker)});
      var mine=me===checker;
      var h='<div class="rv-half p-'+(checker==='태욱'?'t':'s')+'"><div class="rv-h">'+esc(checker)+'이 확인할 것 <span class="muted sm">('+esc(other(checker))+'이 올린 확인 요청 '+g.length+'건)</span></div>';
      if(!g.length)h+='<div class="muted sm">없어요</div>';
      g.forEach(function(t){
        h+='<div class="rv-item" data-id="'+t.id+'"><b>'+esc(t.title)+'</b>'+(t.screen?' <span class="chip">화면 '+esc(t.screen)+'</span>':'')+
          '<div class="muted sm">'+esc(dt(t.updated_at))+' 요청</div>'+
          (mine?'<div class="cb-row"><input data-k="note" maxlength="500" placeholder="한마디 (고칠 곳 등, 안 써도 돼요)" style="flex:1;min-width:160px">'+
            '<button class="btn primary" data-a="ok">통과</button><button class="btn" data-a="no">다시 고쳐 줘</button></div>'
            :'<div class="muted sm">'+esc(checker)+' 님이 확인할 차례예요</div>')+'</div>';
      });
      return h+'</div>';
    }
    function column(name){
      var mine=list.filter(function(t){return t.owner===name}),h='<div class="col p-'+(name==='태욱'?'t':'s')+'"><div class="col-h">'+esc(name)+(me===name?' <span class="muted sm">(나)</span>':'')+'</div>';
      ST.forEach(function(s){
        var g=mine.filter(function(t){return t.status===s[0]});
        h+='<div class="grp-c"><div class="grp-h"><span class="chip '+s[2]+'">'+s[1]+'</span> '+g.length+'건</div>'+(g.length?g.map(card).join(''):'<div class="muted sm">없어요</div>')+'</div>';
      });
      var d=mine.filter(function(t){return t.status==='done'});
      return h+'<details class="grp-c"><summary><span class="chip good">끝</span> '+d.length+'건</summary>'+d.map(card).join('')+'</details></div>';
    }
    function draw(){
      var keep=(root.querySelector('#cl_new_owner')||{}).value||me||'선민';
      var h='<div class="card"><b>새 할 일</b><div class="muted sm">다 하면 상태를 "확인 요청"으로 바꿔 주세요. 그러면 상대가 위의 "서로 확인"에서 통과시켜요.'+
        (me?' · 지금 '+esc(me)+' 님으로 들어와 있어요':' · 이 계정은 이름표가 없어 "서로 확인" 단추를 못 눌러요')+'</div>'+
        '<input id="cl_new_title" maxlength="300" placeholder="무엇을 (예: 홈 화면 버튼 간격 맞추기)">'+
        '<div class="cb-row"><input id="cl_new_screen" maxlength="80" placeholder="어느 화면 (예: 홈)" style="flex:1">'+
        '<label class="sm muted">담당 <select id="cl_new_owner">'+opts(PEOPLE,keep)+'</select></label>'+
        '<label class="sm muted">상태 <select id="cl_new_status">'+stOpts('todo')+'</select></label>'+
        '<button class="btn primary" id="cl_add">추가</button></div></div>'+
        '<div class="card rv"><b>서로 확인</b><div class="rv-grid">'+reviewHalf('선민')+reviewHalf('태욱')+'</div></div>'+
        '<div class="cols">'+column('선민')+column('태욱')+'</div>';
      root.querySelector('#cl').innerHTML=h;
      bind();
    }
    function bind(){
      var box=root.querySelector('#cl');
      box.querySelector('#cl_add').onclick=async function(){
        var b=this,ti=box.querySelector('#cl_new_title'),t=ti.value.trim();
        if(!t){ti.focus();return}
        b.disabled=true;
        var ok=await save(null,t,box.querySelector('#cl_new_screen').value,box.querySelector('#cl_new_owner').value,box.querySelector('#cl_new_status').value);
        b.disabled=false;
        if(ok){ti.value='';box.querySelector('#cl_new_screen').value='';load()}
      };
      box.querySelectorAll('.rv-item').forEach(function(el){
        el.querySelectorAll('[data-a=ok],[data-a=no]').forEach(function(b){
          b.onclick=async function(){
            b.disabled=true;
            var r=await sb.rpc('admin_collab_review',{p_id:Number(el.dataset.id),p_ok:b.dataset.a==='ok',p_note:el.querySelector('[data-k=note]').value});
            if(r.error){alert('저장하지 못했어요: '+r.error.message);b.disabled=false;return}
            load();
          };
        });
      });
      box.querySelectorAll('.cb').forEach(function(el){
        var t=list.find(function(x){return x.id===Number(el.dataset.id)});
        el.querySelectorAll('select[data-k]').forEach(function(s){
          s.onchange=async function(){
            var v={status:t.status,owner:t.owner};v[s.dataset.k]=s.value;
            if(!(await save(t.id,t.title,t.screen,v.owner,v.status)))s.value=t[s.dataset.k];
            load();
          };
        });
        el.querySelector('[data-a=del]').onclick=async function(){
          if(!confirm('"'+t.title+'" 할 일과 댓글을 지울까요?'))return;
          var r=await sb.rpc('admin_collab_delete',{p_id:t.id});
          if(r.error)alert('지우지 못했어요: '+r.error.message);
          load();
        };
        el.querySelector('[data-a=cm]').onclick=async function(){
          var ta=el.querySelector('textarea[data-k=cm]'),v=ta.value.trim();
          if(!v){ta.focus();return}
          this.disabled=true;
          var r=await sb.rpc('admin_collab_comment',{p_task:t.id,p_body:v});
          if(r.error){alert('댓글을 못 남겼어요: '+r.error.message);this.disabled=false;return}
          load();
        };
      });
    }
    async function load(show){
      if(busy)return;busy=true;
      var box=root.querySelector('#cl');
      try{
        if(show)box.innerHTML='<div class="muted">불러오는 중…</div>';
        var r=await sb.rpc('admin_collab_list');
        if(r.error)throw new Error(r.error.message);
        me=(r.data&&r.data.me)||null;list=(r.data&&r.data.tasks)||[];draw();
      }catch(e){
        box.innerHTML='<div class="card"><b>협업 판을 못 불러왔어요</b><p class="muted">'+esc(e.message)+'</p><button class="btn" id="retry">다시 시도</button></div>';
        box.querySelector('#retry').onclick=function(){load(true)};
      }finally{busy=false}
    }
    root.innerHTML='<div id="cl"></div>';
    var st=document.createElement('style');
    st.textContent='#cl{--ps:var(--accent);--pt:#C2410C}@media (prefers-color-scheme:dark){#cl{--pt:#FB923C}}'+
      '#cl .sm{font-size:12px}#cl input,#cl textarea,#cl select{background:var(--surface-2);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:7px 9px;font:inherit;font-size:13px}'+
      '#cl #cl_new_title{width:100%;box-sizing:border-box;margin-top:8px}#cl .cb-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}'+
      '#cl .cb-row textarea{flex:1;min-width:140px;resize:vertical}#cl .grp-c{margin-top:14px}#cl .grp-h,#cl summary{font-weight:700;margin-bottom:8px}#cl summary{cursor:pointer}'+
      '#cl .cb{margin-bottom:8px;border-left:4px solid var(--pc)}#cl .cb-title{font-size:14.5px}#cl .cm{border-top:1px solid var(--line);margin-top:8px;padding-top:6px}#cl .cm-b{white-space:pre-wrap;margin-top:2px}'+
      '#cl .p-s{--pc:var(--ps)}#cl .p-t{--pc:var(--pt)}'+
      '#cl .rv{margin-top:12px}#cl .rv-grid,#cl .cols{display:grid;grid-template-columns:1fr 1fr;gap:12px}#cl .rv-grid{margin-top:8px}'+
      '#cl .rv-half{border:1px solid var(--line);border-top:3px solid var(--pc);border-radius:10px;padding:10px 12px}#cl .rv-h,#cl .col-h{font-weight:800;color:var(--pc);margin-bottom:6px}'+
      '#cl .rv-item{border-top:1px solid var(--line);padding-top:8px;margin-top:8px}#cl .cols{margin-top:16px}#cl .col-h{font-size:16px;border-bottom:3px solid var(--pc);padding-bottom:6px}'+
      '@media (max-width:760px){#cl .rv-grid,#cl .cols{grid-template-columns:1fr}}';
    root.appendChild(st);
    await load(true);
    timer=setInterval(function(){
      if(!root.isConnected){clearInterval(timer);return}
      var f=document.activeElement;
      if(document.hidden||(f&&/INPUT|TEXTAREA|SELECT/.test(f.tagName)&&root.contains(f)))return;
      if([].some.call(root.querySelectorAll('#cl textarea,#cl input'),function(x){return x.value.trim()}))return;
      load();
    },30000);
  }};
})();

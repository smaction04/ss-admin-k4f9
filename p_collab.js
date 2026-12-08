/* 협업: 선민·태욱이 같이 보는 할 일 판. 한 줄 = 누가·무엇을·어느 화면·상태, 줄마다 댓글.
   같은 화면을 다른 사람이 이미 "하는 중"이면 경고(결과물 겹침 막기). 서버 함수 admin_collab_*(db/0132). 30초마다 새로 불러온다(입력 중엔 쉼). */
(function(){
  var ST=[['doing','하는 중','warn'],['review','확인 요청','bad'],['todo','할 일',''],['done','끝','good']];
  var NAME={doing:'하는 중',review:'확인 요청',todo:'할 일',done:'끝'};
  var PEOPLE=['선민','태욱'];
  window.PAGES.collab={render:async function(root,ctx){
    var esc=ctx.esc,sb=ctx.sb,list=[],timer=null,busy=false;
    function dt(s){return s?new Date(s).toLocaleString('ko-KR',{hour12:false,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):''}
    function nm(e){return esc(String(e||'').split('@')[0]||'-')}
    function same(a,b){return a&&b&&a.trim().toLowerCase()===b.trim().toLowerCase()}
    function clash(t,screen,owner,status){
      if(status!=='doing'||!screen.trim())return null;
      return list.find(function(x){return x.id!==t&&x.status==='doing'&&same(x.screen,screen)&&x.owner!==owner})||null;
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
    function card(t){
      var c=clash(t.id,t.screen,t.owner,t.status);
      var h='<div class="card cb" data-id="'+t.id+'">'+
        '<div class="cb-top"><b class="cb-title">'+esc(t.title)+'</b>'+
        (t.screen?' <span class="chip">화면 '+esc(t.screen)+'</span>':'')+
        ' <span class="chip">'+esc(t.owner||'담당 없음')+'</span>'+
        (c?' <span class="chip bad">겹침: '+esc(c.owner)+' 님도 하는 중</span>':'')+'</div>'+
        '<div class="muted sm">'+esc(dt(t.updated_at))+' 바뀜 · 만든 사람 '+nm(t.created_by)+'</div>'+
        '<div class="cb-row"><label class="sm muted">상태 <select data-k="status">'+stOpts(t.status)+'</select></label>'+
        '<label class="sm muted">담당 <select data-k="owner">'+opts(PEOPLE,t.owner)+'</select></label>'+
        '<button class="btn" data-a="del">지우기</button></div>';
      (t.comments||[]).forEach(function(m){
        h+='<div class="cm"><span class="muted sm">'+nm(m.author)+' · '+esc(dt(m.created_at))+'</span><div class="cm-b">'+ctx.md(m.body)+'</div></div>';
      });
      h+='<div class="cb-row"><textarea data-k="cm" rows="1" maxlength="2000" placeholder="댓글 남기기"></textarea><button class="btn" data-a="cm">보내기</button></div></div>';
      return h;
    }
    function draw(){
      var me=root.querySelector('#cl_new_owner'),keep=me?me.value:'선민';
      var h='<div class="card"><b>새 할 일</b><div class="muted sm">같은 화면을 다른 사람이 "하는 중"이면 저장 전에 알려 줘요. 다 하면 "확인 요청"으로 바꿔 주세요.</div>'+
        '<input id="cl_new_title" maxlength="300" placeholder="무엇을 (예: 홈 화면 버튼 간격 맞추기)">'+
        '<div class="cb-row"><input id="cl_new_screen" maxlength="80" placeholder="어느 화면 (예: 홈)" style="flex:1">'+
        '<label class="sm muted">담당 <select id="cl_new_owner">'+opts(PEOPLE,keep)+'</select></label>'+
        '<label class="sm muted">상태 <select id="cl_new_status">'+stOpts('todo')+'</select></label>'+
        '<button class="btn primary" id="cl_add">추가</button></div></div>';
      ST.forEach(function(s){
        var g=list.filter(function(t){return t.status===s[0]});
        var head='<span class="chip '+s[2]+'">'+s[1]+'</span> '+g.length+'건';
        var body=g.length?g.map(card).join(''):'<div class="muted sm" style="padding:4px 2px">없어요</div>';
        h+=s[0]==='done'?'<details class="grp-c"><summary>'+head+'</summary>'+body+'</details>':'<div class="grp-c"><div class="grp-h">'+head+'</div>'+body+'</div>';
      });
      root.querySelector('#cl').innerHTML=h;
      bind();
    }
    function bind(){
      var box=root.querySelector('#cl');
      box.querySelector('#cl_add').onclick=async function(){
        var b=this,t=box.querySelector('#cl_new_title').value.trim();
        if(!t){box.querySelector('#cl_new_title').focus();return}
        b.disabled=true;
        var ok=await save(null,t,box.querySelector('#cl_new_screen').value,box.querySelector('#cl_new_owner').value,box.querySelector('#cl_new_status').value);
        b.disabled=false;
        if(ok){box.querySelector('#cl_new_title').value='';box.querySelector('#cl_new_screen').value='';load()}
      };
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
        list=r.data||[];draw();
      }catch(e){
        box.innerHTML='<div class="card"><b>협업 판을 못 불러왔어요</b><p class="muted">'+esc(e.message)+'</p><button class="btn" id="retry">다시 시도</button></div>';
        box.querySelector('#retry').onclick=function(){load(true)};
      }finally{busy=false}
    }
    root.innerHTML='<div id="cl"></div>';
    var st=document.createElement('style');
    st.textContent='#cl .sm{font-size:12px}#cl input,#cl textarea,#cl select{background:var(--surface-2);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:7px 9px;font:inherit;font-size:13px}'+
      '#cl #cl_new_title{width:100%;box-sizing:border-box;margin-top:8px}#cl .cb-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}'+
      '#cl .cb-row textarea{flex:1;min-width:180px;resize:vertical}#cl .grp-c{margin-top:16px}#cl .grp-h,#cl summary{font-weight:700;margin-bottom:8px;cursor:default}#cl summary{cursor:pointer}'+
      '#cl .cb{margin-bottom:8px}#cl .cb-title{font-size:14.5px}#cl .cm{border-top:1px solid var(--line);margin-top:8px;padding-top:6px}#cl .cm-b{white-space:pre-wrap;margin-top:2px}';
    root.appendChild(st);
    await load(true);
    timer=setInterval(function(){
      if(!root.isConnected){clearInterval(timer);return}
      var f=document.activeElement;
      if(document.hidden||(f&&/INPUT|TEXTAREA|SELECT/.test(f.tagName)&&root.contains(f)))return;
      if(root.querySelector('#cl textarea[data-k=cm]')&&[].some.call(root.querySelectorAll('#cl textarea,#cl input'),function(x){return x.value.trim()}))return;
      load();
    },30000);
  }};
})();

/* 협업: 선민·태욱이 같이 보는 할 일 판(2026-12-08). 화면을 반으로 나눠 왼쪽 선민·오른쪽 태욱.
   전·후 사진(before_img·after_img, 비공개 보관함 collab-shots, db/0141)은 카드 안 두 칸, 누르면 크게. 칸은 주제(topic)·내용(title)·변경 카테고리(screen = 앱 화면을 사진으로 고름, thumbs/*.jpg) 3개 + 일 종류(kind: 수정·변경·추가·신규, db/0136·0138). 끝나면 네모 칸에 체크 = 완료(누가·언제 남음, 체크 풀면 다시 열림).
   지우기는 카드 오른쪽 위 ×. 담당은 들어온 계정 이름으로 고정(db/0135). 같은 앱 화면을 다른 사람이 아직 안 끝냈으면 저장 전에 경고.
   내 이름은 collab_people(이메일→이름)에서 온다. 30초마다 새로 불러오고, 입력 중이면 쉰다. */
(function(){
  var KINDS=['수정','변경','추가','신규'];
  var AREAS=[['홈','home'],['룰렛','roulette'],['지역 대항전','region'],['캐시함','cash'],['출석','attend'],['꾸미기','dress'],['친구','friends'],['설정','settings'],['시작 화면','start'],['알림·팝업','notice'],['기타','']];
  function thumb(n){var a=AREAS.find(function(x){return x[0]===n});return a&&a[1]?'thumbs/'+a[1]+'.jpg':''}
  window.PAGES.collab={render:async function(root,ctx){
    var esc=ctx.esc,sb=ctx.sb,list=[],me=null,timer=null,busy=false,newKind='수정',newArea='';
    function dt(s){return s?new Date(s).toLocaleString('ko-KR',{hour12:false,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):''}
    function same(a,b){return a&&b&&a.trim().toLowerCase()===b.trim().toLowerCase()}
    function clash(id,screen,owner){
      if(!(screen||'').trim())return null;
      return list.find(function(x){return x.id!==id&&x.status!=='done'&&same(x.screen,screen)&&x.owner!==owner})||null;
    }
    function kindBtns(cur){return '<div class="seg" role="group" aria-label="일 종류">'+KINDS.map(function(k){return '<button type="button" class="sg'+(k===cur?' on':'')+'" aria-pressed="'+(k===cur)+'" data-kind="'+k+'">'+k+'</button>'}).join('')+'</div>'}
    function areaTiles(cur){return '<div class="ar" role="group" aria-label="변경 카테고리">'+AREAS.map(function(a){var on=a[0]===cur;return '<button type="button" class="at'+(on?' on':'')+'" aria-pressed="'+on+'" data-area="'+a[0]+'">'+(a[1]?'<img src="thumbs/'+a[1]+'.jpg" alt="" loading="lazy">':'<span class="at-none">…</span>')+'<span>'+a[0]+'</span></button>'}).join('')+'</div>'}
    function comments(t){
      return (t.comments||[]).map(function(m){
        return '<div class="cm"><span class="muted sm">'+esc(m.author_name||String(m.author||'').split('@')[0])+' · '+esc(dt(m.created_at))+'</span><div class="cm-b">'+ctx.md(m.body)+'</div></div>';
      }).join('');
    }
    var urls={};
    function shots(t){
      if(!t.before_img&&!t.after_img)return '';
      function one(k,lab){var p=t[k+'_img'];return '<figure class="sh">'+(p?'<img data-shot="'+esc(p)+'" alt="'+lab+' 화면" tabindex="0" role="button">':'<div class="sh-none">사진 없음</div>')+'<figcaption>'+lab+'</figcaption></figure>'}
      return '<div class="shs">'+one('before','바뀌기 전')+one('after','바뀐 뒤')+'</div>';
    }
    async function fillShots(){
      var els=[].slice.call(root.querySelectorAll('img[data-shot]'));
      for(var i=0;i<els.length;i++){
        var im=els[i],p=im.dataset.shot;
        if(!urls[p]){var r=await sb.storage.from('collab-shots').createSignedUrl(p,3600);if(r.error){im.alt='사진을 못 불러왔어요';continue}urls[p]=r.data.signedUrl}
        im.src=urls[p];
        im.onclick=im.onkeydown=function(e){if(e.type==='keydown'&&e.key!=='Enter')return;var o=document.createElement('div');o.className='sh-big';o.innerHTML='<img src="'+this.src+'" alt="">';o.onclick=function(){o.remove()};root.appendChild(o)};
      }
    }
    function card(t){
      var done=t.status==='done',c=done?null:clash(t.id,t.screen,t.owner);
      return '<div class="card cb p-'+(t.owner==='태욱'?'t':'s')+(done?' is-done':'')+'" data-id="'+t.id+'">'+
        '<button class="x" data-a="del" title="지우기" aria-label="지우기">×</button>'+
        '<label class="ck"><input type="checkbox" data-a="done"'+(done?' checked':'')+' aria-label="완료"><span>'+(thumb(t.screen)?'<img class="cb-th" src="'+thumb(t.screen)+'" alt="">':'')+'<b class="cb-title">'+esc(t.topic||'(주제 없음)')+'</b>'+
        (t.screen?' <span class="chip">'+esc(t.screen)+'</span>':'')+(done?' <span class="chip">'+esc(t.kind||'수정')+'</span>':'')+
        (c?' <span class="chip bad">겹침: '+esc(c.owner)+' 님도 이 화면 작업 중</span>':'')+(t.title?'<span class="cb-body">'+esc(t.title)+'</span>':'')+'</span></label>'+shots(t)+
        '<div class="muted sm">'+(done?'완료'+(t.checked_by?' · '+esc(t.checked_by):'')+' · '+esc(dt(t.checked_at)):esc(dt(t.updated_at))+' 바뀜')+'</div>'+
        (done?'':'<div class="cb-row">'+kindBtns(t.kind||'수정')+'</div>')+comments(t)+
        '<div class="cb-row"><textarea data-k="cm" rows="1" maxlength="2000" placeholder="댓글 남기기"></textarea><button class="btn" data-a="cm">보내기</button></div></div>';
    }
    function column(name){
      var mine=list.filter(function(t){return t.owner===name}),h='<div class="col p-'+(name==='태욱'?'t':'s')+'"><div class="col-h">'+esc(name)+(me===name?' <span class="muted sm">(나)</span>':'')+'</div>';
      KINDS.forEach(function(k){
        var g=mine.filter(function(t){return t.status!=='done'&&(t.kind||'수정')===k});
        h+='<div class="grp-c"><div class="grp-h"><span class="chip">'+k+'</span> '+g.length+'건</div>'+(g.length?g.map(card).join(''):'<div class="muted sm">없어요</div>')+'</div>';
      });
      var d=mine.filter(function(t){return t.status==='done'});
      return h+'<details class="grp-c"><summary><span class="chip good">완료</span> '+d.length+'건</summary>'+d.map(card).join('')+'</details></div>';
    }
    function draw(){
      var h='<div class="card"><b>새 할 일</b><div class="muted sm">끝나면 할 일 왼쪽 네모 칸에 체크하면 완료돼요. 누가 언제 완료했는지 남아요.</div>'+
        '<label class="fl">주제<input id="cl_new_topic" maxlength="120" placeholder="예: 버튼 간격 넓히기"></label>'+
        '<label class="fl">내용<textarea id="cl_new_title" rows="3" maxlength="2000" placeholder="예: 홈 아래쪽 버튼 두 개가 붙어 있어서 손가락으로 누르기 어려움"></textarea></label>'+
        '<div class="fl">변경 카테고리 <span class="muted sm">(앱의 어느 화면인지)</span></div><div id="cl_new_area">'+areaTiles(newArea)+'</div>'+
        '<div class="fl">일 종류</div><div class="cb-row" id="cl_new_kind" style="margin-top:4px">'+kindBtns(newKind)+'<span class="muted sm">담당: '+esc(me||'이 계정')+'</span>'+
        '<button class="btn primary" id="cl_add" style="margin-left:auto">추가</button></div></div>'+
        '<div class="cols">'+column('선민')+column('태욱')+'</div>';
      root.querySelector('#cl').innerHTML=h;
      bind();fillShots();
    }
    async function save(id,topic,title,screen,kind,owner){
      var c=clash(id,screen,owner);
      if(c&&!confirm('"'+c.screen+'" 화면은 '+c.owner+' 님이 아직 작업 중이에요 ("'+c.topic+'").\n겹칠 수 있어요. 그래도 저장할까요?'))return false;
      var r=await sb.rpc('admin_collab_save',{p_id:id,p_topic:topic,p_title:title,p_screen:screen,p_kind:kind});
      if(r.error){alert('저장하지 못했어요: '+r.error.message);return false}
      return true;
    }
    function bind(){
      var box=root.querySelector('#cl');
      box.querySelector('#cl_add').onclick=async function(){
        var b=this,ti=box.querySelector('#cl_new_title'),tp=box.querySelector('#cl_new_topic');
        if(!tp.value.trim()){tp.focus();return}
        b.disabled=true;
        var ok=await save(null,tp.value,ti.value,newArea,newKind,me);
        b.disabled=false;
        if(ok){ti.value='';tp.value='';newArea='';load()}
      };
      box.querySelectorAll('#cl_new_area [data-area]').forEach(function(b){
        b.onclick=function(){
          newArea=newArea===b.dataset.area?'':b.dataset.area;
          box.querySelectorAll('#cl_new_area [data-area]').forEach(function(x){var on=x.dataset.area===newArea;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});
        };
      });
      box.querySelectorAll('#cl_new_kind [data-kind]').forEach(function(b){
        b.onclick=function(){
          newKind=b.dataset.kind;
          box.querySelectorAll('#cl_new_kind [data-kind]').forEach(function(x){var on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});
        };
      });
      box.querySelectorAll('.cb').forEach(function(el){
        var t=list.find(function(x){return x.id===Number(el.dataset.id)});
        el.querySelectorAll('[data-kind]').forEach(function(b){
          b.onclick=async function(){
            if(b.dataset.kind===t.kind)return;
            b.disabled=true;
            var r=await sb.rpc('admin_collab_save',{p_id:t.id,p_topic:t.topic||'(주제 없음)',p_title:t.title,p_screen:t.screen,p_kind:b.dataset.kind});
            if(r.error)alert('저장하지 못했어요: '+r.error.message);
            load();
          };
        });
        var ck=el.querySelector('[data-a=done]');
        ck.onchange=async function(){
          ck.disabled=true;
          var r=await sb.rpc('admin_collab_done',{p_id:t.id,p_done:ck.checked});
          if(r.error){alert('저장하지 못했어요: '+r.error.message);ck.checked=!ck.checked;ck.disabled=false;return}
          load();
        };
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
      '#cl .sm{font-size:12px}#cl input:not([type=checkbox]),#cl textarea{background:var(--surface-2);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:7px 9px;font:inherit;font-size:13px}'+
      '#cl .ar{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}#cl .at{display:flex;flex-direction:column;align-items:center;gap:3px;width:68px;padding:5px 3px;background:var(--surface-2);color:var(--ink);border:2px solid transparent;border-radius:10px;font:inherit;font-size:11.5px;cursor:pointer}#cl .at img,#cl .at-none{width:40px;height:64px;object-fit:cover;object-position:top;border-radius:5px;border:1px solid var(--line);background:var(--surface)}#cl .at-none{display:flex;align-items:center;justify-content:center;color:var(--muted,#888)}#cl .at.on{border-color:var(--accent);font-weight:700}#cl .at:focus-visible{outline:2px solid var(--accent);outline-offset:1px}'+
      '#cl .cb-th{float:left;width:56px;height:90px;object-fit:cover;object-position:top;border-radius:4px;border:1px solid var(--line);margin:0 8px 2px 0}'+
      '#cl #cl_new_title,#cl #cl_new_topic{display:block;font-weight:400;width:100%;box-sizing:border-box;margin-top:4px;resize:vertical}#cl .fl{display:block;margin-top:10px;font-size:13px;font-weight:700}#cl .cb-body{display:block;margin-top:3px;white-space:pre-wrap;font-size:13.5px}#cl .cb-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}'+
      '#cl .cb-row textarea{flex:1;min-width:140px;resize:vertical}#cl .grp-c{margin-top:14px}#cl .grp-h,#cl summary{font-weight:700;margin-bottom:8px}#cl summary{cursor:pointer}'+
      '#cl .cb{position:relative;margin-bottom:8px;border-left:4px solid var(--pc);padding-right:40px}#cl .cb-title{font-size:14.5px}#cl .cm{border-top:1px solid var(--line);margin-top:8px;padding-top:6px}#cl .cm-b{white-space:pre-wrap;margin-top:2px}'+
      '#cl .x{position:absolute;top:6px;right:6px;width:30px;height:30px;border:0;border-radius:8px;background:transparent;color:var(--muted,#888);font-size:20px;line-height:1;cursor:pointer}#cl .x:hover{background:var(--surface-2);color:var(--ink)}'+
      '#cl .ck{display:flex;gap:10px;align-items:flex-start;cursor:pointer}#cl .ck input{width:20px;height:20px;margin:1px 0 0;flex:none;accent-color:var(--pc);cursor:pointer}'+
      '#cl .is-done .cb-title{text-decoration:line-through;opacity:.65}'+
      '#cl .seg{display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden}#cl .sg{background:var(--surface-2);color:var(--ink);border:0;border-right:1px solid var(--line);padding:7px 12px;font:inherit;font-size:13px;cursor:pointer}#cl .sg:last-child{border-right:0}#cl .sg.on{background:var(--pc,var(--accent));color:#fff;font-weight:700}#cl .sg:focus-visible,#cl .x:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}'+
      '#cl .shs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}#cl .sh{margin:0;text-align:center}#cl .sh img,#cl .sh-none{width:100%;max-height:420px;object-fit:contain;border:1px solid var(--line);border-radius:8px;background:var(--surface-2);cursor:zoom-in}#cl .sh-none{display:flex;align-items:center;justify-content:center;height:120px;color:var(--muted,#888);font-size:12px;cursor:default}#cl .sh figcaption{font-size:12px;font-weight:700;margin-top:4px}#cl .sh img:focus-visible{outline:2px solid var(--accent);outline-offset:2px}'+
      '#cl .sh-big{position:fixed;inset:0;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center;z-index:99;cursor:zoom-out}#cl .sh-big img{max-width:94vw;max-height:94vh;border-radius:8px}'+
      '#cl .p-s{--pc:var(--ps)}#cl .p-t{--pc:var(--pt)}'+
      '#cl .cols{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:16px}#cl .col-h{font-weight:800;color:var(--pc);margin-bottom:6px;font-size:16px;border-bottom:3px solid var(--pc);padding-bottom:6px}'+
      '@media (max-width:760px){#cl .cols{grid-template-columns:1fr}}';
    root.appendChild(st);
    await load(true);
    timer=setInterval(function(){
      if(!root.isConnected){clearInterval(timer);return}
      var f=document.activeElement;
      if(document.hidden||(f&&/INPUT|TEXTAREA/.test(f.tagName)&&f.type!=='checkbox'&&root.contains(f)))return;
      if([].some.call(root.querySelectorAll('#cl textarea,#cl input:not([type=checkbox])'),function(x){return x.value.trim()}))return;
      load();
    },30000);
  }};
})();

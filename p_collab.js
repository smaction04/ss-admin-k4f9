/* 협업: 같이 일하는 사람들이 보는 할 일 판(2026-12-08). 사람마다 칸 하나(첫 칸 대표 선민). 12/10부터 칸은 이름표(collab_people)+할 일 담당에서 만들고,
   대표에게만 '직원 관리'(초대 번호 만들기·취소·빼기, db/0142)가 보인다. 직원은 app.html?join=번호 로 가입.
   전·후 사진(before_img·after_img, 비공개 보관함 collab-shots, db/0141)은 카드에 바로 안 보이고 왼쪽 작은 화면(전·후 표시)을 누르면 크게 나란히(12/10 사용자 지시). 카드마다 「다음 업데이트에 추가」(next_update, db/0144), 위 「다음 업데이트 목록」으로 그것만 보기, 본판에 합쳐 확정되면 confirmed_in(db/0147, 위 「업데이트 확정」 탭: 다음 버전 최종 내용 + 확정 카드), 실린 뒤 shipped_in. 칸은 주제(topic)·내용(title)·변경 카테고리(screen = 앱 화면을 사진으로 고름, thumbs/*.jpg) 3개 + 일 종류(kind: 수정·변경·추가·신규, db/0136·0138). 끝나면 네모 칸에 체크 = 완료(누가·언제 남음, 체크 풀면 다시 열림).
   12/12(db/0148): 예정 카드에 「통과」(→ 다음 버전 확정)·「다시 고침」 검수 단추(review), 대표 결정으로 그 버전에서 뺀 카드는 dropped_in → '업데이트에서 뺀 일' 묶음, 시험판 실패 글은 카드 이름·파일 이름으로 쉽게.
   지우기는 카드 오른쪽 위 ×. 담당은 들어온 계정 이름으로 고정(db/0135). 같은 앱 화면을 다른 사람이 아직 안 끝냈으면 저장 전에 경고.
   내 이름은 collab_people(이메일→이름)에서 온다. 30초마다 새로 불러오고, 입력 중이면 쉰다. */
(function(){
  var KINDS=['수정','변경','추가','신규'];
  var KCLS={'수정':'k-fix','변경':'k-chg','추가':'k-add','신규':'k-new'};  // 일 종류마다 다른 색(12/10 사용자 지시)
  var SHUT={};try{SHUT=JSON.parse(localStorage.getItem('collab_shut')||'{}')}catch(e){}  // 접어 둔 목록(사람|종류), 새로 불러와도 유지
  // 일 종류 뜻(2026-12-10 사용자 결정)
  var KIND_MEAN={'수정':'잘못된 것을 고침','변경':'되던 것을 다른 모양이나 방식으로 바꿈','추가':'있던 화면에 기능을 하나 더 붙임','신규':'새 화면이나 새 기능을 통째로 만듦'};
  var AREAS=[['홈','home'],['룰렛','roulette'],['지역 대항전','region'],['캐시함','cash'],['출석','attend'],['꾸미기','dress'],['친구','friends'],['설정','settings'],['시작 화면','start'],['알림·팝업','notice'],['기타','']];
  function thumb(n){var a=AREAS.find(function(x){return x[0]===n});return a&&a[1]?'thumbs/'+a[1]+'.jpg':''}
  window.PAGES.collab={render:async function(root,ctx){
    var esc=ctx.esc,sb=ctx.sb,list=[],me=null,people=[],isOwner=false,staff=null,timer=null,busy=false,onlyNext=false,onlyConf=false,upd=null,addOpen=false,builds=[],dRange='all',dFrom='',dTo='',newKind='수정',newArea='';
    var COLORS=['var(--accent)','var(--pt)','#0F766E','#7C3AED','#BE185D','#4D7C0F'];
    function pc(name){var i=people.indexOf(name);return COLORS[(i<0?people.length:i)%COLORS.length]}
    var JOIN=location.origin+location.pathname.replace(/[^/]*$/,'')+'app.html?join=';
    function dt(s){return s?new Date(s).toLocaleString('ko-KR',{hour12:false,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):''}
    function same(a,b){return a&&b&&a.trim().toLowerCase()===b.trim().toLowerCase()}
    function clash(id,screen,owner){  // 확정(confirmed_in)된 카드는 본판에 합쳐져 겹침 대상 아님
      if(!(screen||'').trim())return null;
      return list.find(function(x){return x.id!==id&&x.status!=='done'&&!x.confirmed_in&&same(x.screen,screen)&&x.owner!==owner})||null;
    }
    function kindBtns(cur){return '<div class="seg" role="group" aria-label="일 종류">'+KINDS.map(function(k){return '<button type="button" class="sg'+(k===cur?' on':'')+'" aria-pressed="'+(k===cur)+'" data-kind="'+k+'" title="'+k+': '+KIND_MEAN[k]+'">'+k+'</button>'}).join('')+'</div>'}
    // 카드의 일 종류 = 고른 것 하나만 보이는 내림 목록(2026-12-10 사용자 지시)
    function kindSel(cur){if(KINDS.indexOf(cur)<0)cur='수정';return '<select class="ksel '+KCLS[cur]+'" data-a="kind" aria-label="일 종류" title="'+cur+': '+KIND_MEAN[cur]+'">'+KINDS.map(function(k){return '<option value="'+k+'"'+(k===cur?' selected':'')+'>'+k+'</option>'}).join('')+'</select>'}
    function areaTiles(cur){return '<div class="ar" role="group" aria-label="변경 카테고리">'+AREAS.map(function(a){var on=a[0]===cur;return '<button type="button" class="at'+(on?' on':'')+'" aria-pressed="'+on+'" data-area="'+a[0]+'">'+(a[1]?'<img src="thumbs/'+a[1]+'.jpg" alt="" loading="lazy">':'<span class="at-none">…</span>')+'<span>'+a[0]+'</span></button>'}).join('')+'</div>'}
    function comments(t){
      return (t.comments||[]).map(function(m){
        // 댓글 고치기·지우기는 누구나(2026-12-10 사용자 지시)
        return '<div class="cm" data-cid="'+Number(m.id)+'"><span class="muted sm">'+esc(m.author_name||String(m.author||'').split('@')[0])+' · '+esc(dt(m.created_at))+(m.edited_at?' · 고침':'')+'</span> <button type="button" class="lnk" data-a="cedit">고치기</button><button type="button" class="lnk" data-a="cdel">지우기</button><div class="cm-b">'+ctx.md(m.body)+'</div></div>';
      }).join('');
    }
    var urls={};
    function mini(t){
      var th=thumb(t.screen),has=t.before_img||t.after_img;
      if(!has)return th?'<img class="cb-th" src="'+th+'" alt="">':'';
      return '<span class="cb-th sh-open" tabindex="0" role="button" title="누르면 바뀌기 전·후를 크게 봐요" aria-label="바뀌기 전·후 크게 보기" data-b="'+esc(t.before_img||'')+'" data-a2="'+esc(t.after_img||'')+'">'+(th?'<img src="'+th+'" alt="">':'<i>사진</i>')+'<em>전·후</em></span>';
    }
    async function signed(p){
      if(!p)return '';
      if(!urls[p]){var r=await sb.storage.from('collab-shots').createSignedUrl(p,3600);if(r.error)return '';urls[p]=r.data.signedUrl}
      return urls[p];
    }
    async function openShots(el){
      var o=document.createElement('div');o.className='sh-big';o.innerHTML='<div class="sh-row">불러오는 중…</div>';o.onclick=function(){o.remove()};document.body.appendChild(o);
      var b=await signed(el.dataset.b),a=await signed(el.dataset.a2);
      function f(u,lab){return '<figure>'+(u?'<img src="'+u+'" alt="'+lab+' 화면">':'<div class="sh-none">사진 없음</div>')+'<figcaption>'+lab+'</figcaption></figure>'}
      o.innerHTML='<div class="sh-row">'+f(b,'바뀌기 전')+f(a,'바뀐 뒤')+'</div><p class="sh-tip">아무 데나 누르면 닫혀요</p>';
    }
    function fillShots(){
      [].slice.call(root.querySelectorAll('.sh-open')).forEach(function(el){
        el.onclick=el.onkeydown=function(e){if(e.type==='keydown'&&e.key!=='Enter')return;e.preventDefault();openShots(el)};
      });
    }
    function card(t){
      var done=t.status==='done',c=done||t.confirmed_in?null:clash(t.id,t.screen,t.owner);
      return '<div class="card cb'+(done?' is-done':'')+(t.next_update&&!done?' is-next':'')+'" style="--pc:'+pc(t.owner)+'" data-id="'+t.id+'">'+
        '<div class="cb-tools">'+nextBtn(t)+'<button class="x" data-a="del" title="지우기" aria-label="지우기">×</button></div>'+
        '<div class="ck"><input type="checkbox" data-a="done"'+(done?' checked':'')+' aria-label="확인"><span>'+mini(t)+'<b class="cb-title">'+esc(t.topic||'(주제 없음)')+'</b>'+
        (t.screen?' <span class="chip">'+esc(t.screen)+'</span>':'')+(done?' <span class="chip">'+esc(t.kind||'수정')+'</span>':'')+
        (c?' <span class="chip bad">겹침: '+esc(c.owner)+' 님도 이 화면 작업 중</span>':'')+(t.title?'<span class="cb-body">'+esc(t.title)+'</span>':'')+'</span></div>'+
        '<div class="muted sm">'+(t.shipped_in||t.dropped_in||t.confirmed_in?esc(t.owner||'')+' 작업':done?'확인'+(t.checked_by?' · '+esc(t.checked_by):'')+' · '+esc(dt(t.checked_at)):esc(dt(t.updated_at))+' 바뀜')+' <button type="button" class="lnk" data-a="edit">내용 고치기</button></div>'+
        // 진행 기록(work_note)은 화면에 안 보임(12/10 사용자 "굳이 남겨야돼?"): 태욱 작업 번호를 Claude가 찾는 용도로만 저장

        (done?'':'<div class="cb-row">'+kindSel(t.kind||'수정')+nextInfo(t)+'</div>')+(t.shipped_in?'<div class="cb-row"><span class="chip good">'+esc(t.shipped_in)+' 업데이트에 실림</span></div>':t.confirmed_in&&t.applied_at?'<div class="cb-row"><span class="chip good">'+esc(t.confirmed_in)+' 확정 · 본판에 합침</span></div>':t.confirmed_in?'<div class="cb-row"><span class="chip good">'+esc(t.confirmed_in)+' 업데이트 확정</span>'+revInfo(t)+(t.status==='done'?'':'<button class="lnk" data-a="unrev" data-conf="1">확정 취소(예정으로 되돌리기)</button>')+'</div>':t.dropped_in?'<div class="cb-row"><span class="chip">'+esc(t.dropped_in)+' 업데이트에서 뺌 · 앱에 안 들어감</span></div>':'')+reviewRow(t)+comments(t)+
        '<div class="cb-row"><textarea data-k="cm" rows="1" maxlength="2000" placeholder="댓글 남기기"></textarea><button class="btn" data-a="cm">보내기</button></div></div>';
    }
    // 12/13 사용자 지시: 예정·확정 목록은 주제·요약만 한 줄로, 누르면 카드 전체. 올린 날별로 묶어 최신 날 먼저
    var OPEN={};  // 펼쳐 둔 카드(30초마다 다시 그려도 유지)
    function brief(t){
      var sm=(t.title||'').replace(/\s+/g,' ');if(sm.length>70)sm=sm.slice(0,70)+'…';
      return '<details class="brief" data-bid="'+t.id+'" style="--pc:'+pc(t.owner)+'"'+(OPEN[t.id]?' open':'')+'><summary><b class="cb-title">'+esc(t.topic||'(주제 없음)')+'</b>'+(t.screen?' <span class="chip">'+esc(t.screen)+'</span>':'')+
        ' <span class="muted sm">'+esc(t.owner||'')+'</span>'+(sm?'<span class="bf-s">'+esc(sm)+'</span>':'')+'</summary>'+card(t)+'</details>';
    }
    function byDate(a){
      var g={},ks=[];a.slice().sort(function(x,y){return new Date(y.created_at||y.updated_at)-new Date(x.created_at||x.updated_at)}).forEach(function(t){var d=ymd(t.created_at||t.updated_at);if(!g[d]){g[d]=[];ks.push(d)}g[d].push(t)});
      return ks.map(function(d){var p=d.split('-');return '<div class="bf-d">'+(+p[1])+'월 '+(+p[2])+'일 <span class="muted sm">'+g[d].length+'건</span></div>'+g[d].map(brief).join('')}).join('');
    }
    // 날짜 거르기(2026-12-10 사용자 지시): 카드를 올린 날(created_at) 기준, 이 컴퓨터 시각
    function ymd(d){var x=new Date(d);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')}
    function inDate(t){
      if(dRange==='all')return true;
      var d=ymd(t.created_at||t.updated_at),today=ymd(Date.now());
      if(dRange==='today')return d===today;
      if(dRange==='week')return d>=ymd(Date.now()-6*864e5)&&d<=today;
      return (!dFrom||d>=dFrom)&&(!dTo||d<=dTo);
    }
    function dateBar(){
      var R=[['all','전체'],['today','오늘'],['week','일주일'],['pick','선택']];
      var h='<div class="cb-row nxbar dbar"><span class="muted sm">올린 날</span><div class="seg" role="group" aria-label="올린 날로 거르기">'+R.map(function(r){var on=dRange===r[0];return '<button type="button" class="sg'+(on?' on':'')+'" aria-pressed="'+on+'" data-range="'+r[0]+'">'+r[1]+'</button>'}).join('')+'</div>';
      if(dRange==='pick')h+='<input type="date" id="cl_dfrom" value="'+esc(dFrom)+'" aria-label="며칠부터"><span class="muted sm">부터</span><input type="date" id="cl_dto" value="'+esc(dTo)+'" aria-label="며칠까지"><span class="muted sm">까지</span>';
      return h+'</div>';
    }
    // 다음 업데이트에 추가 예정(2026-12-10 사용자 지시: × 왼쪽, 이름 바꿈)
    function nextBtn(t){
      if(t.shipped_in||t.confirmed_in||t.status==='done')return '';
      return '<button class="btn nx'+(t.next_update?' on':'')+'" data-a="next" aria-pressed="'+!!t.next_update+'" title="'+(t.next_update?'누르면 예정에서 빠져요':'시험판에 넣어 볼 목록에 올려요')+'">'+(t.next_update?'예정에서 빼기':'다음 업데이트에 추가 예정')+'</button>';
    }
    // 검수(12/12 사용자 지시): 시험판을 써 본 사람이 예정 카드에 「통과」(→ 다음 버전 확정) 또는 「다시 고침」을 누른다(db/0148)
    function nextVer(){var vs=(upd&&upd.versions)||[],n=vs.filter(function(x){return x.state==='next'})[0];if(n)return n.code;return vs.reduce(function(m,x){return Math.max(m,Number(x.code)||0)},0)+1}
    function revInfo(t){return t.review&&t.review_by?'<span class="muted sm">'+esc(t.review_by)+'님 '+(t.review==='pass'?'검수 통과':'다시 고침 요청')+' · '+esc(dt(t.review_at))+'</span>':''}
    function reviewRow(t){
      if(!t.next_update||t.confirmed_in||t.shipped_in||t.status==='done')return '';
      return '<div class="cb-row rv">'+(t.review==='fix'?'<span class="chip bad">다시 고쳐 주세요</span>'+revInfo(t):'<span class="muted sm">시험판으로 확인했나요?</span>')+
        '<button class="btn" data-a="pass">통과</button>'+(t.review==='fix'?'<button class="lnk" data-a="unrev">다시 고침 표시 지우기</button>':'<button class="btn" data-a="fix">다시 고침</button>')+'</div>';
    }
    function nextInfo(t){return t.next_update&&t.next_by?'<span class="muted sm">'+esc(t.next_by)+'님이 예정에 넣음 · '+esc(dt(t.next_at))+'</span>':''}
    // 12/12 사용자 지시: 예정에 보낸 카드는 전체 보기에서 빠져 「업데이트 예정 목록」으로, 통과하면 「업데이트 확정」으로, 실리면 「지난 업데이트」로 옮겨감
    function moved(t){return t.next_update||t.confirmed_in||t.shipped_in}
    function cnt(m){var o=m.filter(function(t){return t.status!=='done'&&!moved(t)}),nw=o.filter(function(t){return t.kind==='신규'}).length;return ' <span class="ccnt">할 일 <b>'+o.length+'</b>건 · 신규 <b>'+nw+'</b>건</span>'}
    function column(name){
      var mine=list.filter(function(t){return t.owner===name&&inDate(t)}),h='<div class="col" style="--pc:'+pc(name)+'"><div class="col-h">'+esc(name)+(me===name?' <span class="muted sm">(나)</span>':'')+cnt(mine)+'</div>';
      if(onlyConf){var f=mine.filter(function(t){return t.confirmed_in&&!t.shipped_in});return h+'<div class="grp-c"><div class="grp-h">업데이트 확정 '+f.length+'건</div>'+(f.length?byDate(f):'<div class="muted sm">없어요</div>')+'</div></div>'}
      if(onlyNext){var n=mine.filter(function(t){return t.next_update&&!t.confirmed_in&&!t.shipped_in});return h+'<div class="grp-c"><div class="grp-h">업데이트 예정 '+n.length+'건</div>'+(n.length?byDate(n):'<div class="muted sm">없어요</div>')+'</div></div>'}
      KINDS.forEach(function(k){
        var g=mine.filter(function(t){return t.status!=='done'&&!moved(t)&&(t.kind||'수정')===k});
        var key=name+'|'+k;
        h+='<details class="grp-c kgrp" data-shut="'+esc(key)+'"'+(SHUT[key]?'':' open')+'><summary><span class="chip kc '+KCLS[k]+'">'+k+'</span> '+g.length+'건</summary>'+(g.length?g.map(card).join(''):'<div class="muted sm">없어요</div>')+'</details>';
      });
      var dr=mine.filter(function(t){return t.status==='done'&&t.dropped_in});
      if(dr.length){var rk=name+'|뺌';h+='<details class="grp-c kgrp" data-shut="'+esc(rk)+'" data-inv="1"'+(SHUT[rk]?' open':'')+'><summary><span class="chip">업데이트에서 뺀 일</span> '+dr.length+'건</summary>'+dr.map(card).join('')+'</details>'}
      var d=mine.filter(function(t){return t.status==='done'&&!t.dropped_in&&!moved(t)});
      var dk=name+'|완료';return h+'<details class="grp-c kgrp" data-shut="'+esc(dk)+'" data-inv="1"'+(SHUT[dk]?' open':'')+'><summary><span class="chip good">확인</span> <span class="muted sm">보류·의견</span> '+d.length+'건</summary>'+d.map(card).join('')+'</details></div>';
    }
    function draw(){
      var h='<details class="card" id="cl_addbox"'+(addOpen?' open':'')+'><summary><b>직접 추가</b> <span class="muted sm">(할 일을 손으로 적어 넣을 때)</span></summary><div class="muted sm">대표가 보고 왼쪽 네모 칸에 체크하면 「확인」 묶음으로 가요(보류하거나 의견을 적어 둘 때). 누가 언제 체크했는지 남아요.</div>'+
        '<label class="fl">주제<input id="cl_new_topic" maxlength="120" placeholder="예: 버튼 간격 넓히기"></label>'+
        '<label class="fl">내용<textarea id="cl_new_title" rows="3" maxlength="2000" placeholder="예: 홈 아래쪽 버튼 두 개가 붙어 있어서 손가락으로 누르기 어려움"></textarea></label>'+
        '<div class="fl">변경 카테고리 <span class="muted sm">(앱의 어느 화면인지)</span></div><div id="cl_new_area">'+areaTiles(newArea)+'</div>'+
        '<div class="fl">일 종류</div><div class="cb-row" id="cl_new_kind" style="margin-top:4px">'+kindBtns(newKind)+'<span class="muted sm">담당: '+esc(me||'이 계정')+'</span>'+
        '<button class="btn primary" id="cl_add" style="margin-left:auto">추가</button></div>'+
        '<ul class="kmean">'+KINDS.map(function(k){return '<li><b>'+k+'</b> '+KIND_MEAN[k]+'</li>'}).join('')+'</ul></details>'+
        nextBar()+(onlyConf?confList()+pastBar():dateBar()+'<div class="cols">'+people.map(column).join('')+'</div>')+staffCard();
      root.querySelector('#cl').innerHTML=h;
      bind();fillShots();
      root.querySelectorAll('details.brief').forEach(function(d){d.ontoggle=function(){OPEN[d.dataset.bid]=d.open}});
    }
    function nextBar(){
      var n=list.filter(function(t){return t.next_update&&!t.confirmed_in&&!t.shipped_in}).length;
      var fc=list.filter(function(t){return t.confirmed_in&&!t.shipped_in}).length,all=!onlyNext&&!onlyConf;
      return '<div class="cb-row nxbar"><button class="btn'+(all?' primary':'')+'" id="cl_all" aria-pressed="'+all+'">전체 보기</button><button class="btn'+(onlyNext?' primary':'')+'" id="cl_only_next" aria-pressed="'+onlyNext+'">업데이트 예정 목록 '+n+'건</button>'+
        '<button class="btn'+(onlyConf?' primary':'')+'" id="cl_only_conf" aria-pressed="'+onlyConf+'">업데이트 확정 '+fc+'건</button>'+
        '<span class="muted sm">'+(onlyConf?'시험판 검수를 통과해 다음 버전에 싣기로 정한 것이에요. 앱 가게에 올리면 카드에 「실림」이 붙고 아래 「지난 업데이트」로 가요.':'카드의 「다음 업데이트에 추가 예정」을 누르면 여기 모여요. 「적용하기」로 시험판을 만들어 폰에서 써 보고, 카드마다 「통과」나 「다시 고침」을 눌러요. 통과한 카드는 「업데이트 확정」으로 가요.')+'</span></div>'+(onlyNext?buildBar(n):'')+(onlyConf?confBar():'');
    }
    // 업데이트 확정(2026-12-11 사용자 지시): 다음 버전에 실릴 내용 최종 정리. 원본은 관리센터 「앱 버전」의 다음 버전(data/updates.json)
    function confBar(){
      var cv=(list.filter(function(t){return t.confirmed_in&&!t.shipped_in})[0]||{}).confirmed_in,vs0=(upd&&upd.versions)||[],v=vs0.filter(function(x){return cv?('v'+x.code)===cv&&x.state!=='live':x.state==='next'})[0]||vs0.filter(function(x){return x.state==='next'})[0];
      if(!upd)return '<div class="card bld"><span class="muted sm">다음 버전 정리를 못 불러왔어요.</span></div>';
      if(!v)return '<div class="card bld"><b>v'+nextVer()+' 업데이트 최종 내용</b> <span class="muted sm">아직 정리 전이에요. 확정 카드가 생기면 Claude가 「앱 버전」 메뉴에 적어요.</span></div>';
      return '<div class="card bld"><b>v'+esc(String(v.code))+' 업데이트 최종 내용</b> <span class="muted sm">'+(v.state==='review'?'(앱 가게 검토 중)':'(아직 앱 가게에 안 올림)')+'</span>'+
        '<ul class="bld-c">'+(v.items||[]).map(function(i){return '<li>'+(i.w?'<b>'+esc(i.w)+'</b> · ':'')+esc(i.t)+'</li>'}).join('')+'</ul>'+
        '<div class="muted sm">같은 내용이 「앱 버전」 메뉴의 아직 안 올림 칸에도 있어요.</div></div>';
    }
    // 지난 업데이트(2026-12-12 사용자 지시): 앱 가게에 올린 버전마다 실린 카드·뺀 카드·최종 내용. 최신 버전만 펼침
    function pcard(t){return '<div style="--pc:'+pc(t.owner)+'">'+card(t)+'</div>'}
    function sumGroups(items,inn){
      var gs=[],at={};items.forEach(function(x){var k=(Array.isArray(x.c)?x.c:[]).slice().sort().join(',');if(!k){gs.push({k:'',it:[x]});return}if(at[k]==null){at[k]=gs.length;gs.push({k:k,it:[]})}gs[at[k]].it.push(x)});
      return gs.map(function(g){var cs=g.k?g.k.split(',').map(function(id){return inn.filter(function(t){return t.id==id})[0]}).filter(Boolean):[];
        return '<div class="sumg"><ul class="bld-c">'+g.it.map(function(x){return '<li>'+(x.w?'<b>'+esc(x.w)+'</b> · ':'')+esc(x.t)+'</li>'}).join('')+'</ul>'+
          (cs.length?'<details><summary class="btn sm">자세히 보기 · 카드 '+cs.length+'장</summary>'+cs.map(pcard).join('')+'</details>':'')+'</div>'}).join('');
    }
    // 12/12 사용자 지적: 확정 칸엔 올린 날 고르기·사람별 두 칸이 필요 없음 → 확정 카드를 한 목록으로(담당자는 테두리 색·카드 아래 이름)
    function confList(){
      var f=list.filter(function(t){return t.confirmed_in&&!t.shipped_in}),fd=f.filter(inDate);
      return applyBar(f)+dateBar()+'<div class="card bld"><b>'+esc((f[0]&&f[0].confirmed_in)||('v'+nextVer()))+'에 실을 카드 '+f.length+'건</b>'+(fd.length<f.length?' <span class="muted sm">(고른 날 '+fd.length+'건)</span>':'')+(fd.length?byDate(fd):f.length?'<div class="muted sm">고른 날에 올린 카드가 없어요.</div>':'<div class="muted sm">아직 없어요. 예정 목록에서 「통과」를 누르면 여기로 와요.</div>')+'</div>';
    }
    // 업데이트 적용(12/12 사용자 지시, db/0151): 확정 카드를 앱 본판에 합침. 태욱 작업은 GitHub이 합치고 앱이 만들어지는지까지 봄. 앱 가게에 올리는 건 따로
    function applyBar(f){
      var w=f.filter(function(t){return !t.applied_at}),a=builds.filter(function(b){return b.kind==='apply'})[0],act=builds.some(function(b){return b.status==='queued'||b.status==='running'});
      return '<div class="card bld"><div class="cb-row"><button class="btn primary" id="cl_apply"'+(act||!w.length?' disabled':'')+'>업데이트 적용</button>'+
        '<span class="muted sm">'+(w.length?'확정 카드 '+w.length+'건을 앱 본판에 합쳐요. 합친 뒤에도 앱이 잘 만들어지는지 확인하고 넣어요. 앱 가게에 올리는 건 아래 「콘솔 업데이트」예요.':f.length?'확정 카드가 모두 본판에 들어갔어요. 이제 앱 가게에 올리면 돼요.':'적용할 확정 카드가 없어요.')+'</span></div>'+
        (a?'<div class="bld-st"><b>최근 적용</b> · '+esc({queued:'준비 중',running:'합치는 중',done:'다 됨',failed:'못 함'}[a.status]||a.status)+' · '+esc(dt(a.created_at))+(a.requested_by?' · '+esc(a.requested_by)+'님':'')+
          (a.message?'<div class="muted sm">'+esc(a.status==='failed'?failMsg(a.message):a.message)+'</div>':'')+'</div>':'')+relBar(f,act)+'</div>';
    }
    // 콘솔 업데이트(12/14 사용자 지시, db/0156): GitHub이 버전 올림 → 출시용 앱 파일 → 플레이 콘솔 비공개(Alpha)에 올려 검토 맡김
    function relVer(f){return (f[0]&&f[0].confirmed_in)||('v'+nextVer())}
    function relMine(){return list.filter(function(t){return t.owner==='선민'&&t.status!=='done'&&!t.confirmed_in&&!t.shipped_in&&!t.dropped_in})}
    function relBar(f,act){
      if(!isOwner)return '';
      var ver=relVer(f),m=relMine(),r=builds.filter(function(b){return b.kind==='release'})[0],uv=((upd&&upd.versions)||[]).filter(function(x){return 'v'+x.code===ver})[0],sent=(r&&r.version===ver&&r.status!=='failed')||(uv&&uv.state!=='next');
      return '<div class="cb-row" style="margin-top:10px"><button class="btn primary" id="cl_release"'+(act||sent||!(f.length+m.length)?' disabled':'')+'>콘솔 업데이트</button>'+
        '<span class="muted sm">'+(sent?esc(ver)+'는 이미 올렸어요. 게시된 뒤 꼭 업데이트 설정은 Claude가 해요.':esc(ver)+' 앱 파일을 만들어 플레이 콘솔에 올리고 구글 검토를 맡겨요(15분쯤). 확정 카드 '+f.length+'건'+(m.length?'과 아직 확정 안 된 선민 카드 '+m.length+'건':'')+'이 실려요.')+'</span></div>'+
        (r?'<div class="bld-st"><b>최근 콘솔 업데이트</b> · '+esc(r.version||'')+' · '+esc({queued:'준비 중',running:'올리는 중',done:'검토 맡김',failed:'못 함'}[r.status]||r.status)+' · '+esc(dt(r.created_at))+(r.requested_by?' · '+esc(r.requested_by)+'님':'')+
          (r.message?'<div class="muted sm">'+esc(r.message)+'</div>':'')+(r.run_url&&/^https:\/\/github\.com\//.test(r.run_url)?' <a class="lnk" target="_blank" rel="noopener" href="'+esc(r.run_url)+'">자세히 보기</a>':'')+'</div>':'');
    }
    function pastBar(){
      var vs={};list.forEach(function(t){[t.shipped_in,t.dropped_in].forEach(function(v){if(v)vs[v]=1})});
      var ks=Object.keys(vs).sort(function(a,b){return +b.slice(1)-+a.slice(1)});
      if(!ks.length)return '';
      return '<div class="card bld"><b>지난 업데이트</b> <span class="muted sm">앱 가게에 올린 버전마다 무엇이 들어갔고 무엇을 뺐는지예요.</span>'+ks.map(function(v,i){
        var inn=list.filter(function(t){return t.shipped_in===v}),out=list.filter(function(t){return t.dropped_in===v});
        var u=((upd&&upd.versions)||[]).filter(function(x){return 'v'+x.code===v})[0];
        return '<details class="grp-c"'+(i?'':' open')+'><summary><b>'+esc(v)+'</b>'+(u&&u.name?' <span class="muted sm">('+esc(u.name)+')</span>':'')+' · 들어간 일 '+inn.length+'건'+(out.length?' · 뺀 일 '+out.length+'건':'')+'</summary>'+
          // 12/12 사용자 지시: 요약마다 옆에 자세히 보기(그 요약이 나온 카드). 같은 카드에서 나온 요약은 한 묶음. 요약↔카드 = updates.json items[].c
          (u&&u.items&&u.items.length?'<div class="fl">바뀐 점 요약 <span class="muted sm">(「앱 버전」 메뉴와 같은 내용)</span></div>'+sumGroups(u.items,inn):'')+
          (function(){var used={};((u&&u.items)||[]).forEach(function(x){(Array.isArray(x.c)?x.c:[]).forEach(function(id){used[id]=1})});var rest=inn.filter(function(t){return !used[t.id]});
            return (rest.length?'<details class="sumg"><summary class="btn">요약에 없는 카드 '+rest.length+'장 자세히 보기</summary>'+rest.map(pcard).join('')+'</details>':'')+
              (out.length?'<details class="sumg"><summary class="btn">뺀 일 '+out.length+'건 자세히 보기 (앱에 안 들어감)</summary>'+out.map(pcard).join('')+'</details>':'')})()+
          '</details>';
      }).join('')+'</div>';
    }
    // 적용하기 = 업데이트 예정 카드로 시험판(연습용 앱) 만들기. GitHub이 만들고(5~10분) 다 되면 내려받기 단추가 생김(db/0146, 서버 함수 collab-build)
    var BST={queued:'준비 중',running:'만드는 중',done:'다 만듦',failed:'못 만듦'};
    var FST={queued:'깔 차례 기다리는 중',running:'까는 중',done:'깔았어요',failed:'못 깔았어요',kakao:'카톡으로 보냈어요'};
    // 못 만든 까닭을 쉬운 말로(12/12): '태욱 작업 #6(작업 묶음 #7)을 합치다 겹침이 남: 파일들' → 카드 이름·화면 파일 이름만
    function failMsg(m){
      var w=/작업 #(\d+)/.exec(m),t=w&&list.filter(function(x){return new RegExp('작업 #'+w[1]+'\\b').test(x.work_note||'')})[0];
      if(!/겹침/.test(m))return m;
      var f=(m.split(':').slice(1).join(':').match(/[A-Za-z0-9_]+\.(kt|xml|java)/g)||[]).filter(function(x,i,a){return a.indexOf(x)===i});
      return (t?'「'+t.topic+'」 작업':'한 작업')+'이 이미 앱에 들어간 고침과 같은 곳을 고쳐서 합치지 못했어요'+(f.length?' (겹친 파일: '+f.join(', ')+')':'')+'. Claude에게 "겹침 풀어 줘"라고 말해 주세요.';
    }
    // 12/13 사용자 지시: 받기·깔기를 누를 때마다 어디에·언제·결과를 남겨 보이게(db/0153 collab_installs). 폰에서 써 보고 문제없으면 「업데이트 확정으로 넘기기」
    var DEV={flip:'Z플립',edge:'엣지',this:'이 기기',kakao:'카톡'},IST={done:'설치 성공',failed:'설치 실패',kakao:'카톡으로 주소 보냄',sent:'내려받기 시작'};
    function instLog(b){
      var r=b.installs||[];if(!r.length)return '';
      var left=(b.cards||[]).filter(function(id){var t=list.filter(function(x){return x.id==id})[0];return t&&t.next_update&&!t.confirmed_in&&!t.shipped_in&&!t.dropped_in}).length;
      return '<div class="inst"><div class="muted sm"><b>설치 기록</b></div><ul class="inst-l">'+r.map(function(x){
        return '<li class="'+(x.status==='done'?'ok':x.status==='failed'?'bad':'')+'">'+esc(dt(x.at))+' · <b>'+esc(DEV[x.device]||x.device)+'</b> · '+esc(IST[x.status]||x.status)+(x.msg?' · '+esc(x.msg):'')+(x.by_name?' · '+esc(x.by_name)+'님':'')+'</li>'}).join('')+'</ul>'+
        (b.status==='done'&&left?'<div class="cb-row"><button class="btn primary cl-conf" data-id="'+esc(String(b.id))+'" data-n="'+left+'">업데이트 확정으로 넘기기</button><span class="muted sm">폰에서 써 보고 문제없을 때 누르면, 이 시험판에 담긴 예정 카드 '+left+'건이 「업데이트 확정」으로 가요.</span></div>':'')+'</div>';
    }
    function buildBar(n){
      // 12/12 사용자 지시: 최종 업데이트로 나간(실림·뺌) 카드만 담긴 시험판은 예정 목록에 남기지 않음. 만드는 중인 것은 그대로
      var live=function(b){return b.status==='queued'||b.status==='running'||(b.cards||[]).some(function(id){var t=list.filter(function(x){return x.id==id})[0];return t&&!t.shipped_in&&!t.dropped_in})};
      var tb=builds.filter(function(b){return b.kind!=='apply'}),bs=tb.filter(live),act=builds.some(function(b){return b.status==='queued'||b.status==='running'});
      var h='<div class="card bld"><div class="cb-row"><button class="btn primary" id="cl_build"'+(act||!n?' disabled':'')+'>적용하기</button>'+
        '<span class="muted sm">'+(n?'업데이트 예정 '+n+'건을 담은 시험판(연습용 앱)을 만들어요. 5~10분 걸려요.':'업데이트 예정 카드가 없어요.')+'</span></div>';
      // 12/11 사용자 지시: 시험판마다 담긴 카드 목록을 남겨, 플립에 받은 파일에 무엇이 들었는지 보이게. 최근 5개(서버가 5개만 줌)
      bs.forEach(function(b,i){
        var cs=(b.cards||[]).map(function(id){var t=list.filter(function(x){return x.id==id})[0];return '<li>'+esc(t?(t.owner?t.owner+' · ':'')+(t.topic||'(주제 없음)'):'카드 '+id+' (지워짐)')+'</li>'}).join('');
        h+='<div class="bld-st'+(i?' old':'')+'"><b>시험판 '+esc(String(b.id))+'</b> · '+esc(BST[b.status]||b.status)+' · '+esc(dt(b.created_at))+(b.requested_by?' · '+esc(b.requested_by)+'님':'')+
          (b.message?'<div class="muted sm">'+esc(b.status==='failed'?failMsg(b.message):b.message)+'</div>':'')+
          '<div class="muted sm">담긴 작업 '+(b.cards||[]).length+'건</div>'+(cs?'<ul class="bld-c">'+cs+'</ul>':'')+
          // 12/12 사용자 지시: 보내는 길(이 기기에 받기·Z플립에 깔기=이 컴퓨터가 무선으로). 12/13: 엣지는 무선으로 먼저 깔고, 못 찾으면 카톡. 카톡으로만 받기도 따로
          (b.status==='done'&&b.apk_path?'<div class="muted sm">다 만들면 엣지에 저절로 깔아요(이 컴퓨터가 무선으로). 엣지를 못 찾으면 카톡 \'나와의 채팅\'으로 받는 주소가 가요(3일 동안 열림): 주소를 누르고 \'내 파일 → Download\'에서 파일을 눌러 설치해요.</div>':'')+
          (b.edge_status==='queued'||b.edge_status==='running'?'<div class="muted sm">엣지: '+esc(b.edge_status==='queued'&&Date.now()-new Date(b.edge_at)>12e4?'아직 컴퓨터가 안 받았어요. 컴퓨터가 꺼져 있으면 \'카톡으로 받기\'를 눌러 주세요.':FST[b.edge_status])+'</div>':'')+
          (b.flip_status==='queued'||b.flip_status==='running'?'<div class="muted sm">Z플립: '+esc(b.flip_status==='queued'&&Date.now()-new Date(b.flip_at)>12e4?'아직 컴퓨터가 안 받았어요. 컴퓨터가 켜져 있어야 깔려요(켜지면 이어서 깔아요).':FST[b.flip_status])+'</div>':'')+
          instLog(b)+
          '<div class="cb-row">'+(b.status==='done'&&b.apk_path?'<button class="btn'+(i?'':' primary')+' cl-apk" data-id="'+esc(String(b.id))+'" data-apk="'+esc(b.apk_path)+'">이 기기에 받기</button>'+
            '<button class="btn cl-flip" data-id="'+esc(String(b.id))+'"'+(b.flip_status==='queued'||b.flip_status==='running'?' disabled':'')+'>Z플립에 깔기</button>'+
            '<button class="btn cl-edge" data-id="'+esc(String(b.id))+'"'+(b.edge_status==='queued'||b.edge_status==='running'?' disabled':'')+'>엣지에 받기</button>'+
            '<button class="btn cl-kakao" data-id="'+esc(String(b.id))+'">카톡으로 받기</button>':'')+
          (b.run_url&&/^https:\/\/github\.com\//.test(b.run_url)?'<a class="lnk" href="'+esc(b.run_url)+'" target="_blank" rel="noopener">만드는 과정 자세히 보기</a>':'')+'</div></div>';
      });
      return h+'</div>';
    }
    function staffCard(){
      if(!isOwner)return '';
      var h='<details class="card" id="cl_staff" style="margin-top:16px"'+(staff&&staff.open?' open':'')+'><summary><b>직원 관리</b> <span class="muted sm">(대표만 보여요)</span></summary>'+
        '<div class="muted sm" style="margin-top:6px">새 직원 이름을 넣고 초대 번호를 만들면 가입 주소가 나와요. 그 주소를 직원에게 보내면, 직원이 자기 메일로 가입하고 폰 인증앱을 등록해요. 번호는 7일 동안 한 번만 쓸 수 있어요. 직원은 대표와 같은 관리센터 전체를 봐요.</div>'+
        '<div class="cb-row"><input id="cl_st_name" maxlength="20" placeholder="직원 이름 (예: 태욱)" style="flex:1;min-width:140px"><button class="btn primary" id="cl_st_make">초대 번호 만들기</button></div>';
      if(staff&&staff.made)h+='<div class="card" style="margin-top:8px"><b>'+esc(staff.made.name)+' 님 가입 주소</b><div class="mono sm" style="word-break:break-all;margin:4px 0">'+esc(JOIN+staff.made.code)+'</div><button class="btn" id="cl_st_copy">주소 복사</button> <span class="muted sm">초대 번호 '+esc(staff.made.code)+'</span></div>';
      if(staff&&staff.data){
        var inv=staff.data.invites||[],mem=staff.data.members||[];
        h+='<div class="fl">아직 가입 안 한 초대 '+inv.length+'개</div>'+(inv.length?inv.map(function(v){return '<div class="cb-row"><span>'+esc(v.name)+'</span><span class="muted sm">'+esc(v.code)+' · '+esc(dt(v.expires_at))+'까지</span><button class="btn" data-copy="'+esc(v.code)+'">주소 복사</button><button class="btn" data-cancel="'+esc(v.code)+'">취소</button></div>'}).join(''):'<div class="muted sm">없어요</div>')+
          '<div class="fl">관리센터에 들어올 수 있는 사람 '+mem.length+'명</div>'+mem.map(function(m){var own=m.email==='sleepsave2026@gmail.com';return '<div class="cb-row"><span>'+esc(m.name||'(이름 없음)')+'</span><span class="muted sm">'+esc(m.email)+'</span>'+(own?'<span class="chip">대표</span>':'<button class="btn" data-remove="'+esc(m.email)+'">빼기</button>')+'</div>'}).join('');
      }else h+='<div class="muted sm" style="margin-top:8px">불러오는 중…</div>';
      return h+'</details>';
    }
    async function loadStaff(){
      if(!isOwner)return;
      var r=await sb.rpc('admin_staff_list');
      staff=staff||{};staff.data=r.error?{invites:[],members:[]}:r.data;
      if(r.error)alert('직원 목록을 못 불러왔어요: '+r.error.message);
      draw();
    }
    function copy(t){(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){alert('복사했어요. 직원에게 보내 주세요.')},function(){prompt('아래 주소를 복사해 주세요',t)})}
    function bindStaff(box){
      var d=box.querySelector('#cl_staff');if(!d)return;
      d.ontoggle=function(){staff=staff||{};staff.open=d.open};
      d.querySelector('#cl_st_make').onclick=async function(){
        var n=d.querySelector('#cl_st_name');if(!n.value.trim()){n.focus();return}
        this.disabled=true;
        var r=await sb.rpc('admin_staff_invite',{p_name:n.value});
        this.disabled=false;
        if(r.error){alert(/name taken/.test(r.error.message)?'같은 이름의 사람이 이미 있어요. 다른 이름으로 해 주세요.':'만들지 못했어요: '+r.error.message);return}
        staff.made=r.data;staff.open=true;loadStaff();
      };
      var cp=d.querySelector('#cl_st_copy');if(cp)cp.onclick=function(){copy(JOIN+staff.made.code)};
      d.querySelectorAll('[data-copy]').forEach(function(b){b.onclick=function(){copy(JOIN+b.dataset.copy)}});
      d.querySelectorAll('[data-cancel]').forEach(function(b){b.onclick=async function(){
        if(!confirm('이 초대 번호를 못 쓰게 할까요?'))return;
        var r=await sb.rpc('admin_staff_invite_cancel',{p_code:b.dataset.cancel});if(r.error)alert('취소하지 못했어요: '+r.error.message);
        if(staff.made&&staff.made.code===b.dataset.cancel)staff.made=null;loadStaff();
      }});
      d.querySelectorAll('[data-remove]').forEach(function(b){b.onclick=async function(){
        if(!confirm(b.dataset.remove+' 계정을 관리센터에서 뺄까요?\n그 사람은 더 이상 들어오지 못해요. 지난 할 일·댓글은 남아요.'))return;
        var r=await sb.rpc('admin_staff_remove',{p_email:b.dataset.remove});if(r.error)alert('빼지 못했어요: '+r.error.message);
        load();loadStaff();
      }});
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
      bindStaff(box);
      var ab=box.querySelector('#cl_addbox');ab.ontoggle=function(){addOpen=ab.open};
      box.querySelectorAll('details.kgrp').forEach(function(d){d.ontoggle=function(){var k=d.dataset.shut;if(d.open===!d.dataset.inv)delete SHUT[k];else SHUT[k]=1;try{localStorage.setItem('collab_shut',JSON.stringify(SHUT))}catch(e){}}});
      box.querySelector('#cl_all').onclick=function(){onlyNext=false;onlyConf=false;draw()};
      box.querySelector('#cl_only_next').onclick=function(){onlyNext=true;onlyConf=false;draw()};
      box.querySelector('#cl_only_conf').onclick=function(){onlyConf=true;onlyNext=false;draw()};
      var bb=box.querySelector('#cl_build');if(bb)bb.onclick=async function(){
        if(!confirm('업데이트 예정 카드를 담은 시험판을 만들까요?\n5~10분 뒤 이 자리에 내려받기 단추가 생겨요.'))return;
        bb.disabled=true;var r=await sb.functions.invoke('collab-build',{body:{action:'request'}});
        if(r.error){var m=r.error.message;try{m=(await r.error.context.json()).error||m}catch(e){}alert('시험판을 시작하지 못했어요: '+m)}
        load(false)};
      box.querySelectorAll('.cl-apk').forEach(function(ba){ba.onclick=async function(){
        var r=await sb.storage.from('test-builds').createSignedUrl(ba.dataset.apk,600,{download:true});
        if(r.error){alert('내려받지 못했어요: '+r.error.message);return}
        var ua=navigator.userAgent,dv=/SM-F7/.test(ua)?'Z플립':/SM-S93/.test(ua)?'엣지':/Android/.test(ua)?'안드로이드 폰':/Windows/.test(ua)?'윈도 컴퓨터':/iPhone|iPad|Mac/.test(ua)?'애플 기기':'다른 기기';
        await sb.rpc('admin_collab_install_note',{p_id:+ba.dataset.id,p_device:'this',p_msg:dv+'에서 받기 시작(설치는 폰에서 직접)'});
        location.href=r.data.signedUrl}});
      var ap=box.querySelector('#cl_apply');if(ap)ap.onclick=async function(){
        if(!confirm('확정 카드를 앱 본판에 합칠까요?\n태욱 님 작업이 있으면 GitHub이 합치고 앱이 만들어지는지 봐요(5~10분). 문제가 있으면 아무것도 넣지 않고 까닭을 알려 줘요.'))return;
        ap.disabled=true;var r=await sb.functions.invoke('collab-build',{body:{action:'apply'}});
        if(r.error){var m=r.error.message;try{m=(await r.error.context.json()).error||m}catch(e){}alert('적용하지 못했어요: '+m);ap.disabled=false}
        load(false)};
      var rl=box.querySelector('#cl_release');if(rl)rl.onclick=async function(){
        var f=list.filter(function(t){return t.confirmed_in&&!t.shipped_in}),ver=relVer(f),m=relMine();
        if(!confirm(ver+'을 플레이 콘솔에 올려 구글 검토를 맡길까요?\n확정 카드 '+f.length+'건'+(m.length?'과 아직 확정 안 된 선민 카드 '+m.length+'건':'')+'이 실려요. 대표님이 다 시험해 본 것으로 보고 올려요.'))return;
        var notes=prompt('사용자에게 보일 출시 노트(한두 줄). 행동 표현(잠그다·내려놓다)은 쓰지 말고 보상은 캐시로 적어 주세요.','새 화면과 기능이 더 좋아졌어요.');
        if(notes==null)return;
        rl.disabled=true;var r=await sb.functions.invoke('collab-build',{body:{action:'release',ver:ver,notes:notes}});
        if(r.error){var e=r.error.message;try{e=(await r.error.context.json()).error||e}catch(x){}alert('올리지 못했어요: '+e);rl.disabled=false}
        load(false)};
      box.querySelectorAll('.cl-flip').forEach(function(bf){bf.onclick=async function(){
        if(!confirm('시험판 '+bf.dataset.id+'번을 Z플립에 깔까요?\n이 컴퓨터가 켜져 있고, 플립이 같은 와이파이에 있어야 해요. 1분쯤 걸려요.'))return;
        bf.disabled=true;var r=await sb.rpc('admin_collab_flip',{p_id:+bf.dataset.id});
        if(r.error)alert('부탁하지 못했어요: '+r.error.message);load(false)}});
      box.querySelectorAll('.cl-edge').forEach(function(be){be.onclick=async function(){
        if(!confirm('시험판 '+be.dataset.id+'번을 엣지에 보낼까요?\n이 컴퓨터가 엣지를 무선으로 찾으면 바로 깔고, 못 찾으면 카톡으로 주소를 보내요. 1분쯤 걸려요.'))return;
        be.disabled=true;var r=await sb.rpc('admin_collab_edge',{p_id:+be.dataset.id});
        if(r.error)alert('부탁하지 못했어요: '+r.error.message);load(false)}});
      box.querySelectorAll('.cl-kakao').forEach(function(bk){bk.onclick=async function(){
        bk.disabled=true;var r=await sb.functions.invoke('collab-build',{body:{action:'kakao',id:+bk.dataset.id}});
        if(r.error){var m=r.error.message;try{m=(await r.error.context.json()).error||m}catch(e){}alert('카톡을 보내지 못했어요: '+m);bk.disabled=false}
        else{bk.textContent='카톡 보냄 ✓';await sb.rpc('admin_collab_install_note',{p_id:+bk.dataset.id,p_device:'kakao',p_msg:'카톡 \'나와의 채팅\'으로 받는 주소 보냄(설치는 폰에서 직접)'});load(false)}}});
      box.querySelectorAll('.cl-conf').forEach(function(bc){bc.onclick=async function(){
        var ver='v'+nextVer();
        if(!confirm('시험판 '+bc.dataset.id+'번을 폰에서 확인했고 문제없나요?\n담긴 예정 카드 '+bc.dataset.n+'건을 '+ver+' 「업데이트 확정」으로 넘겨요.'))return;
        bc.disabled=true;var r=await sb.rpc('admin_collab_build_confirm',{p_id:+bc.dataset.id,p_ver:ver});
        if(r.error){alert('넘기지 못했어요: '+r.error.message);bc.disabled=false;return}
        alert(r.data+'건을 업데이트 확정으로 넘겼어요. 「업데이트 확정」에서 「업데이트 적용」을 누르면 앱 본판에 들어가요.');load(false)}});
      box.querySelectorAll('[data-range]').forEach(function(b){b.onclick=function(){dRange=b.dataset.range;if(dRange==='pick'&&!dFrom&&!dTo){dFrom=ymd(Date.now()-6*864e5);dTo=ymd(Date.now())}draw()}});
      var df=box.querySelector('#cl_dfrom'),dto=box.querySelector('#cl_dto');
      if(df)df.onchange=function(){dFrom=df.value;draw()};
      if(dto)dto.onchange=function(){dTo=dto.value;draw()};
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
        var ks=el.querySelector('[data-a=kind]');
        if(ks)ks.onchange=async function(){
          ks.disabled=true;
          var r=await sb.rpc('admin_collab_save',{p_id:t.id,p_topic:t.topic||'(주제 없음)',p_title:t.title,p_screen:t.screen,p_kind:ks.value});
          if(r.error)alert('저장하지 못했어요: '+r.error.message);
          load();
        };
        var nx=el.querySelector('[data-a=next]');
        if(nx)nx.onclick=async function(){
          // 12/15: 예정 목록의 「✓ 추가 예정」을 확인 단추로 알고 눌러 두 카드가 빠짐 → 이름을 '빼기'로, 뺄 땐 한 번 묻기
          if(t.next_update&&!confirm('"'+(t.topic||'')+'"을(를) 업데이트 예정에서 뺄까요?'))return;
          nx.disabled=true;
          var r=await sb.rpc('admin_collab_next',{p_id:t.id,p_on:!t.next_update});
          if(r.error){alert('저장하지 못했어요: '+r.error.message);nx.disabled=false;return}
          load();
        };
        [['pass','pass'],['fix','fix'],['unrev',null]].forEach(function(p){
          var b=el.querySelector('[data-a='+p[0]+']');if(!b)return;
          b.onclick=async function(){
            var ver='v'+nextVer();
            if(p[1]==='pass'&&!confirm('"'+(t.topic||'')+'" 시험판 검수 통과로 하고 '+ver+' 업데이트에 싣기로 확정할까요?'))return;
            if(p[1]===null&&b.dataset.conf&&!confirm('"'+(t.topic||'')+'" 확정을 취소하고 업데이트 예정 목록으로 되돌릴까요?'))return;
            if(p[1]==='fix'&&!confirm('"'+(t.topic||'')+'"에 다시 고쳐 달라고 표시할까요?\n무엇을 고칠지는 댓글로 남겨 주세요.'))return;
            b.disabled=true;
            var r=await sb.rpc('admin_collab_review',{p_id:t.id,p_result:p[1],p_ver:p[1]==='pass'?ver:null});
            if(r.error){alert('저장하지 못했어요: '+r.error.message);b.disabled=false;return}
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
          if(!confirm('"'+(t.topic||t.title)+'" 할 일과 댓글을 지울까요?'))return;
          var r=await sb.rpc('admin_collab_delete',{p_id:t.id});
          if(r.error)alert('지우지 못했어요: '+r.error.message);
          load();
        };
        // 카드 주제·본문 고치기(누구나): 누를 때만 입력칸을 만든다(숨은 입력칸이 있으면 30초 새로고침이 멈춤)
        el.querySelector('[data-a=edit]').onclick=function(){
          if(el.querySelector('.ed'))return;
          var d=document.createElement('div');d.className='ed';
          d.innerHTML='<label class="fl">주제<input data-k="et" maxlength="120"></label><label class="fl">내용<textarea data-k="eb" rows="3" maxlength="2000"></textarea></label><div class="cb-row"><button class="btn primary" data-a="esave">저장</button><button class="btn" data-a="ecancel">취소</button></div>';
          d.querySelector('[data-k=et]').value=t.topic||'';d.querySelector('[data-k=eb]').value=t.title||'';
          el.querySelector('.ck').after(d);d.querySelector('[data-k=et]').focus();
          d.querySelector('[data-a=ecancel]').onclick=function(){d.remove()};
          d.querySelector('[data-a=esave]').onclick=async function(){
            var tp=d.querySelector('[data-k=et]').value.trim();if(!tp){d.querySelector('[data-k=et]').focus();return}
            this.disabled=true;
            var r=await sb.rpc('admin_collab_save',{p_id:t.id,p_topic:tp,p_title:d.querySelector('[data-k=eb]').value,p_screen:t.screen,p_kind:t.kind});
            if(r.error){alert('저장하지 못했어요: '+r.error.message);this.disabled=false;return}
            d.remove();load();
          };
        };
        el.querySelectorAll('.cm').forEach(function(cm){
          var id=Number(cm.dataset.cid),m=(t.comments||[]).find(function(x){return x.id===id});
          cm.querySelector('[data-a=cdel]').onclick=async function(){
            if(!confirm('이 댓글을 지울까요?'))return;
            var r=await sb.rpc('admin_collab_comment_delete',{p_id:id});
            if(r.error)alert('지우지 못했어요: '+r.error.message);
            load();
          };
          cm.querySelector('[data-a=cedit]').onclick=function(){
            if(cm.querySelector('.ed'))return;
            var b=cm.querySelector('.cm-b'),d=document.createElement('div');d.className='ed cb-row';
            d.innerHTML='<textarea data-k="ce" rows="2" maxlength="2000"></textarea><button class="btn primary" data-a="csave">저장</button><button class="btn" data-a="ccancel">취소</button>';
            d.querySelector('textarea').value=m?m.body:'';b.hidden=true;b.after(d);d.querySelector('textarea').focus();
            d.querySelector('[data-a=ccancel]').onclick=function(){d.remove();b.hidden=false};
            d.querySelector('[data-a=csave]').onclick=async function(){
              var v=d.querySelector('textarea').value.trim();if(!v)return;
              this.disabled=true;
              var r=await sb.rpc('admin_collab_comment_edit',{p_id:id,p_body:v});
              if(r.error){alert('저장하지 못했어요: '+r.error.message);this.disabled=false;return}
              load();
            };
          };
        });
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
        if(!upd)try{upd=(await ctx.getDoc('updates',true)).body||{}}catch(e){}
        me=(r.data&&r.data.me)||null;list=(r.data&&r.data.tasks)||[];builds=(r.data&&r.data.builds)||[];
        people=((r.data&&r.data.people)||[]).slice();if(!people.length)people=['선민'];
        list.forEach(function(t){if(t.owner&&people.indexOf(t.owner)<0)people.push(t.owner)});
        var wasOwner=isOwner;isOwner=!!(r.data&&r.data.owner);draw();if(isOwner&&!wasOwner)loadStaff();
      }catch(e){
        box.innerHTML='<div class="card"><b>협업 판을 못 불러왔어요</b><p class="muted">'+esc(e.message)+'</p><button class="btn" id="retry">다시 시도</button></div>';
        box.querySelector('#retry').onclick=function(){load(true)};
      }finally{busy=false}
    }
    root.innerHTML='<div id="cl"></div>';
    var st=document.createElement('style');
    st.textContent='#cl{--ps:var(--accent);--pt:#C2410C;--nx:#7C3AED}@media (prefers-color-scheme:dark){#cl{--pt:#FB923C}}'+
      '#cl .bld{margin:8px 0;padding:12px 14px;border-left:3px solid var(--nx)}#cl .bld-st{margin-top:10px;padding-top:8px;border-top:1px solid var(--line,#e2e8f0)}#cl .bld-st.old{opacity:.75}#cl .inst{margin:6px 0;padding:6px 10px;border-radius:8px;background:var(--surface-2,#f1f5f9)}#cl .inst-l{margin:2px 0 4px;padding-left:1.1em;font-size:12.5px}#cl .inst-l li.ok b{color:#15803d}#cl .inst-l li.bad b{color:#b91c1c}#cl .sumg{margin:6px 0;padding:6px 0 6px;border-top:1px solid var(--line,#e2e8f0)}#cl .sumg .bld-c{margin:2px 0 4px}#cl .sumg>details>summary{display:inline-block;margin:0 0 4px 1.2em}#cl .bld-c{margin:4px 0 6px;padding-left:1.2em;font-size:13px}#cl .sm{font-size:12px}#cl input:not([type=checkbox]),#cl textarea{background:var(--surface-2);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:7px 9px;font:inherit;font-size:13px}'+
      '#cl .ar{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}#cl .at{display:flex;flex-direction:column;align-items:center;gap:3px;width:68px;padding:5px 3px;background:var(--surface-2);color:var(--ink);border:2px solid transparent;border-radius:10px;font:inherit;font-size:11.5px;cursor:pointer}#cl .at img,#cl .at-none{width:40px;height:64px;object-fit:cover;object-position:top;border-radius:5px;border:1px solid var(--line);background:var(--surface)}#cl .at-none{display:flex;align-items:center;justify-content:center;color:var(--muted,#888)}#cl .at.on{border-color:var(--accent);font-weight:700}#cl .at:focus-visible{outline:2px solid var(--accent);outline-offset:1px}'+
      '#cl .cb-th{float:left;width:56px;height:90px;object-fit:cover;object-position:top;border-radius:4px;border:1px solid var(--line);margin:0 8px 2px 0}'+
      '#cl #cl_new_title,#cl #cl_new_topic{display:block;font-weight:400;width:100%;box-sizing:border-box;margin-top:4px;resize:vertical}#cl .fl{display:block;margin-top:10px;font-size:13px;font-weight:700}#cl .cb-body{display:block;margin-top:3px;white-space:pre-wrap;font-size:13.5px}#cl .cb-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}'+
      '#cl .brief{border-left:4px solid var(--pc);background:var(--surface,#fff);border-radius:8px;margin:0 0 6px;padding:8px 10px;border-top:1px solid var(--line);border-right:1px solid var(--line);border-bottom:1px solid var(--line)}#cl .brief>summary{margin:0;font-weight:400}#cl .brief[open]>summary{margin-bottom:8px}#cl .bf-s{display:block;color:var(--muted);font-size:13px;margin-top:2px;padding-left:18px}#cl .bf-d{font-weight:800;margin:12px 0 6px;font-size:13.5px}'+
      '#cl .cb-row textarea{flex:1;min-width:140px;resize:vertical}#cl .grp-c{margin-top:14px}#cl .grp-h,#cl summary{font-weight:700;margin-bottom:8px}#cl summary{cursor:pointer}'+
      '#cl .cb{position:relative;margin-bottom:8px;border-left:4px solid var(--pc);padding-right:40px}#cl .cb-title{font-size:14.5px}#cl .cm{border-top:1px solid var(--line);margin-top:8px;padding-top:6px}#cl .cm-b{white-space:pre-wrap;margin-top:2px}'+
      '#cl .cb-tools{position:absolute;top:6px;right:6px;display:flex;align-items:center;gap:4px}#cl .cb-tools .nx{padding:3px 8px;font-size:12px;min-height:0}#cl .cb:has(.cb-tools .nx){padding-top:40px}#cl .cb .ck{padding-right:28px}#cl .k-fix{--kc:#DC2626}#cl .k-chg{--kc:#D97706}#cl .k-add{--kc:#16A34A}#cl .k-new{--kc:#2563EB}#cl .ksel{color:var(--kc);border-color:var(--kc)!important;background:color-mix(in srgb,var(--kc) 10%,var(--surface,#fff))!important}#cl .ccnt{font-size:13px;font-weight:500;color:var(--muted,#64748b);margin-left:8px}#cl .ccnt b{color:var(--ink,#0f172a)}#cl .chip.kc{color:#fff;background:var(--kc);border-color:var(--kc);padding:2px 9px;border-radius:999px;font-size:13px}#cl summary .chip{margin-right:2px}#cl .ksel{padding:4px 8px;border:1px solid var(--line);border-radius:8px;font:inherit;font-weight:600;background:var(--surface,#fff);cursor:pointer}#cl .x{width:30px;height:30px;border:0;border-radius:8px;background:transparent;color:var(--muted,#888);font-size:20px;line-height:1;cursor:pointer}#cl .x:hover{background:var(--surface-2);color:var(--ink)}'+
      '#cl .ck{display:flex;gap:10px;align-items:flex-start}#cl .ck input{width:20px;height:20px;margin:1px 0 0;flex:none;accent-color:var(--pc);cursor:pointer}'+
      '#cl .is-done .cb-title{text-decoration:line-through;opacity:.65}'+
      '#cl .seg{display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden}#cl .sg{background:var(--surface-2);color:var(--ink);border:0;border-right:1px solid var(--line);padding:7px 12px;font:inherit;font-size:13px;cursor:pointer}#cl .sg:last-child{border-right:0}#cl .sg.on{background:var(--pc,var(--accent));color:#fff;font-weight:700}#cl .sg:focus-visible,#cl .x:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}'+
            '#cl .sh-open{display:block;position:relative;padding:0;overflow:hidden;cursor:zoom-in;background:var(--surface-2)}#cl .sh-open img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}#cl .sh-open i{display:flex;height:100%;align-items:center;justify-content:center;font-style:normal;font-size:12px;color:var(--muted)}#cl .sh-open em{position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.65);color:#fff;font-style:normal;font-size:11px;text-align:center;padding:2px 0}#cl .sh-open:focus-visible{outline:2px solid var(--pc);outline-offset:2px}'+
      '#cl .kmean{list-style:none;padding:0;margin:8px 0 0;line-height:1.7;font-size:12.5px;color:var(--muted)}#cl .kmean b{color:inherit;margin-right:4px}#cl #cl_addbox summary{margin-bottom:0}#cl #cl_addbox[open] summary{margin-bottom:6px}'+
      '#cl .nxbar{margin:16px 0 4px}#cl .dbar{margin-top:6px}#cl .dbar input[type=date]{padding:4px 6px;border:1px solid var(--line);border-radius:6px;font:inherit}#cl .btn.nx.on{background:var(--nx);color:#fff;border-color:var(--nx)}#cl .cb.is-next{border:2px solid var(--nx);border-left:4px solid var(--pc);box-shadow:0 0 0 3px color-mix(in srgb,var(--nx) 18%,transparent)}#cl .lnk{background:none;border:0;padding:0 4px;font:inherit;font-size:12px;color:var(--muted,#888);text-decoration:underline;cursor:pointer}#cl .lnk:hover{color:var(--ink)}#cl .wn{margin-top:6px;padding:6px 8px;border-radius:6px;background:var(--surface-2);font-size:12px;color:var(--muted,#888);white-space:pre-wrap}#cl .wn b{display:block;font-size:11.5px;margin-bottom:2px}#cl .ed label.fl input,#cl .ed label.fl textarea{display:block;width:100%;box-sizing:border-box;margin-top:4px;font-weight:400}'+
      '.sh-big{position:fixed;inset:0;background:rgba(0,0,0,.85);display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:99;cursor:zoom-out;padding:16px;box-sizing:border-box}.sh-big .sh-row{display:flex;gap:16px;justify-content:center;align-items:flex-start;color:#fff;max-width:100%}.sh-big figure{margin:0;text-align:center;color:#fff;font-size:14px;font-weight:700}.sh-big img{max-width:45vw;max-height:84vh;border-radius:8px;display:block;margin-bottom:6px}.sh-big .sh-none{width:200px;height:300px;display:flex;align-items:center;justify-content:center;border:1px dashed #888;border-radius:8px;margin-bottom:6px}.sh-big .sh-tip{color:#ccc;font-size:12px;margin:10px 0 0}'+
            '#cl .cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-top:16px}#cl .mono{font-family:ui-monospace,Consolas,monospace}#cl .col-h{font-weight:800;color:var(--pc);margin-bottom:6px;font-size:16px;border-bottom:3px solid var(--pc);padding-bottom:6px}'+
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

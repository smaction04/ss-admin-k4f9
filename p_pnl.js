/* 손익: 한 달에 얼마 벌고 얼마 나갔나 + 사람이 늘면 어떻게 될지 예상.
   재료는 admin_pnl_get 한 번(db/0114). 광고 수입은 날짜별 기록(admob_daily, 달러), 확정 금액·입금·비용은 '직접 입력' 탭.
   보고 있는 동안 30초마다 다시 불러온다(입력 탭은 제외). 계산 확인: node test_pnl.js */
(function(){
  var KEYS=[
    ['admob_final_usd','애드몹 확정 수입','달러','다음 달 초 애드몹 > 결제에 나오는 그 달 확정 금액'],
    ['admob_paid_krw','애드몹 실제 입금','원','통장에 들어온 날, 그 달 몫으로'],
    ['tnk_paid_krw','무료충전소(TNK) 실제 입금','원','TNK 정산으로 통장에 들어온 돈, 그 달 몫으로. 비워 두면 TNK가 알려 온 금액으로 셈'],
    ['usd_krw','환율','1달러 = 몇 원','비워 두면 1337.9원'],
    ['fee_gifticon','기프티콘 수수료·부대비용','원','교환 원가 말고 따로 낸 수수료'],
    ['cost_server','서버·도구 비용','원','이번 달 청구액'],
    ['cost_marketing','광고·홍보비','원','쿠폰·광고 집행비'],
    ['cost_other','그 밖의 비용','원','세무·기타']
  ];
  var TYPES={gauge_reward:'게이지 보상',roulette_win:'룰렛 당첨',offerwall_reward:'무료충전소',attendance:'출석',referral:'친구 초대',adjustment:'운영자 조정',booster_use:'부스터에 씀',gifticon_exchange:'기프티콘 교환',gifticon_refund:'기프티콘 환불',auction_entry:'추첨경품 참여',auction_refund:'추첨경품 환불'};
  var n=function(v){return Number(v)||0};
  var num=function(v){return new Intl.NumberFormat('ko-KR').format(Math.round(n(v)))};
  var won=function(v){return num(v)+'원'};
  var cash=function(v){return num(v)+'캐시'};
  var sum=function(o){return Object.keys(o||{}).reduce(function(s,k){return s+n(o[k])},0)};
  var issuedOf=function(ledger){return Object.keys(ledger||{}).reduce(function(s,k){return s+(n(ledger[k])>0&&k.indexOf('refund')<0?n(ledger[k]):0)},0)};
  function ym(s,delta){var p=s.split('-'),d=new Date(+p[0],+p[1]-1+delta,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}
  function nowYm(){return new Date(Date.now()+9*3600*1000).toISOString().slice(0,7)}

  /* 한 달 계산. 광고 수입은 확실한 것부터: 입금 > 확정 > 날짜별 예상 */
  function calc(d){
    var inp=d.inputs||{},iv=function(k){return inp[k]?n(inp[k].v):null};
    var b=d.basis||{},rate=iv('usd_krw')||n(b.usd_krw),per=1+n(b.markup_pct)/100,a=d.admob||{};
    var ads=null,how='';
    if(iv('admob_paid_krw')!=null){ads=iv('admob_paid_krw');how='통장에 들어온 돈'}
    else if(iv('admob_final_usd')!=null){ads=iv('admob_final_usd')*rate;how='애드몹 확정 '+iv('admob_final_usd')+'달러'}
    else if(n(a.days)>0){ads=n(a.usd)*rate;how='애드몹 예상 '+n(a.usd).toFixed(2)+'달러 (확정 전)'}
    var tnk=iv('tnk_paid_krw')!=null?iv('tnk_paid_krw'):n(d.tnk&&d.tnk.settle),tnkHow=iv('tnk_paid_krw')!=null?'통장에 들어온 돈':'TNK가 알려 온 금액 (입금 확인 전)',revenue=tnk+(ads||0);
    var owCash=n(d.issued&&d.issued.offerwall_reward),owKrw=owCash/per;
    var oneOff=n(d.one_off),issued=sum(d.issued)-oneOff,issuedKrw=issued/per,ex=n(d.exchange&&d.exchange.sent_krw);
    var cost=n(iv('fee_gifticon'))+n(iv('cost_server'))+n(iv('cost_marketing'))+n(iv('cost_other'));
    return {rate:rate,per:per,ads:ads,how:how,tnk:tnk,tnkHow:tnkHow,owCash:owCash,owKrw:owKrw,owProfit:tnk-owKrw,revenue:revenue,oneOff:oneOff,issued:issued,issuedKrw:issuedKrw,ex:ex,cost:cost,
      cashProfit:revenue-ex-cost,issuedProfit:revenue-issuedKrw-cost,payRate:revenue>0?issuedKrw/revenue:null,
      perAd:ads!=null&&n(a.impressions)>0?ads/n(a.impressions):null};
  }
  /* 하루에 users명이 쓰면 30일에 얼마: 받은 캐시는 전부 바꿔 간다고 본다. 고정비·초대·한 번뿐인 지급은 뺀다 */
  function forecast(b,users){
    if(!b||!n(b.user_days)||!b.price_usd)return null;
    var days=users*30,ads=days*n(b.ads)/n(b.user_days),pay=days*n(b.cash)/n(b.user_days)/(1+n(b.markup_pct)/100);
    var out={ads:ads,pay:pay};
    ['low','mid','high'].forEach(function(k){var r=ads*n(b.price_usd[k])*n(b.usd_krw);out[k]={price:n(b.price_usd[k])*n(b.usd_krw),revenue:r,profit:r-pay}});
    return out;
  }

  window.PAGES.pnl={calc:calc,forecast:forecast,render:async function(root,ctx){
    var esc=ctx.esc,sb=ctx.sb,month=nowYm(),tab='month',data=null,stamp='',timer=null,busy=false;
    root.innerHTML='<div id="pn"></div>';
    var box=root.querySelector('#pn');
    function row(label,val,note){return '<tr><td>'+esc(label)+(note?'<div class="muted sm">'+esc(note)+'</div>':'')+'</td><td class="r">'+val+'</td></tr>'}
    function card(title,rows){return '<div class="sec-h">'+esc(title)+'</div><div class="card"><table class="pt">'+rows+'</table></div>'}
    function tile(a,v,c){return '<div class="tile"><b>'+esc(a)+'</b><span>'+v+'</span><div class="muted sm">'+esc(c||'')+'</div></div>'}
    var signed=function(v,f){return '<span class="'+(v<0?'neg':'pos')+'">'+(f||won)(v)+'</span>'};
    var man=function(v){return Math.abs(v)>=1e6?num(v/1e4)+'만원':won(v)};

    function tabMonth(d,c){
      var ex=d.exchange||{},a=d.admob||{},lia=d.liability||{},u=d.users||{};
      var adsN=sum(d.ads),match=n(lia.ledger_krw)===n(lia.outstanding_krw);
      var h='<div class="grid g4">'+tile('들어온 돈',won(c.revenue),c.ads==null?'광고 수입 기록 없음':c.how)+
        tile('준 캐시',cash(c.issued),'돈으로 치면 약 '+won(c.issuedKrw)+(c.oneOff?' · 일회 이벤트 뺌':''))+
        tile('실제 나간 돈',won(c.ex+c.cost),'교환 '+num(ex.sent_n)+'건 + 비용')+
        tile('손익(실제 나간 돈 기준)',signed(c.cashProfit),'')+'</div>';
      h+=card('손익 계산서 — '+d.month,
        row('애드몹 광고 수입',c.ads==null?'—':won(c.ads),c.how)+
        row('무료충전소(TNK) 수입',won(c.tnk),num(d.tnk&&d.tnk.n)+'건 · '+c.tnkHow)+
        row('└ 무료충전소에서 준 캐시',cash(c.owCash),'돈으로 치면 약 '+won(c.owKrw)+' · 남는 돈 '+won(c.owProfit)+' (캐시를 다 바꿔 간다고 볼 때)')+
        row('기프티콘 교환 원가',won(c.ex),'보냄 '+num(ex.sent_n)+'건 · 실패 '+num(ex.failed_n)+'건 · 처리 중 '+num(ex.pending_n)+'건')+
        row('수수료·서버·홍보·기타 비용',won(c.cost),'직접 입력 탭에 적은 것만')+
        '<tr class="tot big"><td>손익 (실제 나간 돈 기준)</td><td class="r">'+signed(c.cashProfit)+'</td></tr>'+
        row('손익 (준 캐시를 전부 나간 돈으로 본 것)',signed(c.issuedProfit),'아직 안 바꾼 캐시까지 비용으로 본 가장 나쁜 경우')+
        row('지급률 (준 캐시 값 ÷ 들어온 돈)',c.payRate==null?'—':(Math.round(c.payRate*1000)/10)+'% <span class="chip '+(c.payRate<=0.3?'good">목표 안':'bad">목표 30% 넘음')+'</span>',c.oneOff?'일회 이벤트 지급은 뺀 값':'')+
        (c.oneOff?row('일회 이벤트 지급 (손익·지급률에서 뺌)',cash(c.oneOff),'출석으로 한 번에 1,000캐시 이상 준 것. 사람들이 가진 캐시에는 남아 있어 바꾸면 돈이 나가요'):''));
      h+=card('캐시가 늘고 준 내역',Object.keys(d.issued||{}).concat(Object.keys(d.other||{})).map(function(k){
        return row(TYPES[k]||k,cash(d.issued&&d.issued[k]!=null?d.issued[k]:d.other[k]))}).join('')||'<tr><td class="muted">기록 없음</td></tr>');
      h+=card('광고',
        row('끝까지 본 광고 횟수',num(adsN)+'번','당첨금 받기 '+num((d.ads||{}).roulette_claim)+' · 이용권 '+num((d.ads||{}).ticket)+' · 1번 더 도전 '+num((d.ads||{}).roulette_retry)+' · 부스터 '+num((d.ads||{}).booster)+' (구글이 확인한 것만)')+
        row('애드몹이 센 노출·클릭',num(a.impressions)+'번 · '+num(a.clicks)+'번','시험 광고는 애드몹 숫자에 안 들어감')+
        row('광고 1번에 들어온 돈',c.perAd==null?'—':won(c.perAd),'광고 수입 ÷ 애드몹 노출. 광고마다 값이 다름')+
        row('광고 수입 기록이 있는 마지막 날',a.last_day?esc(a.last_day):'—',a.fetched_at?'가져온 날 '+String(a.fetched_at).slice(0,10)+' · 날짜는 구글 기준이라 한국과 하루 안쪽으로 어긋날 수 있음 · 아직 자동으로 안 가져옴':''));
      h+=card('사람·맡아 둔 돈',
        row('가입자',num(u.total)+'명','이번 달 새 가입 '+num(u.new)+'명')+
        row('이번 달 캐시가 오간 사람',num(u.active)+'명','룰렛 돌린 사람 '+num(u.spun)+'명')+
        row('사람들이 가진 캐시',cash(lia.outstanding_krw),'돈으로 치면 약 '+won(n(lia.outstanding_krw)/c.per))+
        row('장부 합계와 잔액 합계',match?'<span class="chip good">같음</span>':'<span class="chip bad">다름</span>',match?'':'장부 '+cash(lia.ledger_krw))+
        row('기프티쇼 충전금',lia.biz_balance_krw==null?'—':won(lia.biz_balance_krw),lia.biz_ok===false?'마지막 확인 실패':''));
      return h;
    }

    function tabForecast(d,c){
      var b=d.basis||{},f1=forecast(b,100);
      if(!f1)return '<div class="card muted">예상할 자료가 아직 없어요.</div>';
      var h='<div class="grid g4">'+
        tile('바탕이 된 사람',num(b.users)+'명','합쳐서 '+num(b.user_days)+'일치')+
        tile('한 사람 하루 광고',(n(b.ads)/n(b.user_days)).toFixed(2)+'번','광고 '+num(b.ads)+'번')+
        tile('한 사람 하루 캐시',(n(b.cash)/n(b.user_days)).toFixed(1),'친구 초대·큰 일회 지급 뺌')+
        tile('값을 잰 광고',num(b.price_impressions)+'번','최근 60일')+'</div>';
      [100,1000,10000].forEach(function(users){
        var f=forecast(b,users);
        var line=function(label,get){return '<tr><td>'+label+'</td>'+['low','mid','high'].map(function(k){return '<td class="r">'+get(f[k])+'</td>'}).join('')+'</tr>'};
        h+=card('하루 '+num(users)+'명이 쓸 때 · 30일',
          '<tr><th></th><th class="r">낮게</th><th class="r">가운데</th><th class="r">높게</th></tr>'+
          line('광고&nbsp;1번',function(x){return won(x.price)})+line('광고&nbsp;수입',function(x){return man(x.revenue)})+
          line('캐시&nbsp;값',function(){return man(f.pay)})+line('<b>남는&nbsp;돈</b>',function(x){return '<b>'+signed(x.profit,man)+'</b>'}));
      });
      var t=d.forecast_then,cmp;
      if(t&&t.data&&n(t.data.user_days)){
        var days=(d.daily||[]).reduce(function(s,x){return s+n(x.active_users)},0),p=forecast(t.data,days/30);
        cmp=row('광고 수입',won(p.mid.revenue)+' → '+(c.ads==null?'—':won(c.ads)),'월초 값으로 낸 예상 → 실제')+
          row('캐시 값',won(p.pay)+' → '+won(c.issuedKrw),'실제에는 친구 초대 지급도 들어감 · 일회 이벤트는 뺌');
      }else cmp='<tr><td class="muted">이 달은 월초에 남긴 예상이 없어요. 2026년 12월부터 쌓여요.</td></tr>';
      h+=card('예상과 실제 — '+d.month,cmp);
      return h+'<p class="muted sm">서버·홍보 같은 정해진 비용은 빠져 있어요. 사람이 늘면 광고 값과 쓰는 모습이 달라질 수 있어, 지금처럼 사람이 적을 때의 숫자는 크게 틀릴 수 있어요.</p>';
    }

    function tabDaily(d,c){
      var rows=(d.daily||[]).slice().reverse().map(function(x){
        return '<tr><td>'+esc(x.day.slice(5))+'</td><td class="r">'+(x.usd==null?'—':won(x.usd*c.rate))+'</td><td class="r">'+num(n(x.claims)+n(x.boosts))+'</td><td class="r">'+num(issuedOf(x.ledger)-n(x.one_off))+'</td><td class="r">'+num(x.exchange_krw)+'</td><td class="r">'+(x.active_users==null?'—':num(x.active_users))+'</td></tr>';
      }).join('');
      return '<div class="card" style="overflow:auto"><table class="pt dt"><tr><th>날짜</th><th class="r">광고 수입</th><th class="r">광고 보상</th><th class="r">준 캐시</th><th class="r">교환(원)</th><th class="r">쓴 사람</th></tr>'+rows+'</table></div>';
    }

    function tabInput(d){
      var inp=d.inputs||{};
      var form=KEYS.map(function(k){
        return '<label class="fld"><span>'+esc(k[1])+' <small class="muted">('+k[2]+')</small></span><small class="muted">'+esc(k[3])+'</small><input type="number" min="0" step="any" inputmode="decimal" data-k="'+k[0]+'" value="'+(inp[k[0]]?n(inp[k[0]].v):'')+'"></label>';
      }).join('');
      var acc=(d.accounts||[]).map(function(a){
        var act=a.emulator?'<span class="chip">가짜 폰 · 자동으로 뺌</span>':'<button class="btn" data-u="'+esc(a.user_id)+'" data-on="'+(a.excluded?'0':'1')+'">'+(a.excluded?'다시 넣기':'계산에서 빼기')+'</button>';
        return '<tr><td>'+esc(a.account||'')+' '+esc(a.name||'')+(a.is_admin?' <span class="chip">관리자</span>':'')+(a.excluded?' <span class="chip warn">뺌</span>':'')+'<div class="muted sm">'+esc(a.model||'기종 모름')+' · 30일 광고 '+num(a.ads)+'번</div></td><td class="r">'+act+'</td></tr>';
      }).join('');
      return '<div class="sec-h">직접 입력 — '+esc(d.month)+'</div><div class="card"><div class="flds">'+form+'</div><div style="margin-top:10px"><button class="btn primary" id="save">저장</button> <span id="msg" class="muted sm"></span></div></div>'+
        card('예상에서 뺄 계정 (대표·시험용)',acc||'<tr><td class="muted">계정 없음</td></tr>')+
        '<p class="muted sm">뺀 계정은 예상 탭의 바탕에서만 빠져요. 손익 계산서는 실제 돈이라 모두 들어가요.</p>';
    }

    var TABS=[['month','이번 달 손익',tabMonth],['fc','예상',tabForecast],['day','날짜별',tabDaily],['in','직접 입력·계정',tabInput]];
    function draw(){
      var d=data,c=calc(d),t=TABS.filter(function(x){return x[0]===tab})[0];
      box.innerHTML='<div class="bar"><button class="btn" id="prev">◀ 이전 달</button><b class="mon">'+esc(d.month)+'</b><button class="btn" id="next"'+(d.month>=nowYm()?' disabled':'')+'>다음 달 ▶</button><span class="spacer"></span><span class="muted sm">'+esc(stamp)+' 갱신</span><button class="btn" id="now">새로고침</button></div>'+
        '<div class="tabs" role="tablist">'+TABS.map(function(x){return '<a role="tab" href="#/pnl" data-t="'+x[0]+'"'+(x[0]===tab?' aria-selected="true"':'')+'>'+x[1]+'</a>'}).join('')+'</div>'+t[2](d,c);
      box.querySelector('#prev').onclick=function(){month=ym(month,-1);load()};
      box.querySelector('#next').onclick=function(){month=ym(month,1);load()};
      box.querySelector('#now').onclick=load;
      box.querySelectorAll('a[data-t]').forEach(function(el){el.onclick=function(e){e.preventDefault();tab=el.dataset.t;draw()}});
      box.querySelectorAll('button[data-u]').forEach(function(el){el.onclick=async function(){
        el.disabled=true;
        var r=await sb.rpc('admin_pnl_exclude',{p_user:el.dataset.u,p_on:el.dataset.on==='1'});
        if(r.error){el.disabled=false;el.textContent='실패: '+r.error.message;return}
        load();
      }});
      var s=box.querySelector('#save');if(s)s.onclick=save;
    }
    async function save(){
      var msg=box.querySelector('#msg'),ins=box.querySelectorAll('input[data-k]');
      msg.textContent='저장 중…';
      for(var i=0;i<ins.length;i++){
        var v=ins[i].value.trim(),k=ins[i].dataset.k;
        if(v===''&&!(data.inputs||{})[k])continue;
        var r=await sb.rpc('admin_pnl_set',{p_month:month,p_key:k,p_value:v===''?null:Number(v),p_note:null});
        if(r.error){msg.textContent='저장 실패: '+r.error.message;return}
      }
      await load();
      var m2=box.querySelector('#msg');if(m2)m2.textContent='저장했어요';
    }
    async function load(){
      if(busy)return;busy=true;
      try{
        if(!box.firstChild)box.innerHTML='<div class="muted">불러오는 중…</div>';
        var r=await sb.rpc('admin_pnl_get',{p_month:month});
        if(r.error)throw new Error(r.error.message);
        data=r.data;stamp=new Date().toLocaleTimeString('ko-KR',{hour12:false});draw();
      }catch(e){
        box.innerHTML='<div class="card"><b>손익 숫자를 못 불러왔어요</b><p class="muted">'+esc(e.message)+'</p><button class="btn" id="retry">다시 시도</button></div>';
        box.querySelector('#retry').onclick=load;
      }finally{busy=false}
    }
    var st=document.createElement('style');
    st.textContent='.pt{width:100%;border-collapse:collapse}.pt td,.pt th{padding:7px 4px;border-bottom:1px solid var(--line);vertical-align:top;text-align:left}.pt .r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.pt tr:last-child td{border-bottom:0}.pt .tot td{font-weight:800;background:var(--surface-2)}.pt .big td{font-size:15px}.pt td:first-child{word-break:keep-all}.sm{font-size:12px}.pos{color:var(--good)}.neg{color:var(--bad)}.bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}.mon{font-size:16px;min-width:70px;text-align:center}.flds{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}.fld{display:flex;flex-direction:column;gap:3px}.fld input{border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:8px;padding:7px 10px;font:inherit}.dt th,.dt td{font-size:12px;white-space:nowrap}.tile .sm{margin-top:2px}';
    root.appendChild(st);
    await load();
    /* 보고 있는 동안만. 입력 탭에서는 적던 값이 지워지지 않게 쉰다 */
    timer=setInterval(function(){if(!root.isConnected){clearInterval(timer);return}if(!document.hidden&&tab!=='in')load()},30000);
  }};
})();

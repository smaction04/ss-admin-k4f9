/* 업데이트 추가예정목록: 앞으로 앱에 넣을 콘텐츠 후보. 항목 문구는 사용자 원문 그대로, 상태는 정해질 때마다 고친다. */
(function(){
  var ITEMS=[];
  window.PAGES.roadmap={render:async function(root,ctx){
    var esc=ctx.esc;
    try{var d=await ctx.getDoc('roadmap',true);if(d&&d.body&&d.body.items&&d.body.items.length)ITEMS=d.body.items}catch(e){}
    var h='<h1 class="pt">업데이트 추가예정목록</h1><p class="sub">아직 해결 안 된 아이디어를 남겨요 · 고쳐 둔 것은 「현재버전&gt;업데이트버전 대기 목록」에서 · 내용 정리 2026-11-28</p><div class="sec-h">아직 해결 안 된 것 '+ITEMS.length+'개</div>';
    ITEMS.forEach(function(i){h+='<div class="card"><b>'+esc(i[0])+'</b><div class="muted" style="font-size:12px;margin-top:6px">상태: '+esc(i[1])+'</div></div>'});
    root.innerHTML=h;
  }};
})();

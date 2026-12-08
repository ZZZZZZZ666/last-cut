(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
  const img=(file,cls='')=>'<img class="'+cls+'" src="assets/'+file+'.png" alt="">';
  const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=cents=>'¥'+(cents/100).toFixed(2);
  const pct=n=>String(Number(n.toFixed(6)));
  const items={ticket:['加抽券','恢复 1 次抽奖机会','wheel-icon'],boost:['翻倍卡','下一次助力的力度翻倍','hand'],gift:['拜访伴手礼','下次上门拜访获得额外助力','bag-icon']};
  const neighbors={neighbor1:'aunt',neighbor2:'chen',neighbor3:'zhou'};
  const greetings={aunt:'哎，小邻居！快进来。你说的那个红包，还差多少呀？',chen:'我刚下班，正好有空。把活动码给我看看？',zhou:'又是那个“最后一刀”呀？行，我来试试手气。'};
  const replies={aunt:'点好啦。下次来喝茶，别光顾着看进度条。',chen:'帮你点完了。快回去看看，这回小数点动没动？',zhou:'好了！回头要是真领到了，记得告诉我一声。'};
  const categories={system:'活动',wheel:'转盘',card:'抽卡',share:'转发',invite:'邀新',visit:'拜访',buy:'购物',item:'道具',day:'生活',claim:'到账',goal:'达标',round:'开局'};
  const pageTitles={home:'拼多多活动',draw:'幸运抽奖',share:'转发活动链接',invite:'邀请新用户',shop:'返现商城',inventory:'我的背包'};
  let state=Game.getState(),world={place:'home',phone:true},page='home',kind='wheel',lastDraw='',feedback='',rot=0,revealed=-1,drawBusy=false,drawTimeout,toastTimeout,audio,unmuted=false;
  let viewStamp='',lastLog='',worldStamp='';
  try{unmuted=localStorage.getItem('last-cut.sound')==='on';}catch{}
  function beep(success=true){
    if(!unmuted)return;
    try{audio ||= new(window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume().catch(()=>{});
      (success?[490,735]:[330]).forEach((f,i)=>{const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+.055*i;o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(.07,t);g.gain.exponentialRampToValueAtTime(.001,t+.13);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.14);});
    }catch{}
  }
  function toast(t){$('toast').textContent=t;$('toast').classList.add('on');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>$('toast').classList.remove('on'),2600);}
  function openModal(title,html){$('modalTitle').textContent=title;$('modalBody').innerHTML=html;if(!$('modal').open)$('modal').showModal();}
  function doAct(result){feedback=result.text;beep(result.ok);toast(result.text);refreshPhone();return result;}
  function navigate(p){page=p;feedback='';lastDraw='';revealed=-1;drawBusy=false;clearTimeout(drawTimeout);refreshPhone();$('view').scrollTop=0;}
  function logHtml(rows){return rows.map(entry=>{const t=new Date(entry.time).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});return '<div class="logline"><time>'+t+'</time><em>'+esc(categories[entry.type]||'动态')+'</em><span>'+esc(entry.text)+'</span></div>';}).join('');}
  function phaseTip(){if(state.paid)return '游戏红包已存入钱包。';if(state.ready)return '进度已满，点击领取红包。';return ['新人福利 · 前三抽可快速推进到 60%','好友接力 · 每次助力的涨幅开始变小','提现冲刺 · 留意小数点后的变化','最后一步 · 剩余 '+pct(100-state.progress)+'%'][state.phase];}
  function home(){
    const tile=(p,f,name,sub)=>'<button class="tile" data-open="'+p+'">'+img(f)+'<span><b>'+name+'</b><small>'+sub+'</small></span></button>';
    return '<div class="campaign"><h3>百元现金红包</h3><strong><i>¥</i>100.00</strong><small>活动达标即可领取</small>'+img('campaign')+'</div><div class="progresscard"><div class="progressline"><span>提现进度</span><b>'+pct(state.progress)+'%</b></div><div class="track" role="progressbar" aria-label="提现进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+state.progress+'"><i style="width:'+state.progress+'%"></i></div><small>'+phaseTip()+'</small></div>'+
    (state.ready||state.paid?'<div class="progressgoal">'+img('envelope')+'<strong>'+(state.paid?'百元红包已到账':'提现审核通过')+'</strong></div><button class="redbtn draw-action" data-op="'+(state.paid?'restart':'claim')+'">'+(state.paid?'再开一轮活动':'领取 ¥100.00')+'</button>':
    '<div class="phoneheading"><h3>助力任务</h3><small>第 '+state.round+' 轮活动</small></div><div class="tiles">'+tile('draw','wheel-icon','幸运抽奖','转盘 / 抽卡')+tile('share','share-icon','转发链接','发给游戏群聊')+tile('invite','invite-icon','邀请新客','邀请好友注册')+tile('shop','bag-icon','购物返现','下单得道具')+'</div><p class="handsettip"><i></i>免费抽奖剩余 <b id="homeSpins">'+state.spins+'</b> 次</p>');
  }
  function social(which){
    const share=which==='share',list=share?state.groups:state.contacts,details=share?['亲戚们正在聊晚饭','同事互帮互点','晚上一起开黑的朋友']:['刚换新手机的朋友','刚搬来的同事','还没参加过活动的老同学'];
    return '<h3 class="subhead">'+(share?'选择要转发的群聊':'邀请一位新用户')+'</h3><p class="subtext">'+(share?'发送游戏内活动卡片，每个群本轮可助力一次。':'对方注册游戏内活动后，你会得到一份新客助力。')+'</p><div class="rows">'+list.map((v,i)=>'<div class="rowitem">'+img(share?'share-icon':'invite-icon')+'<div><h3>'+esc(v.name)+'</h3><p>'+details[i]+'</p></div><button data-op="'+which+'" data-id="'+v.id+'" '+(!v.available?'disabled':'')+'>'+(v.used?'已助力':share?'转发':'邀请')+'</button></div>').join('')+'</div><p class="outcome" role="status">'+esc(feedback)+'</p>';
  }
  function storefront(){
    return '<h3 class="subhead">买点日用品</h3><p class="subtext">每单返现 ¥2.00–3.00，并附送一件助力道具。</p><div class="rows">'+state.products.map(p=>'<div class="rowitem">'+img(p.id)+'<div><h3>'+esc(p.name)+'</h3><p>赠 '+items[p.item][0]+' ×1</p></div><button data-op="order" data-id="'+p.id+'" '+(state.paid||state.ready?'disabled':'')+'>'+money(p.price)+'</button></div>').join('')+'</div><p class="outcome" role="status">'+esc(feedback)+'</p><div class="viewbuttons"><button class="softbtn" data-open="inventory">查看我的背包</button></div>';
  }
  function bag(){
    return '<h3 class="subhead">随身道具</h3><p class="subtext">道具可通过返现商城获得。</p><div class="rows">'+Object.entries(items).map(([id,[name,desc,f]])=>{const armed=(id==='gift'&&state.giftArmed)||(id==='boost'&&state.boostArmed);return '<div class="rowitem">'+img(f)+'<div><h3>'+name+' ×'+state.inventory[id]+'</h3><p>'+desc+'</p></div><button data-op="use" data-id="'+id+'" '+(!state.inventory[id]||armed||state.paid||state.ready?'disabled':'')+'>'+(armed?'已装备':'使用')+'</button></div>';}).join('')+'</div><p class="outcome" role="status">'+esc(feedback)+'</p>';
  }
  function draws(){
    const disabled=drawBusy||!state.spins||state.ready||state.paid;
    const wheel='<div class="disc" style="transform:rotate('+rot+'deg)"><span>福袋</span><span>金元宝</span><span>好彩头</span><span>幸运星</span>'+img('coin')+'</div><i class="pointer"></i>';
    const cards='<div class="pickcards">'+[0,1,2].map(i=>'<button data-op="draw" data-id="'+i+'" class="'+(revealed===i?'revealed':'')+'" aria-label="翻开第 '+(i+1)+' 张牌" '+(disabled?'disabled':'')+'>'+img(revealed===i?'coin':'envelope')+'</button>').join('')+'</div>';
    return '<h3 class="subhead">'+(kind==='wheel'?'幸运大转盘':'翻一张好运牌')+'</h3><p class="subtext">两种玩法共享抽奖次数，每 20 秒恢复一次。</p><div class="selector"><button data-op="kind" data-id="wheel" class="'+(kind==='wheel'?'selected':'')+'">转盘</button><button data-op="kind" data-id="card" class="'+(kind==='card'?'selected':'')+'">抽卡</button></div><div class="drawarea">'+(kind==='wheel'?wheel:cards)+'</div>'+
    (kind==='wheel'?'<button class="redbtn draw-action" data-op="draw" '+(disabled?'disabled':'')+'>'+(drawBusy?'转动中…':'转动一次')+'</button>':'')+
    '<p class="handsettip">剩余 '+state.spins+' / 3 次 <span id="countdown"></span></p><p class="outcome" role="status">'+esc(lastDraw)+'</p>';
  }
  function miniatureProgress(){
    return '<div class="miniprogress"><span>提现进度</span><b>'+pct(state.progress)+'%</b></div>';
  }
  function refreshPhone(){
    if(!state)return;
    $('apptitle').textContent=pageTitles[page];$('appback').hidden=page==='home';document.querySelector('.pdd').hidden=page!=='home';
    $('view').innerHTML=page==='home'?home():page==='draw'?draws():page==='shop'?storefront():page==='inventory'?bag():social(page);
    if(page!=='home')$('view').insertAdjacentHTML('afterbegin',miniatureProgress());
    for(const b of document.querySelectorAll('.dock button')){const sel=b.dataset.page===(['shop','inventory'].includes(page)?page:'home');b.classList.toggle('selected',sel);if(sel)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
    countdown();
  }
  function countdown(){const c=$('countdown');if(c)c.textContent=state.spins<3?'· '+state.spinWait+' 秒后补充':'';}
  function showPrize(result){
    lastDraw=result.text;
    if(state.ready){navigate('home');toast('进度已满！可以领取游戏红包了。');}else refreshPhone();
    beep(true);
  }
  function spin(index){
    if(drawBusy)return;drawBusy=true;const r=Game.draw(kind);
    if(!r.ok){drawBusy=false;doAct(r);return;}
    if(kind==='card'){revealed=Number(index);drawBusy=false;showPrize(r);return;}
    const disc=$('view').querySelector('.disc');
    const stop=(360-90*r.slot)%360;
    rot+=720+(stop-rot%360+360)%360;
    if(disc)disc.style.transform='rotate('+rot+'deg)';
    const button=$('view').querySelector('[data-op="draw"]');if(button){button.disabled=true;button.textContent='转动中…';}
    drawTimeout=setTimeout(()=>{drawBusy=false;showPrize(r);},window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:860);
  }
  function order(id){
    const p=state.products.find(v=>v.id===id);if(!p)return;
    openModal('确认游戏订单','<div class="speech">'+img(p.id)+'<p><b>'+esc(p.name)+' ×1</b><br>商品金额 '+money(p.price)+'</p></div><p class="modalcopy">支付后赠送'+items[p.item][0]+'，随机返现 ¥2.00–3.00 到游戏钱包。</p><p class="modalcopy">当前钱包 <strong>'+money(state.wallet)+'</strong></p><div class="dialog-actions"><button class="softbtn" data-dismiss>取消</button><button class="redbtn" id="pay" '+(state.wallet<p.price?'disabled':'')+'>'+(state.wallet<p.price?'余额不足':'支付 '+money(p.price))+'</button></div>');
    $('pay').onclick=()=>{const r=Game.buy(id);$('modal').close();doAct(r);};
  }
  function neighbor(door){
    const id=neighbors[door],n=state.neighbors.find(v=>v.id===id);if(!n)return;
    const ended=state.ready||state.paid;
    openModal(n.name+'家','<div class="speech">'+img(id)+'<p>'+esc(n.used?'今天已经帮你点过啦，明天再来吧。':ended?'你的红包已经凑齐啦，快回家看看。':greetings[id])+'</p></div><div class="dialog-actions"><button class="softbtn" data-dismiss>告辞</button>'+(!ended&&!n.used?'<button class="redbtn" id="ask">请帮我砍一刀</button>':'')+'</div>');
    if($('ask'))$('ask').onclick=()=>{const r=Game.visit(id);beep(r.ok);openModal(n.name+'家','<div class="speech">'+img(id)+'<p>'+esc(r.ok?replies[id]:r.text)+'</p></div><p class="outcome">'+esc(r.text)+'</p><div class="dialog-actions"><button class="inkbtn" data-dismiss>谢谢，告辞</button></div>');};
  }
  function toggle(){
    if(world.phone){World.setPhone(false);$('world').focus({preventScroll:true});}
    else if(world.nearby==='phone'){World.setPhone(true);}
    else {World.moveTo('phone');toast(world.place==='street'?'正在回家拿手机。':'正在走向茶几。');}
  }
  function worldChanges(s){
    world=s;const stamp=[s.place,s.phone,s.nearby].join('|');if(stamp===worldStamp)return;worldStamp=stamp;
    $('place').textContent=s.place==='home'?'我的出租屋':'梧桐里小区';$('mode').textContent=s.phone?'正在使用手机':s.place==='home'?'在家中自由走动':'正在小区里走访';
    $('phoneToggle').querySelector('span').textContent=s.phone?'放下手机':s.nearby==='phone'?'拿起手机':'回去拿手机';
    $('lock').hidden=s.phone;
    for(const area of [$('view'),document.querySelector('.dock'),document.querySelector('.apptop')])area.inert=!s.phone;
    $('locktext').textContent=s.place==='home'?'点击家门出门，或走到茶几旁拿起手机。':'回家拿起手机，就能继续操作活动页面。';
    $('travel').hidden=s.phone;
    const choices=s.place==='home'?[['exit','出门找邻居'],['phone','去茶几旁']]:[['neighbor1','101 王阿姨'],['neighbor2','102 小陈'],['neighbor3','103 周叔'],['home','回家']];
    $('destinations').innerHTML=choices.map(([id,title])=>'<button data-walk="'+id+'">'+title+'</button>').join('');
  }
  function refresh(s){
    state=s;$('wallet').textContent=money(s.wallet);$('cashback').textContent=money(s.cashbackTotal);$('day').textContent='DAY '+String(s.day).padStart(2,'0');
    $('time').textContent=new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
    $('rest').disabled=!s.canNextDay;$('saved').textContent=s.storageOK?'本地自动存档':'存档不可用 · 本次可继续';
    const key=s.round+'|'+s.log[0]?.time+'|'+s.log[0]?.text+'|'+s.spins;
    if(key!==viewStamp){viewStamp=key;if(!drawBusy)refreshPhone();}
    if(lastLog!==key){lastLog=key;$('feed').innerHTML=logHtml(s.log.slice(0,3));}countdown();
  }
  $('view').addEventListener('click',e=>{
    if(!world.phone)return;const b=e.target.closest('button');if(!b||b.disabled)return;
    const op=b.dataset.op,id=b.dataset.id;
    if(b.dataset.open)navigate(b.dataset.open);
    else if(op==='kind'){if(drawBusy)return;kind=id;revealed=-1;lastDraw='';refreshPhone();}
    else if(op==='draw')spin(id);
    else if(op==='order')order(id);
    else if(op==='use')doAct(Game.use(id));
    else if(op==='share'||op==='invite'){const r=Game[op](id);doAct(r);if(state.ready)navigate('home');}
    else if(op==='claim')doAct(Game.claim());
    else if(op==='restart'){doAct(Game.newRound());navigate('home');}
  });
  $('appback').onclick=()=>navigate('home');document.querySelector('.dock').onclick=e=>{const b=e.target.closest('button');if(b&&world.phone)navigate(b.dataset.page);};
  $('destinations').onclick=e=>{const b=e.target.closest('[data-walk]');if(b)World.moveTo(b.dataset.walk);};
  $('phoneToggle').onclick=toggle;$('retrieve').onclick=toggle;
  $('close').onclick=()=>$('modal').close();$('modalBody').addEventListener('click',e=>{if(e.target.closest('[data-dismiss]'))$('modal').close();});
  $('rest').onclick=()=>{openModal('休息到明天','<p class="modalcopy">进入下一天会补满 3 次免费抽奖，邻居也能再次帮忙。钱包、活动进度和背包都会保留。</p><div class="dialog-actions"><button data-dismiss class="softbtn">再玩一会儿</button><button id="sleep" class="inkbtn">过一天</button></div>');$('sleep').onclick=()=>{const r=Game.nextDay();$('modal').close();toast(r.text);};};
  $('guide').onclick=()=>openModal('玩法指南','<p class="modalcopy"><strong>在手机上</strong>，点「幸运抽奖」转盘或翻牌。开局三抽合计可推进到 60%。之后可以向群聊发链接，或邀请新用户。</p><p class="modalcopy"><strong>在现实里</strong>，按 Q 放下手机，用 WASD 或方向键走到门口，按 E 出门。敲邻居家的门，请对方帮忙。也能直接点地点让角色走过去。</p><p class="modalcopy"><strong>购物返现</strong>，用初始的 200 元游戏余额买日用品，每单返现 2 至 3 元。进入背包使用赠品，或走免费路线把红包砍到 100%。</p><p class="modalcopy">进度自动保存在本浏览器。回家拿起手机后，即可领取达标的虚拟红包。</p>');
  $('allLogs').onclick=()=>openModal('行动记录',logHtml(state.log));$('logNav').onclick=$('allLogs').onclick;$('fieldNav').onclick=()=>document.querySelector('main').scrollIntoView({block:'start'});
  function soundState(){const b=$('audioBtn');b.innerHTML=icon(unmuted?'sound':'mute');b.title=b.ariaLabel=unmuted?'关闭音效':'开启音效';b.setAttribute('aria-pressed',String(unmuted));}
  $('audioBtn').onclick=()=>{unmuted=!unmuted;try{localStorage.setItem('last-cut.sound',unmuted?'on':'off');}catch{}soundState();beep();};
  document.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='q'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!$('modal').open&&!e.target.closest('input,textarea,[contenteditable=true]')){e.preventDefault();toggle();}});
  Game.subscribe(refresh);World.init({onDoor:neighbor,onPhone:()=>World.setPhone(true),onChange:worldChanges});soundState();
})();

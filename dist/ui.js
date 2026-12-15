(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const TOUCH=document.documentElement.classList.contains('touch'),IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
  const illustrations=new Set(['campaign','aunt','chen','zhou']);
  const svgs=new Set(['boss']);
  function img(file,cls=''){
    const path=illustrations.has(file)?'illustrations/'+file+'.png':'ui/'+file+'.svg';
    return '<img class="'+cls+'" src="assets/'+path+'" alt="">';
  }
  const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=cents=>'¥'+(cents/100).toFixed(2);
  const pct=n=>String(Number(n.toFixed(6)));
  const items={ticket:['加抽券','恢复 1 次抽奖机会','wheel-icon'],boost:['翻倍卡','下一次成功助力的力度翻倍','hand'],gift:['拜访伴手礼','拜访时送给邻居，提高答应的机会','bag-icon']};
  const neighbors={neighbor1:'aunt',neighbor2:'chen',neighbor3:'zhou'};
  const visits={
    aunt:{room:'101',opening:'来啦？刚买的菜还没择完，进来坐。',direct:'阿姨，再帮我点一下呗？',chat:'今天菜市场的番茄新鲜吗？',gift:'给您带了盒曲奇，配茶吃。'},
    chen:{room:'102',opening:'刚到家。怎么了，是楼下又招领快递吗？',direct:'有空帮我点个红包吗？',chat:'昨晚那场球，你看到加时了吗？',gift:'买了盒曲奇，要不要尝尝？'},
    zhou:{room:'103',opening:'你好。咱们是不是在楼道里见过？',direct:'周叔，能帮我砍一刀吗？',chat:'您门口那盆花，冬天怎么养？',gift:'听说您爱喝茶，带点曲奇配茶。'}
  };
  const categories={system:'活动',wheel:'转盘',card:'抽卡',share:'转发',invite:'邀新',visit:'拜访',buy:'购物',item:'道具',day:'生活',claim:'到账',goal:'达标',round:'开局',upgrade:'升级',errand:'跑腿',quest:'任务',dividend:'分红'};
  const pageTitles={home:'拼多多活动',draw:'幸运抽奖',share:'转发活动链接',invite:'邀请新用户',shop:'返现商城',inventory:'我的背包',grow:'成长升级'};
  const upgradeIcons={spin:'wheel-icon',refill:'coin',network:'share-icon',charm:'hand',power:'invite-icon',cashback:'envelope',errand:'bag-icon',stake:'cookies'};
  let state=Game.getState(),world={place:'home',phone:true},page='home',kind='wheel',lastDraw='',feedback='',rot=0,revealed=-1,drawBusy=false,drawTimeout,toastTimeout,audio,unmuted=false;
  let viewStamp='',lastLog='',worldStamp='',missed=false;
  try{unmuted=localStorage.getItem('last-cut.sound')==='on';}catch{}
  function beep(success=true){
    if(!unmuted)return;
    try{audio ||= new(window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume().catch(()=>{});
      (success?[490,735]:[330]).forEach((f,i)=>{const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+.055*i;o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(.07,t);g.gain.exponentialRampToValueAtTime(.001,t+.13);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.14);});
    }catch{}
  }
  // Short-lived notices on the game screen: action results and new log entries, shown once then faded out.
  const recentNotices=new Map();
  function notify(text,tag){
    if(!text)return;const now=Date.now();
    for(const [k,t] of recentNotices)if(now-t>4000)recentNotices.delete(k);
    if(recentNotices.has(text))return;recentNotices.set(text,now);
    const box=$('notices'),n=document.createElement('div');n.className='notice';
    n.innerHTML=(tag?'<em>'+esc(tag)+'</em>':'')+'<span>'+esc(text)+'</span>';
    box.prepend(n);while(box.children.length>4)box.lastChild.remove();
    requestAnimationFrame(()=>requestAnimationFrame(()=>n.classList.add('on')));
    setTimeout(()=>{n.classList.remove('on');setTimeout(()=>n.remove(),450);},4200);
  }
  function toast(t){notify(t);}
  let seenLog=null;
  function logNotices(s){
    const keyOf=e=>e.time+'|'+e.text;
    if(seenLog===null){seenLog=s.log[0]?keyOf(s.log[0]):'';return;}
    const fresh=[];for(const e of s.log){if(keyOf(e)===seenLog||fresh.length>=3)break;fresh.push(e);}
    if(s.log[0])seenLog=keyOf(s.log[0]);
    fresh.reverse().forEach(e=>notify(e.text,categories[e.type]||'动态'));
  }
  // The quest bar on the game screen: main goal plus today's notice-board quests.
  const QUESTBAR_KEY='last-cut.questbar';
  function questbar(){
    const q=state.quests,claimed=q.filter(v=>v.claimed).length;
    $('questbarCount').textContent=claimed+'/'+q.length;
    const goal=state.paid?'已到账':state.ready?'可领取':pct(state.progress)+'%';
    const main='<div class="qmain"><span>主线 · 百元红包</span><b>'+goal+'</b><div class="qbar"><i style="width:'+Math.min(100,state.progress)+'%"></i></div></div>';
    const rows=q.map(v=>'<div class="qrow'+(v.claimed?' claimed':v.done?' ready':'')+'"><span class="qcheck">'+(v.claimed?'✓':v.done?'!':'')+'</span><span class="qtext">'+esc(v.text)+'</span><small>'+(v.claimed?'已领':v.done?'领 '+esc(v.reward):v.progress+'/'+v.goal)+'</small></div>').join('');
    const hint=q.some(v=>v.done&&!v.claimed)?'<p class="qhint">去公告栏或手机首页领奖</p>':'';
    $('questbarBody').innerHTML=main+rows+hint;
  }
  function setQuestbarOpen(open){$('questbar').classList.toggle('collapsed',!open);$('questbarToggle').setAttribute('aria-expanded',String(open));try{localStorage.setItem(QUESTBAR_KEY,open?'open':'closed');}catch{}}
  function openModal(title,html){World.stopMouseLook();$('modalTitle').textContent=title;$('modalBody').innerHTML=html;if(!$('modal').open)$('modal').showModal();}
  function celebrate(result,source,anchor){
    if(result.ok&&result.delta>0)GainFX.play({delta:result.delta,progress:result.progress,source,anchor});
  }
  function phoneAnchor(){return $('view').querySelector('.miniprogress,.progresscard')||$('view');}
  function doAct(result){
    feedback=result.text;missed=result.outcome==='declined';beep(result.ok&&!missed);toast(result.text);refreshPhone();return result;
  }
  function navigate(p){page=p;feedback='';missed=false;lastDraw='';revealed=-1;drawBusy=false;clearTimeout(drawTimeout);refreshPhone();$('view').scrollTop=0;}
  function logHtml(rows){return rows.map(entry=>{const t=new Date(entry.time).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});return '<div class="logline"><time>'+t+'</time><em>'+esc(categories[entry.type]||'动态')+'</em><span>'+esc(entry.text)+'</span></div>';}).join('');}
  function phaseTip(){if(state.paid)return '游戏红包已存入钱包。';if(state.ready)return '进度已满，点击领取红包。';return ['新人福利 · 前三抽可推进到约 36%','好友接力 · 每次助力的涨幅开始变小','提现冲刺 · 留意小数点后的变化','最后一步 · 剩余 '+pct(100-state.progress)+'%'][state.phase];}
  function home(){
    const tile=(p,f,name,sub)=>'<button class="tile" data-open="'+p+'">'+img(f)+'<span><b>'+name+'</b><small>'+sub+'</small></span></button>';
    return '<div class="campaign"><h3>百元现金红包</h3><strong><i>¥</i>100.00</strong><small>活动达标即可领取</small>'+img('campaign')+'</div><div class="progresscard"><div class="progressline"><span>提现进度</span><b>'+pct(state.progress)+'%</b></div><div class="track" role="progressbar" aria-label="提现进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+state.progress+'"><i style="width:'+state.progress+'%"></i></div><small>'+phaseTip()+'</small></div>'+
    (state.ready||state.paid?'<div class="progressgoal">'+img('envelope')+'<strong>'+(state.paid?'百元红包已到账':'提现审核通过')+'</strong></div><button class="redbtn draw-action" data-op="'+(state.paid?'restart':'claim')+'">'+(state.paid?'再开一轮活动':'领取 ¥100.00')+'</button>':
    '<div class="phoneheading"><h3>助力任务</h3><small>第 '+state.round+' 轮活动</small></div><div class="tiles">'+tile('draw','wheel-icon','幸运抽奖','转盘 / 抽卡')+tile('share','share-icon','转发链接','发给游戏群聊')+tile('invite','invite-icon','邀请新客','邀请好友注册')+tile('shop','bag-icon','购物返现','下单得道具')+'</div><p class="handsettip"><i></i>免费抽奖剩余 <b id="homeSpins">'+state.spins+'</b> / '+state.spinCap+' 次</p>')+questCard();
  }
  function questCard(){
    const done=state.quests.filter(q=>q.claimed).length;
    return '<div class="questcard"><div class="phoneheading"><h3>今日任务</h3><small>'+done+' / '+state.quests.length+' 已领 · 与公告栏同步</small></div>'+questRows()+'</div>';
  }
  function questRows(){
    return '<div class="questlist">'+state.quests.map(q=>'<div class="quest'+(q.claimed?' claimed':q.done?' ready':'')+'"><span class="qcheck">'+(q.claimed?'✓':q.done?'!':'')+'</span><div><b>'+esc(q.text)+'</b><div class="qbar"><i style="width:'+(q.progress/q.goal*100)+'%"></i></div></div><button data-op="quest" data-id="'+q.index+'" '+(!q.done||q.claimed?'disabled':'')+'>'+(q.claimed?'已领':q.done?'领 '+esc(q.reward):q.progress+'/'+q.goal)+'</button></div>').join('')+'</div>';
  }
  function grow(){
    const rows=state.upgrades.map(u=>{
      const pips=Array.from({length:u.max},(_,i)=>'<i class="'+(i<u.level?'on':'')+'"></i>').join('');
      const label=u.cost===null?'已满级':money(u.cost);
      return '<div class="rowitem upgrade">'+img(upgradeIcons[u.id])+'<div><h3>'+esc(u.name)+' <small>Lv.'+u.level+'</small></h3><p>'+esc(u.desc)+'</p><span class="pips">'+pips+'</span></div><button data-op="upgrade" data-id="'+u.id+'" '+(u.cost===null||state.wallet<u.cost?'disabled':'')+'>'+label+'</button></div>';
    }).join('');
    const stats='<div class="growstats"><span><small>已领红包</small><b>'+money(state.rewardTotal)+'</b></span><span><small>每日分红</small><b>'+money(state.stakeIncome)+'</b></span><span><small>助力加成</small><b>+'+state.powerBonus+'%</b></span></div>';
    return '<h3 class="subhead">永久成长</h3><p class="subtext">用钱包里的钱升级，效果在之后每一轮都保留：领红包 → 升级 → 更快拿下一个红包。</p>'+stats+'<div class="rows">'+rows+'</div><p class="outcome" role="status">'+esc(feedback)+'</p>';
  }
  function social(which){
    const share=which==='share',list=share?state.groups:state.contacts,details=share?['亲戚们正在聊晚饭','同事互帮互点','晚上一起开黑的朋友']:['刚换新手机的朋友','刚搬来的同事','还没参加过活动的老同学'];
    const rows=list.map((v,i)=>{
      const label=v.used?'已助力':v.attempted?'明天再试':share?'转发':'邀请';
      return '<div class="rowitem socialrow">'+img(share?'share-icon':'invite-icon')+'<div><h3>'+esc(v.name)+'</h3><p>'+details[i]+'</p><small>回应机会 '+v.chance+'%</small></div><button data-op="'+which+'" data-id="'+v.id+'" '+(!v.available?'disabled':'')+'>'+label+'</button></div>';
    }).join('');
    const rules=share?'群友回应后随机增加进度，每次最多 3 个百分点。':'新用户接受邀请后获得助力，也有人会婉拒。';
    return '<h3 class="subhead">'+(share?'选择要转发的群聊':'邀请一位新用户')+'</h3><p class="subtext">'+rules+' 落空可隔天再试。</p><div class="rows">'+rows+'</div><p class="outcome '+(missed?'unanswered':'')+'" role="status">'+esc(feedback)+'</p>';
  }
  function storefront(){
    return '<h3 class="subhead">买点日用品</h3><p class="subtext">每单返现 '+money(state.cashbackRange[0])+'–'+money(state.cashbackRange[1])+'，并附送一件助力道具。</p><div class="rows">'+state.products.map(p=>'<div class="rowitem">'+img(p.id)+'<div><h3>'+esc(p.name)+'</h3><p>赠 '+items[p.item][0]+' ×1</p><small class="wares-hint">'+items[p.item][1]+'</small></div><button data-op="order" data-id="'+p.id+'" '+(state.paid||state.ready?'disabled':'')+'>'+money(p.price)+'</button></div>').join('')+'</div><p class="outcome" role="status">'+esc(feedback)+'</p><div class="viewbuttons"><button class="softbtn" data-open="inventory">查看我的背包</button></div>';
  }
  function bag(){
    return '<h3 class="subhead">随身道具</h3><p class="subtext">道具可通过返现商城获得。</p><div class="rows">'+Object.entries(items).map(([id,[name,desc,f]])=>{const armed=(id==='gift'&&state.giftArmed)||(id==='boost'&&state.boostArmed);return '<div class="rowitem">'+img(f)+'<div><h3>'+name+' ×'+state.inventory[id]+'</h3><p>'+desc+'</p></div><button data-op="use" data-id="'+id+'" '+(!state.inventory[id]||armed||state.paid||state.ready?'disabled':'')+'>'+(armed?'已装备':'使用')+'</button></div>';}).join('')+'</div><p class="outcome" role="status">'+esc(feedback)+'</p>';
  }
  function draws(){
    const disabled=drawBusy||!state.spins||state.ready||state.paid;
    const wheel='<div class="disc" style="transform:rotate('+rot+'deg)"><span>福袋</span><span>金元宝</span><span>好彩头</span><span>幸运星</span>'+img('coin')+'</div><i class="pointer"></i>';
    const cards='<div class="pickcards">'+[0,1,2].map(i=>'<button data-op="draw" data-id="'+i+'" class="'+(revealed===i?'revealed':'')+'" aria-label="翻开第 '+(i+1)+' 张牌" '+(disabled?'disabled':'')+'>'+img(revealed===i?'coin':'envelope')+'</button>').join('')+'</div>';
    return '<h3 class="subhead">'+(kind==='wheel'?'幸运大转盘':'翻一张好运牌')+'</h3><p class="subtext">两种玩法共享抽奖次数，每 '+state.refillSec+' 秒恢复一次。</p><div class="selector"><button data-op="kind" data-id="wheel" class="'+(kind==='wheel'?'selected':'')+'">转盘</button><button data-op="kind" data-id="card" class="'+(kind==='card'?'selected':'')+'">抽卡</button></div><div class="drawarea">'+(kind==='wheel'?wheel:cards)+'</div>'+
    (kind==='wheel'?'<button class="redbtn draw-action" data-op="draw" '+(disabled?'disabled':'')+'>'+(drawBusy?'转动中…':'转动一次')+'</button>':'')+
    '<p class="handsettip">剩余 '+state.spins+' / '+state.spinCap+' 次 <span id="countdown"></span></p><p class="outcome" role="status">'+esc(lastDraw)+'</p>';
  }
  function miniatureProgress(){
    return '<div class="miniprogress"><span>提现进度</span><b>'+pct(state.progress)+'%</b></div>';
  }
  function refreshPhone(){
    if(!state)return;
    $('apptitle').textContent=pageTitles[page];$('appback').hidden=page==='home';document.querySelector('.pdd').hidden=page!=='home';
    $('view').innerHTML=page==='home'?home():page==='draw'?draws():page==='shop'?storefront():page==='inventory'?bag():page==='grow'?grow():social(page);
    if(page!=='home')$('view').insertAdjacentHTML('afterbegin',miniatureProgress());
    for(const b of document.querySelectorAll('.dock button')){const sel=b.dataset.page===(['shop','inventory','grow'].includes(page)?page:'home');b.classList.toggle('selected',sel);if(sel)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
    countdown();
  }
  function countdown(){const c=$('countdown');if(c)c.textContent=state.spins<state.spinCap?'· '+state.spinWait+' 秒后补充':'';}
  function showPrize(result){
    lastDraw=result.text;
    if(state.ready){navigate('home');toast('进度已满！可以领取游戏红包了。');}else refreshPhone();
    beep(true);celebrate(result,kind,phoneAnchor());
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
    const intro='<p class="modalcopy">每件赠送'+items[p.item][0]+'，每件随机返现 '+money(state.cashbackRange[0])+'–'+money(state.cashbackRange[1])+' 到游戏钱包。</p>';
    if(state.wallet<p.price){openModal('确认游戏订单',intro+'<p class="modalcopy">当前钱包 <strong>'+money(state.wallet)+'</strong>，不够买 1 件'+esc(p.name)+'。</p><div class="dialog-actions"><button class="softbtn" data-dismiss>知道了</button></div>');return;}
    shopQty=1;
    openModal('确认游戏订单',intro+buyPanel(p));
    bindBuyPanel(p,{onCancel:()=>$('modal').close(),onBought:r=>{$('modal').close();doAct(r);}});
    $('qtyInput').focus();$('qtyInput').select();
  }
  function neighbor(door,latestReply){
    const id=neighbors[door],n=state.neighbors.find(v=>v.id===id);
    if(!n)return;
    const profile=visits[id],gifts=state.inventory.gift+Number(state.giftArmed);
    const ended=state.ready||state.paid;
    const past=n.giftReturnUsed?'今天又跑了一趟，你也辛苦了。明天见。':n.firstOutcome==='declined'?'又见面啦。是有什么事吗？':'又来啦？进来坐坐。';
    const greeting=ended?'红包已经凑齐啦，快回家看看。':n.used?past:n.referred?'王阿姨刚才提起你了。进来吧，找我有什么事？':profile.opening;
    const card=(speech,relation)=>'<div class="neighborcard"><div class="portrait">'+img(id)+'</div><div><small>'+profile.room+' 室 · '+esc(relation)+'</small><p>'+esc(speech)+'</p></div></div>';
    const closeButton='<div class="dialog-actions"><button class="softbtn" data-dismiss>告辞</button></div>';
    function resolveVisit(approach){
      const r=Game.visit(id,approach);
      if(!r.ok){neighbor(door);toast(r.text);return;}
      if(r.outcome==='requestedGift'){neighbor(door,r.reply);return;}
      const helped=r.outcome==='helped',after=state.neighbors.find(v=>v.id===id);
      const status='<p class="visitresult '+(helped?'accepted':'refused')+'">'+esc(r.text)+'</p>';
      const follow=after.giftReturnAvailable?'今天还可带一份曲奇回来，再请对方帮一次。':after.giftReturnUsed?'今天的携礼回访已用完。':'';
      beep(helped);
      openModal(n.name+'家',card(r.reply,after.familiarityLabel)+status+(follow?'<p class="visitnote">'+follow+'</p>':'')+'<div class="dialog-actions"><button class="inkbtn" data-dismiss>'+(helped?'谢谢，回见':'那就改天再聊')+'</button></div>');
      celebrate(r,'visit',$('modalBody').querySelector('.visitresult'));
    }
    if(n.giftReturnAvailable){
      const request=n.pendingGift?(latestReply||(id==='chen'?'说好的夜班点心，你带来了吗？':'回来啦？刚沏好茶，你带曲奇了吗？')):past;
      const chance=n.pendingGift?'已约好 · 100%':'愿意帮忙 '+n.giftReturnChance+'%';
      const copy=n.pendingGift?'按约送来点心，这次一定帮你。':'今天还可以送一份曲奇，再请对方帮忙一次。';
      const choice=gifts?'送出 1 份曲奇':'回家买曲奇';
      const offer='<div class="gift-offer">'+img('cookies')+'<div><h3>携礼回访</h3><p>'+copy+'</p><b>'+chance+'</b><small>持有 '+gifts+' 份</small></div></div>';
      openModal(n.name+'家',card(request,n.familiarityLabel)+offer+'<div class="dialog-actions"><button class="softbtn" data-dismiss>晚点再来</button><button class="inkbtn" id="answerGift">'+choice+'</button></div>');
      $('answerGift').onclick=()=>{
        if(gifts){resolveVisit('gift');return;}
        $('modal').close();navigate('shop');World.moveTo('phone');
      };
      return;
    }
    if(ended||n.used){openModal(n.name+'家',card(greeting,n.familiarityLabel)+closeButton);return;}
    const buttons=['direct','chat','gift'].map((approach,i)=>{
      const noGift=approach==='gift'&&!gifts;
      const cost=approach==='gift'?(noGift?'缺少伴手礼 · 购买曲奇可得':'送出 1 份 · 持有 '+gifts+' 份'):'';
      return '<button class="conversation-option" data-approach="'+approach+'" '+(noGift?'disabled':'')+'><span class="optionhead"><b>'+['直接开口','先聊两句','送份伴手礼'][i]+'</b><small>'+n.chances[approach]+'% 愿意帮</small></span><span class="spoken">'+esc(profile[approach])+'</span>'+(cost?'<span class="giftcost">'+cost+'</span>':'')+'</button>';
    }).join('');
    openModal(n.name+'家',card(greeting,n.familiarityLabel)+'<h3 class="choiceheading">怎么开口？</h3><div class="conversation-options">'+buttons+'</div><p class="visitnote">每人每天可以首访一次，再带一份曲奇回访一次。</p>'+closeButton);
    for(const button of $('modalBody').querySelectorAll('[data-approach]')){
      button.onclick=()=>resolveVisit(button.dataset.approach);
    }
  }
  function restModal(){
    const dividend=state.stakeIncome?'便利店分红 '+money(state.stakeIncome)+' 会在醒来时到账。':'';
    openModal('休息到明天','<p class="modalcopy">进入下一天会补满 '+state.spinCap+' 次免费抽奖，邻居也能再次帮忙，跑腿次数和公告栏任务都会刷新。'+dividend+'今天约好的曲奇要在休息前送到。钱包、进度和背包都会保留。</p><div class="dialog-actions"><button data-dismiss class="softbtn">再玩一会儿</button><button id="sleep" class="inkbtn" '+(state.canNextDay?'':'disabled')+'>'+(state.canNextDay?'过一天':'今天还没开始活动')+'</button></div>');
    $('sleep').onclick=()=>{const r=Game.nextDay();$('modal').close();toast(r.text);beep(r.ok);};
  }
  // Convenience store: pick a product, choose how many (type it or use − / +), then confirm the order.
  const MAX_ORDER=99;let shopPick=null,shopQty=1;
  function shopMax(p){return Math.max(0,Math.min(MAX_ORDER,Math.floor(state.wallet/p.price)));}
  function buyPanel(p){
    const max=shopMax(p);shopQty=Math.max(1,Math.min(shopQty,max||1));
    return '<div class="buypanel">'+img(p.id)+'<div class="buyinfo"><b>'+esc(p.name)+'</b><small>单价 '+money(p.price)+' · 每件送 '+items[p.item][0]+' ×1</small></div>'+
      '<div class="qtyrow"><div class="qty"><button type="button" data-qty="-1" aria-label="减少一件">−</button><input id="qtyInput" type="number" min="1" max="'+max+'" step="1" value="'+shopQty+'" inputmode="numeric" aria-label="购买数量"><button type="button" data-qty="1" aria-label="增加一件">+</button></div><small id="qtyMax">最多 '+max+' 件</small></div>'+
      '<div class="buysum" id="buySum"></div>'+
      '<div class="buyactions"><button class="softbtn" id="cancelPick">取消</button><button class="redbtn" id="confirmBuy">确认购买</button></div></div>';
  }
  function shopModal(latest){
    const ended=state.ready||state.paid;
    const card='<div class="neighborcard"><div class="portrait">'+img('boss')+'</div><div><small>邻里便利店 · 李老板</small><p>'+esc(latest||(state.errandsLeft?'来得正好！手上有几趟活儿，帮我跑一趟？现结。':'今天的活儿都派完啦，明天早点来。'))+'</p></div></div>';
    const errand='<div class="gift-offer">'+img('bag-icon')+'<div><h3>跑腿打工</h3><p>报酬 '+money(state.errandPay[0])+'–'+money(state.errandPay[1])+'，偶尔还送曲奇。</p><b>今日剩余 '+state.errandsLeft+' / '+state.errandCap+' 趟</b></div></div>';
    const pick=state.products.find(p=>p.id===shopPick&&state.wallet>=p.price&&!ended);if(!pick)shopPick=null;
    const goods='<div class="shopgoods">'+state.products.map(p=>'<button data-pick="'+p.id+'" class="'+(p.id===shopPick?'selected':'')+'" aria-pressed="'+(p.id===shopPick)+'" '+(state.wallet<p.price||ended?'disabled':'')+'>'+img(p.id)+'<span>'+esc(p.name)+'</span><b>'+money(p.price)+'</b></button>').join('')+'</div>';
    const panel=pick?buyPanel(pick):'<p class="visitnote">点选一件商品，选好数量后确认购买。</p>';
    openModal('邻里便利店',card+errand+'<h3 class="choiceheading">顺手买点东西（同样返现、送道具）</h3>'+goods+panel+'<div class="dialog-actions"><button class="softbtn" data-dismiss>回头见</button><button class="inkbtn" id="doErrand" '+(state.errandsLeft?'':'disabled')+'>跑一趟</button></div>');
    $('doErrand').onclick=()=>{
      const b=$('doErrand');b.disabled=true;b.textContent='跑腿中…';
      setTimeout(()=>{const r=Game.errand();beep(r.ok);toast(r.text);shopModal(r.ok?r.text:undefined);},window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:650);
    };
    for(const b of $('modalBody').querySelectorAll('[data-pick]'))b.onclick=()=>{if(shopPick!==b.dataset.pick){shopPick=b.dataset.pick;shopQty=1;}shopModal(latest);$('qtyInput')?.focus();$('qtyInput')?.select();};
    if(!pick)return;
    bindBuyPanel(pick,{
      onCancel:()=>{shopPick=null;shopQty=1;shopModal(latest);},
      onBought:(r,n)=>{beep(r.ok);toast(r.text);if(r.ok){shopPick=null;shopQty=1;}shopModal(r.ok?'谢谢惠顾！'+pick.name+' ×'+n+'，返现已经到账了。':r.text);}
    });
  }
  // Wires the quantity box, − / + buttons, live total and confirm button rendered by buyPanel().
  function bindBuyPanel(pick,{onCancel,onBought}){
    const input=$('qtyInput'),max=shopMax(pick);
    const read=()=>{const n=parseInt(input.value,10);return Number.isFinite(n)?Math.max(1,Math.min(max,n)):null;};
    const show=()=>{
      const n=read(),ok=n!==null&&String(n)===input.value.trim();
      const lo=state.cashbackRange[0]*(n||0),hi=state.cashbackRange[1]*(n||0);
      $('buySum').innerHTML=n===null?'<span class="buywarn">请输入 1 到 '+max+' 之间的数量</span>':'<span>合计 <b>'+money(pick.price*n)+'</b></span><small>返现 '+money(lo)+'–'+money(hi)+' · 钱包 '+money(state.wallet)+'</small>'+(ok?'':'<small class="buywarn">将按 '+n+' 件购买</small>');
      $('confirmBuy').disabled=n===null;$('confirmBuy').textContent=n===null?'确认购买':'确认购买 '+n+' 件';
      for(const s of $('modalBody').querySelectorAll('[data-qty]'))s.disabled=n!==null&&((s.dataset.qty<0&&n<=1)||(s.dataset.qty>0&&n>=max));
    };
    const set=n=>{shopQty=Math.max(1,Math.min(max,n));input.value=shopQty;show();};
    input.oninput=()=>{const n=read();if(n!==null)shopQty=n;show();};
    input.onblur=()=>{const n=read();set(n===null?shopQty:n);};
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('confirmBuy').click();}};
    for(const s of $('modalBody').querySelectorAll('[data-qty]'))s.onclick=()=>set((read()??shopQty)+Number(s.dataset.qty));
    $('cancelPick').onclick=onCancel;
    $('confirmBuy').onclick=()=>{const n=read();if(n===null)return;onBought(Game.buy(pick.id,n),n);};
    show();
  }
  function boardModal(){
    openModal('梧桐里社区公告栏','<p class="modalcopy">公告栏每天早上贴出 3 项新任务，完成后在这里或手机首页领取奖励。</p>'+questRows()+'<p class="visitnote">失物招领：橘猫「年糕」常在长椅上晒太阳，请勿惊扰。</p><div class="dialog-actions"><button class="inkbtn" data-dismiss>看完了</button></div>');
    for(const b of $('modalBody').querySelectorAll('[data-op="quest"]'))b.onclick=()=>{const r=Game.claimQuest(Number(b.dataset.id));beep(r.ok);toast(r.text);boardModal();};
  }
  function spot(id){if(id==='shop')shopModal();else if(id==='board')boardModal();else if(id==='bed')restModal();}
  function toggle(event){
    if(world.phone){
      World.setPhone(false);
      $('world').focus({preventScroll:true});
      if(!TOUCH&&event?.pointerType!=='touch'&&event?.pointerType!=='pen')World.startMouseLook();
    }
    else if(world.nearby==='phone'){World.setPhone(true);}
    else {World.moveTo('phone');toast(world.place==='street'?'正在回家拿手机。':'正在走向茶几。');}
  }
  function worldChanges(s){
    world=s;
    const visitDetails=state.neighbors.map(n=>[n.familiarityLabel,n.used,n.referred,n.lastOutcome,n.giftReturnUsed].join('/')).join('|');
    const stamp=[s.place,s.phone,s.nearby,s.lookMode,s.running,visitDetails].join('|');if(stamp===worldStamp)return;worldStamp=stamp;
    $('place').textContent=s.place==='home'?'我的出租屋':'梧桐里小区';$('mode').textContent=s.phone?'我正拿着手机':s.place==='home'?'我在出租屋里':'我在梧桐里小区';
    $('phoneToggle').querySelector('span').textContent=s.phone?'放下手机':s.nearby==='phone'?'拿起手机':'回去拿手机';
    $('firstperson').classList.toggle('exploring',!s.phone);
    const looking=s.lookMode==='locked'||s.lookMode==='hover';
    $('lookToggle').hidden=s.phone;
    $('lookToggle').textContent=looking?'退出环顾 · Esc':'鼠标环顾';
    $('lookToggle').setAttribute('aria-pressed',String(looking));
    $('firstperson').classList.toggle('mouselook',looking);
    if(looking)$('mode').textContent=s.lookMode==='hover'?'边缘持续转动 · Esc 释放':'移动鼠标环顾 · Esc 释放';
    if(s.running)$('mode').textContent='奔跑中 · 松开 Shift 慢走';
    $('handset').inert=!s.phone;
    $('handset').setAttribute('aria-hidden',String(!s.phone));
    const targetNames={phone:'拿起手机',exit:'打开家门',home:'回家',bed:'躺下休息',shop:'找李老板',board:'看公告栏',neighbor1:'敲王阿姨家的门',neighbor2:'敲小陈家的门',neighbor3:'敲周叔家的门'};
    $('interact').hidden=s.phone||!s.nearby||s.nearby==='phone';
    $('interact').querySelector('span').textContent=targetNames[s.nearby]||'互动';
    $('travel').hidden=s.phone;
    const choices=s.place==='home'?[['exit','出门找邻居'],['phone','去茶几旁'],['bed','去床边']]:[['neighbor1','101 王阿姨'],['neighbor2','102 小陈'],['neighbor3','103 周叔'],['shop','邻里便利店'],['board','公告栏'],['home','回家']];
    $('destinations').innerHTML=choices.map(([id,title])=>{
      const n=state.neighbors.find(v=>v.id===neighbors[id]);
      const claimable=state.quests.filter(q=>q.done&&!q.claimed).length;
      const detail=id==='shop'?'跑腿剩 '+state.errandsLeft+' 趟':id==='board'?(claimable?claimable+' 项奖励待领':'今日任务'):n?(n.pendingGift?'等你带曲奇':n.giftReturnAvailable?'可携礼回访':n.giftReturnUsed?'今日已回访':n.used?'今日已拜访':n.referred?'阿姨已介绍':n.familiarityLabel):'';
      return '<button data-walk="'+id+'">'+title+(detail?'<small class="doorhint">'+esc(detail)+'</small>':'')+'</button>';
    }).join('');
  }
  function markers(){
    const m={};
    for(const [door,id] of Object.entries(neighbors)){const n=state.neighbors.find(v=>v.id===id);if(!n||state.ready||state.paid)continue;m[door]=n.pendingGift?'red':n.available?'gold':null;}
    m.shop=state.errandsLeft>0?'gold':null;
    m.board=state.quests.some(q=>q.done&&!q.claimed)?'red':null;
    World.setMarkers(m);
    World.setTime(Math.min(1,state.dayActions/14));
  }
  function refresh(s){
    state=s;markers();$('wallet').textContent=money(s.wallet);$('cashback').textContent=money(s.cashbackTotal);$('day').textContent='DAY '+String(s.day).padStart(2,'0');
    $('time').textContent=new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
    $('rest').disabled=$('hudRest').disabled=!s.canNextDay;$('hudWallet').textContent=money(s.wallet);$('hudDay').textContent='DAY '+String(s.day).padStart(2,'0');questbar();logNotices(s);$('saved').textContent=s.storageOK?'本地自动存档':'存档不可用 · 本次可继续';
    const key=s.round+'|'+s.log[0]?.time+'|'+s.log[0]?.text+'|'+s.spins;
    if(key!==viewStamp){viewStamp=key;if(!drawBusy)refreshPhone();if(worldStamp){worldStamp='';worldChanges(world);}}
    countdown();
  }
  $('view').addEventListener('click',e=>{
    if(!world.phone)return;const b=e.target.closest('button');if(!b||b.disabled)return;
    const op=b.dataset.op,id=b.dataset.id;
    if(b.dataset.open)navigate(b.dataset.open);
    else if(op==='kind'){if(drawBusy)return;kind=id;revealed=-1;lastDraw='';refreshPhone();}
    else if(op==='draw')spin(id);
    else if(op==='order')order(id);
    else if(op==='use')doAct(Game.use(id));
    else if(op==='share'||op==='invite'){const r=Game[op](id);doAct(r);if(state.ready)navigate('home');celebrate(r,op,phoneAnchor());}
    else if(op==='claim')doAct(Game.claim());
    else if(op==='upgrade')doAct(Game.upgrade(id));
    else if(op==='quest')doAct(Game.claimQuest(Number(id)));
    else if(op==='restart'){doAct(Game.newRound());navigate('home');}
  });
  $('appback').onclick=()=>navigate('home');document.querySelector('.dock').onclick=e=>{const b=e.target.closest('button');if(b&&world.phone)navigate(b.dataset.page);};
  $('destinations').onclick=e=>{const b=e.target.closest('[data-walk]');if(b)World.moveTo(b.dataset.walk);};
  $('phoneToggle').onclick=toggle;
  if(TOUCH){
    const pad=$('stick'),knob=pad.firstElementChild;let id=null,cx=0,cy=0,R=1;
    const move=e=>{let dx=(e.clientX-cx)/R,dy=(e.clientY-cy)/R;const m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m;}
      knob.style.transform='translate('+(dx*R*0.62)+'px,'+(dy*R*0.62)+'px)';pad.classList.toggle('run',m>0.92);World.setStick(dx,-dy);};
    const end=e=>{if(e.pointerId!==id)return;id=null;knob.style.transform='';pad.classList.remove('on','run');World.setStick(0,0);};
    pad.addEventListener('pointerdown',e=>{if(id!==null)return;id=e.pointerId;try{pad.setPointerCapture(e.pointerId);}catch{}const r=pad.getBoundingClientRect();cx=r.left+r.width/2;cy=r.top+r.height/2;R=r.width/2;pad.classList.add('on');move(e);e.preventDefault();});
    pad.addEventListener('pointermove',e=>{if(e.pointerId===id)move(e);});
    pad.addEventListener('pointerup',end);pad.addEventListener('pointercancel',end);pad.addEventListener('lostpointercapture',end);
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&id!==null)end({pointerId:id});});
    // Block page pinch-zoom and the iOS double-tap zoom over the game.
    document.addEventListener('gesturestart',e=>e.preventDefault());
    let lastTouch=0;document.addEventListener('touchend',e=>{const now=Date.now();if(now-lastTouch<320&&!e.target.closest('input,textarea'))e.preventDefault();lastTouch=now;},{passive:false});
  }
  $('interact').onclick=()=>World.interact();
  $('lookToggle').onclick=()=>{
    if(World.getState().lookMode==='off')World.startMouseLook();
    else World.stopMouseLook();
  };
  const wide=$('wide');
  wide.onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();
      else toast('可使用浏览器的全屏模式展开视野。');
    }catch{toast('可使用浏览器的全屏模式展开视野。');}
  };
  document.addEventListener('fullscreenchange',()=>{
    wide.title=document.fullscreenElement?'退出全屏':'展开游戏视野';wide.setAttribute('aria-label',wide.title);
  });
  $('close').onclick=()=>$('modal').close();$('modalBody').addEventListener('click',e=>{if(e.target.closest('[data-dismiss]'))$('modal').close();});
  $('rest').onclick=restModal;
  function guideModal(){openModal('玩法指南',(TOUCH?'<p class="modalcopy"><strong>触屏操作</strong>：左下角摇杆走动，推到底奔跑；滑动画面环顾；点地面自动走过去；靠近门或人时点黄色互动按钮。</p>':'')+'<p class="modalcopy"><strong>在手机上</strong>，点「幸运抽奖」转盘或翻牌。开局三抽合计可推进到约 36%，之后单抽大约推进 5% 到 10%，越接近 100% 越慢。群聊与邀新都有可能落空，落空后隔天可再试。群聊每次最多增加 3 个百分点。</p><p class="modalcopy"><strong>在现实里</strong>，按 Q 放下手机，用 WASD 走动。放下手机即可用鼠标连续转身、抬头或低头。若预览窗口无法锁住鼠标，把光标停在场景边缘内侧会缓慢转动，移回中间或移出画面即停止。Esc 释放鼠标。右上角齿轮可以调整鼠标灵敏度。按住 Shift 奔跑，锁定鼠标时按住 Shift 点击地面可自动跑过去，触屏可拖动环顾。面朝近处的门按 E 互动，也可点击门口自动走过去。敲门后可以直接开口、先聊天或送曲奇伴手礼。王阿姨是熟人，她帮忙后还会给其他邻居打招呼，当天再去更容易说上话。</p><p class="modalcopy"><strong>购物返现</strong>，用初始的 200 元游戏余额买日用品，每单返现 2 至 3 元。进入背包使用赠品。每天首访后，即使对方已帮忙或拒绝，仍可带一份曲奇回访一次。送出前会显示成功率，约好用曲奇换助力的邻居一定会兑现。</p><p class="modalcopy"><strong>增量成长</strong>，手机里的「成长」页可以用钱包购买永久升级：更多抽奖次数、更快恢复、更高回应率与返现、便利店入股分红等，开新一轮也会保留。出门右手边的邻里便利店可以跑腿赚钱，路边公告栏每天贴出 3 项任务。人物头顶的金色标记表示可以去找对方，红色表示有约定或奖励待领。时间会随你的行动从早晨走向傍晚，回家上床即可休息到第二天。</p><p class="modalcopy">画面左上角的任务栏会实时显示红包进度和今日任务。进度自动保存。回家拿起手机后，即可领取达标的虚拟红包。</p><div class="dialog-actions"><button class="softbtn" id="guideTutorial">重新观看新手教程</button><button class="inkbtn" data-dismiss>知道了</button></div>');$('guideTutorial').onclick=()=>{$('modal').close();startTutorial();};}
  $('guide').onclick=guideModal;
  $('allLogs').onclick=()=>openModal('行动记录',logHtml(state.log));$('logNav').onclick=$('allLogs').onclick;$('fieldNav').onclick=()=>document.querySelector('main').scrollIntoView({block:'start'});
  const SENS_KEY='last-cut.sensitivity';
  function loadSensitivity(){let k=1;try{const v=parseFloat(localStorage.getItem(SENS_KEY));if(Number.isFinite(v))k=v;}catch{}return World.setSensitivity(k);}
  function saveSensitivity(k){const v=World.setSensitivity(k);try{localStorage.setItem(SENS_KEY,String(v));}catch{}return v;}
  function settingsModal(){
    const k=World.getSensitivity();
    const quit=window.desktop?'<button class="softbtn quitbtn" id="quitGame"><svg><use href="#power"/></svg>退出游戏</button>':'';
    openModal('游戏设置','<div class="setting"><span class="settinghead"><b>游戏画面</b></span><div class="segmented" role="group" aria-label="游戏画面"><button data-display="window">窗口化</button><button data-display="full">全屏</button></div><small class="settingnote">'+(TOUCH?(IOS?'iPhone 请用 Safari「分享 → 添加到主屏幕」，从桌面图标打开即为全屏。':'也可以在浏览器菜单里选「添加到主屏幕」，从桌面图标打开即为全屏。'):'也可以按 F11 切换。'+(window.desktop?'选择会在下次启动时保留。':''))+'</small></div><div class="setting"><span class="settinghead"><b>画质</b></span><div class="segmented three" role="group" aria-label="画质"><button data-quality="auto">自动</button><button data-quality="high">精美</button><button data-quality="low">流畅</button></div><small class="settingnote" id="qualityNote"></small></div><label class="setting" for="sens"><span class="settinghead"><b>'+(TOUCH?'视角灵敏度':'鼠标灵敏度')+'</b><output id="sensValue">'+k.toFixed(1)+'×</output></span><input id="sens" type="range" min="0.2" max="3" step="0.1" value="'+k+'"><span class="settingscale"><small>0.2× 慢</small><small>快 3.0×</small></span></label><p class="visitnote">默认 1.0×。影响鼠标环顾、边缘转动和触屏拖动视角的速度，自动保存。</p><div class="setting settingrow"><b>新手教程</b><button class="softbtn" id="replayTutorial">重新观看</button></div><div class="dialog-actions">'+quit+'<button class="softbtn" id="sensReset">恢复默认</button><button class="inkbtn" data-dismiss>完成</button></div>');
    markDisplay();markQuality();
    for(const b of $('modalBody').querySelectorAll('[data-quality]'))b.onclick=()=>{World.setQuality(b.dataset.quality);markQuality();};
    for(const b of $('modalBody').querySelectorAll('[data-display]'))b.onclick=()=>setDisplay(b.dataset.display==='full');
    $('replayTutorial').onclick=()=>{$('modal').close();startTutorial();};
    if($('quitGame'))$('quitGame').onclick=()=>window.desktop.quit();
    const input=$('sens'),out=$('sensValue');
    input.oninput=()=>{out.textContent=saveSensitivity(input.value).toFixed(1)+'×';};
    $('sensReset').onclick=()=>{input.value='1';input.oninput();};
  }
  $('settings').onclick=$('hudSettings').onclick=settingsModal;
  function markQuality(){
    const q=World.getQuality();
    for(const b of document.querySelectorAll('[data-quality]')){const on=b.dataset.quality===q.quality;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on));}
    const note=$('qualityNote');if(note)note.textContent=q.quality==='auto'?'自动：先用精美画质，设备吃力时切到流畅。当前'+(q.tier==='low'?'流畅':'精美')+'。':q.quality==='high'?'光晕、抗锯齿和高清阴影全开。':'关闭后期效果、降低分辨率，更省电。';
  }
  function isFull(){return window.desktop?window.desktop.isFullScreen():!!document.fullscreenElement;}
  function markDisplay(full=isFull()){for(const b of document.querySelectorAll('[data-display]')){const on=(b.dataset.display==='full')===full;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on));}}
  async function setDisplay(full){
    if(window.desktop){window.desktop.setFullScreen(full);return;}
    try{if(full&&!document.fullscreenElement)await document.documentElement.requestFullscreen();else if(!full&&document.fullscreenElement)await document.exitFullscreen();}
    catch{toast(TOUCH?(IOS?'iPhone 网页不能直接全屏：请用 Safari「分享 → 添加到主屏幕」。':'浏览器没有允许全屏，可以从菜单「添加到主屏幕」。'):'浏览器没有允许全屏，可以按 F11。');}
    markDisplay();
  }
  if(window.desktop)window.desktop.onFullScreen(full=>markDisplay(full));
  document.addEventListener('fullscreenchange',()=>markDisplay());
  $('hudRest').onclick=restModal;$('hudLog').onclick=()=>$('logNav').onclick();$('hudGuide').onclick=guideModal;
  $('questbarToggle').onclick=()=>setQuestbarOpen($('questbar').classList.contains('collapsed'));
  try{if(localStorage.getItem(QUESTBAR_KEY)==='closed'||(localStorage.getItem(QUESTBAR_KEY)===null&&(innerWidth<640||innerHeight<500)))setQuestbarOpen(false);}catch{}
  // First-run tutorial: a spotlight walks through the goal, the phone, moving around and the HUD.
  const TUTORIAL_KEY='last-cut.tutorial';
  const app=document.documentElement.classList.contains('app');
  const tutorialSteps=[
    {title:'欢迎来到梧桐里',text:'这是一款砍价生活模拟游戏。你的目标：把手机里「百元现金红包」的提现进度推到 100%，然后领取虚拟红包。接下来用一分钟认识一下怎么玩。'},
    {title:'主线：提现进度',target:'.progresscard',text:'进度从这里看。越接近 100% 涨得越慢，最后几步常常停在小数点后。达标后回到手机点「领取」。'},
    {title:'助力任务',target:'.tiles',text:'幸运抽奖有免费次数，会随时间恢复；转发和邀新可能落空，隔天再试；购物返现能拿到道具。'},
    {title:'手机底栏',target:'.dock',text:'「商城」买东西返现，「背包」使用道具，「成长」用钱包买永久升级，开新一轮也会保留。'},
    TOUCH?{title:'放下手机，走出家门',target:'#phoneToggle',text:'点右下角「放下手机」进入现实世界，再点一次（或走回茶几）拿起手机。街坊邻居的助力往往比手机更管用。'}
         :{title:'放下手机，走出家门',target:'#phoneToggle',text:'按 <kbd>Q</kbd> 放下手机进入现实世界，再按一次（或走回茶几）拿起手机。街坊邻居的助力往往比手机更管用。'},
    TOUCH?{title:'走动与奔跑',text:'左下角摇杆走动，推到最边上就会奔跑；在画面上滑动手指环顾四周，点一下地面会自动走过去。靠近门或人时，右下角会出现黄色的互动按钮。也可以点下方的地点，自动走过去。'}
         :{title:'走动与奔跑',text:'<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 走动，按住 <kbd>Shift</kbd> 奔跑，移动鼠标环顾四周（<kbd>Esc</kbd> 释放鼠标），面对门或人按 <kbd>E</kbd> 互动。也可以点画面下方「前往」里的地点，自动走过去。'},
    {title:'任务栏',target:'#questbar',text:'这里实时显示主线进度和公告栏的今日任务。完成后去街边公告栏或手机首页领奖。点标题可以收起。'},
    {title:'邻居与小店',text:'人物头顶的金色标记表示可以去拜访，红色表示有约定或奖励待领。出门右手边是邻里便利店，可以跑腿赚钱、顺手买东西。'},
    {title:'过一天',target:app?'#hudRest':'#rest',text:'次数用完了就回家上床休息。新的一天会补满抽奖次数，邻居、跑腿和任务都会刷新。'},
    {title:'设置',target:app?'#hudSettings':'#settings',text:TOUCH?'在这里调整视角灵敏度和画质，也可以随时重新观看本教程。':'在这里调整鼠标灵敏度和画质，切换全屏或窗口化，也可以随时重新观看本教程。'},
    {title:'开始吧！',text:'行动记录会在画面上方出现一下再自动消失。祝你早日砍到最后一刀！'}
  ];
  let tutorialIndex=0;
  function visibleTarget(sel){
    const el=sel&&document.querySelector(sel);if(!el||!el.getClientRects().length)return null;
    if(!app)el.scrollIntoView({block:'nearest'});
    const r=el.getBoundingClientRect();
    return r.width&&r.height&&r.bottom>0&&r.top<innerHeight?r:null;
  }
  function placeTutorial(){
    if(!$('tutorial').open)return;
    const step=tutorialSteps[tutorialIndex],shade=$('tutorialShade'),card=$('tutorialCard');
    const r=visibleTarget(step.target),pad=8;
    shade.classList.toggle('full',!r);
    if(r)Object.assign(shade.style,{left:r.left-pad+'px',top:r.top-pad+'px',width:r.width+pad*2+'px',height:r.height+pad*2+'px'});
    const cw=card.offsetWidth,ch=card.offsetHeight,gap=18,W=innerWidth,H=innerHeight;let x,y;
    if(!r){x=(W-cw)/2;y=(H-ch)/2;}
    else if(r.right+gap+cw<=W-12){x=r.right+gap;y=r.top+r.height/2-ch/2;}
    else if(r.left-gap-cw>=12){x=r.left-gap-cw;y=r.top+r.height/2-ch/2;}
    else if(r.bottom+gap+ch<=H-12){x=r.left+r.width/2-cw/2;y=r.bottom+gap;}
    else{x=r.left+r.width/2-cw/2;y=r.top-gap-ch;}
    card.style.left=Math.max(12,Math.min(W-cw-12,x))+'px';card.style.top=Math.max(12,Math.min(H-ch-12,y))+'px';
  }
  function showTutorialStep(i){
    tutorialIndex=Math.max(0,Math.min(tutorialSteps.length-1,i));
    const step=tutorialSteps[tutorialIndex],last=tutorialIndex===tutorialSteps.length-1;
    $('tutorialStep').textContent=(tutorialIndex+1)+' / '+tutorialSteps.length;
    $('tutorialTitle').textContent=step.title;$('tutorialText').innerHTML=step.text;
    $('tutorialDots').innerHTML=tutorialSteps.map((_,k)=>'<i class="'+(k===tutorialIndex?'on':'')+'"></i>').join('');
    $('tutorialPrev').hidden=tutorialIndex===0;$('tutorialSkip').hidden=last;
    $('tutorialNext').textContent=last?'开始游戏':'下一步';
    placeTutorial();$('tutorialNext').focus({preventScroll:true});
  }
  function startTutorial(){
    if($('modal').open)$('modal').close();
    World.stopMouseLook();
    if(!world.phone)World.setPhone(true);
    navigate('home');
    $('tutorial').show();
    requestAnimationFrame(()=>showTutorialStep(0));
  }
  function endTutorial(){$('tutorial').close();try{localStorage.setItem(TUTORIAL_KEY,'done');}catch{}$('world').focus({preventScroll:true});}
  $('tutorialNext').onclick=()=>{if(tutorialIndex===tutorialSteps.length-1)endTutorial();else showTutorialStep(tutorialIndex+1);};
  $('tutorialPrev').onclick=()=>showTutorialStep(tutorialIndex-1);
  $('tutorialSkip').onclick=endTutorial;
  addEventListener('resize',placeTutorial);
  document.addEventListener('keydown',e=>{
    if(!$('tutorial').open)return;
    if(e.key==='Escape'){e.preventDefault();endTutorial();}
    else if(e.key==='ArrowRight'||e.key==='Enter'){e.preventDefault();$('tutorialNext').click();}
    else if(e.key==='ArrowLeft'&&tutorialIndex>0){e.preventDefault();showTutorialStep(tutorialIndex-1);}
  },true);
  function soundState(){for(const b of [$('audioBtn'),$('hudAudio')]){b.innerHTML=icon(unmuted?'sound':'mute');b.title=b.ariaLabel=unmuted?'关闭音效':'开启音效';b.setAttribute('aria-pressed',String(unmuted));}}
  $('audioBtn').onclick=$('hudAudio').onclick=()=>{unmuted=!unmuted;try{localStorage.setItem('last-cut.sound',unmuted?'on':'off');}catch{}soundState();beep();};
  document.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='q'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!$('modal').open&&!$('tutorial').open&&!e.target.closest('input,textarea,[contenteditable=true]')){e.preventDefault();toggle();}});
  World.init({onDoor:neighbor,onSpot:spot,onPhone:()=>World.setPhone(true),onChange:worldChanges});loadSensitivity();Game.subscribe(refresh);World.setTime(Math.min(1,state.dayActions/14),true);soundState();
  try{if(localStorage.getItem(TUTORIAL_KEY)!=='done')setTimeout(startTutorial,700);}catch{}
})();

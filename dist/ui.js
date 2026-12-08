(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const items = [
    ['hand','黄金手指','每刀收益 +1'],
    ['friend','热心好友','自动收益 +1 / 秒'],
    ['group','亲友互助群','自动收益 +6 / 秒'],
    ['bot','砍价机器人','全部收益 +25%']
  ];
  const headlines = ['只差最后一位好友！','金币凑齐了，还差几颗钻石！','只差 0.001%，等待提现审核！'];
  const tags = {system:'系统',round:'开局',stage:'进度',buy:'升级',invite:'助力',claim:'到账',offline:'离线',diamond:'钻石'};
  let current, previous, toastTimer, hitTimer, flashTimer, audio;
  let unmuted = false;
  try { unmuted = localStorage.getItem('last-cut.sound') === 'on'; } catch {}
  const decimal = n => Number(n.toFixed(2)).toLocaleString('zh-CN');
  const two = n => String(n).padStart(2,'0');
  const units = s => ['助力点 ' + Math.floor(s.stageProgress) + ' / 60','钻石 ' + Math.min(6,Math.floor(s.stageProgress / 60)) + ' / 6','审核进度 ' + Math.floor(s.stageProgress / s.stageGoal * 100) + '%'][s.stage];
  function sound(type) {
    if (!unmuted) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      const notes = {cut:[450,640],buy:[580,780,960],win:[420,530,640,840],toggle:[660]};
      (notes[type] || notes.cut).forEach((frequency,i) => {
        const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime + i * .052;
        osc.type = 'square'; osc.frequency.value = frequency;
        gain.gain.setValueAtTime(.025,t);gain.gain.exponentialRampToValueAtTime(.001,t+.064);
        osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+.07);
      });
    } catch {}
  }
  function showToast(message) {
    byId('toast').textContent = message; byId('toast').classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => byId('toast').classList.remove('on'),2250);
  }
  function modal(title) {
    byId('dialogTitle').textContent = title;
    const body = byId('dialogBody');body.replaceChildren();
    if (!byId('modal').open) byId('modal').showModal();
    return body;
  }
  function guide() {
    const body = modal('玩法说明');
    body.innerHTML = '<p class="guideitem"><b>先砍一刀</b>点金色按钮、红包或按空格。每刀都会推进提现进度，并赚取人情币。</p><p class="guideitem"><b>找个帮手</b>人情币可以升级手指，也可以雇好友自动砍。点「好友助力」转动转盘，看看这次是谁来捧场。</p><p class="guideitem"><b>把最后一点砍完</b>第一关攒满 60 助力点，第二关每 60 点换一颗钻石，集齐 6 颗进入审核。审核满 1,400 点，即可领取 100 元虚拟红包。</p><div class="ruletrack"></div><p class="guideitem">下一轮重新攒币和购买道具，永久效率增加 25%。本机保存进度，离线自动收益最多累计 4 小时。</p>';
    body.querySelector('.ruletrack').textContent = '当前 · ' + current.stageName + '　' + units(current);
  }
  function logRows(container,logs) {
    container.replaceChildren();
    for (const item of logs) {
      const row = document.createElement('div');row.className='logrow ' + (Object.hasOwn(tags,item.type) ? item.type : '');
      const date = new Date(item.time), time = document.createElement('time');
      time.textContent=two(date.getHours()) + ':' + two(date.getMinutes());
      const tag = document.createElement('span');tag.className='tag';tag.textContent='[' + (tags[item.type] || '动态') + ']';
      const message = document.createElement('span');message.textContent=item.text;row.append(time,tag,message);container.append(row);
    }
  }
  function stageFlash(s) {
    document.querySelector('.stageflash')?.remove();clearTimeout(flashTimer);
    const flash=document.createElement('div');flash.className='stageflash';
    const line=document.createElement('small'),title=document.createElement('b'),detail=document.createElement('span');
    line.textContent=s.ready?'STAGE CLEAR':'STAGE 0'+(s.stage+1);title.textContent=s.ready?'审核通过！':s.stageName;
    detail.textContent=s.ready?'百元游戏红包可以领取了':[ '', '每 60 助力点换 1 钻，集齐 6 钻', '再攒 1,400 点，红包就能到账'][s.stage];
    flash.append(line,title,detail);byId('arena').append(flash);flashTimer=setTimeout(()=>flash.remove(),1900);
  }
  function effect(amount) {
    const hero=byId('hero');hero.classList.remove('hit');void hero.offsetWidth;hero.classList.add('hit');
    clearTimeout(hitTimer);hitTimer=setTimeout(()=>hero.classList.remove('hit'),160);
    const f=document.createElement('span');f.className='float';f.textContent='+'+decimal(amount);f.style.left=(48+Math.random()*12)+'%';
    byId('arena').append(f);setTimeout(()=>f.remove(),720);
  }
  function primary() {
    if (current.paid) { const r=Game.newRound();if(r.ok){sound('win');showToast(r.text);}return; }
    if (current.ready) {
      if (Game.claim().ok) {
        sound('win');const b=modal('红包到账！');
        b.innerHTML='<div class="payout"><img src="assets/envelope.png" alt=""><strong>¥100</strong><span>本轮虚拟红包已领取</span></div><p class="ruletrack"></p><button class="primary replay">开启下一轮</button>';
        b.querySelector('.ruletrack').textContent='累计已领 '+current.totalPaid+' 元。下一轮道具归零，永久倍率提升到 ×'+decimal(current.multiplier+.25)+'。';
        b.querySelector('.replay').onclick=()=>{byId('modal').close();primary();};
      }return;
    }
    const r=Game.cut();if(r.ok){sound('cut');effect(r.amount);}
  }
  for(const [id,name,desc] of items){
    const el=document.createElement('article');el.className='ware '+id;
    el.innerHTML='<div class="itemicon"><img src="assets/'+id+'.png" alt=""></div><div class="wareinfo"><div class="warename"><h3>'+name+'</h3><span class="level"></span></div><div class="desc">'+desc+'</div></div><button class="price"><img src="assets/coin.png" alt=""><span></span></button>';
    el.id='ware-'+id;el.querySelector('button').onclick=()=>{const result=Game.buy(id);showToast(result.ok?name+'已升级到 Lv.'+Game.getState().upgrades[id].level:result.text);if(result.ok)sound('buy');};
    byId('wares').append(el);
  }
  function render(s) {
    current=s;
    const over=s.ready || s.paid;
    byId('round').textContent='ROUND '+two(s.round);
    byId('stagetag').textContent='STAGE 0'+(s.stage+1)+' / 03';
    byId('statusLine').textContent=s.paid?'百元红包已到账！':s.ready?'审核通过，可以提现！':headlines[s.stage];
    byId('stageDetail').textContent=over?'挑战完成':units(s);
    byId('arena').dataset.stage=s.stage;
    const places=s.stage===2?6:3;
    const pct=over?'100':(Math.floor(s.percent * 10**places)/10**places).toFixed(places);
    byId('percent').textContent=pct+'%';byId('bar').style.width=s.percent+'%';byId('bar').parentElement.setAttribute('aria-valuenow',pct);
    byId('coins').textContent=Math.floor(s.coins).toLocaleString('zh-CN');byId('clicks').textContent=s.clicks;
    byId('auto').innerHTML=decimal(s.autoRate)+'<span>/s</span>';byId('multi').innerHTML=decimal(s.multiplier)+'<span>×</span>';
    byId('shopHint').textContent='每砍一刀，赚 '+decimal(s.clickPower)+' 枚人情币';
    byId('invite').disabled=over||s.inviteCooldown>0;byId('inviteLabel').textContent=s.inviteCooldown&&!over?'助力 '+s.inviteCooldown+'s':'好友助力';
    byId('cutLabel').textContent=s.paid?'开启下一轮':s.ready?'领取红包':'砍一刀！';
    byId('saveText').textContent=s.storageOK?'本地自动存档':'存档不可用 · 本轮可继续';
    for(const [id,name] of items){const el=byId('ware-'+id),u=s.upgrades[id],button=el.querySelector('button');
      el.querySelector('.level').textContent='LV.'+u.level;button.querySelector('span').textContent=u.cost;
      button.classList.toggle('afford',u.affordable);button.disabled=over;button.setAttribute('aria-label','升级'+name+'，需要'+u.cost+'人情币');
      button.title=over?'本轮已结束':u.affordable?'购买升级':'还差 '+Math.ceil(u.cost-s.coins)+' 枚人情币';
    }
    if(!previous || previous.log[0]?.text!==s.log[0]?.text || previous.log[0]?.time!==s.log[0]?.time){logRows(byId('logs'),s.log.slice(0,2));}
    if(previous&&s.round===previous.round&&((s.stage!==previous.stage)||(!previous.ready&&s.ready)))stageFlash(s);
    previous=s;
  }
  byId('cut').onclick=primary;byId('arena').onclick=primary;
  byId('invite').onclick=()=>HelpWheel.open();
  byId('guide').onclick=guide;byId('closeModal').onclick=()=>byId('modal').close();
  byId('logmore').onclick=()=>logRows(modal('活动日志 · 最近 32 条'),current.log);
  function updateSound(){const text=unmuted?'关闭音效':'开启音效';byId('soundIcon').setAttribute('href',unmuted?'#sound':'#mute');byId('soundBtn').title=text;byId('soundBtn').setAttribute('aria-label',text);byId('soundBtn').setAttribute('aria-pressed',String(unmuted));}
  byId('soundBtn').onclick=()=>{unmuted=!unmuted;updateSound();try{localStorage.setItem('last-cut.sound',unmuted?'on':'off');}catch{}sound('toggle');};
  document.addEventListener('keydown',e=>{if(e.code==='Space'&&!document.querySelector('dialog[open]')&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&(!e.target.closest('button,input,textarea,a')||e.target===byId('cut'))){e.preventDefault();if(!e.repeat)primary();}});
  updateSound();Game.subscribe(render);
})();

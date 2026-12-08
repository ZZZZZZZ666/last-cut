(() => {
  'use strict';

  // Keep the original arcade save intact. The two versions use different economies.
  const KEY = 'last-cut.scenario.v2';
  const REWARD = 10000;
  const CAP = 3;
  const REFILL = 20000;
  const GOAL = 220;
  const FINAL_GATE = 210;
  const PHASES = ['新人福利', '好友助力', '冲刺提现', '最后一步'];
  // Integer effort maps to millionths of a percentage point. A fresh draw gives 24, 20, then 16 points.
  const CURVE = [[0,0], [10,24000000], [20,44000000], [30,60000000],
    [50,76000000], [80,92000000], [105,98000000], [120,99000000],
    [145,99900000], [175,99990000], [FINAL_GATE,99999000], [GOAL,100000000]];
  const GROUPS = [
    {id:'family', name:'相亲相爱一家人', power:6},
    {id:'work', name:'打工人互助群', power:8},
    {id:'game', name:'周末开黑群', power:7}
  ];
  const CONTACTS = [
    {id:'qiao', name:'小乔', power:17}, {id:'lin', name:'阿林', power:18}, {id:'xu', name:'老徐', power:19}
  ];
  const NEIGHBORS = [
    {id:'aunt', name:'王阿姨', power:5}, {id:'chen', name:'小陈', power:6}, {id:'zhou', name:'周叔', power:7}
  ];
  const PRODUCTS = [
    {id:'tea', name:'冰红茶', price:690, item:'ticket'},
    {id:'tissue', name:'抽纸', price:990, item:'boost'},
    {id:'cookies', name:'曲奇饼', price:1290, item:'gift'}
  ];
  const ITEMS = {ticket:'加抽券', boost:'翻倍卡', gift:'拜访伴手礼'};
  const DRAW_LABELS = {wheel:['福袋','金元宝','好彩头','幸运星'], card:['红桃','梅花','方片','黑桃']};
  const DRAW_POWER = {wheel:[7,9,11,13], card:[6,8,12,15]};
  const listeners = new Set();
  let storageOK = true, seen = null;

  function fresh(round, now) {
    return {
      version:2, round, day:1, dayActions:0, wallet:20000, cashbackTotal:0, orders:0, effort:0,
      paid:false, spins:CAP, nextSpinAt:0, draws:0, actions:0, groups:[], contacts:[], neighbors:[],
      inventory:{ticket:0, boost:0, gift:0}, boostArmed:false, giftArmed:false,
      log:[{type:'system', time:now, text:'百元红包活动开始，3 次免费抽奖已放进手机。'}]
    };
  }

  let state = fresh(1, Date.now());
  const nonnegative = n => Number.isSafeInteger(n) && n >= 0;
  function valid(s) {
    if (!s || s.version !== 2) return false;
    const counters = ['round','day','dayActions','wallet','cashbackTotal','orders','effort','spins','nextSpinAt','draws','actions'];
    if (!counters.every(k => nonnegative(s[k])) || !s.round || !s.day || s.effort > GOAL || s.spins > CAP) return false;
    if (typeof s.paid !== 'boolean' || (s.paid && s.effort !== GOAL) ||
        typeof s.boostArmed !== 'boolean' || typeof s.giftArmed !== 'boolean') return false;
    return s.inventory && Object.keys(ITEMS).every(id => nonnegative(s.inventory[id])) &&
      ['groups','contacts','neighbors'].every(k => Array.isArray(s[k]) && s[k].every(id => typeof id === 'string')) &&
      Array.isArray(s.log) && s.log.every(r => r && nonnegative(r.time) && typeof r.type === 'string' && typeof r.text === 'string');
  }

  function refresh() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw && raw !== seen) {
        const s = JSON.parse(raw);
        if (valid(s)) state = s;
      }
      seen = raw;
    } catch { storageOK = false; }
  }

  function save() {
    try {
      const raw = JSON.stringify(state);
      localStorage.setItem(KEY, raw);
      seen = raw;
      storageOK = true;
    } catch { storageOK = false; }
  }

  function note(type, text, now) {
    state.log.unshift({type, text, time:now});
    if (state.log.length > 120) state.log.length = 120;
  }

  function progressUnits(effort) {
    for (let i = 1; i < CURVE.length; i++) {
      const [end, high] = CURVE[i];
      if (effort <= end) {
        const [start, low] = CURVE[i-1];
        return low + Math.round((high - low) * (effort - start) / (end - start));
      }
    }
    return 100000000;
  }

  function phase() {
    if (state.effort >= FINAL_GATE) return 3;
    if (state.effort >= 120) return 2;
    return state.effort >= 30 ? 1 : 0;
  }

  function recharge(now) {
    if (!state.nextSpinAt || now < state.nextSpinAt) return;
    const gained = Math.floor((now - state.nextSpinAt) / REFILL) + 1;
    state.spins = Math.min(CAP, state.spins + gained);
    state.nextSpinAt = state.spins === CAP ? 0 : state.nextSpinAt + gained * REFILL;
  }

  function targets(options, used, open) {
    return options.map(({id,name}) => ({id, name, used:used.includes(id), available:open && !used.includes(id)}));
  }

  function snapshot(now) {
    const open = state.effort < GOAL;
    const step = phase();
    return {
      wallet:state.wallet, cashbackTotal:state.cashbackTotal, reward:REWARD, rewardTotal:(state.round-1+Number(state.paid))*REWARD,
      progress:progressUnits(state.effort)/1e6, phase:step, phaseName:PHASES[step], ready:!open && !state.paid, paid:state.paid,
      round:state.round, day:state.day, spins:state.spins, nextSpinAt:state.nextSpinAt,
      spinWait:Math.max(0, Math.ceil((state.nextSpinAt-now)/1000)), canNextDay:open && state.dayActions > 0,
      actions:state.actions, orders:state.orders, draws:state.draws, inventory:{...state.inventory},
      boostArmed:state.boostArmed, giftArmed:state.giftArmed, groups:targets(GROUPS,state.groups,open),
      contacts:targets(CONTACTS,state.contacts,open), neighbors:targets(NEIGHBORS,state.neighbors,open),
      products:PRODUCTS.map(p => ({...p})), log:state.log.map(r => ({...r})), storageOK
    };
  }

  function getState() {
    const now = Date.now();
    refresh();
    recharge(now);
    return snapshot(now);
  }

  const fail = text => ({ok:false, delta:0, text});
  function act(fn, requireOpen = true) {
    const now = Date.now();
    refresh();
    recharge(now);
    if (requireOpen && state.effort >= GOAL) return fail(state.paid ? '本轮红包已领取。' : '红包已达标，可以领取了。');
    const result = fn(now);
    if (result.ok) {
      save();
      const view = snapshot(now);
      listeners.forEach(fn => fn(view));
    }
    return result;
  }

  function success(type, text, now, extra = {}) {
    note(type, text, now);
    return {ok:true, text, delta:0, ...extra};
  }

  function advance(type, story, power, now, extra = {}) {
    const before = progressUnits(state.effort);
    if (type === 'visit' && state.giftArmed) {
      power += 8;
      story += '，伴手礼换来额外助力';
      state.giftArmed = false;
    }
    if (state.boostArmed) {
      power *= 2;
      state.boostArmed = false;
      story += '，翻倍卡生效';
    }
    // Always let the player see the advertised final 0.001% before the payout.
    state.effort = Math.min(state.effort < FINAL_GATE ? FINAL_GATE : GOAL, state.effort + power);
    state.actions++;
    state.dayActions++;
    const after = progressUnits(state.effort);
    const delta = (after-before)/1e6;
    const result = success(type, story + '，进度 +' + delta + '%。', now, {delta, progress:after/1e6, ...extra});
    if (state.effort === GOAL) note('goal', '最后一点凑齐，100 元游戏红包等待领取。', now);
    return result;
  }

  function draw(kind) {
    return act(now => {
      if (!Object.hasOwn(DRAW_LABELS, kind)) return fail('请选择转盘或抽卡。');
      if (!state.spins) return fail('今日抽奖次数暂时用完，稍等补充或使用加抽券。');
      state.spins--;
      if (!state.nextSpinAt) state.nextSpinAt = now + REFILL;
      const slot = Math.floor(Math.random()*4);
      const label = DRAW_LABELS[kind][slot];
      const power = state.draws < 3 ? 10 : DRAW_POWER[kind][slot];
      state.draws++;
      return advance(kind, (kind === 'wheel' ? '转盘转到' : '抽到') + '「' + label + '」', power, now, {slot, label});
    });
  }

  function social(field, options, type, id, verb) {
    return act(now => {
      const who = options.find(t => t.id === id);
      if (!who) return fail('没有找到这位助力对象。');
      if (state[field].includes(id)) return fail(type === 'visit' ? '这位邻居今天已经帮过忙了。' : '这位联系人本轮已经助力过了。');
      state[field].push(id);
      return advance(type, verb + '「' + who.name + '」成功', who.power, now);
    });
  }

  function buy(id) {
    return act(now => {
      const p = PRODUCTS.find(item => item.id === id);
      if (!p) return fail('商店里没有这件商品。');
      if (state.wallet < p.price) return fail('银行卡余额不足。');
      const cashback = 200 + Math.floor(Math.random()*101);
      state.wallet += cashback - p.price;
      state.cashbackTotal += cashback;
      state.inventory[p.item]++;
      state.orders++;
      state.dayActions++;
      const text = '购买' + p.name + ' ¥' + (p.price/100).toFixed(2) + '，返现 ¥' + (cashback/100).toFixed(2) + '，得到' + ITEMS[p.item] + '。';
      return success('buy', text, now, {amount:p.price, cashback, item:p.item});
    });
  }

  function use(item) {
    return act(now => {
      if (!Object.hasOwn(ITEMS,item) || !state.inventory[item]) return fail('背包中没有这件道具。');
      if (item === 'ticket') {
        if (state.spins === CAP) return fail('抽奖次数已满，先抽一次再用券吧。');
        state.spins++;
        if (state.spins === CAP) state.nextSpinAt = 0;
      } else {
        const key = item === 'boost' ? 'boostArmed' : 'giftArmed';
        if (state[key]) return fail('已有同类道具待使用。');
        state[key] = true;
      }
      state.inventory[item]--;
      state.dayActions++;
      const effect = {ticket:'增加 1 次抽奖机会', boost:'下一次助力翻倍', gift:'下次拜访邻居获得额外助力'};
      return success('item', '使用' + ITEMS[item] + '，' + effect[item] + '。', now);
    });
  }

  function nextDay() {
    return act(now => {
      if (!state.dayActions) return fail('今天还没开始活动。');
      state.day++;
      state.dayActions = 0;
      state.neighbors = [];
      state.spins = CAP;
      state.nextSpinAt = 0;
      return success('day', '来到第 ' + state.day + ' 天，邻居可以再次拜访，抽奖次数补满。', now);
    });
  }

  function claim() {
    return act(now => {
      if (state.paid) return fail('这笔游戏红包已经到账。');
      if (state.effort !== GOAL) return fail('进度达到 100% 后即可领取。');
      state.wallet += REWARD;
      state.paid = true;
      return success('claim', '100 元游戏红包到账。', now, {amount:REWARD});
    }, false);
  }

  function newRound() {
    return act(now => {
      if (!state.paid) return fail('请先完成并领取本轮红包。');
      const next = fresh(state.round+1, now);
      for (const key of ['wallet','cashbackTotal','orders','inventory','boostArmed','giftArmed','log']) next[key] = state[key];
      state = next;
      return success('round', '第 ' + state.round + ' 轮红包活动开始，银行卡与背包已保留。', now);
    }, false);
  }

  refresh();
  if (!seen) save();
  function update() {
    const view = getState();
    listeners.forEach(fn => fn(view));
  }
  window.addEventListener('storage', e => { if (e.key === KEY) update(); });
  window.addEventListener('pageshow', update);
  window.setInterval(update, 1000);
  window.Game = Object.freeze({
    getState, subscribe(fn) { listeners.add(fn); fn(getState()); return () => listeners.delete(fn); },
    draw, share:id => social('groups',GROUPS,'share',id,'转发到'),
    invite:id => social('contacts',CONTACTS,'invite',id,'邀请新客'),
    visit:id => social('neighbors',NEIGHBORS,'visit',id,'上门拜访'), buy, use, nextDay, claim, newRound
  });
})();

(() => {
  'use strict';

  // Keep the original arcade save intact. The two versions use different economies.
  const KEY = 'last-cut.scenario.v2';
  const REWARD = 10000;
  const CAP = 3;
  const REFILL = 20000;
  const SCALE = 1000;
  const GOAL = 220 * SCALE;
  const FINAL_GATE = 210 * SCALE;
  const PHASES = ['新人福利', '好友助力', '冲刺提现', '最后一步'];
  // Integer effort maps to millionths of a percentage point. A fresh draw gives 14, 12, then 10 points;
  // the gain per effort keeps shrinking so every later step is a little slower than the one before.
  const CURVE = [[0,0], [10,14000000], [20,26000000], [30,36000000],
    [50,51000000], [80,72500000], [105,89500000], [120,99000000],
    [145,99900000], [175,99990000], [210,99999000], [220,100000000]].map(([effort, pct]) => [effort * SCALE, pct]);
  const GROUPS = [
    {id:'family', name:'相亲相爱一家人', power:6, chance:92},
    {id:'work', name:'打工人互助群', power:8, chance:48},
    {id:'game', name:'周末开黑群', power:7, chance:74}
  ];
  const CONTACTS = [
    {id:'qiao', name:'小乔', power:17, chance:84}, {id:'lin', name:'阿林', power:18, chance:65},
    {id:'xu', name:'老徐', power:19, chance:39}
  ];
  const NEIGHBORS = [
    {id:'aunt', name:'王阿姨', power:5, initial:6, direct:100, chat:100, gift:100},
    {id:'chen', name:'小陈', power:6, initial:1, direct:35, chat:76, gift:67},
    {id:'zhou', name:'周叔', power:7, initial:0, direct:18, chat:42, gift:87}
  ];
  const PRODUCTS = [
    {id:'tea', name:'冰红茶', price:690, item:'ticket'},
    {id:'tissue', name:'抽纸', price:990, item:'boost'},
    {id:'cookies', name:'曲奇饼', price:1290, item:'gift'}
  ];
  const ITEMS = {ticket:'加抽券', boost:'翻倍卡', gift:'拜访伴手礼'};
  const MAX_ORDER = 99;
  // Permanent upgrades survive every new round: the incremental loop of the game.
  const UPGRADES = [
    {id:'spin', name:'大号福袋', desc:'抽奖次数上限 +1', max:3, costs:[3000,6000,12000]},
    {id:'refill', name:'加速补签', desc:'抽奖恢复间隔 -4 秒', max:3, costs:[2500,5000,10000]},
    {id:'network', name:'群聊人脉', desc:'转发与邀新的回应率 +8%', max:4, costs:[2000,4000,8000,16000]},
    {id:'charm', name:'好人缘', desc:'邻居愿意帮忙的机会 +6%', max:4, costs:[2000,4000,8000,16000]},
    {id:'power', name:'金牌话术', desc:'每次助力的力度 +10%', max:5, costs:[5000,10000,20000,40000,80000]},
    {id:'cashback', name:'返现达人', desc:'每单返现 +¥1.00', max:5, costs:[1500,3000,6000,12000,24000]},
    {id:'errand', name:'跑腿熟手', desc:'跑腿报酬 +¥3.00，每天多跑 1 趟', max:3, costs:[2500,6000,14000]},
    {id:'stake', name:'便利店入股', desc:'每过一天，分红 +¥4.00', max:5, costs:[8000,16000,32000,64000,128000]}
  ];
  const QUESTS = [
    {id:'draw', text:'抽奖 3 次', goal:3, cash:500},
    {id:'visit', text:'拜访 2 次邻居', goal:2, item:'ticket'},
    {id:'buy', text:'下单 1 件商品', goal:1, cash:400},
    {id:'social', text:'转发或邀新 2 次', goal:2, item:'boost'},
    {id:'errand', text:'帮便利店跑腿 2 趟', goal:2, cash:600},
    {id:'gift', text:'送出 1 份伴手礼', goal:1, cash:500}
  ];
  const STATS = ['draw','visit','buy','social','errand','gift'];
  const ERRANDS = ['给 2 栋的刘奶奶送一袋大米','把一箱矿泉水搬到 5 楼','帮快递站把漏取的包裹送上门','给对面理发店送两箱纸巾','替李老板去批发市场取一箱酱油','给小区门卫室送一桶桶装水'];
  const DRAW_LABELS = {wheel:['福袋','金元宝','好彩头','幸运星'], card:['红桃','梅花','方片','黑桃']};
  const DRAW_POWER = {wheel:[7,9,11,13], card:[6,8,12,15]};
  const listeners = new Set();
  let storageOK = true, seen = null, migrated = false;

  const zeroes = keys => Object.fromEntries(keys.map(k => [k, 0]));
  function makeQuests() {
    const pool = QUESTS.map(q => q.id);
    const picked = [];
    while (picked.length < 3) picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return picked.map(id => ({id, claimed:false}));
  }

  function fresh(round, now) {
    return {
      version:5, upgrades:zeroes(UPGRADES.map(u => u.id)), errands:0, stats:zeroes(STATS), quests:makeQuests(), round, day:1, dayActions:0, wallet:20000, cashbackTotal:0, orders:0, effort:0,
      paid:false, spins:CAP, nextSpinAt:0, draws:0, actions:0, groups:[], contacts:[], neighbors:[],
      inventory:{ticket:0, boost:0, gift:0}, boostArmed:false, giftArmed:false,
      failedGroups:[], failedContacts:[], familiarity:Object.fromEntries(NEIGHBORS.map(n => [n.id,n.initial])), outcomes:{}, returnVisits:{},
      log:[{type:'system', time:now, text:'百元红包活动开始，3 次免费抽奖已放进手机。'}]
    };
  }

  let state = fresh(1, Date.now());
  const nonnegative = n => Number.isSafeInteger(n) && n >= 0;
  const lvl = (id, s = state) => s.upgrades?.[id] || 0;
  const spinCap = (s = state) => CAP + lvl('spin', s);
  const refillMs = () => REFILL - 4000 * lvl('refill');
  const errandCap = () => 3 + lvl('errand');
  function valid(s) {
    if (!s || s.version !== 5) return false;
    if (!s.upgrades || !UPGRADES.every(u => nonnegative(s.upgrades[u.id]) && s.upgrades[u.id] <= u.max)) return false;
    if (!nonnegative(s.errands) || !s.stats || !STATS.every(k => nonnegative(s.stats[k]))) return false;
    if (!Array.isArray(s.quests) || !s.quests.every(q => q && QUESTS.some(d => d.id === q.id) && typeof q.claimed === 'boolean')) return false;
    const counters = ['round','day','dayActions','wallet','cashbackTotal','orders','effort','spins','nextSpinAt','draws','actions'];
    if (!counters.every(k => nonnegative(s[k])) || !s.round || !s.day || s.effort > GOAL || s.spins > spinCap(s)) return false;
    if (typeof s.paid !== 'boolean' || (s.paid && s.effort !== GOAL) ||
        typeof s.boostArmed !== 'boolean' || typeof s.giftArmed !== 'boolean') return false;
    return s.inventory && Object.keys(ITEMS).every(id => nonnegative(s.inventory[id])) &&
      ['groups','contacts','neighbors','failedGroups','failedContacts'].every(k => Array.isArray(s[k]) && s[k].every(id => typeof id === 'string')) &&
      s.familiarity && NEIGHBORS.every(n => nonnegative(s.familiarity[n.id])) &&
      s.outcomes && Object.values(s.outcomes).every(v => ['helped','declined','requestedGift'].includes(v)) &&
      s.returnVisits && typeof s.returnVisits === 'object' && Object.entries(s.returnVisits).every(([id, first]) =>
        s.neighbors.includes(id) && ['helped','declined','requestedGift'].includes(first)) &&
      Array.isArray(s.log) && s.log.every(r => r && nonnegative(r.time) && typeof r.type === 'string' && typeof r.text === 'string');
  }

  function refresh() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw && raw !== seen) {
        const s = JSON.parse(raw);
        if (s?.version === 2 && nonnegative(s.effort) && Array.isArray(s.neighbors)) {
          // Previous versions counted whole effort and every completed visit succeeded.
          s.version = 3;
          s.effort *= SCALE;
          s.familiarity = Object.fromEntries(NEIGHBORS.map(n => [n.id, n.initial + Number(s.neighbors.includes(n.id))]));
          s.outcomes = Object.fromEntries(s.neighbors.map(id => [id, 'helped']));
          s.failedGroups = [];
          s.failedContacts = [];
        }
        if (s?.version === 3 && Array.isArray(s.neighbors) && Array.isArray(s.log)) {
          s.version = 4;
          s.returnVisits = {};
          // In V3 only a promised gift allowed two visits. Recover fulfilled promises
          // from today's log; an ordinary first visit still has its new return available.
          const visits = new Set();
          for (const row of s.log) {
            if (row?.type === 'day' || row?.type === 'round') break;
            if (row?.type !== 'visit' || typeof row.text !== 'string') continue;
            const who = NEIGHBORS.find(n => row.text.startsWith(n.name + '：') || row.text.startsWith('上门拜访「' + n.name + '」'));
            if (!who || !s.neighbors.includes(who.id)) continue;
            if (visits.has(who.id)) s.returnVisits[who.id] = 'requestedGift';
            visits.add(who.id);
          }
        }
        if (s?.version === 4) {
          migrated = true;
          s.version = 5;
          s.upgrades = zeroes(UPGRADES.map(u => u.id));
          s.errands = 0;
          s.stats = zeroes(STATS);
          s.quests = makeQuests();
        }
        if (valid(s)) state = s;
        else migrated = false;
      }
      seen = raw;
      if (migrated) { migrated = false; save(); }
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
        const value = low + Math.round((high - low) * (effort - start) / (end - start));
        return effort < end ? Math.min(value, high - 1) : high;
      }
    }
    return 100000000;
  }

  function phase() {
    if (state.effort >= FINAL_GATE) return 3;
    if (state.effort >= 120 * SCALE) return 2;
    return state.effort >= 30 * SCALE ? 1 : 0;
  }

  function recharge(now) {
    if (!state.nextSpinAt || now < state.nextSpinAt) return;
    const gained = Math.floor((now - state.nextSpinAt) / refillMs()) + 1;
    state.spins = Math.min(spinCap(), state.spins + gained);
    state.nextSpinAt = state.spins >= spinCap() ? 0 : state.nextSpinAt + gained * refillMs();
  }

  function targets(options, used, failed, open) {
    return options.map(({id,name,chance}) => ({
      id, name, chance:Math.min(98, chance + 8 * lvl('network')), used:used.includes(id), attempted:failed.includes(id), available:open && !used.includes(id) && !failed.includes(id)
    }));
  }

  function neighbor(who, open) {
    const level = state.familiarity[who.id];
    const referred = who.id !== 'aunt' && state.neighbors.includes('aunt') &&
      (state.outcomes.aunt === 'helped' || state.returnVisits.aunt === 'helped');
    const bonus = (level - who.initial) * 6 + (referred ? 20 : 0) + 6 * lvl('charm');
    const chances = {};
    for (const approach of ['direct','chat','gift']) chances[approach] = Math.min(100, who[approach] + bonus);
    const used = state.neighbors.includes(who.id);
    const giftReturnUsed = Object.hasOwn(state.returnVisits, who.id);
    const firstOutcome = used ? state.returnVisits[who.id] || state.outcomes[who.id] : null;
    const pendingGift = !giftReturnUsed && firstOutcome === 'requestedGift';
    const giftReturnAvailable = open && used && !giftReturnUsed;
    const historyBonus = firstOutcome === 'helped' ? 6 : firstOutcome === 'declined' ? -8 : 0;
    const giftReturnChance = pendingGift ? 100 : Math.min(95, who.gift - 15 + bonus + historyBonus);
    if (used) chances.gift = giftReturnChance;
    return {id:who.id, name:who.name, used, pendingGift, giftReturnAvailable, giftReturnUsed, giftReturnChance, firstOutcome,
      available:open && (!used || giftReturnAvailable), referred, chances,
      familiarityLabel:level >= 6 ? '老熟人' : level >= 3 ? '熟人' : level >= 1 ? '点头之交' : '初识',
      lastOutcome:state.outcomes[who.id] || null};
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
      boostArmed:state.boostArmed, giftArmed:state.giftArmed, groups:targets(GROUPS,state.groups,state.failedGroups,open),
      contacts:targets(CONTACTS,state.contacts,state.failedContacts,open), neighbors:NEIGHBORS.map(who => neighbor(who,open)),
      products:PRODUCTS.map(p => ({...p})), log:state.log.map(r => ({...r})), storageOK,
      spinCap:spinCap(), refillSec:refillMs() / 1000, dayActions:state.dayActions,
      cashbackRange:[200 + 100 * lvl('cashback'), 300 + 100 * lvl('cashback')],
      errandsLeft:Math.max(0, errandCap() - state.errands), errandCap:errandCap(), errandPay:[800 + 300 * lvl('errand'), 1000 + 300 * lvl('errand')],
      stakeIncome:400 * lvl('stake'), powerBonus:10 * lvl('power'),
      upgrades:UPGRADES.map(u => ({id:u.id, name:u.name, desc:u.desc, max:u.max, level:lvl(u.id),
        cost:lvl(u.id) < u.max ? u.costs[lvl(u.id)] : null})),
      quests:state.quests.map((q, index) => {
        const d = QUESTS.find(v => v.id === q.id);
        return {index, id:q.id, text:d.text, goal:d.goal, progress:Math.min(d.goal, state.stats[q.id]), claimed:q.claimed,
          done:state.stats[q.id] >= d.goal, reward:d.cash ? '¥' + (d.cash / 100).toFixed(2) : ITEMS[d.item] + ' ×1'};
      })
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

  // Search in the same fixed-point units that are persisted. This also handles curve boundaries.
  function maxShareEffort(upper) {
    const target = progressUnits(state.effort) + 3000000;
    let lo = state.effort, hi = Math.min(GOAL, upper);
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (progressUnits(mid) <= target) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  function advance(type, story, power, now, extra = {}) {
    const before = progressUnits(state.effort);
    power *= 1 + 0.1 * lvl('power');
    if (state.boostArmed) {
      power *= 2;
      state.boostArmed = false;
      story += '，翻倍卡生效';
    }
    // Always let the player see the advertised final 0.001% before the payout.
    let target = state.effort + Math.round(power * SCALE);
    if (type === 'share') target = maxShareEffort(target);
    if (progressUnits(target) === before) target = Math.min(GOAL, state.effort + 10);
    state.effort = Math.min(state.effort < FINAL_GATE ? FINAL_GATE : GOAL, target);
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
      state.stats.draw++;
      if (!state.nextSpinAt) state.nextSpinAt = now + refillMs();
      const slot = Math.floor(Math.random()*4);
      const label = DRAW_LABELS[kind][slot];
      const power = state.draws < 3 ? 10 : DRAW_POWER[kind][slot];
      state.draws++;
      return advance(kind, (kind === 'wheel' ? '转盘转到' : '抽到') + '「' + label + '」', power, now, {slot, label});
    });
  }

  function noGain(type, who, reply, now, outcome = 'declined') {
    state.actions++;
    state.dayActions++;
    return success(type, who.name + '：' + reply, now, {
      outcome, reply, progress:progressUnits(state.effort)/1e6
    });
  }

  function social(field, options, failed, type, id, verb) {
    return act(now => {
      const who = options.find(t => t.id === id);
      if (!who) return fail('没有找到这位助力对象。');
      if (state[field].includes(id)) return fail('本轮已经从这里获得过助力。');
      if (state[failed].includes(id)) return fail('今天已经试过，明天再来。');
      state.stats.social++;
      if (Math.random() * 100 >= Math.min(98, who.chance + 8 * lvl('network'))) {
        state[failed].push(id);
        return noGain(type, who, type === 'share' ? '消息沉下去了，今天没人接单。' : '今天不太方便，下次再找我吧。', now);
      }
      state[field].push(id);
      let power = who.power;
      if (type === 'share') {
        const range = maxShareEffort(state.effort + who.power * SCALE) - state.effort;
        const minimum = Math.max(1, Math.ceil(range / 4));
        power = (minimum + Math.floor(Math.random() * (range - minimum + 1))) / SCALE;
      }
      return advance(type, verb + '「' + who.name + '」成功', power, now,
        {outcome:'helped', reply:type === 'share' ? '群里有人点开了你的链接。' : '已帮你注册，看看收到没有？'});
    });
  }

  function visit(id, approach = 'direct') {
    return act(now => {
      const who = NEIGHBORS.find(n => n.id === id);
      if (!who || !['direct','chat','gift'].includes(approach)) return fail('没有找到这位邻居或这种拜访方式。');
      const contact = neighbor(who, true);
      const gift = approach === 'gift';
      if (contact.used && !(gift && contact.giftReturnAvailable)) {
        return fail(contact.giftReturnUsed ? '今天的携礼回访已结束，明天再来。' :
          contact.pendingGift ? '对方正在等约好的曲奇。' : '今天已经开过口，还可以带曲奇回访一次。');
      }
      if (gift && !state.giftArmed && !state.inventory.gift) return fail('先买一份曲奇伴手礼，再来送礼。');
      if (gift) {
        if (state.giftArmed) state.giftArmed = false;
        else state.inventory.gift--;
        state.stats.gift++;
      }
      state.stats.visit++;
      if (contact.used) state.returnVisits[id] = contact.firstOutcome;
      else state.neighbors.push(id);
      const helped = contact.pendingGift || Math.random() * 100 < contact.chances[approach];
      const growth = approach === 'direct' ? Number(helped) : 2;
      state.familiarity[id] = Math.min(12, state.familiarity[id] + growth);
      state.outcomes[id] = helped ? 'helped' : 'declined';
      if (!helped) {
        if (!gift && who.id !== 'aunt' && Math.random() < 0.6) {
          state.outcomes[id] = 'requestedGift';
          const reply = id === 'chen' ? '我一会儿上夜班，能帮我带包曲奇垫垫肚子吗？你带来，我就点。' :
            '刚沏好茶，还缺口点心。今天给我捎包曲奇，回来我就帮你。';
          return noGain('visit', who, reply, now, 'requestedGift');
        }
        const reply = contact.used ? '谢谢你特意再跑一趟。曲奇我收下了，这次确实腾不出手。' :
          gift ? '曲奇我收下了，今天手头忙，改天再帮你。' :
          approach === 'chat' ? '聊得挺开心，今天先不点链接了。' : '咱们下次熟一点再说吧。';
        return noGain('visit', who, reply, now);
      }
      const replies = {
        aunt:'这还用说？我也跟小陈、周叔打声招呼。',
        chen:approach === 'chat' ? '说起上回那场球，我还记得！来，我点一下。' : '我帮你点上了，有空再聊。',
        zhou:gift ? '这曲奇我喜欢。链接拿来，我给你点。' : '街坊邻居的，我也帮你一把。'
      };
      const story = (contact.used ? '携礼回访「' : '上门拜访「') + who.name + '」' + (gift ? '，送出 1 份曲奇伴手礼' : '');
      const reply = contact.pendingGift ? '曲奇收到了，谢谢你跑这趟。说好了帮你，已经点上了！' :
        contact.used ? '还特意送来曲奇！这就翻开手机，帮你添个数。' : replies[id];
      return advance('visit', story, who.power + (gift ? 8 : 0), now, {outcome:'helped', reply});
    });
  }

  // Buys qty units in one order (1–99). Each unit earns its own random cashback and gift item.
  function buy(id, qty = 1) {
    return act(now => {
      const p = PRODUCTS.find(item => item.id === id);
      if (!p) return fail('商店里没有这件商品。');
      if (!Number.isInteger(qty) || qty < 1 || qty > MAX_ORDER) return fail('购买数量要在 1 到 ' + MAX_ORDER + ' 件之间。');
      const amount = p.price * qty;
      if (state.wallet < amount) return fail('银行卡余额不足。');
      let cashback = 0;
      for (let i = 0; i < qty; i++) cashback += 200 + 100 * lvl('cashback') + Math.floor(Math.random()*101);
      state.stats.buy += qty;
      state.wallet += cashback - amount;
      state.cashbackTotal += cashback;
      state.inventory[p.item] += qty;
      state.orders += qty;
      state.dayActions++;
      const count = qty > 1 ? ' ×' + qty : '';
      const text = '购买' + p.name + count + ' ¥' + (amount/100).toFixed(2) + '，返现 ¥' + (cashback/100).toFixed(2) + '，得到' + ITEMS[p.item] + count + '。';
      return success('buy', text, now, {amount, cashback, item:p.item, qty});
    });
  }

  function use(item) {
    return act(now => {
      if (!Object.hasOwn(ITEMS,item) || !state.inventory[item]) return fail('背包中没有这件道具。');
      if (item === 'ticket') {
        if (state.spins >= spinCap()) return fail('抽奖次数已满，先抽一次再用券吧。');
        state.spins++;
        if (state.spins >= spinCap()) state.nextSpinAt = 0;
      } else {
        const key = item === 'boost' ? 'boostArmed' : 'giftArmed';
        if (state[key]) return fail('已有同类道具待使用。');
        state[key] = true;
      }
      state.inventory[item]--;
      state.dayActions++;
      const effect = {ticket:'增加 1 次抽奖机会', boost:'下一次成功助力翻倍', gift:'已备在手上，拜访时选择送礼即可送出'};
      return success('item', '使用' + ITEMS[item] + '，' + effect[item] + '。', now);
    });
  }

  function nextDay() {
    return act(now => {
      if (!state.dayActions) return fail('今天还没开始活动。');
      state.day++;
      state.dayActions = 0;
      state.neighbors = [];
      state.returnVisits = {};
      for (const n of NEIGHBORS) {
        if (state.outcomes[n.id] === 'requestedGift') delete state.outcomes[n.id];
      }
      state.failedGroups = [];
      state.failedContacts = [];
      state.spins = spinCap();
      state.nextSpinAt = 0;
      state.errands = 0;
      state.stats = zeroes(STATS);
      state.quests = makeQuests();
      const dividend = 400 * lvl('stake');
      if (dividend) {
        state.wallet += dividend;
        note('dividend', '便利店分红 ¥' + (dividend / 100).toFixed(2) + ' 到账。', now);
      }
      return success('day', '来到第 ' + state.day + ' 天，邻居可以再次拜访，抽奖次数补满，公告栏贴出了新任务。', now, {dividend});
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
      for (const key of ['wallet','cashbackTotal','orders','inventory','boostArmed','giftArmed','familiarity','log','upgrades']) next[key] = state[key];
      next.spins = spinCap(next);
      state = next;
      return success('round', '第 ' + state.round + ' 轮红包活动开始，钱包、背包和街坊交情已保留。', now);
    }, false);
  }

  function errand() {
    return act(now => {
      if (state.errands >= errandCap()) return fail('今天的跑腿活儿都干完了，明天再来。');
      state.errands++;
      state.stats.errand++;
      state.dayActions++;
      const pay = 800 + 300 * lvl('errand') + Math.floor(Math.random() * 201);
      state.wallet += pay;
      const job = ERRANDS[Math.floor(Math.random() * ERRANDS.length)];
      let text = '跑腿：' + job + '，李老板付了 ¥' + (pay / 100).toFixed(2) + '。';
      let bonus = null;
      if (Math.random() < 0.25) {
        bonus = 'gift';
        state.inventory.gift++;
        text += '还顺手塞给你一包曲奇。';
      }
      return success('errand', text, now, {amount:pay, bonus, job});
    }, false);
  }

  function upgrade(id) {
    return act(now => {
      const u = UPGRADES.find(v => v.id === id);
      if (!u) return fail('没有这项升级。');
      const level = lvl(id);
      if (level >= u.max) return fail(u.name + '已经满级。');
      const cost = u.costs[level];
      if (state.wallet < cost) return fail('钱包余额不足，还差 ¥' + ((cost - state.wallet) / 100).toFixed(2) + '。');
      state.wallet -= cost;
      state.upgrades[id] = level + 1;
      if (id === 'spin') {
        state.spins = Math.min(spinCap(), state.spins + 1);
        if (state.spins >= spinCap()) state.nextSpinAt = 0;
      }
      return success('upgrade', '升级「' + u.name + '」到 Lv.' + (level + 1) + '：' + u.desc + '。', now, {cost});
    }, false);
  }

  function claimQuest(index) {
    return act(now => {
      const q = state.quests[index];
      if (!q) return fail('没有这项任务。');
      if (q.claimed) return fail('这项任务的奖励已经领过了。');
      const d = QUESTS.find(v => v.id === q.id);
      if (state.stats[q.id] < d.goal) return fail('任务还没完成：' + d.text + '。');
      q.claimed = true;
      if (d.cash) state.wallet += d.cash;
      else state.inventory[d.item]++;
      const reward = d.cash ? '¥' + (d.cash / 100).toFixed(2) : ITEMS[d.item] + ' ×1';
      return success('quest', '完成每日任务「' + d.text + '」，获得 ' + reward + '。', now, {amount:d.cash || 0});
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
    draw, share:id => social('groups',GROUPS,'failedGroups','share',id,'转发到'),
    invite:id => social('contacts',CONTACTS,'failedContacts','invite',id,'邀请新客'),
    visit, buy, use, nextDay, claim, newRound, errand, upgrade, claimQuest
  });
})();

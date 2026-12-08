(() => {
  'use strict';

  const KEY = 'last-cut.save.v1';
  const STAGES = [
    {name: '最后一位好友', goal: 60, start: 99, end: 99.9},
    {name: '金币换钻石', goal: 360, start: 99.9, end: 99.999},
    {name: '提现审核', goal: 1400, start: 99.999, end: 100}
  ];
  const SHOP = {
    hand: {name: '手动砍价', base: 8, growth: 1.65},
    friend: {name: '好友助力', base: 12, growth: 1.55},
    group: {name: '互助群', base: 55, growth: 1.6},
    bot: {name: '助砍程序', base: 120, growth: 1.75}
  };
  const HELP = [
    {name: '老朋友', weight: 40, base: 2},
    {name: '老同学', weight: 30, base: 5},
    {name: '互助群主', weight: 20, base: 9},
    {name: '平台新客', weight: 10, base: 18}
  ];
  const COOLDOWN = [25, 20, 15];
  const TOTAL = STAGES.reduce((sum, item) => sum + item.goal, 0);
  const OFFLINE_LIMIT = 4 * 3600 * 1000;
  const MAX_LOG = 32;
  let storageOK = true;
  let savedRaw = '';
  let lastWrite = 0;
  const listeners = new Set();

  function newState(round, now) {
    return {
      version: 1, round, paid: false, coins: 0, earned: 0, clicks: 0, invites: 0,
      nextInvite: 0, updated: now, levels: {hand: 0, friend: 0, group: 0, bot: 0},
      log: [{type: 'system', time: now, text: '新人红包已开，只差最后一位好友。'}]
    };
  }

  let state = newState(1, Date.now());

  function valid(save) {
    const count = n => Number.isSafeInteger(n) && n >= 0;
    const positive = n => Number.isFinite(n) && n >= 0;
    const last = save?.lastInvite;
    return save && (!last || (count(last.slot) && last.slot < HELP.length && positive(last.amount) && positive(last.multiple))) &&
      save.version === 1 && count(save.round) && save.round >= 1 &&
      typeof save.paid === 'boolean' && positive(save.earned) && save.earned <= TOTAL &&
      (!save.paid || save.earned === TOTAL) && positive(save.coins) && save.coins <= TOTAL &&
      count(save.clicks) && count(save.invites) && positive(save.updated) && positive(save.nextInvite) &&
      save.levels && Object.keys(SHOP).every(id => count(save.levels[id]) && save.levels[id] <= 100) &&
      Array.isArray(save.log) && save.log.every(e => e && positive(e.time) && typeof e.text === 'string' && typeof e.type === 'string');
  }

  function readStorage() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw && raw !== savedRaw) {
        const data = JSON.parse(raw);
        if (valid(data)) state = data;
      }
      savedRaw = raw;
    } catch {
      storageOK = false;
    }
  }

  function save() {
    try {
      const raw = JSON.stringify(state);
      localStorage.setItem(KEY, raw);
      savedRaw = raw;
      lastWrite = Date.now();
      storageOK = true;
    } catch {
      storageOK = false;
    }
  }

  function note(type, text, now) {
    state.log.unshift({type, text, time: now});
    if (state.log.length > MAX_LOG) state.log.pop();
  }

  function stageInfo() {
    let progress = state.earned;
    for (let i = 0; i < STAGES.length; i++) {
      if (progress < STAGES[i].goal || i === STAGES.length - 1) return {i, progress};
      progress -= STAGES[i].goal;
    }
  }

  function permanentBonus() { return 1 + (state.round - 1) * 0.25; }
  function productionBonus() { return permanentBonus() * (1 + state.levels.bot * 0.25); }
  function clickPower() { return (1 + state.levels.hand) * productionBonus(); }
  function autoRate() { return (state.levels.friend + state.levels.group * 6) * productionBonus(); }
  function price(id) { return Math.ceil(SHOP[id].base * SHOP[id].growth ** state.levels[id]); }
  function diamonds(earned) { return Math.max(0, Math.min(6, Math.floor((earned - STAGES[0].goal) / 60))); }

  function produce(amount, now) {
    const before = state.earned;
    const oldStage = stageInfo().i;
    state.earned = Math.min(TOTAL, before + amount);
    const gain = state.earned - before;
    state.coins += gain;
    const stage = stageInfo().i;
    if (oldStage < 1 && stage >= 1) note('stage', '好友够了！每 60 点助力换 1 钻，集齐 6 钻进审核。', now);
    for (let n = diamonds(before) + 1; n <= diamonds(state.earned); n++) {
      note('diamond', '60 点助力已换成第 ' + n + ' 颗钻石（' + n + ' / 6）。', now);
    }
    if (oldStage < 2 && stage >= 2) note('stage', '六钻集齐，进入提现审核。转盘助力升至基础的三倍。', now);
    if (state.earned >= TOTAL && before < TOTAL) {
      note('stage', '审核通过！你的 100 元游戏红包可以领取了。', now);
    }
    return gain;
  }

  function accrue(now) {
    const elapsed = Math.min(OFFLINE_LIMIT, Math.max(0, now - state.updated));
    state.updated = now;
    const rate = autoRate();
    if (!elapsed || !rate || state.earned >= TOTAL) return;
    const gain = produce(rate * elapsed / 1000, now);
    if (elapsed >= 60000 && gain >= 1) note('offline', '离开期间，助力队赚了 ' + Math.floor(gain) + ' 人情币。', now);
  }

  function snapshot(now = Date.now()) {
    const {i, progress} = stageInfo();
    const s = STAGES[i];
    const ready = state.earned >= TOTAL && !state.paid;
    const upgrades = {};
    for (const id of Object.keys(SHOP)) {
      const cost = price(id);
      upgrades[id] = {level: state.levels[id], cost, affordable: state.coins >= cost && state.earned < TOTAL};
    }
    return {
      coins: state.coins, clickPower: clickPower(), autoRate: autoRate(), round: state.round,
      multiplier: permanentBonus(), stage: i, stageName: s.name, stageProgress: progress, stageGoal: s.goal,
      percent: state.earned >= TOTAL ? 100 : s.start + (s.end - s.start) * progress / s.goal,
      ready, paid: state.paid, totalPaid: (state.round - 1 + Number(state.paid)) * 100,
      clicks: state.clicks, invites: state.invites, inviteCooldown: Math.max(0, Math.ceil((state.nextInvite - now) / 1000)),
      diamonds: diamonds(state.earned), lastInvite: state.lastInvite ? {...state.lastInvite} : null,
      helpSlots: HELP.map(s => ({name: s.name, weight: s.weight, multiple: s.base * (1 + i)})),
      upgrades, log: state.log.map(row => ({...row})), storageOK
    };
  }

  function emit(now) {
    if (listeners.size) {
      const view = snapshot(now);
      listeners.forEach(fn => fn(view));
    }
  }

  // Apply purchases and clicks to the latest saved balance, including time spent in another tab.
  function act(fn) {
    const now = Date.now();
    readStorage();
    accrue(now);
    const result = fn(now);
    if (result.ok) save();
    emit(now);
    return result;
  }

  function finished() {
    return {ok: false, text: state.paid ? '本轮已经到账。' : '审核已通过，领取你的红包吧。'};
  }

  function cut() {
    return act(now => {
      if (state.earned >= TOTAL) return finished();
      state.clicks++;
      const gain = produce(clickPower(), now);
      return {ok: true, amount: gain, text: '砍价成功'};
    });
  }

  function buy(id) {
    return act(now => {
      if (!Object.hasOwn(SHOP, id)) return {ok: false, text: '没有这项升级。'};
      if (state.earned >= TOTAL) return finished();
      const cost = price(id);
      if (state.coins < cost) return {ok: false, text: '人情币还差 ' + Math.ceil(cost - state.coins) + ' 枚。'};
      state.coins -= cost;
      state.levels[id]++;
      const text = SHOP[id].name + '升到 Lv.' + state.levels[id] + '。';
      note('buy', text, now);
      return {ok: true, text};
    });
  }

  function invite() {
    return act(now => {
      if (state.earned >= TOTAL) return finished();
      if (state.nextInvite > now) return {ok: false, text: '好友还在赶来的路上。'};
      let roll = Math.random() * 100;
      const slot = HELP.findIndex(s => (roll -= s.weight) < 0);
      const friend = HELP[slot];
      const stage = stageInfo().i;
      const multiple = friend.base * (stage + 1);
      const power = clickPower() * multiple;
      state.invites++;
      state.nextInvite = now + COOLDOWN[stage] * 1000;
      const gain = produce(power, now);
      state.lastInvite = {slot, multiple, amount: gain};
      const text = friend.name + '来助力，' + multiple + ' 倍砍力，获得 ' + Number(gain.toFixed(2)) + ' 点助力。';
      note('invite', text, now);
      return {ok: true, text, ...state.lastInvite};
    });
  }

  function claim() {
    return act(now => {
      if (state.paid || state.earned < TOTAL) return {ok: false, text: state.paid ? '红包已领取。' : '审核还未完成。'};
      state.paid = true;
      const text = '100 元虚拟红包已到账，下一轮永久效率 +25%。';
      note('claim', text, now);
      return {ok: true, text, amount: 100};
    });
  }

  function newRound() {
    return act(now => {
      if (!state.paid) return {ok: false, text: '先领取本轮红包。'};
      state = newState(state.round + 1, now);
      const text = '第 ' + state.round + ' 轮开张，永久效率 ×' + permanentBonus() + '。';
      note('round', text, now);
      return {ok: true, text};
    });
  }

  function tick(write = false) {
    const now = Date.now();
    readStorage();
    accrue(now);
    if (write || now - lastWrite >= 10000) save();
    emit(now);
  }

  tick(true);
  window.addEventListener('pagehide', () => tick(true));
  window.addEventListener('pageshow', () => tick());
  window.addEventListener('storage', event => { if (event.key === KEY) tick(); });
  window.setInterval(tick, 250);

  window.Game = Object.freeze({
    getState: () => snapshot(),
    subscribe(fn) {
      listeners.add(fn);
      fn(snapshot());
      return () => listeners.delete(fn);
    },
    cut, buy, invite, claim, newRound
  });
})();

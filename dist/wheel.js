(() => {
  'use strict';

  const PALETTE = ['#93a8eb', '#fd7f87', '#67dfbe', '#ffc761'];
  const ICONS = [
    ['..11111..','.1222221.','122222221','112211221','.3333333.','.3133313.','..33333..','.4444444.','444444444'],
    ['...1111..','..122221.','.12222221','.1133311.','.3535353.','.3133313.','..33333..','.4422244.','444424444'],
    ['.2..2..2.','.2212122.','.2222222.','.1111111.','.3133313.','.3333333.','..31113..','.4442444.','444424444'],
    ['...2.2...','..22222..','.1111111.','.1222111.','.3333333.','.3133313.','..33333..','.4422244.','444444444']
  ];
  let dialog, rotor, trigger, note, list, closeButton;
  let angle = 0, stopUpdates, revealTimer, spinning = false;

  function segments(slots) {
    let total = 0;
    return slots.map(s => {
      const first = total;
      total += s.weight * 3.6;
      return {first, last: total, center: (first + total) / 2};
    });
  }

  // Rasterize the disc on a small grid so the rim, spokes and portraits share a pixel scale.
  function drawDisc(slots) {
    const ctx = rotor.getContext('2d');
    const arcs = segments(slots);
    const size = rotor.width;
    const center = size / 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x + 0.5 - center, dy = y + 0.5 - center;
        const radius = Math.hypot(dx, dy);
        if (radius > 58) continue;
        const degrees = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
        const i = arcs.findIndex(a => degrees < a.last);
        const border = (degrees - arcs[i].first) * Math.PI / 180 * radius < 1.5;
        const hub = radius < 9;
        let color = PALETTE[i];
        if (hub) color = radius < 6 ? '#ffe2a2' : '#37283d';
        else if (radius > 53) color = radius > 56 ? '#eeae52' : '#46334e';
        else if (border) color = '#312c4c';
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    arcs.forEach((arc, i) => {
      const rad = arc.center * Math.PI / 180;
      const x = Math.round(center + 36 * Math.sin(rad)) - 9;
      const y = Math.round(center - 36 * Math.cos(rad)) - 9;
      const inks = ['', '#27243e', '#fff2ca', '#f5ae89', '#474478', '#141a34'];
      ICONS[i].forEach((row, yy) => [...row].forEach((key, xx) => {
        if (key !== '.') {
          ctx.fillStyle = inks[Number(key)];
          ctx.fillRect(x + 2 * xx, y + 2 * yy, 2, 2);
        }
      }));
    });
  }

  function setAngle(value, animated) {
    rotor.style.transition = animated ? 'transform 1.45s cubic-bezier(.12,.7,.16,1)' : 'none';
    angle = value;
    rotor.style.transform = 'rotate(' + angle + 'deg)';
  }

  function resultLine(last, slots) {
    return last && slots[last.slot] ? slots[last.slot].name + ' · ' + last.multiple + ' 倍砍力，+' + Number(last.amount.toFixed(2)) + ' 助力' : '';
  }

  function render(state) {
    state.helpSlots.forEach((slot, i) => {
      list.children[i].querySelector('b').textContent = '×' + slot.multiple;
    });
    trigger.disabled = spinning || state.ready || state.paid || state.inviteCooldown > 0;
    trigger.textContent = spinning ? '正在转动…' : state.ready || state.paid ? '本轮助力完成' :
      state.inviteCooldown ? '下次助力 · ' + state.inviteCooldown + ' 秒' : '转动一次';
    if (!spinning) {
      const summary = resultLine(state.lastInvite, state.helpSlots);
      const line = summary || '转到哪位好友，就用对应倍数帮你砍一刀。';
      if (note.textContent !== line) note.textContent = line;
    }
  }

  function spin() {
    if (spinning || trigger.disabled) return;
    spinning = true;
    const result = window.Game.invite();
    const state = window.Game.getState();
    if (!result.ok) {
      spinning = false;
      render(state);
      note.textContent = result.text;
      return;
    }
    const center = segments(state.helpSlots)[result.slot].center;
    const distance = ((-center - angle) % 360 + 360) % 360;
    const animated = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setAngle(angle + distance + (animated ? 1080 : 0), animated);
    note.textContent = '好友正在接单…';
    function reveal() {
      spinning = false;
      render(window.Game.getState());
    }
    if (animated) revealTimer = window.setTimeout(reveal, 1500);
    else reveal();
  }

  function clear() {
    window.clearTimeout(revealTimer);
    if (stopUpdates) stopUpdates();
    stopUpdates = null;
    spinning = false;
  }

  function create(slots) {
    dialog = document.createElement('dialog');
    dialog.className = 'help-wheel';
    dialog.setAttribute('aria-labelledby', 'wheel-title');
    dialog.innerHTML = '<div class="hw-head"><h2 id="wheel-title">好友助力转盘</h2><button type="button" class="hw-close" aria-label="关闭转盘">×</button></div>' +
      '<div class="hw-body"><div class="hw-disc"><canvas width="120" height="120" aria-hidden="true"></canvas><i aria-hidden="true"></i></div>' +
      '<div class="hw-info"><h3>虚拟好友助力</h3><ul></ul></div></div><p class="hw-result" role="status"></p><button class="hw-spin" type="button">转动一次</button>';
    document.body.appendChild(dialog);
    rotor = dialog.querySelector('canvas');
    trigger = dialog.querySelector('.hw-spin');
    closeButton = dialog.querySelector('.hw-close');
    note = dialog.querySelector('.hw-result');
    list = dialog.querySelector('ul');
    slots.forEach((slot, i) => {
      const row = document.createElement('li');
      row.style.setProperty('--chip', PALETTE[i]);
      const name = document.createElement('span'), weight = document.createElement('small');
      name.textContent = slot.name;
      weight.textContent = slot.weight + '%';
      row.append(name, weight, document.createElement('b'));
      list.appendChild(row);
    });
    drawDisc(slots);
    closeButton.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { if (!dialog.open) clear(); });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
    trigger.addEventListener('click', spin);
  }

  function open() {
    const state = window.Game.getState();
    if (!dialog) create(state.helpSlots);
    if (dialog.open) return;
    clear();
    const arc = segments(state.helpSlots)[state.lastInvite?.slot];
    setAngle(arc ? -arc.center : -segments(state.helpSlots)[0].center, false);
    stopUpdates = window.Game.subscribe(render);
    dialog.showModal();
    (trigger.disabled ? closeButton : trigger).focus();
  }

  window.HelpWheel = Object.freeze({open});
})();

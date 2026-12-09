(() => {
  'use strict';

  // Progress is stored in millionths of a percentage point by the game engine.
  const scale = 1_000_000;
  const thresholds = [100, 99.999, 99, 60].map(n => n * scale);
  const bursts = [
    [-31, -18], [33, -13], [-18, -32], [27, -30],
    [-42, 5], [44, 6], [-5, -38], [8, 20]
  ];
  let active = null;
  let lastKey = '';
  let lastTime = 0;

  function clear() {
    if (!active) return;
    clearTimeout(active.timer);
    active.layer.remove();
    active.glow?.classList.remove('gain-fx-glow', 'gain-fx-glow-major');
    active = null;
  }

  function areaOverlapping(left, top, width, height, rect) {
    return Math.max(0, Math.min(left + width, rect.right) - Math.max(left, rect.left)) *
      Math.max(0, Math.min(top + height, rect.bottom) - Math.max(top, rect.top));
  }

  function position(badge, layer, anchor, surface) {
    const bounds = layer.getBoundingClientRect();
    const scope = surface.getBoundingClientRect();
    const box = anchor.getBoundingClientRect();
    const size = badge.getBoundingClientRect();
    const left = Math.max(bounds.left, scope.left) + 5;
    const top = Math.max(bounds.top, scope.top) + 6;
    const right = Math.min(bounds.right, scope.right) - 5;
    const bottom = Math.min(bounds.bottom, scope.bottom) - 5;
    const x = (box.left + box.right - size.width) / 2;
    const candidates = [
      [x, box.top - size.height - 4],
      [box.right - size.width - 5, box.top + 5],
      [x, box.bottom + 5],
      [left + 3, top + 3],
      [right - size.width - 3, top + 3]
    ];
    const controls = Array.from(surface.querySelectorAll('button, a[href], input, select'))
      .map(control => control.getBoundingClientRect()).filter(r => r.width && r.height);
    let least = Infinity;
    for (const candidate of candidates) {
      const bx = Math.max(left, Math.min(candidate[0], right - size.width));
      const by = Math.max(top, Math.min(candidate[1], bottom - size.height));
      const overlap = controls.reduce((sum, r) => sum + areaOverlapping(bx, by - 6, size.width, size.height + 6, r), 0);
      if (overlap < least) {
        least = overlap;
        badge.style.left = Math.round(bx - bounds.left) + 'px';
        badge.style.top = Math.round(by - bounds.top) + 'px';
      }
      if (overlap === 0) break;
    }
  }

  function play({delta, progress, source = '', anchor} = {}) {
    const gain = Math.round(Number(delta) * scale);
    const now = Math.round(Number(progress) * scale);
    if (!Number.isFinite(gain) || gain <= 0 || !Number.isFinite(now)) return;
    const key = now + '/' + gain;
    const time = performance.now();
    if (key === lastKey && time - lastTime < 1800) return;
    lastKey = key;
    lastTime = time;
    clear();

    const dialog = anchor?.closest?.('dialog[open]') || document.querySelector('dialog[open]');
    const surface = dialog || document.querySelector('#view') || document.body;
    if (!anchor?.isConnected || !surface.contains(anchor)) {
      const selector = dialog ? '.speech' : ['card', 'wheel', 'draw'].includes(source) ? '.drawarea' : '.outcome';
      anchor = surface.querySelector(selector) || surface;
    }
    if (!anchor.getBoundingClientRect().height) anchor = surface;

    const crossed = thresholds.find(mark => now >= mark && now - gain < mark);
    const layer = document.createElement('div');
    layer.className = 'gain-fx-layer';
    layer.setAttribute('aria-hidden', 'true'); // Game results already announce the exact gain.
    const badge = document.createElement('div');
    badge.className = 'gain-fx-badge' + (crossed ? ' gain-fx-major' : '');
    const number = document.createElement('strong');
    number.className = 'gain-fx-value';
    number.textContent = '+' + gain / scale + '%';
    badge.append(number);
    if (crossed) {
      const mark = document.createElement('small');
      mark.textContent = '达成 ' + crossed / scale + '%';
      badge.append(mark);
    }
    bursts.slice(0, crossed ? 8 : 4).forEach(([dx, dy], i) => {
      const bit = document.createElement('i');
      bit.className = i % 3 ? 'gain-fx-star' : 'gain-fx-coin';
      bit.style.setProperty('--gain-dx', dx + 'px');
      bit.style.setProperty('--gain-dy', dy + 'px');
      bit.style.setProperty('--gain-x', dx < 0 ? '4%' : '96%');
      badge.append(bit);
    });
    layer.append(badge);
    (dialog || document.body).append(layer);
    position(badge, layer, anchor, surface);
    const glow = surface.querySelector('[role="progressbar"], .miniprogress b') ||
      (dialog && surface.querySelector('.outcome'));
    if (glow) {
      // Restart even when a second gain arrives during the preceding pulse.
      void glow.offsetWidth;
      glow.classList.add('gain-fx-glow');
      if (crossed) glow.classList.add('gain-fx-glow-major');
    }
    active = {layer, glow, timer: setTimeout(clear, crossed ? 1900 : 1500)};
  }

  window.addEventListener('resize', clear);
  window.addEventListener('pagehide', clear);
  window.GainFX = Object.freeze({play});
})();

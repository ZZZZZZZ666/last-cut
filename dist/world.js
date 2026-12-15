(() => {
  'use strict';
  // A small lit WebGL renderer. Every surface is real geometry with smooth normals,
  // soft painted textures (linear + mipmapped) and a time-of-day lighting model.
  const PI = Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let seed = 20261210;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const pick = a => a[Math.floor(rnd() * a.length)];
  const hex = h => { const v = parseInt(h.slice(1), 16); return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
  const mixc = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
  const scaleC = (a, k) => a.map(v => v * k);
  const norm3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const FONT = '"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif';

  // ---------------------------------------------------------------- textures
  const TEX = {};
  function tex(name, w, h, draw, opt = {}) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); draw(g, w, h);
    TEX[name] = {src:c, spec:0.05, mode:0, ...opt};
  }
  function alias(name, of, opt) { TEX[name] = {...TEX[of], ...opt}; }
  function blobs(g, w, h, n, colors, r0, r1, alpha, squash = 1) {
    for (let i = 0; i < n; i++) {
      const x = rnd() * w, y = rnd() * h, r = r0 + rnd() * (r1 - r0), rot = rnd() * PI;
      g.globalAlpha = alpha * (0.4 + rnd() * 0.6); g.fillStyle = pick(colors);
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        if (x + ox < -r * 2 || x + ox > w + r * 2 || y + oy < -r * 2 || y + oy > h + r * 2) continue;
        g.beginPath(); g.ellipse(x + ox, y + oy, r, r * squash, rot, 0, 2 * PI); g.fill();
      }
    }
    g.globalAlpha = 1;
  }
  function vgrad(g, x, y, w, h, stops) {
    const gr = g.createLinearGradient(0, y, 0, y + h);
    stops.forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(x, y, w, h);
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
  function bevel(g, x, y, w, h, light, dark, lw = 4) {
    g.fillStyle = light; g.fillRect(x, y, w, lw); g.fillRect(x, y, lw, h);
    g.fillStyle = dark; g.fillRect(x, y + h - lw, w, lw); g.fillRect(x + w - lw, y, lw, h);
  }
  function viewTexture(name, variant) {
    tex(name, 1024, 512, (g, w, h) => {
      vgrad(g, 0, 0, w, h, [[0, '#6fa9df'], [0.55, '#bfdcf0'], [1, '#e6f0ec']]);
      for (let k = 0; k < 6; k++) {
        const cx = rnd() * w, cy = 40 + rnd() * 150, s = 40 + rnd() * 70;
        for (let i = 0; i < 9; i++) {
          g.globalAlpha = 0.55 + rnd() * 0.35; g.fillStyle = i < 3 ? '#ffffff' : '#f4f8fb';
          g.beginPath(); g.ellipse(cx + (rnd() - 0.5) * s * 2.4, cy + (rnd() - 0.4) * s * 0.4, s * (0.4 + rnd() * 0.5), s * (0.25 + rnd() * 0.2), 0, 0, 2 * PI); g.fill();
        }
      }
      g.globalAlpha = 1;
      let x = -20;
      while (x < w) {
        const bw = 60 + rnd() * 110, bh = 120 + rnd() * 170, top = h - 120 - bh * (variant ? 0.7 : 1);
        g.fillStyle = pick(['#b5c6d4', '#c3cfd8', '#a9bccb', '#cbd3d9']); g.fillRect(x, top, bw, h);
        g.fillStyle = 'rgba(255,255,255,.35)';
        for (let yy = top + 14; yy < h - 130; yy += 22) for (let xx = x + 10; xx < x + bw - 14; xx += 18) g.fillRect(xx, yy, 9, 11);
        x += bw + 8 + rnd() * 30;
      }
      x = -40;
      while (x < w) {
        const bw = 140 + rnd() * 160, top = h - 150 + rnd() * 30;
        g.fillStyle = pick(['#d7c4ad', '#c9b49c', '#e0d3c0', '#bfcabe']); g.fillRect(x, top, bw, h);
        g.fillStyle = 'rgba(70,80,90,.35)';
        for (let yy = top + 18; yy < h; yy += 40) for (let xx = x + 16; xx < x + bw - 30; xx += 46) g.fillRect(xx, yy, 26, 22);
        x += bw + 30;
      }
      const leaves = ['#5f8f57', '#76a463', '#4b7a4b', '#8db574'];
      const spots = variant ? [[0, 0.55], [0.25, 0.75], [0.5, 0.6], [0.78, 0.7], [1, 0.5]] : [[0, 0.62], [0.1, 0.8], [0.92, 0.74], [1, 0.6]];
      for (const [fx, fy] of spots) {
        for (let i = 0; i < 70; i++) {
          g.fillStyle = pick(leaves); g.globalAlpha = 0.85;
          g.beginPath(); g.ellipse(fx * w + (rnd() - 0.5) * 260, fy * h + rnd() * 260, 22 + rnd() * 40, 16 + rnd() * 26, rnd() * PI, 0, 2 * PI); g.fill();
        }
      }
      g.globalAlpha = 1;
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.45, 'rgba(255,255,255,.16)'); gr.addColorStop(0.55, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, {clamp:true, view:true});
  }
  function doorTexture(name, color, label, plate = '#efe4c8') {
    tex(name, 256, 512, (g, w, h) => {
      g.fillStyle = color; g.fillRect(0, 0, w, h);
      blobs(g, w, h, 300, ['#ffffff', '#000000'], 2, 8, 0.03);
      for (const [x, y, pw, ph] of [[34, 34, 188, 196], [34, 268, 188, 206]]) {
        bevel(g, x, y, pw, ph, 'rgba(0,0,0,.16)', 'rgba(255,255,255,.22)', 5);
        bevel(g, x + 14, y + 14, pw - 28, ph - 28, 'rgba(255,255,255,.2)', 'rgba(0,0,0,.14)', 4);
      }
      if (label) {
        g.fillStyle = 'rgba(0,0,0,.18)'; rr(g, 84, 224, 92, 40, 6); g.fill();
        g.fillStyle = plate; rr(g, 82, 221, 92, 40, 6); g.fill();
        g.fillStyle = '#3d3a33'; g.font = 'bold 28px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 128, 242);
      }
    }, {clamp:true, spec:0.12});
  }
  function textTexture(name, w, h, bg, lines, opt) {
    tex(name, w, h, (g) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const [text, size, color, y, weight = 'bold'] of lines) { g.fillStyle = color; g.font = weight + ' ' + size + 'px ' + FONT; g.fillText(text, w / 2, y); }
    }, {clamp:true, ...opt});
  }

  function paintTextures() {
    tex('white', 4, 4, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 4); });
    alias('paint', 'white', {spec:0.55});
    alias('glass', 'white', {spec:0.9});
    alias('metal', 'white', {spec:0.45});
    tex('wood', 512, 512, g => {
      const wr = (x, y, w, h) => { g.fillRect(x, y, w, h); if (x + w > 512) g.fillRect(x - 512, y, w, h); };
      for (let r = 0; r < 8; r++) {
        const y = r * 64; let x = Math.floor(rnd() * 512); const L1 = 190 + Math.floor(rnd() * 130);
        for (const L of [L1, 512 - L1]) {
          g.fillStyle = pick(['#c8976a', '#cf9f72', '#c18f62', '#d4a679', '#c4926a', '#cb9a6c']); wr(x, y, L, 64);
          for (let k = 0; k < 28; k++) {
            const gy = y + 3 + rnd() * 58, amp = rnd() * 2.5;
            g.strokeStyle = rnd() < 0.55 ? 'rgba(110,68,38,.13)' : 'rgba(255,236,205,.13)'; g.lineWidth = 0.6 + rnd() * 1.6;
            for (const ox of [0, -512]) { g.beginPath(); g.moveTo(x + ox, gy); for (let s = 1; s <= 10; s++) g.lineTo(x + ox + L * s / 10, gy + Math.sin(s * 1.1 + k) * amp); g.stroke(); }
          }
          const gr = g.createLinearGradient(0, y, 0, y + 64); gr.addColorStop(0, 'rgba(255,240,210,.14)'); gr.addColorStop(1, 'rgba(90,55,30,.1)');
          g.fillStyle = gr; wr(x, y, L, 64);
          g.fillStyle = 'rgba(85,52,30,.5)'; wr(x, y, 2, 64);
          x = (x + L) % 512;
        }
        g.fillStyle = 'rgba(75,46,26,.55)'; g.fillRect(0, y, 512, 2);
      }
    }, {spec:0.3, aniso:true});
    tex('grain', 256, 256, (g, w, h) => {
      g.fillStyle = '#ece4da'; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 90; k++) {
        const y = rnd() * h; g.strokeStyle = rnd() < 0.6 ? 'rgba(120,85,55,.12)' : 'rgba(255,255,255,.2)'; g.lineWidth = 0.5 + rnd() * 2;
        g.beginPath(); for (let s = 0; s <= 16; s++) g.lineTo(s * w / 16, y + Math.sin(s * 0.7 + k) * 2.4); g.stroke();
      }
    }, {spec:0.18});
    tex('plaster', 256, 256, (g, w, h) => {
      g.fillStyle = '#f2f1ee'; g.fillRect(0, 0, w, h);
      blobs(g, w, h, 420, ['#ffffff', '#e2dfd9'], 3, 12, 0.16);
      blobs(g, w, h, 1500, ['#d6d3cd', '#ffffff'], 0.5, 1.4, 0.3);
    });
    tex('fabric', 256, 256, (g, w, h) => {
      g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 2) { g.fillStyle = y % 4 ? 'rgba(255,255,255,.2)' : 'rgba(0,0,0,.05)'; g.fillRect(0, y, w, 1); }
      for (let x = 0; x < w; x += 2) { g.fillStyle = x % 4 ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.05)'; g.fillRect(x, 0, 1, h); }
      blobs(g, w, h, 900, ['#ffffff', '#cdcdcd'], 0.6, 1.6, 0.25);
    }, {spec:0.02});
    tex('plaid', 128, 128, (g, w, h) => {
      g.fillStyle = '#d8846a'; g.fillRect(0, 0, w, h);
      g.globalAlpha = 0.5; g.fillStyle = '#f3d0ad';
      for (let i = 0; i < w; i += 32) { g.fillRect(i + 6, 0, 10, h); g.fillRect(0, i + 6, w, 10); }
      g.globalAlpha = 0.35; g.fillStyle = '#7d3e33';
      for (let i = 0; i < w; i += 32) { g.fillRect(i + 24, 0, 2, h); g.fillRect(0, i + 24, w, 2); }
      g.globalAlpha = 1;
    }, {spec:0.02});
    tex('rug', 512, 512, (g, w, h) => {
      g.fillStyle = '#efe4cf'; g.fillRect(0, 0, w, h);
      blobs(g, w, h, 2500, ['#e3d4ba', '#f8efdd'], 0.6, 1.8, 0.5);
      g.lineWidth = 16; g.strokeStyle = '#c4714f'; g.strokeRect(28, 28, 456, 456);
      g.lineWidth = 6; g.strokeStyle = '#3f7b76'; g.strokeRect(54, 54, 404, 404);
      for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 5; gx++) {
        const cx = 96 + gx * 80, cy = 96 + gy * 80, s = (gx + gy) % 2 ? 22 : 15;
        g.fillStyle = (gx + gy) % 2 ? 'rgba(196,113,79,.75)' : 'rgba(63,123,118,.6)';
        g.beginPath(); g.moveTo(cx, cy - s); g.lineTo(cx + s, cy); g.lineTo(cx, cy + s); g.lineTo(cx - s, cy); g.closePath(); g.fill();
      }
      blobs(g, w, h, 1200, ['#000000'], 0.5, 1.2, 0.05);
    }, {clamp:true, spec:0.01});
    viewTexture('window', 0);
    viewTexture('window2', 1);
    tex('streetwin', 256, 256, (g, w, h) => {
      vgrad(g, 0, 0, w, h, [[0, '#f1d6a2'], [1, '#e3b979']]);
      g.fillStyle = 'rgba(120,80,40,.25)'; g.fillRect(40, 150, 176, 106);
      for (const side of [0, 1]) {
        const x0 = side ? w - 74 : 0; g.fillStyle = '#f2ece0'; g.fillRect(x0, 0, 74, h);
        for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.3)'; g.fillRect(x0 + i * 12, 0, 6, h); }
      }
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, 'rgba(160,200,230,.55)'); gr.addColorStop(0.4, 'rgba(200,225,240,.25)'); gr.addColorStop(0.5, 'rgba(255,255,255,.45)'); gr.addColorStop(0.62, 'rgba(160,190,210,.2)'); gr.addColorStop(1, 'rgba(120,150,175,.45)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, {clamp:true, spec:0.6});
    tex('shopfront', 512, 256, (g, w, h) => {
      g.fillStyle = '#f7f4ec'; g.fillRect(0, 0, w, h);
      for (let row = 0; row < 4; row++) {
        const y = 40 + row * 52;
        let x = 14;
        while (x < 360) { const bw = 10 + rnd() * 22, bh = 18 + rnd() * 26; g.fillStyle = pick(['#e2553f', '#f2b134', '#3c8dbc', '#5fae6b', '#f07ca1', '#8a6fd1', '#f5f5f5', '#f2804a']); g.fillRect(x, y - bh, bw, bh); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 2, y - bh + 3, bw - 4, 4); x += bw + 3; }
        g.fillStyle = '#c8c0b0'; g.fillRect(8, y, 362, 6);
      }
      g.fillStyle = '#dff1f6'; g.fillRect(380, 10, 124, 240); g.fillStyle = '#9fc4d0'; g.fillRect(380, 10, 124, 6);
      for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) { g.fillStyle = pick(['#3aa0d8', '#e84a3c', '#7bc96f', '#f3c43b', '#ffffff']); rr(g, 388 + i * 19, 30 + row * 56, 12, 40, 4); g.fill(); }
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.3, 'rgba(255,255,255,.25)'); gr.addColorStop(0.36, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, {clamp:true, spec:0.7});
    tex('shopdoor', 128, 256, (g, w, h) => {
      g.fillStyle = '#eef3ef'; g.fillRect(0, 0, w, h);
      for (let row = 0; row < 3; row++) { g.fillStyle = '#cfc6b6'; g.fillRect(0, 70 + row * 60, w, 5); for (let x = 6; x < w - 10; x += 16) { g.fillStyle = pick(['#e2553f', '#f2b134', '#3c8dbc', '#5fae6b']); g.fillRect(x, 50 + row * 60, 11, 20); } }
      g.fillStyle = '#e9473a'; rr(g, 24, 120, 80, 30, 6); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 18px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('营业中', 64, 136);
      g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.moveTo(0, 60); g.lineTo(w, 0); g.lineTo(w, 30); g.lineTo(0, 90); g.fill();
    }, {clamp:true, spec:0.7});
    textTexture('signShop', 512, 128, '#2f6b4f', [['邻里便利店', 62, '#fff8e6', 56], ['24H · 跑腿 · 代收快递', 22, '#cfe8d6', 104, '600']]);
    textTexture('signBuilding', 256, 128, '#2e4256', [['梧桐里', 46, '#ffffff', 48], ['3 栋 · 1-6 层', 22, '#c8d6e4', 98, '600']]);
    tex('board', 512, 512, (g, w, h) => {
      g.fillStyle = '#c59f72'; g.fillRect(0, 0, w, h); blobs(g, w, h, 1800, ['#8f6a45', '#e0c095'], 0.7, 2, 0.45);
      g.fillStyle = '#c8463a'; g.fillRect(0, 0, w, 74); g.fillStyle = '#fff6e8'; g.font = 'bold 44px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('梧桐里社区公告栏', w / 2, 38);
      const notes = [[24, 100, 220, 190, '#fffdf4', '今日任务', ['完成即可领奖', '每天早上更新', '→ 走近查看']], [266, 92, 220, 160, '#fdf0b8', '失物招领', ['橘猫一只', '常在长椅晒太阳', '名叫「年糕」']], [30, 312, 200, 170, '#e3f1fb', '便利店招募', ['跑腿帮手', '日结 · 现金', '找李老板']], [252, 276, 234, 206, '#ffffff', '停水通知', ['周四 9:00-12:00', '请提前储水', '物业服务中心']]];
      for (const [x, y, nw, nh, col, title, lines] of notes) {
        g.save(); g.translate(x + nw / 2, y + nh / 2); g.rotate((rnd() - 0.5) * 0.08);
        g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(-nw / 2 + 5, -nh / 2 + 6, nw, nh);
        g.fillStyle = col; g.fillRect(-nw / 2, -nh / 2, nw, nh);
        g.fillStyle = '#d33d2f'; g.beginPath(); g.arc(0, -nh / 2 + 12, 7, 0, 2 * PI); g.fill();
        g.fillStyle = '#2f3430'; g.font = 'bold 30px ' + FONT; g.textAlign = 'center'; g.fillText(title, 0, -nh / 2 + 52);
        g.font = '22px ' + FONT; g.fillStyle = '#55584f'; lines.forEach((t, i) => g.fillText(t, 0, -nh / 2 + 92 + i * 30));
        g.restore();
      }
    }, {clamp:true, spec:0.02});
    doorTexture('doorHome', '#f1ece2', '');
    doorTexture('door101', '#b9705e', '101');
    doorTexture('door102', '#4f8079', '102');
    doorTexture('door103', '#7d6c93', '103');
    tex('doorEntry', 256, 512, (g, w, h) => {
      g.fillStyle = '#5c6a72'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#9fb7c3'; g.fillRect(20, 20, w - 40, 300);
      const gr = g.createLinearGradient(0, 20, w, 320); gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(20, 20, w - 40, 300);
      g.fillStyle = '#48555c'; g.fillRect(w / 2 - 3, 20, 6, 300);
      g.fillStyle = '#d7dde0'; rr(g, 70, 360, 116, 60, 8); g.fill(); g.fillStyle = '#2e3a40'; g.font = 'bold 30px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('3 栋', 128, 391);
    }, {clamp:true, spec:0.4});
    tex('print', 256, 256, (g, w, h) => {
      vgrad(g, 0, 0, w, h, [[0, '#f4c99a'], [0.6, '#f7e3c4'], [1, '#e9d6b8']]);
      g.fillStyle = '#f2a66d'; g.beginPath(); g.arc(170, 92, 34, 0, 2 * PI); g.fill();
      for (const [col, y, amp] of [['#8fa98d', 150, 30], ['#5f826f', 180, 24], ['#3f6558', 212, 18]]) {
        g.fillStyle = col; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, y - Math.sin(x * 0.025 + y) * amp - (x % 48 ? 0 : 6)); g.lineTo(w, h); g.fill();
      }
    }, {clamp:true});
    tex('print2', 256, 256, (g, w, h) => {
      g.fillStyle = '#f3eee2'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#6f8f68'; g.lineWidth = 4; g.beginPath(); g.moveTo(128, 240); g.bezierCurveTo(120, 170, 140, 120, 128, 60); g.stroke();
      for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? '#7fa576' : '#5d8758'; g.save(); g.translate(128 + (i % 2 ? 12 : -12), 210 - i * 22); g.rotate(i % 2 ? 0.6 : -0.6); g.beginPath(); g.ellipse(i % 2 ? 22 : -22, 0, 26, 10, 0, 0, 2 * PI); g.fill(); g.restore(); }
      for (const [x, y] of [[128, 56], [104, 76], [152, 80]]) { g.fillStyle = '#e58f7a'; g.beginPath(); g.arc(x, y, 16, 0, 2 * PI); g.fill(); g.fillStyle = '#f6d48d'; g.beginPath(); g.arc(x, y, 6, 0, 2 * PI); g.fill(); }
    }, {clamp:true});
    tex('paving', 512, 512, (g, w, h) => {
      g.fillStyle = '#b9b2a6'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        g.fillStyle = pick(['#d9d4ca', '#d2ccc1', '#dcd7ce', '#cfc9bd', '#d6d0c5']); g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122);
        const gr = g.createLinearGradient(x * 128, y * 128, x * 128 + 128, y * 128 + 128); gr.addColorStop(0, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(0,0,0,.06)'); g.fillStyle = gr; g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122);
      }
      blobs(g, w, h, 2600, ['#a59d90', '#ffffff', '#c3bcaf'], 0.5, 2.2, 0.35);
    }, {aniso:true, spec:0.04});
    tex('asphalt', 512, 512, (g, w, h) => {
      g.fillStyle = '#5d6166'; g.fillRect(0, 0, w, h);
      blobs(g, w, h, 5000, ['#474b50', '#7a7e83', '#6a6e72'], 0.5, 1.8, 0.6);
      blobs(g, w, h, 30, ['#4e5257'], 20, 60, 0.15, 0.5);
    }, {aniso:true, spec:0.08});
    tex('facade', 256, 256, (g, w, h) => {
      g.fillStyle = '#f0efec'; g.fillRect(0, 0, w, h);
      blobs(g, w, h, 300, ['#ffffff', '#dad7d0'], 3, 14, 0.15);
      for (let y = 0; y < h; y += 32) { g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(0, y, w, 2); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(0, y + 2, w, 1); }
      blobs(g, w, h, 1200, ['#c9c5bd'], 0.5, 1.3, 0.3);
    }, {spec:0.03});
    tex('brick', 256, 256, (g, w, h) => {
      g.fillStyle = '#e1d6c6'; g.fillRect(0, 0, w, h);
      for (let r = 0; r < 16; r++) for (let c = -1; c < 5; c++) {
        const x = c * 64 + (r % 2 ? 32 : 0), y = r * 16;
        g.fillStyle = pick(['#b8664c', '#c27358', '#a95d47', '#c97f62', '#b46a50']); g.fillRect(x + 2, y + 2, 60, 12);
        g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x + 2, y + 2, 60, 3);
      }
      blobs(g, w, h, 800, ['#000000', '#ffffff'], 0.5, 1.4, 0.12);
    });
    tex('bark', 256, 256, (g, w, h) => {
      g.fillStyle = '#d8d2bb'; g.fillRect(0, 0, w, h);
      blobs(g, w, h, 60, ['#a8a688', '#bfc1a1', '#8c8a70', '#e6e0c8'], 14, 34, 0.85, 0.7);
      blobs(g, w, h, 600, ['#77735e'], 0.6, 1.8, 0.4);
    });
    tex('leaf', 256, 256, (g, w, h) => {
      g.fillStyle = '#c9cbc0'; g.fillRect(0, 0, w, h);
      blobs(g, w, h, 900, ['#ffffff', '#8f938a', '#b4b9ad', '#e8ece2'], 3, 9, 0.6, 0.6);
    }, {spec:0.05});
    tex('awning0', 128, 128, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f5ede0' : '#cf6b55'; g.fillRect(i * 16, 0, 16, h); } }, {spec:0.04});
    tex('awning1', 128, 128, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f2efe6' : '#3f8a80'; g.fillRect(i * 16, 0, 16, h); } }, {spec:0.04});
    tex('awning2', 128, 128, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f3eef4' : '#8b77a8'; g.fillRect(i * 16, 0, 16, h); } }, {spec:0.04});
    tex('awning3', 128, 128, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#fff6e8' : '#d9473a'; g.fillRect(i * 16, 0, 16, h); } }, {spec:0.04});
    tex('clock', 128, 128, (g, w, h) => {
      g.fillStyle = '#fbf8f0'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#3e3b36';
      for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; g.lineWidth = i % 3 ? 2 : 4; g.beginPath(); g.moveTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); g.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56); g.stroke(); }
      g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(64, 30); g.stroke();
      g.lineWidth = 3; g.beginPath(); g.moveTo(64, 64); g.lineTo(92, 74); g.stroke();
      g.fillStyle = '#c8463a'; g.beginPath(); g.arc(64, 64, 5, 0, 2 * PI); g.fill();
    }, {clamp:true});
    tex('laptop', 256, 256, (g, w, h) => {
      vgrad(g, 0, 0, w, h, [[0, '#26313f'], [1, '#1b2430']]);
      g.fillStyle = '#e4543f'; rr(g, 20, 24, 216, 70, 10); g.fill();
      g.fillStyle = '#fff3dc'; g.font = 'bold 30px ' + FONT; g.fillText('¥ 100.00', 36, 70);
      for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.18 + (i % 2) * 0.1) + ')'; g.fillRect(20, 112 + i * 26, 120 + (i * 37) % 90, 12); }
    }, {clamp:true});
    tex('phoneScreen', 128, 256, (g, w, h) => {
      vgrad(g, 0, 0, w, h, [[0, '#f06a4c'], [0.5, '#d9452f'], [1, '#fff6ea']]);
      g.fillStyle = '#fff1ae'; g.font = 'bold 30px ' + FONT; g.textAlign = 'center'; g.fillText('¥100', 64, 90);
      g.fillStyle = 'rgba(255,255,255,.85)'; rr(g, 14, 150, 100, 12, 6); g.fill(); g.fillStyle = '#f2b134'; rr(g, 14, 150, 99, 12, 6); g.fill();
    }, {clamp:true});
    tex('record', 128, 128, (g) => {
      g.fillStyle = '#222'; g.fillRect(0, 0, 128, 128);
      g.strokeStyle = 'rgba(255,255,255,.08)'; for (let r = 20; r < 64; r += 3) { g.beginPath(); g.arc(64, 64, r, 0, 2 * PI); g.stroke(); }
      g.fillStyle = '#d9584a'; g.beginPath(); g.arc(64, 64, 18, 0, 2 * PI); g.fill();
    }, {clamp:true, spec:0.6});
    tex('sky', 512, 256, (g, w, h) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 26; k++) {
        const cx = rnd() * w, cy = h * (0.25 + rnd() * 0.22), s = 14 + rnd() * 26;
        for (let i = 0; i < 10; i++) {
          g.globalAlpha = 0.3 + rnd() * 0.4; g.fillStyle = '#fff';
          for (const ox of [-w, 0, w]) { g.beginPath(); g.ellipse(cx + ox + (rnd() - 0.5) * s * 3, cy + (rnd() - 0.5) * s * 0.4, s * (0.5 + rnd() * 0.6), s * (0.18 + rnd() * 0.15), 0, 0, 2 * PI); g.fill(); }
        }
      }
      g.globalAlpha = 1;
    });
    tex('shadow', 128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(64, 64, 4, 64, 64, 63); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, {mode:1, clamp:true});
    tex('sunpatch', 128, 128, (g, w, h) => {
      g.filter = 'blur(7px)'; g.fillStyle = '#fff'; g.fillRect(14, 14, 100, 100); g.filter = 'none';
    }, {mode:2, clamp:true, add:'sun'});
    tex('glow', 128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 63); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, {mode:2, clamp:true, add:'night'});
    tex('pane', 4, 4, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); }, {mode:1});
    // Surfaces that let sunlight through, surfaces that get world-space grime, and glossy sky reflections.
    for (const k of ['sky', 'window', 'window2', 'glass', 'pane']) TEX[k].noShadow = true;
    for (const [k, v] of Object.entries({paving:1, asphalt:1, facade:0.8, brick:0.6, plaster:0.45, bark:0.5, wood:0.3, grain:0.25, fabric:0.2})) TEX[k].grime = v;
    TEX.streetwin.spec = 0.6; TEX.leaf.leafy = true;
    for (const [k, v] of Object.entries({paving:0.018, asphalt:0.012, brick:0.022, facade:0.008, plaster:0.004, bark:0.03, wood:0.004, grain:0.003, fabric:0.006, plaid:0.004, rug:0.004, leaf:0.02})) TEX[k].bump = v;
  }

  // ---------------------------------------------------------------- geometry builder
  // Vertex: position(3) normal(3) uv(2) color+emissive(4). Emissive 0..1 is constant,
  // 2 means "lit after dusk", 3 marks the sky dome.
  let M = null;
  let T = {o:[0, 0, 0], m:[1, 0, 0, 0, 1, 0, 0, 0, 1]};
  const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const mul3 = (a, b) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]); return r; };
  const app3 = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  const rotY = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
  const rotX = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
  const rotZ = a => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
  const scl = s => [s, 0, 0, 0, s, 0, 0, 0, s];
  function withT(o, m, fn) {
    const prev = T;
    const po = app3(prev.m, o);
    T = {o:[prev.o[0] + po[0], prev.o[1] + po[1], prev.o[2] + po[2]], m:mul3(prev.m, m || I3)};
    try { fn(); } finally { T = prev; }
  }
  function newMesh() { return {groups:{}}; }
  function vert(mat, p, n, uv, col, e) {
    const arr = M.groups[mat] || (M.groups[mat] = []);
    const q = app3(T.m, p), nn = app3(T.m, n);
    arr.push(T.o[0] + q[0], T.o[1] + q[1], T.o[2] + q[2], nn[0], nn[1], nn[2], uv[0], uv[1], col[0], col[1], col[2], e);
  }
  // Each corner is [position, normal, uv].
  function quadV(a, b, c, d, mat, col, e) {
    for (const v of [a, b, c, a, c, d]) vert(mat, v[0], v[1], v[2], col, e);
  }
  const C = c => typeof c === 'string' ? hex(c) : c;
  function quad(p0, p1, p2, p3, n, mat, col, uvs = [[0, 0], [1, 0], [1, 1], [0, 1]], e = 0) {
    col = C(col); quadV([p0, n, uvs[0]], [p1, n, uvs[1]], [p2, n, uvs[2]], [p3, n, uvs[3]], mat, col, e);
  }
  function box(x0, y0, z0, x1, y1, z1, mat, col, o = {}) {
    col = C(col); const t = o.tile || 1, e = o.e || 0, skip = o.skip || '';
    const u = v => v / t;
    if (!skip.includes('+y')) quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], mat, col, [[u(x0), u(z0)], [u(x1), u(z0)], [u(x1), u(z1)], [u(x0), u(z1)]], e);
    if (!skip.includes('-y')) quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], mat, col, [[u(x0), u(z0)], [u(x1), u(z0)], [u(x1), u(z1)], [u(x0), u(z1)]], e);
    if (!skip.includes('-z')) quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], mat, col, [[u(x0), u(y0)], [u(x1), u(y0)], [u(x1), u(y1)], [u(x0), u(y1)]], e);
    if (!skip.includes('+z')) quad([x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [0, 0, 1], mat, col, [[u(-x1), u(y0)], [u(-x0), u(y0)], [u(-x0), u(y1)], [u(-x1), u(y1)]], e);
    if (!skip.includes('-x')) quad([x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [-1, 0, 0], mat, col, [[u(-z1), u(y0)], [u(-z0), u(y0)], [u(-z0), u(y1)], [u(-z1), u(y1)]], e);
    if (!skip.includes('+x')) quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], mat, col, [[u(z0), u(y0)], [u(z1), u(y0)], [u(z1), u(y1)], [u(z0), u(y1)]], e);
  }
  // Rounded box: a subdivided cube pushed onto an inner box plus radius, with smooth normals.
  function rbox(x0, y0, z0, x1, y1, z1, r, mat, col, o = {}) {
    col = C(col); const lo = [x0, y0, z0], hi = [x1, y1, z1], t = o.tile || 1, e = o.e || 0;
    r = Math.max(0.0005, Math.min(r, (x1 - x0) * 0.49, (y1 - y0) * 0.49, (z1 - z0) * 0.49));
    const coords = a => [lo[a], lo[a] + 0.586 * r, lo[a] + r, hi[a] - r, hi[a] - 0.586 * r, hi[a]];
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
      const i = k === 0 ? 2 : 0, j = k === 1 ? 2 : 1;
      const ci = coords(i), cj = coords(j), grid = [];
      for (let b = 0; b < 6; b++) for (let a = 0; a < 6; a++) {
        const v = [0, 0, 0]; v[k] = s > 0 ? hi[k] : lo[k]; v[i] = ci[a]; v[j] = cj[b];
        const inner = v.map((q, m) => clamp(q, lo[m] + r, hi[m] - r));
        let d = v.map((q, m) => q - inner[m]); let L = Math.hypot(d[0], d[1], d[2]);
        if (L < 1e-7) { d = [0, 0, 0]; d[k] = s; L = 1; }
        const n = d.map(q => q / L), p = inner.map((q, m) => q + n[m] * r);
        grid.push([p, n, [v[i] / t * (k === 2 && s > 0 ? -1 : k === 0 && s < 0 ? -1 : 1), v[j] / t]]);
      }
      for (let b = 0; b < 5; b++) for (let a = 0; a < 5; a++) quadV(grid[b * 6 + a], grid[b * 6 + a + 1], grid[(b + 1) * 6 + a + 1], grid[(b + 1) * 6 + a], mat, col, e);
    }
  }
  function cyl(cx, y0, cz, r0, r1, h, mat, col, o = {}) {
    col = C(col); const seg = o.seg || 18, e = o.e || 0, caps = o.caps ?? 'both', ut = o.ut || 1, vt = o.vt || 1;
    const slope = r0 - r1;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * 2 * PI, a1 = (i + 1) / seg * 2 * PI;
      const pt = (a, r, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
      const nm = a => norm3([Math.cos(a) * h, slope, Math.sin(a) * h]);
      quadV([pt(a0, r0, y0), nm(a0), [i / seg * ut, 0]], [pt(a1, r0, y0), nm(a1), [(i + 1) / seg * ut, 0]],
        [pt(a1, r1, y0 + h), nm(a1), [(i + 1) / seg * ut, h * vt]], [pt(a0, r1, y0 + h), nm(a0), [i / seg * ut, h * vt]], mat, col, e);
      if ((caps === 'both' || caps === 'top') && r1 > 0) {
        const y = y0 + h, cu = a => [0.5 + Math.cos(a) * 0.5, 0.5 - Math.sin(a) * 0.5];
        for (const v of [[[cx, y, cz], [0.5, 0.5]], [pt(a1, r1, y), cu(a1)], [pt(a0, r1, y), cu(a0)]]) vert(o.capMat || mat, v[0], [0, 1, 0], v[1], o.capCol ? C(o.capCol) : col, o.capE ?? e);
      }
      if ((caps === 'both' || caps === 'bottom') && r0 > 0) {
        for (const v of [[cx, y0, cz], pt(a0, r0, y0), pt(a1, r0, y0)]) vert(mat, v, [0, -1, 0], [0.5, 0.5], col, e);
      }
    }
  }
  function sph(cx, cy, cz, rx, ry, rz, mat, col, o = {}) {
    col = C(col); const seg = o.seg || 16, rings = o.rings || 10, e = o.e || 0, us = o.us || 1, vs = o.vs || 1, jit = o.jit || 0, js = jit ? rnd() * 97 : 0;
    const bump = (i, j) => { if (!jit) return 1; const a = j === 0 || j === rings ? 0 : i % seg, h = Math.sin(a * 12.9898 + j * 78.233 + js) * 43758.5453; return 1 + jit * (h - Math.floor(h) - 0.5); };
    const P = (i, j) => {
      const th = i / seg * 2 * PI, ph = j / rings * PI - PI / 2, k = bump(i, j);
      const x = Math.cos(ph) * Math.cos(th), y = Math.sin(ph), z = Math.cos(ph) * Math.sin(th);
      return [[cx + x * rx * k, cy + y * ry * k, cz + z * rz * k], norm3([x / rx, y / ry, z / rz]), [i / seg * us, j / rings * vs]];
    };
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) quadV(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), mat, col, e);
  }
  // A cylinder between two points.
  function tube(a, b, r0, r1, mat, col, o = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]);
    const y = d.map(v => v / L), h = Math.abs(y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const x = norm3(cross(h, y)), z = cross(x, y);
    withT(a, [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]], () => cyl(0, 0, 0, r0, r1, L, mat, col, {seg:10, ...o}));
  }
  function ring(c, R, r, axis, mat, col, n = 18) {
    for (let i = 0; i < n; i++) {
      const p = k => { const a = k / n * 2 * PI, u = Math.cos(a) * R, v = Math.sin(a) * R; return axis === 'z' ? [c[0] + u, c[1] + v, c[2]] : [c[0], c[1] + v, c[2] + u]; };
      tube(p(i), p(i + 1), r, r, mat, col, {seg:6, caps:'none'});
    }
  }
  // Vertical picture panel. face: direction the picture looks toward.
  function panel(cx, y0, cz, w, h, face, mat, col = '#ffffff', e = 0, uv = [0, 0, 1, 1]) {
    const hw = w / 2, [u0, v0, u1, v1] = uv;
    const P = {
      '-z':[[cx - hw, y0, cz], [cx + hw, y0, cz], [0, 0, -1]],
      '+z':[[cx + hw, y0, cz], [cx - hw, y0, cz], [0, 0, 1]],
      '-x':[[cx, y0, cz + hw], [cx, y0, cz - hw], [-1, 0, 0]],
      '+x':[[cx, y0, cz - hw], [cx, y0, cz + hw], [1, 0, 0]]
    }[face];
    const [a, b, n] = P;
    quad(a, b, [b[0], y0 + h, b[2]], [a[0], y0 + h, a[2]], n, mat, col, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], e);
  }
  function decal(x0, z0, x1, z1, y, mat, col, alpha) {
    quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0], mat, col, undefined, alpha);
  }
  const shadowBlob = (x, z, w, d, a = 0.45, y = 0.004) => decal(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y, 'shadow', '#000000', a * 0.6);

  // ---------------------------------------------------------------- props
  function pottedPlant(x, y, z, s, kind = 'monstera', pot = '#c7785a') {
    cyl(x, y, z, 0.14 * s, 0.19 * s, 0.34 * s, 'grain', pot, {caps:'bottom'});
    cyl(x, y + 0.3 * s, z, 0.185 * s, 0.185 * s, 0.035 * s, 'grain', pot, {caps:'none'});
    cyl(x, y + 0.29 * s, z, 0.17 * s, 0.17 * s, 0.01, 'white', '#4a3a2e', {caps:'top'});
    const greens = ['#4f7d4a', '#5e8f55', '#3f6c43', '#6b9a5d'];
    if (kind === 'snake') {
      for (let i = 0; i < 9; i++) {
        const a = i * 2.39, d = 0.05 * s * (i % 3);
        withT([x + Math.cos(a) * d, y + 0.3 * s, z + Math.sin(a) * d], mul3(rotY(a), rotX((rnd() - 0.5) * 0.35)), () =>
          sph(0, 0.32 * s * (0.8 + rnd() * 0.5), 0, 0.045 * s, 0.36 * s * (0.8 + rnd() * 0.4), 0.012 * s, 'leaf', pick(['#4d7a49', '#6c8f4f', '#3e6a44']), {seg:8, rings:8}));
      }
      return;
    }
    if (kind === 'bush') {
      for (let i = 0; i < 6; i++) { const a = i * 1.1; sph(x + Math.cos(a) * 0.12 * s, y + (0.48 + (i % 3) * 0.1) * s, z + Math.sin(a) * 0.12 * s, 0.2 * s, 0.17 * s, 0.2 * s, 'leaf', pick(greens), {seg:10, rings:7, us:2, vs:2}); }
      return;
    }
    const n = kind === 'small' ? 6 : 10;
    for (let i = 0; i < n; i++) {
      const a = i * 2.39 + rnd() * 0.4, lift = (0.35 + rnd() * 0.75) * s, out = (0.12 + rnd() * 0.2) * s;
      const c = [x + Math.cos(a) * out, y + 0.3 * s + lift, z + Math.sin(a) * out];
      tube([x + Math.cos(a) * 0.03 * s, y + 0.3 * s, z + Math.sin(a) * 0.03 * s], c, 0.008 * s + 0.004, 0.006 * s + 0.003, 'white', '#5f7f4f', {caps:'none', seg:6});
      const yaw = Math.atan2(Math.cos(a), Math.sin(a));
      withT(c, mul3(rotY(yaw), rotX(0.35 + rnd() * 0.5)), () =>
        sph(0, 0, 0.1 * s, 0.13 * s, 0.014 * s, 0.17 * s, 'leaf', pick(greens), {seg:12, rings:6, us:2}));
    }
  }
  function frame(cx, y0, cz, w, h, face, mat, frameCol = '#6b4f3a') {
    const sx = face === '-z' || face === '+z';
    const d = face[0] === '-' ? -1 : 1;
    if (sx) rbox(cx - w / 2 - 0.04, y0 - 0.04, cz - (d > 0 ? 0 : 0.03), cx + w / 2 + 0.04, y0 + h + 0.04, cz + (d > 0 ? 0.03 : 0), 0.01, 'grain', frameCol);
    else rbox(cx - (d > 0 ? 0 : 0.03), y0 - 0.04, cz - w / 2 - 0.04, cx + (d > 0 ? 0.03 : 0), y0 + h + 0.04, cz + w / 2 + 0.04, 0.01, 'grain', frameCol);
    const off = 0.032 * d;
    panel(sx ? cx : cx + off, y0, sx ? cz + off : cz, w, h, face, mat);
  }
  function curtain(x0, x1, y0, y1, z, col, folds = 5) {
    col = C(col); const n = 28, amp = 0.045;
    const f = t => z - Math.sin(t * folds * 2 * PI) * amp;
    const df = t => -Math.cos(t * folds * 2 * PI) * amp * folds * 2 * PI / (x1 - x0);
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, xa = lerp(x0, x1, t0), xb = lerp(x1, x0, 1 - t1);
      const na = norm3([df(t0), 0, -1]), nb = norm3([df(t1), 0, -1]);
      quadV([[xa, y0, f(t0)], na, [t0 * 3, 0]], [[xb, y0, f(t1)], nb, [t1 * 3, 0]], [[xb, y1, f(t1)], nb, [t1 * 3, 2]], [[xa, y1, f(t0)], na, [t0 * 3, 2]], 'fabric', col, 0);
    }
  }
  function holeWall(x0, x1, y0, y1, z0, z1, hx0, hx1, hy0, hy1, mat, col) {
    box(x0, y0, z0, hx0, y1, z1, mat, col, {tile:3}); box(hx1, y0, z0, x1, y1, z1, mat, col, {tile:3});
    box(hx0, y0, z0, hx1, hy0, z1, mat, col, {tile:3}); box(hx0, hy1, z0, hx1, y1, z1, mat, col, {tile:3});
  }
  function windowUnit(x0, x1, y0, y1, z, face, mat, depth = 0.09) {
    const d = face === '-z' ? -1 : 1, fc = '#f7f4ee';
    // The outside view sits a little beyond the opening, so it shifts with the viewer like real scenery.
    const back = z - d * 1.7, bw = (x1 - x0) + 4.4, bh = (y1 - y0) + 3.2;
    panel((x0 + x1) / 2, (y0 + y1) / 2 - bh / 2, back, bw, bh, face, mat, '#ffffff', 0.9);
    quad([x0, y0, z - d * 0.07], [x1, y0, z - d * 0.07], [x1, y1, z - d * 0.07], [x0, y1, z - d * 0.07], [0, 0, d], 'pane', '#dfeaf0', undefined, 0.07);
    const zz = d < 0 ? [z - depth, z] : [z, z + depth];
    const t = 0.07;
    rbox(x0 - t, y1, zz[0], x1 + t, y1 + t, zz[1], 0.012, 'white', fc);
    rbox(x0 - t, y0 - t, zz[0], x1 + t, y0, zz[1], 0.012, 'white', fc);
    rbox(x0 - t, y0, zz[0], x0, y1, zz[1], 0.012, 'white', fc);
    rbox(x1, y0, zz[0], x1 + t, y1, zz[1], 0.012, 'white', fc);
    const mx = (x0 + x1) / 2, my = lerp(y0, y1, 0.62);
    rbox(mx - 0.025, y0, zz[0] + 0.02 * d, mx + 0.025, y1, zz[1] - 0.03 * d, 0.008, 'white', fc);
    rbox(x0, my - 0.025, zz[0] + 0.02 * d, x1, my + 0.025, zz[1] - 0.03 * d, 0.008, 'white', fc);
    const sz = d < 0 ? [z - 0.2, z] : [z, z + 0.2];
    rbox(x0 - 0.12, y0 - t - 0.05, sz[0], x1 + 0.12, y0 - t + 0.005, sz[1], 0.015, 'white', '#f4efe6');
    return {mx, my};
  }

  // ---------------------------------------------------------------- characters
  function limbs(a, b, r, col) { tube(a, b, r, r * 0.92, 'fabric', col, {seg:10}); sph(b[0], b[1], b[2], r * 0.95, r * 0.95, r * 0.95, 'fabric', col, {seg:10, rings:6}); }
  function person(spec) {
    const mesh = newMesh(); const prev = M; M = mesh;
    const {skin = '#f0c4a0', hair, top, shirt, pants, shoes = '#3b3532', pose = 'down', hairStyle, s = 1} = spec;
    withT([0, 0, 0], scl(s), () => {
      for (const sx of [-1, 1]) {
        rbox(sx * 0.085 - 0.055, 0, -0.07, sx * 0.085 + 0.055, 0.075, 0.14, 0.03, 'white', shoes);
        tube([sx * 0.085, 0.06, 0], [sx * 0.09, 0.84, 0], 0.068, 0.078, 'fabric', pants, {caps:'none'});
      }
      rbox(-0.17, 0.74, -0.11, 0.17, 0.94, 0.11, 0.07, 'fabric', pants);
      rbox(-0.205, 0.86, -0.125, 0.205, 1.4, 0.125, 0.09, 'fabric', top);
      if (shirt) rbox(-0.075, 0.97, 0.06, 0.075, 1.38, 0.132, 0.03, 'fabric', shirt);
      if (spec.apron) { rbox(-0.17, 0.72, 0.1, 0.17, 1.28, 0.14, 0.02, 'fabric', spec.apron); }
      for (const sx of [-1, 1]) sph(sx * 0.2, 1.33, 0, 0.085, 0.075, 0.09, 'fabric', top, {seg:12, rings:8});
      cyl(0, 1.36, 0, 0.048, 0.045, 0.1, 'white', skin, {caps:'none'});
      const sh = sx => [sx * 0.225, 1.32, 0];
      if (pose === 'mug') {
        for (const sx of [-1, 1]) {
          const el = [sx * 0.25, 1.06, 0.04], hd = [sx * 0.06, 1.1, 0.21];
          limbs(sh(sx), el, 0.06, top); limbs(el, hd, 0.052, top); sph(hd[0], hd[1], hd[2], 0.045, 0.04, 0.05, 'white', skin, {seg:10, rings:6});
        }
        cyl(0, 1.06, 0.24, 0.045, 0.045, 0.1, 'white', '#f3efe6', {capCol:'#6b4a2f', capMat:'white'});
      } else if (pose === 'crossed') {
        for (const sx of [-1, 1]) {
          const el = [sx * 0.26, 1.07, 0.07], hd = [-sx * 0.13, 1.15 + sx * 0.02, 0.17];
          limbs(sh(sx), el, 0.062, top); limbs(el, hd, 0.055, top); sph(hd[0], hd[1], hd[2], 0.045, 0.04, 0.048, 'white', skin, {seg:10, rings:6});
        }
      } else {
        for (const sx of [-1, 1]) {
          const el = [sx * 0.255, 1.05, -0.01], hd = [sx * 0.235, 0.84, 0.05];
          limbs(sh(sx), el, 0.06, top); limbs(el, hd, 0.054, top);
          if (pose !== 'pockets') sph(hd[0], hd[1] - 0.04, hd[2], 0.045, 0.055, 0.045, 'white', skin, {seg:10, rings:6});
        }
      }
      const hy = 1.54;
      sph(0, hy, 0, 0.105, 0.125, 0.112, 'white', skin, {seg:18, rings:12});
      sph(0, hy - 0.02, 0.112, 0.016, 0.022, 0.016, 'white', mixc(C(skin), [0.75, 0.5, 0.4], 0.15), {seg:8, rings:6});
      for (const sx of [-1, 1]) {
        sph(sx * 0.04, hy + 0.012, 0.1, 0.012, 0.014, 0.008, 'white', '#2a2420', {seg:8, rings:6});
        sph(sx * 0.107, hy - 0.005, 0, 0.018, 0.03, 0.02, 'white', skin, {seg:8, rings:6});
        if (spec.blush) sph(sx * 0.062, hy - 0.035, 0.088, 0.022, 0.012, 0.01, 'white', '#e79a88', {seg:8, rings:5});
      }
      sph(0, hy - 0.062, 0.1, 0.026, 0.006, 0.008, 'white', '#a65e52', {seg:8, rings:4});
      if (hairStyle === 'curly') {
        sph(0, hy + 0.035, -0.02, 0.122, 0.118, 0.122, 'leaf', hair, {seg:16, rings:10});
        for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; sph(Math.cos(a) * 0.105, hy + 0.06 + (i % 2) * 0.03, Math.sin(a) * 0.1 - 0.025, 0.045, 0.045, 0.045, 'leaf', hair, {seg:8, rings:6}); }
      } else if (hairStyle === 'fringe') {
        sph(0, hy + 0.035, -0.022, 0.118, 0.12, 0.12, 'leaf', hair, {seg:16, rings:10});
        withT([0, hy + 0.09, 0.05], rotX(-0.5), () => sph(0.01, 0, 0, 0.1, 0.035, 0.07, 'leaf', hair, {seg:12, rings:6}));
        for (const sx of [-1, 1]) ring([sx * 0.042, hy + 0.012, 0.118], 0.03, 0.004, 'z', 'metal', '#2a2a2a', 12);
        tube([-0.012, hy + 0.014, 0.118], [0.012, hy + 0.014, 0.118], 0.004, 0.004, 'metal', '#2a2a2a', {caps:'none', seg:5});
      } else if (hairStyle === 'cap') {
        sph(0, hy + 0.05, -0.01, 0.118, 0.085, 0.122, 'fabric', spec.cap, {seg:16, rings:10});
        rbox(-0.09, hy + 0.045, 0.07, 0.09, hy + 0.062, 0.2, 0.008, 'fabric', spec.cap);
        sph(0, hy - 0.01, -0.04, 0.11, 0.08, 0.1, 'leaf', hair, {seg:12, rings:8});
      } else {
        sph(0, hy + 0.03, -0.03, 0.115, 0.112, 0.116, 'leaf', hair, {seg:16, rings:10});
      }
    });
    M = prev; return mesh;
  }
  function marker() {
    const mesh = newMesh(); const prev = M; M = mesh;
    sph(0, 0, 0, 0.09, 0.14, 0.09, 'white', '#ffffff', {seg:4, rings:2, e:0.65});
    M = prev; return mesh;
  }
  function phoneProp() {
    const mesh = newMesh(); const prev = M; M = mesh;
    rbox(-0.045, 0, -0.09, 0.045, 0.012, 0.09, 0.006, 'glass', '#22252a');
    quad([-0.039, 0.0125, -0.083], [0.039, 0.0125, -0.083], [0.039, 0.0125, 0.083], [-0.039, 0.0125, 0.083], [0, 1, 0], 'phoneScreen', '#ffffff', [[1, 0], [0, 0], [0, 1], [1, 1]], 0.9);
    M = prev; return mesh;
  }

  // ---------------------------------------------------------------- scenes
  const meshes = {}, blockers = {home:[], street:[]};
  const HOME = {L:-4.7, R:4.7, N:-2.55, F:6.55, H:3.0};
  function buildHome() {
    M = meshes.home = newMesh();
    const {L, R, N, F, H} = HOME, wall = '#efe6d6';
    box(L - 0.2, -0.1, N - 0.2, R + 0.2, 0, F + 0.2, 'wood', '#ffffff', {tile:2.4});
    box(L - 0.2, H, N - 0.2, R + 0.2, H + 0.1, F + 0.2, 'plaster', '#f6f3ec', {tile:3});
    // Far and near walls have real openings, so sunlight and the view come through the windows.
    holeWall(L - 0.15, R + 0.15, 0, H, F, F + 0.15, -4.1, -1.0, 0.95, 2.55, 'plaster', wall);
    holeWall(L - 0.15, R + 0.15, 0, H, N - 0.15, N, -1.45, 1.2, 0.95, 2.4, 'plaster', wall);
    box(L - 0.15, 0, N, L, H, F, 'plaster', '#cfd9c8', {tile:3});
    box(R, 0, N, R + 0.15, H, F, 'plaster', wall, {tile:3});
    const trim = '#f6f1e8';
    box(L, 0, F - 0.02, R, 0.1, F, 'grain', trim); box(L, 0, N, R, 0.1, N + 0.02, 'grain', trim);
    box(L, 0, N, L + 0.02, 0.1, F, 'grain', trim); box(R - 0.02, 0, N, R, 0.1, F, 'grain', trim);
    box(L, H - 0.06, F - 0.03, R, H, F, 'white', trim); box(L, H - 0.06, N, R, H, N + 0.03, 'white', trim);
    box(L, H - 0.06, N, L + 0.03, H, F, 'white', trim); box(R - 0.03, H - 0.06, N, R, H, F, 'white', trim);

    // Far wall: big window above the sofa, with sheer curtains and sunlight on the boards.
    const wx0 = -4.1, wx1 = -1.0, wy0 = 0.95, wy1 = 2.55;
    windowUnit(wx0, wx1, wy0, wy1, F, '-z', 'window');
    tube([wx0 - 0.55, 2.78, F - 0.13], [wx1 + 0.55, 2.78, F - 0.13], 0.016, 0.016, 'metal', '#c9b28a');
    curtain(wx0 - 0.5, wx0 + 0.12, 0.3, 2.76, F - 0.14, '#efe5d2');
    curtain(wx1 - 0.12, wx1 + 0.5, 0.3, 2.76, F - 0.14, '#efe5d2');

    // Sofa.
    const sofa = '#8fa58a';
    shadowBlob(-2.05, 5.7, 4.6, 1.9, 0.5);
    for (const x of [-3.75, -0.35]) for (const z of [5.12, 6.18]) cyl(x, 0, z, 0.03, 0.04, 0.14, 'grain', '#6e5039');
    rbox(-3.92, 0.12, 5.05, -0.18, 0.46, 6.32, 0.08, 'fabric', sofa, {tile:0.6});
    rbox(-3.8, 0.4, 5.95, -0.3, 0.98, 6.32, 0.1, 'fabric', sofa, {tile:0.6});
    rbox(-3.98, 0.12, 5.02, -3.62, 0.72, 6.34, 0.12, 'fabric', sofa, {tile:0.6});
    rbox(-0.48, 0.12, 5.02, -0.12, 0.72, 6.34, 0.12, 'fabric', sofa, {tile:0.6});
    for (const [a, b] of [[-3.62, -2.06], [-2.04, -0.48]]) {
      rbox(a, 0.42, 5.1, b, 0.62, 6.0, 0.08, 'fabric', '#9bb096', {tile:0.6});
      rbox(a + 0.03, 0.58, 5.8, b - 0.03, 0.98, 6.06, 0.1, 'fabric', '#9bb096', {tile:0.6});
    }
    withT([-3.25, 0.82, 5.68], mul3(rotX(-0.3), rotZ(0.12)), () => rbox(-0.22, -0.2, -0.07, 0.22, 0.2, 0.07, 0.07, 'fabric', '#e3b55a', {tile:0.4}));
    withT([-0.85, 0.8, 5.7], mul3(rotX(-0.28), rotZ(-0.15)), () => rbox(-0.2, -0.19, -0.065, 0.2, 0.19, 0.065, 0.065, 'plaid', '#ffffff', {tile:0.4}));
    rbox(-1.1, 0.6, 5.25, -0.5, 0.64, 5.95, 0.02, 'plaid', '#ffffff', {tile:0.5});

    // Rug and coffee table; the phone rests here whenever it is put down.
    box(-3.95, 0, 1.75, 0.45, 0.008, 4.62, 'fabric', '#e6d9c2', {tile:1, skip:'-y+y'});
    const rugUV = [[0, 0], [1, 0], [1, 1], [0, 1]];
    quad([-3.95, 0.0082, 1.75], [0.45, 0.0082, 1.75], [0.45, 0.0082, 4.62], [-3.95, 0.0082, 4.62], [0, 1, 0], 'rug', '#ffffff', rugUV);
    shadowBlob(-1.65, 3.25, 2.9, 1.5, 0.42, 0.012);
    for (const x of [-2.7, -0.62]) for (const z of [2.88, 3.62]) cyl(x, 0, z, 0.03, 0.04, 0.42, 'grain', '#8a6446');
    rbox(-2.85, 0.42, 2.74, -0.46, 0.48, 3.76, 0.02, 'grain', '#c69a6c');
    rbox(-2.72, 0.12, 2.86, -0.6, 0.15, 3.64, 0.01, 'grain', '#b88d63');
    rbox(-2.55, 0.48, 3.0, -2.15, 0.52, 3.28, 0.006, 'white', '#7f958b');
    rbox(-2.52, 0.52, 3.02, -2.18, 0.55, 3.26, 0.006, 'white', '#d8b98f');
    rbox(-2.5, 0.55, 3.04, -2.22, 0.575, 3.24, 0.006, 'white', '#b85d4c');
    cyl(-1.0, 0.48, 3.1, 0.07, 0.07, 0.006, 'white', '#f2ede2');
    cyl(-1.0, 0.486, 3.1, 0.035, 0.045, 0.075, 'white', '#f6f2ea', {capCol:'#8a5a33'});
    pottedPlant(-0.75, 0.48, 3.45, 0.38, 'small', '#e9e2d6');

    // Floor lamp.
    shadowBlob(0.48, 5.62, 0.8, 0.8, 0.4);
    cyl(0.48, 0, 5.62, 0.17, 0.16, 0.03, 'metal', '#3c3a36');
    cyl(0.48, 0.03, 5.62, 0.016, 0.016, 1.45, 'metal', '#3c3a36', {caps:'none'});
    cyl(0.48, 1.42, 5.62, 0.28, 0.17, 0.36, 'fabric', '#f5e7cc', {e:2, caps:'none'});

    // Bookshelf.
    const sx0 = 0.79, sx1 = 2.12, sz0 = 5.98, sz1 = 6.5, sh = 2.1, wc = '#8b6a4e';
    shadowBlob(1.45, 6.1, 1.8, 0.9, 0.4);
    box(sx0, 0, sz0, sx0 + 0.04, sh, sz1, 'grain', wc); box(sx1 - 0.04, 0, sz0, sx1, sh, sz1, 'grain', wc);
    box(sx0, sh - 0.04, sz0, sx1, sh, sz1, 'grain', wc); box(sx0, 0, sz1 - 0.02, sx1, sh, sz1, 'grain', '#7a5c43');
    const books = ['#b85d4c', '#7f958b', '#d8b98f', '#5c6f85', '#e3b55a', '#8c6f9b', '#f2ede2', '#6b8f71', '#c98e6d', '#3f5560'];
    for (let r = 0; r < 4; r++) {
      const y = 0.06 + r * 0.52;
      box(sx0 + 0.04, y - 0.03, sz0, sx1 - 0.04, y, sz1 - 0.02, 'grain', wc);
      let x = sx0 + 0.06;
      while (x < sx1 - 0.1) {
        const bw = 0.03 + rnd() * 0.035, bh = 0.18 + rnd() * 0.12, bd = 0.17 + rnd() * 0.08;
        if (r === 1 && x > sx0 + 0.7 && x < sx0 + 1.0) { pottedPlant(x + 0.12, y, sz0 + 0.24, 0.28, 'bush', '#f0ebe0'); x += 0.3; continue; }
        if (r === 3 && x > sx0 + 0.55 && x < sx0 + 0.65) { rbox(x, y, sz0 + 0.1, x + 0.26, y + 0.16, sz0 + 0.42, 0.01, 'white', '#d9c7a9'); x += 0.3; continue; }
        rbox(x, y, sz1 - 0.02 - bd, x + bw, y + bh, sz1 - 0.02, 0.004, 'white', pick(books));
        x += bw + 0.004;
      }
    }

    // Front door, mat and a plant.
    rbox(2.68, 0, F - 0.06, 4.06, 2.52, F, 0.012, 'white', '#f3eee4');
    panel(3.37, 0, F - 0.065, 1.2, 2.42, '-z', 'doorHome', '#ffffff');
    sph(3.85, 1.05, F - 0.1, 0.035, 0.035, 0.04, 'metal', '#caa25a');
    rbox(3.79, 1.03, F - 0.1, 3.95, 1.07, F - 0.08, 0.01, 'metal', '#caa25a');
    rbox(2.9, 0, 5.6, 3.85, 0.018, 6.2, 0.008, 'fabric', '#8a6b4f', {tile:0.3});
    pottedPlant(2.42, 0, 6.08, 0.9, 'snake', '#e7e1d5');
    shadowBlob(2.42, 6.08, 0.7, 0.7, 0.4);

    // Left wall: sideboard with record player, art and a tall plant.
    shadowBlob(-4.35, 3.38, 0.9, 2.2, 0.38);
    for (const z of [2.52, 4.22]) for (const x of [-4.6, -4.18]) cyl(x, 0, z, 0.02, 0.025, 0.18, 'grain', '#6e5039');
    rbox(-4.66, 0.18, 2.43, -4.12, 0.85, 4.32, 0.02, 'grain', '#b78f6d');
    for (const z of [2.9, 3.85]) rbox(-4.13, 0.25, z - 0.4, -4.11, 0.78, z + 0.4, 0.005, 'grain', '#a98263');
    rbox(-4.55, 0.85, 2.75, -4.22, 0.95, 3.4, 0.015, 'white', '#3a3330');
    cyl(-4.385, 0.95, 3.02, 0.13, 0.13, 0.01, 'record', '#ffffff', {capMat:'record'});
    tube([-4.27, 0.97, 3.32], [-4.33, 0.98, 3.08], 0.006, 0.006, 'metal', '#c9c4bb');
    pottedPlant(-4.38, 0.85, 3.95, 0.5, 'bush', '#e2d6c2');
    frame(L + 0.01, 1.4, 3.3, 1.0, 0.8, '+x', 'print');
    pottedPlant(-4.15, 0, 0.6, 1.15, 'monstera', '#c7785a');
    shadowBlob(-4.15, 0.6, 1.1, 1.1, 0.4);

    // Right wall: cabinet, art and a plant.
    shadowBlob(4.38, 2.85, 0.9, 1.9, 0.38);
    rbox(4.13, 0, 2.05, 4.66, 0.72, 3.68, 0.02, 'grain', '#c9a57f');
    for (const z of [2.45, 3.25]) sph(4.12, 0.52, z, 0.015, 0.015, 0.015, 'metal', '#caa25a');
    pottedPlant(4.42, 0.72, 2.6, 0.5, 'small', '#ffffff');
    frame(R - 0.01, 1.35, 2.95, 0.6, 0.85, '-x', 'print2');
    rbox(4.5, 0.72, 3.15, 4.62, 0.98, 3.5, 0.01, 'white', '#c8463a');

    // Near wall: second window and radiator.
    windowUnit(-1.45, 1.2, 0.95, 2.4, N, '+z', 'window2');
    curtain(-1.95, -1.3, 0.3, 2.62, N + 0.14, '#d9a48c', 4);
    curtain(1.05, 1.7, 0.3, 2.62, N + 0.14, '#d9a48c', 4);
    tube([-2.0, 2.64, N + 0.13], [1.75, 2.64, N + 0.13], 0.014, 0.014, 'metal', '#c9b28a');
    rbox(-1.2, 0.12, N + 0.02, 0.95, 0.7, N + 0.14, 0.02, 'metal', '#f1efe9');
    for (let x = -1.15; x < 0.9; x += 0.1) rbox(x, 0.14, N + 0.13, x + 0.05, 0.68, N + 0.16, 0.01, 'metal', '#f4f2ec');
    withT([2.6, 2.15, N + 0.01], rotX(PI / 2), () => {
      cyl(0, 0, 0, 0.19, 0.19, 0.04, 'white', '#3e3b36', {capMat:'clock', capCol:'#ffffff', seg:28});
    });

    // Bed corner.
    shadowBlob(-3.6, -1.65, 2.6, 2.0, 0.45);
    rbox(L + 0.02, 0, -2.5, L + 0.12, 1.15, -0.8, 0.03, 'grain', '#9c7656');
    rbox(-4.62, 0.1, -2.45, -2.5, 0.38, -0.85, 0.04, 'grain', '#b48d68');
    rbox(-4.58, 0.36, -2.41, -2.55, 0.6, -0.89, 0.07, 'fabric', '#f6f3ee');
    rbox(-3.95, 0.52, -2.46, -2.48, 0.68, -0.84, 0.07, 'fabric', '#8fa7bf', {tile:0.6});
    rbox(-3.98, 0.6, -2.44, -3.75, 0.69, -0.86, 0.03, 'fabric', '#f6f3ee');
    for (const z of [-2.12, -1.18]) withT([-4.32, 0.7, z], rotZ(-0.25), () => rbox(-0.15, -0.08, -0.32, 0.15, 0.08, 0.32, 0.07, 'fabric', '#fbf8f1'));
    rbox(-3.4, 0.66, -2.2, -2.9, 0.7, -1.4, 0.02, 'plaid', '#ffffff', {tile:0.4});
    rbox(-4.66, 0, -0.75, -4.16, 0.55, -0.3, 0.02, 'grain', '#b48d68');
    rbox(-4.6, 0.3, -0.71, -4.62, 0.5, -0.34, 0.005, 'grain', '#a98263');
    cyl(-4.42, 0.55, -0.52, 0.06, 0.04, 0.18, 'white', '#efe9dd');
    sph(-4.42, 0.8, -0.52, 0.11, 0.1, 0.11, 'fabric', '#f8ead0', {e:2});

    // Desk corner with a laptop.
    shadowBlob(4.05, -1.85, 1.6, 1.6, 0.42);
    rbox(3.55, 0.72, -2.47, 4.66, 0.76, -1.22, 0.015, 'grain', '#d6b48c');
    for (const x of [3.6, 4.6]) for (const z of [-2.42, -1.28]) cyl(x, 0, z, 0.022, 0.022, 0.72, 'metal', '#3c3a36');
    rbox(3.9, 0.76, -2.0, 4.25, 0.775, -1.6, 0.008, 'metal', '#b9bcc0');
    withT([4.28, 0.775, -1.8], rotZ(1.35), () => {
      rbox(0, -0.008, -0.2, 0.25, 0.01, 0.2, 0.006, 'metal', '#b9bcc0');
      quad([0.012, 0.0105, 0.185], [0.012, 0.0105, -0.185], [0.238, 0.0105, -0.185], [0.238, 0.0105, 0.185], [0, 1, 0], 'laptop', '#ffffff', [[0, 0], [1, 0], [1, 1], [0, 1]], 0.85);
    });
    cyl(3.72, 0.76, -2.25, 0.045, 0.045, 0.1, 'white', '#c8463a', {capCol:'#5a3a22'});
    rbox(2.95, 0.44, -2.1, 3.45, 0.5, -1.5, 0.04, 'fabric', '#d9a066');
    rbox(2.92, 0.5, -2.12, 2.99, 1.0, -1.48, 0.03, 'fabric', '#d9a066');
    for (const x of [3.0, 3.4]) for (const z of [-2.05, -1.55]) cyl(x, 0, z, 0.018, 0.018, 0.45, 'metal', '#3c3a36');

    cyl(0, H - 0.05, 2.0, 0.36, 0.36, 0.05, 'white', '#f7f2e8', {e:2});
    blockers.home = [[-3.99, 4.95, -0.1, 6.4], [-2.92, 2.65, -0.38, 3.86], [0.69, 5.9, 2.21, 6.5], [-4.67, 2.32, -4.05, 4.45], [-4.6, 0.15, -3.7, 1.05],
      [4.02, 1.94, 4.66, 3.79], [0.2, 5.35, 0.78, 5.9], [2.12, 5.78, 2.72, 6.38], [-4.7, -2.55, -2.45, -0.8], [-4.7, -0.8, -4.1, -0.25],
      [3.5, -2.55, 4.7, -1.17], [2.88, -2.18, 3.5, -1.42], [-1.3, -2.55, 1.05, -2.3]];
  }

  const units = [
    {id:'neighbor1', cx:-4.6, wall:'#ecd2bf', door:'door101', awn:'awning0'},
    {id:'neighbor2', cx:0.4, wall:'#d3e0d6', door:'door102', awn:'awning1'},
    {id:'neighbor3', cx:5.4, wall:'#e0d8e6', door:'door103', awn:'awning2'}
  ];
  const SUN_STREET = norm3([-0.45, 0.78, -0.42]);
  function tree(x, z, s = 1) {
    tube([x, -0.02, z], [x + 0.08 * s, 2.7 * s, z + 0.04], 0.17 * s, 0.12 * s, 'bark', '#ffffff', {seg:12, ut:2, vt:1.2});
    const crown = [x + 0.08 * s, 2.6 * s, z + 0.04];
    for (const [dx, dy, dz] of [[0.9, 1.2, 0.3], [-0.8, 1.1, -0.2], [0.1, 1.4, -0.8], [-0.2, 1.3, 0.8]]) tube(crown, [crown[0] + dx * s, crown[1] + dy * s, crown[2] + dz * s], 0.09 * s, 0.05 * s, 'bark', '#ffffff', {seg:8});
    const greens = ['#6b9a55', '#5a8a4c', '#7fae63', '#4f7d45', '#8bb86b'];
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39, d = Math.sqrt(i / 26) * 1.55 * s, h = 1.0 + rnd() * 1.5 - d * 0.35;
      const r = (0.55 + rnd() * 0.35) * s;
      sph(crown[0] + Math.cos(a) * d, crown[1] + h * s, crown[2] + Math.sin(a) * d * 0.85, r, r * 0.8, r, 'leaf', pick(greens), {seg:12, rings:8, us:2, vs:1.5, jit:0.35});
    }
    rbox(x - 0.6, -0.04, z - 0.6, x + 0.6, 0.05, z + 0.6, 0.02, 'paving', '#bdb7ab', {tile:1});
    quad([x - 0.52, 0.053, z - 0.52], [x + 0.52, 0.053, z - 0.52], [x + 0.52, 0.053, z + 0.52], [x - 0.52, 0.053, z + 0.52], [0, 1, 0], 'leaf', '#5b4a3a', [[0, 0], [2, 0], [2, 2], [0, 2]]);
    shadowBlob(x, z, 1.6 * s, 1.6 * s, 0.35, 0.006);
  }
  function bench(x, z) {
    const wood = '#b07b52';
    shadowBlob(x, z, 2.0, 0.9, 0.35);
    for (const dx of [-0.7, 0.7]) {
      rbox(x + dx - 0.03, 0, z - 0.22, x + dx + 0.03, 0.42, z - 0.16, 0.01, 'metal', '#3d4743');
      rbox(x + dx - 0.03, 0, z + 0.16, x + dx + 0.03, 0.42, z + 0.22, 0.01, 'metal', '#3d4743');
      rbox(x + dx - 0.03, 0.4, z - 0.26, x + dx + 0.03, 0.92, z - 0.2, 0.01, 'metal', '#3d4743');
    }
    for (let i = 0; i < 3; i++) rbox(x - 0.9, 0.42, z - 0.24 + i * 0.16, x + 0.9, 0.46, z - 0.1 + i * 0.16, 0.012, 'grain', wood);
    for (let i = 0; i < 2; i++) rbox(x - 0.9, 0.58 + i * 0.17, z - 0.27, x + 0.9, 0.7 + i * 0.17, z - 0.23, 0.012, 'grain', wood);
  }
  function lampPost(x, z) {
    tube([x, 0, z], [x, 4.3, z], 0.07, 0.05, 'metal', '#3f4a45', {seg:12});
    tube([x, 4.25, z], [x, 4.45, z + 0.7], 0.035, 0.035, 'metal', '#3f4a45', {seg:8});
    rbox(x - 0.18, 4.32, z + 0.55, x + 0.18, 4.48, z + 1.0, 0.04, 'metal', '#3f4a45');
    quad([x - 0.15, 4.315, z + 0.58], [x + 0.15, 4.315, z + 0.58], [x + 0.15, 4.315, z + 0.97], [x - 0.15, 4.315, z + 0.97], [0, -1, 0], 'white', '#fff1cf', undefined, 2);
    shadowBlob(x, z, 0.5, 0.5, 0.4);
  }
  function bike(x, z, col) {
    for (const dx of [-0.52, 0.52]) { ring([x + dx, 0.34, z], 0.32, 0.022, 'z', 'white', '#2a2a2a'); tube([x + dx, 0.34, z - 0.02], [x + dx, 0.34, z + 0.02], 0.03, 0.03, 'metal', '#999'); }
    const p = (dx, y) => [x + dx, y, z];
    for (const [a, b] of [[p(-0.52, 0.34), p(-0.05, 0.34)], [p(-0.05, 0.34), p(0.38, 0.72)], [p(-0.52, 0.34), p(-0.15, 0.72)], [p(-0.15, 0.72), p(0.38, 0.72)], [p(-0.05, 0.34), p(-0.18, 0.8)], [p(0.38, 0.72), p(0.52, 0.34)], [p(0.38, 0.72), p(0.34, 0.95)]]) tube(a, b, 0.018, 0.018, 'paint', col, {seg:6});
    rbox(x - 0.27, 0.8, z - 0.05, x - 0.09, 0.84, z + 0.05, 0.02, 'white', '#2a2a2a');
    tube([x + 0.34, 0.95, z - 0.24], [x + 0.34, 0.95, z + 0.24], 0.014, 0.014, 'metal', '#3a3a3a', {seg:6});
    rbox(x + 0.48, 0.66, z - 0.15, x + 0.78, 0.86, z + 0.15, 0.02, 'white', '#c7b28c');
    shadowBlob(x, z, 1.7, 0.5, 0.35);
  }
  function cat(x, y, z) {
    const fur = '#e39a4c';
    sph(x, y + 0.11, z, 0.2, 0.1, 0.12, 'fabric', fur, {seg:14, rings:8});
    sph(x + 0.2, y + 0.14, z + 0.02, 0.085, 0.078, 0.085, 'fabric', fur, {seg:12, rings:8});
    for (const sz of [-0.045, 0.045]) cyl(x + 0.2, y + 0.19, z + 0.02 + sz, 0.03, 0.001, 0.06, 'fabric', fur, {seg:6, caps:'none'});
    for (const sz of [-0.03, 0.03]) sph(x + 0.275, y + 0.15, z + 0.02 + sz, 0.006, 0.012, 0.01, 'white', '#2a2420', {seg:6, rings:4});
    let p = [x - 0.18, y + 0.08, z];
    for (let i = 1; i <= 5; i++) { const q = [x - 0.18 - Math.sin(i * 0.5) * 0.12, y + 0.06, z + i * 0.05]; tube(p, q, 0.025, 0.022, 'fabric', fur, {seg:6}); p = q; }
    for (let i = 0; i < 3; i++) sph(x - 0.05 + i * 0.08, y + 0.17, z, 0.03, 0.012, 0.1, 'fabric', '#c97b33', {seg:8, rings:4});
  }
  function car(x, z) {
    withT([x, -0.12, z], null, () => {
      shadowBlob(0, 0, 4.8, 2.2, 0.55, 0.01);
      rbox(-2.15, 0.2, -0.86, 2.15, 0.82, 0.86, 0.2, 'paint', '#d9dcdc');
      rbox(-1.25, 0.76, -0.78, 1.05, 1.36, 0.78, 0.22, 'glass', '#2f3d48');
      rbox(-1.22, 1.24, -0.74, 1.0, 1.37, 0.74, 0.12, 'paint', '#d9dcdc');
      for (const wx of [-1.35, 1.35]) for (const wz of [-0.8, 0.8]) withT([wx, 0.33, wz], rotX(PI / 2), () => cyl(0, -0.12, 0, 0.33, 0.33, 0.24, 'white', '#24262a', {capCol:'#b9bcc0', capMat:'metal'}));
      for (const wz of [-0.6, 0.6]) { rbox(2.1, 0.55, wz - 0.18, 2.17, 0.66, wz + 0.18, 0.02, 'white', '#fff4d6', {e:0.5}); rbox(-2.17, 0.55, wz - 0.16, -2.1, 0.66, wz + 0.16, 0.02, 'white', '#c8352d', {e:0.4}); }
      rbox(-2.2, 0.25, -0.88, 2.2, 0.36, 0.88, 0.08, 'white', '#55595d');
    });
  }
  function buildStreet() {
    M = meshes.street = newMesh();
    seed = 777;
    // Sky dome, ground, road and the far side of the street.
    withT([0, 0, 0], null, () => sph(0, -10, 0, 120, 110, 120, 'sky', '#ffffff', {seg:32, rings:16, e:3, us:3}));
    box(-64, -0.1, -3.95, 64, 0, 6, 'paving', '#d6cfc3', {tile:2});
    rbox(-64, -0.14, -4.18, 64, 0.012, -3.9, 0.03, 'paving', '#d3cec4', {tile:2});
    box(-80, -0.3, -11.2, 80, -0.12, -4.1, 'asphalt', '#ffffff', {tile:4});
    for (let x = -60; x < 60; x += 3.2) box(x, -0.12, -7.72, x + 1.6, -0.115, -7.58, 'white', '#ebe7dc');
    box(-60, -0.12, -4.62, 60, -0.115, -4.52, 'white', '#ebe7dc');
    rbox(-80, -0.14, -11.35, 80, 0.012, -11.08, 0.03, 'paving', '#d3cec4', {tile:2});
    box(-80, -0.1, -14, 80, 0, -11.2, 'paving', '#d6cfc3', {tile:2});
    let bx = -66;
    while (bx < 66) {
      const w = 6 + rnd() * 5, h = 7 + rnd() * 10, col = pick(['#d9cfc1', '#c8d2d6', '#e3d7c6', '#cdd5c6', '#d6c7c4', '#bfc9cf']);
      box(bx, 0, -20, bx + w, h, -13.6, 'facade', col, {tile:2});
      rbox(bx - 0.1, h, -20.1, bx + w + 0.1, h + 0.3, -13.5, 0.05, 'white', mixc(hex(col), [0.3, 0.3, 0.3], 0.25));
      for (let y = 3.1; y < h - 1.2; y += 2.8) for (let x = bx + 0.7; x < bx + w - 1.3; x += 1.9) panel(x + 0.55, y, -13.595, 1.1, 1.3, '+z', 'streetwin', '#ffffff', rnd() < 0.55 ? 2 : 0);
      const awn = pick(['awning0', 'awning1', 'awning2', 'awning3']);
      quad([bx + 0.4, 2.7, -13.6], [bx + w - 0.4, 2.7, -13.6], [bx + w - 0.4, 2.45, -13.0], [bx + 0.4, 2.45, -13.0], norm3([0, 0.9, 0.4]), awn, '#ffffff', [[0, 0], [w / 1.3, 0], [w / 1.3, 1], [0, 1]]);
      const sw = Math.min(w - 1.2, 3.4);
      panel(bx + 0.6 + sw / 2, 0.2, -13.595, sw, 2.2, '+z', 'shopfront', '#ffffff', 0.45);
      panel(bx + w - 1.1, 0, -13.595, 0.9, 2.2, '+z', 'shopdoor', '#ffffff', 0.3);
      bx += w + 0.25;
    }
    for (let x = -55; x < 55; x += 7.5) {
      tube([x, 0, -12.2], [x, 2.6, -12.2], 0.15, 0.1, 'bark', '#ffffff');
      for (let i = 0; i < 9; i++) sph(x + (i - 4) * 0.36 + (rnd() - 0.5) * 0.4, 3.4 + rnd() * 1.4, -12.2 + (rnd() - 0.5) * 1.2, 0.85, 0.72, 0.85, 'leaf', pick(['#6b9a55', '#5a8a4c', '#7fae63']), {seg:10, rings:7, us:2, vs:1.5, jit:0.35});
    }

    for (const sx of [-1, 1]) {
      const x0 = sx > 0 ? 62 : -74, x1 = x0 + 12;
      box(x0, 0, -26, x1, 16, 14, 'facade', sx > 0 ? '#cdc4b6' : '#c5ccc8', {tile:2});
      const fx = sx > 0 ? x0 - 0.005 : x1 + 0.005;
      for (let y = 3.1; y < 14.5; y += 2.8) for (let z = -24.5; z < 12.5; z += 1.9) panel(fx, y, z + 0.55, 1.1, 1.3, sx > 0 ? '-x' : '+x', 'streetwin', '#ffffff', rnd() < 0.5 ? 2 : 0);
      for (let z = -12; z < 5; z += 4.2) panel(fx, 0.2, z, 3.2, 2.2, sx > 0 ? '-x' : '+x', 'shopfront', '#ffffff', 0.45);
    }

    // Our side: the residential block, our building entrance and the corner shop.
    const sections = [[-62, -46, '#d2c8bb', 'facade'], [-46, -30, '#c9d0cc', 'facade'], [-30, -10.6, '#d9cbb6', 'facade'], [-10.6, -7.05, '#d5d9cf', 'facade'], [11.4, 30, '#e3dccb', 'facade'], [30, 45, '#d8cfc4', 'facade'], [45, 62, '#cfd5d0', 'facade'], [7.85, 11.4, '#ffffff', 'brick']];
    for (const u of units) sections.push([u.cx - 2.45, u.cx + 2.45, u.wall, 'facade']);
    for (const [x0, x1, col, mat] of sections) {
      box(x0, 0, 4.6, x1, 9, 5.4, mat, col, {tile:2});
      rbox(x0 - 0.03, 8.75, 4.45, x1 + 0.03, 9.05, 5.4, 0.04, 'white', mixc(hex(col === '#ffffff' ? '#c9a58a' : col), [0.35, 0.33, 0.3], 0.3));
      rbox(x0 - 0.02, 0, 4.52, x1 + 0.02, 0.35, 4.62, 0.02, 'paving', '#bdb7ab', {tile:1});
      for (const y of [3.3, 6.1]) for (let x = x0 + 0.9; x + 1.3 < x1 - 0.3; x += 2.4) {
        const lit = rnd() < 0.6 ? 2 : 0;
        panel(x + 0.62, y, 4.594, 1.25, 1.35, '-z', 'streetwin', '#ffffff', lit);
        rbox(x - 0.05, y - 0.12, 4.42, x + 1.3, y - 0.03, 4.6, 0.015, 'white', '#f1ede5');
        rbox(x - 0.05, y + 1.35, 4.5, x + 1.3, y + 1.43, 4.6, 0.015, 'white', '#f1ede5');
      }
      rbox(x1 - 0.06, 0, 4.5, x1 + 0.06, 9, 4.62, 0.02, 'white', '#ece7dd');
    }
    // Balconies, air conditioners and laundry for some lived-in detail.
    for (const [x, y, laundry] of [[-5.6, 3.3, false], [1.6, 6.1, true], [4.3, 3.3, true], [-8.8, 6.1, false]]) {
      rbox(x - 0.2, y - 0.2, 3.95, x + 1.5, y - 0.08, 4.6, 0.02, 'white', '#e9e4da');
      for (let k = 0; k <= 14; k++) tube([x - 0.15 + k * 0.12, y - 0.08, 3.99], [x - 0.15 + k * 0.12, y + 0.85, 3.99], 0.012, 0.012, 'metal', '#5b6460', {seg:5, caps:'none'});
      tube([x - 0.2, y + 0.85, 3.99], [x + 1.5, y + 0.85, 3.99], 0.025, 0.025, 'metal', '#5b6460', {seg:6});
      pottedPlant(x + 1.2, y - 0.08, 4.2, 0.5, 'bush', '#c7785a');
      if (laundry) {
        tube([x - 0.15, y + 1.25, 4.15], [x + 1.45, y + 1.25, 4.15], 0.006, 0.006, 'metal', '#ddd', {seg:4});
        let lx = x;
        for (const col of ['#f2f0ea', '#e7b8a8', '#a9c4d8', '#f3d58c']) { const w = 0.22 + rnd() * 0.12; quad([lx, y + 1.24, 4.15], [lx + w, y + 1.24, 4.15], [lx + w, y + 0.85 - rnd() * 0.1, 4.15], [lx, y + 0.9, 4.15], [0, 0, -1], 'fabric', col); lx += w + 0.1; }
      }
    }
    for (const [x, y] of [[-2.8, 3.6], [2.95, 6.4], [7.2, 3.6], [-7.7, 3.6], [-1.6, 6.4]]) {
      rbox(x, y, 4.22, x + 0.75, y + 0.5, 4.58, 0.03, 'white', '#ecebe6');
      withT([x + 0.37, y + 0.25, 4.21], rotX(-PI / 2), () => cyl(0, 0, 0, 0.17, 0.17, 0.01, 'white', '#8e9496', {seg:16}));
    }
    // Neighbour doorways.
    for (const u of units) {
      const {cx} = u;
      rbox(cx - 0.68, 0, 4.25, cx + 0.68, 0.1, 4.62, 0.02, 'paving', '#cfc9bd', {tile:1});
      rbox(cx - 0.66, 0, 4.5, cx + 0.66, 2.44, 4.6, 0.015, 'white', '#f3efe7');
      panel(cx, 0.1, 4.49, 1.05, 2.25, '-z', u.door);
      sph(cx + 0.38, 1.1, 4.47, 0.03, 0.03, 0.035, 'metal', '#caa25a');
      quad([cx - 0.9, 2.66, 4.6], [cx + 0.9, 2.66, 4.6], [cx + 0.9, 2.42, 3.98], [cx - 0.9, 2.42, 3.98], norm3([0, 0.93, -0.36]), u.awn, '#ffffff', [[0, 0], [2, 0], [2, 1], [0, 1]]);
      quad([cx - 0.9, 2.42, 3.98], [cx + 0.9, 2.42, 3.98], [cx + 0.9, 2.26, 3.98], [cx - 0.9, 2.26, 3.98], [0, 0, -1], u.awn, '#ffffff', [[0, 0], [2, 0], [2, 0.2], [0, 0.2]]);
      for (const wx of [cx - 1.65, cx + 1.6]) {
        panel(wx, 0.95, 4.594, 0.9, 1.05, '-z', 'streetwin', '#ffffff', 2);
        rbox(wx - 0.52, 0.86, 4.4, wx + 0.52, 0.95, 4.6, 0.015, 'white', '#f1ede5');
      }
      rbox(cx + 1.12, 0.7, 4.3, cx + 2.08, 0.86, 4.52, 0.02, 'grain', '#a9744f');
      for (let k = 0; k < 6; k++) sph(cx + 1.2 + k * 0.15, 0.92, 4.4, 0.08, 0.07, 0.07, 'leaf', k % 2 ? '#e86a5a' : '#f2c14e', {seg:8, rings:6});
      cyl(cx - 0.85, 2.05, 4.55, 0.06, 0.06, 0.14, 'white', '#3d4743');
      sph(cx - 0.85, 1.98, 4.52, 0.07, 0.07, 0.07, 'white', '#fff2d2', {e:2});
      pottedPlant(cx - 1.3, 0, 4.2, 0.85, 'bush', '#b86f52');
      shadowBlob(cx - 1.3, 4.2, 0.8, 0.8, 0.4);
    }
    // Our entrance.
    rbox(-9.25, 0, 4.2, -7.45, 0.1, 4.62, 0.02, 'paving', '#cfc9bd', {tile:1});
    panel(-8.34, 0.1, 4.59, 1.2, 2.4, '-z', 'doorEntry');
    rbox(-9.3, 2.55, 3.9, -7.38, 2.67, 4.6, 0.03, 'white', '#e4e0d8');
    panel(-8.34, 2.75, 4.58, 1.2, 0.6, '-z', 'signBuilding', '#ffffff', 0.3);
    rbox(-10.3, 0.9, 4.4, -9.5, 1.65, 4.6, 0.02, 'paint', '#3f6b5b');
    for (let k = 0; k < 3; k++) rbox(-10.25, 0.97 + k * 0.22, 4.38, -9.55, 1.12 + k * 0.22, 4.4, 0.005, 'paint', '#4c7a69');
    // Corner shop.
    rbox(8.0, 0, 4.5, 11.3, 0.3, 4.62, 0.02, 'paving', '#bdb7ab', {tile:1});
    panel(8.55, 0.3, 4.585, 0.9, 2.1, '-z', 'shopdoor', '#ffffff', 0.4);
    panel(10.15, 0.3, 4.585, 1.95, 2.1, '-z', 'shopfront', '#ffffff', 0.5);
    for (const [a, b] of [[8.0, 8.08], [9.0, 9.14], [11.12, 11.2]]) rbox(a, 0.3, 4.48, b, 2.45, 4.6, 0.01, 'paint', '#2f6b4f');
    rbox(8.0, 2.38, 4.48, 11.2, 2.46, 4.6, 0.01, 'paint', '#2f6b4f');
    rbox(7.95, 2.5, 4.42, 11.25, 3.3, 4.6, 0.03, 'paint', '#2f6b4f');
    panel(9.6, 2.53, 4.415, 3.2, 0.74, '-z', 'signShop', '#ffffff', 0.45);
    quad([7.95, 2.48, 4.6], [11.25, 2.48, 4.6], [11.25, 2.28, 3.82], [7.95, 2.28, 3.82], norm3([0, 0.96, -0.25]), 'awning3', '#ffffff', [[0, 0], [3.4, 0], [3.4, 1], [0, 1]]);
    quad([7.95, 2.28, 3.82], [11.25, 2.28, 3.82], [11.25, 2.12, 3.82], [7.95, 2.12, 3.82], [0, 0, -1], 'awning3', '#ffffff', [[0, 0], [3.4, 0], [3.4, 0.2], [0, 0.2]]);
    rbox(9.95, 0, 3.72, 11.05, 0.62, 4.45, 0.02, 'grain', '#b07b52');
    for (let i = 0; i < 3; i++) {
      const x = 10.05 + i * 0.34;
      rbox(x, 0.62, 3.8, x + 0.3, 0.74, 4.35, 0.01, 'grain', '#c99a63');
      const col = ['#e8452f', '#f2a73b', '#8bbf4f'][i];
      for (let k = 0; k < 6; k++) sph(x + 0.08 + (k % 2) * 0.14, 0.78, 3.88 + Math.floor(k / 2) * 0.16, 0.065, 0.06, 0.065, 'white', col, {seg:10, rings:7});
    }
    shadowBlob(10.5, 4.1, 1.6, 1.1, 0.4);

    // Sidewalk furniture.
    for (const [tx, s] of [[-6.4, 1], [-1.8, 1.05], [4.0, 0.95], [8.6, 1.08]]) tree(tx, -3.3, s);
    bench(-4.1, -3.25); bench(2.75, -3.25);
    cat(2.4, 0.46, -3.2);
    lampPost(-9.0, -3.5); lampPost(6.3, -3.5);
    // Community notice board.
    for (const x of [0.22, 1.98]) tube([x, 0, -3.25], [x, 2.25, -3.25], 0.045, 0.04, 'metal', '#3f5b4f');
    rbox(0.18, 0.92, -3.34, 2.02, 2.12, -3.18, 0.02, 'paint', '#3f5b4f');
    panel(1.1, 0.97, -3.175, 1.74, 1.1, '+z', 'board', '#ffffff', 0.05);
    rbox(0.02, 2.16, -3.55, 2.18, 2.26, -2.92, 0.03, 'paint', '#3f5b4f');
    shadowBlob(1.1, -3.2, 2.4, 0.9, 0.4);
    bike(-2.1, 4.2, '#c8463a'); bike(3.05, 4.15, '#3d7ea6');
    car(-0.3, -5.4);

    const people = [[-3.85, 3.95], [1.15, 3.95], [6.15, 3.95], [8.5, 3.9]];
    for (const [x, z] of people) shadowBlob(x, z, 0.75, 0.6, 0.5);
    blockers.street = units.flatMap(({cx}) => [[cx + 0.5, 3.65, cx + 1.0, 4.25], [cx - 1.6, 3.9, cx - 1.0, 4.5], [cx - 0.7, 4.2, cx + 0.7, 4.6]]).concat([
      [-6.75, -3.65, -6.05, -2.95], [-2.15, -3.65, -1.45, -2.95], [3.65, -3.65, 4.35, -2.95], [8.25, -3.65, 8.95, -2.95],
      [-5.0, -3.55, -3.2, -3.0], [1.85, -3.55, 3.65, -3.0], [0.1, -3.45, 2.1, -3.05], [-9.15, -3.65, -8.85, -3.35], [6.15, -3.65, 6.45, -3.35],
      [8.25, 3.65, 8.75, 4.15], [9.9, 3.65, 11.05, 4.6], [-2.75, 3.95, -1.45, 4.45], [2.4, 3.9, 3.7, 4.4], [-10.35, 4.3, -9.45, 4.6]]);
  }

  // ---------------------------------------------------------------- renderer
  const VS = `attribute vec3 aP;attribute vec3 aN;attribute vec2 aU;attribute vec4 aC;
uniform vec3 eye,cR,cU,cF;uniform vec2 scale,clip;uniform vec4 xf;uniform mat4 lvp;uniform float nOff;
varying vec3 vP,vN;varying vec2 vU;varying vec4 vC;varying vec4 vL;
void main(){float s=sin(xf.w),c=cos(xf.w);
vec3 p=vec3(aP.x*c+aP.z*s,aP.y,-aP.x*s+aP.z*c)+xf.xyz;
vec3 n=vec3(aN.x*c+aN.z*s,aN.y,-aN.x*s+aN.z*c);
vec3 d=p-eye;vec3 q=vec3(dot(d,cR),dot(d,cU),dot(d,cF));
gl_Position=vec4(q.x*scale.x,q.y*scale.y,(q.z*(clip.y+clip.x)-2.0*clip.x*clip.y)/(clip.y-clip.x),q.z);
vP=p;vN=n;vU=aU;vC=aC;vL=lvp*vec4(p+n*nOff,1.0);}`;
  const FS = `#ifdef BUMP
#extension GL_OES_standard_derivatives : enable
#endif
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D tex,smap;uniform vec3 eye,sunDir,sunCol,skyAmb,gndAmb,fogCol,skyTop,skyHor,cloudCol;uniform vec2 fog,smSize;
uniform vec3 eTint;uniform vec3 lp[4];uniform vec3 lc[4];uniform float spec,night,mode,addK,exposure,roomH,grime,useShadow,sBias,envK,bump;uniform vec4 room;uniform vec3 bounce;
varying vec3 vP,vN;varying vec2 vU;varying vec4 vC;varying vec4 vL;
vec3 aces(vec3 x){return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);}
float hash(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vnoise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
return mix(mix(mix(hash(i),hash(i+vec3(1.0,0.0,0.0)),f.x),mix(hash(i+vec3(0.0,1.0,0.0)),hash(i+vec3(1.0,1.0,0.0)),f.x),f.y),
mix(mix(hash(i+vec3(0.0,0.0,1.0)),hash(i+vec3(1.0,0.0,1.0)),f.x),mix(hash(i+vec3(0.0,1.0,1.0)),hash(i+vec3(1.0,1.0,1.0)),f.x),f.y),f.z);}
float unpackD(vec4 c){return dot(c,vec4(1.0,1.0/255.0,1.0/65025.0,1.0/16581375.0));}
float sCmp(vec2 uv,float z){return step(z,unpackD(texture2D(smap,uv)));}
float sBil(vec2 uv,float z){vec2 t=uv*smSize.x-0.5;vec2 f=fract(t);vec2 b=(floor(t)+0.5)*smSize.y;float s=smSize.y;
return mix(mix(sCmp(b,z),sCmp(b+vec2(s,0.0),z),f.x),mix(sCmp(b+vec2(0.0,s),z),sCmp(b+vec2(s,s),z),f.x),f.y);}
float shadowK(){if(useShadow<0.5)return 1.0;vec3 q=vL.xyz/vL.w*0.5+0.5;
if(q.x<=0.0||q.x>=1.0||q.y<=0.0||q.y>=1.0||q.z>=1.0)return 1.0;float z=q.z-sBias;float s=0.0;
for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=sBil(q.xy+vec2(float(i),float(j))*smSize.y,z);
vec2 e=min(q.xy,1.0-q.xy);return mix(1.0,s/9.0,smoothstep(0.0,0.04,min(e.x,e.y)));}
void main(){vec4 t=texture2D(tex,vU);vec3 base=t.rgb*vC.rgb;
#ifdef BUMP
vec3 dpx=dFdx(vP),dpy=dFdy(vP);float hgt=dot(t.rgb,vec3(0.3,0.59,0.11));float dhx=dFdx(hgt),dhy=dFdy(hgt);
#endif
if(mode>1.5){gl_FragColor=vec4(base*t.a*vC.a*addK,1.0);return;}
if(mode>0.5){gl_FragColor=vec4(base,t.a*vC.a);return;}
vec3 v=normalize(eye-vP);
if(vC.a>2.5){float h=clamp(-v.y,-0.2,1.0);vec3 s=mix(skyHor,skyTop,pow(max(h,0.0),0.5));
float sd=max(dot(-v,sunDir),0.0);s+=sunCol*(pow(sd,1400.0)*5.0+pow(sd,14.0)*0.22);
s=mix(s,cloudCol*(0.92+0.2*sd),t.r*0.85*smoothstep(-0.02,0.12,h));gl_FragColor=vec4(s,1.0);return;}
if(grime>0.0){float g=vnoise(vP*1.1)*0.55+vnoise(vP*4.3)*0.45,g2=vnoise(vP*0.21);base*=1.0+grime*((g-0.5)*0.24+(g2-0.5)*0.22);}
vec3 n=normalize(vN);if(dot(n,v)<0.0)n=-n;
#ifdef BUMP
if(bump>0.0){float k=bump*(1.0-smoothstep(7.0,22.0,length(vP-eye)));vec3 r1=cross(dpy,n),r2=cross(n,dpx);float det=dot(dpx,r1);
vec3 gr=sign(det)*(dhx*r1+dhy*r2)*k;n=normalize(abs(det)*n-gr);}
#endif
float sh=shadowK();vec3 L=mix(gndAmb,skyAmb,n.y*0.5+0.5)+bounce*(0.65-0.45*n.y);float d=max(dot(n,sunDir),0.0)*sh;L+=sunCol*d;
vec3 sp=sunCol*pow(max(dot(n,normalize(sunDir+v)),0.0),48.0)*spec*d;
for(int i=0;i<4;i++){vec3 q=lp[i]-vP;float r=length(q);vec3 l=q/max(r,0.001);float a=1.0/(1.0+r*r*0.45);float k=max(dot(n,l),0.0)*0.85+0.15;
L+=lc[i]*k*a;sp+=lc[i]*a*pow(max(dot(n,normalize(l+v)),0.0),32.0)*spec;}
float ao=1.0-(1.0-abs(n.y))*0.26*(1.0-smoothstep(0.0,0.6,vP.y));
if(roomH>0.0){ao*=1.0-0.14*smoothstep(roomH-0.8,roomH,vP.y);
float ex=abs(n.x)>0.5?1.0:smoothstep(0.0,0.7,min(vP.x-room.x,room.z-vP.x));
float ez=abs(n.z)>0.5?1.0:smoothstep(0.0,0.7,min(vP.z-room.y,room.w-vP.z));ao*=mix(0.72,1.0,ex*ez);}
vec3 r=reflect(-v,n);float fr=pow(1.0-max(dot(n,v),0.0),5.0);
vec3 env=mix(gndAmb*0.7,mix(skyHor,skyTop,clamp(r.y,0.0,1.0)),smoothstep(-0.12,0.12,r.y));
sp+=env*(0.03+0.97*fr)*spec*envK*ao;
float e=vC.a>1.5?night:vC.a;
vec3 c=mix(base*L*ao+sp,base*1.25*eTint,e);
c=aces(c*exposure);float lum=dot(c,vec3(0.2126,0.7152,0.0722));c=clamp(mix(vec3(lum),c,1.1),0.0,1.0);
float f=smoothstep(fog.x,fog.y,length(vP-eye));c=mix(c,fogCol,f);
gl_FragColor=vec4(c,1.0);}`;

  const SVS = `attribute vec3 aP;uniform vec4 xf;uniform mat4 lvp;varying vec3 sP;varying float sD;
void main(){float s=sin(xf.w),c=cos(xf.w);vec3 p=vec3(aP.x*c+aP.z*s,aP.y,-aP.x*s+aP.z*c)+xf.xyz;vec4 q=lvp*vec4(p,1.0);gl_Position=q;sP=p;sD=q.z*0.5+0.5;}`;
  const SFS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform float leafy;varying vec3 sP;varying float sD;
float hash(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vnoise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
return mix(mix(mix(hash(i),hash(i+vec3(1.0,0.0,0.0)),f.x),mix(hash(i+vec3(0.0,1.0,0.0)),hash(i+vec3(1.0,1.0,0.0)),f.x),f.y),
mix(mix(hash(i+vec3(0.0,0.0,1.0)),hash(i+vec3(1.0,0.0,1.0)),f.x),mix(hash(i+vec3(0.0,1.0,1.0)),hash(i+vec3(1.0,1.0,1.0)),f.x),f.y),f.z);}
void main(){if(leafy>0.5&&vnoise(sP*3.2)*0.6+vnoise(sP*9.0)*0.4>0.6)discard;
vec4 e=fract(sD*vec4(1.0,255.0,65025.0,16581375.0));e-=e.yzww*vec4(1.0/255.0,1.0/255.0,1.0/255.0,0.0);gl_FragColor=e;}`;
  // Post-processing: bright pass, separable blur at quarter size, then FXAA + bloom + grade + vignette.
  const PVS = `attribute vec2 aP;varying vec2 uv;void main(){uv=aP*0.5+0.5;gl_Position=vec4(aP,0.0,1.0);}`;
  const PHEAD = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 uv;uniform sampler2D src;uniform vec2 px;`;
  const BRIGHT_FS = PHEAD + `
void main(){vec3 c=(texture2D(src,uv+px*vec2(-1.0,-1.0)).rgb+texture2D(src,uv+px*vec2(1.0,-1.0)).rgb+texture2D(src,uv+px*vec2(-1.0,1.0)).rgb+texture2D(src,uv+px*vec2(1.0,1.0)).rgb)*0.25;
float l=dot(c,vec3(0.2126,0.7152,0.0722));gl_FragColor=vec4(c*smoothstep(0.72,1.0,l),1.0);}`;
  const BLUR_FS = PHEAD + `uniform vec2 dir;
void main(){vec2 o1=dir*px*1.3846,o2=dir*px*3.2308;
vec3 c=texture2D(src,uv).rgb*0.227+(texture2D(src,uv+o1).rgb+texture2D(src,uv-o1).rgb)*0.316+(texture2D(src,uv+o2).rgb+texture2D(src,uv-o2).rgb)*0.0703;
gl_FragColor=vec4(c,1.0);}`;
  const COMPOSE_FS = PHEAD + `uniform sampler2D bloomT;uniform float bloomK,vig,warm;
vec3 fxaa(vec2 p){vec3 W=vec3(0.299,0.587,0.114);
vec3 cNW=texture2D(src,p+px*vec2(-1.0,-1.0)).rgb,cNE=texture2D(src,p+px*vec2(1.0,-1.0)).rgb,cSW=texture2D(src,p+px*vec2(-1.0,1.0)).rgb,cSE=texture2D(src,p+px*vec2(1.0,1.0)).rgb,cM=texture2D(src,p).rgb;
float lNW=dot(cNW,W),lNE=dot(cNE,W),lSW=dot(cSW,W),lSE=dot(cSE,W),lM=dot(cM,W);
float lMin=min(lM,min(min(lNW,lNE),min(lSW,lSE))),lMax=max(lM,max(max(lNW,lNE),max(lSW,lSE)));
if(lMax-lMin<max(0.0312,lMax*0.125))return cM;
vec2 d=vec2(-((lNW+lNE)-(lSW+lSE)),(lNW+lSW)-(lNE+lSE));
float red=max((lNW+lNE+lSW+lSE)*0.03125,0.0078125);float rc=1.0/(min(abs(d.x),abs(d.y))+red);
d=clamp(d*rc,-8.0,8.0)*px;
vec3 a=0.5*(texture2D(src,p+d*(-0.1667)).rgb+texture2D(src,p+d*0.1667).rgb);
vec3 b=a*0.5+0.25*(texture2D(src,p-d*0.5).rgb+texture2D(src,p+d*0.5).rgb);
float lb=dot(b,W);return (lb<lMin||lb>lMax)?a:b;}
void main(){vec3 c=fxaa(uv)+texture2D(bloomT,uv).rgb*bloomK;
c=c/(1.0+max(c-1.0,0.0));
c=mix(c,c*c*(3.0-2.0*c),0.18);c*=vec3(1.0+0.025*warm,1.0+0.006*warm,1.0-0.02*warm);
vec2 q=uv-0.5;c*=1.0-vig*smoothstep(0.25,0.85,dot(q,q)*2.2);
c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-0.5)/255.0;
gl_FragColor=vec4(clamp(c,0.0,1.0),1.0);}`;
  let post = null, quad3 = null;
  // Quality: 'auto' starts on high and drops to 'low' if the device cannot keep up.
  const TOUCH = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
  let quality = localStorage.getItem('last-cut.quality') || 'auto', tier = quality === 'low' ? 'low' : 'high';
  let perf = {t:0, n:0, sum:0, done:quality !== 'auto'};
  // Sun shadows: one shadow map that follows the player outside and covers the whole flat indoors.
  let SM = 2048, shadowDepth = null;
  let sprog = null, SU = {}, shadowFB = null, shadowTex = null;
  let canvas, gl, prog, U = {}, A = {}, GPU = {}, dynamic = [], ready = false, fallback = false;
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; }
  function upload(mesh) {
    const list = [];
    for (const [mat, verts] of Object.entries(mesh.groups)) {
      if (!verts.length) continue;
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
      list.push({mat, buf:b, count:verts.length / 12, mode:TEX[mat].mode});
    }
    return list.sort((a, b) => a.mode - b.mode);
  }
  function setupGL() {
    const deriv = gl.getExtension('OES_standard_derivatives');
    prog = gl.createProgram(); gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, (deriv ? '#define BUMP 1\n' : '') + FS));
    ['aP', 'aN', 'aU', 'aC'].forEach((k, i) => gl.bindAttribLocation(prog, i, k)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
    setupShadows(); setupPost();
    gl.useProgram(prog);
    for (const k of ['aP', 'aN', 'aU', 'aC']) { A[k] = gl.getAttribLocation(prog, k); gl.enableVertexAttribArray(A[k]); }
    for (const k of ['eTint', 'eye', 'cR', 'cU', 'cF', 'scale', 'clip', 'xf', 'tex', 'sunDir', 'sunCol', 'skyAmb', 'gndAmb', 'fogCol', 'skyTop', 'skyHor', 'cloudCol', 'fog', 'spec', 'night', 'mode', 'addK', 'exposure', 'roomH', 'room', 'lvp', 'nOff', 'smap', 'smSize', 'useShadow', 'sBias', 'grime', 'envK', 'bump', 'bounce']) U[k] = gl.getUniformLocation(prog, k);
    U.lp = gl.getUniformLocation(prog, 'lp'); U.lc = gl.getUniformLocation(prog, 'lc');
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const cache = new Map();
    for (const t of Object.values(TEX)) {
      if (cache.has(t.src)) { t.gl = cache.get(t.src); continue; }
      const g = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, g);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t.src);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const w = t.clamp ? gl.CLAMP_TO_EDGE : gl.REPEAT; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      t.gl = g; cache.set(t.src, g);
    }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
    GPU.home = upload(meshes.home); GPU.street = upload(meshes.street);
    const ppl = [
      {id:'neighbor1', x:-3.85, z:3.95, mesh:person({hair:'#5c5653', top:'#6f8a5b', shirt:'#d9785a', pants:'#5a5550', pose:'mug', hairStyle:'curly', blush:true, s:0.95})},
      {id:'neighbor2', x:1.15, z:3.95, mesh:person({hair:'#1f1c1b', top:'#2f3a55', shirt:'#efe8da', pants:'#3b3a38', pose:'pockets', hairStyle:'fringe', s:1.07, skin:'#f2cdb0'})},
      {id:'neighbor3', x:6.15, z:3.95, mesh:person({hair:'#b9b4ab', top:'#c19651', shirt:'#5f6b47', pants:'#4f4a42', pose:'crossed', hairStyle:'short', s:1.0, skin:'#e2b08c'})},
      {id:'shop', x:8.5, z:3.9, mesh:person({hair:'#2b2724', top:'#f3f1ea', apron:'#2f6b4f', pants:'#3f3d3a', pose:'down', hairStyle:'cap', cap:'#c8463a', s:1.02, skin:'#ebbf99'})}
    ];
    for (const p of ppl) dynamic.push({place:'street', id:p.id, x:p.x, y:0, z:p.z, yaw:PI, base:PI, gpu:upload(p.mesh), phase:rnd() * 6, person:true});
    dynamic.push({place:'home', id:'phoneProp', x:-1.62, y:0.48, z:3.18, yaw:0.35, gpu:upload(phoneProp()), visible:() => !phone});
    const mk = upload(marker());
    for (const [id, x, y, z] of [['neighbor1', -3.85, 2.0, 3.95], ['neighbor2', 1.15, 2.1, 3.95], ['neighbor3', 6.15, 2.05, 3.95], ['shop', 8.5, 2.0, 3.9], ['board', 1.1, 2.55, -3.25]]) {
      dynamic.push({place:'street', id:'mark-' + id, target:id, x, y, z, yaw:0, gpu:mk, marker:true, visible:() => !!markers[id]});
    }
  }
  function setupShadows() {
    try {
      sprog = gl.createProgram(); gl.attachShader(sprog, compile(gl.VERTEX_SHADER, SVS)); gl.attachShader(sprog, compile(gl.FRAGMENT_SHADER, SFS));
      gl.bindAttribLocation(sprog, 0, 'aP'); gl.linkProgram(sprog);
      if (!gl.getProgramParameter(sprog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(sprog));
      for (const k of ['xf', 'lvp', 'leafy']) SU[k] = gl.getUniformLocation(sprog, k);
      shadowTex = gl.createTexture(); shadowDepth = gl.createRenderbuffer(); shadowFB = gl.createFramebuffer();
      sizeShadows(tier === 'low' ? 1024 : 2048);
    } catch (err) { console.warn('Sun shadows unavailable:', err); shadowFB = null; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function sizeShadows(size) {
    SM = size; gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SM, SM, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindRenderbuffer(gl.RENDERBUFFER, shadowDepth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SM, SM);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shadowTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, shadowDepth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('shadow framebuffer incomplete');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // Render targets for post-processing; rebuilt when the canvas size changes.
  function setupPost() {
    try {
      const mk = (fs) => { const pr = gl.createProgram(); gl.attachShader(pr, compile(gl.VERTEX_SHADER, PVS)); gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(pr, 0, 'aP'); gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pr));
        const u = {}; for (const k of ['src', 'px', 'dir', 'bloomT', 'bloomK', 'vig', 'warm']) u[k] = gl.getUniformLocation(pr, k); return {pr, u}; };
      quad3 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad3); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      post = {bright:mk(BRIGHT_FS), blur:mk(BLUR_FS), compose:mk(COMPOSE_FS), w:0, h:0};
    } catch (err) { console.warn('Post-processing unavailable:', err); post = null; }
    gl.useProgram(prog);
  }
  function target(w, h, depth) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    let rb = null;
    if (depth) { rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); }
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return {t, fb, rb, w, h, ok};
  }
  function sizePost(w, h) {
    if (!post || (post.w === w && post.h === h)) return;
    for (const k of ['scene', 'a', 'b']) { const r = post[k]; if (r) { gl.deleteTexture(r.t); gl.deleteFramebuffer(r.fb); if (r.rb) gl.deleteRenderbuffer(r.rb); } }
    const bw = Math.max(1, Math.round(w / 4)), bh = Math.max(1, Math.round(h / 4));
    post.scene = target(w, h, true); post.a = target(bw, bh); post.b = target(bw, bh); post.w = w; post.h = h;
    if (!post.scene.ok || !post.a.ok || !post.b.ok) { console.warn('Post-processing targets incomplete'); post = null; }
  }
  function runPost(w, h, L) {
    const draw = (p, out, src, setup) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null); gl.viewport(0, 0, out ? out.w : w, out ? out.h : h);
      gl.useProgram(p.pr); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1i(p.u.src, 0);
      setup(p.u); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    for (const i of [1, 2, 3]) gl.disableVertexAttribArray(i);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad3); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    const {scene, a, b} = post;
    draw(post.bright, a, scene, u => gl.uniform2f(u.px, 1 / scene.w, 1 / scene.h));
    for (const s of [1, 2.2]) {
      draw(post.blur, b, a, u => { gl.uniform2f(u.px, 1 / a.w, 1 / a.h); gl.uniform2f(u.dir, s, 0); });
      draw(post.blur, a, b, u => { gl.uniform2f(u.px, 1 / b.w, 1 / b.h); gl.uniform2f(u.dir, 0, s); });
    }
    draw(post.compose, null, scene, u => {
      gl.uniform2f(u.px, 1 / scene.w, 1 / scene.h); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, a.t); gl.uniform1i(u.bloomT, 1); gl.activeTexture(gl.TEXTURE0);
      gl.uniform1f(u.bloomK, 0.42 + 0.5 * env.night); gl.uniform1f(u.vig, place === 'home' ? 0.32 : 0.24); gl.uniform1f(u.warm, 1 + env.night);
    });
    for (const i of [1, 2, 3]) gl.enableVertexAttribArray(i);
    gl.enable(gl.DEPTH_TEST); gl.useProgram(prog);
  }
  function applyTier(next) {
    tier = next;
    if (shadowFB) sizeShadows(tier === 'low' ? 1024 : 2048);
    resize(); changed();
  }
  function setQuality(q) {
    if (!['auto', 'high', 'low'].includes(q)) return quality;
    quality = q; localStorage.setItem('last-cut.quality', q); perf = {t:0, n:0, sum:0, done:q !== 'auto'};
    if (ready && !fallback) applyTier(q === 'low' ? 'low' : 'high');
    return quality;
  }
  // Auto quality: after a short warm-up, a sustained frame rate under ~24 fps drops to the light tier.
  function watchPerf(dt) {
    if (perf.done || !dt || document.hidden) return;
    perf.t += dt; if (perf.t < 3) return;
    perf.n++; perf.sum += dt;
    if (perf.n >= 90) { perf.done = true; if (perf.sum / perf.n > 0.042 && tier !== 'low') { applyTier('low'); console.info('Graphics quality lowered for this device'); } }
  }
  // Orthographic light camera over the area that matters right now; snapped to whole texels so shadows do not shimmer.
  function lightMatrix(sunDir) {
    const f = scaleC(sunDir, -1), up = Math.abs(f[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0];
    const r = norm3(cross(up, f)), u = cross(f, r);
    const home = place === 'home', hw = home ? 7.4 : 22, dh = home ? 14 : 60;
    const c = home ? [0, 1.5, 2] : [px + Math.sin(yaw) * 12, 0, pz + Math.cos(yaw) * 12];
    const texel = 2 * hw / SM, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cr = Math.round(dot(c, r) / texel) * texel, cu = Math.round(dot(c, u) / texel) * texel;
    return {texel, m:[r[0] / hw, u[0] / hw, f[0] / dh, 0, r[1] / hw, u[1] / hw, f[1] / dh, 0, r[2] / hw, u[2] / hw, f[2] / dh, 0, -cr / hw, -cu / hw, -dot(c, f) / dh, 1], depth:2 * dh};
  }
  function renderShadows(L, objs) {
    if (!shadowFB) return null;
    const lm = lightMatrix(L.sunDir);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFB); gl.viewport(0, 0, SM, SM);
    gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(sprog); gl.uniformMatrix4fv(SU.lvp, false, lm.m);
    for (const i of [1, 2, 3]) gl.disableVertexAttribArray(i);
    const draw = list => { for (const d of list) {
      const t = TEX[d.mat]; if (d.mode !== 0 || t.noShadow) continue;
      gl.uniform1f(SU.leafy, t.leafy ? 1 : 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, d.buf); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 48, 0); gl.drawArrays(gl.TRIANGLES, 0, d.count);
    } };
    gl.uniform4f(SU.xf, 0, 0, 0, 0); draw(GPU[place]);
    for (const d of objs) { if (d.marker) continue; gl.uniform4f(SU.xf, d.x, d.y + (d.bob || 0), d.z, d.yaw); draw(d.gpu); }
    for (const i of [1, 2, 3]) gl.enableVertexAttribArray(i);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(prog);
    return lm;
  }
  function drawList(list, mode, color) {
    for (const d of list) {
      if (d.mode !== mode) continue;
      const t = TEX[d.mat];
      gl.bindTexture(gl.TEXTURE_2D, t.gl);
      gl.uniform1f(U.spec, t.spec || 0); gl.uniform1f(U.mode, t.mode); gl.uniform1f(U.grime, t.grime || 0); gl.uniform1f(U.bump, t.bump || 0);
      gl.uniform3fv(U.eTint, t.view ? env.viewTint : [1, 1, 1]);
      if (t.mode === 2) gl.uniform1f(U.addK, t.add === 'sun' ? env.sunK : env.night);
      gl.bindBuffer(gl.ARRAY_BUFFER, d.buf);
      gl.vertexAttribPointer(A.aP, 3, gl.FLOAT, false, 48, 0);
      gl.vertexAttribPointer(A.aN, 3, gl.FLOAT, false, 48, 12);
      gl.vertexAttribPointer(A.aU, 2, gl.FLOAT, false, 48, 24);
      if (color) { gl.disableVertexAttribArray(A.aC); gl.vertexAttrib4f(A.aC, color[0], color[1], color[2], color[3]); }
      else gl.vertexAttribPointer(A.aC, 4, gl.FLOAT, false, 48, 32);
      gl.drawArrays(gl.TRIANGLES, 0, d.count);
      if (color) gl.enableVertexAttribArray(A.aC);
    }
  }
  const env = {night:0, sunK:1};
  let timeTarget = 0, timeNow = 0, markers = {};
  function lighting() {
    const t = timeNow, dusk = smooth(0.3, 0.92, t), night = smooth(0.62, 1, t);
    env.night = night; env.sunK = 1 - smooth(0.45, 0.95, t);
    env.viewTint = scaleC(mixc([1, 1, 1], [0.95, 0.62, 0.6], dusk), 1 - 0.45 * night);
    const sunCol = scaleC(mixc([1, 0.95, 0.86], [1, 0.62, 0.38], dusk), 1 - 0.62 * night);
    const skyTop = mixc([0.26, 0.5, 0.86], [0.22, 0.25, 0.5], dusk), skyHor = mixc([0.78, 0.86, 0.94], [0.98, 0.68, 0.5], dusk);
    const lights = [];
    let o;
    if (place === 'home') {
      o = {sunDir:norm3([-0.32, 0.46, 0.83]), sunCol:scaleC(sunCol, 1.9), skyAmb:mixc([0.62, 0.61, 0.59], [0.48, 0.44, 0.5], dusk), gndAmb:mixc([0.5, 0.43, 0.36], [0.36, 0.3, 0.3], dusk), fog:[60, 80], fogCol:skyHor, room:[HOME.L, HOME.N, HOME.R, HOME.F], roomH:HOME.H, exposure:1.06, envK:0.25};
      lights.push([[-2.55, 1.7, 5.7], scaleC([0.55, 0.55, 0.52], 1 - 0.7 * night)]);
      lights.push([[0.48, 1.55, 5.62], scaleC([1, 0.72, 0.42], 0.12 + 0.95 * night)]);
      lights.push([[0, 2.55, 2.0], scaleC([1, 0.86, 0.66], 0.95 * night)]);
      lights.push([[-4.4, 0.85, -0.5], scaleC([1, 0.7, 0.4], 0.08 + 0.55 * night)]);
    } else {
      o = {sunDir:SUN_STREET, sunCol:scaleC(sunCol, 1.3), skyAmb:mixc([0.5, 0.57, 0.68], [0.38, 0.38, 0.55], dusk), gndAmb:mixc([0.44, 0.41, 0.37], [0.32, 0.28, 0.3], dusk), fog:[30, 130], fogCol:skyHor, room:[0, 0, 0, 0], roomH:0, exposure:0.95, envK:1};
      lights.push([[-9.0, 4.0, -2.8], scaleC([1, 0.8, 0.5], 2.2 * night)]);
      lights.push([[6.3, 4.0, -2.8], scaleC([1, 0.8, 0.5], 2.2 * night)]);
      lights.push([[9.6, 1.6, 3.7], scaleC([0.95, 0.98, 1], 0.25 + 0.9 * night)]);
      const nearest = units.reduce((a, u) => Math.abs(u.cx - px) < Math.abs(a.cx - px) ? u : a);
      lights.push([[nearest.cx - 0.85, 2.0, 4.2], scaleC([1, 0.78, 0.5], 0.9 * night)]);
    }
    o.bounce = scaleC(mixc(o.sunCol, [1, 0.82, 0.62], place === 'home' ? 0.5 : 0.2), place === 'home' ? 0.085 : 0.05);
    o.skyTop = skyTop; o.skyHor = skyHor; o.cloudCol = mixc([1, 1, 1], [1, 0.78, 0.7], dusk);
    o.lights = lights; return o;
  }
  function render() {
    if (!ready || fallback) return;
    const w = canvas.width, h = canvas.height, L = lighting();
    const objs = dynamic.filter(d => d.place === place && (!d.visible || d.visible()));
    const lm = renderShadows(L, objs);
    if (tier === 'high' && post) sizePost(w, h);
    const fx = tier === 'high' && post;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fx ? post.scene.fb : null);
    gl.viewport(0, 0, w, h);
    gl.clearColor(L.skyHor[0], L.skyHor[1], L.skyHor[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
    const F = [sy * cp, -sp, cy * cp], R = [cy, 0, -sy], Up = cross(F, R), f = focal();
    gl.uniform3f(U.eye, px, cameraHeight(), pz); gl.uniform3fv(U.cR, R); gl.uniform3fv(U.cU, Up); gl.uniform3fv(U.cF, F);
    gl.uniform2f(U.scale, 2 * f / w, 2 * f / h); gl.uniform2f(U.clip, 0.04, 260);
    for (const k of ['sunDir', 'sunCol', 'skyAmb', 'gndAmb', 'fogCol', 'skyTop', 'skyHor', 'cloudCol', 'bounce']) gl.uniform3fv(U[k], L[k]);
    gl.uniform2fv(U.fog, L.fog); gl.uniform4fv(U.room, L.room); gl.uniform1f(U.roomH, L.roomH); gl.uniform1f(U.exposure, L.exposure);
    gl.uniform1f(U.night, env.night);
    const lp = [], lc = [];
    for (let i = 0; i < 4; i++) { const l = L.lights[i] || [[0, -100, 0], [0, 0, 0]]; lp.push(...l[0]); lc.push(...l[1]); }
    gl.uniform3fv(U.lp, lp); gl.uniform3fv(U.lc, lc);
    gl.uniform1f(U.useShadow, lm ? 1 : 0); gl.uniform1f(U.envK, L.envK);
    if (lm) {
      gl.uniformMatrix4fv(U.lvp, false, lm.m); gl.uniform1f(U.nOff, lm.texel * 1.6); gl.uniform1f(U.sBias, 0.012 / lm.depth);
      gl.uniform2f(U.smSize, SM, 1 / SM); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shadowTex); gl.uniform1i(U.smap, 1);
    } else { gl.uniformMatrix4fv(U.lvp, false, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); gl.uniform1f(U.nOff, 0); }
    gl.activeTexture(gl.TEXTURE0); gl.uniform1i(U.tex, 0);
    const pass = (mode) => {
      gl.uniform4f(U.xf, 0, 0, 0, 0); drawList(GPU[place], mode);
      for (const d of objs) {
        gl.uniform4f(U.xf, d.x, d.y + (d.bob || 0), d.z, d.yaw);
        const col = d.marker ? (markers[d.target] === 'red' ? [0.95, 0.35, 0.28, 0.7] : [1, 0.78, 0.25, 0.7]) : null;
        drawList(d.gpu, mode, col);
      }
    };
    gl.disable(gl.BLEND); gl.depthMask(true); pass(0);
    gl.enable(gl.BLEND); gl.depthMask(false);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); pass(1);
    gl.blendFunc(gl.ONE, gl.ONE); pass(2);
    gl.depthMask(true); gl.disable(gl.BLEND);
    if (fx) runPost(w, h, L);
  }
  function drawFallback() {
    const c = canvas.getContext('2d'); if (!c) return;
    const g = c.createLinearGradient(0, 0, 0, canvas.height); g.addColorStop(0, '#cfe3ee'); g.addColorStop(1, '#efe6d6');
    c.fillStyle = g; c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = '#3d4a44'; c.font = '600 16px ' + FONT; c.textAlign = 'center';
    c.fillText('当前浏览器不支持 WebGL，场景无法显示。手机内的玩法仍可正常进行。', canvas.width / 2, canvas.height / 2);
  }

  // ---------------------------------------------------------------- world state and movement
  let place = 'home', phone = true, px = -0.5, pz = 0.16, yaw = -0.06, pitch = 0.056, lookMode = 'off', lockAttempt = 0, hoverLast = null, suppressClickUntil = 0, wantsLook = false;
  let travel = [], autoGoal = null, nextGoal = null, walk = false, lastState = '', events = {}, raf = 0, lastFrame = 0, clock = 0, step = 0, activePointer = null;
  const held = new Set(), handlers = [];
  // Holding Shift makes the player run (keyboard walking and click-to-walk alike).
  let shiftHeld = false, running = false, resumeLook = false;
  // On-screen joystick: x strafes, y walks forward; pushing it to the rim runs.
  const stick = {x:0, y:0};
  function setStick(x, y) {
    x = clamp(Number(x) || 0, -1, 1); y = clamp(Number(y) || 0, -1, 1);
    if (Math.hypot(x, y) > 0.08 && !phone) { travel = []; autoGoal = null; nextGoal = null; }
    stick.x = x; stick.y = y;
  }
  const goals = {
    home:{
      exit:{x:3.37, z:5.91, look:[3.37, 6.55], aim:1.2, hit:[2.7, 0, 6.3, 4.05, 2.45, 6.6]},
      phone:{x:-1.57, z:2.32, look:[-1.6, 3.15], aim:0.5, hit:[-2.85, 0, 2.74, -0.46, 0.75, 3.76]},
      bed:{x:-2.0, z:-1.65, look:[-3.3, -1.65], aim:0.55, hit:[-4.65, 0, -2.45, -2.48, 1.15, -0.84]}
    },
    street:{
      home:{x:-8.34, z:3.45, look:[-8.34, 4.6], aim:1.2, hit:[-8.95, 0, 4.3, -7.7, 2.5, 4.65]},
      shop:{x:9.2, z:2.55, look:[9.0, 4.2], aim:1.3, hit:[8.0, 0, 3.5, 11.1, 3.0, 4.65]},
      board:{x:1.1, z:-1.95, look:[1.1, -3.2], aim:1.45, hit:[0.15, 0.85, -3.4, 2.05, 2.2, -3.05]}
    }
  };
  for (const u of units) goals.street[u.id] = {x:u.cx + 0.2, z:2.95, look:[u.cx + 0.55, 3.95], aim:1.35, hit:[u.cx - 0.65, 0, 3.55, u.cx + 1.25, 2.3, 4.65]};
  const limits = {home:[-4.44, -2.29, 4.44, 6.28], street:[-9.9, -3.7, 10.6, 4.2]};
  const bob = () => walk ? Math.sin(step) * (running ? 0.034 : 0.022) : 0;
  const cameraHeight = () => 1.5 + bob();
  const focal = () => Math.min(canvas.height * 1.02, canvas.width * 0.78);
  function free(x, z) { const [l, n, r, f] = limits[place]; return x >= l && x <= r && z >= n && z <= f && !blockers[place].some(([a, b, c, d]) => x > a - 0.1 && x < c + 0.1 && z > b - 0.1 && z < d + 0.1); }
  function cameraRay(sx, sy) {
    const f = focal(), u = (sx - canvas.width * 0.5) / f, v = (canvas.height * 0.5 - sy) / f;
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), si = Math.sin(yaw);
    const F = [si * cp, -sp, cy * cp], R = [cy, 0, -si], Up = cross(F, R);
    return norm3([F[0] + R[0] * u + Up[0] * v, F[1] + R[1] * u + Up[1] * v, F[2] + R[2] * u + Up[2] * v]).reduce((o, val, i) => (o['xyz'[i]] = val, o), {});
  }
  function pickGoal(ray) {
    const o = [px, cameraHeight(), pz], d = [ray.x, ray.y, ray.z];
    let best = Infinity, choice = null;
    for (const [id, g] of Object.entries(goals[place])) {
      let t0 = 0.05, t1 = 40;
      for (let k = 0; k < 3; k++) {
        const lo = g.hit[k], hi = g.hit[k + 3];
        if (Math.abs(d[k]) < 1e-6) { if (o[k] < lo || o[k] > hi) { t0 = Infinity; break; } continue; }
        let a = (lo - o[k]) / d[k], b = (hi - o[k]) / d[k]; if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) break;
      }
      if (t0 <= t1 && t0 < best) { best = t0; choice = id; }
    }
    return choice;
  }
  function near() {
    if (!canvas) return null;
    const id = pickGoal(cameraRay(canvas.width * 0.5, canvas.height * 0.5)), g = goals[place][id];
    return g && Math.hypot(px - g.x, pz - g.z) < 1.3 ? id : null;
  }
  function getState() { return {place, phone, nearby:near(), moving:walk, running:walk && running, lookMode}; }
  function changed() { const s = getState(), k = JSON.stringify(s); if (k !== lastState) { lastState = k; events.onChange?.(s); } }
  function stop() { travel = []; autoGoal = null; nextGoal = null; held.clear(); walk = false; }
  function turn(rad) { if (!Number.isFinite(rad) || modal()) return false; yaw = wrap(yaw + rad); changed(); return true; }
  function setPhone(v) { if (v && place !== 'home') return false; resumeLook = false; stopMouseLook(); stop(); phone = !!v; if (!phone) pitch = clamp(pitch, -0.2, 0.25); changed(); return true; }
  function enter(id) {
    const next = nextGoal; stop(); pitch = 0.04;
    if (id === 'exit') { place = 'street'; px = -8.34; pz = 3.05; yaw = 1.75; }
    else { place = 'home'; px = 3.37; pz = 5.4; yaw = -2.39; }
    changed(); events.onPlace?.(place);
    if (next) moveTo(next);
  }
  function perform(id) {
    if (phone || modal()) return false;
    if (id === 'home' || id === 'exit') { enter(id); return true; }
    // Talking to someone opens a dialog that needs the cursor; look resumes when it is closed with a click.
    resumeLook = lookMode !== 'off' && id !== 'phone';
    stopMouseLook();
    { stop(); if (id === 'phone') events.onPhone?.(); else if (id.startsWith('neighbor')) events.onDoor?.(id); else events.onSpot?.(id); changed(); }
    return true;
  }
  function interact() { const id = near(); return id ? perform(id) : false; }
  // A small walkability grid keeps tap-to-walk routes clear of furniture and residents.
  function routeTo(x, z) {
    const [l, n, r, f] = limits[place], cell = 0.18, w = Math.ceil((r - l) / cell) + 1, h = Math.ceil((f - n) / cell) + 1;
    const gx = i => l + (i % w) * cell, gz = i => n + Math.floor(i / w) * cell;
    const start = clamp(Math.round((px - l) / cell), 0, w - 1) + w * clamp(Math.round((pz - n) / cell), 0, h - 1);
    const queue = [start], parents = new Int32Array(w * h); parents.fill(-1); parents[start] = start;
    let end = start, score = Infinity;
    for (let k = 0; k < queue.length; k++) {
      const at = queue[k], ax = gx(at), az = gz(at), dist = (ax - x) ** 2 + (az - z) ** 2;
      if (dist < score) { score = dist; end = at; if (dist < cell * cell * 0.45) break; }
      for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const xx = (at % w) + dx, zz = Math.floor(at / w) + dz, index = xx + w * zz;
        if (xx < 0 || zz < 0 || xx >= w || zz >= h || parents[index] !== -1) continue;
        if (!free(gx(index), gz(index)) || (dx && dz && (!free(gx(index), az) || !free(ax, gz(index))))) continue;
        parents[index] = at; queue.push(index);
      }
    }
    if (score > cell * cell * 3) return [];
    const path = []; for (let at = end; at !== start; at = parents[at]) path.push([gx(at), gz(at)]); path.reverse();
    if (free(x, z)) path.push([x, z]); return path;
  }
  function moveTo(id) {
    if (phone || modal()) return false;
    resumeLook = false; stopMouseLook(); stop();
    const original = id;
    if (!goals[place][id]) {
      if (place === 'street' && goals.home[id]) id = 'home';
      else if (place === 'home' && goals.street[id] && id !== 'home') id = 'exit';
      else return false;
      nextGoal = original;
    }
    const g = goals[place][id]; travel = routeTo(g.x, g.z);
    if (!travel.length && Math.hypot(px - g.x, pz - g.z) > 0.3) { nextGoal = null; return false; }
    autoGoal = id; return true;
  }
  function modal() { return !!document.querySelector('dialog[open]'); }
  const actionKeys = new Set(['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' ', 'e']);
  function ignoreFocused(el, key) { return !!el?.closest?.('input,textarea,select,[contenteditable=true]') || ((key === ' ' || key === 'enter') && !!el?.closest?.('button,a,summary')); }
  function add(el, type, fn, opts) { el.addEventListener(type, fn, opts); handlers.push(() => el.removeEventListener(type, fn, opts)); }
  function syncMode(mode) { if (lookMode === mode) return; lookMode = mode; hoverLast = null; changed(); }
  function hoverFallback(attempt) { if (attempt !== lockAttempt || !wantsLook || phone || modal() || document.pointerLockElement === canvas) return; syncMode('hover'); }
  function stopMouseLook() {
    const wasActive = wantsLook || lookMode !== 'off' || (canvas && document.pointerLockElement === canvas);
    wantsLook = false; ++lockAttempt; activePointer = null; hoverLast = null;
    if (wasActive) { suppressClickUntil = performance.now() + 180; held.clear(); }
    if (canvas && document.pointerLockElement === canvas) { try { document.exitPointerLock(); } catch {} }
    syncMode('off');
  }
  function startMouseLook() {
    if (!canvas || phone || modal() || TOUCH) return false;
    if (lookMode === 'locked') return true;
    stop(); activePointer = null; wantsLook = true;
    const attempt = ++lockAttempt;
    canvas.focus({preventScroll:true});
    if (!canvas.requestPointerLock) { hoverFallback(attempt); return true; }
    try {
      const pending = canvas.requestPointerLock();
      if (pending?.catch) pending.catch(() => hoverFallback(attempt));
      setTimeout(() => { if (document.pointerLockElement !== canvas) hoverFallback(attempt); }, 220);
    } catch { hoverFallback(attempt); }
    return true;
  }
  // Mouse and touch look rates are scaled by the player's sensitivity setting.
  let sensitivity = 1;
  function mouseLook(dx, dy) { look(dx * sensitivity, dy * sensitivity); }
  function setSensitivity(k) { k = Number(k); if (Number.isFinite(k)) sensitivity = clamp(k, 0.2, 3); return sensitivity; }
  function look(dx, dy) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || (!dx && !dy)) return;
    const nextPitch = clamp(pitch + dy, -1.35, 1.35);
    if (!dx && nextPitch === pitch) return;
    yaw = wrap(yaw + dx); pitch = nextPitch; changed();
  }
  // Edge turning only applies while the cursor is over the visible part of the scene.
  function visibleRect() {
    const r = canvas.getBoundingClientRect();
    return {left:Math.max(0, r.left), top:Math.max(0, r.top), right:Math.min(innerWidth, r.right), bottom:Math.min(innerHeight, r.bottom)};
  }
  function overScene(x, y) { const r = visibleRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }
  function edgeSpeed(position, start, end) {
    if (end <= start || position < start || position > end) return 0;
    const margin = Math.min(60, (end - start) * 0.1);
    const left = clamp((start + margin - position) / margin, 0, 1), right = clamp((position - end + margin) / margin, 0, 1);
    return right * right - left * left;
  }
  function advanceEdgeLook(dt) {
    if (lookMode !== 'hover' || !hoverLast || dt <= 0) return;
    if (!overScene(hoverLast[0], hoverLast[1])) { hoverLast = null; return; }
    const r = visibleRect();
    mouseLook(edgeSpeed(hoverLast[0], r.left, r.right) * 1.6 * dt, edgeSpeed(hoverLast[1], r.top, r.bottom) * 1.0 * dt);
  }
  function floorMove(ray) {
    if (ray.y >= -0.025) return;
    const t = -cameraHeight() / ray.y, wx = px + ray.x * t, wz = pz + ray.z * t;
    if (free(wx, wz)) { stopMouseLook(); stop(); travel = routeTo(wx, wz); }
  }
  function input() {
    add(document, 'pointerlockchange', () => {
      if (document.pointerLockElement === canvas) { if (wantsLook && !phone && !modal()) syncMode('locked'); else stopMouseLook(); }
      else if (lookMode === 'locked') stopMouseLook();
    });
    add(document, 'pointerlockerror', () => hoverFallback(lockAttempt));
    add(document, 'mousemove', e => { if (lookMode === 'locked' && document.pointerLockElement === canvas && !phone && !modal()) mouseLook(e.movementX * 0.0026, e.movementY * 0.0026); });
    add(window, 'keydown', e => {
      shiftHeld = e.shiftKey;
      const k = e.key.toLowerCase();
      if (k === 'escape' && (lookMode !== 'off' || wantsLook)) { stopMouseLook(); return; }
      if (e.altKey || e.metaKey || e.ctrlKey || !actionKeys.has(k) || modal() || ignoreFocused(e.target, k)) return;
      if (phone && !(e.target === canvas && ['arrowleft', 'arrowright'].includes(k))) return;
      if (k === ' ' || k === 'e') { if (!e.repeat) { e.preventDefault(); interact(); } return; }
      e.preventDefault(); autoGoal = null; nextGoal = null; travel = []; held.add(k);
    });
    add(window, 'keyup', e => { shiftHeld = e.shiftKey; held.delete(e.key.toLowerCase()); });
    // A dialog closed by clicking (not Esc) hands control straight back to mouse look.
    add(document, 'cancel', () => { resumeLook = false; }, true);
    add(document, 'close', () => {
      if (!resumeLook) return;
      setTimeout(() => { if (!resumeLook || modal()) return; resumeLook = false; if (!phone) startMouseLook(); }, 0);
    }, true);
    add(window, 'blur', () => { shiftHeld = false; stopMouseLook(); stop(); changed(); });
    add(document, 'visibilitychange', () => { if (document.hidden) { stopMouseLook(); stop(); lastFrame = 0; changed(); } });
    add(document, 'pointermove', e => {
      if (lookMode !== 'hover' || e.pointerType !== 'mouse' || phone || modal()) return;
      if (!overScene(e.clientX, e.clientY)) { hoverLast = null; return; }
      const previous = hoverLast; hoverLast = [e.clientX, e.clientY];
      if (previous) mouseLook((e.clientX - previous[0]) * 0.0042, (e.clientY - previous[1]) * 0.0042);
    }, true);
    add(document, 'pointerout', e => { if (e.relatedTarget === null) hoverLast = null; }, true);
    add(document.documentElement, 'mouseleave', () => { hoverLast = null; });
    add(canvas, 'pointerdown', e => {
      if (modal() || e.button !== 0 || performance.now() < suppressClickUntil) return;
      if (lookMode === 'locked') {
        const ray = cameraRay(canvas.width * 0.5, canvas.height * 0.5);
        if (e.shiftKey) { stopMouseLook(); floorMove(ray); }
        else { const id = pickGoal(ray); if (id) moveTo(id); }
        return;
      }
      canvas.focus({preventScroll:true}); if (e.pointerType !== 'mouse') canvas.setPointerCapture?.(e.pointerId);
      activePointer = {id:e.pointerId, x:e.clientX, y:e.clientY, lastX:e.clientX, lastY:e.clientY, drag:false};
    });
    add(canvas, 'pointermove', e => {
      if (modal() || lookMode === 'locked') return;
      if (lookMode === 'hover' && e.pointerType === 'mouse') return;
      if (!activePointer || activePointer.id !== e.pointerId) return;
      const q = activePointer;
      if (Math.hypot(e.clientX - q.x, e.clientY - q.y) > 5) q.drag = true;
      if (q.drag) { travel = []; autoGoal = null; nextGoal = null; const s = 3.15 / Math.max(220, canvas.clientWidth); mouseLook((q.lastX - e.clientX) * s, (q.lastY - e.clientY) * s); }
      q.lastX = e.clientX; q.lastY = e.clientY;
    });
    add(canvas, 'pointercancel', () => { activePointer = null; });
    add(canvas, 'pointerup', e => {
      const q = activePointer; activePointer = null;
      if (!q || q.id !== e.pointerId || q.drag || phone || modal() || performance.now() < suppressClickUntil) return;
      const b = canvas.getBoundingClientRect();
      const ray = lookMode === 'hover' && !e.shiftKey ? cameraRay(canvas.width * 0.5, canvas.height * 0.5) : cameraRay((e.clientX - b.left) / b.width * canvas.width, (e.clientY - b.top) / b.height * canvas.height);
      if (e.shiftKey) { floorMove(ray); return; }
      const id = pickGoal(ray); if (id) { moveTo(id); return; }
      if (e.pointerType === 'mouse') { if (lookMode !== 'hover') startMouseLook(); }
      else floorMove(ray);
    });
  }
  function approachAngle(target, dt) { const a = wrap(target - yaw), rate = dt * 4.7; yaw = wrap(yaw + clamp(a, -rate, rate)); return Math.abs(a) < 0.05; }
  function advance(dt) {
    timeNow += clamp(timeTarget - timeNow, -dt * 0.25, dt * 0.25);
    for (const d of dynamic) {
      if (d.person && d.place === place) {
        const dist = Math.hypot(px - d.x, pz - d.z);
        const want = dist < 4.5 ? Math.atan2(px - d.x, pz - d.z) : d.base;
        const lim = clamp(wrap(want - d.base), -1.2, 1.2);
        d.yaw = wrap(d.yaw + clamp(wrap(d.base + lim - d.yaw), -dt * 2.5, dt * 2.5));
        d.bob = Math.sin(clock * 1.7 + d.phase) * 0.006;
      } else if (d.marker) { d.yaw += dt * 1.6; d.bob = Math.sin(clock * 2.4 + d.x) * 0.06; }
    }
    if (modal()) { if (wantsLook || lookMode !== 'off') { resumeLook = true; stopMouseLook(); } if (held.size || walk) { held.clear(); walk = false; changed(); } return; }
    advanceEdgeLook(dt);
    const prev = walk; walk = false; const sm = Math.hypot(stick.x, stick.y); running = (shiftHeld || sm > 0.92) && !phone;
    const rot = Number(held.has('arrowright')) - Number(held.has('arrowleft'));
    if (rot) yaw = wrap(yaw + rot * dt * 1.9);
    if (!phone) {
      const f = Number(held.has('w') || held.has('arrowup')) - Number(held.has('s') || held.has('arrowdown')), a = Number(held.has('d')) - Number(held.has('a'));
      if (sm > 0.08 && !f && !a) {
        const speed = (running ? 4.6 : 2.5) * dt * Math.min(1, (sm - 0.08) / 0.7), dx = (Math.sin(yaw) * stick.y + Math.cos(yaw) * stick.x) / sm * speed, dz = (Math.cos(yaw) * stick.y - Math.sin(yaw) * stick.x) / sm * speed;
        const ox = px, oz = pz; if (free(px + dx, pz)) px += dx; if (free(px, pz + dz)) pz += dz; walk = ox !== px || oz !== pz;
      } else if (f || a) {
        const m = Math.hypot(f, a), speed = (running ? 4.6 : 2.5) * dt / m, dx = (Math.sin(yaw) * f + Math.cos(yaw) * a) * speed, dz = (Math.cos(yaw) * f - Math.sin(yaw) * a) * speed;
        const ox = px, oz = pz; if (free(px + dx, pz)) px += dx; if (free(px, pz + dz)) pz += dz; walk = ox !== px || oz !== pz;
      } else if (travel.length) {
        let budget = (running ? 5.6 : 3.4) * dt; pitch += clamp(0.075 - pitch, -dt * 1.8, dt * 1.8);
        const aim = travel[Math.min(travel.length - 1, 4)]; approachAngle(Math.atan2(aim[0] - px, aim[1] - pz), dt);
        while (travel.length && budget > 0) { const [x, z] = travel[0], dx = x - px, dz = z - pz, dist = Math.hypot(dx, dz); if (dist <= budget) { px = x; pz = z; budget -= dist; travel.shift(); } else { px += dx * budget / dist; pz += dz * budget / dist; budget = 0; } }
        walk = true;
      } else if (autoGoal) {
        const g = goals[place][autoGoal];
        const wanted = Math.atan2(cameraHeight() - g.aim, Math.hypot(g.look[0] - px, g.look[1] - pz));
        pitch += clamp(wanted - pitch, -dt * 3.8, dt * 3.8);
        if (approachAngle(Math.atan2(g.look[0] - px, g.look[1] - pz), dt) && Math.abs(wanted - pitch) < 0.05) { const action = autoGoal; autoGoal = null; perform(action); }
      }
    }
    if (walk) step += dt * (running ? 13 : 9);
    changed();
  }
  function resize() {
    const cw = Math.max(1, canvas.clientWidth || 640), ch = Math.max(1, canvas.clientHeight || 360);
    const low = tier === 'low', budget = low ? (TOUCH ? 0.75e6 : 1.4e6) : (TOUCH ? 1.7e6 : 2.6e6);
    let dpr = Math.min(window.devicePixelRatio || 1, low ? 1.25 : 2);
    if (cw * ch * dpr * dpr > budget) dpr = Math.sqrt(budget / (cw * ch));
    const w = Math.round(cw * dpr), h = Math.round(ch * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; if (fallback) drawFallback(); }
  }
  function loop(ms) {
    raf = requestAnimationFrame(loop);
    if (document.hidden) { lastFrame = 0; return; }
    const dt = lastFrame ? Math.min((ms - lastFrame) / 1000, 0.09) : 0; lastFrame = ms; clock += dt;
    watchPerf(dt); resize(); advance(dt); render();
  }
  function init(callbacks = {}) {
    cancelAnimationFrame(raf); for (const fn of handlers.splice(0)) fn(); events = callbacks; canvas = document.getElementById('world');
    if (!canvas) return false; canvas.tabIndex = 0; canvas.style.touchAction = 'none'; canvas.style.imageRendering = 'auto';
    if (!ready && !fallback) {
      try {
        gl = canvas.getContext('webgl', {alpha:false, antialias:true, depth:true, stencil:false, powerPreference:'high-performance'}) || canvas.getContext('experimental-webgl');
        if (!gl) throw Error('no webgl');
        paintTextures(); buildHome(); buildStreet(); setupGL(); ready = true;
      } catch (err) { console.warn('World renderer unavailable:', err); fallback = true; }
    }
    stop(); place = 'home'; phone = true; px = -0.5; pz = 0.16; yaw = -0.06; pitch = 0.08; lookMode = 'off'; wantsLook = false; lastState = ''; lastFrame = 0;
    resize(); if (fallback) drawFallback(); else render();
    input(); changed(); raf = requestAnimationFrame(loop); return true;
  }
  function setTime(t, instant) { timeTarget = clamp(Number(t) || 0, 0, 1); if (instant) timeNow = timeTarget; }
  function setMarkers(m) { markers = {...m}; }
  // Debug-only camera placement for visual checks (enabled with #debug in the URL).
  function debugPose(p) { if (!location.hash.includes('debug')) return false; stop(); phone = false; place = p.place || place; px = p.x ?? px; pz = p.z ?? pz; yaw = p.yaw ?? yaw; pitch = p.pitch ?? pitch; if (p.t !== undefined) { timeTarget = timeNow = p.t; } changed(); return true; }
  window.World = {init, getState, setPhone, interact, moveTo, turn, startMouseLook, stopMouseLook, setTime, setMarkers, setSensitivity, getSensitivity:() => sensitivity, setStick, setQuality, getQuality:() => ({quality, tier}), touch:TOUCH, __pose:debugPose};
})();

/* World sprites: painted platforms, props, hazards, the climber, and title art.
   All shapes are drawn at gameplay coordinates; only the pixels are new. */
(function (global) {
  'use strict';

  const TAU = Math.PI * 2;
  const G = global.GFX;
  const { rgba, rr, glow, poly, clamp, lerp, hash, mixHex } = G;

  function shade(hex, amt) {
    const c = hex.match(/[0-9a-f]{2}/gi) || ['80', '80', '80'];
    const arr = c.map(v => clamp(parseInt(v, 16) + amt, 0, 255));
    return `rgb(${arr[0]},${arr[1]},${arr[2]})`;
  }

  /* Materials share one language: a dark silhouette, a lit top edge, a warm
     mid-face and a cool shadow. The palette is sampled from the painted
     backdrops so ledges sit inside the scene instead of floating over it. */
  const STYLE = {
    wood:   { top: '#a97a4a', face: '#6d4a2e', edge: '#e6bf82', dark: '#2a190f', trim: '#d8a45c', high: '#d7a96e' },
    roof:   { top: '#985448', face: '#5b2f2f', edge: '#e09a78', dark: '#251114', trim: '#d9a06a', high: '#c47a62' },
    stone:  { top: '#8a9099', face: '#515a64', edge: '#cbd5de', dark: '#202830', trim: '#9aa7a0', high: '#b4bec8' },
    marble: { top: '#d2bd96', face: '#90785a', edge: '#f6e8c6', dark: '#3a2d21', trim: '#e6bf6c', high: '#efe0b7' },
    iron:   { top: '#657077', face: '#394349', edge: '#aab7bd', dark: '#12191d', trim: '#74928a', high: '#8b979d' },
    bark:   { top: '#88704d', face: '#55432e', edge: '#d5b983', dark: '#21180f', trim: '#e2c27a', high: '#b09669' }
  };

  function stagePalette(p) { return p ? p : G.current(); }

  /* ------------------------------------------------------------ materials */

  function slab(ctx, p, s, radius) {
    const r = radius === undefined ? 5 : radius;
    ctx.fillStyle = s.dark;
    rr(ctx, p.x - 4, p.y + 7, p.w + 8, p.h + 12, r + 1);
    ctx.fill();
    const grad = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
    grad.addColorStop(0, s.high);
    grad.addColorStop(0.26, s.top);
    grad.addColorStop(0.72, s.face);
    grad.addColorStop(1, s.dark);
    ctx.fillStyle = grad;
    rr(ctx, p.x, p.y, p.w, p.h, r);
    ctx.fill();
    ctx.strokeStyle = rgba('#ffffff', 0.13);
    ctx.lineWidth = 1;
    rr(ctx, p.x + 1.5, p.y + 1.5, p.w - 3, p.h - 3, Math.max(0, r - 1));
    ctx.stroke();
    ctx.fillStyle = rgba(s.edge, 0.92);
    ctx.fillRect(p.x + 3, p.y + 1, p.w - 6, 2);
    ctx.fillStyle = rgba(s.dark, 0.85);
    ctx.fillRect(p.x + 3, p.y + p.h - 3, p.w - 6, 3);
  }

  function clipSlab(ctx, p, r, fn) {
    ctx.save();
    ctx.beginPath();
    rr(ctx, p.x, p.y, p.w, p.h, r);
    ctx.clip();
    fn();
    ctx.restore();
  }

  function woodGrain(ctx, p, s, seed) {
    clipSlab(ctx, p, 5, () => {
      ctx.strokeStyle = rgba(s.dark, 0.42);
      ctx.lineWidth = 1;
      for (let i = 1; i < Math.ceil(p.w / 36); i++) {
        const x = p.x + i * 36;
        ctx.beginPath(); ctx.moveTo(x, p.y); ctx.lineTo(x, p.y + p.h); ctx.stroke();
        ctx.strokeStyle = rgba(s.edge, 0.12);
        ctx.beginPath(); ctx.moveTo(x + 1, p.y); ctx.lineTo(x + 1, p.y + p.h); ctx.stroke();
        ctx.strokeStyle = rgba(s.dark, 0.42);
      }
      for (let i = 0; i < Math.ceil(p.w / 42); i++) {
        const x = p.x + 8 + hash(seed + i * 4.1) * (p.w - 16);
        ctx.strokeStyle = rgba(s.dark, 0.24);
        ctx.beginPath();
        ctx.moveTo(x, p.y + 3);
        ctx.bezierCurveTo(x + 7, p.y + p.h * 0.35, x - 6, p.y + p.h * 0.7, x + 3, p.y + p.h - 2);
        ctx.stroke();
      }
    });
  }

  function roofTiles(ctx, p, s) {
    clipSlab(ctx, p, 4, () => {
      for (let row = 0; row < 3; row++) {
        const y = p.y + 5 + row * 7;
        for (let i = -1; i < Math.ceil(p.w / 17) + 1; i++) {
          const x = p.x + i * 17 + (row % 2 ? 8 : 0);
          ctx.fillStyle = rgba(s.high, 0.30);
          ctx.beginPath(); ctx.arc(x, y, 6, Math.PI, TAU); ctx.fill();
          ctx.strokeStyle = rgba(s.dark, 0.48);
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(x, y + 1, 6, 0, Math.PI); ctx.stroke();
        }
      }
    });
  }

  function stoneCourses(ctx, p, s, seed) {
    clipSlab(ctx, p, 4, () => {
      const rows = Math.max(2, Math.round(p.h / 8));
      const rowH = p.h / rows;
      ctx.lineWidth = 1;
      for (let r = 1; r < rows; r++) {
        const y = p.y + r * rowH;
        ctx.strokeStyle = rgba(s.dark, 0.55);
        ctx.beginPath(); ctx.moveTo(p.x, y); ctx.lineTo(p.x + p.w, y); ctx.stroke();
        ctx.strokeStyle = rgba(s.edge, 0.16);
        ctx.beginPath(); ctx.moveTo(p.x, y + 1); ctx.lineTo(p.x + p.w, y + 1); ctx.stroke();
      }
      for (let i = 0; i < Math.ceil(p.w / 28); i++) {
        const x = p.x + hash(seed + i * 3.7) * p.w;
        const row = Math.floor(hash(seed + i * 2.3) * rows);
        const y = p.y + row * rowH;
        ctx.strokeStyle = rgba(s.dark, 0.5);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + rowH); ctx.stroke();
      }
      for (let i = 0; i < 5; i++) {
        const x = p.x + hash(seed + i * 8) * p.w;
        const y = p.y + 4 + hash(seed + i * 13) * Math.max(1, p.h - 8);
        ctx.fillStyle = rgba(s.edge, 0.18);
        ctx.fillRect(x, y, 4 + hash(i) * 6, 1);
      }
    });
  }

  function marbleVeins(ctx, p, s, seed) {
    clipSlab(ctx, p, 4, () => {
      for (let i = 0; i < 5; i++) {
        const x = p.x + hash(seed + i * 5) * p.w;
        ctx.strokeStyle = rgba('#fff4d4', 0.30);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, p.y);
        ctx.bezierCurveTo(x + 22, p.y + 7, x - 18, p.y + 16, x + 9, p.y + p.h);
        ctx.stroke();
      }
      ctx.fillStyle = rgba(s.dark, 0.16);
      for (let i = 0; i < 3; i++) {
        const x = p.x + hash(seed + i * 9) * p.w;
        ctx.beginPath(); ctx.ellipse(x, p.y + p.h * 0.6, 12, 3, 0.2, 0, TAU); ctx.fill();
      }
    });
  }

  function ironPlates(ctx, p, s, seed) {
    clipSlab(ctx, p, 3, () => {
      ctx.strokeStyle = rgba(s.dark, 0.6);
      ctx.lineWidth = 1.4;
      for (let i = 1; i < Math.ceil(p.w / 46); i++) {
        const x = p.x + i * 46;
        ctx.beginPath(); ctx.moveTo(x, p.y); ctx.lineTo(x, p.y + p.h); ctx.stroke();
      }
      ctx.fillStyle = rgba('#cfdadd', 0.45);
      for (let i = 0; i < Math.ceil(p.w / 30); i++) {
        const x = p.x + 14 + i * 30;
        if (x > p.x + p.w - 6) break;
        ctx.beginPath(); ctx.arc(x, p.y + 7, 2, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(s.dark, 0.7);
        ctx.beginPath(); ctx.arc(x + 0.5, p.y + 7.5, 1, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba('#cfdadd', 0.45);
      }
      ctx.fillStyle = rgba('#6b4a34', 0.20);
      for (let i = 0; i < 3; i++) {
        const x = p.x + hash(seed + i * 11) * p.w;
        ctx.fillRect(x, p.y + p.h - 8, 5, 8);
      }
    });
  }

  function barkRidges(ctx, p, s, seed) {
    clipSlab(ctx, p, 7, () => {
      for (let i = 0; i < 9; i++) {
        const x = p.x + hash(seed + i * 7.3) * p.w;
        ctx.strokeStyle = i % 2 ? rgba(s.dark, 0.5) : rgba(s.edge, 0.22);
        ctx.lineWidth = i % 2 ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(x, p.y + 1);
        ctx.bezierCurveTo(x + 9, p.y + 8, x - 8, p.y + 16, x + 3, p.y + p.h);
        ctx.stroke();
      }
      const kx = p.x + p.w * (0.3 + hash(seed) * 0.4);
      ctx.fillStyle = rgba(s.dark, 0.55);
      ctx.beginPath(); ctx.ellipse(kx, p.y + p.h * 0.55, 5, 3.5, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(s.edge, 0.3);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(kx, p.y + p.h * 0.55, 6, 4.5, 0, 0, TAU); ctx.stroke();
    });
  }

  /* -------------------------------------------------------------- platform */

  function drawWood(ctx, p, pal, t, seed) {
    const s = STYLE.wood;
    slab(ctx, p, s, 5);
    woodGrain(ctx, p, s, seed);
    ctx.fillStyle = rgba(s.dark, 0.85);
    if (p.w > 90) {
      const off = 26 + (seed * 20) % 30;
      ctx.fillRect(p.x + off, p.y + p.h, 8, 15 + (seed * 23) % 16);
      ctx.fillRect(p.x + p.w - off - 8, p.y + p.h, 8, 13 + (seed * 17) % 18);
      ctx.fillStyle = rgba(s.edge, 0.28);
      ctx.fillRect(p.x + off + 1, p.y + p.h, 2, 13);
    }
    ctx.fillStyle = rgba('#2a1a0d', 0.8);
    for (let i = 0; i < 2; i++) {
      ctx.beginPath(); ctx.arc(p.x + 10 + i * (p.w - 20), p.y + 9, 2, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = rgba(s.trim, 0.35);
    ctx.fillRect(p.x + 4, p.y + 5, p.w - 8, 1);
  }

  function drawRoof(ctx, p, pal, t, seed) {
    const s = STYLE.roof;
    slab(ctx, p, s, 4);
    roofTiles(ctx, p, s);
    ctx.fillStyle = rgba(s.dark, 0.9);
    ctx.fillRect(p.x - 4, p.y + p.h - 4, p.w + 8, 4);
    ctx.fillStyle = rgba(s.edge, 0.35);
    ctx.fillRect(p.x - 4, p.y + p.h - 4, p.w + 8, 1);
    if (p.w > 130) {
      const cx = p.x + p.w * (0.25 + (seed % 0.4));
      ctx.fillStyle = shade(s.face, 18);
      ctx.fillRect(cx, p.y - 22, 17, 24);
      ctx.fillStyle = rgba(s.edge, 0.4);
      ctx.fillRect(cx, p.y - 22, 3, 24);
      ctx.fillStyle = rgba(s.dark, 0.9);
      ctx.fillRect(cx - 2, p.y - 26, 21, 4);
    }
  }

  function drawStone(ctx, p, pal, t, seed) {
    const s = STYLE.stone;
    slab(ctx, p, s, 4);
    stoneCourses(ctx, p, s, seed);
    if (p.style !== 'marble' && p.style !== 'iron') {
      ctx.fillStyle = rgba('#7a9a63', 0.28);
      for (let i = 0; i < 5; i++) {
        const mx = p.x + hash(seed + i * 9) * p.w;
        ctx.beginPath(); ctx.ellipse(mx, p.y + 4, 7 + hash(seed + i) * 11, 2.5, 0, 0, TAU); ctx.fill();
      }
    }
  }

  function drawMarble(ctx, p, pal, t, seed) {
    const s = STYLE.marble;
    slab(ctx, p, s, 4);
    marbleVeins(ctx, p, s, seed);
    ctx.fillStyle = rgba(s.trim, 0.85);
    ctx.fillRect(p.x + 2, p.y + 1, p.w - 4, 2);
    ctx.fillRect(p.x, p.y + p.h - 4, p.w, 2);
    if (p.w > 120) {
      ctx.fillStyle = rgba(s.trim, 0.5);
      ctx.fillRect(p.x + 9, p.y + 5, 3, p.h - 10);
      ctx.fillRect(p.x + p.w - 12, p.y + 5, 3, p.h - 10);
    }
  }

  function drawIron(ctx, p, pal, t, seed) {
    const s = STYLE.iron;
    slab(ctx, p, s, 3);
    ironPlates(ctx, p, s, seed);
    ctx.fillStyle = rgba('#d7e2e5', 0.55);
    ctx.fillRect(p.x + 2, p.y + 1, p.w - 4, 2);
    ctx.strokeStyle = rgba('#8fd6c0', 0.16);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p.x + 6, p.y + p.h - 5);
    ctx.lineTo(p.x + p.w - 6, p.y + 5);
    ctx.stroke();
  }

  function drawBark(ctx, p, pal, t, seed) {
    const s = STYLE.bark;
    slab(ctx, p, s, 7);
    barkRidges(ctx, p, s, seed);
    ctx.fillStyle = rgba(s.edge, 0.55);
    ctx.fillRect(p.x + 5, p.y + 2, p.w - 10, 2);
    if (p.w > 80) {
      ctx.strokeStyle = rgba('#78a45f', 0.55);
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        const x = p.x + 12 + hash(seed + i * 13) * (p.w - 24);
        const len = 12 + hash(seed + i) * 26 + Math.sin(t * 0.02 + i) * 3;
        ctx.beginPath();
        ctx.moveTo(x, p.y + p.h);
        ctx.quadraticCurveTo(x + 7, p.y + p.h + len * 0.6, x + 2, p.y + p.h + len);
        ctx.stroke();
        ctx.fillStyle = rgba('#8fbd74', 0.6);
        ctx.beginPath(); ctx.ellipse(x + 2, p.y + p.h + len, 4, 2.5, 0.5, 0, TAU); ctx.fill();
      }
    }
  }

  /* ------------------------------------------------------------ decoration */

  function drawDecor(ctx, p, pal, t) {
    const seed = p.seed;
    switch (p.decor) {
      case 'crate': {
        const cx = p.x + 16 + hash(seed) * (p.w - 50);
        ctx.fillStyle = '#7a5531';
        ctx.fillRect(cx, p.y - 20, 24, 20);
        ctx.strokeStyle = rgba('#d7aa70', 0.5);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cx + 1, p.y - 19, 22, 18);
        ctx.beginPath(); ctx.moveTo(cx + 2, p.y - 18); ctx.lineTo(cx + 22, p.y - 2); ctx.stroke();
        break;
      }
      case 'pot': {
        const cx = p.x + 20 + hash(seed + 3) * (p.w - 40);
        ctx.fillStyle = '#a05e3e';
        ctx.beginPath(); ctx.ellipse(cx, p.y - 9, 8, 10, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#648550';
        ctx.beginPath(); ctx.ellipse(cx, p.y - 22, 9, 5, 0, 0, TAU); ctx.fill();
        break;
      }
      case 'lantern': {
        const lx = p.x + p.w - 22;
        const sway = Math.sin(t * 0.02 + seed) * 2;
        glow(ctx, lx + sway, p.y - 18, 42, pal.sun, 0.26);
        ctx.strokeStyle = rgba('#2a1b10', 0.9);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(lx, p.y); ctx.lineTo(lx + sway, p.y - 14); ctx.stroke();
        ctx.fillStyle = rgba('#ffe0a0', 0.9);
        rr(ctx, lx + sway - 5, p.y - 14, 10, 13, 3);
        ctx.fill();
        ctx.strokeStyle = rgba('#5a3a1d', 0.9);
        ctx.stroke();
        break;
      }
      case 'banner': {
        ctx.fillStyle = rgba('#8a2b32', 0.75);
        poly(ctx, [[p.x + 12, p.y + p.h], [p.x + 40, p.y + p.h], [p.x + 34, p.y + p.h + 42], [p.x + 26, p.y + p.h + 32], [p.x + 18, p.y + p.h + 42]]);
        ctx.fill();
        ctx.fillStyle = rgba('#e6bf76', 0.55);
        ctx.beginPath(); ctx.arc(p.x + 26, p.y + p.h + 16, 5, 0, TAU); ctx.fill();
        break;
      }
      case 'rune': {
        const pulse = 0.5 + 0.5 * Math.sin(t * 0.08 + seed);
        glow(ctx, p.x + p.w / 2, p.y + 2, 36 + pulse * 14, '#ffe3a2', 0.18 + pulse * 0.14);
        ctx.strokeStyle = rgba('#ffe9bc', 0.45 + pulse * 0.4);
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(p.x + p.w / 2, p.y + 1, p.w * 0.28, 4, 0, 0, TAU); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(p.x + p.w / 2 - 7, p.y + 1);
        ctx.lineTo(p.x + p.w / 2, p.y - 5);
        ctx.lineTo(p.x + p.w / 2 + 7, p.y + 1);
        ctx.stroke();
        break;
      }
      case 'crack': {
        const w = p.crumble || 22;
        const ratio = p.crumbleState === 'armed' ? clamp(p.crumbleTimer / w, 0, 1) : 1;
        ctx.strokeStyle = rgba('#ffd98a', p.crumbleState === 'armed' ? 0.95 : 0.34);
        ctx.lineWidth = 2;
        ctx.save();
        ctx.beginPath(); rr(ctx, p.x, p.y, p.w, p.h, 4); ctx.clip();
        for (let i = 0; i < 5; i++) {
          const x = p.x + 10 + i * (p.w - 20) / 4;
          ctx.beginPath();
          ctx.moveTo(x, p.y - 3);
          ctx.lineTo(x + 5, p.y + 8);
          ctx.lineTo(x - 2, p.y + 15);
          ctx.lineTo(x + 4, p.y + p.h + 3);
          ctx.stroke();
          ctx.strokeStyle = rgba('#2a150c', 0.4);
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x + 6, p.y + 8); ctx.lineTo(x + 1, p.y + 15); ctx.stroke();
          ctx.strokeStyle = rgba('#ffd98a', p.crumbleState === 'armed' ? 0.95 : 0.34);
          ctx.lineWidth = 2;
        }
        ctx.restore();
        if (p.crumbleState === 'armed') {
          glow(ctx, p.x + p.w / 2, p.y, 54, '#ffcf70', 0.22);
          ctx.strokeStyle = rgba('#ffe3a0', 0.85);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x + p.w / 2, p.y - 6, 13, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
          ctx.stroke();
        }
        break;
      }
      case 'moving': {
        const pulse = 0.4 + 0.25 * Math.sin(t * 0.05 + seed);
        ctx.strokeStyle = rgba('#a8e8d2', pulse);
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(p.x + p.w / 2, p.y + p.h + 7, p.w * 0.3, 5, 0, 0, TAU); ctx.stroke();
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.arc(p.x + p.w / 2 + i * 10, p.y + p.h + 7, 2, 0, TAU);
          ctx.fillStyle = rgba('#c8f4e2', pulse * 0.6); ctx.fill();
        }
        break;
      }
      case 'sign': {
        const cx = p.decorX !== undefined ? p.decorX : p.x + p.w * 0.5;
        ctx.fillStyle = rgba('#3a2617', 0.95);
        ctx.fillRect(cx - 3, p.y - 56, 6, 56);
        ctx.fillStyle = rgba('#75532f', 0.98);
        rr(ctx, cx - 44, p.y - 80, 88, 32, 4);
        ctx.fill();
        ctx.strokeStyle = rgba('#e0bb7e', 0.6);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = rgba('#e0bb7e', 0.4);
        ctx.fillRect(cx - 38, p.y - 74, 76, 1);
        G.text(ctx, 'CLIMB', cx, p.y - 59, 12, '#f2dbaa', 'center', 'Georgia, serif');
        break;
      }
      case 'gate': {
        ctx.fillStyle = rgba('#201610', 0.75);
        ctx.fillRect(p.x + 10, p.y - 58, p.w - 20, 58);
        ctx.fillStyle = rgba('#d9b069', 0.18);
        ctx.fillRect(p.x + 12, p.y - 56, p.w - 24, 54);
        ctx.strokeStyle = rgba('#e6c17c', 0.6);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x + 10, p.y - 58); ctx.lineTo(p.x + 10, p.y - 6);
        ctx.moveTo(p.x + p.w - 10, p.y - 58); ctx.lineTo(p.x + p.w - 10, p.y - 6);
        ctx.stroke();
        break;
      }
    }
  }

  function drawSupport(ctx, p, pal) {
    if (p.style === 'iron' || p.style === 'bark') return;
    const seed = p.seed;
    if (p.kind === 'ground') return;
    if (seed > 0.6) {
      ctx.strokeStyle = rgba(pal.ink, 0.42);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x + 20, p.y + p.h); ctx.lineTo(p.x + 20, p.y + p.h + 18);
      ctx.moveTo(p.x + p.w - 20, p.y + p.h); ctx.lineTo(p.x + p.w - 20, p.y + p.h + 14);
      ctx.stroke();
      ctx.fillStyle = rgba(pal.accent, 0.3);
      for (const x of [p.x + 20, p.x + p.w - 20]) {
        ctx.beginPath(); ctx.arc(x, p.y + p.h + (x === p.x + 20 ? 18 : 14), 2, 0, TAU); ctx.fill();
      }
    }
  }

  function drawDebugNumber(ctx, p) {
    if (!p.debugNumber) return;
    const label = String(p.debugNumber);
    const cx = p.x + p.w / 2;
    const ly = p.y - 12;
    ctx.save();
    ctx.font = '10px Menlo, monospace';
    const bw = Math.max(18, ctx.measureText(label).width + 8);
    ctx.fillStyle = 'rgba(4,6,9,0.82)';
    rr(ctx, cx - bw / 2, ly - 9, bw, 14, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,201,137,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    G.text(ctx, label, cx, ly + 1, 10, '#f4e6c8', 'center', 'Menlo, monospace');
    ctx.restore();
  }

  function drawPlatform(ctx, p, game) {
    if (p.crumbleState === 'broken') {
      if (game.debug) drawDebugNumber(ctx, p);
      return;
    }
    const pal = G.current();
    const t = game.frame;
    const seed = p.seed;
    switch (p.style) {
      case 'roof': drawRoof(ctx, p, pal, t, seed); break;
      case 'marble': drawMarble(ctx, p, pal, t, seed); break;
      case 'iron': drawIron(ctx, p, pal, t, seed); break;
      case 'bark': drawBark(ctx, p, pal, t, seed); break;
      case 'stone': drawStone(ctx, p, pal, t, seed); break;
      default: drawWood(ctx, p, pal, t, seed);
    }
    drawSupport(ctx, p, pal);
    drawDecor(ctx, p, pal, t);
    if (p.move) {
      ctx.save();
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = '#a8e6d2';
      rr(ctx, p.x - p.dx * 5, p.y - p.dy * 5, p.w, p.h, 4);
      ctx.fill();
      ctx.restore();
    }
    if (game.debug) drawDebugNumber(ctx, p);
  }

  /* ---------------------------------------------------------- world bounds */

  const BOUND_WALL = 56;

  function drawBoundWall(ctx, x0, x1, y0, y1, pal, t, innerRight) {
    const inner = innerRight ? x1 : x0;
    const outer = innerRight ? x0 : x1;
    const grad = ctx.createLinearGradient(inner, 0, outer, 0);
    grad.addColorStop(0, mixHex(STYLE.stone.top, pal.mid, 0.35));
    grad.addColorStop(0.22, mixHex(STYLE.stone.face, pal.mid, 0.2));
    grad.addColorStop(1, mixHex('#070a0f', pal.ink, 0.55));
    ctx.fillStyle = grad;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

    const rimX = innerRight ? x1 - 2 : x0;
    ctx.fillStyle = rgba(pal.accent, 0.4);
    ctx.fillRect(rimX, y0, 2, y1 - y0);
    ctx.fillStyle = rgba('#f4ecd6', 0.14);
    ctx.fillRect(innerRight ? x1 - 4 : x0 + 2, y0, 1, y1 - y0);

    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
    const rowH = 46, colW = (x1 - x0) / 2;
    const startY = Math.floor(y0 / rowH) * rowH;
    ctx.lineWidth = 1;
    let row = 0;
    for (let y = startY; y <= y1; y += rowH, row++) {
      ctx.strokeStyle = rgba('#05080b', 0.55);
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
      ctx.strokeStyle = rgba(pal.edge || '#cbd5de', 0.08);
      ctx.beginPath(); ctx.moveTo(x0, y + 1); ctx.lineTo(x1, y + 1); ctx.stroke();
      const off = row % 2 ? colW * 0.5 : 0;
      for (let x = x0 + off; x <= x1; x += colW) {
        ctx.strokeStyle = rgba('#05080b', 0.5);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + rowH); ctx.stroke();
      }
    }
    for (let i = 0; i < 8; i++) {
      const yy = y0 + hash(i + 2) * (y1 - y0);
      const wx = innerRight ? x1 - 6 - hash(i + 9) * 22 : x0 + 2 + hash(i + 9) * 22;
      ctx.fillStyle = rgba(i % 3 ? pal.accent : '#82a06a', 0.05 + hash(i) * 0.06);
      ctx.fillRect(wx, yy, 5 + hash(i + 4) * 14, 1 + hash(i + 6) * 2);
    }
    ctx.restore();
  }

  function drawBoundFloor(ctx, x0, x1, y0, y1, pal, t) {
    const lift = ctx.createLinearGradient(0, y0 - 20, 0, y0);
    lift.addColorStop(0, rgba(pal.accent, 0));
    lift.addColorStop(1, rgba(pal.accent, 0.1));
    ctx.fillStyle = lift;
    ctx.fillRect(x0, y0 - 20, x1 - x0, 20);

    const grad = ctx.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, mixHex(STYLE.stone.top, pal.low, 0.35));
    grad.addColorStop(0.12, mixHex(STYLE.stone.face, pal.mid, 0.3));
    grad.addColorStop(1, mixHex('#070a0d', pal.ink, 0.55));
    ctx.fillStyle = grad;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

    ctx.fillStyle = rgba(pal.accent, 0.6);
    ctx.fillRect(x0, y0, x1 - x0, 2);
    ctx.fillStyle = rgba('#f4ebd4', 0.18);
    ctx.fillRect(x0, y0 + 2, x1 - x0, 1);

    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
    const rowH = 18, colW = 120;
    ctx.lineWidth = 1;
    let row = 0;
    for (let y = y0; y < y1; y += rowH, row++) {
      ctx.strokeStyle = rgba('#05080b', 0.45);
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
      const off = row % 2 ? colW * 0.5 : 0;
      for (let x = x0 - ((x0 + off) % colW); x < x1; x += colW) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + rowH); ctx.stroke();
      }
    }
    for (let i = 0; i < 14; i++) {
      const xx = x0 + hash(i + 31) * (x1 - x0);
      const yy = y0 + 4 + hash(i + 71) * Math.min(10, y1 - y0 - 4);
      ctx.fillStyle = rgba(i % 3 === 0 ? pal.accent : '#8fa27a', 0.08 + hash(i) * 0.08);
      ctx.fillRect(xx, yy, 10 + hash(i + 5) * 22, 1.5);
    }
    ctx.restore();
  }

  function drawWorldBounds(ctx, game) {
    const world = game.world;
    if (!world || !world.bounds) return;
    const b = world.bounds;
    const floor = world.boundsFloor;
    const pal = G.current();
    const viewL = game.cam.x - G.W / 2 - 160;
    const viewR = game.cam.x + G.W / 2 + 160;
    const viewT = game.cam.y - 160;
    const viewB = game.cam.y + G.H + 160;

    if (floor && floor.y < viewB && floor.y + floor.h > viewT && viewR > b.minX && viewL < b.maxX) {
      const x0 = Math.max(b.minX, viewL);
      const x1 = Math.min(b.maxX, viewR);
      drawBoundFloor(ctx, x0, x1, floor.y, floor.y + floor.h, pal, game.frame);
    }
    if (viewL < b.minX && viewR > b.minX - BOUND_WALL) {
      const y0 = Math.max(b.minY, viewT), y1 = Math.min(b.maxY, viewB);
      if (y1 > y0) drawBoundWall(ctx, b.minX - BOUND_WALL, b.minX, y0, y1, pal, game.frame, true);
    }
    if (viewR > b.maxX && viewL < b.maxX + BOUND_WALL) {
      const y0 = Math.max(b.minY, viewT), y1 = Math.min(b.maxY, viewB);
      if (y1 > y0) drawBoundWall(ctx, b.maxX, b.maxX + BOUND_WALL, y0, y1, pal, game.frame, false);
    }
  }

  /* ------------------------------------------------------------------ props */

  function drawProp(ctx, prop, game) {
    const pal = G.current();
    const t = game.frame;
    switch (prop.type) {
      case 'passage': {
        const x = prop.x, y = prop.y, w = prop.w, h = prop.h;
        glow(ctx, x + w / 2, y + h / 2, 130, '#9ce6cb', 0.14 + 0.05 * Math.sin(t * 0.03));
        ctx.fillStyle = rgba('#243a35', 0.96);
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.lineTo(x, y + 62);
        ctx.quadraticCurveTo(x + w / 2, y - 36, x + w, y + 62);
        ctx.lineTo(x + w, y + h);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgba('#b6e6d0', 0.55);
        ctx.lineWidth = 4; ctx.stroke();
        ctx.strokeStyle = rgba('#e8f8ef', 0.18);
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x + 5, y + h); ctx.lineTo(x + 5, y + 64); ctx.stroke();
        ctx.fillStyle = rgba('#04100d', 0.96);
        ctx.beginPath();
        ctx.moveTo(x + 13, y + h);
        ctx.lineTo(x + 13, y + 68);
        ctx.quadraticCurveTo(x + w / 2, y - 6, x + w - 13, y + 68);
        ctx.lineTo(x + w - 13, y + h);
        ctx.closePath(); ctx.fill();
        for (let i = 0; i < 7; i++) {
          const px = x + 20 + hash(i + 4) * (w - 40);
          const py = y + 42 + ((t * 0.4 + hash(i) * h) % (h - 42));
          ctx.fillStyle = rgba('#b8f0d8', 0.45);
          ctx.beginPath(); ctx.arc(px, py, 1.5, 0, TAU); ctx.fill();
        }
        break;
      }
      case 'ladder': {
        const x = prop.x, y = prop.y, w = prop.w, h = prop.h;
        glow(ctx, x + w / 2, y + 40, 100, '#dfeac4', 0.14);
        ctx.strokeStyle = rgba('#5e482c', 0.95);
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(x + 6, y + h); ctx.lineTo(x + 6, y);
        ctx.moveTo(x + w - 6, y + h); ctx.lineTo(x + w - 6, y);
        ctx.stroke();
        ctx.strokeStyle = rgba('#d5b377', 0.9);
        ctx.lineWidth = 4;
        for (let i = 0; i < h / 24; i++) {
          const yy = y + h - 12 - i * 24;
          ctx.beginPath(); ctx.moveTo(x + 8, yy); ctx.lineTo(x + w - 8, yy); ctx.stroke();
        }
        ctx.fillStyle = rgba('#e6c98f', 0.5);
        ctx.fillRect(x + 3, y, 3, h);
        break;
      }
      case 'captureGate': {
        const x = prop.x, y = prop.y, w = prop.w, h = prop.h;
        glow(ctx, x + w / 2, y + h - 30, 160, '#eaa15f', 0.2);
        ctx.fillStyle = rgba('#2a1213', 0.96);
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.lineTo(x, y + 72);
        ctx.quadraticCurveTo(x + w / 2, y - 42, x + w, y + 72);
        ctx.lineTo(x + w, y + h);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgba('#e0b070', 0.75);
        ctx.lineWidth = 5; ctx.stroke();
        ctx.strokeStyle = rgba('#f2d398', 0.2);
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x + 5, y + h); ctx.lineTo(x + 5, y + 74); ctx.stroke();
        ctx.strokeStyle = rgba('#e0b060', 0.4);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x + w / 2, y + 56); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
        ctx.fillStyle = rgba('#c8c0ac', 0.45);
        for (let i = 0; i < 2; i++) {
          const gx = x + 18 + i * (w - 36);
          ctx.fillRect(gx - 1, y + 28, 2, h - 28);
          poly(ctx, [[gx - 5, y + 30], [gx + 5, y + 30], [gx, y + 12]]);
          ctx.fill();
        }
        break;
      }
      case 'greatGate': {
        const x = prop.x, y = prop.y, w = prop.w, h = prop.h;
        glow(ctx, x + w / 2, y + h / 2, 200, '#cce4f4', 0.16);
        ctx.strokeStyle = rgba('#b9d6ea', 0.35);
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w * 0.5, h * 0.5, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = rgba('#e4f2ff', 0.6);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w * 0.35, h * 0.35, 0, 0, TAU); ctx.stroke();
        for (let i = 0; i < 10; i++) {
          const a = i / 10 * TAU + t * 0.005;
          ctx.fillStyle = rgba('#e8f4ff', 0.55);
          ctx.beginPath();
          ctx.arc(x + w / 2 + Math.cos(a) * w * 0.43, y + h / 2 + Math.sin(a) * h * 0.43, 2.5, 0, TAU);
          ctx.fill();
        }
        break;
      }
      case 'altar': {
        const x = prop.x, y = prop.y, w = prop.w, h = prop.h;
        const beam = ctx.createLinearGradient(0, y - 500, 0, y + h);
        beam.addColorStop(0, rgba('#ffe7a8', 0));
        beam.addColorStop(1, rgba('#ffe7a8', 0.2));
        ctx.fillStyle = beam;
        poly(ctx, [[x + 20, y - 500], [x + w - 20, y - 500], [x + w + 34, y + h], [x - 34, y + h]]);
        ctx.fill();
        glow(ctx, x + w / 2, y + 40, 160, '#ffe3a0', 0.24);
        const stone = ctx.createLinearGradient(0, y + h - 40, 0, y + h);
        stone.addColorStop(0, '#e2cf9e');
        stone.addColorStop(1, '#6e5a3c');
        ctx.fillStyle = stone;
        ctx.fillRect(x + w * 0.32, y + h - 28, w * 0.36, 28);
        ctx.fillStyle = rgba('#3e2f1c', 0.95);
        ctx.fillRect(x + w * 0.25, y + h - 36, w * 0.5, 9);
        ctx.fillStyle = rgba('#e6c17c', 0.6);
        ctx.fillRect(x + w * 0.25, y + h - 36, w * 0.5, 2);
        const fy = y + 34 + Math.sin(t * 0.02) * 6;
        glow(ctx, x + w / 2, fy, 52, '#ffe3a0', 0.45);
        poly(ctx, [[x + w / 2, fy - 18], [x + w / 2 + 13, fy], [x + w / 2, fy + 20], [x + w / 2 - 13, fy]]);
        ctx.fillStyle = rgba('#fff0c8', 0.95); ctx.fill();
        ctx.strokeStyle = rgba('#c98f3c', 0.7); ctx.lineWidth = 1; ctx.stroke();
        break;
      }
      case 'signpost': {
        ctx.fillStyle = rgba('#4a3220', 0.98);
        ctx.fillRect(prop.x + 9, prop.y + 8, 7, prop.h + 18);
        ctx.fillStyle = rgba('#7d5a33', 0.98);
        rr(ctx, prop.x - 20, prop.y, 74, 28, 4);
        ctx.fill();
        ctx.strokeStyle = rgba('#e0bb7e', 0.55);
        ctx.lineWidth = 1.5; ctx.stroke();
        G.text(ctx, prop.text || '?', prop.x + 16, prop.y + 18, 9, '#f2dbaa', 'center');
        break;
      }
      case 'npc': {
        const x = prop.x, y = prop.y, w = prop.w, h = prop.h;
        const bob = Math.sin(t * 0.03 + (prop.seed || 0) * TAU) * 1.5;
        const cxp = x + w / 2;
        const robe = prop.robe || '#6b5a7a';
        const trim = prop.trim || '#d8c48a';
        glow(ctx, cxp, y + h * 0.45, 34, trim, 0.08);
        // robe
        ctx.fillStyle = rgba(robe, 0.96);
        ctx.beginPath();
        ctx.moveTo(cxp - 14, y + h);
        ctx.quadraticCurveTo(cxp - 16, y + h * 0.55, cxp - 7, y + h * 0.38);
        ctx.quadraticCurveTo(cxp, y + h * 0.34, cxp + 7, y + h * 0.38);
        ctx.quadraticCurveTo(cxp + 16, y + h * 0.55, cxp + 14, y + h);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgba(trim, 0.35);
        ctx.lineWidth = 1; ctx.stroke();
        // head / hood
        ctx.fillStyle = rgba(mixHex(robe, '#2a2030', 0.35), 0.98);
        ctx.beginPath();
        ctx.arc(cxp, y + 14 + bob, 9, 0, TAU);
        ctx.fill();
        // face
        ctx.fillStyle = rgba('#e8d0b0', 0.9);
        ctx.beginPath();
        ctx.ellipse(cxp, y + 16 + bob, 5.5, 6, 0, 0, TAU);
        ctx.fill();
        // eyes
        ctx.fillStyle = rgba('#3a2818', 0.85);
        ctx.beginPath(); ctx.arc(cxp - 2, y + 15 + bob, 0.8, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(cxp + 2, y + 15 + bob, 0.8, 0, TAU); ctx.fill();
        // staff
        ctx.strokeStyle = rgba('#8a6840', 0.9);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cxp + 11, y + h); ctx.lineTo(cxp + 10, y + 6 + bob); ctx.stroke();
        ctx.fillStyle = rgba(trim, 0.75);
        ctx.beginPath(); ctx.arc(cxp + 10, y + 5 + bob, 2.2, 0, TAU); ctx.fill();
        break;
      }
      case 'gate': {
        ctx.fillStyle = rgba('#e0bb7e', 0.2);
        ctx.fillRect(prop.x, prop.y, prop.w, 3);
        ctx.fillStyle = rgba('#fff0c8', 0.08);
        ctx.fillRect(prop.x, prop.y + 3, prop.w, 1);
        break;
      }
    }
  }

  /* ---------------------------------------------------------------- hazards */

  function drawHazard(ctx, h, t) {
    const x = h.x, y = h.y;
    if (h.type === 'blade') {
      glow(ctx, x, y, 76, '#f06a4a', 0.18);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(h.angle || 0);
      ctx.strokeStyle = rgba('#f0c090', 0.75);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, h.r + 18, -1.2, 1.2); ctx.stroke();
      ctx.fillStyle = rgba('#d8e0e4', 0.85);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, h.r + 22, -0.9, 0.9);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba('#ffffff', 0.35);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(h.r + 20, -2); ctx.lineTo(0, -h.r * 0.2); ctx.fill();
      ctx.fillStyle = '#2a333a';
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#f0a070', 0.8);
      ctx.beginPath(); ctx.arc(0, 0, 2, 0, TAU); ctx.fill();
      ctx.restore();
    } else if (h.type === 'orb') {
      glow(ctx, x, y, 66, '#f06a4a', 0.15);
      ctx.strokeStyle = rgba('#9aa6ac', 0.4);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y - 140); ctx.lineTo(x, y - h.r); ctx.stroke();
      const g = ctx.createRadialGradient(x - h.r * 0.3, y - h.r * 0.3, 1, x, y, h.r);
      g.addColorStop(0, '#76848a'); g.addColorStop(1, '#333d42');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, h.r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#20282d';
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU + (h.angle || 0);
        poly(ctx, [
          [x + Math.cos(a) * h.r * 0.8, y + Math.sin(a) * h.r * 0.8],
          [x + Math.cos(a + 0.18) * h.r * 1.45, y + Math.sin(a + 0.18) * h.r * 1.45],
          [x + Math.cos(a + 0.36) * h.r * 0.8, y + Math.sin(a + 0.36) * h.r * 0.8]
        ]);
        ctx.fill();
      }
      glow(ctx, x, y, h.r * 1.2, '#ff8a5a', 0.3);
      ctx.fillStyle = rgba('#ffb07a', 0.85);
      ctx.beginPath(); ctx.arc(x, y, h.r * 0.4, 0, TAU); ctx.fill();
    } else if (h.type === 'pendulum') {
      glow(ctx, x, y, 76, '#f06a4a', 0.18);
      const ax = h.anchorX, ay = h.anchorY;
      ctx.strokeStyle = rgba('#b0b8bc', 0.6);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = rgba('#8f9a9f', 0.8);
      ctx.beginPath(); ctx.arc(ax, ay, 4, 0, TAU); ctx.fill();
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(h.angle || 0);
      const g = ctx.createLinearGradient(-h.r, -h.r, h.r, h.r);
      g.addColorStop(0, '#9aa4a9'); g.addColorStop(1, '#4a575e');
      ctx.fillStyle = g;
      poly(ctx, [[0, -h.r * 1.6], [h.r * 0.9, 0], [0, h.r * 1.2], [-h.r * 0.9, 0]]);
      ctx.fill();
      ctx.strokeStyle = rgba('#f0c090', 0.75);
      ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = rgba('#ff8a5a', 0.6);
      ctx.beginPath(); ctx.moveTo(0, -h.r); ctx.lineTo(h.r * 0.3, 0); ctx.lineTo(0, h.r * 0.6); ctx.fill();
      ctx.restore();
    } else {
      glow(ctx, x, y, 66, '#f06a4a', 0.16);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(h.angle || 0);
      ctx.fillStyle = '#8c979c';
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU;
        ctx.lineTo(Math.cos(a) * h.r * 1.3, Math.sin(a) * h.r * 1.3);
        ctx.lineTo(Math.cos(a + 0.18) * h.r * 0.85, Math.sin(a + 0.18) * h.r * 0.85);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba('#e6ecef', 0.5); ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#2a3237';
      ctx.beginPath(); ctx.arc(0, 0, h.r * 0.45, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#f0a070', 0.7);
      ctx.beginPath(); ctx.arc(0, 0, h.r * 0.18, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  /* -------------------------------------------------------------- cosmetics */

  function leaf(ctx, x, y, rot, len, wide, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, len, wide, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawWristShackle(ctx, x, y, scale, t) {
    const s = scale || 1;
    const sway = Math.sin((t || 0) * 0.08) * 0.12;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.rotate(-0.32 + sway);
    ctx.lineCap = 'round';

    // The iron cuff sits across the wrist, with two broken links hanging.
    ctx.strokeStyle = '#87949b';
    ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.ellipse(0, 0, 4.8, 2.8, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#d8e1e5';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.ellipse(-0.3, -0.5, 3.8, 1.9, 0, Math.PI * 1.04, Math.PI * 1.92); ctx.stroke();
    ctx.strokeStyle = '#6d797f';
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(-3.4, 3.4, 1.5, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(-4.8, 5.8, 1.35, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  function drawBranchCrown(ctx, x, y, scale, t, alpha) {
    const s = scale || 1;
    const time = t || 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';

    // Woven band around the brow.
    ctx.strokeStyle = '#4a3421';
    ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.ellipse(0, 0.4, 9.4, 3.2, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#7b5a34';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.ellipse(0.2, -0.2, 8.4, 2.3, 0, 0, TAU); ctx.stroke();

    // Four branch points, each with a leaf or two.
    const twigs = [
      { x: -8.2, y: -0.8, tx: -11.5, ty: -8.5, bend: -3.2, rot: -0.85 },
      { x: -3.4, y: -1.6, tx: -4.2, ty: -12.2, bend: -1.2, rot: -0.25 },
      { x: 2.2, y: -1.7, tx: 3.1, ty: -12.8, bend: 1.1, rot: 0.25 },
      { x: 7.6, y: -0.9, tx: 11.0, ty: -8.2, bend: 3.0, rot: 0.85 }
    ];
    for (let i = 0; i < twigs.length; i++) {
      const b = twigs[i];
      const sway = Math.sin(time * 0.05 + i * 1.7) * 0.45;
      const tx = b.tx + sway;
      ctx.strokeStyle = i % 2 ? '#5d4328' : '#6b4d2c';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.quadraticCurveTo(b.x + b.bend, b.y - 5.6, tx, b.ty);
      ctx.stroke();
      // Small forked twig.
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(b.x + b.bend * 0.55, b.y - 5.2);
      ctx.lineTo(tx + (i < 2 ? -2 : 2), b.ty + 3.6);
      ctx.stroke();
      leaf(ctx, tx, b.ty + 0.4, b.rot + sway * 0.4, 2.1, 0.95,
        i % 2 ? '#7d9d50' : '#6a8b44');
      leaf(ctx, tx + (i < 2 ? -1.6 : 1.6), b.ty + 3.2, b.rot - 0.5, 1.5, 0.72,
        i % 2 ? '#91b35e' : '#5b7a3a');
    }
    ctx.restore();
  }

  function drawCosmeticIcon(ctx, id, x, y, scale, alpha) {
    const a = alpha === undefined ? 1 : alpha;
    ctx.save();
    ctx.globalAlpha = a;
    if (id === 'crown') drawBranchCrown(ctx, x, y, scale, 0, a);
    else drawWristShackle(ctx, x, y, scale, 0);
    ctx.restore();
  }

  /* ----------------------------------------------------------------- player */

  function drawPlayer(ctx, pl, game) {
    const t = game.frame;
    const cx = pl.x + pl.w / 2;
    const feet = pl.y + pl.h;
    const facing = pl.facing || 1;
    const pal = G.current();

    if (pl.grounded) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(cx, feet + 3, 16, 4, 0, 0, TAU); ctx.fill();
    }
    if (pl.dashTrail && pl.dashTrail.length) {
      for (let i = 0; i < pl.dashTrail.length; i++) {
        const tr = pl.dashTrail[i];
        ctx.globalAlpha = (i / pl.dashTrail.length) * 0.28;
        ctx.fillStyle = '#a8e8d8';
        rr(ctx, tr.x, tr.y, pl.w, pl.h, 8);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    ctx.save();
    ctx.translate(cx, feet);
    ctx.scale(facing, 1);

    const run = Math.abs(pl.vx) > 0.4 && pl.grounded;
    const phase = pl.runPhase || 0;
    const bob = run ? Math.sin(phase) * 1.6 : Math.sin(t * 0.04) * 0.8;
    const lean = pl.dashing ? 0.28 : (pl.diving ? -0.12 : (pl.grounded ? clamp(pl.vx * 0.015, -0.08, 0.08) : 0.05));

    if (pl.highJumpWindow > 0) {
      const k = pl.highJumpWindow / 15;
      ctx.strokeStyle = rgba('#ffd98a', 0.3 + k * 0.6);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18 + (1 - k) * 30, 5 + (1 - k) * 9, 0, 0, TAU);
      ctx.stroke();
    }
    if (game.fly) glow(ctx, 0, -20, 58, '#c6e8ff', 0.28);

    // Cape: two layers with a stitched hem.
    const capeSwing = Math.sin(t * 0.12 + phase * 0.5) * 3 + (pl.vx * -0.6);
    ctx.fillStyle = '#123d47';
    ctx.beginPath();
    ctx.moveTo(-6, -30 + bob);
    ctx.quadraticCurveTo(-18 - Math.max(0, -pl.vx) * 2.4, -16 + capeSwing, -14 - Math.max(0, -pl.vx) * 3, 3 + capeSwing);
    ctx.quadraticCurveTo(-4, -3, 4, -28 + bob);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(46,128,132,0.6)';
    ctx.beginPath();
    ctx.moveTo(-5, -29 + bob);
    ctx.quadraticCurveTo(-11, -16 + capeSwing, -9, -4);
    ctx.lineTo(-5, -9);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba('#e0bb7e', 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-12 - Math.max(0, -pl.vx) * 2.6, -1 + capeSwing);
    ctx.quadraticCurveTo(-5, -6, 2, -26 + bob);
    ctx.stroke();

    // Legs and boots.
    const swing = run ? Math.sin(phase) * 5 : (pl.grounded ? 0 : (pl.diving ? -2 : 2));
    ctx.strokeStyle = '#2b2018';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    if (pl.diving) {
      ctx.beginPath(); ctx.moveTo(-2, -14); ctx.lineTo(-7, -2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(3, -14); ctx.lineTo(8, -4); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(-3, -14); ctx.lineTo(-4 - swing * 0.6, -1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(3, -14); ctx.lineTo(4 + swing * 0.6, -1); ctx.stroke();
    }
    ctx.fillStyle = '#1b140f';
    rr(ctx, -9 - swing * 0.6, -4, 10, 5, 2); ctx.fill();
    rr(ctx, 2 + swing * 0.6, -4, 10, 5, 2); ctx.fill();
    ctx.fillStyle = rgba('#c99a5e', 0.5);
    ctx.fillRect(-8 - swing * 0.6, -4, 7, 1);
    ctx.fillRect(3 + swing * 0.6, -4, 7, 1);

    ctx.save();
    ctx.rotate(lean);
    const coat = ctx.createLinearGradient(0, -34, 0, -8);
    coat.addColorStop(0, '#2f7b80');
    coat.addColorStop(1, '#143b46');
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.moveTo(-8, -31 + bob);
    ctx.quadraticCurveTo(-12, -20, -8, -10);
    ctx.lineTo(7, -10);
    ctx.quadraticCurveTo(11, -22, 8, -31 + bob);
    ctx.closePath(); ctx.fill();
    // Lapels, trim and belt.
    ctx.fillStyle = 'rgba(210,175,110,0.18)';
    poly(ctx, [[-7, -31 + bob], [-1, -22 + bob], [-6, -12], [-9, -20 + bob]]); ctx.fill();
    ctx.strokeStyle = rgba('#ecca80', 0.85);
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-7, -12); ctx.lineTo(7, -12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, -13); ctx.stroke();
    ctx.fillStyle = '#6b4a2a';
    ctx.fillRect(-8, -18, 16, 3);
    ctx.fillStyle = '#f0c97d';
    rr(ctx, -2, -19, 4, 5, 1); ctx.fill();

    ctx.strokeStyle = '#245f66';
    ctx.lineWidth = 4;
    const armSwing = run ? Math.cos(phase) * 4 : (pl.dashing ? -8 : 0);
    ctx.beginPath();
    ctx.moveTo(5, -27 + bob);
    ctx.lineTo(10 + armSwing * 0.4, -16 + (pl.dashing ? -4 : 0));
    ctx.stroke();

    if (game.cosmetics && game.cosmetics.shackle && game.cosmetics.shackle.equipped) {
      const handX = 10 + armSwing * 0.4;
      const handY = -16 + (pl.dashing ? -4 : 0);
      const wx = 5 + (handX - 5) * 0.78;
      const wy = (-27 + bob) + (handY - (-27 + bob)) * 0.78;
      drawWristShackle(ctx, wx, wy, 1, t);
    }

    // Scarf.
    ctx.fillStyle = '#a54038';
    ctx.beginPath();
    ctx.moveTo(-1, -31 + bob);
    ctx.lineTo(4, -29 + bob);
    ctx.quadraticCurveTo(12 + Math.abs(pl.vx) * 1.5, -27 + Math.sin(t * 0.16) * 2, 16 + Math.abs(pl.vx) * 2, -32);
    ctx.lineTo(5, -26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(240,150,120,0.35)';
    ctx.beginPath(); ctx.moveTo(2, -29 + bob); ctx.lineTo(13 + Math.abs(pl.vx) * 1.6, -29); ctx.lineTo(5, -26); ctx.fill();

    // Hood and face.
    const hoodGrad = ctx.createLinearGradient(0, -50, 0, -28);
    hoodGrad.addColorStop(0, '#3f8d91');
    hoodGrad.addColorStop(1, '#194650');
    ctx.fillStyle = hoodGrad;
    ctx.beginPath();
    ctx.moveTo(-9, -32 + bob);
    ctx.quadraticCurveTo(-10, -48 + bob, 0, -49 + bob);
    ctx.quadraticCurveTo(10, -48 + bob, 9, -32 + bob);
    ctx.quadraticCurveTo(0, -27 + bob, -9, -32 + bob);
    ctx.fill();
    ctx.strokeStyle = rgba('#e8c882', 0.35);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-8, -33 + bob); ctx.quadraticCurveTo(0, -29 + bob, 8, -33 + bob); ctx.stroke();
    ctx.fillStyle = '#10252a';
    ctx.beginPath(); ctx.ellipse(1, -37 + bob, 5, 5.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffe8ba';
    ctx.beginPath(); ctx.arc(3.4, -38 + bob, 1.1, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,232,186,0.4)';
    ctx.beginPath(); ctx.arc(0.5, -38 + bob, 0.9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2f7b80';
    poly(ctx, [[-2, -48 + bob], [4, -55 + bob], [3, -44 + bob]]); ctx.fill();

    if (game.cosmetics && game.cosmetics.crown && game.cosmetics.crown.equipped) {
      drawBranchCrown(ctx, 0, -47.5 + bob, 1, t);
    }
    ctx.restore();

    // Hand lantern.
    const lx = -9, ly = -13 + bob;
    glow(ctx, lx, ly, 34, '#ffcf7a', 0.22);
    ctx.strokeStyle = '#d8b073';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(lx, ly - 2, 3, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#ffd88f';
    ctx.beginPath(); ctx.arc(lx, ly, 2.4, 0, TAU); ctx.fill();

    if (pl.diving) {
      const fg = ctx.createLinearGradient(0, -42, 0, 10);
      fg.addColorStop(0, rgba('#8fd6ff', 0));
      fg.addColorStop(1, rgba('#8fd6ff', 0.45));
      ctx.fillStyle = fg;
      poly(ctx, [[-9, -42], [9, -42], [4, 10], [-4, 10]]); ctx.fill();
    }
    if (pl.dashing) {
      ctx.strokeStyle = rgba('#b8f0e4', 0.4);
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-24 - i * 9, -30 + i * 8);
        ctx.lineTo(-48 - i * 9, -30 + i * 8);
        ctx.stroke();
      }
    }
    ctx.restore();

    if (pl.stunned) {
      for (let i = 0; i < 4; i++) {
        const a = t * 0.12 + i * TAU / 4;
        const sx = cx + Math.cos(a) * 18;
        const sy = pl.y - 10 + Math.sin(a) * 5;
        ctx.fillStyle = rgba('#ffe6a0', 0.9);
        ctx.beginPath(); ctx.arc(sx, sy, 1.6, 0, TAU); ctx.fill();
        glow(ctx, sx, sy, 10, '#ffe6a0', 0.22);
      }
    }
    if (game.fly) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = '#d6ecff';
      ctx.lineWidth = 2;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + s * 8, pl.y + 16);
        ctx.quadraticCurveTo(cx + s * 34, pl.y + 2, cx + s * 26, pl.y + 30);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + s * 12, pl.y + 20);
        ctx.quadraticCurveTo(cx + s * 38, pl.y + 18, cx + s * 30, pl.y + 38);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------ title vista */

  function drawFireflies(ctx, t) {
    for (let i = 0; i < 26; i++) {
      const x = hash(i + 12) * 1280;
      const y = 440 + hash(i + 70) * 260 + Math.sin(t * 0.02 + i) * 12;
      glow(ctx, x, y, 18, '#ffd98a', 0.18);
      ctx.fillStyle = 'rgba(255,234,180,0.8)';
      ctx.beginPath(); ctx.arc(x, y, 1.2, 0, TAU); ctx.fill();
    }
  }

  function drawTitleBackdrop(ctx, game) {
    const t = game.frame;
    if (G.drawTitleArt && G.drawTitleArt(ctx, game)) {
      drawFireflies(ctx, t);
      const shade = ctx.createLinearGradient(0, 460, 0, 720);
      shade.addColorStop(0, 'rgba(6,5,10,0)');
      shade.addColorStop(1, 'rgba(6,5,10,0.55)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 460, 1280, 260);
      return;
    }

    // Hand-drawn fallback title: the same castle-and-tree silhouette.
    const g = ctx.createLinearGradient(0, 0, 0, 720);
    g.addColorStop(0, '#070b18');
    g.addColorStop(0.34, '#1a2038');
    g.addColorStop(0.62, '#5b4a50');
    g.addColorStop(0.82, '#c07a52');
    g.addColorStop(1, '#e8a168');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1280, 720);
    for (let i = 0; i < 110; i++) {
      const x = hash(i + 2) * 1280;
      const y = hash(i + 90) * 400;
      const a = 0.15 + 0.6 * Math.abs(Math.sin(t * 0.015 + i));
      ctx.fillStyle = `rgba(230,240,255,${a * 0.7})`;
      ctx.fillRect(x, y, 1.3, 1.3);
    }
    glow(ctx, 980, 130, 220, '#ffe6b8', 0.22);
    ctx.fillStyle = 'rgba(255,239,204,0.75)';
    ctx.beginPath(); ctx.arc(980, 130, 42, 0, TAU); ctx.fill();
    for (let i = 0; i < 8; i++) {
      const y = 250 + i * 42 + Math.sin(t * 0.004 + i) * 8;
      const x = (i * 220 + t * 0.12) % 1800 - 260;
      ctx.fillStyle = `rgba(240,205,170,${0.045 + i * 0.006})`;
      ctx.beginPath(); ctx.ellipse(x, y, 280, 26, 0, 0, TAU); ctx.fill();
    }
    for (let i = 0; i < 14; i++) {
      const x = i * 110 - 60;
      const h = 40 + hash(i + 4) * 60;
      const base = 640 + hash(i) * 24;
      ctx.fillStyle = 'rgba(24,20,30,0.9)';
      ctx.fillRect(x, base - h, 76, h);
      poly(ctx, [[x - 10, base - h], [x + 38, base - h - 30], [x + 86, base - h]]);
      ctx.fill();
      if (i % 3 !== 0) {
        ctx.fillStyle = 'rgba(255,196,112,0.5)';
        ctx.fillRect(x + 18, base - h * 0.6, 7, 10);
        ctx.fillRect(x + 46, base - h * 0.6, 7, 10);
      }
    }
    const cbase = 620;
    ctx.fillStyle = 'rgba(24,24,36,0.95)';
    ctx.fillRect(470, 330, 340, cbase - 330);
    for (const tx of [450, 600, 710, 790]) {
      const tw = tx === 450 || tx === 790 ? 76 : 60;
      ctx.fillRect(tx, 260 + hash(tx) * 40, tw, cbase - 260);
      poly(ctx, [[tx - 10, 268], [tx + tw / 2, 200], [tx + tw + 10, 268]]);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,196,112,0.36)';
      for (let k = 0; k < 3; k++) ctx.fillRect(tx + 14 + k * 16, 300 + k * 26, 6, 12);
      ctx.fillStyle = 'rgba(24,24,36,0.95)';
    }
    glow(ctx, 640, 540, 90, '#ffb86a', 0.18);
    const tx = 640;
    ctx.strokeStyle = 'rgba(16,12,20,0.95)';
    ctx.lineWidth = 74;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tx, 340);
    ctx.bezierCurveTo(tx - 30, 270, tx + 26, 190, tx + 4, 40);
    ctx.stroke();
    ctx.lineWidth = 38;
    ctx.beginPath();
    ctx.moveTo(tx - 4, 210);
    ctx.bezierCurveTo(tx - 120, 160, tx - 190, 120, tx - 260, 40);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tx + 8, 160);
    ctx.bezierCurveTo(tx + 120, 120, tx + 170, 80, tx + 240, 20);
    ctx.stroke();
    ctx.lineWidth = 18;
    ctx.beginPath(); ctx.moveTo(tx - 140, 145); ctx.bezierCurveTo(tx - 210, 110, tx - 240, 80, tx - 300, 90); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tx + 130, 110); ctx.bezierCurveTo(tx + 200, 90, tx + 230, 50, tx + 300, 60); ctx.stroke();
    glow(ctx, tx, 120, 340, '#ffe0a0', 0.08);
    for (let i = 0; i < 80; i++) {
      const a = hash(i + 7) * TAU;
      const r = 60 + hash(i + 40) * 300;
      const x = tx + Math.cos(a) * r;
      const y = 120 + Math.sin(a) * r * 0.55;
      const sw = Math.sin(t * 0.01 + i) * 4;
      ctx.fillStyle = `rgba(${i % 3 ? '255,214,130' : '120,200,160'},${0.05 + hash(i) * 0.12})`;
      ctx.beginPath(); ctx.ellipse(x + sw, y, 12 + hash(i + 3) * 12, 4.5, hash(i) * TAU, 0, TAU); ctx.fill();
    }
    for (let i = 0; i < 7; i++) {
      const x = i * 210 - 80;
      ctx.fillStyle = 'rgba(10,9,14,0.98)';
      ctx.fillRect(x, 620, 230, 120);
      poly(ctx, [[x - 12, 620], [x + 115, 570], [x + 242, 620]]);
      ctx.fill();
    }
    drawFireflies(ctx, t);
  }

  global.Sprites = {
    drawPlatform, drawProp, drawHazard, drawPlayer, drawWorldBounds,
    drawTitleBackdrop, drawCosmeticIcon, STYLE
  };
})(window);

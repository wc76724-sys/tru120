/* Painterly HD-2D-ish scenery: painted backdrops with procedural fallback. */
(function (global) {
  'use strict';

  const TAU = Math.PI * 2;
  const W = 1280, H = 720;

  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const hash = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  };
  const hash2 = (a, b) => hash(a * 17.13 + b * 91.7);

  const toByte = (v) => Math.max(0, Math.min(255, Math.round(v)));
  function hexRgb(color) {
    if (typeof color !== 'string') return [128, 128, 128];
    if (color.charCodeAt(0) === 114) { // rgb()/rgba()
      const m = color.match(/rgba?\(([^)]+)\)/i);
      if (m) {
        const p = m[1].split(',').map(v => parseFloat(v));
        return [toByte(p[0] || 0), toByte(p[1] || 0), toByte(p[2] || 0)];
      }
    }
    let h = color.replace('#', '').trim();
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    if (h.length >= 6) {
      const c = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
      if (c.every(Number.isFinite)) return c;
    }
    return [128, 128, 128];
  }
  function rgbHex(c) {
    return '#' + c.map(v => toByte(v).toString(16).padStart(2, '0')).join('');
  }
  function rgba(hex, a) {
    const c = hexRgb(hex);
    return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  }
  function mixHex(a, b, t) {
    const ca = hexRgb(a), cb = hexRgb(b);
    return rgbHex([
      lerp(ca[0], cb[0], t),
      lerp(ca[1], cb[1], t),
      lerp(ca[2], cb[2], t)
    ]);
  }
  function mixPal(a, b, t) {
    const out = {};
    for (const k in a) out[k] = b[k] ? mixHex(a[k], b[k], t) : a[k];
    return out;
  }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function glow(ctx, x, y, r, color, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(color, alpha));
    g.addColorStop(0.35, rgba(color, alpha * 0.55));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  function poly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }
  function text(ctx, str, x, y, size, color, align, font, spacing) {
    ctx.fillStyle = color;
    ctx.font = `${size}px ${font || 'Georgia, serif'}`;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'alphabetic';
    if (spacing) {
      ctx.save();
      ctx.letterSpacing = spacing + 'px';
      ctx.fillText(str, x, y);
      ctx.restore();
    } else {
      ctx.fillText(str, x, y);
    }
  }
  function spacedText(ctx, str, x, y, size, color, align, spacing, font) {
    ctx.save();
    ctx.font = `${size}px ${font || 'Georgia, serif'}`;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    const sp = spacing || 4;
    let total = 0;
    const widths = [];
    for (const ch of str) {
      const w = ctx.measureText(ch).width;
      widths.push(w);
      total += w + sp;
    }
    total -= sp;
    let cx = align === 'center' ? x - total / 2 : (align === 'right' ? x - total : x);
    for (let i = 0; i < str.length; i++) {
      ctx.fillText(str[i], cx, y);
      cx += widths[i] + sp;
    }
    ctx.restore();
  }

  /* -------------------------------------------------------------- palette */
  const GFX = {
    W, H, clamp, lerp, hash, hash2, rgba, mixHex, rr, glow, poly, text, spacedText,
    palette: null,
    prevPalette: null,
    theme: null,
    prevTheme: null,
    blend: 1,
    lastStage: -999,
    setStage(stage, instant) {
      if (!stage) return;
      if (stage.id === this.lastStage && this.palette) return;
      const nextTheme = stage.theme || 'market';
      if (instant || !this.palette) {
        this.palette = Object.assign({}, stage.palette);
        this.prevPalette = Object.assign({}, stage.palette);
        this.theme = nextTheme;
        this.prevTheme = nextTheme;
        this.blend = 1;
      } else {
        this.prevPalette = mixPal(this.prevPalette || this.palette, this.palette, this.blend);
        this.palette = Object.assign({}, stage.palette);
        if (nextTheme !== this.theme) {
          this.prevTheme = this.theme || nextTheme;
          this.theme = nextTheme;
        } else {
          this.prevTheme = this.theme;
        }
        this.blend = 0;
      }
      this.lastStage = stage.id;
    },
    reset() {
      this.palette = null;
      this.prevPalette = null;
      this.theme = null;
      this.prevTheme = null;
      this.blend = 1;
      this.lastStage = -999;
    },
    current() {
      if (!this.palette) {
        return { top: '#0a0d16', mid: '#243044', low: '#8c6a55', haze: '#cba47a', sun: '#ffe0a8', far: '#141b28', near: '#090d14', accent: '#e0b060', ink: '#05070b' };
      }
      if (this.blend < 1 && this.prevPalette) {
        const t = this.blend;
        return mixPal(this.prevPalette, this.palette, t * t * (3 - 2 * t));
      }
      return this.palette;
    },
    /* Advance the palette blend exactly once per rendered frame. */
    advance(step) {
      if (this.blend < 1) this.blend = Math.min(1, this.blend + (step || 0.05));
    }
  };

  /* ------------------------------------------------------------ background */

  /* One painted backdrop per area. The images live in assets/art and are
     loaded once; the procedural scenery below is kept as a fallback while a
     file is loading or if an asset is unavailable. */
  const ART_NAMES = {
    title: 'title', market: 'market', roofs: 'roofs', moat: 'moat',
    grounds: 'grounds', interior: 'interior', dungeon: 'dungeon',
    exterior: 'exterior', tree: 'tree'
  };
  const ART_EXT = ['png', 'jpg', 'webp'];
  const art = {};

  function loadArt() {
    for (const key in ART_NAMES) {
      const name = ART_NAMES[key];
      const img = new Image();
      let ext = 0;
      img.decoding = 'async';
      img.onload = () => { art[key] = img; };
      img.onerror = () => {
        ext++;
        if (ext < ART_EXT.length) img.src = 'assets/art/' + name + '.' + ART_EXT[ext] + '?v=13';
      };
      img.src = 'assets/art/' + name + '.' + ART_EXT[0] + '?v=13';
    }
  }
  loadArt();

  GFX.artReady = function (key) { return !!(art[key] && art[key].naturalWidth); };

  /* Cover the frame with a small overscan so the painted art can breathe as
     the camera climbs instead of sitting perfectly flat behind the ledges. */
  function drawArt(ctx, key, game) {
    const img = art[key];
    if (!img || !img.naturalWidth) return false;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const scale = Math.max(W / iw, H / ih) * 1.07;
    const dw = iw * scale, dh = ih * scale;
    const slackX = Math.max(0, (dw - W) / 2);
    const slackY = Math.max(0, (dh - H) / 2);
    const dx = (W - dw) / 2 + slackX * Math.sin(game.cam.x * 0.0011 + game.frame * 0.0016);
    const dy = (H - dh) / 2 + slackY * Math.sin(game.cam.y * 0.00055 + game.frame * 0.0024);
    ctx.drawImage(img, dx, dy, dw, dh);
    return true;
  }
  GFX.drawArt = drawArt;
  GFX.drawTitleArt = function (ctx, game) { return drawArt(ctx, 'title', game); };

  function sky(ctx, p, game) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.top);
    g.addColorStop(0.42, p.mid);
    g.addColorStop(0.78, p.low);
    g.addColorStop(1, p.haze);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Celestial body, drifting with parallax.
    const cx = W * 0.73 - game.cam.x * 0.012;
    const cy = H * 0.2 - game.cam.y * 0.008;
    glow(ctx, cx, cy, 250, p.sun, 0.24);
    ctx.fillStyle = rgba(p.sun, 0.5);
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rgba('#ffffff', 0.18);
    ctx.beginPath();
    ctx.arc(cx - 8, cy - 8, 26, 0, TAU);
    ctx.fill();

    // Slow high cloud bands.
    ctx.save();
    ctx.globalAlpha = 0.18;
    for (let i = 0; i < 6; i++) {
      const y = H * 0.12 + i * 62 - ((game.cam.y * 0.01 + game.frame * 0.06) % 380);
      const x = (i * 271 + game.frame * (0.08 + i * 0.01)) % (W + 500) - 250;
      ctx.fillStyle = p.haze;
      ctx.beginPath();
      ctx.ellipse(x, y, 220 + i * 30, 26 + i * 4, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + 130, y + 12, 150, 18, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function townRoof(ctx, x, base, w, h, color, lightColor, lit) {
    ctx.fillStyle = color;
    ctx.fillRect(x, base - h, w, h);
    // roof
    poly(ctx, [[x - 16, base - h], [x + w / 2, base - h - 42], [x + w + 16, base - h]]);
    ctx.fill();
    // chimney
    ctx.fillRect(x + w * 0.68, base - h - 48, 12, 28);
    if (lit) {
      ctx.fillStyle = lightColor;
      for (let i = 0; i < 3; i++) {
        const wx = x + 18 + i * (w / 3.4);
        ctx.fillRect(wx, base - h * 0.62, 8, 12);
      }
    }
  }

  function drawMarket(ctx, p, game) {
    // Bunting line
    ctx.save();
    ctx.strokeStyle = rgba(p.ink, 0.35);
    ctx.lineWidth = 1.5;
    for (let row = 0; row < 3; row++) {
      const yy = H * (0.24 + row * 0.13) - (game.cam.y * 0.02 % 120);
      ctx.beginPath();
      ctx.moveTo(-40, yy);
      ctx.quadraticCurveTo(W / 2, yy + 60, W + 40, yy);
      ctx.stroke();
      for (let i = 0; i < 24; i++) {
        const t = i / 23;
        const x = lerp(-40, W + 40, t);
        const y = lerp(yy, yy + 60, 4 * t * (1 - t));
        poly(ctx, [[x - 5, y], [x + 5, y], [x, y + 12]]);
        ctx.fillStyle = i % 3 === 0 ? rgba(p.accent, 0.5) : rgba(p.sun, 0.28);
        ctx.fill();
      }
    }
    ctx.restore();

    // Far town
    const base = H * 0.83 - (game.cam.y * 0.035 % 90);
    for (let i = 0; i < 11; i++) {
      const w = 120 + hash(i + 2) * 80;
      const x = i * 148 - 160 - (game.cam.x * 0.04 % 148);
      townRoof(ctx, x, base, w, 70 + hash(i + 9) * 80, rgba(p.far, 0.75), p.sun, i % 3 !== 0);
    }
    // Near town
    const base2 = H * 1.02 - (game.cam.y * 0.075 % 120);
    for (let i = 0; i < 8; i++) {
      const w = 160 + hash(i + 30) * 90;
      const x = i * 206 - 120 - (game.cam.x * 0.09 % 206);
      townRoof(ctx, x, base2, w, 120 + hash(i + 40) * 60, rgba(p.near, 0.85), p.accent, false);
    }
    // Hanging lanterns
    for (let i = 0; i < 9; i++) {
      const x = (i * 167 + 40 - (game.cam.x * 0.16 % 167));
      const y = H * 0.36 + hash(i + 4) * 120 - (game.cam.y * 0.06 % 160);
      glow(ctx, x, y, 34, p.sun, 0.18);
      ctx.fillStyle = rgba(p.accent, 0.8);
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, TAU);
      ctx.fill();
    }
  }

  function drawRoofs(ctx, p, game) {
    const base = H * 0.95 - (game.cam.y * 0.06 % 160);
    for (let i = 0; i < 8; i++) {
      const w = 210 + hash(i + 3) * 100;
      const x = i * 196 - 200 - (game.cam.x * 0.07 % 196);
      const h = 90 + hash(i + 7) * 70;
      ctx.fillStyle = rgba(p.far, 0.8);
      ctx.fillRect(x, base - h, w, h);
      poly(ctx, [[x - 18, base - h], [x + w / 2, base - h - 58], [x + w + 18, base - h]]);
      ctx.fillStyle = rgba(p.near, 0.9);
      ctx.fill();
      // dormer
      ctx.fillStyle = rgba(p.accent, 0.35);
      ctx.fillRect(x + w * 0.5 - 12, base - h - 22, 24, 18);
      // chimney
      ctx.fillStyle = rgba(p.ink, 0.8);
      ctx.fillRect(x + w * 0.78, base - h - 66, 18, 40);
      if (i % 2 === 0) {
        ctx.fillStyle = rgba(p.haze, 0.08);
        ctx.beginPath();
        ctx.ellipse(x + w * 0.79, base - h - 80 - (game.frame * 0.15 % 50), 20, 38, 0, 0, TAU);
        ctx.fill();
      }
    }
    // Birds
    ctx.strokeStyle = rgba(p.ink, 0.5);
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 7; i++) {
      const x = (i * 213 + game.frame * 0.35) % (W + 100) - 50;
      const y = H * 0.22 + hash(i + 11) * 140;
      const f = Math.sin(game.frame * 0.08 + i) * 5;
      ctx.beginPath();
      ctx.moveTo(x - 7, y + f);
      ctx.quadraticCurveTo(x - 3, y - 4, x, y);
      ctx.quadraticCurveTo(x + 3, y - 4, x + 7, y + f);
      ctx.stroke();
    }
  }

  function drawMoat(ctx, p, game) {
    // Distant wall and towers
    ctx.fillStyle = rgba(p.far, 0.9);
    ctx.fillRect(0, H * 0.42, W, H * 0.22);
    for (let i = 0; i < 7; i++) {
      const x = i * 210 - 80 - (game.cam.x * 0.03 % 210);
      const w = 70 + hash(i + 5) * 40;
      ctx.fillStyle = rgba(p.near, 0.9);
      ctx.fillRect(x, H * 0.3, w, H * 0.34);
      poly(ctx, [[x - 9, H * 0.3], [x + w / 2, H * 0.22], [x + w + 9, H * 0.3]]);
      ctx.fill();
      ctx.fillStyle = rgba(p.accent, 0.25);
      for (let k = 0; k < 2; k++) ctx.fillRect(x + 16 + k * 24, H * 0.36, 8, 18);
    }
    // Water
    const waterY = H * 0.64;
    const g = ctx.createLinearGradient(0, waterY, 0, H);
    g.addColorStop(0, rgba(p.mid, 0.9));
    g.addColorStop(1, rgba(p.ink, 0.98));
    ctx.fillStyle = g;
    ctx.fillRect(0, waterY, W, H - waterY);
    // Moon path
    ctx.save();
    ctx.globalAlpha = 0.2;
    for (let i = 0; i < 18; i++) {
      const y = waterY + i * 7 + (game.frame * 0.2 % 7);
      const w = 40 + Math.sin(i * 0.9 + game.frame * 0.02) * 34;
      ctx.fillStyle = p.sun;
      ctx.fillRect(W * 0.73 - w / 2 + Math.sin(i + game.frame * 0.03) * 8, y, w, 1.5);
    }
    ctx.restore();
    // Mist
    ctx.fillStyle = rgba(p.haze, 0.1);
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse((i * 340 + game.frame * 0.2) % (W + 400) - 200, waterY - 20 + i * 16, 260, 24, 0, 0, TAU);
      ctx.fill();
    }
  }

  function drawGrounds(ctx, p, game) {
    // Castle facade
    const base = H * 0.78;
    ctx.fillStyle = rgba(p.far, 0.75);
    ctx.fillRect(W * 0.18, H * 0.26, W * 0.64, base - H * 0.26);
    for (let i = 0; i < 5; i++) {
      const x = W * 0.2 + i * (W * 0.15);
      ctx.fillStyle = rgba(p.near, 0.75);
      ctx.fillRect(x, H * 0.2, 60, base - H * 0.2);
      poly(ctx, [[x - 10, H * 0.2], [x + 30, H * 0.14], [x + 70, H * 0.2]]);
      ctx.fill();
    }
    // Gothic windows
    for (let i = 0; i < 4; i++) {
      const x = W * 0.3 + i * 150;
      const y = H * 0.36 + hash(i) * 40;
      ctx.fillStyle = rgba(p.accent, 0.22);
      ctx.beginPath();
      ctx.moveTo(x, y + 70);
      ctx.lineTo(x, y + 20);
      ctx.quadraticCurveTo(x + 22, y - 16, x + 44, y + 20);
      ctx.lineTo(x + 44, y + 70);
      ctx.closePath();
      ctx.fill();
    }
    // Hedges / garden
    ctx.fillStyle = rgba(p.near, 0.9);
    for (let i = 0; i < 16; i++) {
      const x = i * 100 - (game.cam.x * 0.12 % 100);
      ctx.beginPath();
      ctx.ellipse(x, base + 10 + hash(i) * 40, 60, 34, 0, 0, TAU);
      ctx.fill();
    }
    // Sun shafts
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 4; i++) {
      const x = W * 0.62 + i * 80;
      const g2 = ctx.createLinearGradient(x, 0, x - 180, H);
      g2.addColorStop(0, rgba(p.sun, 0.12));
      g2.addColorStop(1, rgba(p.sun, 0));
      ctx.fillStyle = g2;
      poly(ctx, [[x, 0], [x + 90, 0], [x - 190, H], [x - 330, H]]);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawInterior(ctx, p, game) {
    // Wall
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgba(p.top, 0.96));
    g.addColorStop(0.55, rgba(p.mid, 0.96));
    g.addColorStop(1, rgba(p.near, 0.98));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Stone courses
    ctx.save();
    ctx.strokeStyle = rgba(p.ink, 0.45);
    ctx.lineWidth = 2;
    const off = (game.cam.y * 0.06) % 90;
    for (let row = -1; row < 10; row++) {
      const y = row * 90 + off;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
      for (let col = 0; col < 10; col++) {
        const x = col * 150 + (row % 2 ? 75 : 0) - (game.cam.x * 0.04 % 150);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 90);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Tall windows
    for (let i = 0; i < 3; i++) {
      const x = W * 0.16 + i * W * 0.34 - (game.cam.x * 0.05 % 60);
      const y = H * 0.12 - (game.cam.y * 0.015);
      const w = 120, h = 300;
      ctx.fillStyle = rgba(p.accent, 0.16);
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + 70);
      ctx.quadraticCurveTo(x + w / 2, y - 30, x + w, y + 70);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = rgba(p.ink, 0.7);
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = rgba(p.ink, 0.5);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y + 10);
      ctx.lineTo(x + w / 2, y + h);
      ctx.moveTo(x, y + 140);
      ctx.lineTo(x + w, y + 140);
      ctx.stroke();
      glow(ctx, x + w / 2, y + 150, 120, p.sun, 0.1);
    }

    // Columns
    for (let i = 0; i < 4; i++) {
      const x = i * 380 - 100 - (game.cam.x * 0.07 % 380);
      ctx.fillStyle = rgba(p.near, 0.85);
      ctx.fillRect(x, 0, 54, H);
      ctx.fillStyle = rgba(p.haze, 0.12);
      ctx.fillRect(x + 6, 0, 8, H);
    }

    // Banners
    for (let i = 0; i < 3; i++) {
      const x = W * 0.28 + i * 300;
      const y = 60 + hash(i) * 60 - (game.cam.y * 0.03 % 40);
      ctx.fillStyle = rgba('#7d2027', 0.6);
      poly(ctx, [[x, y], [x + 54, y], [x + 44, y + 190], [x + 27, y + 168], [x + 10, y + 190]]);
      ctx.fill();
      ctx.fillStyle = rgba(p.accent, 0.4);
      ctx.beginPath();
      ctx.arc(x + 27, y + 52, 12, 0, TAU);
      ctx.fill();
    }

    // Chandeliers
    for (let i = 0; i < 3; i++) {
      const x = W * 0.2 + i * W * 0.3;
      const y = H * 0.18 + Math.sin(game.frame * 0.01 + i) * 6 - (game.cam.y * 0.02 % 80);
      ctx.strokeStyle = rgba(p.ink, 0.8);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, y); ctx.stroke();
      ctx.strokeStyle = rgba(p.accent, 0.4);
      ctx.beginPath(); ctx.moveTo(x - 60, y); ctx.quadraticCurveTo(x, y + 26, x + 60, y); ctx.stroke();
      for (let k = -3; k <= 3; k++) {
        glow(ctx, x + k * 18, y + 6 + Math.abs(k) * 2, 22, p.sun, 0.25);
        ctx.fillStyle = rgba(p.sun, 0.7);
        ctx.beginPath(); ctx.arc(x + k * 18, y + 6, 2, 0, TAU); ctx.fill();
      }
    }
  }

  function drawDungeon(ctx, p, game) {
    ctx.fillStyle = p.ink;
    ctx.fillRect(0, 0, W, H);
    // Arches receding
    for (let i = 4; i >= 0; i--) {
      const s = 1 + i * 0.34;
      const w = 300 * s, h = 430 * s;
      const x = W / 2 - w / 2 - (game.cam.x * 0.02);
      const y = H * 0.5 - h * 0.5 - (game.cam.y * 0.012);
      ctx.fillStyle = i === 0 ? rgba(p.near, 0.9) : rgba(p.far, 0.5 + i * 0.08);
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + w * 0.4);
      ctx.quadraticCurveTo(W / 2, y - w * 0.35, x + w, y + w * 0.4);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = rgba(p.accent, 0.06 + (4 - i) * 0.02);
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    // Bricks
    ctx.save();
    ctx.strokeStyle = rgba(p.accent, 0.08);
    ctx.lineWidth = 1.5;
    for (let row = -1; row < 14; row++) {
      const y = row * 56 + (game.cam.y * 0.05) % 56;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      for (let col = 0; col < 16; col++) {
        const x = col * 90 + (row % 2 ? 45 : 0) - (game.cam.x * 0.03 % 90);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 56); ctx.stroke();
      }
    }
    ctx.restore();
    // Torches
    for (let i = 0; i < 4; i++) {
      const x = 120 + i * 340 - (game.cam.x * 0.08 % 340);
      const y = H * 0.3 + hash(i + 2) * 120 - (game.cam.y * 0.03 % 90);
      glow(ctx, x, y, 140, p.accent, 0.17);
      ctx.fillStyle = rgba('#ffd39a', 0.9);
      poly(ctx, [[x - 6, y + 12], [x + 6, y + 12], [x + 2, y - 10], [x - 2, y - 8]]);
      ctx.fill();
      ctx.fillStyle = rgba(p.accent, 0.6);
      ctx.fillRect(x - 2, y + 12, 4, 34);
    }
    // Chains
    ctx.save();
    ctx.strokeStyle = rgba(p.accent, 0.12);
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const x = i * 160 + 30 - (game.cam.x * 0.12 % 160);
      const len = 80 + hash(i + 5) * 220;
      const yy = (game.cam.y * 0.1) % 120;
      ctx.beginPath();
      ctx.moveTo(x, yy - 40);
      ctx.lineTo(x, yy + len);
      ctx.stroke();
      for (let k = 0; k < len / 12; k++) {
        ctx.beginPath();
        ctx.ellipse(x, yy + k * 12, 3.5, 5, 0, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.restore();
    // Green fog
    const fg = ctx.createLinearGradient(0, H * 0.62, 0, H);
    fg.addColorStop(0, rgba(p.accent, 0));
    fg.addColorStop(1, rgba(p.accent, 0.09));
    ctx.fillStyle = fg;
    ctx.fillRect(0, H * 0.62, W, H * 0.38);
  }

  function drawExterior(ctx, p, game) {
    // Storm
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgba(p.top, 0.98));
    g.addColorStop(0.6, rgba(p.mid, 0.95));
    g.addColorStop(1, rgba(p.low, 0.9));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Lightning flash
    const flash = Math.max(0, Math.sin(game.frame * 0.011) * Math.sin(game.frame * 0.037));
    if (flash > 0.96) {
      ctx.fillStyle = rgba('#e8f2ff', (flash - 0.96) * 5);
      ctx.fillRect(0, 0, W, H);
    }

    // Castle towers
    for (let i = 0; i < 5; i++) {
      const x = i * 300 - 180 - (game.cam.x * 0.05 % 300);
      const w = 150 + hash(i + 8) * 80;
      const top = H * 0.18 + hash(i + 2) * 80 - (game.cam.y * 0.02 % 60);
      ctx.fillStyle = rgba(i % 2 ? p.near : p.far, 0.9);
      ctx.fillRect(x, top, w, H - top);
      poly(ctx, [[x - 16, top], [x + w / 2, top - 90], [x + w + 16, top]]);
      ctx.fill();
      // buttresses
      ctx.fillStyle = rgba(p.ink, 0.5);
      for (let k = 0; k < 3; k++) ctx.fillRect(x + 20 + k * (w / 3), top + 40, 10, H - top - 40);
      // windows
      ctx.fillStyle = rgba(p.sun, 0.16);
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.ellipse(x + w * 0.3 + k * w * 0.2, top + 100 + (k % 2) * 80, 7, 18, 0, 0, TAU);
        ctx.fill();
      }
    }
    // Rain
    ctx.save();
    ctx.strokeStyle = rgba('#cfe2f0', 0.16);
    ctx.lineWidth = 1;
    for (let i = 0; i < 90; i++) {
      const x = (hash(i) * W + game.frame * 0.9) % W;
      const y = (hash(i + 50) * H + game.frame * 3.4) % H;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 2, y + 14);
      ctx.stroke();
    }
    ctx.restore();

    // Cloud bands
    for (let i = 0; i < 5; i++) {
      const y = H * 0.6 + i * 40 + Math.sin(game.frame * 0.004 + i) * 14 - (game.cam.y * 0.03 % 120);
      ctx.fillStyle = rgba(p.haze, 0.06);
      ctx.beginPath();
      ctx.ellipse((i * 300 + game.frame * 0.25) % (W + 500) - 250, y, 300, 36, 0, 0, TAU);
      ctx.fill();
    }
  }

  function drawTree(ctx, p, game) {
    // Deep sky + stars
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.top);
    g.addColorStop(0.5, p.mid);
    g.addColorStop(1, p.low);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 90; i++) {
      const x = hash(i) * W;
      const y = hash(i + 100) * H * 0.7;
      const tw = 0.3 + 0.7 * Math.abs(Math.sin(game.frame * 0.02 + i));
      ctx.fillStyle = rgba('#eaf7e0', tw * 0.55);
      ctx.fillRect(x, y, 1.4, 1.4);
    }
    // Aurora
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      const yBase = H * (0.18 + band * 0.08);
      for (let x = 0; x <= W; x += 20) {
        const y = yBase + Math.sin(x * 0.006 + game.frame * 0.006 + band * 1.7) * 46;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.lineTo(W, yBase + 150);
      ctx.lineTo(0, yBase + 150);
      ctx.closePath();
      const ag = ctx.createLinearGradient(0, yBase - 60, 0, yBase + 160);
      ag.addColorStop(0, rgba(band === 1 ? '#8fd6c0' : '#7fa8e0', 0));
      ag.addColorStop(0.5, rgba(band === 1 ? '#8fd6c0' : '#7fa8e0', 0.09));
      ag.addColorStop(1, rgba('#8fd6c0', 0));
      ctx.fillStyle = ag;
      ctx.fill();
    }
    ctx.restore();

    // Sea of clouds
    for (let i = 0; i < 7; i++) {
      const y = H * 0.72 + i * 26 + Math.sin(game.frame * 0.003 + i) * 10 - (game.cam.y * 0.02 % 80);
      ctx.fillStyle = rgba('#dcefdf', 0.055 + i * 0.006);
      ctx.beginPath();
      ctx.ellipse((i * 260 + game.frame * 0.2) % (W + 600) - 300, y, 340, 42, 0, 0, TAU);
      ctx.fill();
    }

    // The tree
    const trunkX = W * 0.5 - game.cam.x * 0.04;
    const trunkW = 190;
    ctx.fillStyle = rgba(p.near, 0.92);
    ctx.beginPath();
    ctx.moveTo(trunkX - trunkW * 1.4, H);
    ctx.quadraticCurveTo(trunkX - trunkW * 0.55, H * 0.55, trunkX - trunkW * 0.5, 0);
    ctx.lineTo(trunkX + trunkW * 0.5, 0);
    ctx.quadraticCurveTo(trunkX + trunkW * 0.55, H * 0.55, trunkX + trunkW * 1.4, H);
    ctx.closePath();
    ctx.fill();
    // Bark
    ctx.strokeStyle = rgba(p.accent, 0.08);
    ctx.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      const x = trunkX - trunkW * 0.4 + i * trunkW * 0.1;
      ctx.beginPath();
      ctx.moveTo(x, H);
      ctx.quadraticCurveTo(x + 20, H * 0.5, x + (i - 4) * 4, 0);
      ctx.stroke();
    }
    // Branches
    ctx.strokeStyle = rgba(p.near, 0.85);
    for (let i = 0; i < 8; i++) {
      const y = H * 0.08 + i * H * 0.09 - (game.cam.y * 0.05 % 200);
      const dir = i % 2 ? 1 : -1;
      ctx.lineWidth = 26 - i * 2.4;
      ctx.beginPath();
      ctx.moveTo(trunkX + dir * 70, y);
      ctx.quadraticCurveTo(trunkX + dir * 240, y - 50, trunkX + dir * (420 + hash(i) * 120), y - 130);
      ctx.stroke();
      glow(ctx, trunkX + dir * 420, y - 120, 90, p.accent, 0.06);
    }
    // Leaves
    for (let i = 0; i < 40; i++) {
      const x = hash(i + 20) * W;
      const y = hash(i + 70) * H * 0.7;
      const sway = Math.sin(game.frame * 0.01 + i) * 8;
      ctx.fillStyle = rgba(i % 3 ? p.accent : '#7fc0a0', 0.08 + hash(i) * 0.1);
      ctx.beginPath();
      ctx.ellipse(x + sway, y, 16, 6, hash(i) * TAU, 0, TAU);
      ctx.fill();
    }
  }

  function drawParticles(ctx, p, game, theme) {
    const n = theme === 'exterior' ? 40 : 58;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const h1 = hash(i + 1), h2 = hash(i + 71);
      let x, y, size, color, alpha;
      if (theme === 'dungeon' || theme === 'interior') {
        x = (h1 * W + Math.sin(game.frame * 0.004 + i) * 24) % W;
        y = (h2 * H + game.frame * (0.1 + h1 * 0.18)) % H;
        size = 1 + h1 * 2.2;
        color = theme === 'dungeon' ? '#9fe0c4' : '#ffca7a';
        alpha = 0.25 + 0.4 * Math.abs(Math.sin(game.frame * 0.02 + i));
      } else if (theme === 'tree') {
        x = (h1 * W + Math.sin(game.frame * 0.006 + i) * 40 + game.frame * 0.12) % W;
        y = (h2 * H + Math.cos(game.frame * 0.004 + i) * 20) % H;
        size = 1.2 + h1 * 2.4;
        color = i % 3 ? '#ffe3a0' : '#a8e6c8';
        alpha = 0.2 + 0.45 * Math.abs(Math.sin(game.frame * 0.015 + i));
      } else if (theme === 'exterior') {
        continue;
      } else {
        x = (h1 * W + game.frame * (0.08 + h1 * 0.2)) % W;
        y = (h2 * H - game.frame * (0.05 + h2 * 0.12) + H) % H;
        size = 0.8 + h1 * 1.8;
        color = theme === 'market' ? '#f7d9a0' : (theme === 'moat' ? '#cbe6ea' : (theme === 'roofs' ? '#f2b57a' : '#ffe7ad'));
        alpha = 0.12 + 0.25 * Math.abs(Math.sin(game.frame * 0.01 + i));
      }
      ctx.fillStyle = rgba(color, alpha);
      ctx.beginPath();
      ctx.arc(x, y, size, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawLightShafts(ctx, p, game, theme) {
    if (theme === 'dungeon' || theme === 'interior') {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const g2 = ctx.createLinearGradient(W * 0.5, 0, W * 0.2, H);
      g2.addColorStop(0, rgba(p.sun, 0.07));
      g2.addColorStop(1, rgba(p.sun, 0));
      poly(ctx, [[W * 0.35, 0], [W * 0.65, 0], [W * 0.1, H], [W * -0.2, H]]);
      ctx.fillStyle = g2;
      ctx.fill();
      ctx.restore();
      return;
    }
    if (theme === 'tree' || theme === 'grounds') {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 3; i++) {
        const x = W * 0.5 + i * 160 - (game.frame * 0.1 % 40);
        const g2 = ctx.createLinearGradient(x, 0, x - 180, H);
        g2.addColorStop(0, rgba(p.sun, 0.07));
        g2.addColorStop(1, rgba(p.sun, 0));
        ctx.fillStyle = g2;
        poly(ctx, [[x, 0], [x + 110, 0], [x - 160, H], [x - 300, H]]);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawThemeLayer(ctx, game, p, theme) {
    const painted = drawArt(ctx, theme, game);
    if (!painted) {
      sky(ctx, p, game);
      if (theme === 'market') drawMarket(ctx, p, game);
      else if (theme === 'roofs') drawRoofs(ctx, p, game);
      else if (theme === 'moat') drawMoat(ctx, p, game);
      else if (theme === 'grounds') drawGrounds(ctx, p, game);
      else if (theme === 'interior') drawInterior(ctx, p, game);
      else if (theme === 'dungeon') drawDungeon(ctx, p, game);
      else if (theme === 'exterior') drawExterior(ctx, p, game);
      else if (theme === 'tree') drawTree(ctx, p, game);
    }
    drawLightShafts(ctx, p, game, theme);
    drawParticles(ctx, p, game, theme);
    const hz = ctx.createLinearGradient(0, H * 0.55, 0, H);
    hz.addColorStop(0, rgba(p.haze, 0));
    hz.addColorStop(1, rgba(p.haze, 0.07));
    ctx.fillStyle = hz;
    ctx.fillRect(0, H * 0.55, W, H * 0.45);
  }

  GFX.drawBackground = function (ctx, game) {
    const p = this.current();
    const theme = this.theme || game.bgTheme || (game.stage ? game.stage.theme : 'market');
    const prev = this.prevTheme;
    const blending = prev && prev !== theme && this.blend < 1;
    if (blending) {
      drawThemeLayer(ctx, game, p, prev);
      const t = this.blend;
      const eased = t * t * (3 - 2 * t);
      ctx.save();
      ctx.globalAlpha = eased;
      drawThemeLayer(ctx, game, p, theme);
      ctx.restore();
    } else {
      drawThemeLayer(ctx, game, p, theme);
    }
  };

  GFX.drawVignette = function (ctx, strength) {
    const v = ctx.createRadialGradient(W / 2, H * 0.48, H * 0.2, W / 2, H * 0.5, H * 0.92);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(0.68, `rgba(0,0,0,${0.08 * (strength || 1)})`);
    v.addColorStop(1, `rgba(0,0,0,${0.58 * (strength || 1)})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  };

  GFX.drawGrain = function (ctx, frame) {
    if (!GFX._grain) {
      const c = document.createElement('canvas');
      c.width = 160; c.height = 160;
      const g = c.getContext('2d');
      const img = g.createImageData(160, 160);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 255;
        img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v;
        img.data[i + 3] = 10;
      }
      g.putImageData(img, 0, 0);
      GFX._grain = c;
    }
    const ox = (frame * 7) % 160, oy = (frame * 11) % 160;
    ctx.save();
    ctx.globalAlpha = 0.55;
    for (let x = -160; x < W + 160; x += 160) {
      for (let y = -160; y < H + 160; y += 160) {
        ctx.drawImage(GFX._grain, x + ox, y + oy);
      }
    }
    ctx.restore();
  };

  GFX.palette = null;
  global.GFX = GFX;
})(window);

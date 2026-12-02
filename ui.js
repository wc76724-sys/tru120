/* HUD, title, pause, capture and summit screens. */
(function (global) {
  'use strict';

  const W = 1280, H = 720;
  const G = global.GFX;
  const { rgba, clamp, lerp, hash, poly, rr, glow, spacedText, text } = G;

  const gold = '#e8c989';
  const goldDim = 'rgba(214,177,105,0.55)';
  const cream = '#f4e6c4';
  const shadow = 'rgba(4,5,9,0.85)';

  function fmtMs(ms) {
    ms = Math.max(0, Math.floor(ms));
    const milli = ms % 1000;
    const s = Math.floor(ms / 1000) % 60;
    const m = Math.floor(ms / 60000) % 60;
    const h = Math.floor(ms / 3600000);
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(milli).padStart(3, '0')}`;
  }

  function shadowText(ctx, str, x, y, size, color, align, font) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 2;
    text(ctx, str, x, y, size, color, align, font);
    ctx.restore();
  }

  function ornament(ctx, x, y, w, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = goldDim;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x - 18, y);
    ctx.moveTo(x + 18, y);
    ctx.lineTo(x + w / 2, y);
    ctx.stroke();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-4, -4, 8, 8);
    ctx.restore();
  }

  function actLabel(stage) {
    if (!stage) return 'ACT I';
    return stage.id === 0 ? 'THE PIT' : 'ACT ' + stage.roman;
  }

  function pipColumn(ctx, game) {
    const x = W - 52;
    const top = 214;
    const gap = 34;
    ctx.save();
    for (let i = 1; i <= 7; i++) {
      const y = top + (i - 1) * gap;
      const current = game.stage && game.stage.id === i;
      const sealed = game.stage && game.stage.id > i;
      ctx.strokeStyle = current ? rgba('#ffe3a0', 0.9) : (sealed ? rgba('#d8b268', 0.4) : rgba('#d8b268', 0.16));
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, current ? 5.5 : 3.5, 0, Math.PI * 2);
      ctx.stroke();
      if (current) {
        glow(ctx, x, y, 22, '#ffd98a', 0.32);
        ctx.fillStyle = rgba('#ffe3a0', 0.9);
        ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      text(ctx, ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][i - 1], x - 14, y + 3.5, 8, current ? cream : rgba('#d8b268', sealed ? 0.4 : 0.2), 'right');
    }
    if (game.stage && game.stage.id === 0) {
      const y = top + 7 * gap + 8;
      glow(ctx, x, y, 20, '#82c8ac', 0.3);
      ctx.fillStyle = rgba('#a8e6c8', 0.9);
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
      text(ctx, 'PIT', x - 14, y + 3.5, 8, '#a8e6c8', 'right');
    }
    ctx.restore();
  }

  function flySymbol(ctx, game) {
    const x = W - 74, y = 62;
    const t = game.frame;
    ctx.save();
    ctx.translate(x, y);
    glow(ctx, 0, 0, 38, '#ffe0a0', 0.22);
    ctx.strokeStyle = rgba('#ffe3a0', 0.9);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.stroke();
    // wings
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 3, 2);
      ctx.quadraticCurveTo(s * 18, -10 + Math.sin(t * 0.09) * 2, s * 26, 3);
      ctx.quadraticCurveTo(s * 16, 2, s * 8, 9);
      ctx.stroke();
    }
    // arrow
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(0, -8);
    ctx.moveTo(-4, -3);
    ctx.lineTo(0, -8);
    ctx.lineTo(4, -3);
    ctx.stroke();
    ctx.restore();
    spacedText(ctx, 'FLY', x, y + 30, 9, rgba('#ffe3a0', 0.85), 'center', 3);
  }

  function stageLabel(ctx, game) {
    const st = game.stage;
    if (!st) return;
    const x = 54;
    const y = 54;
    ctx.save();
    // ornament
    ctx.strokeStyle = rgba('#e0b060', 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 16, y - 14);
    ctx.lineTo(x - 4, y - 14);
    ctx.moveTo(x - 16, y - 14);
    ctx.lineTo(x - 16, y - 2);
    ctx.stroke();
    spacedText(ctx, actLabel(st), x, y, 10, rgba('#e8c989', 0.72), 'left', 3);
    spacedText(ctx, st.name, x, y + 26, 17, cream, 'left', 2.4);
    ctx.restore();
  }

  function timer(ctx, game) {
    ctx.save();
    const x = W / 2, y = 58;
    spacedText(ctx, 'PILGRIMAGE TIME', x, y - 18, 8.5, rgba('#e8c989', 0.55), 'center', 3.4);
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 10;
    ctx.font = '25px Menlo, "Courier New", monospace';
    ctx.fillStyle = cream;
    ctx.textAlign = 'center';
    ctx.fillText(game.fmt(game.timerFrames), x, y + 12);
    ctx.restore();
    ornament(ctx, x, y + 28, 160, 0.35);
  }

  function hintText(ctx, game) {
    if (game.hintTimer <= 0) return;
    const a = clamp(game.hintTimer / 90, 0, 1) * 0.72;
    ctx.save();
    ctx.globalAlpha = a;
    text(ctx, 'A / D  MOVE      SPACE  JUMP      SHIFT  DASH      S  DIVE', 44, H - 42, 11, rgba(cream, 0.8));
    text(ctx, 'ESC  PAUSE      R  RESTART      M  SOUND      F3  NOTES', 44, H - 24, 10, rgba('#d6b169', 0.65));
    ctx.restore();
  }

  function tutorial(ctx, game) {
    if (game.tutorialTimer <= 0) return;
    const a = clamp(game.tutorialTimer / 80, 0, 1);
    const st = game.stage;
    const y = H - 96;
    ctx.save();
    ctx.globalAlpha = a;
    glow(ctx, W / 2, y, 260, '#e0b060', 0.06);
    ornament(ctx, W / 2, y - 24, 260, a * 0.4);
    spacedText(ctx, st.tutorial, W / 2, y, 12, rgba('#f4e6c4', 0.92), 'center', 2.4);
    ctx.restore();
  }

  function banner(ctx, game) {
    if (!game.banner) return;
    const b = game.banner;
    const t = b.t;
    if (t > 210) return;
    const aIn = clamp(t / 22, 0, 1);
    const aOut = clamp((210 - t) / 40, 0, 1);
    const a = Math.min(aIn, aOut);
    const st = b.stage;
    const y = 190 - (1 - aIn) * 10;
    ctx.save();
    ctx.globalAlpha = a;
    // dark wash behind
    const g = ctx.createRadialGradient(W / 2, y, 20, W / 2, y, 430);
    g.addColorStop(0, 'rgba(4,5,9,0.45)');
    g.addColorStop(1, 'rgba(4,5,9,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y - 120, W, 240);
    ornament(ctx, W / 2, y - 48, 420, 0.55);
    spacedText(ctx, actLabel(st), W / 2, y - 20, 12, rgba('#e8c989', 0.85), 'center', 5);
    shadowText(ctx, st.name, W / 2, y + 32, 34, cream, 'center');
    spacedText(ctx, st.subtitle, W / 2, y + 62, 10, rgba('#e8c989', 0.7), 'center', 4.4);
    ornament(ctx, W / 2, y + 88, 300, 0.35);
    ctx.restore();
  }

  function passageHint(ctx, game) {
    if (!game.stage || game.stage.id !== 5) return;
    const prop = game.world.props.find(p => p.type === 'passage');
    if (!prop) return;
    const dy = Math.abs(game.player.y - prop.y);
    if (dy > 340) return;
    const a = clamp(1 - dy / 340, 0, 1);
    ctx.save();
    ctx.globalAlpha = a * 0.8;
    ctx.fillStyle = 'rgba(5,7,9,0.5)';
    rr(ctx, W - 292, H * 0.46, 236, 44, 4);
    ctx.fill();
    ctx.strokeStyle = rgba('#a8e6c8', 0.3);
    ctx.stroke();
    spacedText(ctx, 'A CRACK IN THE WALL', W - 186, H * 0.46 + 19, 9.5, rgba('#c8f0dc', 0.9), 'center', 2.4);
    text(ctx, '→', W - 76, H * 0.46 + 30, 22, rgba('#a8e6c8', 0.9), 'center');
    ctx.restore();
  }

  function ladderPrompt(ctx, game) {
    if (game.zone !== 'dungeon') return;
    const t = game.world.triggers.find(x => x.type === 'ladder');
    if (!t) return;
    if (game.player.y > t.y + 360) return;
    const dw = t.dwell || 0;
    ctx.save();
    const x = W / 2, y = H - 150;
    ctx.globalAlpha = 0.85;
    spacedText(ctx, 'THE LADDER WINDS UP', x, y, 10, rgba('#c8f0dc', 0.85), 'center', 3);
    ctx.strokeStyle = rgba('#a8e6c8', 0.35);
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 90, y + 12, 180, 4);
    ctx.fillStyle = rgba('#a8e6c8', 0.6);
    ctx.fillRect(x - 90, y + 12, 180 * clamp(dw / 34, 0, 1), 4);
    ctx.restore();
  }

  function wrapText(ctx, str, maxWidth) {
    const words = String(str).split(/\s+/);
    const lines = [];
    let line = '';
    for (const word of words) {
      const next = line ? line + ' ' + word : word;
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function npcDialog(ctx, game) {
    const pl = game.player;
    let best = null;
    let bestDist = Infinity;
    for (const p of game.world.props) {
      if (p.type !== 'npc' || !p.text) continue;
      const dx = (pl.x + pl.w / 2) - (p.x + p.w / 2);
      const dy = (pl.y + pl.h / 2) - (p.y + p.h / 2);
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 170 && d < bestDist) { best = p; bestDist = d; }
    }
    if (!best) return;
    const a = clamp(1 - bestDist / 170, 0, 1);
    ctx.save();
    ctx.globalAlpha = 0.92 * a;
    ctx.font = '14px Georgia, serif';
    const maxW = 560;
    const lines = wrapText(ctx, best.text, maxW - 44);
    const lineH = 22;
    const boxH = 54 + lines.length * lineH;
    const boxW = Math.min(maxW, Math.max(320, lines.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 0) + 44));
    const x = W / 2 - boxW / 2;
    const y = H - boxH - 74;
    ctx.fillStyle = 'rgba(8,10,14,0.82)';
    rr(ctx, x, y, boxW, boxH, 6);
    ctx.fill();
    ctx.strokeStyle = rgba('#d8b268', 0.38);
    ctx.lineWidth = 1;
    ctx.stroke();
    if (best.name) {
      spacedText(ctx, best.name.toUpperCase(), x + 22, y + 24, 9, rgba('#e8c989', 0.8), 'left', 2.5);
    }
    ctx.fillStyle = rgba('#f4e6c4', 0.94);
    ctx.font = '14px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    let ty = y + 46;
    for (const line of lines) {
      ctx.fillText(line, x + 22, ty);
      ty += lineH;
    }
    ctx.restore();
  }

  function flyToast(ctx, game) {
    if (game.flyToast <= 0) return;
    const a = clamp(game.flyToast / 40, 0, 1);
    ctx.save();
    ctx.globalAlpha = a * 0.9;
    spacedText(ctx, game.fly ? 'WINGS OF THE PILGRIM' : 'THE WINGS FOLD', W / 2, H * 0.3, 11, rgba('#ffe3a0', 0.9), 'center', 4);
    ctx.restore();
  }

  function debugPanel(ctx, game) {
    if (!game.debug) return;
    const x = 30, y = 112, w = 470;
    const stats = game.world.stats;
    const h = 82 + stats.length * 36;
    ctx.save();
    ctx.fillStyle = 'rgba(4,6,8,0.82)';
    rr(ctx, x, y, w, h, 4);
    ctx.fill();
    ctx.strokeStyle = rgba('#e0b060', 0.3);
    ctx.stroke();
    text(ctx, 'DESIGN LEDGER  ·  F3', x + 14, y + 22, 11, rgba('#e8c989', 0.9));
    text(ctx, '60 FPS fixed · no fall counter', x + 14, y + 40, 9, rgba('#e8c989', 0.5));
    text(ctx, `every jump ≤ ${global.WorldGen.MAX_JUMP_MARGIN_FRAMES} frames of margin`, x + 14, y + 55, 9, rgba('#a8e6c8', 0.6));
    let yy = y + 76;
    for (const s of stats) {
      const pct = (n) => Math.round(100 * n / Math.max(1, s.jumps));
      const name = s.id === 0 ? 'PIT' : 'ACT ' + game.world.byId[s.id].roman;
      text(ctx, `${name}  ${s.jumps} jumps`, x + 14, yy, 9.5, cream);
      text(ctx, `2j ${pct(s.double)}%  dash ${pct(s.dash)}%  high ${pct(s.high)}%  prec ${Math.round(s.precisionPct * 100)}%  move ${s.moving}`, x + 150, yy, 8.5, rgba('#c8f0dc', 0.75));
      yy += 20;
      if (s.id === 0) {
        text(ctx, `obstacles ${s.hazards} · ratios vs 107 jumps`, x + 14, yy - 5, 8, rgba('#e8c989', 0.45));
      }
      yy += 16;
    }
    ctx.restore();
  }

  function drawHUD(ctx, game) {
    stageLabel(ctx, game);
    timer(ctx, game);
    pipColumn(ctx, game);
    hintText(ctx, game);
    tutorial(ctx, game);
    passageHint(ctx, game);
    ladderPrompt(ctx, game);
    npcDialog(ctx, game);
    if (game.fly) flySymbol(ctx, game);
    flyToast(ctx, game);
    debugPanel(ctx, game);
    banner(ctx, game);

    // mute mark
    if (game.muted) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      text(ctx, 'SOUND OFF', W - 40, H - 26, 9, rgba('#d6b169', 0.8), 'right');
      ctx.restore();
    }
  }

  /* -------------------------------------------------------------- cosmetics */

  function drawCosmeticToast(ctx, game) {
    const toast = game.cosmeticToast;
    if (!toast) return;
    const def = (game.cosmeticDefs || []).find(d => d.id === toast.id);
    if (!def) return;
    const fadeIn = clamp(toast.t / 18, 0, 1);
    const fadeOut = clamp((360 - toast.t) / 36, 0, 1);
    const a = Math.min(fadeIn, fadeOut);
    if (a <= 0) return;
    const cx = W / 2, y = H - 72;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(4,6,10,0.8)';
    rr(ctx, cx - 184, y - 28, 368, 56, 5);
    ctx.fill();
    ctx.strokeStyle = rgba('#d8b268', 0.34);
    ctx.lineWidth = 1;
    ctx.stroke();
    global.Sprites.drawCosmeticIcon(ctx, def.id, cx - 146, y, 2.2);
    spacedText(ctx, 'COSMETIC UNLOCKED', cx + 12, y - 9, 8.5, rgba('#e8c989', 0.62), 'center', 3.4);
    spacedText(ctx, def.name + '  ·  PRESS C', cx + 12, y + 10, 12, cream, 'center', 2.4);
    ctx.restore();
  }

  function drawWardrobe(ctx, game) {
    const defs = game.cosmeticDefs || [];
    const w = 580, h = 360;
    const x = W / 2 - w / 2, y = H / 2 - h / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(3,4,8,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(6,8,12,0.95)';
    rr(ctx, x, y, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = rgba('#e0b060', 0.32);
    ctx.lineWidth = 1;
    ctx.stroke();
    ornament(ctx, W / 2, y + 24, 230, 0.5);
    spacedText(ctx, 'RELIQUARY', W / 2, y + 56, 28, cream, 'center', 6);
    text(ctx, 'Charms earned on the climb. Wear them, or leave them stored.', W / 2, y + 80, 11, rgba('#e8c989', 0.55), 'center');

    const rowY = y + 102, rowH = 78, rowW = w - 68;
    for (let i = 0; i < defs.length; i++) {
      const def = defs[i];
      const item = game.cosmetics && game.cosmetics[def.id];
      const unlocked = !!(item && item.unlocked);
      const equipped = !!(item && item.equipped);
      const cy = rowY + i * rowH;
      ctx.fillStyle = unlocked ? 'rgba(232,201,137,0.07)' : 'rgba(255,255,255,0.018)';
      rr(ctx, x + 34, cy, rowW, rowH - 10, 4);
      ctx.fill();
      ctx.strokeStyle = unlocked ? rgba('#e8c989', 0.24) : rgba('#d6b169', 0.09);
      ctx.lineWidth = 1;
      ctx.stroke();

      // Key badge.
      ctx.strokeStyle = unlocked ? rgba('#e8c989', 0.45) : rgba('#d6b169', 0.16);
      ctx.beginPath(); ctx.arc(x + 58, cy + 31, 11, 0, Math.PI * 2); ctx.stroke();
      text(ctx, def.keyLabel || String(i + 1), x + 58, cy + 35, 11,
        unlocked ? cream : rgba('#e8c989', 0.25), 'center');

      global.Sprites.drawCosmeticIcon(ctx, def.id, x + 104, cy + 28, 2.35, unlocked ? 1 : 0.22);

      text(ctx, def.name, x + 138, cy + 27, 14,
        unlocked ? cream : rgba('#e8c989', 0.3));
      text(ctx, unlocked ? (equipped ? 'WORN ON THE CLIMB' : 'STORED') : def.hint,
        x + 138, cy + 48, 9.5,
        unlocked ? rgba('#a8e6c8', equipped ? 0.8 : 0.45) : rgba('#e8c989', 0.28));

      if (unlocked) {
        const dotX = x + w - 60;
        ctx.strokeStyle = equipped ? rgba('#a8e6c8', 0.9) : rgba('#d6b169', 0.4);
        ctx.beginPath(); ctx.arc(dotX, cy + 30, 7, 0, Math.PI * 2); ctx.stroke();
        if (equipped) {
          ctx.fillStyle = rgba('#a8e6c8', 0.9);
          ctx.beginPath(); ctx.arc(dotX, cy + 30, 3.2, 0, Math.PI * 2); ctx.fill();
        }
        text(ctx, equipped ? 'ON' : 'OFF', dotX, cy + 50, 8,
          equipped ? rgba('#a8e6c8', 0.75) : rgba('#e8c989', 0.35), 'center');
      } else {
        text(ctx, 'LOCKED', x + w - 60, cy + 35, 9, rgba('#d6b169', 0.3), 'center');
      }
    }

    text(ctx, '1 / 2  TOGGLE        C / ESC  CLOSE', W / 2, y + h - 22, 10, rgba('#e8c989', 0.55), 'center');
    ctx.restore();
  }

  /* ------------------------------------------------------------------ title */

  function drawTitle(ctx, game) {
    global.Sprites.drawTitleBackdrop(ctx, game);
    const t = game.frame;

    // vignette and top wash
    const vg = ctx.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, 'rgba(3,4,8,0.55)');
    vg.addColorStop(0.35, 'rgba(3,4,8,0.15)');
    vg.addColorStop(0.68, 'rgba(3,4,8,0.1)');
    vg.addColorStop(1, 'rgba(3,4,8,0.82)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    G.drawVignette(ctx, 1.1);

    // title panel
    const g = ctx.createRadialGradient(W / 2, 176, 20, W / 2, 176, 470);
    g.addColorStop(0, 'rgba(4,5,9,0.58)');
    g.addColorStop(0.6, 'rgba(4,5,9,0.24)');
    g.addColorStop(1, 'rgba(4,5,9,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 30, W, 320);

    spacedText(ctx, 'A FODDIAN PILGRIMAGE IN SEVEN ACTS', W / 2, 96, 9.5, rgba('#e8c989', 0.68), 'center', 5.5);

    const grad = ctx.createLinearGradient(0, 120, 0, 250);
    grad.addColorStop(0, '#fff3cf');
    grad.addColorStop(0.48, '#e8c47c');
    grad.addColorStop(1, '#a8783c');
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 4;
    spacedText(ctx, 'THE TREE', W / 2, 170, 78, grad, 'center', 8);
    spacedText(ctx, 'ABOVE THE CLOUDS', W / 2, 232, 34, grad, 'center', 9);
    ctx.restore();
    ornament(ctx, W / 2, 268, 470, 0.55);

    // prompt
    const pulse = 0.55 + 0.45 * Math.sin(t * 0.045);
    ctx.save();
    ctx.globalAlpha = 0.55 + pulse * 0.4;
    spacedText(ctx, 'PRESS ENTER TO CLIMB', W / 2, 330, 14, '#f4e6c4', 'center', 4.2);
    ctx.restore();
    text(ctx, 'A single unbroken climb. The market, the roofs, the moat, the keep — and the tree.', W / 2, 356, 12, rgba('#e8c989', 0.55), 'center');
    text(ctx, 'No checkpoints. No fall counter. Only the clock.', W / 2, 374, 12, rgba('#e8c989', 0.4), 'center');

    // controls card
    ctx.save();
    const cw = 610, ch = 150;
    const cx = W / 2 - cw / 2, cy = 452;
    ctx.fillStyle = 'rgba(5,7,11,0.62)';
    rr(ctx, cx, cy, cw, ch, 5);
    ctx.fill();
    ctx.strokeStyle = rgba('#d8b268', 0.22);
    ctx.lineWidth = 1;
    ctx.stroke();
    ornament(ctx, W / 2, cy + 12, 220, 0.35);
    text(ctx, 'A / D  MOVE        SPACE  JUMP        SHIFT  DASH        S  DIVE', W / 2, cy + 46, 12, cream, 'center');
    text(ctx, 'SPACE IN AIR — DOUBLE JUMP.   SHIFT — DASH.   S IN AIR — DIVE.', W / 2, cy + 70, 10, rgba('#e8c989', 0.62), 'center');
    text(ctx, 'DIVE ONTO STONE, THEN JUMP WITHIN 15 FRAMES — HIGH JUMP.', W / 2, cy + 90, 10, rgba('#e8c989', 0.62), 'center');
    text(ctx, 'FLY — HOLD L + P, THEN PRESS ENTER', W / 2, cy + 116, 10, rgba('#a8e6c8', 0.7), 'center');
    text(ctx, 'ESC  PAUSE    R  RESTART    M  SOUND    C  RELIQUARY    F3  DESIGN LEDGER', W / 2, cy + 136, 8.5, rgba('#d6b169', 0.5), 'center');
    ctx.restore();

    // best
    if (game.bestMs !== null) {
      text(ctx, 'BEST PILGRIMAGE  ' + fmtMs(game.bestMs), W / 2, 638, 11, rgba('#e8c989', 0.7), 'center');
    } else {
      text(ctx, 'THE CLOCK WAITS', W / 2, 638, 10, rgba('#e8c989', 0.35), 'center');
    }
    text(ctx, '60 FPS  ·  NO FALLS COUNTED  ·  ONE WAY UP', W / 2, 672, 8.5, rgba('#d6b169', 0.38), 'center');
  }

  /* ---------------------------------------------------------------- overlays */

  function drawPause(ctx, game) {
    ctx.save();
    ctx.fillStyle = 'rgba(3,4,8,0.66)';
    ctx.fillRect(0, 0, W, H);
    const w = 520, h = 300, x = W / 2 - w / 2, y = H / 2 - h / 2;
    ctx.fillStyle = 'rgba(6,8,12,0.85)';
    rr(ctx, x, y, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = rgba('#e0b060', 0.3);
    ctx.stroke();
    ornament(ctx, W / 2, y + 26, 220, 0.5);
    spacedText(ctx, 'PAUSED', W / 2, y + 78, 26, cream, 'center', 7);
    text(ctx, game.stage ? game.stage.name : '', W / 2, y + 106, 12, rgba('#e8c989', 0.6), 'center');
    text(ctx, game.fmt(game.timerFrames), W / 2, y + 150, 28, cream, 'center', 'Menlo, monospace');
    text(ctx, 'A / D  MOVE      SPACE  JUMP      SHIFT  DASH      S  DIVE', W / 2, y + 196, 11, rgba('#e8c989', 0.7), 'center');
    text(ctx, 'ESC  RESUME        R  RESTART FROM THE MARKET', W / 2, y + 228, 11, rgba('#e8c989', 0.7), 'center');
    text(ctx, 'L + P + ENTER  TOGGLE FLY        C  RELIQUARY', W / 2, y + 254, 10, rgba('#a8e6c8', 0.55), 'center');
    ctx.restore();
  }

  function drawCapture(ctx, game) {
    const t = game.captureFrames;
    const bar = clamp(t / 30, 0, 1) * 86;
    ctx.save();
    ctx.fillStyle = 'rgba(3,3,6,' + clamp(t / 50, 0, 0.55) + ')';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#050506';
    ctx.fillRect(0, 0, W, bar);
    ctx.fillRect(0, H - bar, W, bar);
    ctx.strokeStyle = rgba('#d8b268', 0.35);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, bar); ctx.lineTo(W, bar);
    ctx.moveTo(0, H - bar); ctx.lineTo(W, H - bar);
    ctx.stroke();

    // guards
    if (t > 20) {
      const a = clamp((t - 20) / 40, 0, 1);
      ctx.globalAlpha = a;
      for (let i = 0; i < 3; i++) {
        const gx = W / 2 - 160 + i * 160;
        const gy = H - bar + 30;
        ctx.fillStyle = 'rgba(4,5,6,0.95)';
        // body
        ctx.beginPath();
        ctx.ellipse(gx, gy - 26, 22, 44, 0, 0, Math.PI * 2);
        ctx.fill();
        // helm
        ctx.beginPath();
        ctx.arc(gx, gy - 68, 15, 0, Math.PI * 2);
        ctx.fill();
        // spear
        ctx.strokeStyle = 'rgba(160,150,130,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx + 26, gy + 20);
        ctx.lineTo(gx + 26, gy - 120);
        ctx.stroke();
        poly(ctx, [[gx + 20, gy - 126], [gx + 32, gy - 126], [gx + 26, gy - 146]]);
        ctx.fillStyle = 'rgba(180,170,150,0.6)';
        ctx.fill();
        // eye slits
        ctx.fillStyle = 'rgba(255,150,90,0.8)';
        ctx.fillRect(gx - 10, gy - 70, 6, 2);
        ctx.fillRect(gx + 4, gy - 70, 6, 2);
      }
      ctx.globalAlpha = 1;
    }

    if (t > 45) {
      const a = clamp((t - 45) / 30, 0, 1);
      ctx.globalAlpha = a;
      spacedText(ctx, 'CAPTURED', W / 2, H / 2 - 20, 40, cream, 'center', 8);
      ctx.globalAlpha = a * 0.8;
      text(ctx, 'The guards take you beneath the castle.', W / 2, H / 2 + 26, 14, rgba('#e8c989', 0.8), 'center');
      text(ctx, 'NO SKY. NO MERCY. FIND THE LADDER.', W / 2, H / 2 + 58, 10, rgba('#a8e6c8', 0.6), 'center');
    }
    ctx.restore();
  }

  function drawEnding(ctx, game) {
    const t = game.endingFrames;
    const a = clamp(t / 70, 0, 1);
    ctx.save();
    ctx.fillStyle = 'rgba(3,5,8,' + (0.72 * a) + ')';
    ctx.fillRect(0, 0, W, H);

    // light
    const beam = ctx.createLinearGradient(0, 0, 0, H);
    beam.addColorStop(0, rgba('#ffe7a8', 0.24 * a));
    beam.addColorStop(0.7, rgba('#ffe7a8', 0.04 * a));
    beam.addColorStop(1, rgba('#ffe7a8', 0));
    ctx.fillStyle = beam;
    poly(ctx, [[W / 2 - 40, 0], [W / 2 + 40, 0], [W / 2 + 260, H], [W / 2 - 260, H]]);
    ctx.fill();
    glow(ctx, W / 2, 170, 340, '#ffe3a0', 0.12 * a);

    ctx.globalAlpha = a;
    ornament(ctx, W / 2, 150, 420, 0.6);
    spacedText(ctx, 'THE SUMMIT', W / 2, 218, 56, cream, 'center', 8);
    spacedText(ctx, 'THE TREE ABOVE THE CLOUDS', W / 2, 258, 11, rgba('#e8c989', 0.7), 'center', 4.6);

    text(ctx, 'YOUR PILGRIMAGE', W / 2, 330, 10, rgba('#e8c989', 0.6), 'center');
    ctx.font = '44px Menlo, "Courier New", monospace';
    ctx.fillStyle = cream;
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 14;
    ctx.fillText(game.fmt(game.timerFrames), W / 2, 384);
    ctx.shadowBlur = 0;

    if (game.newBest) {
      ctx.globalAlpha = a * (0.6 + 0.4 * Math.sin(t * 0.09));
      spacedText(ctx, 'A NEW BEST', W / 2, 424, 11, rgba('#ffe3a0', 0.9), 'center', 5);
      ctx.globalAlpha = a;
    } else if (game.bestMs !== null) {
      text(ctx, 'BEST  ' + fmtMs(game.bestMs), W / 2, 424, 11, rgba('#e8c989', 0.55), 'center');
    }

    ornament(ctx, W / 2, 458, 300, 0.35);
    text(ctx, 'No falls were counted. The mountain does not keep score.', W / 2, 492, 12, rgba('#e8c989', 0.55), 'center');
    text(ctx, 'The castle, the guards, the dungeon — all of it is beneath you now.', W / 2, 514, 12, rgba('#e8c989', 0.4), 'center');

    const pulse = 0.55 + 0.45 * Math.sin(t * 0.06);
    ctx.globalAlpha = a * (0.5 + pulse * 0.5);
    spacedText(ctx, 'PRESS ENTER TO CLIMB AGAIN', W / 2, 584, 14, cream, 'center', 4.6);
    ctx.globalAlpha = a * 0.5;
    text(ctx, 'R  RESTART     ·     ESC  PAUSE     ·     C  COSMETICS', W / 2, 614, 9, rgba('#e8c989', 0.6), 'center');
    ctx.restore();
  }

  global.UI = {
    drawTitle, drawHUD, drawPause, drawCapture, drawEnding, fmtMs,
    drawWardrobe, drawCosmeticToast
  };
})(window);

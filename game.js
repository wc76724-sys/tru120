/* The Tree Above the Clouds — engine, physics, progression, 60 Hz loop. */
(function (global) {
  'use strict';

  const W = 1280, H = 720;
  const STEP = 1000 / 60;

  const RUN = 4.6;
  const GRAV = 0.62;
  const MAX_FALL = 16;
  const JUMP = 11.2;
  const DOUBLE = 10.6;
  const DASH_SPEED = 13;
  const DASH_FRAMES = 12;

  // Cosmetics are unlocked by major milestones, then persist across runs in
  // localStorage. Each item can be worn or stored from the reliquary (C).
  const COSMETIC_STORE = 'treeAboveCloudsCosmetics';
  const COSMETIC_DEFS = [
    { id: 'shackle', name: 'SUNKEN SHACKLE', keyLabel: '1', hint: 'ESCAPE THE SUNKEN DUNGEON' },
    { id: 'crown', name: 'BRANCH CROWN', keyLabel: '2', hint: 'REACH THE SUMMIT' }
  ];

  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const nowMs = () => performance.now();

  function rects(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // Geometry belongs to one playable zone. Full-width start platforms overlap
  // other zones' coordinates, so collision and rendering stay scoped to the
  // zone the player is in. This prevents an off-zone ledge from catching a fall
  // or showing a platform that cannot be landed on.
  function stageZone(id) {
    if (id === 0) return 'dungeon';
    if (id >= 6) return 'final';
    return 'main';
  }

  const game = {
    state: 'title',
    frame: 0,
    timerFrames: 0,
    captureFrames: 0,
    endingFrames: 0,
    zone: 'main',
    stage: null,
    world: null,
    player: null,
    cam: { x: 0, y: 0, shake: 0 },
    fly: false,
    debug: false,
    muted: false,
    pausedFrom: 'play',
    fade: { active: false, t: 0, dur: 30, cb: null, fired: false },
    xfade: { active: false, t: 0, dur: 30, snap: null },
    banner: null,
    tutorialTimer: 0,
    hintTimer: 0,
    flyToast: 0,
    hurtFlash: 0,
    particles: [],
    keys: { left: false, right: false, jump: false, down: false },
    buffers: { jump: 0, dash: 0, dive: 0 },
    bestMs: null,
    lastTime: 0,
    accumulator: 0,
    newBest: false,
    cosmetics: null,
    cosmeticDefs: COSMETIC_DEFS,
    cosmeticToast: null,
    wardrobe: false
  };

  let canvas, ctx, audio;
  let xfadeCanvas, xfadeCtx;

  /* ------------------------------------------------------------------ setup */

  function boot() {
    canvas = document.getElementById('game');
    ctx = canvas.getContext('2d');
    audio = new global.AudioEngine();
    game.audio = audio;
    game.world = global.WorldGen.build(0x7a1e5eed);
    try {
      const b = localStorage.getItem('treeAboveCloudsBest');
      if (b) game.bestMs = parseInt(b, 10);
    } catch (e) { /* private mode */ }
    loadCosmetics();

    game.player = makePlayer();
    game.stage = game.world.byId[1];
    ensureXfadeCanvas();
    global.GFX.setStage(game.stage, true);
    spawnOn(game.world.byId[1].start, 'main', true);
    game.state = 'title';
    game.cam.y = game.player.y + game.player.h - H * 0.64;

    bindInput();
    window.addEventListener('resize', () => { /* CSS handles scaling */ });
    requestAnimationFrame(loop);
  }

  function makePlayer() {
    return {
      x: 0, y: 0, w: 26, h: 40,
      vx: 0, vy: 0,
      facing: 1,
      grounded: true,
      groundPlat: null,
      coyote: 0,
      doubleAvailable: true,
      airDash: 1,
      dashCooldown: 0,
      dashing: 0,
      dashTrail: [],
      diving: false,
      diveStartX: 0,
      diveStartY: 0,
      diveDistance: 0,
      diveLandTimer: 0,
      highJumpWindow: 0,
      stunned: false,
      invuln: 0,
      runPhase: 0,
      jumpBuffer: 0
    };
  }

  function resetPlayerOn(plat) {
    const pl = game.player;
    const spawnX = plat.spawnX !== undefined ? plat.spawnX : plat.x + plat.w / 2;
    pl.x = spawnX - pl.w / 2;
    pl.y = plat.y - pl.h;
    pl.vx = 0; pl.vy = 0;
    pl.grounded = true;
    pl.groundPlat = plat;
    pl.coyote = 6;
    pl.doubleAvailable = true;
    pl.airDash = 1;
    pl.dashCooldown = 0;
    pl.dashing = 0;
    pl.dashTrail = [];
    pl.diving = false;
    pl.diveDistance = 0;
    pl.diveLandTimer = 0;
    pl.highJumpWindow = 0;
    pl.stunned = false;
    pl.invuln = 0;
    pl.jumpBuffer = 0;
    pl.runPhase = 0;
    pl.facing = 1;
    game.buffers.jump = 0;
    game.buffers.dash = 0;
    game.buffers.dive = 0;
    game.particles.length = 0;
  }

  function spawnOn(plat, zone, snap) {
    resetPlayerOn(plat);
    game.zone = zone;
    if (snap) snapCamera();
  }

  function snapCamera() {
    const pl = game.player;
    game.cam.x = pl.x + pl.w / 2;
    game.cam.y = pl.y + pl.h - H * 0.64;
    game.cam.shake = 0;
  }

  function startRun() {
    audio.init();
    game.world.reset();
    game.timerFrames = 0;
    game.captureFrames = 0;
    game.endingFrames = 0;
    game.state = 'play';
    game.fly = false;
    game.newBest = false;
    game.debug = false;
    game.zone = 'main';
    game.banner = null;
    game.tutorialTimer = 400;
    game.hintTimer = 900;
    game.hurtFlash = 0;
    game.stage = game.world.byId[1];
    global.GFX.setStage(game.stage, true);
    spawnOn(game.world.byId[1].start, 'main', true);
    game.fade.active = false;
    game.fade.t = 0;
    game.fade.cb = null;
    game.banner = { stage: game.stage, t: 0 };
    audio.play('act');
  }

  function restartRun() {
    if (game.fade.active) return;
    startFade(() => startRun());
  }

  /* Snapshot the last presented frame so a transition can dissolve between the
     old and new scene. Nothing ever fades to black: the previous frame is drawn
     over the new one and faded out. */
  function ensureXfadeCanvas() {
    if (xfadeCanvas) return;
    xfadeCanvas = document.createElement('canvas');
    xfadeCanvas.width = W;
    xfadeCanvas.height = H;
    xfadeCtx = xfadeCanvas.getContext('2d');
  }

  function snapshotScene() {
    ensureXfadeCanvas();
    xfadeCtx.clearRect(0, 0, W, H);
    xfadeCtx.drawImage(canvas, 0, 0, W, H);
    game.xfade.snap = xfadeCanvas;
  }

  function startXfade(dur, force) {
    // A second boundary change while a dissolve is already running should not
    // restart it (that would keep replaying the old frame). Big jumps such as
    // portals and respawns pass force=true.
    if (game.xfade.active && !force) return;
    snapshotScene();
    game.xfade.active = true;
    game.xfade.t = 0;
    game.xfade.dur = dur || 30;
  }

  function startFade(cb) {
    // Capture before the callback moves the player, then dissolve into the new
    // location. The old `fade` object only remains as an input/trigger lock.
    startXfade(30, true);
    if (cb) cb();
    game.fade.active = true;
    game.fade.t = 0;
    game.fade.dur = 30;
    game.fade.cb = null;
    game.fade.fired = true;
  }

  function updateFade() {
    const f = game.fade;
    if (!f.active) return;
    f.t++;
    if (f.t >= f.dur) {
      f.active = false;
      f.t = 0;
      f.cb = null;
      f.fired = false;
    }
  }

  /* ------------------------------------------------------------------ input */

  function bindInput() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyL', 'KeyP'].includes(code)) {
        e.preventDefault();
      }
      audio.init();
      if (e.repeat) {
        if (code === 'KeyL') game.keys.l = true;
        if (code === 'KeyP') game.keys.p = true;
        return;
      }
      game.keys.l = code === 'KeyL' ? true : game.keys.l;
      game.keys.p = code === 'KeyP' ? true : game.keys.p;

      if (code === 'KeyM') {
        game.muted = audio.toggleMute();
        return;
      }
      if (code === 'F3') {
        game.debug = !game.debug;
        e.preventDefault();
        return;
      }

      // The reliquary can be opened from the title, pause, play, and summit
      // screens. It freezes play while open.
      if (code === 'KeyC' && (game.state === 'title' || game.state === 'play' ||
          game.state === 'paused' || game.state === 'ending')) {
        game.wardrobe = !game.wardrobe;
        return;
      }
      if (game.wardrobe) {
        if (code === 'Digit1') { toggleCosmetic('shackle'); return; }
        if (code === 'Digit2') { toggleCosmetic('crown'); return; }
        if (code === 'Escape') { game.wardrobe = false; return; }
        return;
      }

      if (game.state === 'title') {
        if (code === 'Enter' || code === 'Space') startRun();
        return;
      }
      if (game.state === 'ending') {
        if (code === 'Enter' || code === 'Space') startRun();
        if (code === 'KeyR') startRun();
        return;
      }
      if (game.state === 'paused') {
        if (code === 'Enter' && game.keys.l && game.keys.p) { toggleFly(); return; }
        if (code === 'Escape' || code === 'Enter') {
          game.state = game.pausedFrom || 'play';
          return;
        }
        if (code === 'KeyR') { game.state = 'play'; restartRun(); return; }
        return;
      }
      if (game.state === 'capture') {
        if (code === 'Enter' && game.keys.l && game.keys.p) toggleFly();
        return;
      }
      if (game.state !== 'play') return;

      if (code === 'Escape') {
        game.pausedFrom = 'play';
        game.state = 'paused';
        return;
      }
      if (code === 'KeyR') { restartRun(); return; }

      // Fly mode chord: L + P + Enter.
      if (code === 'Enter') {
        if (game.keys.l && game.keys.p) {
          toggleFly();
          return;
        }
      }

      if (game.fade.active) return;

      if (code === 'ArrowLeft' || code === 'KeyA') game.keys.left = true;
      if (code === 'ArrowRight' || code === 'KeyD') game.keys.right = true;
      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        game.keys.jump = true;
        game.buffers.jump = 8;
      }
      if (code === 'ArrowDown' || code === 'KeyS') {
        game.keys.down = true;
        game.buffers.dive = 7;
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyX') {
        game.buffers.dash = 7;
      }
    });

    window.addEventListener('keyup', (e) => {
      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') game.keys.left = false;
      if (code === 'ArrowRight' || code === 'KeyD') game.keys.right = false;
      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') game.keys.jump = false;
      if (code === 'ArrowDown' || code === 'KeyS') game.keys.down = false;
      if (code === 'KeyL') game.keys.l = false;
      if (code === 'KeyP') game.keys.p = false;
    });

    window.addEventListener('blur', () => {
      game.keys.left = game.keys.right = game.keys.jump = game.keys.down = false;
      game.keys.l = game.keys.p = false;
      if (game.state === 'play') {
        game.pausedFrom = 'play';
        game.state = 'paused';
      }
    });

    window.addEventListener('pointerdown', () => audio.init());
  }

  function toggleFly() {
    game.fly = !game.fly;
    game.flyToast = 150;
    const pl = game.player;
    if (game.fly) {
      pl.vx = 0; pl.vy = 0;
      pl.stunned = false;
      pl.diving = false;
      pl.dashing = 0;
      pl.grounded = false;
      pl.groundPlat = null;
      audio.play('portal');
    } else {
      pl.doubleAvailable = true;
      pl.airDash = 1;
      audio.play('act');
    }
  }

  /* ------------------------------------------------------------------ timers */

  function fmt(frames) {
    const totalMs = Math.floor(frames * 1000 / 60);
    const ms = totalMs % 1000;
    const s = Math.floor(totalMs / 1000) % 60;
    const m = Math.floor(totalMs / 60000) % 60;
    const h = Math.floor(totalMs / 3600000);
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
  }

  function saveBest() {
    const ms = Math.floor(game.timerFrames * 1000 / 60);
    if (game.bestMs === null || ms < game.bestMs) {
      game.bestMs = ms;
      game.newBest = true;
      try { localStorage.setItem('treeAboveCloudsBest', String(ms)); } catch (e) { /* ignore */ }
    }
  }

  /* --------------------------------------------------------------- cosmetics */

  function loadCosmetics() {
    const state = {};
    for (const def of COSMETIC_DEFS) state[def.id] = { unlocked: false, equipped: false };
    try {
      const raw = localStorage.getItem(COSMETIC_STORE);
      const saved = raw ? JSON.parse(raw) : null;
      if (saved) {
        for (const def of COSMETIC_DEFS) {
          const item = saved[def.id];
          if (item && item.unlocked) {
            state[def.id].unlocked = true;
            state[def.id].equipped = item.equipped !== false;
          }
        }
      }
    } catch (e) { /* private mode or bad save data */ }
    game.cosmetics = state;
  }

  function saveCosmetics() {
    try {
      localStorage.setItem(COSMETIC_STORE, JSON.stringify(game.cosmetics));
    } catch (e) { /* private mode */ }
  }

  function unlockCosmetic(id) {
    const item = game.cosmetics && game.cosmetics[id];
    if (!item || item.unlocked) return false;
    item.unlocked = true;
    item.equipped = true;
    saveCosmetics();
    game.cosmeticToast = { id, t: 0 };
    audio.play('charm');
    return true;
  }

  function toggleCosmetic(id) {
    const item = game.cosmetics && game.cosmetics[id];
    if (!item || !item.unlocked) return;
    item.equipped = !item.equipped;
    saveCosmetics();
  }

  /* --------------------------------------------------------------- particles */

  function burst(x, y, color, count, speed, gravity) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.3 + Math.random() * 0.7);
      game.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - speed * 0.35,
        life: 24 + Math.random() * 26,
        max: 50,
        size: 1.2 + Math.random() * 2.4,
        color,
        gravity: gravity === undefined ? 0.16 : gravity
      });
    }
  }

  function updateParticles() {
    const arr = game.particles;
    for (let i = arr.length - 1; i >= 0; i--) {
      const p = arr[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.vx *= 0.985;
      p.life--;
      if (p.life <= 0) arr.splice(i, 1);
    }
  }

  /* -------------------------------------------------------------- platforms */

  function updatePlatforms() {
    const t = game.frame;
    for (const p of game.world.platforms) {
      if (p.move) {
        const m = p.move;
        const s = Math.sin(t * m.speed + m.phase);
        const nx = p.baseX + (m.axis === 'x' ? s * m.amp : 0);
        const ny = p.baseY + (m.axis === 'y' ? s * m.amp : 0);
        p.dx = nx - p.x;
        p.dy = ny - p.y;
        p.x = nx;
        p.y = ny;
      }
      if (p.crumbleState === 'armed') {
        p.crumbleTimer--;
        if (p.crumbleTimer <= 0) {
          p.crumbleState = 'broken';
          p.respawnTimer = 180;
          burst(p.x + p.w / 2, p.y + 6, '#e0b060', 18, 3.2, 0.24);
          audio.play('crumble');
          const pl = game.player;
          if (pl.groundPlat === p) {
            pl.grounded = false;
            pl.groundPlat = null;
            pl.vy = 1.5;
          }
        }
      } else if (p.crumbleState === 'broken') {
        p.respawnTimer--;
        if (p.respawnTimer <= 0) {
          p.crumbleState = 'idle';
          p.crumbleTimer = 0;
        }
      }
    }
  }

  function carryPlayer() {
    const pl = game.player;
    const p = pl.groundPlat;
    if (!p || !pl.grounded) return;
    if (p.move) {
      pl.x += p.dx;
      pl.y += p.dy;
    }
  }

  function nearbyPlatforms() {
    const pl = game.player;
    const out = [];
    for (const p of game.world.platforms) {
      if (p.crumbleState === 'broken') continue;
      if (!p.boundsFloor && stageZone(p.stage) !== game.zone) continue;
      if (Math.abs(p.y - (pl.y + pl.h)) > 260) continue;
      if (p.x > pl.x + pl.w + 240 || p.x + p.w < pl.x - 240) continue;
      out.push(p);
    }
    return out;
  }

  function landOn(p, quiet) {
    const pl = game.player;
    const impact = pl.vy;
    pl.y = p.y - pl.h;
    pl.vy = 0;
    pl.grounded = true;
    pl.groundPlat = p;
    pl.doubleAvailable = true;
    pl.airDash = 1;
    pl.dashCooldown = 0;
    pl.coyote = 6;

    if (quiet) return;

    if (pl.diving) {
      const dx = pl.x - pl.diveStartX;
      const dy = (pl.y + pl.h) - pl.diveStartY;
      pl.diveDistance = Math.sqrt(dx * dx + dy * dy);
      pl.diving = false;
      pl.highJumpWindow = 15;
      pl.diveLandTimer = 15;
      burst(pl.x + pl.w / 2, pl.y + pl.h, '#ffd98a', 10, 2.6, 0.2);
      audio.play('land');
    } else {
      audio.play('land');
      pl.diveLandTimer = 0;
      if (impact > 2) burst(pl.x + pl.w / 2, pl.y + pl.h, '#c8b090', 4, 1.4, 0.2);
    }

    if (pl.stunned) {
      pl.stunned = false;
      pl.invuln = Math.max(pl.invuln, 45);
    }
    if (p.crumble > 0 && p.crumbleState === 'idle') {
      p.crumbleState = 'armed';
      p.crumbleTimer = p.crumble;
      burst(p.x + p.w / 2, p.y + 4, '#ffd98a', 8, 2.2, 0.14);
    }
  }

  /* ----------------------------------------------------------------- player */

  function abilities() {
    const id = game.stage ? game.stage.id : 1;
    if (id === 0) return { double: true, dash: true, dive: true, high: true };
    return {
      double: id >= 2,
      dash: id >= 3,
      dive: id >= 4,
      high: id >= 4
    };
  }

  function startJump() {
    const pl = game.player;
    const ab = abilities();
    if (pl.highJumpWindow > 0 && ab.high && (pl.grounded || pl.coyote > 0)) {
      highJump();
      return true;
    }
    if (pl.grounded || pl.coyote > 0) {
      if (pl.groundPlat && pl.groundPlat.crumbleState === 'armed') {
        pl.groundPlat.crumbleState = 'idle';
        pl.groundPlat.crumbleTimer = 0;
      }
      pl.vy = -JUMP;
      pl.grounded = false;
      pl.groundPlat = null;
      pl.coyote = 0;
      pl.doubleAvailable = true;
      pl.jumpBuffer = 0;
      burst(pl.x + pl.w / 2, pl.y + pl.h, '#d8e8e0', 5, 1.5, 0.18);
      audio.play('jump');
      return true;
    }
    if (pl.doubleAvailable && ab.double) {
      pl.vy = -DOUBLE;
      pl.doubleAvailable = false;
      pl.diveLandTimer = 0;
      pl.jumpBuffer = 0;
      burst(pl.x + pl.w / 2, pl.y + pl.h - 4, '#a8e6d8', 12, 2.8, 0.06);
      audio.play('double');
      return true;
    }
    return false;
  }

  function highJump() {
    const pl = game.player;
    if (pl.groundPlat && pl.groundPlat.crumbleState === 'armed') {
      pl.groundPlat.crumbleState = 'idle';
      pl.groundPlat.crumbleTimer = 0;
    }
    const power = 13.5 + Math.min(5.5, pl.diveDistance / 30) + (pl.highJumpWindow / 15) * 3.2;
    pl.vy = -power;
    pl.grounded = false;
    pl.groundPlat = null;
    pl.coyote = 0;
    pl.highJumpWindow = 0;
    pl.diveLandTimer = 0;
    pl.doubleAvailable = true;
    pl.airDash = 1;
    pl.jumpBuffer = 0;
    game.cam.shake = Math.max(game.cam.shake, 7);
    burst(pl.x + pl.w / 2, pl.y + pl.h, '#ffe0a0', 26, 5.5, 0.05);
    audio.play('highjump');
  }

  function startDash() {
    const pl = game.player;
    if (!abilities().dash) return false;
    if (pl.dashCooldown > 0) return false;
    if (!pl.grounded && pl.airDash <= 0) return false;
    if (!pl.grounded) pl.airDash--;
    pl.dashing = DASH_FRAMES;
    pl.dashCooldown = 18;
    pl.vy = 0;
    pl.vx = pl.facing * DASH_SPEED;
    pl.grounded = false;
    pl.groundPlat = null;
    pl.jumpBuffer = 0;
    game.cam.shake = Math.max(game.cam.shake, 2.5);
    burst(pl.x + pl.w / 2, pl.y + pl.h / 2, '#a8e6e0', 10, 2.2, 0.02);
    audio.play('dash');
    return true;
  }

  function startDive() {
    const pl = game.player;
    if (!abilities().dive) return false;
    if (pl.grounded || pl.diving || pl.dashing > 0) return false;
    pl.diving = true;
    pl.diveStartX = pl.x;
    pl.diveStartY = pl.y + pl.h;
    pl.vy = 15.5;
    pl.vx += pl.facing * 2.8;
    pl.highJumpWindow = 0;
    audio.play('dive');
    return true;
  }

  function clampPlayerToBounds() {
    const pl = game.player;
    const b = game.world && game.world.bounds;
    if (!b) return;
    if (pl.x < b.minX) {
      pl.x = b.minX;
      if (pl.vx < 0) pl.vx = 0;
    }
    if (pl.x + pl.w > b.maxX) {
      pl.x = b.maxX - pl.w;
      if (pl.vx > 0) pl.vx = 0;
    }
  }

  function updatePlayer() {
    const pl = game.player;
    const locked = game.fade.active;
    const wasGrounded = pl.grounded;
    const wasPlat = pl.groundPlat;

    if (pl.invuln > 0) pl.invuln--;
    if (pl.dashCooldown > 0) pl.dashCooldown--;
    if (pl.diveLandTimer > 0) pl.diveLandTimer--;
    if (pl.highJumpWindow > 0) pl.highJumpWindow--;

    // decay effect trails
    for (let i = pl.dashTrail.length - 1; i >= 0; i--) {
      pl.dashTrail[i].life--;
      if (pl.dashTrail[i].life <= 0) pl.dashTrail.splice(i, 1);
    }

    if (game.fly) {
      updateFly();
      return;
    }

    // Horizontal control
    let dir = 0;
    if (!locked && !pl.stunned) {
      if (game.keys.left) dir -= 1;
      if (game.keys.right) dir += 1;
      if (dir !== 0) pl.facing = dir;
    }
    if (pl.dashing > 0) {
      pl.dashing--;
      pl.vx = pl.facing * DASH_SPEED;
      pl.vy *= 0.2;
      if (pl.dashing === 0) pl.vx = pl.facing * 5.2;
      if (game.frame % 2 === 0) pl.dashTrail.push({ x: pl.x, y: pl.y, life: 9 });
    } else {
      const accel = pl.grounded ? 1.15 : 0.62;
      const target = dir * RUN;
      if (dir !== 0) {
        if (pl.vx < target) pl.vx = Math.min(target, pl.vx + accel);
        else if (pl.vx > target) pl.vx = Math.max(target, pl.vx - accel);
      } else {
        const fr = pl.grounded ? 0.7 : 0.16;
        if (Math.abs(pl.vx) < fr) pl.vx = 0;
        else pl.vx -= Math.sign(pl.vx) * fr;
      }
    }

    // Buffered actions
    if (!locked && !pl.stunned) {
      if (game.buffers.dash > 0) {
        game.buffers.dash--;
        if (startDash()) game.buffers.dash = 0;
      }
      if (game.buffers.dive > 0) {
        game.buffers.dive--;
        if (startDive()) game.buffers.dive = 0;
      }
      if (game.buffers.jump > 0) {
        if (startJump()) game.buffers.jump = 0;
        else game.buffers.jump--;
      }
    } else {
      game.buffers.jump = 0;
      game.buffers.dash = 0;
      game.buffers.dive = 0;
    }

    // Gravity
    if (pl.dashing > 0) {
      pl.vy += GRAV * 0.12;
    } else if (pl.diving) {
      pl.vy += GRAV * 1.55;
      if (pl.vy > 20) pl.vy = 20;
    } else {
      pl.vy += GRAV;
    }
    if (!game.keys.jump && pl.vy < 0 && !pl.dashing) pl.vy += GRAV * 0.9;
    if (pl.vy > MAX_FALL) pl.vy = MAX_FALL;

    // Integrate
    const prevFeet = pl.y + pl.h;
    pl.x += pl.vx;
    pl.y += pl.vy;
    clampPlayerToBounds();

    pl.grounded = false;
    pl.groundPlat = null;

    if (pl.vy >= -0.01) {
      let best = null;
      for (const p of nearbyPlatforms()) {
        if (pl.x + pl.w <= p.x + 2 || pl.x >= p.x + p.w - 2) continue;
        if (prevFeet <= p.y + 2 && pl.y + pl.h >= p.y) {
          if (!best || p.y < best.y) best = p;
        }
      }
      if (best) {
        landOn(best, wasGrounded && wasPlat === best && !pl.diving);
      }
    }

    if (!pl.grounded) {
      if (pl.coyote > 0) pl.coyote--;
      if (pl.jumpBuffer > 0) pl.jumpBuffer--;
    } else {
      pl.coyote = 6;
    }

    // Landing buffer: chain a buffered jump as soon as feet touch stone.
    if (pl.grounded && game.buffers.jump > 0 && !locked && !pl.stunned) {
      if (startJump()) game.buffers.jump = 0;
    }

    if (pl.grounded) {
      pl.runPhase += Math.abs(pl.vx) * 0.16 + 0.05;
    } else {
      pl.runPhase += 0.08;
    }

    // High jump window ring decay
    if (!pl.grounded && pl.highJumpWindow > 0 && pl.diveLandTimer <= 0) {
      // window only applies while standing after a dive
    }
    if (pl.grounded && pl.diveLandTimer === 0 && pl.highJumpWindow <= 0) {
      // nothing
    }

    // Dash/dive trail particles
    if (pl.diving && game.frame % 3 === 0) {
      burst(pl.x + pl.w / 2, pl.y + 8, '#8fd6ff', 1, 0.5, 0.02);
    }
  }

  function Mathe_abs(v) { return Math.abs(v); }

  function updateFly() {
    const pl = game.player;
    let dir = 0;
    if (game.keys.left) dir -= 1;
    if (game.keys.right) dir += 1;
    if (dir !== 0) pl.facing = dir;
    if (dir !== 0) pl.vx += (dir * 5.6 - pl.vx) * 0.16;
    else pl.vx *= 0.86;
    let vy = 0;
    if (game.keys.jump) vy -= 6.4;
    if (game.keys.down) vy += 6.4;
    pl.vy += (vy - pl.vy) * 0.2;
    pl.x += pl.vx;
    pl.y += pl.vy;
    clampPlayerToBounds();
    pl.grounded = false;
    pl.groundPlat = null;
    if (game.frame % 3 === 0) {
      game.particles.push({
        x: pl.x + pl.w / 2 + (Math.random() - 0.5) * 18,
        y: pl.y + pl.h - 4,
        vx: (Math.random() - 0.5) * 0.6,
        vy: 0.6 + Math.random() * 0.8,
        life: 22, max: 22, size: 1.5, color: '#cfeaff', gravity: -0.01
      });
    }
  }

  /* ---------------------------------------------------------------- hazards */

  function updateHazards() {
    const t = game.frame;
    for (const h of game.world.hazards) {
      if (h.axis === 'x') {
        h.x = h.baseX + Math.sin(t * h.speed + h.phase) * h.amp;
        h.y = h.baseY;
        h.angle = (h.angle || 0) + (h.spin || 0);
      } else if (h.axis === 'y') {
        h.x = h.baseX;
        h.y = h.baseY + Math.sin(t * h.speed + h.phase) * h.amp;
        h.angle = (h.angle || 0) + (h.spin || 0);
      } else if (h.axis === 'swing') {
        const a = Math.sin(t * h.speed + h.phase) * 0.95;
        h.anchorX = h.baseX;
        h.anchorY = h.baseY;
        h.x = h.baseX + Math.sin(a) * h.amp;
        h.y = h.baseY + Math.cos(a) * h.amp;
        h.angle = a;
      } else {
        const a = t * h.speed + h.phase;
        h.x = h.baseX + Math.cos(a) * h.amp;
        h.y = h.baseY + Math.sin(a) * h.amp;
        h.angle = (h.angle || 0) + (h.spin || 0);
      }
    }
  }

  function circleRect(cx, cy, r, rx, ry, rw, rh) {
    const nx = clamp(cx, rx, rx + rw);
    const ny = clamp(cy, ry, ry + rh);
    const dx = cx - nx, dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }

  function checkHazards() {
    const pl = game.player;
    if (game.fly || pl.invuln > 0 || pl.stunned) return;
    if (game.state !== 'play') return;
    for (const h of game.world.hazards) {
      if (stageZone(h.stage) !== game.zone) continue;
      if (Math.abs(h.y - (pl.y + pl.h / 2)) > 160) continue;
      if (circleRect(h.x, h.y, h.r + 4, pl.x + 4, pl.y + 4, pl.w - 8, pl.h - 8)) {
        pl.stunned = true;
        pl.invuln = 100;
        pl.diving = false;
        pl.dashing = 0;
        pl.vy = -5.2;
        pl.vx = Math.sign((pl.x + pl.w / 2) - h.x) * 6.2 || 5.5;
        pl.grounded = false;
        pl.groundPlat = null;
        pl.highJumpWindow = 0;
        game.cam.shake = Math.max(game.cam.shake, 8);
        game.hurtFlash = 0.6;
        burst(pl.x + pl.w / 2, pl.y + pl.h / 2, '#e86a4a', 16, 4, 0.14);
        audio.play('hit');
        break;
      }
    }
  }

  /* --------------------------------------------------------------- triggers */

  function playerRect() {
    const pl = game.player;
    return { x: pl.x + 4, y: pl.y + 4, w: pl.w - 8, h: pl.h - 8 };
  }

  function checkTriggers() {
    if (game.fade.active) return;
    const pr = playerRect();
    for (const t of game.world.triggers) {
      if (!t.active) continue;
      if (t.cooldown > 0) { t.cooldown--; continue; }
      const hit = rects(pr, t);
      if (!hit) { t.dwell = 0; continue; }

      if (t.type === 'capture' && game.state === 'play') {
        beginCapture();
        t.cooldown = 300;
        return;
      }
      if (t.type === 'passage' && game.state === 'play') {
        t.cooldown = 300;
        audio.play('portal');
        startFade(() => {
          const st = game.world.byId[6];
          spawnOn(st.start, 'final', true);
          setStage(st, false);
          game.banner = { stage: st, t: 0 };
          game.tutorialTimer = 420;
        });
        return;
      }
      if (t.type === 'ladder' && game.state === 'play') {
        t.dwell = (t.dwell || 0) + 1;
        if (t.dwell > 34) {
          t.dwell = 0;
          t.cooldown = 300;
          audio.play('ladder');
          unlockCosmetic('shackle');
          startFade(() => {
            const st = game.world.byId[5];
            spawnOn(st.start, 'main', true);
            setStage(st, true);
            game.banner = { stage: st, t: 0 };
            game.tutorialTimer = 300;
            game.world.captured = false;
          });
        }
        return;
      }
      if (t.type === 'finish' && game.state === 'play') {
        finishRun();
        return;
      }
    }
  }

  function beginCapture() {
    if (game.state !== 'play') return;
    game.state = 'capture';
    game.captureFrames = 0;
    const pl = game.player;
    pl.vx = 0;
    pl.vy = 0;
    pl.dashing = 0;
    pl.diving = false;
    game.cam.shake = Math.max(game.cam.shake, 5);
    audio.play('capture');
  }

  function teleportDungeon() {
    const st = game.world.byId[0];
    spawnOn(st.start, 'dungeon', true);
    setStage(st, true);
    game.banner = { stage: st, t: 0 };
    game.tutorialTimer = 460;
    game.state = 'play';
  }

  function finishRun() {
    if (game.world.finished) return;
    game.world.finished = true;
    game.state = 'ending';
    game.endingFrames = 0;
    game.player.vx = 0;
    game.player.vy = 0;
    unlockCosmetic('crown');
    audio.play('finish');
    saveBest();
    game.cam.shake = 0;
  }

  /* ------------------------------------------------------------------ stage */

  function setStage(st, instant, quiet) {
    if (!st) return;
    const changed = !game.stage || game.stage.id !== st.id;
    // Acts I-V are one continuous climb, so act changes never show a banner or
    // jingle. Each act keeps its own painted backdrop and palette, and the
    // final two acts are one physical level with a silent sky shift at their
    // old boundary.
    const inMain = st.id >= 1 && st.id <= 5;
    game.bgTheme = st.theme;
    game.stage = st;
    global.GFX.setStage(st, instant);
    if (changed) {
      if (!quiet) {
        game.tutorialTimer = Math.max(game.tutorialTimer, 330);
        if (!inMain) {
          game.banner = { stage: st, t: 0 };
          audio.play('act');
        }
      }
    }
  }

  // Acts are joined by a 72 px doorway. Use separate entry/exit lines so a
  // jump that reaches the next act's entrance and then falls back cannot flip
  // the stage (and restart its palette, banner and jingle) over and over.
  const STAGE_ENTER = 40;
  const STAGE_EXIT = 140;

  function mainStageAt(y) {
    let chosen = game.world.byId[1];
    for (let i = 1; i <= 5; i++) {
      const st = game.world.byId[i];
      if (y <= st.baseY + STAGE_ENTER) chosen = st;
    }
    return chosen;
  }

  function updateStage() {
    if (game.zone === 'final') { updateFinalStage(); return; }
    if (game.zone !== 'main') return;
    const st = mainStageAt(game.player.y + game.player.h);
    if (!game.stage) { setStage(st); return; }
    if (game.stage.id === st.id) return;
    // Always advance immediately, but only step back down once the player has
    // clearly fallen below the current act's entrance.
    if (st.id > game.stage.id || game.player.y + game.player.h > game.stage.baseY + STAGE_EXIT) {
      setStage(st);
    }
  }

  // The merged final level still changes its HUD name and sky at the old
  // Act VI / Act VII boundary, but both events are silent and use the same
  // hysteresis as the main tower.
  function updateFinalStage() {
    const feet = game.player.y + game.player.h;
    const st = feet <= game.world.byId[7].baseY + STAGE_ENTER
      ? game.world.byId[7] : game.world.byId[6];
    if (!game.stage) { setStage(st, false, true); return; }
    if (game.stage.id === st.id) return;
    if (st.id > game.stage.id || feet > game.stage.baseY + STAGE_EXIT) {
      setStage(st, false, true);
    }
  }

  function updateKillPlane() {
    const pl = game.player;
    if (game.fly) return;
    if (game.zone === 'final' && pl.y > game.world.byId[6].start.y + 720) {
      respawnZone(game.world.byId[6], 'final');
      setStage(game.world.byId[6], true, true);
    } else if (game.zone === 'dungeon' && pl.y > game.world.byId[0].start.y + 620) {
      respawnZone(game.world.byId[0], 'dungeon');
    } else if (game.zone === 'main' && pl.y > 260) {
      startXfade(20, true);
      spawnOn(game.world.byId[1].start, 'main', true);
      game.hurtFlash = 0.4;
    }
    clampPlayerToBounds();
  }

  function respawnZone(st, zone) {
    startXfade(20, true);
    spawnOn(st.start, zone, true);
    game.hurtFlash = 0.55;
    game.cam.shake = Math.max(game.cam.shake, 6);
    audio.play('hit');
    burst(game.player.x + game.player.w / 2, game.player.y + game.player.h, '#c8b090', 14, 3, 0.2);
  }

  /* ----------------------------------------------------------------- camera */

  function updateCamera() {
    const pl = game.player;
    const tx = pl.x + pl.w / 2 + pl.facing * 38;
    const ty = pl.y + pl.h - H * 0.64;
    const sx = game.cam.x + (tx - game.cam.x) * 0.14;
    const sy = game.cam.y + (ty - game.cam.y) * 0.11;
    game.cam.x = sx;
    game.cam.y = sy;
    if (game.cam.shake > 0.2) game.cam.shake *= 0.86;
    else game.cam.shake = 0;
    if (game.hurtFlash > 0) game.hurtFlash = Math.max(0, game.hurtFlash - 0.04);
  }

  /* ------------------------------------------------------------------ update */

  function update() {
    game.frame++;
    if (game.cosmeticToast) {
      game.cosmeticToast.t++;
      if (game.cosmeticToast.t > 360) game.cosmeticToast = null;
    }
    if (game.wardrobe) {
      audio.tickMusic();
      return;
    }
    if (game.tutorialTimer > 0) game.tutorialTimer--;
    if (game.hintTimer > 0) game.hintTimer--;
    if (game.flyToast > 0) game.flyToast--;

    if (game.state === 'title') {
      audio.tickMusic();
      return;
    }

    updateFade();

    if (game.state === 'paused') return;

    if (game.state === 'ending') {
      game.endingFrames++;
      updateParticles();
      audio.tickMusic();
      return;
    }

    if (game.state === 'capture') {
      game.captureFrames++;
      game.timerFrames++;
      updateParticles();
      if (game.captureFrames === 174 && !game.fade.active) {
        startFade(() => teleportDungeon());
      }
      audio.tickMusic();
      return;
    }

    if (game.state !== 'play') return;

    game.timerFrames++;
    updatePlatforms();
    carryPlayer();
    updatePlayer();
    updateHazards();
    checkHazards();
    checkTriggers();
    updateStage();
    updateKillPlane();
    updateCamera();
    updateParticles();
    audio.tickMusic();

    if (game.banner) {
      game.banner.t++;
      if (game.banner.t > 210) game.banner = null;
    }
  }

  /* ------------------------------------------------------------------ render */

  function render() {
    ctx.clearRect(0, 0, W, H);
    if (game.state === 'title') {
      global.UI.drawTitle(ctx, game);
      if (game.cosmeticToast) global.UI.drawCosmeticToast(ctx, game);
      if (game.wardrobe) global.UI.drawWardrobe(ctx, game);
      return;
    }

    global.GFX.advance(0.01);
    global.GFX.drawBackground(ctx, game);
    drawWorld();
    global.GFX.drawVignette(ctx, 1);
    global.GFX.drawGrain(ctx, game.frame);

    global.UI.drawHUD(ctx, game);

    if (game.state === 'paused') global.UI.drawPause(ctx, game);
    if (game.state === 'capture') global.UI.drawCapture(ctx, game);
    if (game.state === 'ending') global.UI.drawEnding(ctx, game);

    if (game.hurtFlash > 0) {
      ctx.fillStyle = `rgba(150,30,20,${game.hurtFlash * 0.12})`;
      ctx.fillRect(0, 0, W, H);
    }

    // Cross-dissolve the previous frame over the new scene. This replaces the
    // old black fade so area changes never flash to black.
    const x = game.xfade;
    if (x.active && x.snap) {
      const k = clamp(x.t / x.dur, 0, 1);
      const e = k * k * (3 - 2 * k);
      if (e < 1) {
        ctx.save();
        ctx.globalAlpha = 1 - e;
        ctx.drawImage(x.snap, 0, 0, W, H);
        ctx.restore();
      }
      x.t++;
      if (x.t > x.dur) {
        x.active = false;
        x.t = 0;
        x.snap = null;
      }
    }

    if (game.cosmeticToast) global.UI.drawCosmeticToast(ctx, game);
    if (game.wardrobe) global.UI.drawWardrobe(ctx, game);
  }

  function drawWorld() {
    const pl = game.player;
    const camX = game.cam.x;
    const camY = game.cam.y;
    const sh = game.cam.shake;
    const ox = Math.sin(game.frame * 1.7) * sh;
    const oy = Math.cos(game.frame * 2.1) * sh;
    const left = camX - W / 2 - 200;
    const right = camX + W / 2 + 200;
    const top = camY - 200;
    const bottom = camY + H + 200;

    ctx.save();
    ctx.translate(W / 2 - camX + ox, -camY + oy);

    // authored world walls and the solid bottom floor
    global.Sprites.drawWorldBounds(ctx, game);

    // platforms
    for (const p of game.world.platforms) {
      if (p.boundsFloor) continue;
      if (stageZone(p.stage) !== game.zone) continue;
      if (p.x + p.w < left || p.x > right || p.y + p.h < top || p.y > bottom) continue;
      global.Sprites.drawPlatform(ctx, p, game);
    }

    // props behind the player
    for (const p of game.world.props) {
      if (p.type !== 'passage' && p.type !== 'ladder' && p.type !== 'altar' && p.type !== 'greatGate') continue;
      if (p.x + p.w < left || p.x > right || p.y + p.h < top || p.y > bottom) continue;
      global.Sprites.drawProp(ctx, p, game);
    }

    // hazards behind
    for (const h of game.world.hazards) {
      if (stageZone(h.stage) !== game.zone) continue;
      if (h.x < left || h.x > right || h.y < top || h.y > bottom) continue;
      global.Sprites.drawHazard(ctx, h, game.frame);
    }

    // foreground props
    for (const p of game.world.props) {
      if (p.type === 'passage' || p.type === 'ladder' || p.type === 'altar' || p.type === 'greatGate') continue;
      if (p.x + p.w < left || p.x > right || p.y + p.h < top || p.y > bottom) continue;
      global.Sprites.drawProp(ctx, p, game);
    }

    // particles
    for (const p of game.particles) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = global.GFX.rgba(p.color, a * 0.85);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    global.Sprites.drawPlayer(ctx, pl, game);

    // dive landing window ring is drawn by player; ladder prompt lives in UI
    ctx.restore();
  }

  /* -------------------------------------------------------------------- loop */

  function loop(ts) {
    requestAnimationFrame(loop);
    if (!game.lastTime) game.lastTime = ts;
    let dt = ts - game.lastTime;
    game.lastTime = ts;
    if (dt > 120) dt = 120;
    game.accumulator += dt;
    let steps = 0;
    while (game.accumulator >= STEP && steps < 4) {
      update();
      game.accumulator -= STEP;
      steps++;
    }
    if (steps > 0) render();
  }

  /* ------------------------------------------------------------------ public */

  global.Game = game;
  game.startRun = startRun;
  game.restartRun = restartRun;
  game.fmt = fmt;
  game.burst = burst;
  game.step = update;
  game.render = render;
  game.unlockCosmetic = unlockCosmetic;
  game.toggleCosmetic = toggleCosmetic;
  boot();
})(window);

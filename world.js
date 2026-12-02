/* The Tree Above the Clouds — world generation.
   One continuous pilgrimage: five stacked acts, a dungeon, and one merged final
   level that climbs from the outer spires into the tree. Geometry is seeded so
   every run is the same. */
(function (global) {
  'use strict';

  const TAU = Math.PI * 2;
  const BOUNDS_FLOOR_H = 72;
  const BOUND_X_MIN = -3200;
  const BOUND_X_MAX = 3800;

  /* No jump may hand the player more than this much timing slack. It caps the
     crumbling-platform windows here; the 15-frame dive → high-jump window in
     game.js is already below the ceiling. */
  const MAX_JUMP_MARGIN_FRAMES = 45;

  /* The private edit pass uses this distance to find close platform pairs.
     That pair data is discarded before play and no longer controls rendering. */
  const PROXIMITY_DISTANCE = 50;

  /* At 60 Hz, no obstacle may complete a movement cycle or spin revolution
     faster than once per second (60 frames). */
  const MAX_HAZARD_SPEED = TAU / 60;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeRng(seed) {
    const f = mulberry32(seed);
    const rng = {
      f,
      r: (a, b) => a + f() * (b - a),
      i: (a, b) => Math.floor(a + f() * (b - a + 1)),
      pick: (arr) => arr[Math.floor(f() * arr.length)],
      chance: (p) => f() < p,
      shuffle: (arr) => {
        for (let i = arr.length - 1; i > 0; i--) {
          const j = Math.floor(f() * (i + 1));
          [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
      }
    };
    return rng;
  }

  const STAGE_DEFS = {
    1: {
      id: 1, roman: 'I', name: 'THE LANTERN MARKET', subtitle: 'WHERE THE CLIMB BEGINS',
      theme: 'market', style: 'wood',
      palette: {
        top: '#1d1020', mid: '#542a26', low: '#b56b3e', haze: '#e6a463',
        sun: '#ffd8a0', far: '#2a1520', near: '#150b12', accent: '#f2a24f', ink: '#0a0609'
      },
      tutorial: 'A / D  MOVE      SPACE  JUMP',
      intro: 'A merchant town sleeps beneath a castle that should not exist.'
    },
    2: {
      id: 2, roman: 'II', name: 'THE TILED ROOFTOPS', subtitle: 'ONE MORE STEP IN AIR',
      theme: 'roofs', style: 'roof',
      palette: {
        top: '#161128', mid: '#4a3748', low: '#a66b5e', haze: '#e2a081',
        sun: '#ffc79a', far: '#241a2c', near: '#120c17', accent: '#e39a65', ink: '#08060c'
      },
      tutorial: 'SPACE AGAIN IN AIR  —  DOUBLE JUMP',
      intro: 'The tiles remember every footfall. Jump twice, land once.'
    },
    3: {
      id: 3, roman: 'III', name: 'THE MOAT & THE WALL', subtitle: 'CROSS THE BLACK WATER',
      theme: 'moat', style: 'stone',
      palette: {
        top: '#0a1420', mid: '#2d3940', low: '#7d939c', haze: '#b6cbd0',
        sun: '#d8ecef', far: '#182831', near: '#0a1219', accent: '#8fcbd2', ink: '#050b11'
      },
      tutorial: 'SHIFT  —  DASH THROUGH SPACE',
      intro: 'The moat has swallowed better climbers than you.'
    },
    4: {
      id: 4, roman: 'IV', name: 'THE CASTLE GROUNDS', subtitle: 'THE STONE REMEMBERS',
      theme: 'grounds', style: 'stone',
      palette: {
        top: '#12302c', mid: '#32554f', low: '#9fb96f', haze: '#d0dda3',
        sun: '#f2e3a6', far: '#1d3a34', near: '#0d201d', accent: '#d6b95f', ink: '#06110f'
      },
      tutorial: 'S  DIVE     THEN JUMP WITHIN 15 FRAMES  —  HIGH JUMP',
      intro: 'The gardeners are gone. The hedges have grown teeth.'
    },
    5: {
      id: 5, roman: 'V', name: 'THE HOLLOW KEEP', subtitle: 'EVERY ART, NO MERCY',
      theme: 'interior', style: 'marble',
      palette: {
        top: '#151215', mid: '#424245', low: '#8f7e6b', haze: '#d4b995',
        sun: '#f6cf9a', far: '#241f20', near: '#100c0d', accent: '#e0a563', ink: '#080506'
      },
      tutorial: 'EVERYTHING YOU KNOW. ALL AT ONCE.',
      intro: 'Guards pace the halls. At the top, someone is waiting.'
    },
    6: {
      id: 6, roman: 'VI', name: 'THE OUTER SPIRES', subtitle: 'THE HIDDEN ROAD',
      theme: 'exterior', style: 'stone',
      palette: {
        top: '#1b1f19', mid: '#444b3f', low: '#88907a', haze: '#c6cbb4',
        sun: '#e8e6c8', far: '#2a3027', near: '#12160f', accent: '#b9d2e8', ink: '#080a06'
      },
      tutorial: 'MOVING STONE, MOVING BLADES. MIND THE WIND.',
      intro: 'A crack in the keep. A road the guards forgot.'
    },
    7: {
      id: 7, roman: 'VII', name: 'THE TREE ABOVE CLOUDS', subtitle: 'THE END OF THE CLIMB',
      theme: 'tree', style: 'bark',
      palette: {
        top: '#071c28', mid: '#1b4a52', low: '#5f9a86', haze: '#bcd7b6',
        sun: '#ffe1a0', far: '#0f3038', near: '#07171d', accent: '#ffd07a', ink: '#030d12'
      },
      tutorial: 'NO NEW TRICKS. ONLY EVERYTHING YOU HAVE LEARNED.',
      intro: 'The tree grows out of the castle and keeps going.'
    },
    0: {
      id: 0, roman: 'PIT', name: 'THE SUNKEN DUNGEON', subtitle: 'THE GUARDS TAKE YOU DOWN',
      theme: 'dungeon', style: 'iron',
      palette: {
        top: '#04120e', mid: '#102a1c', low: '#3d6a4c', haze: '#82c8a6',
        sun: '#8fdcb0', far: '#0a1c14', near: '#040b08', accent: '#82c8ac', ink: '#010503'
      },
      tutorial: 'THE BLADES MAKE YOU HELPLESS UNTIL YOU LAND.',
      intro: 'No sky. No mercy. A ladder, somewhere above.'
    }
  };

  function stageMeta(id) {
    const d = STAGE_DEFS[id];
    return {
      id: d.id, roman: d.roman, name: d.name, subtitle: d.subtitle,
      theme: d.theme, style: d.style, palette: d.palette,
      tutorial: d.tutorial, intro: d.intro,
      platforms: [], moves: [], hazards: [],
      baseY: 0, topY: 0, start: null, top: null,
      xMin: 0, xMax: 0, jumpCount: 0
    };
  }

  function addPlatform(world, st, x, y, w, opts) {
    opts = opts || {};
    const p = {
      id: world.platforms.length,
      stage: st.id,
      x, y, w,
      h: opts.h || 24,
      style: opts.style || st.style,
      kind: opts.kind || 'normal',
      baseX: x, baseY: y,
      move: null,
      dx: 0, dy: 0,
      crumble: 0,
      crumbleState: 'idle',
      crumbleTimer: 0,
      respawnTimer: 0,
      decor: opts.decor || 'none',
      seed: opts.seed === undefined ? world.rng.f() : opts.seed,
      oneWay: opts.oneWay !== false,
      support: opts.support || 0
    };
    world.platforms.push(p);
    st.platforms.push(p);
    return p;
  }

  /* ---------------------------------------------------------------- layouts */

  function fits(x, w, center, half) {
    return x >= center - half && x + w <= center + half;
  }

  function layoutBasic(rng, dir) {
    return {
      target: { gap: rng.r(60, 122), rise: rng.r(0, 54), w: rng.r(95, 180) }
    };
  }

  /* Reach budget. Measured in-game: a running single jump covers ~166px of
     centre travel at level height, double ~267px, dash+double ~387px. A player
     may take off with their toes on the lip and land with their heels on the
     far lip, which buys back ~22px. We keep a further ~20px safety margin, so
     each layout's gap is capped against the landing height. */
  const REACH_LEVEL = { double: 267, dash: 387 };
  const EDGE_BONUS = 22;
  const SAFETY = 20;
  const gapCap = (reach, rise) =>
    reach + EDGE_BONUS - SAFETY - Math.max(0, rise) * 0.46;

  /* Every area after Act I opens up the spacing: no consecutive platforms are
     closer than this horizontally. The layouts keep their upper bounds so the
     jump-reach caps above still hold. */
  const MIN_GAP_AFTER_I = 100;

  function layoutDouble(rng, dir) {
    if (rng.chance(0.62)) {
      const rise = rng.r(-8, 46);
      // Floor of 220px keeps the jump out of single-jump range (~188px max).
      const maxGap = Math.max(228, gapCap(REACH_LEVEL.double, rise));
      return { target: { gap: rng.r(220, maxGap), rise, w: rng.r(100, 165) } };
    }
    return { target: { gap: rng.r(58, 110), rise: rng.r(118, 162), w: rng.r(100, 158) } };
  }

  function layoutDash(rng, dir) {
    const rise = rng.r(-18, 38);
    const maxGap = Math.max(352, gapCap(REACH_LEVEL.dash, rise));
    return { target: { gap: rng.r(338, maxGap), rise, w: rng.r(108, 190) } };
  }

  function layoutHigh(rng, dir, withDash) {
    // A dash pad gap must exceed double-jump range (~289px with edge bonus).
    const padGap = withDash ? rng.r(315, 355) : rng.r(62, 120);
    const padDrop = rng.r(42, 66);
    const padW = rng.r(124, 164);
    const targetGap = rng.r(54, 112);
    // Peak usable high jump is ~309px; keep a healthy timing margin.
    const targetRise = rng.r(236, 278);
    const targetW = rng.r(110, 168);
    return {
      pad: { gap: padGap, rise: -padDrop, w: padW },
      target: { gap: targetGap, rise: targetRise, w: targetW, fromPad: true }
    };
  }

  function layoutDoubleHigh(rng, dir, withDash) {
    const padGap = withDash ? rng.r(325, 366) : rng.r(215, 252);
    const padDrop = rng.r(38, 60);
    const targetGap = rng.r(52, 104);
    const targetRise = rng.r(236, 278);
    return {
      pad: { gap: padGap, rise: -padDrop, w: rng.r(124, 164) },
      target: { gap: targetGap, rise: targetRise, w: rng.r(110, 160), fromPad: true }
    };
  }

  function layoutDashDouble(rng, dir) {
    const rise = rng.r(6, 44);
    const maxGap = Math.max(352, gapCap(REACH_LEVEL.dash, rise));
    return { target: { gap: rng.r(336, maxGap), rise, w: rng.r(110, 182) } };
  }

  function makeLayout(type, rng, dir, minGap) {
    let layout;
    switch (type) {
      case 'basic': layout = layoutBasic(rng, dir); break;
      case 'double': layout = layoutDouble(rng, dir); break;
      case 'dash': layout = layoutDash(rng, dir); break;
      case 'high': layout = layoutHigh(rng, dir, false); break;
      case 'dh': layout = layoutHigh(rng, dir, true); break;
      case 'doublehigh': layout = layoutDoubleHigh(rng, dir, false); break;
      case 'triple': layout = layoutDoubleHigh(rng, dir, true); break;
      case 'db': layout = layoutDashDouble(rng, dir); break;
      default: layout = layoutBasic(rng, dir); break;
    }
    if (minGap) {
      if (layout.pad) layout.pad.gap = Math.max(layout.pad.gap, minGap);
      if (layout.target) layout.target.gap = Math.max(layout.target.gap, minGap);
    }
    return layout;
  }

  function placeSpec(cur, spec, dir) {
    const x = dir > 0 ? cur.x + cur.w + spec.gap : cur.x - spec.gap - spec.w;
    return { x, y: cur.y - spec.rise, w: spec.w };
  }

  /* ---------------------------------------------------------- overlap guard */
  /* No two platforms may share the same space: a stacked pair hides the lower
     ledge and makes the landing surface ambiguous. Every new platform is
     compared with the platforms authored before it and moved to the nearest
     free vertical slot, so horizontal spacing (and therefore the reach windows
     above) stays exactly as designed. Acts I, VI, and the dungeon widen their
     opening ledges to span the world after authoring, so those ledges are
     measured at their final width here. */
  const FULL_WIDTH_STARTS = [0, 1, 6];
  const FLOOR_TOP = 400 - BOUNDS_FLOOR_H;

  function authoringRect(p) {
    if (p.kind === 'start' && FULL_WIDTH_STARTS.indexOf(p.stage) >= 0) {
      return { x: BOUND_X_MIN, y: p.y, w: BOUND_X_MAX - BOUND_X_MIN, h: p.h };
    }
    return p;
  }

  function resolvePlatformOverlap(world, p) {
    const CLEARANCE = 0.5;
    const bands = [];
    for (const q of world.platforms) {
      if (q.id >= p.id) break;
      const r = authoringRect(q);
      if (p.x + p.w <= r.x || p.x >= r.x + r.w) continue;
      // p.y may not sit in this interval, or p would touch q.
      bands.push([r.y - p.h - CLEARANCE, r.y + r.h + CLEARANCE]);
    }
    // The bottom floor is added after authoring; keep every ledge above it too.
    bands.push([FLOOR_TOP - p.h - CLEARANCE, FLOOR_TOP + BOUNDS_FLOOR_H + CLEARANCE]);

    bands.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const b of bands) {
      const last = merged[merged.length - 1];
      if (last && b[0] <= last[1]) last[1] = Math.max(last[1], b[1]);
      else merged.push([b[0], b[1]]);
    }
    for (const span of merged) {
      if (p.y > span[0] && p.y < span[1]) {
        p.y = (p.y - span[0] <= span[1] - p.y) ? span[0] : span[1];
        break;
      }
    }
    p.baseY = p.y;
  }

  function clearanceFor(stage) {
    return stage === 1 || stage === 2 ? 10 : 20;
  }

  /* Move p to the closest vertical slot clear of every other platform. */
  function placeAtClearSlot(world, p) {
    const gap = clearanceFor(p.stage);
    const bands = [];
    for (const q of world.platforms) {
      if (q === p) continue;
      const need = Math.max(gap, clearanceFor(q.stage));
      const dx = Math.max(0, q.x - (p.x + p.w), p.x - (q.x + q.w));
      if (dx >= need) continue;
      // p.y may not sit in this interval, or the pair would be too close.
      bands.push([q.y - p.h - need, q.y + q.h + need]);
    }
    // The bottom floor is added after authoring; keep every ledge above it too.
    bands.push([FLOOR_TOP - p.h - gap, FLOOR_TOP + BOUNDS_FLOOR_H + gap]);

    bands.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const b of bands) {
      const last = merged[merged.length - 1];
      if (last && b[0] <= last[1]) last[1] = Math.max(last[1], b[1]);
      else merged.push([b[0], b[1]]);
    }
    const original = p.y;
    for (const span of merged) {
      if (p.y > span[0] && p.y < span[1]) {
        p.y = (p.y - span[0] <= span[1] - p.y) ? span[0] : span[1];
        break;
      }
    }
    if (p.y === original) return false;
    p.baseY = p.y;
    return true;
  }

  /* A later stage's start ledge can pass close to an older ledge (Act VI's
     full-width start runs under Act V). Starts stay where they were authored,
     so their neighbours are nudged instead. */
  function resolveLayoutSpacing(world) {
    const anchors = new Set(world.stages.map(st => st.start));
    for (let pass = 0; pass < 12; pass++) {
      let moved = 0;
      for (const p of world.platforms) {
        if (anchors.has(p)) continue;
        if (placeAtClearSlot(world, p)) moved++;
      }
      if (!moved) break;
    }
  }

  function tryMove(world, st, cur, type, dir, rng, center, half, minGap) {
    const layout = makeLayout(type, rng, dir, minGap);
    const dirs = [dir, -dir];
    for (let k = 0; k < dirs.length; k++) {
      const d = dirs[k];
      let ok = true;
      let pad = null;
      if (layout.pad) {
        pad = placeSpec(cur, layout.pad, d);
        if (!fits(pad.x, pad.w, center, half)) { ok = false; }
      }
      if (ok) {
        const base = pad || cur;
        const target = placeSpec(base, layout.target, d);
        if (!fits(target.x, target.w, center, half)) ok = false;
        if (ok) return { dir: d, pad, target, type };
      }
    }
    // Last resort: shrink the move toward the centre.
    const d = cur.x + cur.w / 2 > center ? -1 : 1;
    const layout2 = makeLayout('basic', rng, d, minGap);
    return { dir: d, pad: null, target: placeSpec(cur, layout2.target, d), type: 'basic' };
  }

  function buildChain(world, st, startSpec, plan, rng, center, half, minGap) {
    const start = addPlatform(world, st, startSpec.x, startSpec.y, startSpec.w, {
      style: st.style, kind: 'start', h: startSpec.h || 28, decor: startSpec.decor || 'none'
    });
    resolvePlatformOverlap(world, start);
    st.start = start;
    // The spawn remains at the middle of the authored opening ledge even when
    // that ledge is later widened to span the whole world.
    start.spawnX = start.x + start.w / 2;
    let cur = start;
    let dir = rng.chance(0.5) ? 1 : -1;
    st.moves = [];

    for (let i = 0; i < plan.length; i++) {
      const type = plan[i];
      const mv = tryMove(world, st, cur, type, dir, rng, center, half, minGap);
      dir = mv.dir;
      let padPlat = null;
      if (mv.pad) {
        padPlat = addPlatform(world, st, mv.pad.x, mv.pad.y, mv.pad.w, {
          style: st.style, kind: 'pad', h: 22, decor: 'rune'
        });
        resolvePlatformOverlap(world, padPlat);
      }
      // Keep the target's designed rise measured from the pad's actual slot.
      const targetY = mv.target.y + (padPlat ? padPlat.y - mv.pad.y : 0);
      const target = addPlatform(world, st, mv.target.x, targetY, mv.target.w, {
        style: st.style, kind: 'normal', h: 24, decor: 'none'
      });
      resolvePlatformOverlap(world, target);
      st.moves.push({
        i, from: cur, to: target, pad: padPlat, type: mv.type,
        precision: 0, window: 0
      });
      cur = target;
    }
    st.top = cur;
    st.jumpCount = st.moves.length;
    st.baseY = start.y;
    st.topY = cur.y;
    return cur;
  }

  function shuffleKeepFirst(rng, arr, keep) {
    const head = arr.slice(0, keep);
    const tail = rng.shuffle(arr.slice(keep));
    return head.concat(tail);
  }

  /* Keep a chain's whole authoring band between the world walls. Without this,
     a wider minimum gap can walk an authoring window far enough sideways that
     its last platforms sit outside the playable bounds. */
  function fitCenter(center, half) {
    const lo = BOUND_X_MIN + half;
    const hi = BOUND_X_MAX - half;
    if (lo > hi) return 0;
    return Math.max(lo, Math.min(hi, center));
  }

  function planBasic(n) { const a = []; for (let i = 0; i < n; i++) a.push('basic'); return a; }

  function planFor(id, rng) {
    let plan;
    if (id === 1) return planBasic(12);
    if (id === 2) {
      plan = ['basic', 'basic'];
      for (let i = 0; i < 15; i++) plan.push('double');
      for (let i = 0; i < 3; i++) plan.push('basic');
      return shuffleKeepFirst(rng, plan, 2);
    }
    if (id === 3) {
      plan = ['basic'];
      for (let i = 0; i < 21; i++) plan.push('dash');
      for (let i = 0; i < 4; i++) plan.push('double');
      for (let i = 0; i < 2; i++) plan.push('basic');
      return shuffleKeepFirst(rng, plan, 1);
    }
    if (id === 4) {
      plan = ['basic', 'double'];
      for (let i = 0; i < 27; i++) plan.push('high');
      for (let i = 0; i < 5; i++) plan.push('double');
      for (let i = 0; i < 2; i++) plan.push('basic');
      return shuffleKeepFirst(rng, plan, 2);
    }
    if (id === 5) {
      plan = [];
      const types = ['db', 'db', 'dh', 'dh', 'dh', 'triple', 'triple', 'doublehigh'];
      for (let i = 0; i < 46; i++) plan.push(types[i % types.length]);
      return shuffleKeepFirst(rng, plan, 2);
    }
    if (id === 0) {
      plan = [];
      for (let i = 0; i < 80; i++) {
        const pool = ['db', 'db', 'dh', 'triple', 'doublehigh', 'dh'];
        plan.push(pool[i % pool.length]);
      }
      for (let i = 0; i < 27; i++) {
        plan.push(i % 3 === 0 ? 'dash' : (i % 3 === 1 ? 'double' : 'high'));
      }
      return shuffleKeepFirst(rng, plan, 2);
    }
    if (id === 6) {
      plan = [];
      const pool = ['basic', 'double', 'double', 'dash', 'dash', 'high', 'high', 'db', 'dh', 'doublehigh'];
      for (let i = 0; i < 50; i++) plan.push(pool[i % pool.length]);
      return shuffleKeepFirst(rng, plan, 2);
    }
    if (id === 7) {
      plan = [];
      const pool = ['basic', 'double', 'double', 'dash', 'dash', 'high', 'high', 'db', 'dh', 'triple', 'doublehigh'];
      for (let i = 0; i < 88; i++) plan.push(pool[i % pool.length]);
      return shuffleKeepFirst(rng, plan, 2);
    }
    return planBasic(12);
  }

  /* -------------------------------------------------------------- precision */

  /* Buckets may ask for a forgiving window, but never above the ceiling. The
     clamp in assignPrecision is a second guard against accidental 45+ windows. */
  function precisionBucket(count, min, max) {
    return { count, min, max: Math.min(MAX_JUMP_MARGIN_FRAMES, max) };
  }

  function assignPrecision(st, rng, buckets) {
    const candidates = st.moves.filter(m =>
      m.i > 1 && !m.from.crumble && m.from.kind !== 'pad' && !m.from.move
    );
    rng.shuffle(candidates);
    let c = 0;
    for (const b of buckets) {
      for (let i = 0; i < b.count; i++) {
        if (c >= candidates.length) break;
        const m = candidates[c++];
        const window = Math.min(MAX_JUMP_MARGIN_FRAMES, rng.i(b.min, b.max));
        m.precision = window;
        m.window = window;
        m.from.crumble = window;
        m.from.decor = 'crack';
      }
    }
  }

  /* ---------------------------------------------------------------- hazards */

  function addHazard(world, st, move, progress, strength, rng) {
    const a = move.from, b = move.to;
    const cx = ((a.x + a.w / 2) + (b.x + b.w / 2)) / 2;
    const cy = ((a.y) + (b.y)) / 2 - 46;
    const type = rng.pick(['blade', 'orb', 'pendulum', 'saw']);
    const speed = (0.014 + rng.r(0, 0.016)) * strength;
    let h;
    if (type === 'blade') {
      const amp = rng.r(90, 165);
      h = {
        type, stage: st.id, baseX: cx, baseY: cy, amp,
        axis: 'x', speed: speed * 2.4, phase: rng.r(0, TAU),
        r: rng.r(15, 21), spin: rng.r(0.06, 0.12) * (rng.chance(0.5) ? 1 : -1)
      };
    } else if (type === 'orb') {
      h = {
        type, stage: st.id, baseX: cx, baseY: cy, amp: rng.r(45, 100),
        axis: 'y', speed: speed * 1.8, phase: rng.r(0, TAU),
        r: rng.r(13, 18), spin: 0
      };
    } else if (type === 'pendulum') {
      h = {
        type, stage: st.id, baseX: cx, baseY: cy - 90, amp: rng.r(80, 150),
        axis: 'swing', speed: speed * 1.9, phase: rng.r(0, TAU),
        r: rng.r(15, 20), spin: 0
      };
    } else {
      h = {
        type, stage: st.id, baseX: cx, baseY: cy, amp: rng.r(34, 62),
        axis: 'circle', speed: speed * 2.2, phase: rng.r(0, TAU),
        r: rng.r(14, 19), spin: rng.r(0.07, 0.13)
      };
    }
    h.speed = Math.min(h.speed, MAX_HAZARD_SPEED);
    if (h.spin) {
      h.spin = Math.sign(h.spin) * Math.min(Math.abs(h.spin), MAX_HAZARD_SPEED);
    }
    h.strength = strength;
    h.progress = progress;
    st.hazards.push(h);
    world.hazards.push(h);
  }

  function addDungeonHazards(world, st, rng) {
    const n = st.moves.length;
    for (let i = 3; i < n; i++) {
      const p = (i - 3) / Math.max(1, n - 4);
      const chance = 0.46 + 0.54 * p;
      if (!rng.chance(chance)) continue;
      addHazard(world, st, st.moves[i], p, 0.85 + 1.85 * p, rng);
      if (p > 0.55 && rng.chance(0.34)) {
        addHazard(world, st, st.moves[i], p, 0.85 + 1.85 * p, rng);
      }
    }
  }

  function addSpireHazards(world, st, rng) {
    const n = st.moves.length;
    for (let i = 4; i < n; i++) {
      if (rng.chance(0.46)) addHazard(world, st, st.moves[i], 0.5, 1.05, rng);
    }
  }

  function addTreeHazards(world, st, rng) {
    const n = st.moves.length;
    for (let i = 5; i < n; i += 2) {
      if (!rng.chance(0.34)) continue;
      const progress = i / Math.max(1, n - 1);
      addHazard(world, st, st.moves[i], progress, 1.15, rng);
    }
  }

  function addMovingPlatforms(world, st, rng) {
    const count = Math.max(1, Math.round(st.platforms.length * 0.10));
    const candidates = st.platforms.filter(p =>
      p.kind !== 'start' && p.kind !== 'pad' && p !== st.top && !p.crumble
    );
    rng.shuffle(candidates);
    let placed = 0;
    for (const p of candidates) {
      if (placed >= count) break;
      const axis = rng.chance(0.58) ? 'y' : 'x';
      p.move = {
        axis,
        amp: axis === 'y' ? rng.r(26, 58) : rng.r(30, 64),
        speed: rng.r(0.009, 0.019),
        phase: rng.r(0, TAU)
      };
      p.decor = 'moving';
      placed++;
    }
    return placed;
  }

  /* ---------------------------------------------------------------- triggers */

  function addTrigger(world, type, x, y, w, h, opts) {
    const t = Object.assign({
      type, x, y, w, h, active: true, inside: false, cooldown: 0
    }, opts || {});
    world.triggers.push(t);
    return t;
  }

  function addProp(world, type, x, y, w, h, opts) {
    const p = Object.assign({ type, x, y, w, h, seed: world.rng.f() }, opts || {});
    world.props.push(p);
    return p;
  }

  /* A moving platform is checked across its full travel, not just at rest. If
     its sweep would pass through a neighbouring ledge, it switches to the
     other axis when that path is clear. */
  function resolveMovingSweeps(world) {
    function sweepHits(p, axis, amp) {
      const x0 = p.baseX - (axis === 'x' ? amp : 0);
      const x1 = p.baseX + p.w + (axis === 'x' ? amp : 0);
      const y0 = p.baseY - (axis === 'y' ? amp : 0);
      const y1 = p.baseY + p.h + (axis === 'y' ? amp : 0);
      for (const q of world.platforms) {
        if (q === p) continue;
        if (x0 < q.baseX + q.w && q.baseX < x1 &&
            y0 < q.baseY + q.h && q.baseY < y1) return true;
      }
      return false;
    }
    for (const p of world.platforms) {
      const m = p.move;
      if (!m || !sweepHits(p, m.axis, m.amp)) continue;
      const alt = m.axis === 'y' ? 'x' : 'y';
      if (!sweepHits(p, alt, m.amp)) m.axis = alt;
    }
  }

  /* --------------------------------------------------------- proximity pairs */
  /* Check every platform against every other platform at their closest points.
     Moving platforms use their whole travel envelope, so the check is against
     the nearest they can ever get. Nothing is deleted: each close pair is
     tagged with a shared number and opposite red/yellow roles. */
  function proximityRect(p) {
    const m = p.move;
    const ax = m && m.axis === 'x' ? m.amp : 0;
    const ay = m && m.axis === 'y' ? m.amp : 0;
    return {
      x: p.baseX - ax, y: p.baseY - ay,
      w: p.w + ax * 2, h: p.h + ay * 2
    };
  }

  function rectDistance(a, b) {
    const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
    const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
    return Math.sqrt(dx * dx + dy * dy);
  }

  function tagPair(p, id, role) {
    if (!p.pairRefs) p.pairRefs = [];
    p.pairRefs.push({ id, role });
  }

  function markClosePlatformPairs(world) {
    const pairs = [];
    // Rebuilding drops stale badges from a previous pass after edits/deletions.
    for (const p of world.platforms) p.pairRefs = [];
    world.proximityPairs = [];
    const rects = world.platforms.map(proximityRect);
    for (let i = 0; i < world.platforms.length; i++) {
      for (let j = i + 1; j < world.platforms.length; j++) {
        const distance = rectDistance(rects[i], rects[j]);
        if (distance >= PROXIMITY_DISTANCE) continue;
        const pair = {
          id: pairs.length + 1,
          a: world.platforms[i],
          b: world.platforms[j],
          distance
        };
        pairs.push(pair);
        tagPair(pair.a, pair.id, 'red');
        tagPair(pair.b, pair.id, 'yellow');
      }
    }
    world.proximityPairs = pairs;
  }

  /* Badges are only an editing aid. Once every requested ledge has been found
     and changed, drop all pair data and give every platform a simple, stable
     sequential number for the F3 overlay. */
  function clearBadges(world) {
    for (const p of world.platforms) p.pairRefs = [];
    world.proximityPairs = [];
  }

  function assignDebugNumbers(world) {
    world.platforms.forEach((p, i) => { p.debugNumber = i + 1; });
  }

  /* Requested badge-based edits. Badges are computed once to find the exact
     ledges, then the geometry is changed and badges are rebuilt. */
  function findBadged(world, color, label) {
    return world.platforms.find(p =>
      p.pairRefs && p.pairRefs.length &&
      p.pairRefs[0].role === color &&
      p.pairRefs.map(r => r.id).join(',') === label
    );
  }

  function findBadgedInStage(world, stage, color, label) {
    return world.platforms.find(p =>
      p.stage === stage &&
      p.pairRefs && p.pairRefs.length &&
      p.pairRefs[0].role === color &&
      p.pairRefs.map(r => r.id).join(',') === label
    );
  }

  function removePlatform(world, p) {
    if (!p) return;
    let i = world.platforms.indexOf(p);
    if (i >= 0) world.platforms.splice(i, 1);
    const st = world.byId[p.stage];
    if (st) {
      i = st.platforms.indexOf(p);
      if (i >= 0) st.platforms.splice(i, 1);
    }
  }

  /* Exchange two platform bodies while leaving each left edge and top edge
     anchored where it was. Used by the current F3-numbered edit requests. */
  function swapPlatformBodies(a, b) {
    if (!a || !b) return;
    const aw = a.w, ah = a.h;
    const aStyle = a.style, aDecor = a.decor;
    a.w = b.w; a.h = b.h; a.style = b.style; a.decor = b.decor;
    b.w = aw; b.h = ah; b.style = aStyle; b.decor = aDecor;
  }

  function applyBadgeEdits(world) {
    const deletions = [
      ['yellow', '2,7'], ['yellow', '8,9'], ['yellow', '16'],
      ['yellow', '15,16'], ['yellow', '14,18'], ['yellow', '13'],
      ['yellow', '17'], ['yellow', '19'], ['red', '20'],
      ['yellow', '21'], ['yellow', '22'], ['red', '23'],
      ['red', '24'], ['yellow', '26'], ['red', '27'], ['red', '28'],
      ['yellow', '29'], ['red', '30'], ['red', '31'], ['red', '32'],
      ['red', '33,34'], ['yellow', '11']
    ];
    for (const entry of deletions) removePlatform(world, findBadged(world, entry[0], entry[1]));

    const yellow10 = findBadged(world, 'yellow', '10');
    if (yellow10) {
      yellow10.baseX -= 60;
      yellow10.x = yellow10.baseX;
      yellow10.w *= 0.8;
    }

    const red12 = findBadged(world, 'red', '12');
    if (red12) {
      red12.baseY += 60;
      red12.y = red12.baseY;
    }

    const red11 = findBadged(world, 'red', '11');
    if (red11) {
      red11.w *= 1.5;
      red11.h = 32;
    }

    const red25 = findBadged(world, 'red', '25');
    if (red25) {
      red25.baseY += 40;
      red25.y = red25.baseY;
      red25.w *= 0.7;
    }

    // Dungeon, outer spires, and tree deletions. These labels come from the
    // same first badge pass, so stage scoping keeps them on their own ledges.
    const lateDeletions = {
      0: [
        ['yellow', '39,60'], ['yellow', '37,40'], ['yellow', '38'],
        ['yellow', '42'], ['yellow', '43'], ['red', '44'],
        ['yellow', '45'], ['yellow', '47'], ['red', '46'],
        ['red', '48'], ['red', '49'], ['yellow', '50'],
        ['red', '51'], ['red', '52'], ['yellow', '53'],
        ['red', '54'], ['red', '55'], ['red', '56'],
        ['yellow', '57'], ['red', '58'], ['red', '59']
      ],
      6: [
        ['yellow', '63,64'], ['red', '64'], ['yellow', '61'],
        ['yellow', '62'], ['yellow', '65'], ['yellow', '66'],
        ['yellow', '67'], ['red', '68'], ['yellow', '69'],
        ['red', '70'], ['yellow', '71,73'], ['red', '71,72'],
        ['red', '74']
      ],
      7: [
        ['red', '75'], ['red', '76'], ['yellow', '77'],
        ['red', '78'], ['yellow', '79'], ['red', '80'],
        ['yellow', '81'], ['red', '82'], ['yellow', '83'],
        ['red', '84'], ['yellow', '85'], ['red', '86'],
        ['red', '87'], ['red', '88'], ['red', '90'],
        ['yellow', '89'], ['red', '91']
      ]
    };
    for (const stage of [0, 6, 7]) {
      for (const entry of lateDeletions[stage]) {
        removePlatform(world, findBadgedInStage(world, stage, entry[0], entry[1]));
      }
    }

    // Final tutorial request: the currently badged "yellow 2" ledge in Act I.
    removePlatform(world, world.platforms.find(p => p.id === 13));

    // F3-numbered edits from the latest pass. The numbers map to these stable
    // ids, so deleting the first three does not renumber the later targets.
    for (const id of [40, 54, 57]) {
      removePlatform(world, world.platforms.find(p => p.id === id));
    }

    const platform42 = world.platforms.find(p => p.id === 50);
    if (platform42) {
      platform42.baseX += 30;
      platform42.x = platform42.baseX;
    }

    // Swap the two platform bodies but keep each left edge (and top edge) in
    // place. Kind stays with the object, so the Act IV start remains a start.
    const platform51 = world.platforms.find(p => p.id === 64);
    const platform54 = world.platforms.find(p => p.id === 67);
    swapPlatformBodies(platform51, platform54);
    const act4 = world.byId[4];
    if (act4 && act4.start) {
      act4.start.spawnX = act4.start.baseX + act4.start.w / 2;
    }
  }

  /* F3-numbered edits from the latest pass. The numbers are read from the
     current sequential overlay before any deletion, so removing one ledge does
     not renumber the rest of the list. The cracked hidden-branch ledge is moved
     to the requested height and just to the right of the requested ledge. */
  function applyNumberedEdits(world) {
    const doomedNumbers = [
      2, 5, 13, 21, 25, 28, 38, 43, 55, 57, 91,
      348, 195, 197, 196, 198, 227, 232, 235, 306, 412,
      350, 362, 374, 377, 406, 411, 416, 428, 439,
      473, 474, 505, 512, 506
    ];
    const doomed = doomedNumbers
      .map(n => world.platforms[n - 1])
      .filter(Boolean);

    const branch = world.platforms.find(p => p.kind === 'branch');
    const targetHeight = world.platforms.find(p => p.debugNumber === 176);
    const rightOf = world.platforms.find(p => p.debugNumber === 177);
    if (branch && targetHeight && rightOf) {
      const newX = rightOf.baseX + rightOf.w + 12;
      const dx = newX - branch.baseX;
      const dy = targetHeight.baseY - branch.baseY;
      branch.baseX = newX;
      branch.x = newX;
      branch.baseY = targetHeight.baseY;
      branch.y = targetHeight.baseY;
      for (const prop of world.props) {
        const onBranch = prop.type === 'passage' ||
          (prop.type === 'signpost' && prop.text === 'A CRACK') ||
          (prop.type === 'npc' && prop.name === 'Scout');
        if (onBranch) {
          prop.x += dx;
          prop.y += dy;
        }
      }
      for (const trigger of world.triggers) {
        if (trigger.type === 'passage') {
          trigger.x += dx;
          trigger.y += dy;
        }
      }
    }

    for (const p of doomed) removePlatform(world, p);

    // Latest F3-numbered pass: drop ledges 37 and 39, and nudge ledge 38
    // slightly to the right. The F3 numbers map to these stable ids, so the
    // later deletions do not renumber the nudge target.
    const nudge38 = world.platforms.find(p => p.id === 51);
    if (nudge38) {
      nudge38.baseX += 30;
      nudge38.x = nudge38.baseX;
    }
    for (const id of [50, 52]) {
      removePlatform(world, world.platforms.find(p => p.id === id));
    }

    assignDebugNumbers(world);
  }

  /* Act I, the dungeon, and Act VI open on one unbroken platform that reaches
     both world walls. The other areas keep their compact authored ledges. The
     expansion happens after the chain is built so the spawn point, first jump,
     and hazard anchors keep their original coordinates. */
  function expandStartPlatforms(world) {
    const fullWidth = new Set([0, 1, 6]);
    for (const st of world.stages) {
      if (!fullWidth.has(st.id)) continue;
      const s = st.start;
      s.baseX = BOUND_X_MIN;
      s.x = BOUND_X_MIN;
      s.w = BOUND_X_MAX - BOUND_X_MIN;
      s.decorX = s.spawnX;
      s.fullWidth = true;
    }
  }

  /* ------------------------------------------------------------------ build */

  function build(seed) {
    const rng = makeRng(seed || 0x7a1e5eed);
    const world = {
      seed, rng, platforms: [], hazards: [], triggers: [], props: [], stages: [],
      byId: {}, mainStages: [], bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
      startPos: { x: 0, y: 0 },
      captured: false, finished: false
    };

    const main = [];
    let previousTop = null;

    for (let id = 1; id <= 5; id++) {
      const st = stageMeta(id);
      world.stages.push(st);
      world.byId[id] = st;
      if (id > 1) {
        // A short, always-reachable doorway between acts.
        const y = previousTop.y - 72;
        const x = previousTop.x + previousTop.w / 2 - 170;
        const startSpec = { x, y, w: 340, decor: 'gate' };
        const plan = planFor(id, rng);
        buildChain(world, st, startSpec, plan, rng, fitCenter(0, 1080), 1080, MIN_GAP_AFTER_I);
        addProp(world, 'gate', x + 170, y - 12, 340, 12, { act: id });
      } else {
        const startSpec = { x: -190, y: 0, w: 380, decor: 'sign' };
        const plan = planFor(id, rng);
        buildChain(world, st, startSpec, plan, rng, fitCenter(0, 1080), 1080, 0);
        // A broad town floor so the first fall is a lesson, not a void.
        const townFloor = addPlatform(world, st, -620, 44, 1240, { style: 'wood', kind: 'ground', h: 40, decor: 'none' });
        resolvePlatformOverlap(world, townFloor);
        addProp(world, 'npc', st.start.spawnX + 120, st.start.y - 52, 34, 52, {
          name: 'Elder',
          text: "It's time for you to begin your journey young one. It will take you past this here market, over the roofs of the town, past the castle wall, through the grounds, up the spires, and into the canopy. It will not be an easy journey, but it will be worth it."
        });
      }

      if (id === 2) assignPrecision(st, rng, [precisionBucket(1, 20, 45)]);
      if (id === 3) assignPrecision(st, rng, [precisionBucket(3, 16, 45)]);
      if (id === 4) assignPrecision(st, rng, [precisionBucket(4, 16, 45)]);
      if (id === 5) {
        assignPrecision(st, rng, [
          precisionBucket(5, 17, 45),
          precisionBucket(1, 8, 13)
        ]);
      }

      main.push(st);
      previousTop = st.top;
    }

    world.mainStages = main;

    // Level 5 — capture gate at the summit.
    const s5 = world.byId[5];
    addTrigger(world, 'capture', s5.top.x + s5.top.w / 2 - 46, s5.top.y - 150, 92, 150);
    addProp(world, 'captureGate', s5.top.x + s5.top.w / 2 - 90, s5.top.y - 190, 180, 190);

    // Level 5 — hidden passage at roughly three quarters height.
    const passageIndex = Math.floor(s5.moves.length * 0.75);
    const pm = s5.moves[passageIndex];
    const branchBase = pm.from;
    const bx = branchBase.x + branchBase.w + 86;
    const by = branchBase.y - 26;
    const branch = addPlatform(world, s5, bx, by, 300, {
      style: 'marble', kind: 'branch', h: 24, decor: 'crack'
    });
    resolvePlatformOverlap(world, branch);
    const branchY = branch.y;
    addProp(world, 'passage', bx + 214, branchY - 214, 76, 214);
    addProp(world, 'signpost', bx + 30, branchY - 68, 84, 46, { text: 'A CRACK' });
    addProp(world, 'npc', bx + 128, branchY - 52, 34, 52, {
      name: 'Scout',
      text: "Through here, quickly! Before the guards see you!"
    });
    addTrigger(world, 'passage', bx + 218, branchY - 196, 70, 190);

    // ------------------------------------------------------------- dungeon
    const dg = stageMeta(0);
    world.stages.push(dg);
    world.byId[0] = dg;
    const dgStart = { x: -2580, y: 210, w: 380, decor: 'sign' };
    buildChain(world, dg, dgStart, planFor(0, rng), rng, fitCenter(-2400, 840), 840, MIN_GAP_AFTER_I);
    const dgFloor = addPlatform(world, dg, -2940, 254, 1120, { style: 'iron', kind: 'ground', h: 44 });
    resolvePlatformOverlap(world, dgFloor);
    addDungeonHazards(world, dg, rng);
    addProp(world, 'npc', dg.start.spawnX - 150, dg.start.y - 52, 34, 52, {
      name: 'Prisoner',
      text: "They got you too, huh. There's a ladder up there somewhere that should take you back to the start, but it's a long way up."
    });
    addProp(world, 'ladder', dg.top.x + dg.top.w / 2 - 28, dg.top.y - 190, 56, 190);
    addTrigger(world, 'ladder', dg.top.x + dg.top.w / 2 - 60, dg.top.y - 150, 120, 150, { requireUp: true });

    // ------------------------------------------------------------ level six
    const l6 = stageMeta(6);
    world.stages.push(l6);
    world.byId[6] = l6;
    const passageY = branchY - 300;
    const l6Start = { x: 2120, y: passageY, w: 380, decor: 'sign' };
    buildChain(world, l6, l6Start, planFor(6, rng), rng, fitCenter(2580, 940), 940, MIN_GAP_AFTER_I);
    assignPrecision(l6, rng, [
      precisionBucket(25, 22, 45),
      precisionBucket(8, 12, 18)
    ]);
    addMovingPlatforms(world, l6, rng);
    addSpireHazards(world, l6, rng);
    const spireFloor = addPlatform(world, l6, 1900, passageY + 40, 1000, { style: 'stone', kind: 'ground', h: 44 });
    resolvePlatformOverlap(world, spireFloor);
    addProp(world, 'greatGate', l6.top.x + l6.top.w / 2 - 100, l6.top.y - 210, 200, 210);

    // ------------------------------------------------------------ level seven
    // The final two acts are one continuous climb. Act VII begins in the
    // doorway at the top of the spires, 72px above the last Act VI platform,
    // instead of behind a portal.
    const l7 = stageMeta(7);
    world.stages.push(l7);
    world.byId[7] = l7;
    const l7BaseY = l6.top.y - 72;
    const l7Start = { x: l6.top.x + l6.top.w / 2 - 190, y: l7BaseY, w: 380, decor: 'sign' };
    const l7Center = l6.top.x + l6.top.w / 2;
    buildChain(world, l7, l7Start, planFor(7, rng), rng, fitCenter(l7Center, 980), 980, MIN_GAP_AFTER_I);
    assignPrecision(l7, rng, [
      precisionBucket(44, 24, 45),
      precisionBucket(18, 15, 20),
      precisionBucket(4, 8, 12)
    ]);
    addProp(world, 'npc', l7.top.x + l7.top.w / 2 - 170, l7.top.y - 52, 34, 52, {
      name: 'Spirit',
      text: "You have made it, my child. Step to the alter and receive your destiny!"
    });
    addProp(world, 'altar', l7.top.x + l7.top.w / 2 - 80, l7.top.y - 120, 160, 120);
    addTrigger(world, 'finish', l7.top.x + l7.top.w / 2 - 70, l7.top.y - 130, 140, 130);

    // Acts I, VI, and the dungeon open on one full-width platform; all other
    // areas keep their compact ledges.
    expandStartPlatforms(world);
    resolveLayoutSpacing(world);
    resolveMovingSweeps(world);

    // -------------------------------------------------------------- metadata
    for (const st of world.stages) {
      let minX = Infinity, maxX = -Infinity;
      for (const p of st.platforms) {
        if (p.baseX < minX) minX = p.baseX;
        if (p.baseX + p.w > maxX) maxX = p.baseX + p.w;
      }
      st.xMin = minX; st.xMax = maxX;
    }

    const s1 = world.byId[1];
    world.startPos = { x: s1.start.spawnX, y: s1.start.y };
    world.bounds = {
      minX: BOUND_X_MIN, maxX: BOUND_X_MAX,
      minY: world.byId[7].topY - 400, maxY: 400
    };

    // A single solid floor across the bottom of the authored bounds. It is not
    // part of any stage's jump chain, so it stays out of the design ledger and
    // per-act platform counts.
    const floorTop = world.bounds.maxY - BOUNDS_FLOOR_H;
    world.boundsFloor = {
      id: world.platforms.length,
      stage: s1.id,
      x: world.bounds.minX, y: floorTop,
      w: world.bounds.maxX - world.bounds.minX, h: BOUNDS_FLOOR_H,
      style: 'stone', kind: 'ground',
      baseX: world.bounds.minX, baseY: floorTop,
      move: null, dx: 0, dy: 0,
      crumble: 0, crumbleState: 'idle', crumbleTimer: 0, respawnTimer: 0,
      decor: 'none', seed: 0.5, oneWay: true, support: 0,
      boundsFloor: true
    };
    world.platforms.push(world.boundsFloor);

    // Use the proximity badges once to locate the requested ledges, then throw
    // them away. No red/yellow pair colors or pair numbers remain; F3 instead
    // shows a neutral sequential number on every platform.
    markClosePlatformPairs(world);
    applyBadgeEdits(world);

    // Level VII gets its moving platforms and hazards after the badge-driven
    // deletions, so those edits still match their original pair labels.
    const finalStage = world.byId[7];
    addMovingPlatforms(world, finalStage, rng);
    addTreeHazards(world, finalStage, rng);
    resolveMovingSweeps(world);

    clearBadges(world);
    assignDebugNumbers(world);
    applyNumberedEdits(world);

    world.stats = collectStats(world);
    world.reset = function () { resetWorld(world); };
    resetWorld(world);
    return world;
  }

  function resetWorld(world) {
    for (const p of world.platforms) {
      p.x = p.baseX; p.y = p.baseY; p.dx = 0; p.dy = 0;
      p.crumbleState = 'idle';
      p.crumbleTimer = 0;
      p.respawnTimer = 0;
    }
    for (const t of world.triggers) {
      t.active = true; t.inside = false; t.cooldown = 0;
    }
    world.captured = false;
    world.finished = false;
  }

  function collectStats(world) {
    const stats = [];
    for (const st of world.stages) {
      const total = st.moves.length || 1;
      const byType = {};
      let precision = 0;
      let tight = 0;
      let maxMargin = 0;
      for (const m of st.moves) {
        byType[m.type] = (byType[m.type] || 0) + 1;
        if (m.precision) {
          precision++;
          maxMargin = Math.max(maxMargin, m.precision);
          if (m.precision <= 14) tight++;
        }
      }
      let moving = 0;
      for (const p of st.platforms) if (p.move) moving++;
      stats.push({
        id: st.id, name: st.name, jumps: st.moves.length,
        double: (byType.double || 0) + (byType.db || 0) + (byType.doublehigh || 0) + (byType.triple || 0),
        dash: (byType.dash || 0) + (byType.db || 0) + (byType.dh || 0) + (byType.doublehigh || 0) + (byType.triple || 0),
        high: (byType.high || 0) + (byType.dh || 0) + (byType.doublehigh || 0) + (byType.triple || 0),
        combos: (byType.db || 0) + (byType.dh || 0) + (byType.doublehigh || 0) + (byType.triple || 0),
        precision, precisionPct: precision / total,
        tight, maxMargin,
        moving, platformCount: st.platforms.length,
        hazards: st.hazards.length,
        byType
      });
    }
    return stats;
  }

  global.WorldGen = {
    build, STAGE_DEFS, makeRng,
    MAX_JUMP_MARGIN_FRAMES, PROXIMITY_DISTANCE, MAX_HAZARD_SPEED
  };
})(window);

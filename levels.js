/* Marble Loop — Original Palette, 25 Hand-Crafted Stages + Procedural Stages (26–100) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.OrbFoundryLevels = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const BALLS_PER_BLOCK = 9;
  const HOLES_PER_TRAY = 3;
  const NUM_COLUMNS = 4;
  const CONVEYOR_SLOTS = 20; // Authentic slot_count=20 recovered from com.marble.reward.sortgame config.txt!
  const MAX_LEVELS = 100;
  const CHAPTER_SIZE = 20;

  /**
   * Adaptive Difficulty Director (works ON TOP of each level's default difficulty!)
   * Tracks real playing habits and produces a bounded offset in [-0.25, +0.35].
   */
  function defaultPlayerProfile() {
    return {
      played: 0,
      wins: 0,
      losses: 0,
      winStreak: 0,
      lossStreak: 0,
      totalBoosters: 0,
      totalRevives: 0,
      avgBeltPeak: 0.45,
      avgCombo: 0,
      skillScore: 50,
      recentHistory: [], // last 8 stages' behavioral fingerprint (100% invisible!)
      enabled: true
    };
  }

  /** Predicts player's current habit archetype from past levels (strictly internal & invisible). */
  function predictPlayerPattern(rawProfile) {
    const p = Object.assign(defaultPlayerProfile(), rawProfile || {});
    const hist = Array.isArray(p.recentHistory) ? p.recentHistory : [];
    const n = hist.length;
    if (n === 0) {
      return { style: 'Steady', avgBoosters: 0, powerHeavy: false, fastRusher: false, rising: false, struggling: false };
    }
    const avgBoosters = hist.reduce((s, h) => s + (Number(h.boosters) || 0), 0) / n;
    const avgTap = hist.reduce((s, h) => s + (Number(h.avgTapSec) || 1.8), 0) / n;
    const avgPeak = hist.reduce((s, h) => s + (Number(h.peakBelt) || 0.5), 0) / n;
    const recentSlice = hist.slice(-3);
    const recentWinRate = recentSlice.filter((h) => h.won).length / recentSlice.length;
    const earlierSlice = hist.slice(0, Math.max(0, n - 3));
    const earlierWinRate = earlierSlice.length ? earlierSlice.filter((h) => h.won).length / earlierSlice.length : recentWinRate;

    const powerHeavy = avgBoosters >= 1.2;
    const fastRusher = avgTap <= 1.45 && avgPeak <= 0.72;
    const rising = recentWinRate >= 0.67 && recentWinRate >= earlierWinRate + 0.15;
    const struggling = recentWinRate <= 0.34 && avgPeak >= 0.80;

    let style = 'Steady';
    if (struggling) style = 'Struggling';
    else if (powerHeavy && recentWinRate >= 0.67) style = 'Power-Heavy';
    else if (fastRusher || rising) style = 'Fast-Rising';

    return { style, avgBoosters: Number(avgBoosters.toFixed(2)), powerHeavy, fastRusher, rising, struggling };
  }

  function computeAdaptiveProfile(rawProfile) {
    const p = Object.assign(defaultPlayerProfile(), rawProfile || {});
    if (!p.enabled) {
      return { offset: 0, tier: 'Default', pattern: 'Steady', speedMult: 1.0, shuffleDelta: 0, powerExtraIce: 0, score: 50, winRate: 0 };
    }
    const rawScore = p.skillScore;
    const numScore = (rawScore === null || rawScore === '' || typeof rawScore === 'boolean') ? NaN : Number(rawScore);
    const safeScore = Number.isFinite(numScore) ? Math.max(10, Math.min(98, numScore)) : 50;
    const safePlayed = Number.isFinite(Number(p.played)) && Number(p.played) >= 0 ? Math.floor(Number(p.played)) : 0;
    const safeWins = Number.isFinite(Number(p.wins)) && Number(p.wins) >= 0 ? Math.floor(Number(p.wins)) : 0;
    const winRate = safePlayed > 0 ? safeWins / safePlayed : 0.65;
    const pat = predictPlayerPattern(p);

    let offset = (safeScore - 50) / 145; // [-0.28 .. +0.33]
    if (p.winStreak >= 3) offset += Math.min(0.14, (p.winStreak - 2) * 0.045);
    if (p.lossStreak >= 2) offset -= Math.min(0.20, (p.lossStreak - 1) * 0.075);
    // Silent pattern adjustments from past stages!
    if (pat.powerHeavy && !pat.struggling) offset += Math.min(0.16, pat.avgBoosters * 0.05);
    if (pat.fastRusher) offset += 0.06;
    if (pat.rising) offset += 0.05;
    if (pat.struggling) offset -= 0.08;
    offset = Math.max(-0.25, Math.min(0.42, offset));

    let tier = 'Balanced';
    if (offset >= 0.22) tier = 'Master';
    else if (offset >= 0.10) tier = 'Sharp';
    else if (offset <= -0.10) tier = 'Assist';

    const speedMult = Number((1 + offset * 0.40).toFixed(3)); // ~0.90x .. 1.17x
    const shuffleDelta = offset >= 0.20 ? 2 : offset >= 0.08 ? 1 : offset <= -0.12 ? -1 : 0;
    const powerExtraIce = pat.powerHeavy && !pat.struggling ? Math.min(2, Math.floor(pat.avgBoosters)) : 0;

    return {
      offset: Number(offset.toFixed(2)),
      tier,
      pattern: pat.style,
      speedMult,
      shuffleDelta,
      powerExtraIce,
      score: Math.round(safeScore),
      winRate: Math.round(winRate * 100)
    };
  }

  function updatePlayerProfile(profile, outcome) {
    const d = defaultPlayerProfile();
    const p = Object.assign(d, profile || {});
    const safeNum = (v, fb, min = 0, max = Infinity) => {
      if (v === null || v === '' || typeof v === 'boolean') return fb;
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fb;
    };
    p.played = Math.floor(safeNum(p.played, 0, 0, 999999)) + 1;
    p.wins = Math.floor(safeNum(p.wins, 0, 0, 999999));
    p.losses = Math.floor(safeNum(p.losses, 0, 0, 999999));
    p.winStreak = Math.floor(safeNum(p.winStreak, 0, 0, 9999));
    p.lossStreak = Math.floor(safeNum(p.lossStreak, 0, 0, 9999));
    p.totalBoosters = Math.floor(safeNum(p.totalBoosters, 0, 0, 999999));
    p.totalRevives = Math.floor(safeNum(p.totalRevives, 0, 0, 999999));
    p.avgBeltPeak = safeNum(p.avgBeltPeak, 0.5, 0, 1);
    p.avgCombo = safeNum(p.avgCombo, 0, 0, 999);
    p.skillScore = safeNum(p.skillScore, 50, 10, 98);
    const peakRatio = Math.max(0, Math.min(1, outcome.peakBeltRatio || 0));
    const boosters = Math.max(0, Math.floor(outcome.boostersUsed || 0));
    const revives = Math.max(0, Math.floor(outcome.revivesUsed || 0));
    const combo = Math.max(0, Math.floor(outcome.maxCombo || 0));
    const avgTapSec = Number.isFinite(Number(outcome.avgTapInterval)) ? Number(outcome.avgTapInterval) : 1.8;

    p.avgBeltPeak = p.played === 1 ? peakRatio : p.avgBeltPeak * 0.7 + peakRatio * 0.3;
    p.avgCombo = p.played === 1 ? combo : p.avgCombo * 0.7 + combo * 0.3;
    p.totalBoosters += boosters;
    p.totalRevives += revives;

    const hist = Array.isArray(p.recentHistory) ? p.recentHistory.slice(-7) : [];
    hist.push({
      lvl: Number(outcome.levelNum) || 0,
      won: !!outcome.won,
      boosters,
      revives,
      peakBelt: Number(peakRatio.toFixed(2)),
      maxCombo: combo,
      avgTapSec: Number(Math.max(0.2, Math.min(10, avgTapSec)).toFixed(2))
    });
    p.recentHistory = hist;

    let delta = 0;
    if (outcome.won) {
      p.wins++;
      p.winStreak++;
      p.lossStreak = 0;
      delta += 5;
      // Using powers to win now nudges tension UP subtly (instead of dropping difficulty!)
      if (boosters > 0) delta += Math.min(5, boosters * 1.4);
      else if (revives === 0) delta += 3.5;
      if (revives > 0) delta -= Math.min(3, revives * 2);
      if (peakRatio < 0.65) delta += 2.5;
      if (combo >= 5) delta += 2;
      if (p.winStreak >= 3) delta += 1.5;
    } else {
      p.losses++;
      p.lossStreak++;
      p.winStreak = 0;
      delta -= 8;
      if (p.lossStreak >= 2) delta -= 3;
    }
    p.skillScore = Math.max(10, Math.min(98, p.skillScore + delta));
    return p;
  }

  // Vibrant Palette12 Candy-Jewel Marble Palette (clean, high-contrast, ZERO muddy tones or symbols!)
  const PALETTE = {
    R: { id: 'R', name: 'Ruby',      main: '#FF3B5C', hi: '#FF9EB0', shade: '#C41638', rim: '#870A24' },
    G: { id: 'G', name: 'Emerald',   main: '#1AD97E', hi: '#8CFFC5', shade: '#099652', rim: '#046134' },
    U: { id: 'U', name: 'Azure',     main: '#2485FF', hi: '#8FC4FF', shade: '#0A52C4', rim: '#063380' },
    Y: { id: 'Y', name: 'Sunburst',  main: '#FFD018', hi: '#FFF18A', shade: '#CE8C00', rim: '#8F5D00' },
    O: { id: 'O', name: 'Tangerine', main: '#FF7D24', hi: '#FFC48A', shade: '#C74F00', rim: '#873300' },
    P: { id: 'P', name: 'Violet',    main: '#9B3DFF', hi: '#D4A8FF', shade: '#6514C4', rim: '#400885' },
    T: { id: 'T', name: 'Aqua',      main: '#00D0E8', hi: '#91F3FF', shade: '#0087A3', rim: '#00566B' },
    K: { id: 'K', name: 'Obsidian',  main: '#4A5568', hi: '#8C9AB0', shade: '#242B36', rim: '#11161F' },
    I: { id: 'I', name: 'Berry',     main: '#FF4BB5', hi: '#FFA8DD', shade: '#C41480', rim: '#820A54' },
    B: { id: 'B', name: 'Caramel',   main: '#C46838', hi: '#F0A47A', shade: '#873D18', rim: '#54230B' },
    W: { id: 'W', name: 'Pearl',     main: '#F0F4FA', hi: '#FFFFFF', shade: '#B6C3D4', rim: '#7E8FA6' },
    L: { id: 'L', name: 'Lime',      main: '#8FE01E', hi: '#D3FF8A', shade: '#559600', rim: '#376300' }
  };

  const DIR_MAP = {
    '^': { dr: -1, dc: 0 },
    'v': { dr: 1, dc: 0 },
    '<': { dr: 0, dc: -1 },
    '>': { dr: 0, dc: 1 }
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Token syntax:
   *  "." -> empty
   *  "#" -> brass/ceramic barrier
   *  "R" -> marble crate (9 marbles)
   *  "R*" -> frosted 2-tap Ice Crate (tap once to shatter frost, tap again to burst!)
   *  "R?" -> mystery crate (color revealed when exposed)
   *  "R>" -> directional slide gate (^ v < >)
   *  "S:R,G,U" -> brass tube portal dispenser
   */
  function parseBoard(rowsSpec) {
    const rows = rowsSpec.length;
    let cols = 0;
    const grid = [];

    for (let r = 0; r < rows; r++) {
      const tokens = rowsSpec[r].trim().split(/\s+/);
      cols = Math.max(cols, tokens.length);
      const row = [];
      for (let c = 0; c < tokens.length; c++) {
        const tok = tokens[c];
        if (tok === '.') row.push(null);
        else if (tok === '#') row.push({ kind: 'wall' });
        else if (tok.startsWith('S:')) {
          const list = tok.slice(2).split(',').filter(Boolean);
          row.push({ kind: 'portal', queue: list.slice() });
        } else {
          const color = tok[0];
          const mod = tok.slice(1);
          let arrow = null;
          for (const ch of Object.keys(DIR_MAP)) {
            if (mod.includes(ch)) { arrow = ch; break; }
          }
          const mystery = mod.includes('?');
          const ice = mod.includes('*') ? 1 : 0;
          row.push({ kind: 'block', color, arrow, mystery, revealed: !mystery, ice });
        }
      }
      grid.push(row);
    }

    for (let r = 0; r < rows; r++) {
      while (grid[r].length < cols) grid[r].push(null);
    }
    return { rows, cols, grid };
  }

  function computeAirSet(grid, rows, cols) {
    const air = new Uint8Array(rows * cols);
    const queue = [];
    for (let c = 0; c < cols; c++) {
      if (grid[rows - 1][c] === null) {
        air[(rows - 1) * cols + c] = 1;
        queue.push(rows - 1, c);
      }
    }
    let head = 0;
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    while (head < queue.length) {
      const r = queue[head++];
      const c = queue[head++];
      for (let i = 0; i < 4; i++) {
        const nr = r + dirs[i][0];
        const nc = c + dirs[i][1];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const idx = nr * cols + nc;
        if (air[idx] || grid[nr][nc] !== null) continue;
        air[idx] = 1;
        queue.push(nr, nc);
      }
    }
    return air;
  }

  function isCellAir(air, rows, cols, r, c) {
    if (r === rows) return true;
    if (r < 0 || r >= rows || c < 0 || c >= cols) return false;
    return air[r * cols + c] === 1;
  }

  function isBlockExposed(grid, air, rows, cols, r, c) {
    const cell = grid[r][c];
    if (!cell || cell.kind !== 'block') return false;
    if (cell.arrow) {
      const d = DIR_MAP[cell.arrow];
      return isCellAir(air, rows, cols, r + d.dr, c + d.dc);
    }
    return (
      isCellAir(air, rows, cols, r + 1, c) ||
      isCellAir(air, rows, cols, r - 1, c) ||
      isCellAir(air, rows, cols, r, c - 1) ||
      isCellAir(air, rows, cols, r, c + 1)
    );
  }

  function buildVerifiedStage(spec, adaptiveProfile = null, retryCount = 0) {
    const parsed = parseBoard(spec.board);
    const { rows, cols } = parsed;

    // Smooth color curve for handcrafted Stages 10..25 (cap at 7..8 distinct colors like 26..100 for fair 20-slot belt play)
    if (spec.level >= 10 && spec.level <= 25) {
      const capColors = spec.level <= 15 ? 7 : 8;
      const freq = {};
      const addFreq = (c) => { if (c) freq[c] = (freq[c] || 0) + 1; };
      for (const row of parsed.grid) {
        for (const cell of row) {
          if (!cell) continue;
          if (cell.kind === 'block') addFreq(cell.color);
          else if (cell.kind === 'portal') cell.queue.forEach(addFreq);
        }
      }
      const ranked = Object.keys(freq).sort((a, b) => freq[b] - freq[a] || a.localeCompare(b));
      if (ranked.length > capColors) {
        const keep = ranked.slice(0, capColors);
        const remap = {};
        for (let i = capColors; i < ranked.length; i++) remap[ranked[i]] = keep[(i - capColors) % capColors];
        for (const row of parsed.grid) {
          for (const cell of row) {
            if (!cell) continue;
            if (cell.kind === 'block' && remap[cell.color]) cell.color = remap[cell.color];
            else if (cell.kind === 'portal') cell.queue = cell.queue.map((c) => remap[c] || c);
          }
        }
      }
    }

    const adapt = computeAdaptiveProfile(adaptiveProfile);
    // Silent 10+ Retry Mercy System (invisible to player!)
    const mercyActive = retryCount >= 10;
    const mercyStrength = mercyActive ? Math.min(1, 0.45 + (retryCount - 10) * 0.12) : 0;
    const simGrid = parsed.grid.map((row) =>
      row.map((cell) => {
        if (!cell) return null;
        if (cell.kind === 'portal') return { kind: 'portal', queue: cell.queue.slice() };
        if (cell.kind === 'wall') return { kind: 'wall' };
        return { kind: 'block', color: cell.color, arrow: cell.arrow };
      })
    );

    const spawnAndDrop = () => {
      let moved = true;
      let loops = 0;
      while (moved && loops++ < rows * 2 + 4) {
        moved = false;
        // Column gravity shift: drop blocks downward into empty cells above walls/portals/floor
        for (let c = 0; c < cols; c++) {
          for (let r = rows - 2; r >= 0; r--) {
            const cell = simGrid[r][c];
            if (!cell || cell.kind !== 'block') continue;
            let dst = r;
            while (dst + 1 < rows && simGrid[dst + 1][c] === null) dst++;
            if (dst > r) {
              simGrid[dst][c] = cell;
              simGrid[r][c] = null;
              moved = true;
            }
          }
        }
        // Spawn fresh crates from dispenser portals whenever the cell below is open
        for (let r = 0; r < rows - 1; r++) {
          for (let c = 0; c < cols; c++) {
            const p = simGrid[r][c];
            if (p && p.kind === 'portal' && p.queue.length > 0 && simGrid[r + 1][c] === null) {
              simGrid[r + 1][c] = { kind: 'block', color: p.queue.shift(), arrow: null };
              moved = true;
            }
          }
        }
      }
    };

    const rng = mulberry32(spec.seed || spec.level * 6271);
    const peelOrder = [];
    let guard = 0;
    while (guard++ < 480) {
      spawnAndDrop();
      const air = computeAirSet(simGrid, rows, cols);
      const exposed = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (isBlockExposed(simGrid, air, rows, cols, r, c)) exposed.push({ r, c, cell: simGrid[r][c] });
        }
      }
      if (exposed.length === 0) break;
      exposed.sort((a, b) => b.r - a.r);
      const chosen = exposed[Math.floor(rng() * Math.min(exposed.length, 3))];
      peelOrder.push(chosen.cell.color);
      simGrid[chosen.r][chosen.c] = null;
    }

    let stuckBlocks = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = simGrid[r][c];
        if (cell && cell.kind === 'block') stuckBlocks++;
        if (cell && cell.kind === 'portal') stuckBlocks += cell.queue.length;
      }
    }

    // Silent mercy: soften ice crates when player has retried 10+ times on this stage
    if (mercyActive) {
      let thawed = 0;
      const thawMax = 2 + (retryCount >= 13 ? 2 : 0);
      for (let r = rows - 1; r >= 0 && thawed < thawMax; r--) {
        for (let c = 0; c < cols && thawed < thawMax; c++) {
          const cell = parsed.grid[r][c];
          if (cell && cell.kind === 'block' && cell.ice > 0) { cell.ice = 0; thawed++; }
        }
      }
    } else if ((adapt.tier === 'Master' || adapt.powerExtraIce > 0) && spec.level >= 5) {
      // Silent Master / Power-Heavy adaptation: add subtle frosted ice shells on mid rows
      let added = 0;
      const targetIce = (adapt.tier === 'Master' ? 2 : 0) + (adapt.powerExtraIce || 0);
      const maxIce = Math.min(3, targetIce);
      for (let r = 1; r < rows - 1 && added < maxIce; r++) {
        for (let c = 0; c < cols && added < maxIce; c++) {
          const cell = parsed.grid[r][c];
          if (cell && cell.kind === 'block' && !cell.arrow && !cell.mystery && !cell.ice) {
            cell.ice = 1;
            added++;
          }
        }
      }
    }

    const trayStream = [];
    for (const col of peelOrder) trayStream.push(col, col, col);

    // Layer adaptive shuffle delta (or tight mercy ordering for 10+ retries!)
    const baseWin = Math.min((spec.shuffleWindow || 3) + (spec.level >= 3 ? 1 : 0), 5);
    const win = mercyActive
      ? (retryCount >= 13 ? 1 : 2)
      : Math.max(2, Math.min(6, baseWin + adapt.shuffleDelta));
    if (win > 1) {
      for (let i = 0; i < trayStream.length; i += win) {
        const end = Math.min(trayStream.length, i + win + 1);
        for (let j = end - 1; j > i; j--) {
          const k = i + Math.floor(rng() * (j - i + 1));
          [trayStream[j], trayStream[k]] = [trayStream[k], trayStream[j]];
        }
      }
    }

    const columns = [[], [], [], []];
    for (let i = 0; i < trayStream.length; i++) columns[i % NUM_COLUMNS].push(trayStream[i]);

    const blockCounts = {};
    const trayCounts = {};
    for (const c of peelOrder) blockCounts[c] = (blockCounts[c] || 0) + 1;
    for (const list of columns) for (const c of list) trayCounts[c] = (trayCounts[c] || 0) + 1;

    const baseSpeed = spec.beltSpeed || Math.min(5.15, 3.65 + (spec.level - 1) * 0.017);
    const speedFactor = mercyActive ? (1 - 0.12 - mercyStrength * 0.08) : adapt.speedMult;
    return {
      level: spec.level,
      rows,
      cols,
      grid: parsed.grid,
      columns,
      tip: spec.tip || null,
      beltSpeed: Number((baseSpeed * speedFactor).toFixed(3)),
      adaptiveTier: mercyActive ? 'Mercy' : adapt.tier,
      adaptivePattern: mercyActive ? 'Mercy' : adapt.pattern,
      adaptiveOffset: mercyActive ? Number((-0.25 - mercyStrength * 0.15).toFixed(2)) : adapt.offset,
      mercyActive,
      isPeak: spec.level % 10 === 0,
      isRecovery: spec.level > 1 && spec.level % 10 === 1,
      totalBlocks: peelOrder.length,
      totalTrays: trayStream.length,
      stuckBlocks,
      blockCounts,
      trayCounts
    };
  }

  // 25 100%-Original Hand-Crafted Marble Loop Stages
  const HANDCRAFTED_SPECS = [
    { level: 1,  seed: 1001, shuffleWindow: 2, board: ['G R T', 'T G R', 'R T G'] },
    { level: 2,  seed: 1002, shuffleWindow: 3, board: ['Y U R G', 'G R Y U', 'U Y G R'] },
    { level: 3,  seed: 1003, shuffleWindow: 3, board: ['O T U Y', 'Y # # O', 'T O Y U', 'U Y T O'] },
    { level: 4,  seed: 1004, shuffleWindow: 3, tip: 'ice', board: ['R G U Y', 'G* Y U* R', 'U R* G Y', 'Y U R G'] },
    { level: 5,  seed: 1005, shuffleWindow: 3, tip: 'arrow', board: ['P T O G', 'O> P T< U', 'U Gv # P', 'G U P O'] },
    { level: 6,  seed: 1006, shuffleWindow: 4, board: ['# R T G #', 'O> U* P< R O', 'G T # U Y', 'Y O G U* P'] },
    { level: 7,  seed: 1007, shuffleWindow: 4, tip: 'mystery', board: ['T R? Y U P', 'O U R G? O', 'P> K* # I> R', 'Y G U O K'] },
    { level: 8,  seed: 1008, shuffleWindow: 4, board: ['R G Y U P', 'O> P? K< G Y', 'U # R* # O', 'G^ Y O R> U', 'P O # U G'] },
    { level: 9,  seed: 1009, shuffleWindow: 4, tip: 'portal', board: ['S:P,G,Y U R O S:K,T,R', '. G Y P .', 'O> R* # T> G', 'P U G O Y', 'R Y O P U'] },
    { level: 10, seed: 1010, shuffleWindow: 4, board: ['G W O U R', 'O> B? P< G Y', 'R # U* # K', 'Y> Gv O P< B', 'P R # W U', 'U O G Y R'] },
    { level: 11, seed: 1011, shuffleWindow: 4, board: ['# T Y O P #', 'G U* R? W B I', 'R> K G T^ O< U', 'Y # P* # G #', 'I O T U Y R', 'U R G* P O T'] },
    { level: 12, seed: 1012, shuffleWindow: 4, board: ['S:T,Y,G O U R S:I,P,K', '. R* G? W B .', 'U> P # O # T<', 'K G> Yv R^ I< O', 'T # B # U G', 'G Y P R O* T'] },
    { level: 13, seed: 1013, shuffleWindow: 4, board: ['G U T Y O P', 'O> R* G< I? K T', 'Y # B # # U', 'P Gv O> T* R< I', 'U T* # G # Y', 'R O G U P B'] },
    { level: 14, seed: 1014, shuffleWindow: 4, board: ['# S:P,O,T G U R S:Y,I,R #', 'O . K? R< W> . G', 'T> G # B # I> Y', 'Y I> Gv P^ O< R U', 'U # R* # T* # G', 'P R G Y I U T'] },
    { level: 15, seed: 1015, shuffleWindow: 4, board: ['S:R,G,T Y O # P I S:U,Y,B', '. G R? K< O? W .', 'T> U B # G P< R', 'O # Iv Yv U^ # T', 'R> B* G T Y K< O', 'K U P O G* R T', 'Y R T U B I G'] },
    { level: 16, seed: 1016, shuffleWindow: 4, board: ['# # R O G # #', 'T> U* G< P Yv I< R', 'Y P K R* T O U', 'G # # # B # T', 'O> Rv Iv U< Gv P Y', 'U I T* O R B G', 'R G Y U T P O'] },
    { level: 17, seed: 1017, shuffleWindow: 4, board: ['S:G,T,I U R O P T S:Y,K,B', '. O* Y? T< G? R .', 'P> K # U # I> T', 'G T> Ov R^ B< U O', 'I # R* # G* # P', 'Y U P G T O R', 'R G O T U I Y'] },
    { level: 18, seed: 1018, shuffleWindow: 4, board: ['G O T Y R U', 'U> P* G> O? K I', 'R # # T # #', 'I> Yv Rv G< O> B', 'T B O* # P* U', 'O R G U Y T'] },
    { level: 19, seed: 1019, shuffleWindow: 4, board: ['# R T G U Y #', 'O> I? P< W< B> K R', 'G # U* # T* # R', 'Y P> G^ Ov R< U I', 'T R* # B # G* O', 'U O G Y P T R', 'R T Y U I G O'] },
    { level: 20, seed: 1020, shuffleWindow: 4, board: ['S:T,R,P G # O # U S:Y,G,I', '. Y R? T< K? O .', 'B> U* P # G I< R', 'O # Gv Yv R^ # T', 'I> T B* U P K< G', 'P R O G* T U Y', 'G U T I R O P'] },
    { level: 21, seed: 1021, shuffleWindow: 4, board: ['T O R G Y U P', 'P> U* Gv O? R I< T', 'G # Y # # O #', 'R I> Tv B< Gv U O', 'O # P* # R* # Y', 'Y T G U I P R', 'U R O T G Y P'] },
    { level: 22, seed: 1022, shuffleWindow: 4, board: ['# S:R,T,Y G O P S:U,I,G #', 'R . O? I< G> . T', 'Y> G # U* # B> O', 'P T> Ov G^ R< U I', 'U # B* # T* # Y', 'O R G Y P U T', 'G Y T U R O P'] },
    { level: 23, seed: 1023, shuffleWindow: 4, board: ['R G U T Y O P', 'O> P* T< G? I K< R', 'T # # U* # # G', 'I> Yv Rv O^ G< B T', 'G B T* # P* U O', 'P O G Y R T U', 'U R T O G P Y'] },
    { level: 24, seed: 1024, shuffleWindow: 4, board: ['S:I,G,O R T # P U S:Y,T,R', '. U G? O< Y? B .', 'T> P* Y # R G< I', 'O # Bv Tv U^ # R', 'G> I* R O T P< Y', 'Y R U* G I T* O', 'R T O U P G Y'] },
    { level: 25, seed: 1025, shuffleWindow: 4, board: ['S:R,T,G O # Y # P S:U,I,O', '. G R? T< O? B .', 'I> U* P # G Y< R', 'T # Bv Gv R^ # U', 'O> Y* R T I P< G', 'P R G* U B T* O', 'G Y T U R O I'] }
  ];

  // Deterministic chapter-paced generator for Stages 26–100 (Palette12, Tunnel1/2/3, Peak/Recovery rhythm!)
  function generateProceduralSpec(levelNum) {
    const rng = mulberry32(levelNum * 27947 + 431);
    const chapter = Math.ceil(levelNum / CHAPTER_SIZE); // 2..5
    const isPeak = levelNum % 10 === 0;
    const isRecovery = levelNum % 10 === 1;
    const cols = isPeak ? 7 : (levelNum % 3 === 0 ? 7 : 6);
    const rows = isPeak ? 7 : (isRecovery ? 5 : (levelNum % 2 === 0 ? 6 : 7));
    const pool = Object.keys(PALETTE);
    // Tuned for authentic 20-slot belt fairness (5–8 distinct colors per stage keeps sorting clever & winnable!)
    const numColors = isRecovery ? 5 : Math.min(8, 5 + Math.floor(chapter * 0.7) + (isPeak ? 1 : 0));

    const shuffled = pool.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const chosen = shuffled.slice(0, numColors);
    const pick = () => chosen[Math.floor(rng() * chosen.length)];

    const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r === rows - 1) grid[r][c] = pick();
        else if (r === Math.floor(rows / 2) && (c === 1 || c === cols - 2) && !isRecovery && rng() < 0.6) grid[r][c] = '#';
        else {
          let tok = pick();
          const iceProb = Math.min(0.30, 0.14 + chapter * 0.032 + (isPeak ? 0.06 : 0));
          const mysProb = Math.min(0.24, 0.10 + chapter * 0.025);
          if (r > 0 && r < rows - 2 && rng() < mysProb) tok += '?';
          else if (r > 0 && rng() < iceProb) tok += '*';
          grid[r][c] = tok;
        }
      }
    }

    // Rich multi-wave Tunnel1 / Tunnel2 / Tunnel3 dispensers for longer, juicier gravity-shift stages!
    const portals = isRecovery ? 1 : Math.min(3, 1 + Math.floor((chapter + 1) / 2) + (isPeak ? 1 : 0));
    const pCols = portals === 1 ? [Math.floor(cols / 2)] : portals === 2 ? [1, cols - 2] : [0, Math.floor(cols / 2), cols - 1];
    for (const pc of pCols) {
      const qLen = Math.min(5, 3 + (isPeak ? 1 : 0) + (levelNum >= 45 ? 1 : 0));
      const q = Array.from({ length: qLen }, pick).join(',');
      grid[0][pc] = `S:${q}`;
      grid[1][pc] = '.';
    }

    // Guaranteed non-deadlocking downward slide gates (never placed above a wall in the same column!)
    for (let r = 1; r < rows - 1; r++) {
      for (let c = 0; c < cols; c++) {
        const tok = grid[r][c];
        if (!tok || tok === '#' || tok === '.' || tok.startsWith('S:') || tok.includes('?') || tok.includes('*')) continue;
        let wallBelow = false;
        for (let rr = r + 1; rr < rows; rr++) if (grid[rr][c] === '#') { wallBelow = true; break; }
        if (!wallBelow && rng() < 0.16) grid[r][c] = tok + 'v';
      }
    }

    return {
      level: levelNum,
      seed: levelNum * 5381,
      shuffleWindow: isRecovery ? 3 : isPeak ? 5 : 4,
      beltSpeed: Math.min(5.15, 3.85 + chapter * 0.2 + (isPeak ? 0.28 : 0) - (isRecovery ? 0.18 : 0)),
      board: grid.map((r) => r.join(' '))
    };
  }

  function getLevelData(levelNum, adaptiveProfile = null, retryCount = 0) {
    const clamped = Math.max(1, Math.min(MAX_LEVELS, Math.floor(levelNum)));
    const idx = clamped - 1;
    const spec = idx >= 0 && idx < HANDCRAFTED_SPECS.length
      ? HANDCRAFTED_SPECS[idx]
      : generateProceduralSpec(clamped);
    return buildVerifiedStage(spec, adaptiveProfile, retryCount);
  }

  function getDailyChallengeData(dateStr) {
    const clean = String(dateStr || '').replace(/[^0-9]/g, '');
    const daySeed = Number(clean) || 20261226;
    const rng = mulberry32(daySeed * 7919 + 131);
    const cols = 6, rows = 6;
    const pool = Object.keys(PALETTE);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const chosen = pool.slice(0, 6);
    const pick = () => chosen[Math.floor(rng() * chosen.length)];
    const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r === rows - 1) grid[r][c] = pick();
        else if (r === 3 && (c === 1 || c === cols - 2) && rng() < 0.65) grid[r][c] = '#';
        else {
          let tok = pick();
          if (r > 0 && r < rows - 2 && rng() < 0.2) tok += '?';
          else if (r > 0 && rng() < 0.22) tok += '*';
          grid[r][c] = tok;
        }
      }
    }
    for (const pc of [1, cols - 2]) {
      grid[0][pc] = `S:${Array.from({ length: 3 }, pick).join(',')}`;
      grid[1][pc] = '.';
    }
    const spec = {
      level: 0,
      seed: daySeed,
      shuffleWindow: 3,
      beltSpeed: 4.1,
      board: grid.map((r) => r.join(' '))
    };
    const data = buildVerifiedStage(spec, null, 0);
    data.isDaily = true;
    data.dailyDate = dateStr;
    return data;
  }

  return {
    BALLS_PER_BLOCK,
    HOLES_PER_TRAY,
    NUM_COLUMNS,
    CONVEYOR_SLOTS,
    MAX_LEVELS,
    CHAPTER_SIZE,
    PALETTE,
    DIR_MAP,
    HANDCRAFTED_COUNT: HANDCRAFTED_SPECS.length,
    defaultPlayerProfile,
    predictPlayerPattern,
    computeAdaptiveProfile,
    updatePlayerProfile,
    computeAirSet,
    isBlockExposed,
    getLevelData,
    getDailyChallengeData
  };
});

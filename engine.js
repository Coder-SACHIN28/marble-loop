/* Marble Loop — Smooth Physics Engine: 3-Box Dispatch Limit, Funnel-Driven Turbo Belt Speed, Silky Intake Curves */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./levels.js'));
  } else {
    root.OrbFoundryEngine = factory(root.OrbFoundryLevels);
  }
})(typeof self !== 'undefined' ? self : this, function (Levels) {
  'use strict';

  const {
    BALLS_PER_BLOCK, HOLES_PER_TRAY, NUM_COLUMNS, CONVEYOR_SLOTS,
    DIR_MAP, computeAirSet, isBlockExposed, getLevelData
  } = Levels;

  const MAX_ACTIVE_BOXES = 3; // Perfectly tuned for the authentic 20-slot belt (user requested 3–4 max!)
  const COMBO_WORDS = ['Nice!', 'Great!', 'Awesome!', 'Amazing!', 'Perfect!']; // Matches APK Combo_* tiers!
  const STAGE_W = 420;
  const STAGE_H = 718;

  function wrapMod(n, m) { return ((n % m) + m) % m; }

  function computeLayout(rows, cols) {
    const boardOuter = { x: 6, y: 6, w: STAGE_W - 12, h: 404, r: 28 };
    const funnelY = boardOuter.y + boardOuter.h;
    const spoutW = 54;
    const spoutH = 22;
    const padX = 12;
    const padTop = 14;
    const funnelTaperH = 58;
    const availW = boardOuter.w - padX * 2;
    const availH = boardOuter.h - padTop - funnelTaperH;
    const cellSize = Math.floor(Math.min(availW / cols, availH / rows, 84));
    const gridW = cellSize * cols;
    const gridH = cellSize * rows;
    const gridX = boardOuter.x + (boardOuter.w - gridW) / 2;
    const gridY = boardOuter.y + padTop + (availH - gridH) / 2;

    const belt = { cx: STAGE_W / 2, cy: funnelY + spoutH + 46, w: 396, h: 86, r: 43, trackInset: 20 };
    const beltLoop = { cx: belt.cx, cy: belt.cy, straightHalf: belt.w / 2 - belt.r, radius: belt.r - belt.trackInset / 2 - 2 };

    const trayAreaTop = belt.cy + belt.h / 2 + 12;
    const trayGap = 6;
    const trayColW = Math.floor((belt.w - 24 - trayGap * 3) / 4);
    const trayH = 52;
    const trayStackStep = 28;
    const totalTraysW = trayColW * 4 + trayGap * 3;
    const startX = STAGE_W / 2 - totalTraysW / 2;
    const trayColsX = [0, 1, 2, 3].map((i) => startX + i * (trayColW + trayGap));
    const ballR = Math.max(9.8, Math.min(13.0, cellSize * 0.235)); // Bigger, juicier crystal marbles!

    return {
      STAGE_W, STAGE_H, rows, cols, boardOuter, gridX, gridY, gridW, gridH, cellSize,
      funnelY, spoutW, spoutH, mouthX: STAGE_W / 2, mouthY: funnelY + spoutH - 2,
      belt, beltLoop, trayAreaTop, trayColW, trayH, trayStackStep, trayColsX, ballR
    };
  }

  function slotToPoint(layout, s) {
    const { cx, cy, straightHalf, radius } = layout.beltLoop;
    const straightLen = straightHalf * 2;
    const arcLen = Math.PI * radius;
    const totalLen = straightLen * 2 + arcLen * 2;
    let d = (wrapMod(s, CONVEYOR_SLOTS) / CONVEYOR_SLOTS) * totalLen;

    if (d <= straightLen) return { x: cx - straightHalf + d, y: cy - radius, rail: 'top', angle: 0 };
    d -= straightLen;
    if (d <= arcLen) {
      const a = -Math.PI / 2 + (d / arcLen) * Math.PI;
      return { x: cx + straightHalf + Math.cos(a) * radius, y: cy + Math.sin(a) * radius, rail: 'right', angle: a + Math.PI / 2 };
    }
    d -= arcLen;
    if (d <= straightLen) return { x: cx + straightHalf - d, y: cy + radius, rail: 'bottom', angle: Math.PI };
    d -= straightLen;
    const a = Math.PI / 2 + (d / arcLen) * Math.PI;
    return { x: cx - straightHalf + Math.cos(a) * radius, y: cy + Math.sin(a) * radius, rail: 'left', angle: a + Math.PI / 2 };
  }

  class GameEngine {
    constructor(cb = {}) {
      this.cb = cb;
      this.levelNum = 1;
      this.status = 'idle';
      this.paused = false;
      this.grid = [];
      this.rows = 0;
      this.cols = 0;
      this.layout = null;
      this.air = null;

      this.beltSlots = new Array(CONVEYOR_SLOTS).fill(null); // null | { id, color, incoming, settle }
      this.beltEntering = []; // smooth curved transitions from hopper -> moving belt slot!
      this.beltOffset = 0;
      this.baseBeltSpeed = 3.2;
      this.beltSpeed = 3.2;
      this.speedMultiplier = 1.0;

      this.funnelBalls = [];
      this.flyingBalls = [];
      this.particles = [];
      this.ripples = [];
      this.popTexts = [];
      this.popTimers = [];
      this.columns = [[], [], [], []];
      this.columnAnim = [0, 0, 0, 0];
      this.completingTrays = [];

      this.nextId = 1;
      this.comboCount = 0;
      this.maxCombo = 0;
      this.comboTimer = 0;
      this.fullTimer = 0;
      this.revivedOnce = false;
      this.elapsed = 0;
      this.taps = 0;
      this.boostersUsed = 0;
      this.revivesUsed = 0;
      this.peakBeltRatio = 0;
      this.adaptiveTier = 'Balanced';
      this.adaptiveOffset = 0;
      this.mercyActive = false;
      this.liveDiffBias = 0;   // silent real-time mid-game difficulty bias [-0.35 .. +0.28]
      this.aiTimer = 0;
      this.matchingTaps = 0;
      this.totalPopTaps = 0;
      this.liveBeltAvg = 0;
      this.prevBeltOcc = 0;
      this.lastTapTime = 0;
      this.avgTapInterval = 1.6;
      this.liveAdjustCount = 0;
      this.powerPressure = 0;  // silent in-game counter-tension when player uses power-ups
      this.adaptivePattern = 'Steady';
      this.totalBlocks = 0;
      this.clearedBlocks = 0;
      this.totalTrays = 0;
      this.clearedTrays = 0;
      this.levelTip = null;
      this.blockedFlash = null;
      this.hintCell = null;
      this.screenShake = 0;
      this.queueFullFlash = 0;
      this.powerFlash = null;   // { color, t, maxT } — subtle board-wide tint pulse when ANY power fires!
      this.powerBeams = [];     // [{ sx, sy, dx, dy, color, t, maxT }] — glowing magnetic/vacuum suction arcs!
    }

    loadLevel(levelNum, adaptiveProfile = null, retryCount = 0, overrideData = null) {
      const data = overrideData || getLevelData(levelNum, adaptiveProfile, retryCount);
      this.isDaily = !!data.isDaily;
      this.dailyDate = data.dailyDate || null;
      this.levelNum = data.level;
      this.rows = data.rows;
      this.cols = data.cols;
      this.layout = computeLayout(this.rows, this.cols);
      this.baseBeltSpeed = data.beltSpeed * 0.92;
      this.beltSpeed = this.baseBeltSpeed;
      this.speedMultiplier = 1.0;
      this.adaptiveTier = data.adaptiveTier || 'Balanced';
      this.adaptivePattern = data.adaptivePattern || 'Steady';
      this.adaptiveOffset = data.adaptiveOffset || 0;
      this.mercyActive = !!data.mercyActive;
      this.liveDiffBias = 0;
      this.powerPressure = 0;
      this.aiTimer = 0;
      this.matchingTaps = 0;
      this.totalPopTaps = 0;
      this.liveBeltAvg = 0;
      this.prevBeltOcc = 0;
      this.lastTapTime = 0;
      this.avgTapInterval = 1.6;
      this.liveAdjustCount = 0;
      this.boostersUsed = 0;
      this.revivesUsed = 0;
      this.peakBeltRatio = 0;
      this.levelTip = data.tip;
      this.totalBlocks = data.totalBlocks;
      this.totalTrays = data.totalTrays;
      this.clearedBlocks = 0;
      this.clearedTrays = 0;

      this.grid = data.grid.map((row) =>
        row.map((cell) => {
          if (!cell) return null;
          if (cell.kind === 'wall') return { kind: 'wall' };
          if (cell.kind === 'portal') return { kind: 'portal', queue: cell.queue.slice(), pulse: 0 };
          return {
            kind: 'block',
            color: cell.color,
            arrow: cell.arrow,
            mystery: cell.mystery,
            revealed: cell.revealed,
            ice: cell.ice || 0,
            scale: 1,
            exposed: false,
            shake: 0,
            dropY: 0,
            dropVy: 0,
            hasLanded: true
          };
        })
      );

      this.columns = data.columns.map((list) =>
        list.map((color) => ({ id: this.nextId++, color, filled: 0, reserved: 0, holes: [null, null, null] }))
      );
      this.columnAnim = [0, 0, 0, 0];
      this.completingTrays = [];
      this.beltSlots = new Array(CONVEYOR_SLOTS).fill(null);
      this.beltEntering = [];
      this.beltOffset = 0;
      this.funnelBalls = [];
      this.flyingBalls = [];
      this.particles = [];
      this.ripples = [];
      this.popTexts = [];
      this.popTimers = [];
      this.comboCount = 0;
      this.maxCombo = 0;
      this.comboTimer = 0;
      this.fullTimer = 0;
      this.revivedOnce = false;
      this.elapsed = 0;
      this.taps = 0;
      this.blockedFlash = null;
      this.screenShake = 0;
      this.queueFullFlash = 0;
      this.powerFlash = null;
      this.powerBeams = [];
      this.paused = false;
      this.status = 'playing';

      this._applyGravityAndSpawn();
      this._refreshExposure();
      this._updateOnboardingHint();
      return data;
    }

    /** Count of marbles still waiting to land onto the belt */
    getQueuedBallCount() {
      return this.popTimers.length + this.funnelBalls.length + this.beltEntering.length;
    }

    /** Number of crate-equivalents currently active in the hopper (0..MAX_ACTIVE_BOXES) */
    getActiveBoxCount() {
      const q = this.getQueuedBallCount();
      if (q === 0) return 0;
      return Math.min(MAX_ACTIVE_BOXES, Math.ceil(q / BALLS_PER_BLOCK));
    }

    _updateOnboardingHint() {
      if (this.levelNum === 1 && this.taps === 0) {
        const want = new Set(this.columns.map((col) => col[0]?.color).filter(Boolean));
        let found = null;
        for (let r = this.rows - 1; r >= 0 && !found; r--) {
          for (let c = 0; c < this.cols && !found; c++) {
            const cell = this.grid[r][c];
            if (cell && cell.kind === 'block' && cell.exposed && want.has(cell.color)) found = { r, c };
          }
        }
        this.hintCell = found;
      } else {
        this.hintCell = null;
      }
    }

    _spawnPortalBlocks() {
      let spawned = false;
      for (let r = 0; r < this.rows - 1; r++) {
        for (let c = 0; c < this.cols; c++) {
          const p = this.grid[r][c];
          if (p && p.kind === 'portal' && p.queue.length > 0 && this.grid[r + 1][c] === null) {
            this.grid[r + 1][c] = {
              kind: 'block', color: p.queue.shift(), arrow: null, mystery: false, revealed: true,
              ice: 0, scale: 0.35, exposed: false, shake: 0,
              dropY: -this.layout.cellSize * 0.85, dropVy: 0, hasLanded: false
            };
            p.pulse = 1;
            spawned = true;
          }
        }
      }
      return spawned;
    }

    /** Column gravity cascade: crates above shift smoothly downward, and portals refill from top! */
    _applyGravityAndSpawn() {
      let moved = true;
      let guard = 0;
      const cs = this.layout ? this.layout.cellSize : 56;
      while (moved && guard++ < this.rows * 2 + 4) {
        moved = false;
        for (let c = 0; c < this.cols; c++) {
          for (let r = this.rows - 2; r >= 0; r--) {
            const cell = this.grid[r][c];
            if (!cell || cell.kind !== 'block') continue;
            let dst = r;
            while (dst + 1 < this.rows && this.grid[dst + 1][c] === null) dst++;
            if (dst > r) {
              this.grid[dst][c] = cell;
              this.grid[r][c] = null;
              cell.dropY = (cell.dropY || 0) - (dst - r) * cs;
              cell.dropVy = Math.max(0, cell.dropVy || 0);
              cell.hasLanded = false;
              moved = true;
            }
          }
        }
        if (this._spawnPortalBlocks()) moved = true;
      }
    }

    _refreshExposure() {
      this.air = computeAirSet(this.grid, this.rows, this.cols);
      let unlockedNew = false;
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const cell = this.grid[r][c];
          if (!cell || cell.kind !== 'block') continue;
          const nowExp = isBlockExposed(this.grid, this.air, this.rows, this.cols, r, c);
          if (nowExp && !cell.exposed && this.taps > 0) unlockedNew = true;
          if (nowExp && cell.mystery && !cell.revealed) {
            cell.revealed = true;
            cell.scale = 1.24;
            const p = this.cellCenter(r, c);
            this._emitSparkles(p.x, p.y, '#ffffff', 9);
            this._emitRipple(p.x, p.y, '#ffffff', this.layout.cellSize * 0.72);
          }
          cell.exposed = nowExp;
        }
      }
      if (unlockedNew && this.cb.onBoxUnlock) this.cb.onBoxUnlock();
    }

    _countUpperRemaining() {
      let n = 0;
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const cell = this.grid[r][c];
          if (cell && cell.kind === 'block') n++;
          if (cell && cell.kind === 'portal') n += cell.queue.length;
        }
      }
      return n;
    }

    cellCenter(r, c) {
      return {
        x: this.layout.gridX + (c + 0.5) * this.layout.cellSize,
        y: this.layout.gridY + (r + 0.5) * this.layout.cellSize
      };
    }

    hitTestCell(sx, sy) {
      if (!this.layout) return null;
      const c = Math.floor((sx - this.layout.gridX) / this.layout.cellSize);
      const r = Math.floor((sy - this.layout.gridY) / this.layout.cellSize);
      if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) return null;
      return { r, c };
    }

    tapCell(r, c) {
      if (this.status !== 'playing' || this.paused) return false;
      if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) return false;
      const cell = this.grid[r][c];
      if (!cell || cell.kind !== 'block') return false;

      if (!cell.exposed) {
        cell.shake = 1.0;
        this.blockedFlash = { r, c, t: 0.42 };
        if (this.cb.onLocked) this.cb.onLocked();
        return false;
      }

      // 2-tap Frosted Ice Crate (cracking doesn't consume a dispatch slot!)
      if (cell.ice > 0) {
        cell.ice--;
        cell.scale = 1.22;
        cell.shake = 0.5;
        this.screenShake = Math.max(this.screenShake, 2.6);
        const p = this.cellCenter(r, c);
        this._emitSparkles(p.x, p.y, '#d6f7ff', 14);
        this._emitRipple(p.x, p.y, '#9beeff', this.layout.cellSize * 0.8);
        this.taps++;
        this._updateOnboardingHint();
        if (this.cb.onIceCrack) this.cb.onIceCrack();
        return true;
      }

      // Strict active dispatch limit: cannot dump more than 3 crates at once on a 20-slot belt!
      if (this.getQueuedBallCount() >= MAX_ACTIVE_BOXES * BALLS_PER_BLOCK) {
        cell.shake = 1.0;
        this.queueFullFlash = 0.7;
        const p = this.cellCenter(r, c);
        this.popTexts.push({ text: `Queue ${MAX_ACTIVE_BOXES}/${MAX_ACTIVE_BOXES}!`, x: p.x, y: p.y - 10, life: 0, maxLife: 0.75, color: '#ff5268', size: 22 });
        if (this.cb.onLocked) this.cb.onLocked();
        return false;
      }

      const center = this.cellCenter(r, c);
      const color = cell.color;
      const dir = cell.arrow ? DIR_MAP[cell.arrow] : { dr: 0.5, dc: 0 };
      // Silent live accuracy & tempo tracking
      this.totalPopTaps++;
      if (this.lastTapTime > 0) {
        const dtTap = Math.min(8, Math.max(0.25, this.elapsed - this.lastTapTime));
        this.avgTapInterval = this.avgTapInterval * 0.72 + dtTap * 0.28;
      }
      this.lastTapTime = this.elapsed;
      if (this.columns.some((col) => col[0] && col[0].color === color)) this.matchingTaps++;
      this.grid[r][c] = null;
      this.clearedBlocks++;
      this.taps++;
      this._updateOnboardingHint();

      for (let i = 0; i < BALLS_PER_BLOCK; i++) {
        this.popTimers.push({
          delay: i * 0.026,
          x: center.x + ((i % 3) - 1) * (this.layout.cellSize * 0.2),
          y: center.y + (Math.floor(i / 3) - 1) * (this.layout.cellSize * 0.2),
          vx: dir.dc * 165 + (Math.random() - 0.5) * 115,
          vy: dir.dr * 135 - 55 - Math.random() * 55,
          color
        });
      }

      const pal = Levels.PALETTE[color];
      this._emitRipple(center.x, center.y, pal ? pal.hi : '#fff', this.layout.cellSize * 0.9);
      this._emitSparkles(center.x, center.y, null, 9, color);
      this._applyGravityAndSpawn();
      this._refreshExposure();
      if (this.cb.onBlockBurst) this.cb.onBlockBurst(color);
      return true;
    }

    _emitRipple(x, y, color, maxR) {
      this.ripples.push({ x, y, r: 6, maxR, color, life: 0, maxLife: 0.34 });
    }

    _emitSparkles(x, y, hexOverride, count, colorKey = 'Y') {
      const col = hexOverride || (Levels.PALETTE[colorKey] ? Levels.PALETTE[colorKey].hi : '#fff');
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 55 + Math.random() * 145;
        this.particles.push({
          kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 35,
          size: 3 + Math.random() * 3.8, color: i % 2 === 0 ? '#ffffff' : col,
          life: 0, maxLife: 0.36 + Math.random() * 0.24
        });
      }
    }

    _emitConfetti() {
      const colors = ['#FF3B5C', '#1AD97E', '#2485FF', '#FFD018', '#FF7D24', '#9B3DFF', '#00D0E8'];
      for (let i = 0; i < 80; i++) {
        this.particles.push({
          kind: 'confetti',
          x: STAGE_W * 0.5 + (Math.random() - 0.5) * 260,
          y: 120 + (Math.random() - 0.5) * 90,
          vx: (Math.random() - 0.5) * 260,
          vy: -140 - Math.random() * 230,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 12,
          size: 6 + Math.random() * 6,
          color: colors[i % colors.length],
          life: 0,
          maxLife: 1.9 + Math.random() * 1.1
        });
      }
    }

    _pushCombo() {
      this.comboCount = this.comboTimer > 0 ? this.comboCount + 1 : 1;
      if (this.comboCount > this.maxCombo) this.maxCombo = this.comboCount;
      this.comboTimer = 3.2;
      if (this.comboCount >= 2) this.screenShake = Math.max(this.screenShake, Math.min(4, this.comboCount * 0.9));
      const word = COMBO_WORDS[Math.min(COMBO_WORDS.length - 1, Math.max(0, this.comboCount - 1))];
      const yBase = this.layout.belt.cy;
      const hasFreshBanner = this.popTexts.some((t) => t.isBanner && t.life < 0.45 && Math.abs(t.y - yBase) < 18);
      if (!hasFreshBanner) {
        this.popTexts = this.popTexts.filter((t) => !t.isCombo || Math.abs(t.y - yBase) > 18 || t.life > 0.22);
      }
      this.popTexts.push({
        text: word,
        x: STAGE_W / 2,
        y: hasFreshBanner ? yBase - 34 : yBase,
        isCombo: true,
        life: 0,
        maxLife: 0.95,
        color: this.comboCount >= 4 ? '#ff3f9e' : this.comboCount >= 3 ? '#ff8b14' : '#0fc78f',
        size: 26
      });
    }

    getBeltOccupiedCount() {
      let n = 0;
      for (let i = 0; i < CONVEYOR_SLOTS; i++) if (this.beltSlots[i] !== null) n++;
      return n;
    }

    _trayHolePoint(colIdx, holeIdx) {
      const L = this.layout;
      return {
        x: L.trayColsX[colIdx] + (L.trayColW / 3) * (holeIdx + 0.5),
        y: L.trayAreaTop + L.trayH / 2 + this.columnAnim[colIdx]
      };
    }

    _reserveTrayHole(colIdx, color) {
      const col = this.columns[colIdx];
      if (!col || !col.length) return -1;
      const front = col[0];
      if (front.color !== color) return -1;
      for (let h = 0; h < HOLES_PER_TRAY; h++) {
        if (front.holes[h] === null) { front.holes[h] = 'reserved'; front.reserved++; return h; }
      }
      return -1;
    }

    _launchBallToTray(sx, sy, color, colIdx, holeIdx, trayId, dur = 0.22) {
      const dst = this._trayHolePoint(colIdx, holeIdx);
      this.flyingBalls.push({
        color, sx, sy, dx: dst.x, dy: dst.y, colIdx, holeIdx, trayId, t: 0, dur,
        arcH: 20 + Math.hypot(dst.x - sx, dst.y - sy) * 0.14
      });
    }

    useMagnet() {
      if (this.status !== 'playing' || this.paused) return false;
      let pulled = 0;
      for (let i = 0; i < CONVEYOR_SLOTS; i++) {
        const b = this.beltSlots[i];
        if (!b || b.incoming) continue;
        for (let c = 0; c < NUM_COLUMNS; c++) {
          const front = this.columns[c][0];
          if (!front || front.color !== b.color) continue;
          const h = this._reserveTrayHole(c, b.color);
          if (h >= 0) {
            const p = slotToPoint(this.layout, i + this.beltOffset);
            const dx = this.layout.trayColsX[c] + this.layout.trayColW / 2;
            const dy = this.layout.trayAreaTop + this.layout.trayH / 2;
            this.powerBeams.push({ sx: p.x, sy: p.y, dx, dy, color: '#ff6bbf', t: 0, maxT: 0.38 });
            this.beltSlots[i] = null;
            this._launchBallToTray(p.x, p.y, b.color, c, h, front.id, 0.26);
            pulled++;
            break;
          }
        }
      }
      for (let i = this.funnelBalls.length - 1; i >= 0; i--) {
        const fb = this.funnelBalls[i];
        for (let c = 0; c < NUM_COLUMNS; c++) {
          const front = this.columns[c][0];
          if (!front || front.color !== fb.color) continue;
          const h = this._reserveTrayHole(c, fb.color);
          if (h >= 0) {
            const dx = this.layout.trayColsX[c] + this.layout.trayColW / 2;
            const dy = this.layout.trayAreaTop + this.layout.trayH / 2;
            this.powerBeams.push({ sx: fb.x, sy: fb.y, dx, dy, color: '#ff6bbf', t: 0, maxT: 0.42 });
            this.funnelBalls.splice(i, 1);
            this._launchBallToTray(fb.x, fb.y, fb.color, c, h, front.id, 0.32);
            pulled++;
            break;
          }
        }
      }
      if (pulled > 0) {
        this.boostersUsed++;
        this._onSilentPowerUse();
        this.fullTimer = 0;
        this.screenShake = Math.max(this.screenShake, 3.8);
        this.powerFlash = { color: '#ff52a8', t: 0, maxT: 0.36 };
        this._emitRipple(STAGE_W / 2, this.layout.belt.cy, '#ff6bbf', 190);
        this._emitSparkles(STAGE_W / 2, this.layout.belt.cy, '#ff8fd1', 18);
        this._pushCenterBanner('MAGNET!', '#ff2f8a', 23, 0.9);
        if (this.cb.onBooster) this.cb.onBooster('magnet');
      }
      return pulled > 0;
    }

    _shuffleInternal() {
      const counts = {};
      for (const b of this.beltSlots) if (b) counts[b.color] = (counts[b.color] || 0) + 1;
      for (const fb of this.funnelBalls) counts[fb.color] = (counts[fb.color] || 0) + 1;
      for (const pt of this.popTimers) counts[pt.color] = (counts[pt.color] || 0) + 1;

      let changed = 0;
      for (let c = 0; c < NUM_COLUMNS; c++) {
        const col = this.columns[c];
        if (col.length < 2 || col[0].filled > 0 || col[0].reserved > 0 || counts[col[0].color]) continue;
        let best = -1, bestScore = 0;
        for (let j = 1; j < col.length; j++) {
          const sc = counts[col[j].color] || 0;
          if (sc > bestScore) { bestScore = sc; best = j; }
        }
        if (best > 0) { [col[0], col[best]] = [col[best], col[0]]; this.columnAnim[c] = 18; changed++; }
      }
      return changed;
    }

    useShuffle() {
      if (this.status !== 'playing' || this.paused) return false;
      const changed = this._shuffleInternal();
      if (changed > 0) {
        this.boostersUsed++;
        this._onSilentPowerUse();
        this.screenShake = Math.max(this.screenShake, 3.0);
        this.powerFlash = { color: '#ffd234', t: 0, maxT: 0.34 };
        this._emitRipple(STAGE_W / 2, this.layout.trayAreaTop + this.layout.trayH * 0.6, '#18e0c8', 185);
        this._emitSparkles(STAGE_W / 2, this.layout.trayAreaTop + this.layout.trayH * 0.6, '#ffe148', 20);
        this._pushCenterBanner('SHUFFLE!', '#0cb8a4', 23, 0.9);
        if (this.cb.onBooster) this.cb.onBooster('shuffle');
      }
      return changed > 0;
    }

    useWand() {
      if (this.status !== 'playing' || this.paused) return false;
      // Pick the front tray needing the MOST marbles (3 -> 2 -> 1) for full value!
      let targetCol = -1, bestNeed = 0;
      for (let c = 0; c < NUM_COLUMNS; c++) {
        const front = this.columns[c][0];
        if (!front) continue;
        const need = HOLES_PER_TRAY - front.filled - front.reserved;
        if (need > bestNeed) { bestNeed = need; targetCol = c; }
      }
      if (targetCol < 0) return false;

      const front = this.columns[targetCol][0];
      const color = front.color;
      const pts = [];
      for (let i = 0; i < CONVEYOR_SLOTS && pts.length < bestNeed; i++) {
        const b = this.beltSlots[i];
        if (b && !b.incoming && b.color === color) {
          pts.push(slotToPoint(this.layout, i + this.beltOffset));
          this.beltSlots[i] = null;
        }
      }
      for (let i = this.funnelBalls.length - 1; i >= 0 && pts.length < bestNeed; i--) {
        if (this.funnelBalls[i].color === color) { const fb = this.funnelBalls.splice(i, 1)[0]; pts.push({ x: fb.x, y: fb.y }); }
      }
      for (let i = this.popTimers.length - 1; i >= 0 && pts.length < bestNeed; i--) {
        if (this.popTimers[i].color === color) { const pt = this.popTimers.splice(i, 1)[0]; pts.push({ x: pt.x, y: pt.y }); }
      }
      let gridCleared = false;
      while (pts.length < bestNeed) {
        let found = null;
        for (let r = this.rows - 1; r >= 0 && !found; r--) {
          for (let c = 0; c < this.cols && !found; c++) {
            const cell = this.grid[r][c];
            if (cell && cell.kind === 'block' && cell.color === color) found = { r, c };
          }
        }
        if (!found) break;
        const center = this.cellCenter(found.r, found.c);
        this.grid[found.r][found.c] = null;
        this.clearedBlocks++;
        gridCleared = true;
        const take = Math.min(BALLS_PER_BLOCK, bestNeed - pts.length);
        for (let k = 0; k < take; k++) pts.push({ x: center.x, y: center.y });
        for (let k = 0; k < BALLS_PER_BLOCK - take; k++) {
          this.popTimers.push({ delay: k * 0.03, x: center.x + (Math.random() - 0.5) * 18, y: center.y + (Math.random() - 0.5) * 18, vx: (Math.random() - 0.5) * 120, vy: 40 + Math.random() * 60, color });
        }
      }
      if (gridCleared) {
        this._applyGravityAndSpawn();
        this._refreshExposure();
        this._updateOnboardingHint();
      }
      let sourced = 0;
      const surgeDx = this.layout.trayColsX[targetCol] + this.layout.trayColW / 2;
      const surgeDy = this.layout.trayAreaTop + this.layout.trayH / 2;
      for (const p of pts) {
        const h = this._reserveTrayHole(targetCol, color);
        if (h >= 0) {
          this.powerBeams.push({ sx: p.x, sy: p.y, dx: surgeDx, dy: surgeDy, color: '#ffe148', t: 0, maxT: 0.44 });
          this._launchBallToTray(p.x, p.y, color, targetCol, h, front.id, 0.26 + sourced * 0.05);
          this._emitSparkles(p.x, p.y, '#ffe666', 6);
          sourced++;
        }
      }
      if (sourced > 0) {
        this.boostersUsed++;
        this._onSilentPowerUse();
        this.fullTimer = 0;
        this.screenShake = Math.max(this.screenShake, 4.2);
        this.powerFlash = { color: '#ffe148', t: 0, maxT: 0.40 };
        this._emitRipple(surgeDx, surgeDy, '#ffe666', 110);
        this._emitSparkles(surgeDx, surgeDy, '#ffe666', 24);
        this._pushCenterBanner('SURGE!', '#f59e00', 24, 0.92);
        if (this.cb.onBooster) this.cb.onBooster('wand');
        return true;
      }
      return false;
    }

    /** Power 4: Vacuum — sucks up to 6 clogging belt marbles (biggest color first) directly into ANY matching tray (front or deep!), freeing belt space with 100% parity! */
    useVacuum() {
      if (this.status !== 'playing' || this.paused) return false;
      const beltCounts = {};
      for (const b of this.beltSlots) {
        if (b && !b.incoming) beltCounts[b.color] = (beltCounts[b.color] || 0) + 1;
      }
      // Also consider funnel if belt has very few marbles
      if (Object.keys(beltCounts).length === 0) return false;

      // Sort clogging colors from most abundant to least abundant
      const colorsByLoad = Object.keys(beltCounts).sort((a, b) => beltCounts[b] - beltCounts[a]);
      const MAX_SUCK = 6;
      let sucked = 0;

      // Helper to find ANY tray with an open null hole matching `color` (front first, then deeper stack!)
      const findMatchingTray = (color) => {
        for (let c = 0; c < NUM_COLUMNS; c++) {
          const col = this.columns[c];
          if (col[0] && col[0].color === color) {
            for (let h = 0; h < HOLES_PER_TRAY; h++) if (col[0].holes[h] === null) return { c, idx: 0, h, tray: col[0] };
          }
        }
        for (let idx = 1; idx < 120; idx++) {
          let anyAtIdx = false;
          for (let c = 0; c < NUM_COLUMNS; c++) {
            const tr = this.columns[c][idx];
            if (!tr) continue;
            anyAtIdx = true;
            if (tr.color === color) {
              for (let h = 0; h < HOLES_PER_TRAY; h++) if (tr.holes[h] === null) return { c, idx, h, tray: tr };
            }
          }
          if (!anyAtIdx) break;
        }
        return null;
      };

      const completedDeep = [];
      for (const targetColor of colorsByLoad) {
        if (sucked >= MAX_SUCK) break;
        for (let i = 0; i < CONVEYOR_SLOTS && sucked < MAX_SUCK; i++) {
          const b = this.beltSlots[i];
          if (!b || b.incoming || b.color !== targetColor) continue;
          const match = findMatchingTray(targetColor);
          if (!match) break;

          const p = slotToPoint(this.layout, i + this.beltOffset);
          this.beltSlots[i] = null;
          const destX = this.layout.trayColsX[match.c] + this.layout.trayColW / 2;
          const destY = this.layout.trayAreaTop + Math.min(4, match.idx) * this.layout.trayStackStep + this.layout.trayH / 2;
          this.powerBeams.push({ sx: p.x, sy: p.y, dx: destX, dy: destY, color: '#33e6ff', t: 0, maxT: 0.42 });
          this._emitSparkles(p.x, p.y, '#9bf2ff', 9);
          this._emitRipple(p.x, p.y, '#33d6ff', 28);

          if (match.idx === 0) {
            // Front tray: launch gorgeous flying marble with comet trail!
            const h = this._reserveTrayHole(match.c, targetColor);
            if (h >= 0) this._launchBallToTray(p.x, p.y, targetColor, match.c, h, match.tray.id, 0.22 + sucked * 0.03);
          } else {
            // Deeper tray: pack straight inside & auto-complete if all 3 holes fill!
            match.tray.holes[match.h] = 'filled';
            match.tray.filled++;
            if (match.tray.filled >= HOLES_PER_TRAY) completedDeep.push(match.tray.id);
          }
          sucked++;
        }
      }

      if (sucked > 0) {
        // Remove any deeper trays completed by Vacuum cleanly (keeping exact parity + combo per tray!)
        if (completedDeep.length > 0) {
          const doneSet = new Set(completedDeep);
          for (let c = 0; c < NUM_COLUMNS; c++) {
            const col = this.columns[c];
            for (let idx = col.length - 1; idx >= 0; idx--) {
              if (doneSet.has(col[idx].id)) {
                col.splice(idx, 1);
                this.clearedTrays++;
                this._pushCombo();
                this._emitSparkles(this.layout.trayColsX[c] + this.layout.trayColW / 2, this.layout.trayAreaTop + this.layout.trayH / 2, '#9bf2ff', 10);
                if (this.cb.onTrayComplete) this.cb.onTrayComplete(this.comboCount);
              }
            }
          }
        }
        this.fullTimer = 0;
        this.boostersUsed++;
        this._onSilentPowerUse();
        this.screenShake = Math.max(this.screenShake, 4.5);
        this.powerFlash = { color: '#33e0ff', t: 0, maxT: 0.42 };
        this._pushCenterBanner(`VACUUM -${sucked}!`, '#009fd4', 22, 1.0);
        this._emitRipple(STAGE_W / 2, this.layout.belt.cy, '#33e6ff', 200);
        this._emitSparkles(STAGE_W / 2, this.layout.belt.cy, '#a8f6ff', 24);
        if (this.cb.onBooster) this.cb.onBooster('vacuum');
        return true;
      }
      return false;
    }

    /** New Booster 5: Hammer — cracks ALL Ice shells & reveals ALL Mystery crates (or pops 1 matching crate!) */
    useHammer() {
      if (this.status !== 'playing' || this.paused) return false;
      let hit = 0;
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const cell = this.grid[r][c];
          if (!cell || cell.kind !== 'block') continue;
          const p = this.cellCenter(r, c);
          if (cell.ice > 0) {
            cell.ice = 0;
            cell.scale = 1.24;
            cell.shake = 0.5;
            this._emitSparkles(p.x, p.y, '#b8f4ff', 12);
            this._emitRipple(p.x, p.y, '#7be8ff', this.layout.cellSize * 0.78);
            hit++;
          }
          if (cell.mystery && !cell.revealed) {
            cell.revealed = true;
            cell.scale = 1.24;
            this._emitSparkles(p.x, p.y, '#ffe666', 10);
            this._emitRipple(p.x, p.y, '#ffe666', this.layout.cellSize * 0.72);
            hit++;
          }
        }
      }
      if (hit === 0 && this.getQueuedBallCount() < MAX_ACTIVE_BOXES * BALLS_PER_BLOCK) {
        // Fallback so Hammer is ALWAYS rewarding when queue has room: burst 1 exposed matching crate!
        const want = new Set(this.columns.map((col) => col[0]?.color).filter(Boolean));
        let pick = null;
        for (let r = this.rows - 1; r >= 0 && !pick; r--) {
          for (let c = 0; c < this.cols && !pick; c++) {
            const cell = this.grid[r][c];
            if (cell && cell.kind === 'block' && cell.exposed && want.has(cell.color)) pick = { r, c };
          }
        }
        if (!pick) {
          for (let r = this.rows - 1; r >= 0 && !pick; r--) {
            for (let c = 0; c < this.cols && !pick; c++) {
              const cell = this.grid[r][c];
              if (cell && cell.kind === 'block' && cell.exposed) pick = { r, c };
            }
          }
        }
        if (pick) {
          const cell = this.grid[pick.r][pick.c];
          const center = this.cellCenter(pick.r, pick.c);
          const color = cell.color;
          this.grid[pick.r][pick.c] = null;
          this.clearedBlocks++;
          for (let i = 0; i < BALLS_PER_BLOCK; i++) {
            this.popTimers.push({
              delay: i * 0.022,
              x: center.x + ((i % 3) - 1) * (this.layout.cellSize * 0.2),
              y: center.y + (Math.floor(i / 3) - 1) * (this.layout.cellSize * 0.2),
              vx: (Math.random() - 0.5) * 140,
              vy: 45 + Math.random() * 65,
              color
            });
          }
          this._emitSparkles(center.x, center.y, '#ffe666', 16);
          this._emitRipple(center.x, center.y, '#ffe666', this.layout.cellSize * 1.0);
          this._applyGravityAndSpawn();
          this._refreshExposure();
          this._updateOnboardingHint();
          hit = 1;
        }
      }
      if (hit > 0) {
        this.screenShake = Math.max(this.screenShake, 5.6);
        this.powerFlash = { color: '#ffe04d', t: 0, maxT: 0.42 };
        this._pushCenterBanner('SMASH!', '#e67e00', 24, 0.92);
        this._emitRipple(STAGE_W / 2, this.layout.boardOuter.y + this.layout.boardOuter.h * 0.48, '#ffe666', 180);
        this.boostersUsed++;
        this._onSilentPowerUse();
        if (this.cb.onIceCrack) this.cb.onIceCrack();
        if (this.cb.onBooster) this.cb.onBooster('hammer');
      }
      return hit > 0;
    }

    _pushCenterBanner(text, color, size = 23, maxLife = 0.92) {
      const y = this.layout.belt.cy;
      // Clear overlapping center combo/banner text so two words never stack unreadably!
      this.popTexts = this.popTexts.filter((t) => Math.abs(t.y - y) > 18 || t.life > 0.25);
      this.popTexts.push({ text, x: STAGE_W / 2, y, isCombo: true, isBanner: true, life: 0, maxLife, color, size });
    }

    revive() {
      if (this.status !== 'fail' || this.revivesUsed >= 2) return false;
      this.status = 'playing';
      this.fullTimer = 0;
      this.revivedOnce = true;
      this.revivesUsed++;

      for (let i = 0; i < CONVEYOR_SLOTS; i++) {
        const b = this.beltSlots[i];
        if (!b || b.incoming) continue;
        const p = slotToPoint(this.layout, i + this.beltOffset);
        let placed = false;
        for (let c = 0; c < NUM_COLUMNS && !placed; c++) {
          const front = this.columns[c][0];
          if (front && front.color === b.color) {
            const h = this._reserveTrayHole(c, b.color);
            if (h >= 0) {
              this._launchBallToTray(p.x, p.y, b.color, c, h, front.id, 0.26);
              this.beltSlots[i] = null;
              placed = true;
            }
          }
        }
        if (!placed) {
          this.beltSlots[i] = null;
          const rx = this.layout.mouthX + (Math.random() - 0.5) * 140;
          const ry = this.layout.funnelY - 40 - Math.random() * 55;
          this.funnelBalls.push({
            id: b.id, color: b.color,
            x: rx, y: ry, prevX: rx, prevY: ry,
            vx: (Math.random() - 0.5) * 60, vy: -40, r: this.layout.ballR,
            squash: 0, squashVel: 0, squashAngle: 0,
            angle: 0, angularVel: (Math.random() - 0.5) * 6, lastBounce: 0
          });
        }
      }
      // Reorder helpful trays WITHOUT double-penalizing boostersUsed or AI skill score!
      this._shuffleInternal();
      if (this.cb.onBooster) this.cb.onBooster('revive');
      return true;
    }

    step(dt) {
      if (this.status === 'idle' || this.paused) return;
      // Keep particles/confetti alive on win, freeze timers & belt while fail/revive modal is open!
      if (this.status === 'fail') return;
      const isPlaying = this.status === 'playing';
      if (isPlaying) this.elapsed += dt;
      if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 18);
      if (this.queueFullFlash > 0) this.queueFullFlash = Math.max(0, this.queueFullFlash - dt * 2);
      if (this.powerFlash) {
        this.powerFlash.t += dt;
        if (this.powerFlash.t >= this.powerFlash.maxT) this.powerFlash = null;
      }
      for (let i = this.powerBeams.length - 1; i >= 0; i--) {
        this.powerBeams[i].t += dt;
        if (this.powerBeams[i].t >= this.powerBeams[i].maxT) this.powerBeams.splice(i, 1);
      }

      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const cell = this.grid[r][c];
          if (!cell) continue;
          if (cell.kind === 'portal' && cell.pulse > 0) cell.pulse = Math.max(0, cell.pulse - dt * 2.5);
          if (cell.kind === 'block') {
            if (cell.scale !== 1) cell.scale += (1 - cell.scale) * Math.min(1, dt * 15);
            if (cell.dropY < 0) {
              // Authentic gravity acceleration with bouncy landing squash!
              cell.dropVy = (cell.dropVy || 0) + 1650 * dt;
              cell.dropY += cell.dropVy * dt;
              if (cell.dropY >= 0) {
                cell.dropY = 0;
                const impact = Math.min(1, (cell.dropVy || 0) / 520);
                cell.dropVy = 0;
                if (!cell.hasLanded) {
                  cell.hasLanded = true;
                  cell.scale = 1 - 0.12 * impact;
                  if (impact > 0.35) {
                    const pc = this.cellCenter(r, c);
                    this._emitSparkles(pc.x, pc.y + this.layout.cellSize * 0.36, '#eef6ff', 3);
                  }
                }
              }
            } else if (cell.dropY !== 0) {
              cell.dropY *= Math.pow(0.001, dt);
              if (Math.abs(cell.dropY) < 0.5) cell.dropY = 0;
            }
            if (cell.shake > 0) cell.shake = Math.max(0, cell.shake - dt * 4.5);
          }
        }
      }
      if (this.blockedFlash) { this.blockedFlash.t -= dt; if (this.blockedFlash.t <= 0) this.blockedFlash = null; }
      if (this.comboTimer > 0) this.comboTimer = Math.max(0, this.comboTimer - dt);

      for (let c = 0; c < NUM_COLUMNS; c++) {
        if (this.columnAnim[c] > 0) { this.columnAnim[c] *= Math.pow(0.0005, dt); if (this.columnAnim[c] < 0.3) this.columnAnim[c] = 0; }
      }

      for (let i = this.popTimers.length - 1; i >= 0; i--) {
        const pt = this.popTimers[i];
        pt.delay -= dt;
        if (pt.delay <= 0) {
          this.funnelBalls.push({
            id: this.nextId++, color: pt.color, x: pt.x, y: pt.y,
            prevX: pt.x, prevY: pt.y, vx: pt.vx, vy: pt.vy, r: this.layout.ballR,
            squash: 0.42, squashVel: 0, squashAngle: Math.PI / 2,
            angle: Math.random() * Math.PI * 2, angularVel: (Math.random() - 0.5) * 8, lastBounce: 0
          });
          this.popTimers.splice(i, 1);
        }
      }

      // 3-Tier Belt Speed:
      //   1. Empty trail + empty funnel  -> SLOW / calm idle (0.75×)
      //   2. Any ball on trail (no queue)-> FAST (1.55×)
      //   3. Balls queued in upper funnel-> EXTRA FAST (2.30×)
      // Multiplied cleanly by subtle silent AI bias.
      const qLoad = this.getQueuedBallCount();
      const beltOcc = this.getBeltOccupiedCount();
      const targetMult = qLoad >= 1 ? 2.30 : (beltOcc >= 1 ? 1.55 : 0.75);
      const safeBias = Number.isFinite(this.liveDiffBias) ? Math.max(-0.4, Math.min(0.4, this.liveDiffBias)) : 0;
      const liveSpeedFactor = Math.max(0.75, Math.min(1.25, 1 + safeBias * 0.32));
      const targetSpeed = Math.max(0.15, Math.min(3.0, targetMult * liveSpeedFactor)) * this.baseBeltSpeed;
      const damp = qLoad >= 1 ? 9.0 : (beltOcc >= 1 ? 6.5 : 4.0);
      this.beltSpeed += (targetSpeed - this.beltSpeed) * Math.min(1, dt * damp);
      this.speedMultiplier = this.beltSpeed / this.baseBeltSpeed;

      this.beltOffset = wrapMod(this.beltOffset + this.beltSpeed * dt, CONVEYOR_SLOTS);

      // Decay belt ball settle spring bounces
      for (let i = 0; i < CONVEYOR_SLOTS; i++) {
        const b = this.beltSlots[i];
        if (b && b.settle > 0) b.settle = Math.max(0, b.settle - dt * 5.2);
      }

      this._stepFunnelBalls(dt);
      this._feedBeltFromFunnel();
      this._stepBeltEntering(dt);
      this._collectMatchingFromBelt();
      this._stepFlyingBalls(dt);

      for (let i = this.completingTrays.length - 1; i >= 0; i--) {
        this.completingTrays[i].t += dt * 2.55; // Smooth 4-stage ClearSquash -> ClearLift -> ClearHold -> ClearExit!
        if (this.completingTrays[i].t >= 1) this.completingTrays.splice(i, 1);
      }

      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        rp.life += dt;
        if (rp.life >= rp.maxLife) this.ripples.splice(i, 1);
        else rp.r = 6 + (rp.life / rp.maxLife) * (rp.maxR - 6);
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) { this.particles.splice(i, 1); continue; }
        p.vy += (p.kind === 'confetti' ? 280 : 210) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'confetti') { p.vx *= 0.992; p.rot += p.vrot * dt; }
      }

      for (let i = this.popTexts.length - 1; i >= 0; i--) {
        const t = this.popTexts[i];
        t.life += dt;
        if (!t.isCombo) t.y -= 28 * dt; // combo stays locked neatly in belt corridor (zero drift onto balls!)
        if (t.life >= t.maxLife) this.popTexts.splice(i, 1);
      }

      if (this.status === 'playing') {
        const ratio = this.getBeltOccupiedCount() / CONVEYOR_SLOTS;
        if (ratio > this.peakBeltRatio) this.peakBeltRatio = ratio;
        this.liveBeltAvg = this.liveBeltAvg === 0 ? ratio : this.liveBeltAvg * 0.992 + ratio * 0.008;
        // Run upgraded silent in-game pattern & future-move analyzer every 1.6s!
        this.aiTimer += dt;
        if (this.aiTimer >= 1.6) {
          this.aiTimer = 0;
          this._runSilentInGameDirector();
        }
        const traysLeft = this.columns.reduce((s, col) => s + col.length, 0);
        if (traysLeft === 0 && this.flyingBalls.length === 0) {
          this.status = 'win';
          this._emitConfetti();
          if (this.cb.onWin) this.cb.onWin(this.levelNum, this.maxCombo);
        } else if (this.getBeltOccupiedCount() >= CONVEYOR_SLOTS && this.beltEntering.length === 0 && this.flyingBalls.length === 0) {
          if (!this._hasBeltMatch()) {
            this.fullTimer += dt;
            if (this.fullTimer >= 1.15) {
              this.status = 'fail';
              if (this.cb.onFail) this.cb.onFail();
            }
          } else this.fullTimer = 0;
        } else this.fullTimer = 0;
      }
    }

    /**
     * Silent Power-Up Counter-Response (100% invisible — zero UI/popups).
     * When a player uses a power-up (and is NOT in 10+ retry mercy), silently raises
     * tension slightly & predicts a smart counter-order on UNSEEN deeper trays (idx >= 5)!
     */
    _onSilentPowerUse() {
      if (this.mercyActive) return;
      this.powerPressure = Math.min(8, this.powerPressure + 1);
      this.liveDiffBias = Math.min(0.36, this.liveDiffBias + 0.055);
      this._runSilentInGameDirector(true);
    }

    /**
     * Upgraded Silent Real-Time In-Game Adaptive AI Director (100% invisible — ZERO UI/popups).
     * Combines past-level predicted pattern, live power-up pressure, tap tempo, belt trend,
     * combo momentum & 2-move future lookahead. Only swaps UNSEEN trays (idx >= 5!) so
     * players NEVER see visible trays morphing, while keeping 100% parity & solvability!
     */
    _runSilentInGameDirector(fromPowerUse = false) {
      const beltOcc = this.getBeltOccupiedCount();
      const beltTrend = beltOcc - this.prevBeltOcc;
      this.prevBeltOcc = beltOcc;
      const accuracy = this.totalPopTaps > 0 ? this.matchingTaps / this.totalPopTaps : 0.65;
      const fastPlayer = this.totalPopTaps >= 3 && this.avgTapInterval <= 1.35;
      const hesitating = this.totalPopTaps >= 3 && this.avgTapInterval >= 3.2;

      const exposedColors = {};
      const buriedColors = {};
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const cell = this.grid[r][c];
          if (!cell || cell.kind !== 'block') continue;
          if (cell.exposed) exposedColors[cell.color] = (exposedColors[cell.color] || 0) + 1;
          else buriedColors[cell.color] = (buriedColors[cell.color] || 0) + 1;
        }
      }
      const beltColors = {};
      let maxBeltColor = null, maxBeltCount = 0;
      for (const b of this.beltSlots) {
        if (b && !b.incoming) {
          beltColors[b.color] = (beltColors[b.color] || 0) + 1;
          if (beltColors[b.color] > maxBeltCount) { maxBeltCount = beltColors[b.color]; maxBeltColor = b.color; }
        }
      }

      // 2-move future coverage across visible front trays
      let frontCoverage = 0;
      for (let c = 0; c < NUM_COLUMNS; c++) {
        const f = this.columns[c][0];
        if (f && (beltColors[f.color] || exposedColors[f.color])) frontCoverage++;
      }

      const helpThreshold = this.mercyActive ? 10 : 15;
      const struggling = !fromPowerUse && (
        beltOcc >= helpThreshold
        || (beltTrend >= 4 && beltOcc >= 12)
        || (this.totalPopTaps >= 4 && accuracy < 0.46)
        || (hesitating && frontCoverage <= 1)
      );
      const pastAggressive = this.adaptivePattern === 'Power-Heavy' || this.adaptivePattern === 'Fast-Rising';
      const dominating = !this.mercyActive && (
        fromPowerUse
        || this.powerPressure >= 1
        || pastAggressive
        || (this.totalPopTaps >= 3 && (accuracy >= 0.72 || this.comboCount >= 3 || fastPlayer) && this.liveBeltAvg <= 0.62 && beltOcc <= 12)
      );

      // STRICT UNSEEN BOUNDARY: renderer shows indices 0..4, so silent AI ONLY reorders idx >= 5!
      const UNSEEN_START = 5;

      if (struggling) {
        const floorBias = this.mercyActive ? -0.35 : -0.28;
        this.liveDiffBias = Math.max(floorBias, this.liveDiffBias - (this.mercyActive ? 0.09 : 0.05));
        if (this.powerPressure > 0) this.powerPressure = Math.max(0, this.powerPressure - 1);
        let bestCol = -1, bestIdx = -1, bestScore = 0;
        for (let c = 0; c < NUM_COLUMNS; c++) {
          const col = this.columns[c];
          if (col.length <= UNSEEN_START + 1) continue;
          const slotScore = (beltColors[col[UNSEEN_START].color] || 0) * 4 + (exposedColors[col[UNSEEN_START].color] || 0) * 1.5;
          for (let j = UNSEEN_START + 1; j < col.length; j++) {
            const sc = (beltColors[col[j].color] || 0) * 4 + (exposedColors[col[j].color] || 0) * 1.5
              + (this.mercyActive && maxBeltColor && col[j].color === maxBeltColor ? 6 : 0);
            if (sc > slotScore + 1.5 && sc > bestScore) {
              bestScore = sc; bestCol = c; bestIdx = j;
            }
          }
        }
        if (bestCol >= 0) {
          const col = this.columns[bestCol];
          [col[UNSEEN_START], col[bestIdx]] = [col[bestIdx], col[UNSEEN_START]];
          this.liveAdjustCount++;
        }
      } else if (dominating) {
        const boost = fromPowerUse ? 0.0 : (this.powerPressure >= 1 ? 0.04 : 0.03);
        this.liveDiffBias = Math.min(0.36, this.liveDiffBias + boost);
        // Future-move prediction: surface a buried/bottleneck color into UNSEEN idx=5 for subtle upcoming suspense!
        for (let attempt = 0; attempt < NUM_COLUMNS; attempt++) {
          const colIdx = (Math.floor(this.elapsed * 3) + attempt) % NUM_COLUMNS;
          const col = this.columns[colIdx];
          if (!col || col.length <= UNSEEN_START + 1) continue;
          let swapped = false;
          let bestIdx = -1, bestRisk = -999;
          for (let j = UNSEEN_START + 1; j < col.length; j++) {
            const cand = col[j].color;
            // Higher risk = more buried & less immediately exposed/on-belt (creates clever upcoming tension!)
            const risk = (buriedColors[cand] || 0) * 2.5 - (exposedColors[cand] || 0) * 2 - (beltColors[cand] || 0) * 3;
            if (risk > bestRisk && risk > 0) { bestRisk = risk; bestIdx = j; }
          }
          if (bestIdx > UNSEEN_START) {
            [col[UNSEEN_START], col[bestIdx]] = [col[bestIdx], col[UNSEEN_START]];
            this.liveAdjustCount++;
            swapped = true;
          }
          if (swapped) break;
        }
      } else {
        this.liveDiffBias *= 0.88;
      }
    }

    _hasBeltMatch() {
      for (const b of this.beltSlots) {
        if (!b || b.incoming) continue;
        for (let c = 0; c < NUM_COLUMNS; c++) {
          const f = this.columns[c][0];
          if (f && f.color === b.color && f.filled + f.reserved < HOLES_PER_TRAY) return true;
        }
      }
      return false;
    }

    _stepFunnelBalls(dt) {
      const L = this.layout;
      const bOut = L.boardOuter;
      const leftWall = bOut.x + 12;
      const rightWall = bOut.x + bOut.w - 12;
      const topWall = bOut.y + 12;
      const slopeStartY = bOut.y + bOut.h - 68;
      const spoutLeft = L.mouthX - L.spoutW / 2 + 5;
      const spoutRight = L.mouthX + L.spoutW / 2 - 5;
      const maxBottom = L.funnelY + L.spoutH - 5;

      // Exact unit inward normals for the left & right sloped funnel walls
      const dxL = spoutLeft - leftWall;
      const dyL = L.funnelY - slopeStartY;
      const lenL = Math.hypot(dxL, dyL) || 1;
      const nxL = dyL / lenL;
      const nyL = -dxL / lenL;
      const nxR = -nxL;
      const nyR = nyL;

      const triggerBounce = (ball, nx, ny, impactSpeed) => {
        if (impactSpeed < 50) return;
        const amt = Math.min(1, impactSpeed / 250);
        if (amt > Math.abs(ball.squash || 0) * 0.65) {
          ball.squash = amt;
          ball.squashVel = -amt * 4.5;
          ball.squashAngle = Math.atan2(ny, nx);
        }
        if (impactSpeed > 130 && this.elapsed - (ball.lastBounce || 0) > 0.14) {
          ball.lastBounce = this.elapsed;
          this.ripples.push({
            x: ball.x - nx * ball.r * 0.85,
            y: ball.y - ny * ball.r * 0.85,
            r: 2.5,
            maxR: 13 + amt * 9,
            color: '#9fc5ff',
            life: 0,
            maxLife: 0.24
          });
        }
      };

      // Update motion-trail anchors & damped harmonic squash-and-stretch spring once per frame
      for (const ball of this.funnelBalls) {
        ball.prevX = ball.x;
        ball.prevY = ball.y;
        const sq = ball.squash || 0;
        const sqV = (ball.squashVel || 0) + (-sq * 190 - (ball.squashVel || 0) * 14) * dt;
        ball.squashVel = sqV;
        ball.squash = Math.max(-0.35, Math.min(1.0, sq + sqV * dt));
        if (Math.abs(ball.squash) < 0.008 && Math.abs(ball.squashVel) < 0.05) {
          ball.squash = 0; ball.squashVel = 0;
        }
      }

      // 2-Substep integration prevents fast-bursting marbles from tunneling through slopes or each other!
      const SUBSTEPS = 2;
      const subDt = dt / SUBSTEPS;
      const n = this.funnelBalls.length;

      for (let sub = 0; sub < SUBSTEPS; sub++) {
        for (const ball of this.funnelBalls) {
          ball.vy += 880 * subDt;
          ball.vx *= Math.pow(0.697, subDt);
          ball.x += ball.vx * subDt;
          ball.y += ball.vy * subDt;
          ball.angle = (ball.angle || 0) + (ball.angularVel || 0) * subDt;
          ball.angularVel = (ball.angularVel || 0) * Math.pow(0.16, subDt);

          // Vertical outer side walls
          if (ball.x - ball.r < leftWall) {
            ball.x = leftWall + ball.r;
            const imp = Math.abs(ball.vx);
            ball.vx = imp * 0.58;
            ball.angularVel = ball.vy / ball.r;
            triggerBounce(ball, 1, 0, imp);
          }
          if (ball.x + ball.r > rightWall) {
            ball.x = rightWall - ball.r;
            const imp = Math.abs(ball.vx);
            ball.vx = -imp * 0.58;
            ball.angularVel = -ball.vy / ball.r;
            triggerBounce(ball, -1, 0, imp);
          }
          if (ball.y - ball.r < topWall) {
            ball.y = topWall + ball.r;
            const imp = Math.abs(ball.vy);
            ball.vy = imp * 0.45;
            triggerBounce(ball, 0, 1, imp);
          }

          // Angled funnel slopes with normal reflection + ALWAYS-active downhill flow (zero slope stalling!)
          if (ball.y > slopeStartY - ball.r && ball.y <= L.funnelY + 2) {
            const t = Math.max(0, Math.min(1, (ball.y - slopeStartY) / (L.funnelY - slopeStartY)));
            const slopeXLeft = leftWall + t * (spoutLeft - leftWall);
            const slopeXRight = rightWall - t * (rightWall - spoutRight);

            const distL = (ball.x - slopeXLeft) * nxL;
            if (distL < ball.r + 18) {
              // Continuous gentle downhill roll even when resting calmly on the shallow slope!
              ball.vx += 560 * subDt;
              ball.vy += 120 * subDt;
            }
            if (distL < ball.r) {
              const pen = ball.r - distL;
              ball.x += nxL * pen;
              ball.y += nyL * pen;
              const vn = ball.vx * nxL + ball.vy * nyL;
              if (vn < 0) {
                const imp = -vn;
                const rest = imp > 85 ? 0.50 : 0.10;
                ball.vx -= (1 + rest) * vn * nxL;
                ball.vy -= (1 + rest) * vn * nyL;
                const vt = ball.vx * (-nyL) + ball.vy * nxL;
                ball.angularVel = vt / Math.max(6, ball.r);
                triggerBounce(ball, nxL, nyL, imp);
              }
            }

            const distR = (slopeXRight - ball.x) * (-nxR);
            if (distR < ball.r + 18) {
              // Continuous gentle downhill roll even when resting calmly on the shallow slope!
              ball.vx -= 560 * subDt;
              ball.vy += 120 * subDt;
            }
            if (distR < ball.r) {
              const pen = ball.r - distR;
              ball.x += nxR * pen;
              ball.y += nyR * pen;
              const vn = ball.vx * nxR + ball.vy * nyR;
              if (vn < 0) {
                const imp = -vn;
                const rest = imp > 85 ? 0.50 : 0.10;
                ball.vx -= (1 + rest) * vn * nxR;
                ball.vy -= (1 + rest) * vn * nyR;
                const vt = ball.vx * (-nyR) + ball.vy * nxR;
                ball.angularVel = vt / Math.max(6, ball.r);
                triggerBounce(ball, nxR, nyR, imp);
              }
            }
          }

          // Anti-arch spout singulation: gently funnels the throat zone downward so 2 marbles never jam side-by-side!
          if (ball.y > L.funnelY - 40 && Math.abs(ball.x - L.mouthX) < 52) {
            const dxM = L.mouthX - ball.x;
            ball.vx += dxM * 12 * subDt;
            ball.vy += 420 * subDt;
          }

          // Spout throat floor
          if (ball.y + ball.r > maxBottom) {
            ball.y = maxBottom - ball.r;
            const imp = Math.abs(ball.vy);
            ball.vy = imp > 70 ? -imp * 0.32 : 0;
            ball.vx *= 0.89;
            ball.angularVel = ball.vx / Math.max(6, ball.r);
            triggerBounce(ball, 0, -1, imp);
            if (ball.x - ball.r < spoutLeft) ball.x = spoutLeft + ball.r;
            if (ball.x + ball.r > spoutRight) ball.x = spoutRight - ball.r;
          }
        }

        // Elastic marble-marble separation + wall re-clamp (2 iters per substep = 4 effective iters!)
        for (let it = 0; it < 2; it++) {
          for (let i = 0; i < n; i++) {
            const a = this.funnelBalls[i];
            for (let j = i + 1; j < n; j++) {
              const b = this.funnelBalls[j];
              const dx = b.x - a.x, dy = b.y - a.y;
              const md = a.r + b.r + 0.8;
              const d2 = dx * dx + dy * dy;
              if (d2 > 0.0001 && d2 < md * md) {
                const d = Math.sqrt(d2), ov = (md - d) * 0.52;
                const nx = dx / d, ny = dy / d;
                a.x -= nx * ov; a.y -= ny * ov; b.x += nx * ov; b.y += ny * ov;
                const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
                if (vn < 0) {
                  const rest = -vn > 80 ? 0.54 : 0.25;
                  const im = -(1 + rest) * vn * 0.5;
                  a.vx -= im * nx; a.vy -= im * ny; b.vx += im * nx; b.vy += im * ny;
                  const vt = (b.vx - a.vx) * (-ny) + (b.vy - a.vy) * nx;
                  a.angularVel += (vt * 0.15) / a.r;
                  b.angularVel -= (vt * 0.15) / b.r;
                  if (sub === 0 && it === 0 && -vn > 115) {
                    triggerBounce(a, -nx, -ny, -vn * 0.65);
                    triggerBounce(b, nx, ny, -vn * 0.65);
                  }
                }
              }
            }
          }
          for (let i = 0; i < n; i++) {
            const ball = this.funnelBalls[i];
            if (ball.x - ball.r < leftWall) ball.x = leftWall + ball.r;
            if (ball.x + ball.r > rightWall) ball.x = rightWall - ball.r;
            if (ball.y - ball.r < topWall) ball.y = topWall + ball.r;
            if (ball.y + ball.r > maxBottom) ball.y = maxBottom - ball.r;
            if (ball.y > slopeStartY) {
              const t = Math.max(0, Math.min(1, (ball.y - slopeStartY) / (L.funnelY - slopeStartY)));
              const sxL = leftWall + t * (spoutLeft - leftWall);
              const sxR = rightWall - t * (rightWall - spoutRight);
              if (ball.x - ball.r < sxL) ball.x = sxL + ball.r;
              if (ball.x + ball.r > sxR) ball.x = sxR - ball.r;
            }
          }
        }
      }
    }

    /** Smooth, zero-jam spout-to-belt intake: fills EVERY open slot passing underneath! */
    _feedBeltFromFunnel() {
      if (!this.funnelBalls.length) return;
      const L = this.layout;

      // Pick the deepest, closest marble in the spout throat zone (breaks granular arching!)
      let bestIdx = -1, bestScore = Infinity;
      for (let i = 0; i < this.funnelBalls.length; i++) {
        const fb = this.funnelBalls[i];
        if (fb.y < L.funnelY - 36 || Math.abs(fb.x - L.mouthX) > 40) continue;
        const d = Math.hypot((fb.x - L.mouthX) * 0.85, fb.y - (L.funnelY + 18));
        // Strongly prioritize marbles lower down in the throat
        const score = d - Math.max(0, fb.y - (L.funnelY - 12)) * 0.9;
        if (score < bestScore) { bestScore = score; bestIdx = i; }
      }
      if (bestIdx < 0) return;

      // Generous top-rail slot matching so zero empty slots slip past at 2.0× Turbo speed!
      let targetSlot = -1, minDx = 29;
      for (let i = 0; i < CONVEYOR_SLOTS; i++) {
        if (this.beltSlots[i] !== null) continue;
        const p = slotToPoint(L, i + this.beltOffset);
        if (p.rail !== 'top') continue;
        const dx = Math.abs(p.x - L.mouthX);
        if (dx < minDx) { minDx = dx; targetSlot = i; }
      }
      if (targetSlot >= 0) {
        const fb = this.funnelBalls.splice(bestIdx, 1)[0];
        this.beltSlots[targetSlot] = { id: fb.id, color: fb.color, incoming: true, settle: 0 };
        this.beltEntering.push({
          id: fb.id,
          slotIdx: targetSlot,
          color: fb.color,
          sx: fb.x,
          sy: fb.y,
          t: 0,
          dur: 0.085 // brisk silky vertical drop right into the moving socket!
        });
      }
    }

    _stepBeltEntering(dt) {
      for (let i = this.beltEntering.length - 1; i >= 0; i--) {
        const e = this.beltEntering[i];
        e.t += dt / e.dur;
        if (e.t >= 1) {
          const slot = this.beltSlots[e.slotIdx];
          if (slot && slot.id === e.id) {
            slot.incoming = false;
            slot.settle = 1.0; // satisfying magnetic lock-in micro bounce!
            if (this.cb.onBeltDrop) this.cb.onBeltDrop();
          }
          this.beltEntering.splice(i, 1);
        }
      }
    }

    _collectMatchingFromBelt() {
      const L = this.layout;
      for (let i = 0; i < CONVEYOR_SLOTS; i++) {
        const ball = this.beltSlots[i];
        if (!ball || ball.incoming) continue;
        const p = slotToPoint(L, i + this.beltOffset);
        if (p.rail !== 'bottom') continue;
        for (let c = 0; c < NUM_COLUMNS; c++) {
          const front = this.columns[c][0];
          if (!front || front.color !== ball.color) continue;
          if (Math.abs(p.x - (L.trayColsX[c] + L.trayColW / 2)) <= L.trayColW * 0.56) {
            const h = this._reserveTrayHole(c, ball.color);
            if (h >= 0) {
              this.beltSlots[i] = null;
              this._launchBallToTray(p.x, p.y, ball.color, c, h, front.id, 0.21);
              break;
            }
          }
        }
      }
    }

    _stepFlyingBalls(dt) {
      for (let i = this.flyingBalls.length - 1; i >= 0; i--) {
        const fb = this.flyingBalls[i];
        fb.t += dt / fb.dur;
        if (fb.t < 1) continue;
        this.flyingBalls.splice(i, 1);
        const col = this.columns[fb.colIdx];
        if (!col || !col.length || col[0].id !== fb.trayId) {
          // Safety net: return ball to funnel instead of ever silently deleting it!
          this.funnelBalls.push({
            id: this.nextId++, color: fb.color,
            x: this.layout.mouthX, y: this.layout.funnelY - 40,
            prevX: this.layout.mouthX, prevY: this.layout.funnelY - 40,
            vx: 0, vy: 20, r: this.layout.ballR,
            squash: 0, squashVel: 0, squashAngle: 0, angle: 0, angularVel: 0, lastBounce: 0
          });
          continue;
        }
        const tray = col[0];
        tray.holes[fb.holeIdx] = 'filled';
        tray.filled++;
        tray.reserved = Math.max(0, tray.reserved - 1);
        if (this.cb.onBallSnap) this.cb.onBallSnap(tray.filled - 1);
        const hp = this._trayHolePoint(fb.colIdx, fb.holeIdx);
        const pal = Levels.PALETTE[tray.color];
        this._emitRipple(hp.x, hp.y, pal ? pal.hi : '#fff', 18);
        this._emitSparkles(hp.x, hp.y, null, 5, tray.color);

        if (tray.filled >= HOLES_PER_TRAY) {
          col.shift();
          this.clearedTrays++;
          this.columnAnim[fb.colIdx] = this.layout.trayStackStep;
          this.completingTrays.push({ colIdx: fb.colIdx, color: tray.color, x: this.layout.trayColsX[fb.colIdx], y: this.layout.trayAreaTop, t: 0 });
          this._emitRipple(this.layout.trayColsX[fb.colIdx] + this.layout.trayColW / 2, this.layout.trayAreaTop + this.layout.trayH / 2, '#fff', 44);
          this._emitSparkles(this.layout.trayColsX[fb.colIdx] + this.layout.trayColW / 2, this.layout.trayAreaTop + this.layout.trayH / 2, null, 15, tray.color);
          this._pushCombo();
          if (this.cb.onTrayComplete) this.cb.onTrayComplete(this.comboCount);
        }
      }
    }

    getSnapshot() {
      return {
        levelNum: this.levelNum, status: this.status, paused: this.paused,
        activeBoxes: this.getActiveBoxCount(), maxActiveBoxes: MAX_ACTIVE_BOXES,
        queuedBalls: this.getQueuedBallCount(),
        beltOccupied: this.getBeltOccupiedCount(), beltCapacity: CONVEYOR_SLOTS,
        speedMultiplier: Number(this.speedMultiplier.toFixed(2)),
        clearedBlocks: this.clearedBlocks, totalBlocks: this.totalBlocks,
        clearedTrays: this.clearedTrays, totalTrays: this.totalTrays,
        comboCount: this.comboCount, maxCombo: this.maxCombo,
        boostersUsed: this.boostersUsed, revivesUsed: this.revivesUsed,
        peakBeltRatio: Number(this.peakBeltRatio.toFixed(2)),
        liveDiffBias: Number(this.liveDiffBias.toFixed(2)),
        liveAdjustCount: this.liveAdjustCount,
        powerPressure: this.powerPressure,
        mercyActive: this.mercyActive
      };
    }
  }

  return { MAX_ACTIVE_BOXES, STAGE_W, STAGE_H, CONVEYOR_SLOTS, HOLES_PER_TRAY, NUM_COLUMNS, slotToPoint, computeLayout, GameEngine };
});

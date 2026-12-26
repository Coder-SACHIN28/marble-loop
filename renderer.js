/* Marble Loop — Glossy Clean Toy-Jewel Renderer (Zero Symbol Clutter, Smooth Drop, Spinning Gears & Turbo FX) */
(function (root) {
  'use strict';

  const { PALETTE, HOLES_PER_TRAY, NUM_COLUMNS, CONVEYOR_SLOTS } = root.OrbFoundryLevels;
  const { MAX_ACTIVE_BOXES, STAGE_W, STAGE_H, slotToPoint } = root.OrbFoundryEngine;

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  const THEMES = {
    royal: { beltTop: '#6a82a6', beltMid: '#415573', beltBot: '#283850', rim: '#f2f7ff', rail: '#e0eaf7', hopperMid: '#cfe0ff', hopperBot: '#b0cbff' },
    candy: { beltTop: '#e87ab8', beltMid: '#b53f8a', beltBot: '#7a205c', rim: '#ffe6f4', rail: '#ffd6ec', hopperMid: '#ffd6ee', hopperBot: '#ffb3df' },
    ocean: { beltTop: '#3cb9c9', beltMid: '#157c96', beltBot: '#0b4b63', rim: '#e0fbff', rail: '#c9f6ff', hopperMid: '#c7f0ff', hopperBot: '#94ddf5' },
    neon:  { beltTop: '#5b5ce6', beltMid: '#2e2b8c', beltBot: '#181452', rim: '#52ffdf', rail: '#b5fff1', hopperMid: '#d8d9ff', hopperBot: '#a9b4ff' },
    gold:  { beltTop: '#e5b84b', beltMid: '#a87816', beltBot: '#6b4908', rim: '#fff4c9', rail: '#ffeaa1', hopperMid: '#ffefbd', hopperBot: '#ffd980' }
  };

  class CanvasRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.scale = 1;
      this.offsetX = 0;
      this.offsetY = 0;
      this.hoverCell = null;
      this.themeId = 'royal';
      this.dpr = 1;
      this.cssW = 1;
      this.cssH = 1;
      // Soft ambient floating sparkles inside the hopper for living polish!
      this.motes = Array.from({ length: 12 }, (_, i) => ({
        x: 42 + ((i * 67) % 336),
        y: 30 + ((i * 43) % 280),
        r: 1.5 + (i % 3) * 0.9,
        sp: 0.4 + (i % 4) * 0.18,
        ph: i * 1.1
      }));
      // Preload optional glossy 3D Combo_*.png sprites only on explicit ?rea=1 opt-in (0 404s on clean clones & GitHub Pages!)
      this.comboImgs = {};
      const optInRea = (() => {
        try {
          if (new URLSearchParams(root.location?.search || '').get('rea') === '1') return true;
          return root.localStorage?.getItem('ml_rea') === '1';
        } catch { return false; }
      })();
      if (optInRea && root.location?.protocol?.startsWith('http')) {
        for (const w of ['Nice', 'Great', 'Awesome', 'Amazing', 'Perfect']) {
          const img = new Image();
          img.src = `./assets_rea/sprites/Combo_${w}.png`;
          this.comboImgs[w + '!'] = img;
        }
      }
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.cssW = Math.max(100, rect.width);
      this.cssH = Math.max(160, rect.height);
      this.dpr = Math.min(2.5, root.devicePixelRatio || 1);
      this.canvas.width = Math.round(this.cssW * this.dpr);
      this.canvas.height = Math.round(this.cssH * this.dpr);
      this.canvas.style.width = `${this.cssW}px`;
      this.canvas.style.height = `${this.cssH}px`;
      this.scale = Math.min(this.cssW / STAGE_W, this.cssH / STAGE_H);
      this.offsetX = (this.cssW - STAGE_W * this.scale) / 2;
      this.offsetY = (this.cssH - STAGE_H * this.scale) / 2;
    }

    clientToStage(cx, cy) {
      const r = this.canvas.getBoundingClientRect();
      return { x: (cx - r.left - this.offsetX) / this.scale, y: (cy - r.top - this.offsetY) / this.scale };
    }

    render(engine) {
      if (!engine || !engine.layout) return;
      const ctx = this.ctx;
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.cssW, this.cssH);

      const shakeX = engine.screenShake > 0 ? Math.sin(engine.elapsed * 72) * engine.screenShake : 0;
      const shakeY = engine.screenShake > 0 ? Math.cos(engine.elapsed * 64) * engine.screenShake * 0.6 : 0;
      ctx.translate(this.offsetX + shakeX * this.scale, this.offsetY + shakeY * this.scale);
      ctx.scale(this.scale, this.scale);

      const L = engine.layout;
      this._drawHopper(ctx, engine, L);
      this._drawAmbientMotes(ctx, engine.elapsed);
      this._drawBoardCells(ctx, engine, L);
      this._drawDispatchBar(ctx, engine, L);
      this._drawTrayWell(ctx, L);
      this._drawConveyor(ctx, engine, L);
      this._drawFunnelBalls(ctx, engine);
      this._drawBeltBalls(ctx, engine, L);
      this._drawBeltEntering(ctx, engine, L);
      this._drawTrayColumns(ctx, engine, L);
      this._drawCompletingTrays(ctx, engine, L);
      this._drawFlyingBalls(ctx, engine);
      this._drawRipples(ctx, engine);
      this._drawPowerBeams(ctx, engine);
      this._drawHintRing(ctx, engine, L);
      this._drawParticles(ctx, engine);
      this._drawPowerFlash(ctx, engine);
      this._drawPopTexts(ctx, engine);

      ctx.restore();
    }

    _drawHopper(ctx, engine, L) {
      const b = L.boardOuter;
      const slopeY = b.y + b.h - 68;
      const spL = L.mouthX - L.spoutW / 2;
      const spR = L.mouthX + L.spoutW / 2;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(b.x + b.r, b.y);
      ctx.lineTo(b.x + b.w - b.r, b.y);
      ctx.quadraticCurveTo(b.x + b.w, b.y, b.x + b.w, b.y + b.r);
      ctx.lineTo(b.x + b.w, slopeY - 8);
      ctx.quadraticCurveTo(b.x + b.w, slopeY + 4, b.x + b.w - 14, slopeY + 10);
      ctx.lineTo(spR, L.funnelY + 2);
      ctx.lineTo(spR, L.funnelY + L.spoutH + 10);
      ctx.lineTo(spL, L.funnelY + L.spoutH + 10);
      ctx.lineTo(spL, L.funnelY + 2);
      ctx.lineTo(b.x + 14, slopeY + 10);
      ctx.quadraticCurveTo(b.x, slopeY + 4, b.x, slopeY - 8);
      ctx.lineTo(b.x, b.y + b.r);
      ctx.quadraticCurveTo(b.x, b.y, b.x + b.r, b.y);
      ctx.closePath();

      // Soft cobalt drop shadow & crisp white pearl outer frame
      ctx.shadowColor = 'rgba(10, 26, 70, 0.34)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      const th = THEMES[this.themeId] || THEMES.royal;
      const outer = ctx.createLinearGradient(0, b.y, 0, L.funnelY);
      outer.addColorStop(0, '#eef5ff');
      outer.addColorStop(0.5, th.hopperMid);
      outer.addColorStop(1, th.hopperBot);
      ctx.fillStyle = outer;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Clean bright porcelain inner bowl matching linear funnel slope pixel-for-pixel!
      const p = 8;
      ctx.beginPath();
      ctx.moveTo(b.x + b.r, b.y + p);
      ctx.lineTo(b.x + b.w - b.r, b.y + p);
      ctx.quadraticCurveTo(b.x + b.w - p, b.y + p, b.x + b.w - p, b.y + b.r);
      ctx.lineTo(b.x + b.w - p, slopeY - 8);
      ctx.quadraticCurveTo(b.x + b.w - p, slopeY + 2, b.x + b.w - 18, slopeY + 8);
      ctx.lineTo(spR - 5, L.funnelY - 2);
      ctx.lineTo(spR - 5, L.funnelY + L.spoutH + 12);
      ctx.lineTo(spL + 5, L.funnelY + L.spoutH + 12);
      ctx.lineTo(spL + 5, L.funnelY - 2);
      ctx.lineTo(b.x + 18, slopeY + 8);
      ctx.quadraticCurveTo(b.x + p, slopeY + 2, b.x + p, slopeY - 8);
      ctx.lineTo(b.x + p, b.y + b.r);
      ctx.quadraticCurveTo(b.x + p, b.y + p, b.x + b.r, b.y + p);
      ctx.closePath();

      const ig = ctx.createLinearGradient(0, b.y, 0, L.funnelY);
      ig.addColorStop(0, '#eef4ff');
      ig.addColorStop(0.18, '#ffffff');
      ig.addColorStop(1, '#f4f8ff');
      ctx.fillStyle = ig;
      ctx.fill();

      // Subtle glowing intake stream guide when marbles are actively flowing down the spout!
      if (engine.speedMultiplier > 1.15) {
        const gA = Math.min(0.45, (engine.speedMultiplier - 1.0) * 0.42);
        const sg = ctx.createLinearGradient(0, L.funnelY - 38, 0, L.funnelY + L.spoutH);
        sg.addColorStop(0, 'rgba(255, 198, 66, 0)');
        sg.addColorStop(1, `rgba(255, 178, 36, ${gA})`);
        ctx.fillStyle = sg;
        ctx.fillRect(spL + 6, L.funnelY - 38, L.spoutW - 12, L.spoutH + 38);
      }

      // Soft recessed grid mat
      ctx.fillStyle = 'rgba(72, 118, 210, 0.08)';
      roundRect(ctx, L.gridX - 7, L.gridY - 7, L.gridW + 14, L.gridH + 14, 15);
      ctx.fill();

      // Adrenaline clutch crimson pulse around the board when belt reaches 17+/20!
      const beltOcc = engine.getBeltOccupiedCount();
      // Adrenaline clutch pulse around the board when belt reaches 17+/20 (inset so screenShake never clips!)
      if (beltOcc >= CONVEYOR_SLOTS - 3 && engine.status === 'playing') {
        const reduced = root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const pulse = reduced ? 0.55 : (0.34 + 0.36 * (0.5 + 0.5 * Math.sin(engine.elapsed * 11)));
        roundRect(ctx, b.x + 2, b.y + 2, b.w - 4, b.h - 4, Math.max(8, b.r - 2));
        ctx.strokeStyle = this.themeId === 'candy'
          ? `rgba(255, 232, 77, ${pulse.toFixed(3)})`
          : `rgba(255, 68, 96, ${pulse.toFixed(3)})`;
        ctx.lineWidth = 4.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawAmbientMotes(ctx, t) {
      ctx.save();
      for (const m of this.motes) {
        const y = m.y + Math.sin(t * m.sp + m.ph) * 6;
        const a = 0.25 + 0.25 * Math.sin(t * 1.4 + m.ph);
        ctx.fillStyle = `rgba(116, 176, 255, ${a})`;
        ctx.beginPath();
        ctx.arc(m.x, y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    /** Crisp 3-pip dispatch gauge showing active crates allowed at once (0/3..3/3) */
    _drawDispatchBar(ctx, engine, L) {
      const b = L.boardOuter;
      const active = engine.getActiveBoxCount();
      const full = active >= MAX_ACTIVE_BOXES || engine.queueFullFlash > 0;
      const px = b.x + 14;
      const py = b.y + 4;
      const w = 14 + MAX_ACTIVE_BOXES * 16;
      const h = 20;

      ctx.save();
      if (engine.queueFullFlash > 0) {
        ctx.translate(Math.sin(engine.elapsed * 65) * engine.queueFullFlash * 4, 0);
      }
      roundRect(ctx, px, py - 10, w, h, 10);
      ctx.fillStyle = full ? '#e62e4d' : '#2457b0';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      for (let i = 0; i < MAX_ACTIVE_BOXES; i++) {
        const dx = px + 15 + i * 16;
        const dy = py;
        ctx.beginPath();
        ctx.arc(dx, dy, 4.6, 0, Math.PI * 2);
        ctx.fillStyle = i < active ? (full ? '#ffe566' : '#3bf5c2') : 'rgba(255,255,255,0.28)';
        ctx.fill();
      }
      ctx.restore();
    }

    _drawBoardCells(ctx, engine, L) {
      const gap = 2.6;
      const now = engine.elapsed;
      for (let r = 0; r < engine.rows; r++) {
        for (let c = 0; c < engine.cols; c++) {
          const cell = engine.grid[r][c];
          if (!cell) continue;
          const x = L.gridX + c * L.cellSize + gap;
          const y = L.gridY + r * L.cellSize + gap;
          const s = L.cellSize - gap * 2;
          if (cell.kind === 'wall') this._drawWall(ctx, x, y, s);
          else if (cell.kind === 'portal') this._drawPortal(ctx, x, y, s, cell, now);
          else {
            const isHover = this.hoverCell && this.hoverCell.r === r && this.hoverCell.c === c;
            const flash = engine.blockedFlash && engine.blockedFlash.r === r && engine.blockedFlash.c === c ? engine.blockedFlash.t / 0.42 : 0;
            this._drawBlock(ctx, x, y, s, cell, isHover, flash, now);
          }
        }
      }
    }

    _drawWall(ctx, x, y, s) {
      const rad = Math.min(12, s * 0.24);
      ctx.save();
      roundRect(ctx, x + 1, y + 4, s - 2, s - 2, rad);
      ctx.fillStyle = '#607ba8';
      ctx.fill();
      const g = ctx.createLinearGradient(x, y, x, y + s);
      g.addColorStop(0, '#9db6de');
      g.addColorStop(1, '#7391c2');
      roundRect(ctx, x + 1, y, s - 2, s - 3, rad);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#e5eeff';
      ctx.stroke();
      roundRect(ctx, x + 6, y + 5, s - 12, s - 12, Math.max(4, rad - 3));
      ctx.fillStyle = '#82a0cf';
      ctx.fill();
      ctx.restore();
    }

    _drawPortal(ctx, x, y, s, portal, now) {
      ctx.save();
      const pulse = 1 + Math.sin(now * 4) * 0.03 + portal.pulse * 0.1;
      ctx.translate(x + s / 2, y + s / 2);
      ctx.scale(pulse, pulse);
      const hw = s * 0.43, hh = s * 0.45;
      roundRect(ctx, -hw, -hh, hw * 2, hh * 2, s * 0.28);
      const pg = ctx.createLinearGradient(0, -hh, 0, hh);
      pg.addColorStop(0, '#c07bff');
      pg.addColorStop(1, '#6f1ed4');
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#f5e8ff';
      ctx.stroke();

      roundRect(ctx, -hw * 0.66, -hh * 0.62, hw * 1.32, hh * 1.24, s * 0.2);
      ctx.fillStyle = '#200c42';
      ctx.fill();

      if (portal.queue.length > 0) {
        // Hide next-ball color and count: render a neutral glowing cave tunnel with subtle downward chevrons
        const innerR = s * 0.28;
        const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, innerR);
        glow.addColorStop(0, `rgba(216, 178, 255, ${0.38 + Math.sin(now * 3.4) * 0.1})`);
        glow.addColorStop(1, 'rgba(32, 12, 66, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, innerR, 0, Math.PI * 2);
        ctx.fill();

        const drift = (now * 0.9) % 1;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let k = 0; k < 2; k++) {
          const p = (drift + k * 0.5) % 1;
          const cy = -s * 0.13 + p * s * 0.24;
          const alpha = Math.sin(p * Math.PI) * 0.9;
          ctx.strokeStyle = `rgba(244, 232, 255, ${alpha.toFixed(3)})`;
          ctx.lineWidth = Math.max(2.1, s * 0.055);
          ctx.beginPath();
          ctx.moveTo(-s * 0.11, cy - s * 0.045);
          ctx.lineTo(0, cy + s * 0.05);
          ctx.lineTo(s * 0.11, cy - s * 0.045);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.font = `900 ${Math.max(10, Math.round(s * 0.24))}px "Fredoka", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✓', 0, 1);
      }
      ctx.restore();
    }

    _drawBlock(ctx, x, y, s, cell, isHover, flash, now) {
      const col = cell.revealed ? (PALETTE[cell.color] || PALETTE.R) : PALETTE.U;
      const rad = Math.min(13, s * 0.25);
      const lift = cell.exposed ? (isHover ? -3.8 : -1.5) : 0;
      const shakeX = cell.shake > 0 ? Math.sin(now * 60) * cell.shake * 4 : 0;

      ctx.save();
      ctx.translate(x + s / 2 + shakeX, y + s / 2 + lift + cell.dropY);
      const sc = cell.scale * (cell.exposed && isHover ? 1.06 : 1);
      ctx.scale(sc, sc);
      const hw = s / 2;

      // Soft ambient ground shadow for exposed lifted blocks
      if (cell.exposed) {
        roundRect(ctx, -hw + 1, -hw + 7, s - 2, s - 2, rad);
        ctx.fillStyle = 'rgba(18, 42, 92, 0.16)';
        ctx.fill();
      }

      // Chunky 3D plastic base skirt
      roundRect(ctx, -hw, -hw + 4.5, s, s - 1.5, rad);
      ctx.fillStyle = cell.exposed ? col.rim : col.shade;
      ctx.fill();

      // Main vivid glossy jewel body
      const bg = ctx.createLinearGradient(0, -hw, 0, hw);
      if (cell.mystery && !cell.revealed) {
        bg.addColorStop(0, '#5a94ff');
        bg.addColorStop(1, '#224eb8');
      } else {
        bg.addColorStop(0, cell.exposed ? col.hi : col.main);
        bg.addColorStop(0.24, col.main);
        bg.addColorStop(1, col.shade);
      }
      roundRect(ctx, -hw, -hw, s, s - 2, rad);
      ctx.fillStyle = bg;
      ctx.fill();

      // Top curved glass specular highlight!
      ctx.save();
      roundRect(ctx, -hw + 3, -hw + 2.5, s - 6, s * 0.36, rad * 0.72);
      const gloss = ctx.createLinearGradient(0, -hw, 0, -hw + s * 0.38);
      gloss.addColorStop(0, 'rgba(255,255,255,0.48)');
      gloss.addColorStop(1, 'rgba(255,255,255,0.02)');
      ctx.fillStyle = gloss;
      ctx.fill();
      ctx.restore();

      // Rim border (high-contrast rim on light Pearl/Yellow crates!)
      const isLightColor = cell.color === 'W' || cell.color === 'Y';
      roundRect(ctx, -hw, -hw, s, s - 2, rad);
      ctx.lineWidth = cell.exposed ? (isHover ? 3 : 2.1) : 1.3;
      ctx.strokeStyle = cell.exposed
        ? (isHover ? '#fffbe0' : isLightColor ? col.rim : 'rgba(255,255,255,0.82)')
        : (isLightColor ? col.rim : 'rgba(255,255,255,0.34)');
      ctx.stroke();

      if (flash > 0) {
        roundRect(ctx, -hw, -hw, s, s - 2, rad);
        ctx.fillStyle = `rgba(255, 65, 90, ${flash * 0.45})`;
        ctx.fill();
      }

      // Clean face (ZERO +-x symbols clutter!)
      if (cell.mystery && !cell.revealed) {
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.round(s * 0.56)}px "Fredoka", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0,0,0,0.28)';
        ctx.shadowBlur = 4;
        ctx.fillText('?', 0, 1);
      } else if (cell.arrow) {
        this._drawArrow(ctx, cell.arrow, s, cell.exposed, now);
      } else if (cell.exposed) {
        // Lush 3×3 glossy jewel marbles ready to burst!
        const inner = s * 0.72, step = inner / 3, br = step * 0.44;
        for (let rr = 0; rr < 3; rr++) {
          for (let cc = 0; cc < 3; cc++) {
            this._drawMarble(ctx, (cc - 1) * step, (rr - 1) * step - 0.5, br, col);
          }
        }
      } else {
        // Ultra-clean smooth cushion bevel (no symbols!)
        const pad = s * 0.16;
        roundRect(ctx, -hw + pad, -hw + pad, s - pad * 2, s - pad * 2 - 2, Math.max(5, rad * 0.5));
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(255,255,255,0.26)';
        ctx.stroke();
      }

      // Crisp crystal-glass frosted Ice shell for 2-tap Ice Crates!
      if (cell.ice > 0) {
        roundRect(ctx, -hw + 1, -hw + 1, s - 2, s - 4, rad - 1);
        const iceG = ctx.createLinearGradient(-hw, -hw, hw, hw);
        iceG.addColorStop(0, 'rgba(225, 250, 255, 0.72)');
        iceG.addColorStop(0.5, 'rgba(155, 232, 255, 0.38)');
        iceG.addColorStop(1, 'rgba(225, 250, 255, 0.65)');
        ctx.fillStyle = iceG;
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = '#f0fcff';
        ctx.stroke();

        // Subtle clean diagonal glass shine bars
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-hw + 8, -hw + s * 0.36);
        ctx.lineTo(-hw + s * 0.36, -hw + 8);
        ctx.moveTo(-hw + s * 0.24, -hw + s * 0.68);
        ctx.lineTo(-hw + s * 0.68, -hw + s * 0.24);
        ctx.stroke();
      } else if (cell.exposed) {
        // Gentle living gloss shimmer sweeping across ready-to-tap crates!
        const phase = ((now * 0.55 + (x + y) * 0.008) % 3.4);
        if (phase < 0.72) {
          const sx = -hw - s * 0.4 + (phase / 0.72) * s * 1.9;
          ctx.save();
          roundRect(ctx, -hw + 2, -hw + 2, s - 4, s - 5, Math.max(4, rad - 2));
          ctx.clip();
          ctx.translate(sx, 0);
          ctx.rotate(0.45);
          const sh = ctx.createLinearGradient(-10, 0, 10, 0);
          sh.addColorStop(0, 'rgba(255,255,255,0)');
          sh.addColorStop(0.5, 'rgba(255,255,255,0.28)');
          sh.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = sh;
          ctx.fillRect(-10, -s, 20, s * 2);
          ctx.restore();
        }
      }
      ctx.restore();
    }

    _drawArrow(ctx, dir, s, exposed, now) {
      ctx.save();
      const ang = dir === 'v' ? Math.PI / 2 : dir === '<' ? Math.PI : dir === '^' ? -Math.PI / 2 : 0;
      ctx.rotate(ang);
      if (exposed) ctx.translate(Math.sin(now * 7.5) * 2.5, 0);
      const len = s * 0.28;
      ctx.beginPath();
      ctx.moveTo(-len, -s * 0.11); ctx.lineTo(0, -s * 0.11); ctx.lineTo(0, -s * 0.25);
      ctx.lineTo(len * 1.16, 0); ctx.lineTo(0, s * 0.25); ctx.lineTo(0, s * 0.11); ctx.lineTo(-len, s * 0.11);
      ctx.closePath();
      ctx.fillStyle = exposed ? '#fff' : 'rgba(255,255,255,0.9)';
      ctx.shadowColor = 'rgba(0,0,0,0.22)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1.5;
      ctx.fill();
      ctx.restore();
    }

    _drawTrayWell(ctx, L) {
      const wx = L.belt.cx - L.belt.w / 2 - 4, wy = L.belt.cy - 2;
      const ww = L.belt.w + 8, wh = STAGE_H - wy - 8;
      ctx.save();
      roundRect(ctx, wx, wy, ww, wh, 26);
      const wg = ctx.createLinearGradient(0, wy, 0, wy + wh);
      wg.addColorStop(0, '#eef4ff'); wg.addColorStop(0.5, '#ffffff'); wg.addColorStop(1, '#dce9ff');
      ctx.fillStyle = wg;
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.restore();
    }

    _drawPulleyGear(ctx, x, y, r, angle, turbo) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = turbo ? '#ffc845' : '#94a8c9';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = turbo ? '#ff8b14' : '#4a6085';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.moveTo(Math.cos(a) * -r * 0.72, Math.sin(a) * -r * 0.72);
        ctx.lineTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.restore();
    }

    _drawConveyor(ctx, engine, L) {
      const bt = L.belt;
      const bx = bt.cx - bt.w / 2, by = bt.cy - bt.h / 2;
      const occ = engine.getBeltOccupiedCount();
      const danger = occ >= CONVEYOR_SLOTS - 3; // unified 17+/20 danger threshold!
      const turbo = engine.speedMultiplier > 1.22;

      ctx.save();
      // Turbo warm golden aura around track when draining fast!
      if (turbo) {
        roundRect(ctx, bx - 4, by - 4, bt.w + 8, bt.h + 8, bt.r + 4);
        ctx.fillStyle = `rgba(255, 204, 51, ${0.18 + 0.14 * Math.sin(engine.elapsed * 14)})`;
        ctx.fill();
      }

      // Drop shadow
      roundRect(ctx, bx, by + 6, bt.w, bt.h, bt.r);
      ctx.fillStyle = 'rgba(18, 42, 92, 0.28)';
      ctx.fill();

      const th = THEMES[this.themeId] || THEMES.royal;
      // Sleek metallic track housing
      roundRect(ctx, bx, by, bt.w, bt.h, bt.r);
      const mg = ctx.createLinearGradient(0, by, 0, by + bt.h);
      if (danger) {
        const pulse = Math.sin(engine.elapsed * 12) > 0;
        if (this.themeId === 'candy') {
          mg.addColorStop(0, pulse ? '#ffe04d' : '#ff3d4d');
          mg.addColorStop(1, pulse ? '#e67c00' : '#a80028');
        } else {
          mg.addColorStop(0, pulse ? '#ff8b9e' : th.beltTop);
          mg.addColorStop(1, pulse ? '#d92647' : th.beltBot);
        }
      } else {
        mg.addColorStop(0, th.beltTop);
        mg.addColorStop(0.5, th.beltMid);
        mg.addColorStop(1, th.beltBot);
      }
      ctx.fillStyle = mg;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = turbo ? '#ffe169' : th.rim;
      ctx.stroke();

      // Center guide rail with animated scrolling chevrons synced to exact belt speed!
      const sw = bt.w - 98;
      const railX = bt.cx - sw / 2;
      ctx.save();
      roundRect(ctx, railX, bt.cy - 6.5, sw, 13, 6.5);
      ctx.fillStyle = turbo ? '#ffd659' : th.rail;
      ctx.fill();
      ctx.clip();
      const shift = (engine.beltOffset * 18) % 28;
      ctx.strokeStyle = turbo ? 'rgba(186, 98, 0, 0.65)' : 'rgba(54, 82, 125, 0.42)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let x = railX - 28 + shift; x < railX + sw + 28; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x - 3, bt.cy - 3.5);
        ctx.lineTo(x + 2, bt.cy);
        ctx.lineTo(x - 3, bt.cy + 3.5);
        ctx.stroke();
      }
      ctx.restore();

      // Spinning end pulley gears reflecting real belt speed!
      const gearAngle = (engine.beltOffset / CONVEYOR_SLOTS) * Math.PI * 14;
      this._drawPulleyGear(ctx, railX - 10, bt.cy, 9.5, gearAngle, turbo);
      this._drawPulleyGear(ctx, railX + sw + 10, bt.cy, 9.5, gearAngle, turbo);

      // 20 recessed dark sockets gliding smoothly clockwise
      const sockR = L.ballR * 0.90;
      for (let i = 0; i < CONVEYOR_SLOTS; i++) {
        const p = slotToPoint(L, i + engine.beltOffset);
        ctx.beginPath();
        ctx.arc(p.x, p.y, sockR, 0, Math.PI * 2);
        ctx.fillStyle = '#182334';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x, p.y - 1.2, sockR * 0.7, Math.PI, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Live capacity badge + Turbo badge when speeding up!
      if (turbo) {
        roundRect(ctx, bx + 6, by - 14, 58, 19, 9.5);
        ctx.fillStyle = '#ff9811';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#fff5cf';
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = '900 10px "Fredoka", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`⚡ ${engine.speedMultiplier.toFixed(1)}×`, bx + 35, by - 4);
      }

      const capBg = occ >= CONVEYOR_SLOTS - 3 ? '#e62244' : occ >= CONVEYOR_SLOTS - 5 ? '#e08500' : '#2457b0';
      roundRect(ctx, bx + bt.w - 52, by - 14, 48, 19, 9.5);
      ctx.fillStyle = capBg;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '800 10px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${occ}/${CONVEYOR_SLOTS}`, bx + bt.w - 28, by - 4);
      ctx.restore();
    }

    _drawFunnelBalls(ctx, engine) {
      for (const b of engine.funnelBalls) {
        const col = PALETTE[b.color] || PALETTE.R;
        const vx = b.x - (b.prevX ?? b.x);
        const vy = b.y - (b.prevY ?? b.y);
        const speed = Math.hypot(vx, vy);
        if (speed > 3.5) {
          ctx.save();
          ctx.globalAlpha = 0.22;
          ctx.fillStyle = col.hi;
          ctx.beginPath();
          ctx.arc(b.x - vx * 0.5, b.y - vy * 0.5, b.r * 0.78, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        // Damped harmonic spring squash-and-stretch + real rolling spin!
        if (Math.abs(b.squash || 0) > 0.015) {
          const sq = Math.max(-0.14, Math.min(0.20, b.squash * 0.19));
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.squashAngle || 0);
          ctx.scale(1 - sq, 1 + sq * 0.88);
          this._drawMarble(ctx, 0, 0, b.r, col, (b.angle || 0) - (b.squashAngle || 0));
          ctx.restore();
        } else {
          this._drawMarble(ctx, b.x, b.y, b.r, col, b.angle || 0);
        }
      }
    }

    _drawBeltBalls(ctx, engine, L) {
      for (let i = 0; i < CONVEYOR_SLOTS; i++) {
        const b = engine.beltSlots[i];
        if (!b || b.incoming) continue;
        const p = slotToPoint(L, i + engine.beltOffset);
        const bounceScale = b.settle > 0 ? 1 + Math.sin(b.settle * Math.PI) * 0.14 : 1;
        const rollAngle = (engine.beltOffset + i * 0.7) * 1.45;
        this._drawMarble(ctx, p.x, p.y - 1, L.ballR * 1.0 * bounceScale, PALETTE[b.color] || PALETTE.R, rollAngle);
      }
    }

    /** Crisp vertical spout drop into socket at exact marble size (zero oversized blob over belt!) */
    _drawBeltEntering(ctx, engine, L) {
      for (const e of engine.beltEntering) {
        const dst = slotToPoint(L, e.slotIdx + engine.beltOffset);
        const t = Math.min(1, e.t);
        const ease = 1 - Math.pow(1 - t, 3);
        const x = e.sx + (dst.x - e.sx) * ease;
        const y = e.sy + (dst.y - 1 - e.sy) * ease;
        this._drawMarble(ctx, x, y, L.ballR * 0.99, PALETTE[e.color] || PALETTE.R);
      }
    }

    _drawTrayColumns(ctx, engine, L) {
      const visible = 5;
      for (let c = 0; c < NUM_COLUMNS; c++) {
        const col = engine.columns[c], x = L.trayColsX[c], ay = engine.columnAnim[c];
        for (let i = Math.min(col.length - 1, visible - 1); i >= 0; i--) {
          this._drawTray(ctx, x, L.trayAreaTop + i * L.trayStackStep + ay, L.trayColW, L.trayH, col[i], i === 0, i);
        }
      }
    }

    _drawTray(ctx, x, y, w, h, tray, isFront, depthIdx) {
      const col = PALETTE[tray.color] || PALETTE.R;
      ctx.save();
      ctx.globalAlpha = Math.max(0.78, 1 - depthIdx * 0.05);
      roundRect(ctx, x, y + 5, w, h - 2, 12);
      ctx.fillStyle = col.rim;
      ctx.fill();

      const tg = ctx.createLinearGradient(0, y, 0, y + h);
      tg.addColorStop(0, isFront ? col.hi : col.main);
      tg.addColorStop(0.28, col.main);
      tg.addColorStop(1, col.shade);
      roundRect(ctx, x, y, w, h - 3, 12);
      ctx.fillStyle = tg;
      ctx.fill();
      ctx.lineWidth = isFront ? 2.2 : 1.4;
      const isLightTray = tray.color === 'W' || tray.color === 'Y';
      ctx.strokeStyle = isFront ? (isLightTray ? col.rim : 'rgba(255,255,255,0.84)') : (isLightTray ? col.rim : 'rgba(255,255,255,0.34)');
      ctx.stroke();

      if (isFront) {
        const gap = w / 3, hr = Math.min(13.2, gap * 0.42), cy = y + (h - 3) / 2;
        for (let k = 0; k < HOLES_PER_TRAY; k++) {
          const hx = x + gap * (k + 0.5);
          ctx.beginPath(); ctx.arc(hx, cy, hr, 0, Math.PI * 2); ctx.fillStyle = col.rim; ctx.fill();
          ctx.beginPath(); ctx.arc(hx, cy + 1.5, hr * 0.85, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.fill();
          if (tray.holes[k] === 'filled') this._drawMarble(ctx, hx, cy - 1, hr * 0.96, col);
          else if (tray.holes[k] === 'reserved') {
            ctx.beginPath(); ctx.arc(hx, cy, hr * 0.72, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    /** Authentic 4-Stage Tray Clear Choreography (ClearSquash -> ClearLift -> ClearHold -> ClearExit) */
    _drawCompletingTrays(ctx, engine, L) {
      for (const ct of engine.completingTrays) {
        const p = ct.t;
        let sx = 1, sy = 1, dy = 0, alpha = 1;
        if (p < 0.22) {
          // 1. ClearSquash
          const q = p / 0.22;
          sx = 1 + Math.sin(q * Math.PI) * 0.14;
          sy = 1 - Math.sin(q * Math.PI) * 0.16;
        } else if (p < 0.52) {
          // 2. ClearLift
          const q = (p - 0.22) / 0.30;
          const e = 1 - Math.pow(1 - q, 3);
          sx = 1 + e * 0.12;
          sy = 1 + e * 0.12;
          dy = -e * 18;
        } else if (p < 0.72) {
          // 3. ClearHold
          sx = 1.12;
          sy = 1.12;
          dy = -18;
        } else {
          // 4. ClearExit
          const q = (p - 0.72) / 0.28;
          sx = 1.12 - q * 0.75;
          sy = 1.12 - q * 0.75;
          dy = -18 - q * 28;
          alpha = 1 - q;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.translate(ct.x + L.trayColW / 2, ct.y + L.trayH / 2 + dy);
        ctx.scale(sx, sy);
        this._drawTray(ctx, -L.trayColW / 2, -L.trayH / 2, L.trayColW, L.trayH, { color: ct.color, holes: ['filled', 'filled', 'filled'] }, true, 0);
        ctx.restore();
      }
    }

    _drawFlyingBalls(ctx, engine) {
      for (const fb of engine.flyingBalls) {
        const col = PALETTE[fb.color] || PALETTE.R;
        const t = fb.t, e = 1 - Math.pow(1 - t, 2.4);
        const x = fb.sx + (fb.dx - fb.sx) * e;
        const y = fb.sy + (fb.dy - fb.sy) * e - Math.sin(t * Math.PI) * fb.arcH;
        // Glowing magnetic comet trail for juicy tray-snap satisfaction!
        ctx.save();
        for (let k = 1; k <= 3; k++) {
          const pt = Math.max(0, t - k * 0.085);
          const pe = 1 - Math.pow(1 - pt, 2.4);
          const tx = fb.sx + (fb.dx - fb.sx) * pe;
          const ty = fb.sy + (fb.dy - fb.sy) * pe - Math.sin(pt * Math.PI) * fb.arcH;
          ctx.globalAlpha = 0.34 - k * 0.09;
          ctx.fillStyle = col.hi;
          ctx.beginPath();
          ctx.arc(tx, ty, engine.layout.ballR * (0.78 - k * 0.14), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        this._drawMarble(ctx, x, y, engine.layout.ballR * (1 + Math.sin(t * Math.PI) * 0.24), col, t * 7.5);
      }
    }

    _drawRipples(ctx, engine) {
      for (const rp of engine.ripples) {
        const a = 1 - rp.life / rp.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, a * 0.72);
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = rp.color;
        ctx.lineWidth = Math.max(1.2, 4 * a);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawHintRing(ctx, engine, L) {
      if (!engine.hintCell || engine.status !== 'playing') return;
      const p = engine.cellCenter(engine.hintCell.r, engine.hintCell.c);
      const pulse = 0.5 + 0.5 * Math.sin(engine.elapsed * 6);
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, L.cellSize * (0.48 + pulse * 0.12), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 214, 60, ${0.95 - pulse * 0.45})`;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#183f8f';
      roundRect(ctx, p.x - 23, p.y - L.cellSize * 0.73, 46, 19, 9.5);
      ctx.fill();
      ctx.strokeStyle = '#ffd84d';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '900 10px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TAP!', p.x, p.y - L.cellSize * 0.73 + 10);
      ctx.restore();
    }

    _drawMarble(ctx, x, y, r, col, spinAngle = null) {
      ctx.beginPath();
      ctx.arc(x, y + r * 0.2, r * 0.95, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fill();

      const g = ctx.createRadialGradient(x - r * 0.34, y - r * 0.36, r * 0.08, x, y, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.24, col.hi);
      g.addColorStop(0.68, col.main);
      g.addColorStop(1, col.shade);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      if (col.rim) {
        ctx.lineWidth = Math.max(1.0, r * (col.id === 'W' ? 0.16 : 0.08));
        ctx.strokeStyle = col.id === 'W' ? col.rim : 'rgba(0,0,0,0.16)';
        ctx.stroke();
      }

      // Delicate rotating glass caustic glint so rolling motion feels tangible!
      if (spinAngle !== null && r >= 8.5) {
        const ox = Math.cos(spinAngle) * r * 0.44;
        const oy = Math.sin(spinAngle) * r * 0.44;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r * 0.16, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(x - r * 0.3, y - r * 0.32, r * 0.25, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.fill();
    }

    _drawParticles(ctx, engine) {
      for (const p of engine.particles) {
        const a = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, a);
        ctx.translate(p.x, p.y);
        if (p.kind === 'confetti') { ctx.rotate(p.rot); ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64); }
        else { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(0, 0, p.size * a, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }
    }

    _drawPowerBeams(ctx, engine) {
      if (!engine.powerBeams || !engine.powerBeams.length) return;
      for (const bm of engine.powerBeams) {
        const p = bm.t / bm.maxT;
        const a = Math.max(0, 1 - p);
        ctx.save();
        ctx.globalAlpha = a * 0.85;
        ctx.strokeStyle = bm.color;
        ctx.lineWidth = Math.max(1.5, 6 * a);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bm.sx, bm.sy);
        const mx = (bm.sx + bm.dx) / 2;
        const my = Math.min(bm.sy, bm.dy) - 24;
        ctx.quadraticCurveTo(mx, my, bm.dx, bm.dy);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(0.8, 2.2 * a);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawPowerFlash(ctx, engine) {
      if (!engine.powerFlash) return;
      const pf = engine.powerFlash;
      const a = Math.max(0, (1 - pf.t / pf.maxT) * 0.28);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = pf.color;
      roundRect(ctx, 2, 2, STAGE_W - 4, STAGE_H - 4, 24);
      ctx.fill();
      ctx.restore();
    }

    _drawPopTexts(ctx, engine) {
      for (const txt of engine.popTexts) {
        const p = txt.life / txt.maxLife;
        const sc = p < 0.18 ? 0.5 + (p / 0.18) * 0.68 : 1.18 - (p - 0.18) * 0.24;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p > 0.65 ? (1 - p) / 0.35 : 1);
        ctx.translate(txt.x, txt.y);
        ctx.scale(sc, sc);

        const img = this.comboImgs[txt.text];
        if (img && img.complete && img.naturalWidth > 0) {
          const maxH = txt.isCombo ? 38 : 56;
          const dh = Math.min(maxH, img.naturalHeight * 0.42);
          const dw = dh * (img.naturalWidth / img.naturalHeight);
          ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        } else {
          ctx.font = `700 ${Math.min(26, txt.size || 24)}px "Fredoka", "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 4.5; ctx.strokeStyle = '#fff'; ctx.lineJoin = 'round';
          ctx.strokeText(txt.text, 0, 0);
          ctx.fillStyle = txt.color;
          ctx.fillText(txt.text, 0, 0);
        }
        ctx.restore();
      }
    }
  }

  root.OrbFoundryRenderer = CanvasRenderer;
})(window);

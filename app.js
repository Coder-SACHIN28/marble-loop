/* Marble Loop — App Controller (Zero Ads, Token Life/Revive, Retry, Cloud Save v2) */
(function () {
  'use strict';

  // Production Progression: Stage 1 unlocked; clear each stage to unlock the next!
  const DEV_UNLOCK_ALL = false;
  const BOOSTER_COST = 40;
  const REVIVE_COST = 60;
  const STAR_REWARDS = { 1: 30, 2: 50, 3: 80 };

  const TIP_INFO = {
    ice: {
      title: 'Frosted Ice Crate',
      bg: 'linear-gradient(180deg, #7be6ff 0%, #17a4d6 100%)',
      glyph: '❄',
      desc: 'Tap once to shatter the frost shell, then tap again to drop its 9 marbles!'
    },
    arrow: {
      title: 'Slide Gate',
      bg: 'linear-gradient(180deg, #ff6b7a 0%, #d4203b 100%)',
      glyph: '➜',
      desc: 'Opens only when its arrow points into open space connected to the hopper.'
    },
    mystery: {
      title: 'Mystery Crate',
      bg: 'linear-gradient(180deg, #5c98ff 0%, #244ec2 100%)',
      glyph: '?',
      desc: 'Clear neighboring crates to reveal the hidden marble color inside.'
    },
    portal: {
      title: 'Magic Dispenser',
      bg: 'linear-gradient(180deg, #c27dff 0%, #6f1ed4 100%)',
      glyph: '⬇',
      desc: 'Drops fresh bonus crates from above every time the slot below clears.'
    }
  };

  const sdk = new window.OrbFoundrySDK();
  const audio = new window.OrbFoundryAudio();

  const el = {
    levelBadge: document.getElementById('levelBadge'),
    coinCount: document.getElementById('coinCount'),
    mapView: document.getElementById('mapView'),
    playView: document.getElementById('playView'),
    mapScroll: document.getElementById('mapScroll'),
    mapSubtitle: document.getElementById('mapSubtitle'),
    starTotalPill: document.getElementById('starTotalPill'),
    chapterStrip: document.getElementById('chapterStrip'),
    mapTrack: document.getElementById('mapTrack'),
    mapPathSvg: document.getElementById('mapPathSvg'),
    mapNodes: document.getElementById('mapNodes'),
    btnPlayNext: document.getElementById('btnPlayNext'),
    btnSettings: document.getElementById('btnSettings'),
    btnMute: document.getElementById('btnMute'),
    iconSoundOn: document.getElementById('iconSoundOn'),
    iconSoundOff: document.getElementById('iconSoundOff'),
    canvas: document.getElementById('gameCanvas'),
    liveAnnouncer: document.getElementById('liveAnnouncer'),
    btnMagnet: document.getElementById('btnMagnet'),
    btnShuffle: document.getElementById('btnShuffle'),
    btnWand: document.getElementById('btnWand'),
    btnFreeze: document.getElementById('btnFreeze'),
    btnHammer: document.getElementById('btnHammer'),
    badgeMagnet: document.getElementById('badgeMagnet'),
    badgeShuffle: document.getElementById('badgeShuffle'),
    badgeWand: document.getElementById('badgeWand'),
    badgeFreeze: document.getElementById('badgeFreeze'),
    badgeHammer: document.getElementById('badgeHammer'),
    dlgSettings: document.getElementById('dlgSettings'),
    btnSettingsClose: document.getElementById('btnSettingsClose'),
    toggleSfx: document.getElementById('toggleSfx'),
    stateSfx: document.getElementById('stateSfx'),
    toggleMusic: document.getElementById('toggleMusic'),
    stateMusic: document.getElementById('stateMusic'),
    btnRestartLevel: document.getElementById('btnRestartLevel'),
    btnBackToMap: document.getElementById('btnBackToMap'),
    bestStats: document.getElementById('bestStats'),
    dlgTip: document.getElementById('dlgTip'),
    tipTitle: document.getElementById('tipTitle'),
    tipGraphic: document.getElementById('tipGraphic'),
    tipDesc: document.getElementById('tipDesc'),
    btnTipClose: document.getElementById('btnTipClose'),
    btnTipOk: document.getElementById('btnTipOk'),
    dlgWin: document.getElementById('dlgWin'),
    winStars: document.getElementById('winStars'),
    winSub: document.getElementById('winSub'),
    winStarHint: document.getElementById('winStarHint'),
    winReward: document.getElementById('winReward'),
    btnNextLevel: document.getElementById('btnNextLevel'),
    btnWinMap: document.getElementById('btnWinMap'),
    dlgRevive: document.getElementById('dlgRevive'),
    reviveDesc: document.getElementById('reviveDesc'),
    btnReviveClose: document.getElementById('btnReviveClose'),
    btnRevive: document.getElementById('btnRevive'),
    btnRetryFromFail: document.getElementById('btnRetryFromFail')
  };

  const Levels = window.OrbFoundryLevels;
  const state = {
    unlockedLevel: DEV_UNLOCK_ALL ? Levels.MAX_LEVELS : 1,
    activeChapter: 0, // 0 => 1..20, 1 => 21..40, 2 => 41..60, 3 => 61..80, 4 => 81..100
    stars: {},
    coins: 240,
    boosters: { magnet: 3, shuffle: 3, wand: 3, freeze: 3, hammer: 3 },
    sfx: true,
    music: true,
    seenTips: {},
    bestCombo: 0,
    totalCleared: 0,
    levelRetries: {}, // silent per-level retry counter (10+ activates invisible mercy!)
    profile: Levels.defaultPlayerProfile()
  };

  function hydrateSave(raw) {
    if (!raw || typeof raw !== 'object') return;
    if (raw.stars && typeof raw.stars === 'object') state.stars = raw.stars;
    // Ensure old test-mode saves (unlockedLevel: 100) respect real earned progression!
    let maxStarred = 0;
    for (const [k, v] of Object.entries(state.stars)) if (Number(v) > 0) maxStarred = Math.max(maxStarred, Number(k));
    const earnedCap = Math.min(Levels.MAX_LEVELS, maxStarred + 1);
    if (DEV_UNLOCK_ALL) {
      state.unlockedLevel = Levels.MAX_LEVELS;
    } else {
      const savedUnlock = typeof raw.unlockedLevel === 'number' ? raw.unlockedLevel : 1;
      state.unlockedLevel = Math.max(1, Math.min(savedUnlock, earnedCap));
    }
    const maxCh = Math.min(4, Math.floor((state.unlockedLevel - 1) / Levels.CHAPTER_SIZE));
    if (typeof raw.activeChapter === 'number') state.activeChapter = Math.max(0, Math.min(maxCh, raw.activeChapter));
    else state.activeChapter = maxCh;
    if (typeof raw.coins === 'number') state.coins = raw.coins;
    if (raw.boosters && typeof raw.boosters === 'object') state.boosters = Object.assign({ magnet: 3, shuffle: 3, wand: 3, freeze: 3, hammer: 3 }, raw.boosters);
    if (typeof raw.sfx === 'boolean') state.sfx = raw.sfx;
    if (typeof raw.music === 'boolean') state.music = raw.music;
    if (raw.seenTips && typeof raw.seenTips === 'object') state.seenTips = raw.seenTips;
    if (typeof raw.bestCombo === 'number') state.bestCombo = raw.bestCombo;
    if (typeof raw.totalCleared === 'number') state.totalCleared = raw.totalCleared;
    if (raw.levelRetries && typeof raw.levelRetries === 'object') state.levelRetries = raw.levelRetries;
    if (raw.profile && typeof raw.profile === 'object') state.profile = Object.assign(Levels.defaultPlayerProfile(), raw.profile);
  }

  const persist = () => sdk.saveData(state);

  const renderer = new window.OrbFoundryRenderer(el.canvas);
  const engine = new window.OrbFoundryEngine.GameEngine({
    onBlockBurst: () => audio.playBurst(),
    onBeltDrop: () => audio.playBeltDrop(),
    onBoxUnlock: () => audio.playBoxUnlock(),
    onIceCrack: () => audio.playIceCrack(),
    onBallSnap: (h) => audio.playSnap(h),
    onTrayComplete: (combo) => audio.playTrayClear(combo),
    onLocked: () => audio.playLocked(),
    onBooster: (kind) => audio.playBooster(kind),
    onWin: (lvl, maxCombo) => handleWin(lvl, maxCombo),
    onFail: () => handleFail()
  });

  function announce(msg) {
    el.liveAnnouncer.textContent = '';
    requestAnimationFrame(() => { el.liveAnnouncer.textContent = msg; });
  }

  function syncHud() {
    el.coinCount.textContent = String(state.coins);
    const startBtnLvl = DEV_UNLOCK_ALL ? (state.activeChapter * Levels.CHAPTER_SIZE + 1) : state.unlockedLevel;
    el.levelBadge.textContent = `Stage ${el.playView.hidden ? startBtnLvl : engine.levelNum}`;
    el.btnPlayNext.textContent = DEV_UNLOCK_ALL
      ? `Play Stage ${startBtnLvl} (All Unlocked)`
      : `Play Stage ${Math.min(Levels.MAX_LEVELS, state.unlockedLevel)}`;

    const anyOn = state.sfx || state.music;
    el.btnMute.setAttribute('aria-pressed', String(!anyOn));
    el.iconSoundOn.toggleAttribute('hidden', !anyOn);
    el.iconSoundOff.toggleAttribute('hidden', anyOn);

    el.toggleSfx.setAttribute('aria-pressed', String(state.sfx));
    el.stateSfx.textContent = state.sfx ? 'ON' : 'OFF';
    el.toggleMusic.setAttribute('aria-pressed', String(state.music));
    el.stateMusic.textContent = state.music ? 'ON' : 'OFF';

    // Real Star progress counter (out of 300 total stars across 100 stages!)
    const totalStars = Object.values(state.stars).reduce((s, v) => s + (Number(v) || 0), 0);
    el.starTotalPill.textContent = `★ ${totalStars} / ${Levels.MAX_LEVELS * 3}`;
    el.bestStats.textContent = `Best Streak: ${state.bestCombo} • Total Cleared: ${state.totalCleared}`;

    for (const [k, badge] of [
      ['magnet', el.badgeMagnet],
      ['shuffle', el.badgeShuffle],
      ['wand', el.badgeWand],
      ['freeze', el.badgeFreeze],
      ['hammer', el.badgeHammer]
    ]) {
      const cnt = state.boosters[k] || 0;
      if (cnt > 0) { badge.textContent = String(cnt); badge.classList.remove('coin'); }
      else { badge.textContent = `◆${BOOSTER_COST}`; badge.classList.add('coin'); }
    }
  }

  function renderMap() {
    const chSize = Levels.CHAPTER_SIZE;
    const maxCh = Math.ceil(Levels.MAX_LEVELS / chSize) - 1;
    const unlockedCh = Math.min(maxCh, Math.floor((state.unlockedLevel - 1) / chSize));
    if (state.activeChapter > unlockedCh) state.activeChapter = unlockedCh;

    const fromLvl = state.activeChapter * chSize + 1;
    const toLvl = Math.min(Levels.MAX_LEVELS, fromLvl + chSize - 1);

    el.mapSubtitle.textContent = DEV_UNLOCK_ALL
      ? `Test Mode: All 100 Unlocked • Showing ${fromLvl}–${toLvl}`
      : `Chapter ${state.activeChapter + 1} • Stages ${fromLvl}–${toLvl} • Drag to Explore`;

    // Render sleek chapter switcher pills (shows unlocked 20-level windows!)
    el.chapterStrip.innerHTML = '';
    for (let ch = 0; ch <= maxCh; ch++) {
      const a = ch * chSize + 1;
      const b = Math.min(Levels.MAX_LEVELS, a + chSize - 1);
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.role = 'tab';
      const locked = ch > unlockedCh;
      pill.disabled = locked;
      pill.className = `chapter-pill${ch === state.activeChapter ? ' active' : ''}`;
      pill.textContent = locked ? `🔒 ${a}–${b}` : `${a}–${b}`;
      pill.setAttribute('aria-selected', String(ch === state.activeChapter));
      if (!locked) {
        pill.addEventListener('click', () => {
          state.activeChapter = ch;
          syncHud();
          renderMap();
        });
      }
      el.chapterStrip.appendChild(pill);
    }

    // Show strictly 20 stages in the active chapter window!
    const count = toLvl - fromLvl + 1;
    const stepY = 122, padTop = 110, padBot = 86, w = 360;
    const h = padTop + (count - 1) * stepY + padBot;
    el.mapTrack.style.height = `${h}px`;
    el.mapTrack.style.width = `${w}px`;

    const pts = [];
    for (let i = 0; i < count; i++) {
      const lvl = fromLvl + i;
      pts.push({ lvl, x: w / 2 + Math.sin(i * 0.92) * 78, y: h - padBot - i * stepY });
    }
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1], p1 = pts[i], my = (p0.y + p1.y) / 2;
      d += ` C ${p0.x} ${my}, ${p1.x} ${my}, ${p1.x} ${p1.y}`;
    }
    el.mapPathSvg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    el.mapPathSvg.innerHTML = `
      <path d="${d}" fill="none" stroke="rgba(255,255,255,0.42)" stroke-width="18" stroke-linecap="round"/>
      <path d="${d}" fill="none" stroke="#ffffff" stroke-width="6" stroke-dasharray="1 24" stroke-linecap="round"/>
    `;

    el.mapNodes.innerHTML = '';
    // Next-chapter preview pill at the top of the 20-level map!
    const capTag = document.createElement('div');
    capTag.className = 'map-endless-badge';
    capTag.style.left = `${w / 2}px`;
    capTag.style.top = `46px`;
    capTag.textContent = toLvl < Levels.MAX_LEVELS
      ? `Clear ${toLvl} → Unlock ${toLvl + 1}–${Math.min(Levels.MAX_LEVELS, toLvl + chSize)}`
      : '★ Grand Finale (Stage 100) ★';
    el.mapNodes.appendChild(capTag);

    for (const p of pts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const locked = !DEV_UNLOCK_ALL && p.lvl > state.unlockedLevel;
      const done = Boolean(state.stars[p.lvl]);
      const current = p.lvl === (DEV_UNLOCK_ALL ? fromLvl : state.unlockedLevel);
      btn.className = `map-node${locked ? ' locked' : ''}${current ? ' current' : ''}${done ? ' done' : ''}`;
      btn.style.left = `${p.x}px`;
      btn.style.top = `${p.y}px`;
      btn.disabled = locked;
      btn.setAttribute('aria-label', locked ? `Stage ${p.lvl} locked` : `Play Stage ${p.lvl}`);
      const stars = state.stars[p.lvl] || 0;
      btn.innerHTML = `
        <span class="node-label">Stage</span>
        <span class="node-num">${p.lvl}</span>
        ${done ? `<span class="node-stars" aria-hidden="true">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>` : ''}
        ${locked ? `<span class="node-lock" aria-hidden="true">🔒</span>` : ''}
      `;
      if (!locked) {
        btn.addEventListener('click', (ev) => {
          if (mapDragMoved) { ev.preventDefault(); return; }
          audio.unlock(); audio.playClick(); startStage(p.lvl);
        });
      }
      el.mapNodes.appendChild(btn);
    }

    requestAnimationFrame(() => {
      const focusLvl = pts.find((p) => p.lvl === (DEV_UNLOCK_ALL ? fromLvl : state.unlockedLevel)) || pts[0];
      el.mapScroll.scrollTop = Math.max(0, focusLvl.y - el.mapScroll.clientHeight * 0.56);
    });
  }

  // Smooth click-and-drag scrolling with momentum on desktop + touch!
  let isMapDragging = false, mapDragMoved = false, dragStartY = 0, dragStartScroll = 0, dragVel = 0, lastDragY = 0, lastDragT = 0;
  el.mapScroll.addEventListener('pointerdown', (e) => {
    isMapDragging = true;
    mapDragMoved = false;
    dragStartY = e.clientY;
    lastDragY = e.clientY;
    lastDragT = performance.now();
    dragStartScroll = el.mapScroll.scrollTop;
    dragVel = 0;
    el.mapScroll.classList.add('dragging');
  });
  window.addEventListener('pointermove', (e) => {
    if (!isMapDragging) return;
    const dy = e.clientY - dragStartY;
    if (Math.abs(dy) > 6) mapDragMoved = true;
    el.mapScroll.scrollTop = dragStartScroll - dy;
    const now = performance.now();
    const dt = Math.max(8, now - lastDragT);
    dragVel = (lastDragY - e.clientY) / dt;
    lastDragY = e.clientY;
    lastDragT = now;
  });
  window.addEventListener('pointerup', () => {
    if (!isMapDragging) return;
    isMapDragging = false;
    el.mapScroll.classList.remove('dragging');
    // Gentle inertial glide after releasing drag
    if (mapDragMoved && Math.abs(dragVel) > 0.08) {
      let v = dragVel * 16;
      const glide = () => {
        if (Math.abs(v) < 0.4 || isMapDragging) return;
        el.mapScroll.scrollTop += v;
        v *= 0.92;
        requestAnimationFrame(glide);
      };
      requestAnimationFrame(glide);
    }
    setTimeout(() => { mapDragMoved = false; }, 40);
  });

  function showMap() {
    sdk.gameplayStop();
    el.playView.hidden = true;
    el.mapView.hidden = false;
    engine.status = 'idle';
    syncHud();
    renderMap();
  }

  function startStage(lvl) {
    let clamped = Math.max(1, Math.min(Levels.MAX_LEVELS, Math.floor(lvl)));
    if (!DEV_UNLOCK_ALL && clamped > state.unlockedLevel) clamped = state.unlockedLevel;
    state.activeChapter = Math.floor((clamped - 1) / Levels.CHAPTER_SIZE);
    el.mapView.hidden = true;
    el.playView.hidden = false;
    const retries = state.levelRetries[clamped] || 0;
    const data = engine.loadLevel(clamped, state.profile, retries);
    renderer.resize();
    syncHud();
    sdk.gameplayStart();
    announce(`Stage ${clamped} started.`);

    if (data.tip && !state.seenTips[data.tip]) {
      state.seenTips[data.tip] = true;
      persist();
      showTip(data.tip);
    }
  }

  function showTip(key) {
    const info = TIP_INFO[key];
    if (!info) return;
    el.tipTitle.textContent = info.title;
    el.tipGraphic.style.background = info.bg;
    el.tipGraphic.textContent = info.glyph;
    el.tipDesc.textContent = info.desc;
    if (!el.dlgTip.open) el.dlgTip.showModal();
  }

  function computeStars(revived, boostersUsed, maxCombo, peakBeltRatio) {
    if (!revived && boostersUsed <= 1 && (maxCombo >= 3 || peakBeltRatio <= 0.85)) {
      return { stars: 3, hint: 'Perfect Master Clear!' };
    }
    if (!revived || boostersUsed <= 1) {
      return { stars: 2, hint: 'Clean Clear! Use ≤1 booster & no revive for ★★★' };
    }
    return { stars: 1, hint: 'Stage Cleared! Retry for more stars.' };
  }

  function handleWin(lvl, maxCombo) {
    sdk.gameplayStop();
    audio.playWin();
    const { stars: earned, hint } = computeStars(engine.revivedOnce, engine.boostersUsed, maxCombo || 0, engine.peakBeltRatio);
    const reward = STAR_REWARDS[earned] || 30;
    const prev = state.stars[lvl] || 0;
    state.stars[lvl] = Math.max(prev, earned);
    if (lvl >= state.unlockedLevel && lvl < Levels.MAX_LEVELS) state.unlockedLevel = lvl + 1;
    state.coins += reward;
    state.bestCombo = Math.max(state.bestCombo, maxCombo || 0);
    state.totalCleared++;
    // Silently update invisible Adaptive AI profile
    state.profile = Levels.updatePlayerProfile(state.profile, {
      won: true,
      boostersUsed: engine.boostersUsed,
      revivesUsed: engine.revivesUsed,
      peakBeltRatio: engine.peakBeltRatio,
      maxCombo: maxCombo || 0
    });
    persist();
    syncHud();

    if (lvl % 5 === 0) sdk.happytime();

    el.winStars.textContent = '★'.repeat(earned) + '☆'.repeat(3 - earned);
    el.winStarHint.textContent = hint;
    if (lvl >= Levels.MAX_LEVELS) {
      el.winSub.textContent = 'All 100 Stages Mastered!';
      el.btnNextLevel.textContent = 'Replay Stage 100';
    } else if (lvl % Levels.CHAPTER_SIZE === 0) {
      el.winSub.textContent = `Chapter Cleared! Stages ${lvl + 1}–${Math.min(Levels.MAX_LEVELS, lvl + Levels.CHAPTER_SIZE)} Unlocked!`;
      el.btnNextLevel.textContent = `Play Stage ${lvl + 1}`;
    } else {
      el.winSub.textContent = `Stage ${lvl} Complete!`;
      el.btnNextLevel.textContent = 'Next Stage';
    }
    el.winReward.textContent = `+${reward} ◆ Tokens`;
    announce(`Stage ${lvl} cleared! ${earned} stars earned.`);
    setTimeout(() => { if (engine.status === 'win' && !el.dlgWin.open) el.dlgWin.showModal(); }, 650);
  }

  function handleFail() {
    sdk.gameplayStop();
    audio.playFail();
    // Silently record retry count for this stage (10+ activates invisible mercy!)
    state.levelRetries[engine.levelNum] = (state.levelRetries[engine.levelNum] || 0) + 1;
    state.profile = Levels.updatePlayerProfile(state.profile, {
      won: false,
      boostersUsed: engine.boostersUsed,
      revivesUsed: engine.revivesUsed,
      peakBeltRatio: 1.0,
      maxCombo: engine.maxCombo
    });
    persist();
    syncHud();
    const canAfford = state.coins >= REVIVE_COST;
    el.btnRevive.disabled = !canAfford;
    el.btnRevive.textContent = canAfford ? `Save Belt (◆ ${REVIVE_COST})` : `Need ◆ ${REVIVE_COST} (Have ${state.coins})`;
    el.reviveDesc.textContent = canAfford
      ? `Spend ${REVIVE_COST} ◆ Tokens to clear the belt & continue, or retry for free!`
      : 'Retry this stage for free to earn more ◆ Tokens!';
    announce('Belt full! Buy a revive with tokens or retry stage.');
    if (!el.dlgRevive.open) el.dlgRevive.showModal();
  }

  function tryBooster(type) {
    audio.unlock();
    if (engine.status !== 'playing' || engine.paused) return;
    const have = state.boosters[type] || 0;
    if (have <= 0 && state.coins < BOOSTER_COST) { audio.playLocked(); return; }

    let used = false;
    if (type === 'magnet') used = engine.useMagnet();
    else if (type === 'shuffle') used = engine.useShuffle();
    else if (type === 'wand') used = engine.useWand();
    else if (type === 'freeze') used = engine.useFreeze();
    else if (type === 'hammer') used = engine.useHammer();

    if (!used) { audio.playLocked(); return; }
    if (have > 0) state.boosters[type] = have - 1;
    else state.coins -= BOOSTER_COST;
    persist();
    syncHud();
  }

  el.btnPlayNext.addEventListener('click', () => {
    audio.unlock(); audio.playClick();
    startStage(DEV_UNLOCK_ALL ? (state.activeChapter * Levels.CHAPTER_SIZE + 1) : Math.min(Levels.MAX_LEVELS, state.unlockedLevel));
  });
  el.btnMute.addEventListener('click', () => {
    const anyOn = state.sfx || state.music;
    const nextOn = !anyOn;
    state.sfx = nextOn;
    state.music = nextOn;
    audio.setSfx(nextOn);
    audio.setMusic(nextOn);
    if (nextOn) {
      audio.unlock();
      audio.playClick();
    }
    persist();
    syncHud();
  });
  el.btnSettings.addEventListener('click', () => {
    audio.unlock(); audio.playClick();
    if (!el.playView.hidden) { engine.paused = true; sdk.gameplayStop(); }
    if (!el.dlgSettings.open) el.dlgSettings.showModal();
  });
  el.btnSettingsClose.addEventListener('click', () => el.dlgSettings.close());
  el.dlgSettings.addEventListener('close', () => {
    if (!el.playView.hidden && engine.status === 'playing') { engine.paused = false; sdk.gameplayStart(); }
  });

  el.toggleSfx.addEventListener('click', () => { audio.unlock(); state.sfx = !state.sfx; audio.setSfx(state.sfx); if (state.sfx) audio.playClick(); persist(); syncHud(); });
  el.toggleMusic.addEventListener('click', () => { audio.unlock(); state.music = !state.music; audio.setMusic(state.music); persist(); syncHud(); });
  el.btnRestartLevel.addEventListener('click', () => {
    el.dlgSettings.close();
    if (!el.playView.hidden && engine.taps >= 3) {
      state.levelRetries[engine.levelNum] = (state.levelRetries[engine.levelNum] || 0) + 1;
      persist();
    }
    startStage(el.playView.hidden ? state.unlockedLevel : engine.levelNum);
  });
  el.btnBackToMap.addEventListener('click', () => { el.dlgSettings.close(); showMap(); });
  el.btnTipClose.addEventListener('click', () => el.dlgTip.close());
  el.btnTipOk.addEventListener('click', () => el.dlgTip.close());

  el.btnNextLevel.addEventListener('click', () => {
    el.dlgWin.close();
    startStage(engine.levelNum >= Levels.MAX_LEVELS ? Levels.MAX_LEVELS : engine.levelNum + 1);
  });
  el.btnWinMap.addEventListener('click', () => { el.dlgWin.close(); showMap(); });

  el.btnRevive.addEventListener('click', () => {
    audio.unlock();
    if (state.coins < REVIVE_COST) return;
    state.coins -= REVIVE_COST;
    persist();
    syncHud();
    el.dlgRevive.close();
    engine.revive();
    sdk.gameplayStart();
  });
  el.btnReviveClose.addEventListener('click', () => { el.dlgRevive.close(); startStage(engine.levelNum); });
  el.btnRetryFromFail.addEventListener('click', () => { el.dlgRevive.close(); startStage(engine.levelNum); });

  el.btnMagnet.addEventListener('click', () => tryBooster('magnet'));
  el.btnShuffle.addEventListener('click', () => tryBooster('shuffle'));
  el.btnWand.addEventListener('click', () => tryBooster('wand'));
  el.btnFreeze.addEventListener('click', () => tryBooster('freeze'));
  el.btnHammer.addEventListener('click', () => tryBooster('hammer'));

  window.addEventListener('keydown', (e) => {
    if (el.dlgSettings.open || el.dlgTip.open || el.dlgWin.open || el.dlgRevive.open || el.playView.hidden) return;
    if (e.key === '1') tryBooster('magnet');
    else if (e.key === '2') tryBooster('shuffle');
    else if (e.key === '3') tryBooster('wand');
    else if (e.key === '4') tryBooster('freeze');
    else if (e.key === '5') tryBooster('hammer');
    else if (e.key.toLowerCase() === 'r') startStage(engine.levelNum);
    else if (e.key.toLowerCase() === 'm') el.btnMute.click();
  });

  document.addEventListener('visibilitychange', () => {
    audio.setAdMuted(!!document.hidden);
  });

  el.canvas.addEventListener('pointerdown', (e) => {
    audio.unlock();
    if (engine.status !== 'playing' || engine.paused) return;
    const pt = renderer.clientToStage(e.clientX, e.clientY);
    const cell = engine.hitTestCell(pt.x, pt.y);
    if (cell) engine.tapCell(cell.r, cell.c);
  });
  el.canvas.addEventListener('pointermove', (e) => {
    if (engine.status !== 'playing') { renderer.hoverCell = null; return; }
    const pt = renderer.clientToStage(e.clientX, e.clientY);
    renderer.hoverCell = engine.hitTestCell(pt.x, pt.y);
  });
  el.canvas.addEventListener('pointerleave', () => { renderer.hoverCell = null; });

  new ResizeObserver(() => renderer.resize()).observe(el.canvas.parentElement);
  window.addEventListener('resize', () => renderer.resize());

  window.__ORB_FOUNDRY__ = { engine, state, sdk, startStage, showMap };

  const STEP = 1 / 60;
  let last = performance.now(), acc = 0;
  function frame(now) {
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    if (!el.playView.hidden) {
      while (acc >= STEP) { engine.step(STEP); acc -= STEP; }
      renderer.render(engine);
    }
    requestAnimationFrame(frame);
  }

  (async function boot() {
    // Render Stage Map instantaneously at 0ms (never show empty screen waiting for SDK!)
    const urlLvl = parseInt(new URLSearchParams(window.location.search).get('level') || '', 10);
    if (urlLvl >= 1) { showMap(); startStage(urlLvl); }
    else showMap();
    requestAnimationFrame(frame);

    sdk.loadingStart();
    await sdk.init();
    const loaded = sdk.loadData();
    if (loaded) {
      hydrateSave(loaded);
      audio.setSfx(state.sfx);
      audio.setMusic(state.music);
      syncHud();
      if (!el.mapView.hidden) renderMap();
    }
    sdk.loadingStop();
  })();
})();

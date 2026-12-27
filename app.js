/* Marble Loop — App Controller (Zero Ads, Token Life/Revive, Retry, Cloud Save v2) */
(function () {
  'use strict';

  // Production Progression: Stage 1 unlocked; clear each stage to unlock the next!
  const DEV_UNLOCK_ALL = false;
  const BOOSTER_COST = 40;
  // Fair, transparent escalating revive cap per run (resets cleanly on Retry / Next Stage!)
  const REVIVE_COSTS = [60, 120];
  const MAX_REVIVES_PER_RUN = REVIVE_COSTS.length;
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
    homeView: document.getElementById('homeView'),
    btnHomePlay: document.getElementById('btnHomePlay'),
    btnOpenMap: document.getElementById('btnOpenMap'),
    btnMapHome: document.getElementById('btnMapHome'),
    btnBackToHome: document.getElementById('btnBackToHome'),
    homeChapterPill: document.getElementById('homeChapterPill'),
    homePct: document.getElementById('homePct'),
    tagDailyBonus: document.getElementById('tagDailyBonus'),
    tagDailyStage: document.getElementById('tagDailyStage'),
    mapChestDot: document.getElementById('mapChestDot'),
    homeRecords: document.getElementById('homeRecords'),
    subDailyBonus: document.getElementById('subDailyBonus'),
    subDailyStage: document.getElementById('subDailyStage'),
    subThemes: document.getElementById('subThemes'),
    subBadges: document.getElementById('subBadges'),
    mapView: document.getElementById('mapView'),
    playView: document.getElementById('playView'),
    mapScroll: document.getElementById('mapScroll'),
    mapSubtitle: document.getElementById('mapSubtitle'),
    starTotalPill: document.getElementById('starTotalPill'),
    btnDailyBonus: document.getElementById('btnDailyBonus'),
    btnDailyStage: document.getElementById('btnDailyStage'),
    btnThemes: document.getElementById('btnThemes'),
    btnBadges: document.getElementById('btnBadges'),
    milestoneFill: document.getElementById('milestoneFill'),
    milestoneLabel: document.getElementById('milestoneLabel'),
    gameStage: document.getElementById('gameStage'),
    chapterStrip: document.getElementById('chapterStrip'),
    mapTrack: document.getElementById('mapTrack'),
    mapPathSvg: document.getElementById('mapPathSvg'),
    mapNodes: document.getElementById('mapNodes'),
    btnPlayNext: document.getElementById('btnPlayNext'),
    btnSettings: document.getElementById('btnSettings'),
    btnMute: document.getElementById('btnMute'),
    iconSoundOn: document.getElementById('iconSoundOn'),
    iconSoundOff: document.getElementById('iconSoundOff'),
    audioToast: document.getElementById('audioToast'),
    canvas: document.getElementById('gameCanvas'),
    liveAnnouncer: document.getElementById('liveAnnouncer'),
    btnMagnet: document.getElementById('btnMagnet'),
    btnShuffle: document.getElementById('btnShuffle'),
    btnWand: document.getElementById('btnWand'),
    btnVacuum: document.getElementById('btnVacuum'),
    btnHammer: document.getElementById('btnHammer'),
    badgeMagnet: document.getElementById('badgeMagnet'),
    badgeShuffle: document.getElementById('badgeShuffle'),
    badgeWand: document.getElementById('badgeWand'),
    badgeVacuum: document.getElementById('badgeVacuum'),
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
    winPb: document.getElementById('winPb'),
    winStarHint: document.getElementById('winStarHint'),
    winRecords: document.getElementById('winRecords'),
    winReward: document.getElementById('winReward'),
    btnNextLevel: document.getElementById('btnNextLevel'),
    btnWinMap: document.getElementById('btnWinMap'),
    dlgThemes: document.getElementById('dlgThemes'),
    btnThemesClose: document.getElementById('btnThemesClose'),
    themeGrid: document.getElementById('themeGrid'),
    dlgBadges: document.getElementById('dlgBadges'),
    btnBadgesClose: document.getElementById('btnBadgesClose'),
    badgeList: document.getElementById('badgeList'),
    dlgReward: document.getElementById('dlgReward'),
    rewardTitle: document.getElementById('rewardTitle'),
    rewardIcon: document.getElementById('rewardIcon'),
    rewardMsg: document.getElementById('rewardMsg'),
    rewardPill: document.getElementById('rewardPill'),
    btnRewardOk: document.getElementById('btnRewardOk'),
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
    boosters: { magnet: 3, shuffle: 3, wand: 3, vacuum: 3, hammer: 3 },
    sfx: true,
    music: true,
    seenTips: {},
    bestCombo: 0,
    totalCleared: 0,
    levelRetries: {}, // silent per-level retry counter (10+ activates invisible mercy!)
    profile: Levels.defaultPlayerProfile(),
    theme: 'royal',
    daily: { lastClaimDate: '', totalClaimed: 0 },
    dailyStageDone: '',
    claimedChapters: {},
    badges: {},
    bestTimes: {}
  };

  const THEME_DEFS = [
    { id: 'royal', name: 'Royal Blue', reqStars: 0, grad: 'linear-gradient(135deg,#3b7be0,#1d4388)' },
    { id: 'candy', name: 'Candy Pop', reqStars: 15, grad: 'linear-gradient(135deg,#f05ca8,#7c1c57)' },
    { id: 'ocean', name: 'Ocean Crystal', reqStars: 40, grad: 'linear-gradient(135deg,#1cc6db,#09445c)' },
    { id: 'neon', name: 'Neon Glow', reqStars: 75, grad: 'linear-gradient(135deg,#5b5ce6,#181452)' },
    { id: 'gold', name: 'Royal Gold', reqStars: 120, grad: 'linear-gradient(135deg,#ffd24c,#6b4908)' }
  ];

  const BADGE_DEFS = [
    { id: 'first_win', icon: '🎯', title: 'First Loop', desc: 'Clear your first stage' },
    { id: 'combo_king', icon: '🔥', title: 'Combo King', desc: 'Hit an 8+ combo streak' },
    { id: 'pure_skill', icon: '✨', title: 'Pure Skill', desc: 'Win a stage with 0 power-ups & 0 revives' },
    { id: 'star_collector', icon: '⭐', title: 'Star Seeker', desc: 'Collect 30 total stars' },
    { id: 'chapter_champ', icon: '👑', title: 'Chapter Champ', desc: 'Clear all 20 stages in any chapter' },
    { id: 'master_100', icon: '💎', title: 'Star Legend', desc: 'Collect 100 total stars' }
  ];

  const DAILY_GIFTS = [
    { coins: 50, booster: null, label: 'Welcome Gift' },
    { coins: 75, booster: null, label: 'Friendly Check-In' },
    { coins: 100, booster: null, label: 'Playful Bonus' },
    { coins: 125, booster: 'vacuum', label: 'Mega Gift + 1 Vacuum!' }
  ];

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function getTotalStars() {
    return Object.values(state.stars).reduce((s, v) => s + (Number(v) || 0), 0);
  }
  const THEME_COLORS = {
    royal: '#193a75',
    candy: '#8a195c',
    ocean: '#0a586e',
    neon: '#1d1666',
    gold: '#5e3f07'
  };
  function applyTheme(id) {
    const valid = THEME_DEFS.some((t) => t.id === id) ? id : 'royal';
    state.theme = valid;
    if (el.gameStage) el.gameStage.setAttribute('data-theme', valid);
    document.body.setAttribute('data-theme', valid);
    const metaTheme = document.getElementById('metaThemeColor');
    if (metaTheme) metaTheme.setAttribute('content', THEME_COLORS[valid] || THEME_COLORS.royal);
    renderer.themeId = valid;
  }
  function showRewardModal(icon, title, msg, pill) {
    el.rewardIcon.textContent = icon;
    el.rewardTitle.textContent = title;
    el.rewardMsg.textContent = msg;
    el.rewardPill.textContent = pill;
    if (!el.dlgReward.open) el.dlgReward.showModal();
  }
  function isChapterComplete(chIdx) {
    const a = chIdx * Levels.CHAPTER_SIZE + 1;
    const b = Math.min(Levels.MAX_LEVELS, a + Levels.CHAPTER_SIZE - 1);
    for (let l = a; l <= b; l++) if (!state.stars[l]) return false;
    return true;
  }
  function checkAndUnlockBadges(ctx = {}) {
    const totalStars = getTotalStars();
    const unlock = (id) => { if (!state.badges[id]) state.badges[id] = true; };
    if (state.totalCleared >= 1) unlock('first_win');
    if ((ctx.maxCombo || state.bestCombo) >= 8) unlock('combo_king');
    if (ctx.won && ctx.boostersUsed === 0 && ctx.revivesUsed === 0) unlock('pure_skill');
    if (totalStars >= 30) unlock('star_collector');
    if (totalStars >= 100) unlock('master_100');
    for (let ch = 0; ch < 5; ch++) if (isChapterComplete(ch)) unlock('chapter_champ');
  }

  let winTimer = null;
  let sessionMutated = false;

  const isPlainObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const clampInt = (v, min, max, fallback) => {
    if (v === null || v === '' || typeof v === 'boolean') return fallback;
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.floor(n)));
  };

  function hydrateSave(raw) {
    if (!isPlainObj(raw)) return;
    if (isPlainObj(raw.stars)) {
      const cleanStars = {};
      for (const [k, v] of Object.entries(raw.stars)) {
        const lvl = Number(k);
        const s = clampInt(v, 0, 3, 0);
        if (Number.isInteger(lvl) && lvl >= 1 && lvl <= Levels.MAX_LEVELS && s > 0) cleanStars[lvl] = s;
      }
      state.stars = cleanStars;
    }
    // Ensure saved unlocks respect real earned progression & never NaN-bypass!
    let maxStarred = 0;
    for (const [k, v] of Object.entries(state.stars)) {
      if (Number(v) > 0) maxStarred = Math.max(maxStarred, Number(k));
    }
    const earnedCap = Math.min(Levels.MAX_LEVELS, maxStarred + 1);
    if (DEV_UNLOCK_ALL) {
      state.unlockedLevel = Levels.MAX_LEVELS;
    } else {
      const savedUnlock = clampInt(raw.unlockedLevel, 1, Levels.MAX_LEVELS, 1);
      state.unlockedLevel = Math.max(1, Math.min(savedUnlock, earnedCap));
    }
    const maxCh = Math.min(4, Math.floor((state.unlockedLevel - 1) / Levels.CHAPTER_SIZE));
    state.activeChapter = clampInt(raw.activeChapter, 0, maxCh, maxCh);
    state.coins = clampInt(raw.coins, 0, 999999, state.coins);
    if (isPlainObj(raw.boosters)) {
      const cleanB = { magnet: 3, shuffle: 3, wand: 3, vacuum: 3, hammer: 3 };
      for (const k of Object.keys(cleanB)) {
        if (k in raw.boosters) cleanB[k] = clampInt(raw.boosters[k], 0, 999, cleanB[k]);
      }
      // Carry over old Freeze charges into the new Vacuum power!
      if (!('vacuum' in raw.boosters) && 'freeze' in raw.boosters) {
        cleanB.vacuum = clampInt(raw.boosters.freeze, 0, 999, 3);
      }
      state.boosters = cleanB;
    }
    if (typeof raw.sfx === 'boolean') state.sfx = raw.sfx;
    if (typeof raw.music === 'boolean') state.music = raw.music;
    if (isPlainObj(raw.seenTips)) {
      const cleanTips = {};
      for (const k of ['ice', 'arrow', 'mystery', 'portal']) if (raw.seenTips[k]) cleanTips[k] = true;
      state.seenTips = cleanTips;
    }
    state.bestCombo = clampInt(raw.bestCombo, 0, 9999, state.bestCombo);
    state.totalCleared = clampInt(raw.totalCleared, 0, 999999, state.totalCleared);
    if (isPlainObj(raw.levelRetries)) {
      const cleanRetries = {};
      for (const [k, v] of Object.entries(raw.levelRetries)) {
        const lvl = Number(k);
        const rc = clampInt(v, 0, 9999, 0);
        if (Number.isInteger(lvl) && lvl >= 1 && lvl <= Levels.MAX_LEVELS && rc > 0) cleanRetries[lvl] = rc;
      }
      state.levelRetries = cleanRetries;
    }
    if (isPlainObj(raw.profile)) {
      const d = Levels.defaultPlayerProfile();
      const rp = raw.profile;
      state.profile = {
        played: clampInt(rp.played, 0, 999999, d.played),
        wins: clampInt(rp.wins, 0, 999999, d.wins),
        losses: clampInt(rp.losses, 0, 999999, d.losses),
        winStreak: clampInt(rp.winStreak, 0, 9999, d.winStreak),
        lossStreak: clampInt(rp.lossStreak, 0, 9999, d.lossStreak),
        totalBoosters: clampInt(rp.totalBoosters, 0, 999999, d.totalBoosters),
        totalRevives: clampInt(rp.totalRevives, 0, 999999, d.totalRevives),
        avgBeltPeak: Number.isFinite(Number(rp.avgBeltPeak)) ? Math.max(0, Math.min(1, Number(rp.avgBeltPeak))) : d.avgBeltPeak,
        avgCombo: Number.isFinite(Number(rp.avgCombo)) ? Math.max(0, Math.min(999, Number(rp.avgCombo))) : d.avgCombo,
        skillScore: Number.isFinite(Number(rp.skillScore)) ? Math.max(10, Math.min(98, Number(rp.skillScore))) : d.skillScore,
        recentHistory: Array.isArray(rp.recentHistory)
          ? rp.recentHistory.filter(isPlainObj).slice(-8).map((h) => ({
            lvl: clampInt(h.lvl, 0, Levels.MAX_LEVELS, 0),
            won: !!h.won,
            boosters: clampInt(h.boosters, 0, 99, 0),
            revives: clampInt(h.revives, 0, 99, 0),
            peakBelt: Number.isFinite(Number(h.peakBelt)) ? Math.max(0, Math.min(1, Number(h.peakBelt))) : 0.5,
            maxCombo: clampInt(h.maxCombo, 0, 999, 0),
            avgTapSec: Number.isFinite(Number(h.avgTapSec)) ? Math.max(0.2, Math.min(10, Number(h.avgTapSec))) : 1.8
          }))
          : [],
        enabled: rp.enabled !== false
      };
    }
    if (typeof raw.theme === 'string' && THEME_DEFS.some((t) => t.id === raw.theme)) state.theme = raw.theme;
    if (isPlainObj(raw.daily)) {
      state.daily = {
        lastClaimDate: typeof raw.daily.lastClaimDate === 'string' ? raw.daily.lastClaimDate.slice(0, 10) : '',
        totalClaimed: clampInt(raw.daily.totalClaimed, 0, 99999, 0)
      };
    }
    if (typeof raw.dailyStageDone === 'string') state.dailyStageDone = raw.dailyStageDone.slice(0, 10);
    if (isPlainObj(raw.claimedChapters)) {
      const cc = {};
      for (let ch = 0; ch < 5; ch++) if (raw.claimedChapters[ch]) cc[ch] = true;
      state.claimedChapters = cc;
    }
    if (isPlainObj(raw.badges)) {
      const cb = {};
      for (const bd of BADGE_DEFS) if (raw.badges[bd.id]) cb[bd.id] = true;
      state.badges = cb;
    }
    if (isPlainObj(raw.bestTimes)) {
      const bt = {};
      for (const [k, v] of Object.entries(raw.bestTimes)) {
        const lvl = Number(k), sec = Number(v);
        if (Number.isInteger(lvl) && lvl >= 1 && lvl <= Levels.MAX_LEVELS && Number.isFinite(sec) && sec > 0 && sec < 9999) {
          bt[lvl] = Number(sec.toFixed(1));
        }
      }
      state.bestTimes = bt;
    }
  }

  const persist = () => { sessionMutated = true; sdk.saveData(state); };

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
    el.levelBadge.textContent = (!el.playView.hidden && engine.isDaily)
      ? 'Daily Stage'
      : `Stage ${el.playView.hidden ? startBtnLvl : engine.levelNum}`;
    el.btnPlayNext.textContent = DEV_UNLOCK_ALL
      ? `Play Stage ${startBtnLvl} (All Unlocked)`
      : `Play Stage ${Math.min(Levels.MAX_LEVELS, state.unlockedLevel)}`;

    // Sync active theme visuals
    const thDef = THEME_DEFS.find((t) => t.id === state.theme) || THEME_DEFS[0];
    const totalStarsNow = getTotalStars();
    applyTheme(totalStarsNow >= thDef.reqStars ? state.theme : 'royal');

    // Daily Bonus & Daily Stage cards (zero guilt — never resets!)
    const today = todayKey();
    const dailyReady = state.daily.lastClaimDate !== today;
    el.btnDailyBonus.classList.toggle('ready', dailyReady);
    el.btnDailyBonus.classList.toggle('claimed', !dailyReady);
    if (el.subDailyBonus) el.subDailyBonus.textContent = dailyReady ? 'Ready • Free ◆' : `✓ Claimed (${state.daily.totalClaimed})`;

    const dsDone = state.dailyStageDone === today;
    el.btnDailyStage.classList.toggle('ready', !dsDone);
    el.btnDailyStage.classList.toggle('claimed', dsDone);
    if (el.subDailyStage) el.subDailyStage.textContent = dsDone ? '✓ Done Today' : '+120 ◆ + Vacuum';

    const unlockedThemes = THEME_DEFS.filter((t) => totalStarsNow >= t.reqStars).length;
    if (el.subThemes) el.subThemes.textContent = `${unlockedThemes} / ${THEME_DEFS.length} Unlocked`;
    checkAndUnlockBadges({});
    const unlockedBadges = BADGE_DEFS.filter((b) => state.badges[b.id]).length;
    if (el.subBadges) el.subBadges.textContent = `${unlockedBadges} / ${BADGE_DEFS.length} Earned`;
    if (el.homeRecords) el.homeRecords.textContent = `Combo ${state.bestCombo} • Clears ${state.totalCleared}`;
    if (el.homeChapterPill) el.homeChapterPill.textContent = `Chapter ${Math.floor((Math.min(Levels.MAX_LEVELS, state.unlockedLevel) - 1) / Levels.CHAPTER_SIZE) + 1}`;
    // Next-Theme Star Milestone Progress Bar (declared before reading nextTh!)
    const nextTh = THEME_DEFS.find((t) => totalStarsNow < t.reqStars);
    if (el.homePct) el.homePct.textContent = nextTh ? `${Math.min(100, Math.round((totalStarsNow / nextTh.reqStars) * 100))}%` : 'MAX';
    if (el.tagDailyBonus) el.tagDailyBonus.hidden = !dailyReady;
    if (el.tagDailyStage) el.tagDailyStage.hidden = dsDone;
    if (el.mapChestDot) {
      let anyChest = false;
      for (let ch = 0; ch < 5; ch++) if (isChapterComplete(ch) && !state.claimedChapters[ch]) { anyChest = true; break; }
      el.mapChestDot.hidden = !anyChest;
    }
    if (el.btnHomePlay) el.btnHomePlay.textContent = `▶ Play Stage ${Math.min(Levels.MAX_LEVELS, state.unlockedLevel)}`;

    if (nextTh) {
      el.milestoneFill.style.width = `${Math.min(100, Math.round((totalStarsNow / nextTh.reqStars) * 100))}%`;
      el.milestoneLabel.textContent = `Next Theme: ${nextTh.name} (★ ${totalStarsNow} / ${nextTh.reqStars})`;
    } else {
      el.milestoneFill.style.width = '100%';
      el.milestoneLabel.textContent = `All 5 Themes Unlocked! ★ ${totalStarsNow} / ${Levels.MAX_LEVELS * 3}`;
    }

    const anyOn = state.sfx || state.music;
    el.btnMute.setAttribute('aria-pressed', String(!anyOn));
    el.btnMute.setAttribute('aria-label', anyOn ? 'Mute audio' : 'Unmute audio');
    el.btnMute.setAttribute('title', anyOn ? 'Sound ON (click to Mute)' : 'MUTED (click to Unmute)');
    el.iconSoundOn.toggleAttribute('hidden', !anyOn);
    el.iconSoundOff.toggleAttribute('hidden', anyOn);

    el.toggleSfx.setAttribute('aria-pressed', String(state.sfx));
    el.stateSfx.textContent = state.sfx ? 'ON' : 'OFF';
    el.toggleMusic.setAttribute('aria-pressed', String(state.music));
    el.stateMusic.textContent = state.music ? 'ON' : 'OFF';

    // Real Star progress counter (out of 300 total stars across 100 stages!)
    const totalStars = Object.values(state.stars).reduce((s, v) => s + (Number(v) || 0), 0);
    el.starTotalPill.textContent = `★ ${totalStars} / ${Levels.MAX_LEVELS * 3}`;
    el.bestStats.textContent = `Best Combo: ${state.bestCombo} • Total Cleared: ${state.totalCleared}`;

    for (const [k, badge] of [
      ['magnet', el.badgeMagnet],
      ['shuffle', el.badgeShuffle],
      ['wand', el.badgeWand],
      ['vacuum', el.badgeVacuum],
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
      const hasChest = isChapterComplete(ch) && !state.claimedChapters[ch];
      pill.disabled = locked;
      pill.className = `chapter-pill${ch === state.activeChapter ? ' active' : ''}${hasChest ? ' has-chest' : ''}`;
      pill.textContent = locked ? `🔒 ${a}–${b}` : hasChest ? `🎁 ${a}–${b}` : `${a}–${b}`;
      pill.setAttribute('aria-selected', String(ch === state.activeChapter));
      pill.setAttribute('aria-controls', 'mapScroll');
      if (!locked) {
        pill.addEventListener('click', () => {
          state.activeChapter = ch;
          syncHud();
          renderMap();
        });
        pill.addEventListener('keydown', (ev) => {
          if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
          const dir = ev.key === 'ArrowRight' ? 1 : -1;
          const next = ch + dir;
          if (next >= 0 && next <= unlockedCh) {
            state.activeChapter = next;
            syncHud(); renderMap();
            el.chapterStrip.children[next]?.focus();
          }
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
    // Chapter milestone chest button at top of completed chapters!
    const chComplete = isChapterComplete(state.activeChapter);
    if (chComplete && !state.claimedChapters[state.activeChapter]) {
      const chestBtn = document.createElement('button');
      chestBtn.type = 'button';
      chestBtn.className = 'chapter-chest-btn';
      chestBtn.style.left = `${w / 2}px`;
      chestBtn.style.top = `46px`;
      chestBtn.textContent = `🎁 Claim Ch.${state.activeChapter + 1} Chest (+150 ◆)`;
      chestBtn.addEventListener('click', () => {
        const ch = state.activeChapter;
        if (state.claimedChapters[ch]) return;
        state.claimedChapters[ch] = true;
        state.coins += 150;
        for (const k of ['magnet', 'shuffle', 'wand', 'vacuum', 'hammer']) {
          state.boosters[k] = (state.boosters[k] || 0) + 1;
        }
        checkAndUnlockBadges({});
        audio.unlock(); audio.playWin();
        persist(); syncHud(); renderMap();
        showRewardModal('🏆', 'CHAPTER CHEST!', `Chapter ${ch + 1} Mastered!`, '+150 ◆ & +1 Every Power!');
      });
      el.mapNodes.appendChild(chestBtn);
    } else {
      const capTag = document.createElement('div');
      capTag.className = 'map-endless-badge';
      capTag.style.left = `${w / 2}px`;
      capTag.style.top = `46px`;
      capTag.textContent = chComplete
        ? `✓ Chapter ${state.activeChapter + 1} Chest Claimed`
        : toLvl < Levels.MAX_LEVELS
          ? `Clear ${toLvl} → Unlock ${toLvl + 1}–${Math.min(Levels.MAX_LEVELS, toLvl + chSize)}`
          : '★ Grand Finale (Stage 100) ★';
      el.mapNodes.appendChild(capTag);
    }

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

  // Smooth click-and-drag scrolling with momentum on desktop + touch cancel safety!
  let isMapDragging = false, mapDragMoved = false, dragPointerId = null, dragResetTimer = null;
  let dragStartY = 0, dragStartScroll = 0, dragVel = 0, lastDragY = 0, lastDragT = 0;
  el.mapScroll.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (dragResetTimer) { clearTimeout(dragResetTimer); dragResetTimer = null; }
    isMapDragging = true;
    dragPointerId = e.pointerId;
    mapDragMoved = false;
    dragStartY = e.clientY;
    lastDragY = e.clientY;
    lastDragT = performance.now();
    dragStartScroll = el.mapScroll.scrollTop;
    dragVel = 0;
    el.mapScroll.classList.add('dragging');
  });
  window.addEventListener('pointermove', (e) => {
    if (!isMapDragging || e.pointerId !== dragPointerId) return;
    const dy = e.clientY - dragStartY;
    if (Math.abs(dy) > 6) mapDragMoved = true;
    el.mapScroll.scrollTop = dragStartScroll - dy;
    const now = performance.now();
    const dt = Math.max(8, now - lastDragT);
    dragVel = (lastDragY - e.clientY) / dt;
    lastDragY = e.clientY;
    lastDragT = now;
  });
  const endMapDrag = (e) => {
    if (!isMapDragging || (e && dragPointerId !== null && e.pointerId !== dragPointerId)) return;
    isMapDragging = false;
    dragPointerId = null;
    el.mapScroll.classList.remove('dragging');
    if (mapDragMoved && Math.abs(dragVel) > 0.08 && !el.mapView.hidden) {
      let v = dragVel * 16;
      const glide = () => {
        if (Math.abs(v) < 0.4 || isMapDragging || el.mapView.hidden) return;
        el.mapScroll.scrollTop += v;
        v *= 0.92;
        requestAnimationFrame(glide);
      };
      requestAnimationFrame(glide);
    }
    dragResetTimer = setTimeout(() => { mapDragMoved = false; dragResetTimer = null; }, 40);
  };
  window.addEventListener('pointerup', endMapDrag);
  window.addEventListener('pointercancel', endMapDrag);

  function showHome() {
    if (winTimer) { clearTimeout(winTimer); winTimer = null; }
    sdk.gameplayStop();
    el.playView.hidden = true;
    el.mapView.hidden = true;
    el.homeView.hidden = false;
    engine.status = 'idle';
    acc = 0;
    syncHud();
  }

  function showMap() {
    if (winTimer) { clearTimeout(winTimer); winTimer = null; }
    sdk.gameplayStop();
    el.homeView.hidden = true;
    el.playView.hidden = true;
    el.mapView.hidden = false;
    engine.status = 'idle';
    acc = 0;
    syncHud();
    renderMap();
  }

  function startStage(lvl) {
    if (winTimer) { clearTimeout(winTimer); winTimer = null; }
    let clamped = Math.max(1, Math.min(Levels.MAX_LEVELS, Math.floor(lvl)));
    if (!DEV_UNLOCK_ALL && clamped > state.unlockedLevel) clamped = state.unlockedLevel;
    state.activeChapter = Math.floor((clamped - 1) / Levels.CHAPTER_SIZE);
    el.homeView.hidden = true;
    el.mapView.hidden = true;
    el.playView.hidden = false;
    acc = 0;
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
    engine.paused = true;
    sdk.gameplayStop();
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
    if (!revived && boostersUsed <= 3) {
      return { stars: 2, hint: 'Clean Clear! Use ≤1 booster & no revive for ★★★' };
    }
    return { stars: 1, hint: 'Stage Cleared! Retry with fewer boosters for more stars.' };
  }

  function renderStarsHtml(earned) {
    return `<span class="sr-only">${earned} of 3 stars</span><span aria-hidden="true">${'★'.repeat(earned)}${'<span class="star-empty">☆</span>'.repeat(3 - earned)}</span>`;
  }

  function startDailyStage(dateKey) {
    if (winTimer) { clearTimeout(winTimer); winTimer = null; }
    const key = dateKey || todayKey();
    const data = Levels.getDailyChallengeData(key);
    el.homeView.hidden = true;
    el.mapView.hidden = true;
    el.playView.hidden = false;
    acc = 0;
    engine.loadLevel(0, null, 0, data);
    renderer.resize();
    syncHud();
    sdk.gameplayStart();
  }

  function restartCurrentStage() {
    if (!el.playView.hidden && engine.isDaily) {
      startDailyStage(engine.dailyDate || todayKey());
    } else {
      startStage(el.playView.hidden ? state.unlockedLevel : engine.levelNum);
    }
  }

  function handleWin(lvl, maxCombo) {
    sdk.gameplayStop();
    audio.playWin();
    const { stars: earned, hint } = computeStars(engine.revivedOnce, engine.boostersUsed, maxCombo || 0, engine.peakBeltRatio);
    const clearSec = Number(engine.elapsed.toFixed(1));
    let reward = STAR_REWARDS[earned] || 30;
    let isPb = false;

    if (engine.isDaily) {
      const runDate = engine.dailyDate || todayKey();
      const firstToday = state.dailyStageDone !== runDate;
      if (firstToday) {
        state.dailyStageDone = runDate;
        reward = 120;
        state.boosters.vacuum = (state.boosters.vacuum || 0) + 1;
      } else {
        reward = 25;
      }
      state.coins += reward;
      state.bestCombo = Math.max(state.bestCombo, maxCombo || 0);
      state.totalCleared++;
      checkAndUnlockBadges({ won: true, maxCombo: maxCombo || 0, boostersUsed: engine.boostersUsed, revivesUsed: engine.revivesUsed });
      persist(); syncHud();
      el.winStars.innerHTML = renderStarsHtml(earned);
      el.winSub.textContent = firstToday ? 'Daily Challenge Complete!' : 'Daily Replay Complete!';
      el.winPb.hidden = !firstToday;
      el.winPb.textContent = '🎁 +1 Vacuum Bonus!';
      el.winStarHint.textContent = firstToday ? 'Come back tomorrow for a fresh Daily Stage!' : 'Fresh challenge unlocks tomorrow!';
      el.winRecords.textContent = `Time: ${clearSec.toFixed(1)}s • Best Combo: ${maxCombo || 0}`;
      el.winReward.textContent = `+${reward} ◆ Tokens`;
      el.btnNextLevel.textContent = 'Back to Map';
    } else {
      const prevStarsTotal = getTotalStars();
      const prev = state.stars[lvl] || 0;
      const isFirstClear = prev === 0;
      if (isFirstClear) {
        reward = STAR_REWARDS[earned] || 30;
      } else if (earned > prev) {
        reward = Math.max(20, (STAR_REWARDS[earned] || 30) - (STAR_REWARDS[prev] || 0));
      } else {
        reward = 20; // Fair modest replay bonus (no infinite Stage 1 +80 farming!)
      }
      state.stars[lvl] = Math.max(prev, earned);
      const newStarsTotal = getTotalStars();
      const newlyUnlockedTheme = THEME_DEFS.find((t) => t.reqStars > 0 && prevStarsTotal < t.reqStars && newStarsTotal >= t.reqStars);
      if (lvl >= state.unlockedLevel && lvl < Levels.MAX_LEVELS) state.unlockedLevel = lvl + 1;
      const prevBest = state.bestTimes[lvl];
      if (!prevBest || clearSec < prevBest) {
        state.bestTimes[lvl] = clearSec;
        isPb = !!prevBest;
      }
      state.coins += reward;
      state.bestCombo = Math.max(state.bestCombo, maxCombo || 0);
      if (isFirstClear) {
        state.totalCleared++;
        // Silently update invisible Adaptive AI profile only on first clear (prevents replay inflation!)
        state.profile = Levels.updatePlayerProfile(state.profile, {
          levelNum: lvl,
          won: true,
          boostersUsed: engine.boostersUsed,
          revivesUsed: engine.revivesUsed,
          peakBeltRatio: engine.peakBeltRatio,
          maxCombo: maxCombo || 0,
          avgTapInterval: engine.avgTapInterval
        });
      }
      checkAndUnlockBadges({ won: true, maxCombo: maxCombo || 0, boostersUsed: engine.boostersUsed, revivesUsed: engine.revivesUsed });
      persist();
      syncHud();
      if (isFirstClear && lvl % 5 === 0) sdk.happytime();

      el.winStars.innerHTML = renderStarsHtml(earned);
      el.winPb.hidden = !(isPb || newlyUnlockedTheme);
      el.winPb.textContent = newlyUnlockedTheme
        ? `🎨 Theme Unlocked: ${newlyUnlockedTheme.name}!`
        : '⚡ New Personal Best!';
      el.winStarHint.textContent = isFirstClear || earned > prev ? hint : `Replay bonus (+${reward} ◆) — beat your record!`;
      el.winRecords.textContent = `Time: ${clearSec.toFixed(1)}s${state.bestTimes[lvl] ? ` (Best: ${state.bestTimes[lvl].toFixed(1)}s)` : ''} • Combo: ${maxCombo || 0}`;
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
    }
    announce(`Stage cleared! ${earned} stars earned.`);
    if (winTimer) clearTimeout(winTimer);
    winTimer = setTimeout(() => {
      winTimer = null;
      if (engine.status === 'win' && !el.dlgWin.open && !el.dlgSettings.open && !el.playView.hidden) {
        el.dlgWin.showModal();
      }
    }, 650);
  }

  function handleFail() {
    sdk.gameplayStop();
    audio.playFail();
    if (!engine.isDaily) {
      // Silently record retry count for this stage (10+ activates invisible mercy!)
      state.levelRetries[engine.levelNum] = (state.levelRetries[engine.levelNum] || 0) + 1;
      state.profile = Levels.updatePlayerProfile(state.profile, {
        levelNum: engine.levelNum,
        won: false,
        boostersUsed: engine.boostersUsed,
        revivesUsed: engine.revivesUsed,
        peakBeltRatio: 1.0,
        maxCombo: engine.maxCombo,
        avgTapInterval: engine.avgTapInterval
      });
      persist();
    }
    syncHud();
    const usedCount = engine.revivesUsed || 0;
    const savesLeft = Math.max(0, MAX_REVIVES_PER_RUN - usedCount);
    const nextCost = savesLeft > 0 ? REVIVE_COSTS[usedCount] : null;
    const canAfford = nextCost !== null && state.coins >= nextCost;
    el.btnRevive.disabled = !canAfford;
    if (nextCost === null) {
      el.btnRevive.textContent = `Max Saves Used (${MAX_REVIVES_PER_RUN}/${MAX_REVIVES_PER_RUN})`;
      el.reviveDesc.textContent = 'No more saves left on this run — hit Retry Stage to try again for free!';
    } else if (canAfford) {
      el.btnRevive.textContent = `Save Belt (◆ ${nextCost}) • ${savesLeft} left`;
      el.reviveDesc.textContent = `Save ${usedCount + 1}/${MAX_REVIVES_PER_RUN}: spend ${nextCost} ◆ Tokens to clear the belt & continue, or retry for free!`;
    } else {
      el.btnRevive.textContent = `Need ◆ ${nextCost} (Have ${state.coins})`;
      el.reviveDesc.textContent = 'Retry free or replay an earlier stage to earn more ◆ Tokens!';
    }
    announce('Belt full! Buy a revive with tokens or retry stage.');
    if (!el.dlgRevive.open) {
      el.dlgRevive.showModal();
      (canAfford ? el.btnRevive : el.btnRetryFromFail).focus();
    }
  }

  const boosterPulseTimers = {};
  function tryBooster(type) {
    audio.unlock();
    if (engine.status !== 'playing' || engine.paused) return;
    const have = state.boosters[type] || 0;
    if (have <= 0 && state.coins < BOOSTER_COST) { audio.playLocked(); showToastPill(`Need ◆ ${BOOSTER_COST} Tokens`, true); return; }

    let used = false;
    if (type === 'magnet') used = engine.useMagnet();
    else if (type === 'shuffle') used = engine.useShuffle();
    else if (type === 'wand') used = engine.useWand();
    else if (type === 'vacuum') used = engine.useVacuum();
    else if (type === 'hammer') used = engine.useHammer();

    if (!used) { audio.playLocked(); showToastPill('Nothing to boost right now', true); return; }
    // Tactile visual pop pulse on the exact power button pressed (timer-safe on rapid taps!)
    const btnMap = { magnet: el.btnMagnet, shuffle: el.btnShuffle, wand: el.btnWand, vacuum: el.btnVacuum, hammer: el.btnHammer };
    const bEl = btnMap[type];
    if (bEl) {
      if (boosterPulseTimers[type]) clearTimeout(boosterPulseTimers[type]);
      bEl.classList.remove('activated');
      void bEl.offsetWidth;
      bEl.classList.add('activated');
      boosterPulseTimers[type] = setTimeout(() => { bEl.classList.remove('activated'); boosterPulseTimers[type] = null; }, 460);
    }
    if (have > 0) state.boosters[type] = have - 1;
    else state.coins -= BOOSTER_COST;
    persist();
    syncHud();
  }

  el.btnPlayNext.addEventListener('click', () => {
    audio.unlock(); audio.playClick();
    startStage(DEV_UNLOCK_ALL ? (state.activeChapter * Levels.CHAPTER_SIZE + 1) : Math.min(Levels.MAX_LEVELS, state.unlockedLevel));
  });
  let audioToastTimer = null;
  function showToastPill(text, isWarn = false) {
    if (!el.audioToast) return;
    el.audioToast.textContent = text;
    el.audioToast.classList.toggle('muted', isWarn);
    el.audioToast.hidden = false;
    if (audioToastTimer) clearTimeout(audioToastTimer);
    audioToastTimer = setTimeout(() => { el.audioToast.hidden = true; audioToastTimer = null; }, 1200);
  }
  function showAudioToast(isOn) {
    showToastPill(isOn ? '🔊 Sound ON' : '🔇 Muted', !isOn);
  }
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
    showAudioToast(nextOn);
  });
  el.btnSettings.addEventListener('click', () => {
    audio.unlock(); audio.playClick();
    if (!el.playView.hidden) { engine.paused = true; sdk.gameplayStop(); }
    if (!el.dlgSettings.open) el.dlgSettings.showModal();
  });
  el.btnSettingsClose.addEventListener('click', () => el.dlgSettings.close());
  el.dlgSettings.addEventListener('close', () => {
    if (el.playView.hidden) return;
    if (engine.status === 'playing' && !el.dlgTip.open) {
      engine.paused = false;
      sdk.gameplayStart();
    } else if (engine.status === 'win' && !el.dlgWin.open && !winTimer) {
      el.dlgWin.showModal();
    }
  });

  el.toggleSfx.addEventListener('click', () => { audio.unlock(); state.sfx = !state.sfx; audio.setSfx(state.sfx); if (state.sfx) audio.playClick(); persist(); syncHud(); });
  el.toggleMusic.addEventListener('click', () => { audio.unlock(); state.music = !state.music; audio.setMusic(state.music); persist(); syncHud(); });
  el.btnRestartLevel.addEventListener('click', () => {
    el.dlgSettings.close();
    if (!el.playView.hidden && !engine.isDaily && engine.status === 'playing' && engine.taps >= 3) {
      state.levelRetries[engine.levelNum] = (state.levelRetries[engine.levelNum] || 0) + 1;
      persist();
    }
    restartCurrentStage();
  });
  el.btnBackToMap.addEventListener('click', () => { el.dlgSettings.close(); showMap(); });
  el.btnTipClose.addEventListener('click', () => el.dlgTip.close());
  el.btnTipOk.addEventListener('click', () => el.dlgTip.close());
  el.dlgTip.addEventListener('close', () => {
    if (!el.playView.hidden && engine.status === 'playing') { engine.paused = false; sdk.gameplayStart(); }
  });
  // Prevent Escape key soft-lock on Win & Revive modals in browsers ignoring closedby="none"
  el.dlgWin.addEventListener('cancel', (e) => e.preventDefault());
  el.dlgRevive.addEventListener('cancel', (e) => e.preventDefault());

  el.btnNextLevel.addEventListener('click', () => {
    el.dlgWin.close();
    if (engine.isDaily) { showMap(); return; }
    startStage(engine.levelNum >= Levels.MAX_LEVELS ? Levels.MAX_LEVELS : engine.levelNum + 1);
  });

  // Daily Bonus Chest (Zero Guilt — never resets if you miss a day!)
  el.btnDailyBonus.addEventListener('click', () => {
    audio.unlock();
    const today = todayKey();
    if (state.daily.lastClaimDate === today) {
      showRewardModal('✓', 'ALREADY CLAIMED', 'You already grabbed today’s gift! Come back anytime tomorrow — no pressure.', `Total Gifts: ${state.daily.totalClaimed}`);
      return;
    }
    const idx = state.daily.totalClaimed % DAILY_GIFTS.length;
    const gift = DAILY_GIFTS[idx];
    state.daily.lastClaimDate = today;
    state.daily.totalClaimed++;
    state.coins += gift.coins;
    if (gift.booster) state.boosters[gift.booster] = (state.boosters[gift.booster] || 0) + 1;
    audio.playWin();
    persist(); syncHud();
    showRewardModal('🎁', 'DAILY GIFT!', `${gift.label} (Zero-guilt bonus!)`, gift.booster ? `+${gift.coins} ◆ & +1 Vacuum` : `+${gift.coins} ◆ Tokens`);
  });

  // Daily Challenge Stage
  el.btnHomePlay.addEventListener('click', () => {
    audio.unlock(); audio.playClick();
    startStage(Math.min(Levels.MAX_LEVELS, state.unlockedLevel));
  });
  el.btnOpenMap.addEventListener('click', () => {
    audio.unlock(); audio.playClick();
    showMap();
  });
  el.btnMapHome.addEventListener('click', () => {
    audio.unlock(); audio.playClick();
    showHome();
  });
  el.btnBackToHome.addEventListener('click', () => {
    el.dlgSettings.close();
    showHome();
  });
  el.btnDailyStage.addEventListener('click', () => {
    audio.unlock(); audio.playClick();
    startDailyStage(todayKey());
  });

  // Themes Gallery Modal
  function renderThemes() {
    const totalStars = getTotalStars();
    el.themeGrid.innerHTML = '';
    for (const th of THEME_DEFS) {
      const unlocked = totalStars >= th.reqStars;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = !unlocked;
      btn.className = `theme-card${state.theme === th.id ? ' active' : ''}`;
      btn.innerHTML = `
        <span class="theme-swatch" style="background:${th.grad}"></span>
        <span class="theme-name">${th.name}</span>
        <span class="theme-sub">${unlocked ? (state.theme === th.id ? '✓ Equipped' : 'Tap to Equip') : `🔒 ${th.reqStars} ★`}</span>
      `;
      if (unlocked) {
        btn.addEventListener('click', () => {
          audio.unlock(); audio.playClick();
          applyTheme(th.id);
          persist(); renderThemes();
        });
      }
      el.themeGrid.appendChild(btn);
    }
  }
  el.btnThemes.addEventListener('click', () => {
    audio.unlock(); audio.playClick();
    renderThemes();
    if (!el.dlgThemes.open) el.dlgThemes.showModal();
  });
  el.btnThemesClose.addEventListener('click', () => el.dlgThemes.close());

  // Achievements / Badges Modal
  function renderBadges() {
    checkAndUnlockBadges({});
    el.badgeList.innerHTML = '';
    for (const b of BADGE_DEFS) {
      const unlocked = !!state.badges[b.id];
      const row = document.createElement('div');
      row.className = `badge-row${unlocked ? ' unlocked' : ' locked'}`;
      row.innerHTML = `
        <span class="badge-icon">${b.icon}</span>
        <div class="badge-info">
          <div class="badge-title">${b.title}</div>
          <div class="badge-desc">${b.desc}</div>
        </div>
        <span>${unlocked ? '✓' : '🔒'}</span>
      `;
      el.badgeList.appendChild(row);
    }
  }
  el.btnBadges.addEventListener('click', () => {
    audio.unlock(); audio.playClick();
    renderBadges();
    if (!el.dlgBadges.open) el.dlgBadges.showModal();
  });
  el.btnBadgesClose.addEventListener('click', () => el.dlgBadges.close());
  el.btnRewardOk.addEventListener('click', () => el.dlgReward.close());
  el.btnWinMap.addEventListener('click', () => { el.dlgWin.close(); showMap(); });

  el.btnRevive.addEventListener('click', () => {
    audio.unlock();
    const usedCount = engine.revivesUsed || 0;
    if (engine.status !== 'fail' || usedCount >= MAX_REVIVES_PER_RUN) return;
    const cost = REVIVE_COSTS[usedCount];
    if (state.coins < cost) return;
    el.btnRevive.disabled = true;
    state.coins -= cost;
    persist();
    syncHud();
    el.dlgRevive.close();
    engine.revive();
    sdk.gameplayStart();
  });
  el.btnReviveClose.addEventListener('click', () => { el.dlgRevive.close(); restartCurrentStage(); });
  el.btnRetryFromFail.addEventListener('click', () => { el.dlgRevive.close(); restartCurrentStage(); });

  el.btnMagnet.addEventListener('click', () => tryBooster('magnet'));
  el.btnShuffle.addEventListener('click', () => tryBooster('shuffle'));
  el.btnWand.addEventListener('click', () => tryBooster('wand'));
  el.btnVacuum.addEventListener('click', () => tryBooster('vacuum'));
  el.btnHammer.addEventListener('click', () => tryBooster('hammer'));

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const anyModalOpen = el.dlgSettings.open || el.dlgTip.open || el.dlgWin.open || el.dlgRevive.open || el.dlgThemes.open || el.dlgBadges.open || el.dlgReward.open;
    if (e.key.toLowerCase() === 'm' && !anyModalOpen) { el.btnMute.click(); return; }
    if (anyModalOpen || el.playView.hidden) return;
    if (e.key === '1') tryBooster('magnet');
    else if (e.key === '2') tryBooster('shuffle');
    else if (e.key === '3') tryBooster('wand');
    else if (e.key === '4') tryBooster('vacuum');
    else if (e.key === '5') tryBooster('hammer');
    else if (e.key.toLowerCase() === 'p') el.btnSettings.click();
    else if (e.key.toLowerCase() === 'r') {
      if (!engine.isDaily && engine.status === 'playing' && engine.taps >= 3) {
        state.levelRetries[engine.levelNum] = (state.levelRetries[engine.levelNum] || 0) + 1;
        persist();
      }
      restartCurrentStage();
    }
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
    if (e.pointerType !== 'mouse') renderer.hoverCell = null;
  });
  el.canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (engine.status !== 'playing') { renderer.hoverCell = null; return; }
    const pt = renderer.clientToStage(e.clientX, e.clientY);
    renderer.hoverCell = engine.hitTestCell(pt.x, pt.y);
  });
  el.canvas.addEventListener('pointerleave', () => { renderer.hoverCell = null; });

  new ResizeObserver(() => { if (!el.playView.hidden) renderer.resize(); }).observe(el.canvas.parentElement);
  window.addEventListener('resize', () => { if (!el.playView.hidden) renderer.resize(); });

  const STEP = 1 / 60;
  let last = performance.now(), acc = 0;
  function frame(now) {
    const rawDt = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    if (!el.playView.hidden && !engine.paused) {
      acc += rawDt;
      while (acc >= STEP) { engine.step(STEP); acc -= STEP; }
      renderer.render(engine);
    } else {
      acc = 0;
      if (!el.playView.hidden) renderer.render(engine);
    }
    requestAnimationFrame(frame);
  }

  (async function boot() {
    // Synchronously hydrate localStorage BEFORE first render so saves are NEVER clobbered & ?level=N works!
    try {
      const localRaw = localStorage.getItem(window.OrbFoundrySDK.SAVE_KEY);
      if (localRaw) hydrateSave(JSON.parse(localRaw));
    } catch {}
    audio.setSfx(state.sfx);
    audio.setMusic(state.music);

    const urlLvl = parseInt(new URLSearchParams(window.location.search).get('level') || '', 10);
    if (urlLvl >= 1) { showHome(); startStage(urlLvl); }
    else showHome();
    requestAnimationFrame(frame);

    sdk.loadingStart();
    await sdk.init();
    const cloudLoaded = sdk.loadData();
    if (cloudLoaded && !sessionMutated) {
      hydrateSave(cloudLoaded);
      audio.setSfx(state.sfx);
      audio.setMusic(state.music);
      syncHud();
      if (!el.mapView.hidden) renderMap();
    }
    sdk.loadingStop();
  })();
})();

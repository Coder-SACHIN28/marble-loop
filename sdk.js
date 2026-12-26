/* Marble Loop — Storage & Lifecycle Adapter (Zero Ads, localStorage fallback) */
(function (root) {
  'use strict';

  const SAVE_KEY = 'orb_foundry_save_v2';

  class CrazyGamesAdapter {
    constructor() {
      this.sdk = null;
      this.ready = false;
      this.env = 'offline';
      this.gameplayActive = false;
    }

    async init() {
      const t0 = performance.now();
      while ((!root.CrazyGames || !root.CrazyGames.SDK) && performance.now() - t0 < 1000) {
        await new Promise((r) => setTimeout(r, 60));
      }
      if (!root.CrazyGames || !root.CrazyGames.SDK) {
        this.env = 'offline';
        return this.env;
      }
      try {
        await root.CrazyGames.SDK.init();
        this.sdk = root.CrazyGames.SDK;
        this.env = this.sdk.environment || 'local';
        this.ready = this.env !== 'disabled';
      } catch (_) {
        this.env = 'offline';
        this.ready = false;
      }
      return this.env;
    }

    loadingStart() { if (this.ready && this.sdk.game?.loadingStart) try { this.sdk.game.loadingStart(); } catch (_) {} }
    loadingStop()  { if (this.ready && this.sdk.game?.loadingStop)  try { this.sdk.game.loadingStop();  } catch (_) {} }

    gameplayStart() {
      if (this.gameplayActive) return;
      this.gameplayActive = true;
      if (this.ready && this.sdk.game?.gameplayStart) try { this.sdk.game.gameplayStart(); } catch (_) {}
    }

    gameplayStop() {
      if (!this.gameplayActive) return;
      this.gameplayActive = false;
      if (this.ready && this.sdk.game?.gameplayStop) try { this.sdk.game.gameplayStop(); } catch (_) {}
    }

    happytime() { if (this.ready && this.sdk.game?.happytime) try { this.sdk.game.happytime(); } catch (_) {} }

    saveData(obj) {
      const json = JSON.stringify(obj);
      try { localStorage.setItem(SAVE_KEY, json); } catch (_) {}
      if (this.ready && this.sdk.data?.setItem) try { this.sdk.data.setItem(SAVE_KEY, json); } catch (_) {}
    }

    loadData() {
      if (this.ready && this.sdk.data?.getItem) {
        try {
          const cloud = this.sdk.data.getItem(SAVE_KEY);
          if (cloud) return JSON.parse(cloud);
        } catch (_) {}
      }
      try {
        const local = localStorage.getItem(SAVE_KEY);
        if (local) return JSON.parse(local);
      } catch (_) {}
      return null;
    }
  }

  CrazyGamesAdapter.SAVE_KEY = SAVE_KEY;
  root.OrbFoundrySDK = CrazyGamesAdapter;
})(window);

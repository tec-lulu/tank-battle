/*
 * 坦克大战 · Tank Battle
 * 纯原生 JavaScript + Canvas 2D 实现，无任何第三方依赖。
 */
(function () {
  'use strict';

  /* ======================================================================
   * 1. 常量与数据
   * ==================================================================== */

  const TILE = 36;
  const COLS = 15;
  const ROWS = 15;
  const W = COLS * TILE; // 540
  const H = ROWS * TILE; // 540
  const TS = 30;         // 坦克碰撞盒边长
  const OFF = (TILE - TS) / 2; // 3
  const STEP = 1 / 120;  // 固定物理步长
  const SPAWN_TIME = 0.9;
  const PLAYER_SPEED = 112;

  const BASE_COL = 7;
  const BASE_ROW = 14;
  const BASE_WALLS = [[6, 13], [7, 13], [8, 13], [6, 14], [8, 14]];
  const SPAWN_POINTS = [[0, 0], [7, 0], [14, 0]];
  const PLAYER_SPAWN = [5, 14];

  // 方向：0 上，1 右，2 下，3 左
  const DIRS = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];

  const T = { EMPTY: 0, BRICK: 1, STEEL: 2, WATER: 3, TREE: 4, ICE: 5 };
  const CHAR_TO_TILE = { '.': T.EMPTY, 'B': T.BRICK, 'S': T.STEEL, 'W': T.WATER, 'T': T.TREE, 'I': T.ICE };

  const ENEMY_TYPES = {
    normal: { name: '普通', hp: 1, speed: 64, bulletSpeed: 195, fireDelay: 1.5, score: 100, color: '#cbd5e1', maxBullets: 1 },
    fast: { name: '快速', hp: 1, speed: 110, bulletSpeed: 205, fireDelay: 1.25, score: 200, color: '#38bdf8', maxBullets: 1 },
    power: { name: '速射', hp: 1, speed: 78, bulletSpeed: 255, fireDelay: 0.62, score: 300, color: '#f472b6', maxBullets: 2 },
    armor: { name: '重甲', hp: 4, speed: 60, bulletSpeed: 205, fireDelay: 1.15, score: 400, color: '#34d399', colors: ['#34d399', '#facc15', '#fb923c', '#ef4444'], maxBullets: 1 }
  };

  const POWERUPS = {
    star: { name: '火力升级', color: '#ffd43b', glyph: '★' },
    shield: { name: '能量护盾', color: '#22d3ee', glyph: '盾' },
    clock: { name: '时间冻结', color: '#c084fc', glyph: '钟' },
    shovel: { name: '基地钢化', color: '#fb923c', glyph: '墙' },
    grenade: { name: '全屏爆破', color: '#f87171', glyph: '爆' },
    life: { name: '备用坦克', color: '#4ade80', glyph: '命' }
  };
  const POWERUP_KEYS = Object.keys(POWERUPS);

  const HIGH_KEY = 'tank-battle-highscore';
  const HIGH_START = 0; // 历史最高分从 0 开始记录

  const SPARK_COLORS = ['#fff3b0', '#ffd166', '#ff9f1c', '#ff7b3a', '#ff5a4f'];
  const BRICK_COLORS = ['#b4532a', '#8a3a1c', '#d97845', '#6b2f18', '#a84b25'];
  const STEEL_COLORS = ['#cfd8e3', '#9aa8bc', '#eef2f7', '#7c8a9d'];

  /* ======================================================================
   * 2. 工具函数
   * ==================================================================== */

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }

  function hexToRgb(hex) {
    let h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mixRgb(c1, c2, t) {
    return [Math.round(c1[0] + (c2[0] - c1[0]) * t), Math.round(c1[1] + (c2[1] - c1[1]) * t), Math.round(c1[2] + (c2[2] - c1[2]) * t)];
  }
  function rgbaHex(hex, a) {
    const c = hexToRgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }
  function rgbStr(rgb) { return rgb[0] + ',' + rgb[1] + ',' + rgb[2]; }

  function buildPalette(hex) {
    const c = hexToRgb(hex);
    return {
      main: hex,
      light: '#' + mixRgb(c, [255, 255, 255], 0.42).map(function (v) { return v.toString(16).padStart(2, '0'); }).join(''),
      dark: '#' + mixRgb(c, [8, 12, 20], 0.36).map(function (v) { return v.toString(16).padStart(2, '0'); }).join(''),
      deep: '#' + mixRgb(c, [6, 9, 16], 0.68).map(function (v) { return v.toString(16).padStart(2, '0'); }).join(''),
      barrel: '#e4ebf5'
    };
  }

  const PAL_PLAYER = buildPalette('#fbbf24');
  const PAL_ENEMY = {};
  let PAL_ARMOR = [];
  (function () {
    Object.keys(ENEMY_TYPES).forEach(function (k) {
      const cfg = ENEMY_TYPES[k];
      PAL_ENEMY[k] = buildPalette(cfg.color);
      if (cfg.colors) PAL_ARMOR = cfg.colors.map(buildPalette);
    });
  })();

  function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  /* ======================================================================
   * 3. DOM 与画布
   * ==================================================================== */

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const shell = document.getElementById('canvasShell');
  const overlay = document.getElementById('overlay');
  const touchControls = document.getElementById('touchControls');

  const els = {
    score: document.getElementById('scoreVal'),
    high: document.getElementById('highVal'),
    level: document.getElementById('levelVal'),
    lives: document.getElementById('livesVal'),
    gun: document.getElementById('gunVal'),
    enemyNum: document.getElementById('enemyNum'),
    enemyPips: document.getElementById('enemyPips'),
    buffs: document.getElementById('buffs'),
    soundLabel: document.getElementById('soundLabel'),
    btnSound: document.getElementById('btnSound'),
    btnHelp: document.getElementById('btnHelp'),
    btnPause: document.getElementById('btnPause'),
    pauseLabel: document.getElementById('pauseLabel')
  };

  function fitCanvas() {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width || W);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const px = Math.max(270, Math.round(cssW * dpr));
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px;
      canvas.height = px;
    }
    const s = px / W;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  }

  /* ======================================================================
   * 4. 游戏状态
   * ==================================================================== */

  function loadHigh() {
    let v = HIGH_START;
    try {
      const raw = parseInt(localStorage.getItem(HIGH_KEY), 10);
      if (isFinite(raw) && raw > v) v = raw;
    } catch (e) { /* 忽略 */ }
    return v;
  }
  function saveHigh() {
    try { localStorage.setItem(HIGH_KEY, String(G.high)); } catch (e) { /* 忽略 */ }
  }

  const G = {
    state: 'menu',         // menu | intro | playing | levelclear | gameover | victory
    paused: false,
    helpOpen: false,
    helpReturn: 'menu',
    overlayMode: 'menu',

    score: 0, high: loadHigh(), lives: 3, levelIndex: 0, fireLevel: 1,
    startHigh: 0, newRecord: false,

    grid: [], baseAlive: true,
    player: null, enemies: [], bullets: [], powerups: [],
    particles: [], rings: [], floaters: [],
    queue: [], spawnTimer: 0, spawnIndex: 0,

    freezeTimer: 0, shovelTimer: 0, shovelActive: false,
    respawnTimer: 0, kills: 0,

    clock: 0, animTime: 0,
    shake: 0, shakeDur: 0, shakeMag: 0,
    introTimer: 0, clearTimer: 0, clearBonus: 0,
    overTimer: 0, overReason: 'tanks', overShown: false
  };

  let nextId = 0;
  let acc = 0;
  let lastTime = 0;

  const sound = new window.SoundFX();

  function currentLevel() { return window.TANK_LEVELS[G.levelIndex]; }
  function tileAt(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return T.STEEL;
    return G.grid[r][c];
  }
  function fmtScore(n) { return String(Math.max(0, Math.floor(n))).padStart(6, '0'); }

  /* ======================================================================
   * 5. 输入
   * ==================================================================== */

  const KEY_DIR = {
    ArrowUp: 0, KeyW: 0,
    ArrowRight: 1, KeyD: 1,
    ArrowDown: 2, KeyS: 2,
    ArrowLeft: 3, KeyA: 3
  };
  const FIRE_KEYS = new Set(['Space', 'KeyJ']);
  const keys = new Set();
  let dirStack = [];
  const fireKeys = new Set();
  let touchDir = null;
  let touchFire = false;
  let firePulse = false; // 短按开火键的锁存，保证极快的点按也能打出一发
  let isTouchDevice = false;

  function currentInputDir() {
    if (touchDir !== null) return touchDir;
    for (let i = dirStack.length - 1; i >= 0; i--) {
      if (keys.has(dirStack[i])) return KEY_DIR[dirStack[i]];
    }
    return null;
  }

  function clearInputs() {
    keys.clear();
    dirStack.length = 0;
    fireKeys.clear();
    touchDir = null;
    touchFire = false;
    firePulse = false;
    document.querySelectorAll('.dpad-btn.pressed, .fire-btn.pressed').forEach(function (el) { el.classList.remove('pressed'); });
  }

  function toggleMute() {
    sound.unlock();
    sound.setMuted(!sound.muted);
    if (!sound.muted) sound.click();
    updateSoundUI();
  }

  function updateSoundUI() {
    els.soundLabel.textContent = sound.muted ? '音效 关' : '音效 开';
    els.btnSound.classList.toggle('off', sound.muted);
  }

  function bindInputs() {
    window.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const code = e.code;
      const isDir = KEY_DIR[code] !== undefined;
      const isFire = FIRE_KEYS.has(code);

      if (isDir || isFire || code === 'Enter') e.preventDefault();
      sound.unlock();
      if (e.repeat) return;

      if (code === 'KeyM') { toggleMute(); return; }

      if (code === 'KeyP' || code === 'Escape') {
        if (G.helpOpen) { closeHelp(); return; }
        if (G.state === 'playing') {
          if (G.paused) resumeGame(); else pauseGame();
        }
        return;
      }

      if (code === 'Enter') {
        if (G.helpOpen) { closeHelp(); return; }
        if (G.state === 'menu') { startGame(); return; }
        if (G.paused) { resumeGame(); return; }
        if ((G.state === 'gameover' || G.state === 'victory') && G.overShown) { startGame(); return; }
        return;
      }

      if (code === 'Space') {
        if (G.helpOpen) { closeHelp(); return; }
        if (G.state === 'menu') { startGame(); return; }
        if (G.paused) { resumeGame(); return; }
        if (G.state === 'gameover' || G.state === 'victory') {
          if (G.overShown) startGame();
          return;
        }
      }

      if (isDir) {
        keys.add(code);
        dirStack = dirStack.filter(function (c) { return c !== code; });
        dirStack.push(code);
      }
      if (isFire) {
        fireKeys.add(code);
        if (G.state === 'playing' && !G.paused) firePulse = true;
      }
    });

    window.addEventListener('keyup', function (e) {
      keys.delete(e.code);
      fireKeys.delete(e.code);
    });

    window.addEventListener('blur', function () {
      clearInputs();
      if (G.state === 'playing' && !G.paused && !G.helpOpen) pauseGame();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && G.state === 'playing' && !G.paused && !G.helpOpen) {
        clearInputs();
        pauseGame();
      }
    });

    window.addEventListener('pointerdown', function () { sound.unlock(); }, { passive: true });
  }

  function bindTouch() {
    let coarse = false;
    try { coarse = window.matchMedia('(hover: none) and (pointer: coarse)').matches; } catch (e) { coarse = false; }
    isTouchDevice = coarse;
    if (coarse) document.body.classList.add('is-touch');

    touchControls.querySelectorAll('.dpad-btn').forEach(function (btn) {
      const dir = Number(btn.dataset.dir);
      const press = function (e) {
        e.preventDefault();
        sound.unlock();
        try { btn.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
        touchDir = dir;
        btn.classList.add('pressed');
      };
      const release = function () {
        if (touchDir === dir) touchDir = null;
        btn.classList.remove('pressed');
      };
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
      btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });

    const fireBtn = document.getElementById('fireBtn');
    const pressFire = function (e) {
      e.preventDefault();
      sound.unlock();
      try { fireBtn.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      touchFire = true;
      if (G.state === 'playing' && !G.paused) firePulse = true;
      fireBtn.classList.add('pressed');
    };
    const releaseFire = function () {
      touchFire = false;
      fireBtn.classList.remove('pressed');
    };
    fireBtn.addEventListener('pointerdown', pressFire);
    fireBtn.addEventListener('pointerup', releaseFire);
    fireBtn.addEventListener('pointercancel', releaseFire);
    fireBtn.addEventListener('lostpointercapture', releaseFire);
    fireBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  /* ======================================================================
   * 6. 碰撞与移动
   * ==================================================================== */

  function overlapTankRect(x, y, o) {
    const e = 0.05;
    return x < o.x + TS - e && x + TS > o.x + e && y < o.y + TS - e && y + TS > o.y + e;
  }

  function canTankBeAt(tank, x, y) {
    if (x < -0.01 || y < -0.01 || x + TS > W + 0.01 || y + TS > H + 0.01) return false;

    const c0 = Math.floor((x + 0.01) / TILE);
    const c1 = Math.min(COLS - 1, Math.floor((x + TS - 0.01) / TILE));
    const r0 = Math.floor((y + 0.01) / TILE);
    const r1 = Math.min(ROWS - 1, Math.floor((y + TS - 0.01) / TILE));
    for (let r = Math.max(0, r0); r <= r1; r++) {
      for (let c = Math.max(0, c0); c <= c1; c++) {
        const t = G.grid[r][c];
        if (t === T.BRICK || t === T.STEEL || t === T.WATER) return false;
      }
    }

    // 基地始终是障碍物
    if (rectsOverlap(x + 0.01, y + 0.01, TS - 0.02, TS - 0.02, BASE_COL * TILE, BASE_ROW * TILE, TILE, TILE)) return false;

    if (tank.isPlayer) {
      for (let i = 0; i < G.enemies.length; i++) {
        const e = G.enemies[i];
        if (!e.dead && e !== tank && overlapTankRect(x, y, e)) return false;
      }
    } else {
      const p = G.player;
      if (p && p.alive && overlapTankRect(x, y, p)) return false;
      for (let i = 0; i < G.enemies.length; i++) {
        const e = G.enemies[i];
        if (!e.dead && e !== tank && overlapTankRect(x, y, e)) return false;
      }
    }
    return true;
  }

  /*
   * 移动坦克。若被阻挡，会尝试“转角校正”：
   * 在贴墙或对准单格通道时，向最近的网格中心线靠拢，让操作更顺滑。
   */
  function moveTank(tank, dir, dist) {
    const d = DIRS[dir];
    const nx = tank.x + d.x * dist;
    const ny = tank.y + d.y * dist;
    if (canTankBeAt(tank, nx, ny)) {
      tank.x = nx;
      tank.y = ny;
      return dist;
    }

    const THRESH = TILE * 0.5 + 0.5;
    if (d.x === 0) {
      const target = Math.round((tank.x - OFF) / TILE) * TILE + OFF;
      const diff = target - tank.x;
      if (Math.abs(diff) > 0.001 && Math.abs(diff) <= THRESH) {
        const s = Math.sign(diff) * Math.min(Math.abs(diff), dist);
        if (canTankBeAt(tank, tank.x + s, ny)) {
          tank.x += s;
          tank.y = ny;
          return dist;
        }
        if (canTankBeAt(tank, tank.x + s, tank.y)) {
          tank.x += s;
          return Math.abs(s);
        }
      }
    } else {
      const target = Math.round((tank.y - OFF) / TILE) * TILE + OFF;
      const diff = target - tank.y;
      if (Math.abs(diff) > 0.001 && Math.abs(diff) <= THRESH) {
        const s = Math.sign(diff) * Math.min(Math.abs(diff), dist);
        if (canTankBeAt(tank, nx, tank.y + s)) {
          tank.x = nx;
          tank.y += s;
          return dist;
        }
        if (canTankBeAt(tank, tank.x, tank.y + s)) {
          tank.y += s;
          return Math.abs(s);
        }
      }
    }
    return 0;
  }

  function onIce(tank) {
    const c = Math.floor((tank.x + TS / 2) / TILE);
    const r = Math.floor((tank.y + TS / 2) / TILE);
    return tileAt(c, r) === T.ICE;
  }

  /* ======================================================================
   * 7. 关卡与流程
   * ==================================================================== */

  function createPlayer() {
    G.player = {
      isPlayer: true, id: 0,
      x: PLAYER_SPAWN[0] * TILE + OFF,
      y: PLAYER_SPAWN[1] * TILE + OFF,
      dir: 0, alive: true, spawning: SPAWN_TIME, shield: 0,
      reload: 0, slideDir: 0, slideSpeed: 0, flash: 0, tread: 0
    };
  }

  function buildQueue(L) {
    const weights = L.weights;
    const types = Object.keys(weights);
    const totalW = types.reduce(function (s, k) { return s + weights[k]; }, 0);
    const queue = [];
    for (let i = 0; i < L.count; i++) {
      let type = 'normal';
      if (i >= (L.calm || 0)) {
        let r = Math.random() * totalW;
        for (let k = 0; k < types.length; k++) {
          r -= weights[types[k]];
          if (r <= 0) { type = types[k]; break; }
        }
      }
      queue.push({ type: type, bonus: i > 0 && i % 5 === 3 });
    }
    G.queue = queue;
  }

  function loadLevel(index) {
    G.levelIndex = index;
    const L = window.TANK_LEVELS[index];

    G.grid = L.map.map(function (row) {
      const arr = [];
      for (let c = 0; c < COLS; c++) {
        const ch = row[c];
        arr.push(CHAR_TO_TILE[ch] !== undefined ? CHAR_TO_TILE[ch] : T.EMPTY);
      }
      return arr;
    });
    for (let i = 0; i < BASE_WALLS.length; i++) {
      const w = BASE_WALLS[i];
      G.grid[w[1]][w[0]] = T.BRICK;
    }
    G.grid[BASE_ROW][BASE_COL] = T.EMPTY; // 基地格由独立逻辑绘制与阻挡

    G.baseAlive = true;
    G.enemies = [];
    G.bullets = [];
    G.powerups = [];
    G.particles = [];
    G.rings = [];
    G.floaters = [];
    G.freezeTimer = 0;
    G.shovelTimer = 0;
    G.shovelActive = false;
    G.respawnTimer = 0;
    G.kills = 0;
    G.shake = 0;
    G.shakeDur = 0;
    G.shakeMag = 0;
    G.overShown = false;
    G.overTimer = 0;
    G.introTimer = 0;
    G.clearTimer = 0;
    G.clearBonus = 0;

    buildQueue(L);
    G.spawnTimer = 1.0;
    G.spawnIndex = 0;
    createPlayer();
  }

  function startGame() {
    sound.unlock();
    G.paused = false;
    G.helpOpen = false;
    G.helpReturn = null;
    G.score = 0;
    G.lives = 3;
    G.fireLevel = 1;
    G.startHigh = G.high;
    G.newRecord = false;
    loadLevel(0);
    G.state = 'intro';
    G.introTimer = 1.7;
    acc = 0;
    hideOverlay();
    clearInputs();
    sound.start();
    updateHud();
  }

  function goMenu() {
    sound.click();
    G.paused = false;
    G.helpOpen = false;
    G.helpReturn = null;
    G.score = 0;
    G.lives = 3;
    G.fireLevel = 1;
    G.newRecord = false;
    loadLevel(0);
    G.state = 'menu';
    acc = 0;
    showOverlay('menu');
    clearInputs();
    updateHud();
  }

  function pauseGame() {
    if (G.state !== 'playing' || G.paused || G.helpOpen) return;
    G.paused = true;
    clearInputs();
    sound.pause();
    showOverlay('pause');
  }

  function resumeGame() {
    if (!G.paused || G.helpOpen) return;
    G.paused = false;
    clearInputs();
    sound.click();
    if (G.state === 'playing') hideOverlay();
  }

  function openHelp() {
    sound.unlock();
    if (G.helpOpen) return;
    sound.click();
    G.helpOpen = true;
    if (G.state === 'playing' || G.state === 'intro' || G.state === 'levelclear') {
      G.helpReturn = 'game';
      G.paused = true;
      clearInputs();
    } else if (G.state === 'gameover') {
      G.helpReturn = 'gameover';
    } else if (G.state === 'victory') {
      G.helpReturn = 'victory';
    } else {
      G.helpReturn = 'menu';
    }
    showOverlay('help');
  }

  function closeHelp() {
    if (!G.helpOpen) return;
    sound.click();
    G.helpOpen = false;
    const ret = G.helpReturn;
    G.helpReturn = null;
    if (ret === 'game') {
      G.paused = false;
      clearInputs();
      hideOverlay();
    } else if (ret === 'gameover') {
      showGameOverOverlay();
    } else if (ret === 'victory') {
      showVictoryOverlay();
    } else {
      G.paused = false;
      showOverlay('menu');
    }
  }

  function triggerGameOver(reason) {
    if (G.state !== 'playing') return;
    G.state = 'gameover';
    G.overReason = reason;
    G.overShown = false;
    G.overTimer = reason === 'base' ? 1.5 : 1.15;
    G.newRecord = G.score > G.startHigh && G.score > 0;
    saveHigh();
    clearInputs();
  }

  function levelClear() {
    if (G.state !== 'playing') return;
    G.state = 'levelclear';
    G.clearTimer = 2.4;
    G.clearBonus = 300 + Math.max(0, G.lives) * 100;
    G.score += G.clearBonus;
    checkHigh();
    G.bullets = [];
    G.freezeTimer = 0;
    clearInputs();
    sound.levelClear();
  }

  function nextLevel() {
    if (G.state !== 'levelclear') return;
    if (G.levelIndex + 1 >= window.TANK_LEVELS.length) {
      triggerVictory();
      return;
    }
    G.levelIndex++;
    loadLevel(G.levelIndex);
    G.state = 'intro';
    G.introTimer = 1.7;
    acc = 0;
    sound.start();
    updateHud();
  }

  function triggerVictory() {
    G.state = 'victory';
    G.overShown = false;
    G.overTimer = 0.5;
    G.newRecord = G.score > G.startHigh && G.score > 0;
    saveHigh();
    clearInputs();
  }

  function checkHigh() {
    if (G.score > G.high) {
      G.high = G.score;
      saveHigh();
    }
  }

  function addScore(points, x, y) {
    G.score += points;
    checkHigh();
    if (x !== undefined) addFloater(x, y - 14, '+' + points, '#ffe08a');
  }

  /* ======================================================================
   * 8. 实体生成与效果
   * ==================================================================== */

  function addFloater(x, y, text, color) {
    G.floaters.push({
      x: clamp(x, 34, W - 34),
      y: clamp(y, 18, H - 14),
      text: text, color: color || '#ffe08a',
      life: 1.0, maxLife: 1.0
    });
  }

  function pushParticle(p) {
    if (G.particles.length > 520) return;
    if (p.maxLife === undefined) p.maxLife = p.life;
    G.particles.push(p);
  }

  function addShake(mag, dur) {
    const eff = (G.shake > 0 && G.shakeDur > 0) ? G.shakeMag * (G.shake / G.shakeDur) : 0;
    G.shakeMag = Math.max(eff, mag);
    G.shakeDur = Math.max(G.shake, dur);
    G.shake = G.shakeDur;
  }

  function spawnExplosion(cx, cy, scale) {
    scale = scale || 1;
    const n = Math.round(15 * scale);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 30 + Math.random() * 195 * scale;
      pushParticle({
        kind: 'spark', x: cx, y: cy,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(0.28, 0.65), size: rand(1.6, 3.6),
        color: pick(SPARK_COLORS), drag: 3.4, gravity: 24
      });
    }
    const ns = Math.round(6 * scale);
    for (let i = 0; i < ns; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 10 + Math.random() * 46;
      pushParticle({
        kind: 'smoke',
        x: cx + (Math.random() - 0.5) * 16, y: cy + (Math.random() - 0.5) * 16,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 18,
        life: rand(0.55, 1.05), size: rand(5, 10),
        color: '116,128,150', drag: 1.5, gravity: 0
      });
    }
    G.rings.push({ x: cx, y: cy, r: 4 * scale, vr: 150 * scale, life: 0.36, maxLife: 0.36, color: '255,196,64', width: 3.2 * scale });
    G.rings.push({ x: cx, y: cy, r: 2 * scale, vr: 92 * scale, life: 0.5, maxLife: 0.5, color: '255,120,60', width: 2 * scale });
    G.rings.push({ x: cx, y: cy, r: 1, vr: 260, life: 0.18, maxLife: 0.18, color: '255,250,235', width: 4 });
    addShake(6.5 * scale, 0.3);
  }

  function spawnImpact(x, y, color, count) {
    count = count || 5;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rand(35, 140);
      pushParticle({
        kind: 'spark', x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(0.12, 0.3), size: rand(1.2, 2.3),
        color: color, drag: 4, gravity: 16
      });
    }
  }

  function spawnMuzzle(x, y, color) {
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rand(20, 80);
      pushParticle({
        kind: 'spark', x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(0.08, 0.17), size: 1.6,
        color: color, drag: 6, gravity: 0
      });
    }
  }

  function hitBrickTile(c, r) {
    const cx = c * TILE + TILE / 2;
    const cy = r * TILE + TILE / 2;
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rand(30, 150);
      pushParticle({
        kind: 'chip',
        x: cx + (Math.random() - 0.5) * 26, y: cy + (Math.random() - 0.5) * 26,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 45,
        life: rand(0.35, 0.65), size: rand(2.2, 5),
        color: pick(BRICK_COLORS), drag: 2.4, gravity: 290,
        rot: Math.random() * 6.28, vr: rand(-9, 9)
      });
    }
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rand(8, 30);
      pushParticle({
        kind: 'smoke', x: cx, y: cy,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 14,
        life: rand(0.3, 0.55), size: rand(4, 7),
        color: '150,122,106', drag: 2, gravity: 0
      });
    }
    spawnImpact(cx, cy, '#f0b27a', 5);
  }

  function hitSteelTile(c, r) {
    const cx = c * TILE + TILE / 2;
    const cy = r * TILE + TILE / 2;
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rand(40, 160);
      pushParticle({
        kind: 'chip',
        x: cx + (Math.random() - 0.5) * 24, y: cy + (Math.random() - 0.5) * 24,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        life: rand(0.3, 0.55), size: rand(2, 4),
        color: pick(STEEL_COLORS), drag: 2.4, gravity: 260,
        rot: Math.random() * 6.28, vr: rand(-10, 10)
      });
    }
    spawnImpact(cx, cy, '#ffffff', 9);
  }

  function dropPowerup(cx, cy) {
    const type = pick(POWERUP_KEYS);
    const size = 32;
    G.powerups = [{
      type: type,
      x: clamp(cx - size / 2, 2, W - size - 2),
      y: clamp(cy - size / 2, 2, H - size - 2),
      size: size, life: 16, maxLife: 16, born: G.animTime
    }];
    G.rings.push({ x: cx, y: cy, r: 4, vr: 110, life: 0.35, maxLife: 0.35, color: '255,210,90', width: 2.5 });
  }

  function activateShovel() {
    for (let i = 0; i < BASE_WALLS.length; i++) {
      const w = BASE_WALLS[i];
      G.grid[w[1]][w[0]] = T.STEEL;
    }
    G.shovelActive = true;
    G.shovelTimer = 15;
    for (let i = 0; i < BASE_WALLS.length; i++) {
      const w = BASE_WALLS[i];
      G.rings.push({ x: w[0] * TILE + TILE / 2, y: w[1] * TILE + TILE / 2, r: 3, vr: 60, life: 0.35, maxLife: 0.35, color: '255,170,80', width: 2 });
    }
  }

  function endShovel() {
    for (let i = 0; i < BASE_WALLS.length; i++) {
      const w = BASE_WALLS[i];
      G.grid[w[1]][w[0]] = T.BRICK;
    }
    G.shovelActive = false;
    G.shovelTimer = 0;
  }

  function applyPowerup(type) {
    const info = POWERUPS[type];
    const p = G.player;
    const cx = p ? p.x + TS / 2 : W / 2;
    const cy = p ? p.y + TS / 2 : H / 2;
    sound.powerup();
    G.rings.push({ x: cx, y: cy, r: 6, vr: 140, life: 0.4, maxLife: 0.4, color: rgbStr(hexToRgb(info.color)), width: 3 });
    spawnImpact(cx, cy, info.color, 10);
    let label = info.name;

    switch (type) {
      case 'star':
        if (G.fireLevel < 3) {
          G.fireLevel++;
          label = '火力 Lv.' + G.fireLevel;
        } else {
          G.score += 200;
          checkHigh();
          label = '火力全开 +200';
        }
        break;
      case 'shield':
        if (p) p.shield = Math.max(p.shield, 8);
        label = '护盾 8 秒';
        break;
      case 'clock':
        G.freezeTimer = 6;
        sound.freeze();
        label = '时间冻结';
        break;
      case 'shovel':
        activateShovel();
        label = '基地钢化';
        break;
      case 'grenade': {
        label = '全屏爆破';
        const targets = G.enemies.filter(function (e) { return !e.dead; });
        for (let i = 0; i < targets.length; i++) killEnemy(targets[i], false);
        addShake(13, 0.55);
        break;
      }
      case 'life':
        G.lives = Math.min(9, G.lives + 1);
        label = '生命 +1';
        break;
      default:
        break;
    }
    addFloater(cx, cy - 24, label, info.color);
  }

  /* ======================================================================
   * 9. 战斗逻辑
   * ==================================================================== */

  function countPlayerBullets() {
    let n = 0;
    for (let i = 0; i < G.bullets.length; i++) {
      if (!G.bullets[i].dead && G.bullets[i].owner === 'player') n++;
    }
    return n;
  }
  function countEnemyBullets(id) {
    let n = 0;
    for (let i = 0; i < G.bullets.length; i++) {
      const b = G.bullets[i];
      if (!b.dead && b.owner === 'enemy' && b.ownerId === id) n++;
    }
    return n;
  }

  function firePlayerBullet() {
    const p = G.player;
    const d = DIRS[p.dir];
    const cx = p.x + TS / 2;
    const cy = p.y + TS / 2;
    const lvl = G.fireLevel;
    const speed = lvl >= 3 ? 360 : (lvl === 2 ? 335 : 315);
    G.bullets.push({
      x: cx + d.x * (TS / 2 + 2),
      y: cy + d.y * (TS / 2 + 2),
      dir: p.dir, speed: speed,
      owner: 'player', ownerId: 0,
      power: lvl >= 3, damage: lvl >= 3 ? 2 : 1,
      dead: false
    });
    sound.shoot(true);
    spawnMuzzle(cx + d.x * (TS / 2 + 5), cy + d.y * (TS / 2 + 5), '#ffd166');
  }

  function fireEnemyBullet(e) {
    const d = DIRS[e.dir];
    const cx = e.x + TS / 2;
    const cy = e.y + TS / 2;
    G.bullets.push({
      x: cx + d.x * (TS / 2 + 2),
      y: cy + d.y * (TS / 2 + 2),
      dir: e.dir, speed: e.bulletSpeed,
      owner: 'enemy', ownerId: e.id,
      power: false, damage: 1,
      dead: false
    });
    sound.shoot(false);
    spawnMuzzle(cx + d.x * (TS / 2 + 5), cy + d.y * (TS / 2 + 5), '#ff8791');
  }

  function spawnAreaFree(x, y) {
    const p = G.player;
    if (p && p.alive && rectsOverlap(x + 2, y + 2, TS - 4, TS - 4, p.x, p.y, TS, TS)) return false;
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (!e.dead && rectsOverlap(x + 2, y + 2, TS - 4, TS - 4, e.x, e.y, TS, TS)) return false;
    }
    return true;
  }

  function createEnemy(item, x, y) {
    const cfg = ENEMY_TYPES[item.type];
    const L = currentLevel();
    return {
      isPlayer: false, id: ++nextId,
      x: x, y: y, dir: 2, type: item.type,
      hp: cfg.hp, maxHp: cfg.hp,
      speed: cfg.speed * L.speedMul,
      bulletSpeed: cfg.bulletSpeed, fireDelay: cfg.fireDelay,
      score: cfg.score, bonus: !!item.bonus,
      spawning: SPAWN_TIME, dead: false, flash: 0, tread: 0,
      moveTimer: rand(0.25, 0.8), fireTimer: rand(0.35, 1.1), blockedTimer: 0
    };
  }

  function trySpawnEnemy() {
    if (!G.queue.length) return false;
    for (let k = 0; k < SPAWN_POINTS.length; k++) {
      const idx = (G.spawnIndex + k) % SPAWN_POINTS.length;
      const sp = SPAWN_POINTS[idx];
      const sx = sp[0] * TILE + OFF;
      const sy = sp[1] * TILE + OFF;
      if (spawnAreaFree(sx, sy)) {
        const item = G.queue.shift();
        G.spawnIndex = (idx + 1) % SPAWN_POINTS.length;
        G.enemies.push(createEnemy(item, sx, sy));
        sound.spawn();
        G.rings.push({ x: sx + TS / 2, y: sy + TS / 2, r: 4, vr: 70, life: 0.42, maxLife: 0.42, color: '255,150,90', width: 2 });
        return true;
      }
    }
    return false;
  }

  function updateSpawning(dt) {
    const L = currentLevel();
    if (!G.queue.length) return;
    if (G.enemies.length >= L.maxActive) {
      G.spawnTimer = Math.min(G.spawnTimer, 0.25);
      return;
    }
    if (G.freezeTimer > 0) return;
    G.spawnTimer -= dt;
    if (G.spawnTimer > 0) return;
    if (trySpawnEnemy()) G.spawnTimer = L.spawnInterval;
    else G.spawnTimer = 0.3;
  }

  function respawnPlayer() {
    const p = G.player;
    p.x = PLAYER_SPAWN[0] * TILE + OFF;
    p.y = PLAYER_SPAWN[1] * TILE + OFF;
    p.dir = 0;
    p.alive = true;
    p.spawning = SPAWN_TIME;
    p.shield = 0;
    p.reload = 0;
    p.slideSpeed = 0;
    p.flash = 0;
    p.tread = 0;
    G.fireLevel = 1;
    sound.spawn();
    G.rings.push({ x: p.x + TS / 2, y: p.y + TS / 2, r: 4, vr: 80, life: 0.42, maxLife: 0.42, color: '125,211,252', width: 2 });
  }

  function updatePlayer(dt) {
    const p = G.player;
    if (!p) return;
    if (!p.alive) {
      if (G.respawnTimer > 0) {
        G.respawnTimer -= dt;
        if (G.respawnTimer <= 0) {
          const sx = PLAYER_SPAWN[0] * TILE + OFF;
          const sy = PLAYER_SPAWN[1] * TILE + OFF;
          if (spawnAreaFree(sx, sy)) respawnPlayer();
          else G.respawnTimer = 0.25;
        }
      }
      return;
    }

    if (p.flash > 0) p.flash = Math.max(0, p.flash - dt);
    if (p.spawning > 0) {
      firePulse = false;
      p.spawning -= dt;
      if (p.spawning <= 0) {
        p.spawning = 0;
        p.shield = Math.max(p.shield, 3);
      }
      return;
    }
    if (p.shield > 0) p.shield = Math.max(0, p.shield - dt);
    if (p.reload > 0) p.reload = Math.max(0, p.reload - dt);

    const inputDir = currentInputDir();
    if (inputDir !== null) {
      if (p.dir !== inputDir) {
        p.dir = inputDir;
        p.slideSpeed = 0;
      }
      const moved = moveTank(p, inputDir, PLAYER_SPEED * dt);
      p.tread += moved;
      if (onIce(p)) {
        p.slideDir = inputDir;
        p.slideSpeed = PLAYER_SPEED;
      } else {
        p.slideSpeed = 0;
      }
    } else if (p.slideSpeed > 0 && onIce(p)) {
      const moved = moveTank(p, p.slideDir, p.slideSpeed * dt);
      p.tread += moved;
      if (moved <= 0) p.slideSpeed = 0;
      else p.slideSpeed = Math.max(0, p.slideSpeed - 230 * dt);
    } else {
      p.slideSpeed = 0;
    }

    const wantsFire = touchFire || fireKeys.size > 0 || firePulse;
    firePulse = false;
    if (wantsFire && p.reload <= 0) {
      const maxB = G.fireLevel >= 2 ? 2 : 1;
      if (countPlayerBullets() < maxB) {
        firePlayerBullet();
        p.reload = G.fireLevel >= 2 ? 0.24 : 0.30;
      }
    }
  }

  function linedUp(cx, cy, tx, ty, dir) {
    if (dir === 0) return Math.abs(cx - tx) < 15 && ty < cy;
    if (dir === 2) return Math.abs(cx - tx) < 15 && ty > cy;
    if (dir === 3) return Math.abs(cy - ty) < 15 && tx < cx;
    return Math.abs(cy - ty) < 15 && tx > cx;
  }

  function enemyWantsToFire(e) {
    const cx = e.x + TS / 2;
    const cy = e.y + TS / 2;
    const bx = BASE_COL * TILE + TILE / 2;
    const by = BASE_ROW * TILE + TILE / 2;
    if (G.baseAlive && linedUp(cx, cy, bx, by, e.dir)) return true;
    const p = G.player;
    if (p && p.alive && p.spawning <= 0) {
      const px = p.x + TS / 2;
      const py = p.y + TS / 2;
      if (linedUp(cx, cy, px, py, e.dir)) return true;
    }
    return false;
  }

  function chooseEnemyDir(e, blocked) {
    const p = G.player;
    let tx = BASE_COL * TILE + TILE / 2;
    let ty = BASE_ROW * TILE + TILE / 2;
    if (p && p.alive && p.spawning <= 0) {
      const px = p.x + TS / 2;
      const py = p.y + TS / 2;
      const dxp = px - (e.x + TS / 2);
      const dyp = py - (e.y + TS / 2);
      const dist2 = dxp * dxp + dyp * dyp;
      if (dist2 < 9 * TILE * TILE || Math.random() < 0.3) {
        tx = px;
        ty = py;
      }
    }
    const dx = tx - (e.x + TS / 2);
    const dy = ty - (e.y + TS / 2);
    const towardX = dx > 6 ? 1 : (dx < -6 ? 3 : null);
    const towardY = dy > 6 ? 2 : (dy < -6 ? 0 : null);
    const reverse = (e.dir + 2) % 4;

    const opts = [];
    for (let d = 0; d < 4; d++) {
      const dd = DIRS[d];
      if (!canTankBeAt(e, e.x + dd.x * 5, e.y + dd.y * 5)) continue;
      let w = 1;
      if (d === towardX) w += 1.5;
      if (d === towardY) w += 1.5;
      if (towardX === null && (d === 1 || d === 3)) w += 0.35;
      if (towardY === null && (d === 0 || d === 2)) w += 0.35;
      if (towardX !== null && d === (towardX + 2) % 4) w *= 0.38;
      if (towardY !== null && d === (towardY + 2) % 4) w *= 0.38;
      if (d === reverse) w *= blocked ? 0.9 : 0.12;
      if (d === e.dir) w *= 0.75;
      opts.push({ d: d, w: Math.max(0.01, w) });
    }
    if (!opts.length) {
      e.dir = reverse;
      return;
    }
    let total = 0;
    for (let i = 0; i < opts.length; i++) total += opts[i].w;
    let r = Math.random() * total;
    for (let i = 0; i < opts.length; i++) {
      r -= opts[i].w;
      if (r <= 0) { e.dir = opts[i].d; return; }
    }
    e.dir = opts[opts.length - 1].d;
  }

  function updateEnemies(dt) {
    const frozen = G.freezeTimer > 0;
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (e.dead) continue;
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt);
      if (e.spawning > 0) {
        e.spawning -= dt;
        if (e.spawning <= 0) {
          e.spawning = 0;
          e.dir = 2;
          e.moveTimer = 0;
          e.fireTimer = rand(0.35, 0.9);
          e.blockedTimer = 0;
        }
        continue;
      }
      if (frozen) continue;

      e.moveTimer -= dt;
      e.fireTimer -= dt;

      const moved = moveTank(e, e.dir, e.speed * dt);
      if (moved > 0) {
        e.tread += moved;
        e.blockedTimer = 0;
      } else {
        e.blockedTimer += dt;
      }

      if (e.moveTimer <= 0 || e.blockedTimer > 0.14) {
        const wasBlocked = e.blockedTimer > 0.14;
        chooseEnemyDir(e, wasBlocked);
        e.blockedTimer = 0;
        e.moveTimer = rand(0.5, 1.3);
      }

      if (e.fireTimer <= 0) {
        const maxB = ENEMY_TYPES[e.type].maxBullets || 1;
        if (countEnemyBullets(e.id) < maxB && (enemyWantsToFire(e) || Math.random() < 0.45 * dt)) {
          fireEnemyBullet(e);
          e.fireTimer = e.fireDelay * rand(0.85, 1.25);
        }
      }
    }
  }

  function killEnemy(e, allowDrop) {
    if (e.dead) return;
    e.dead = true;
    G.kills++;
    const cx = e.x + TS / 2;
    const cy = e.y + TS / 2;
    addScore(e.score, cx, cy);
    spawnExplosion(cx, cy, e.type === 'armor' ? 1.25 : 1.0);
    sound.explode(e.type === 'armor');
    if (allowDrop && e.bonus) dropPowerup(cx, cy);
  }

  function hitPlayer() {
    const p = G.player;
    if (!p || !p.alive || p.spawning > 0 || p.shield > 0 || G.state !== 'playing') return;
    G.lives = Math.max(0, G.lives - 1);
    G.fireLevel = 1;
    p.alive = false;
    p.slideSpeed = 0;
    const cx = p.x + TS / 2;
    const cy = p.y + TS / 2;
    spawnExplosion(cx, cy, 1.35);
    addShake(11, 0.45);
    sound.explode(true);
    if (G.lives > 0) {
      G.respawnTimer = 1.25;
    } else {
      G.respawnTimer = 0;
      triggerGameOver('tanks');
    }
  }

  function destroyBase() {
    if (!G.baseAlive) return;
    G.baseAlive = false;
    const cx = BASE_COL * TILE + TILE / 2;
    const cy = BASE_ROW * TILE + TILE / 2;
    spawnExplosion(cx, cy, 2.0);
    spawnExplosion(cx - 9, cy + 3, 1.2);
    spawnExplosion(cx + 8, cy - 5, 1.25);
    addShake(18, 0.7);
    sound.explode(true);
    triggerGameOver('base');
  }

  function handleBullet(b) {
    if (b.x < -4 || b.x > W + 4 || b.y < -4 || b.y > H + 4) {
      b.dead = true;
      return;
    }

    // —— 地形 ——
    const half = 3;
    const c0 = Math.max(0, Math.floor((b.x - half) / TILE));
    const c1 = Math.min(COLS - 1, Math.floor((b.x + half - 0.001) / TILE));
    const r0 = Math.max(0, Math.floor((b.y - half) / TILE));
    const r1 = Math.min(ROWS - 1, Math.floor((b.y + half - 0.001) / TILE));
    let brickHit = false;
    let steelHit = false;
    let steelBroken = false;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const t = G.grid[r][c];
        if (t === T.BRICK) {
          G.grid[r][c] = T.EMPTY;
          brickHit = true;
          hitBrickTile(c, r);
        } else if (t === T.STEEL) {
          if (b.power) {
            G.grid[r][c] = T.EMPTY;
            steelBroken = true;
            hitSteelTile(c, r);
          } else {
            steelHit = true;
          }
        }
      }
    }
    if (steelBroken) {
      b.dead = true;
      sound.steel();
      G.rings.push({ x: b.x, y: b.y, r: 2, vr: 80, life: 0.22, maxLife: 0.22, color: '226,232,240', width: 2.2 });
      return;
    }
    if (brickHit) {
      b.dead = true;
      sound.brick();
      if (steelHit) sound.steel();
      return;
    }
    if (steelHit) {
      b.dead = true;
      spawnImpact(b.x, b.y, '#e2e8f0', 5);
      G.rings.push({ x: b.x, y: b.y, r: 1, vr: 60, life: 0.16, maxLife: 0.16, color: '226,232,240', width: 1.6 });
      sound.steel();
      return;
    }

    // —— 基地 ——
    const bx = BASE_COL * TILE;
    const by = BASE_ROW * TILE;
    if (rectsOverlap(b.x - 3, b.y - 3, 6, 6, bx + 2, by + 2, TILE - 4, TILE - 4)) {
      b.dead = true;
      if (b.owner === 'enemy' && G.baseAlive) {
        destroyBase();
      } else {
        spawnImpact(b.x, b.y, '#94a3b8', 4);
        sound.steel();
      }
      return;
    }

    // —— 坦克 ——
    if (b.owner === 'player') {
      for (let i = 0; i < G.enemies.length; i++) {
        const e = G.enemies[i];
        if (e.dead || e.spawning > 0) continue;
        if (rectsOverlap(b.x - 3, b.y - 3, 6, 6, e.x + 1, e.y + 1, TS - 2, TS - 2)) {
          b.dead = true;
          e.hp -= b.damage;
          e.flash = 0.14;
          if (e.hp <= 0) {
            killEnemy(e, true);
          } else {
            spawnImpact(b.x, b.y, '#ffe6a0', 7);
            sound.hitTank();
          }
          return;
        }
      }
    } else {
      const p = G.player;
      if (p && p.alive && p.spawning <= 0 && rectsOverlap(b.x - 3, b.y - 3, 6, 6, p.x + 1, p.y + 1, TS - 2, TS - 2)) {
        b.dead = true;
        if (p.shield > 0) {
          spawnImpact(b.x, b.y, '#7dd3fc', 7);
          G.rings.push({ x: b.x, y: b.y, r: 3, vr: 95, life: 0.22, maxLife: 0.22, color: '125,211,252', width: 2.2 });
          sound.shieldHit();
        } else {
          hitPlayer();
        }
        return;
      }
    }
  }

  function updateBullets(dt) {
    for (let i = 0; i < G.bullets.length; i++) {
      const b = G.bullets[i];
      if (b.dead) continue;
      const d = DIRS[b.dir];
      b.x += d.x * b.speed * dt;
      b.y += d.y * b.speed * dt;
      handleBullet(b);
    }
    // 炮弹对撞抵消
    for (let i = 0; i < G.bullets.length; i++) {
      const a = G.bullets[i];
      if (a.dead) continue;
      for (let j = i + 1; j < G.bullets.length; j++) {
        const c = G.bullets[j];
        if (c.dead || c.owner === a.owner) continue;
        if (Math.abs(a.x - c.x) <= 7 && Math.abs(a.y - c.y) <= 7) {
          a.dead = true;
          c.dead = true;
          const mx = (a.x + c.x) / 2;
          const my = (a.y + c.y) / 2;
          spawnImpact(mx, my, '#ffffff', 6);
          G.rings.push({ x: mx, y: my, r: 2, vr: 70, life: 0.2, maxLife: 0.2, color: '255,255,255', width: 2 });
          break;
        }
      }
    }
    G.bullets = G.bullets.filter(function (b) { return !b.dead; });
  }

  function updatePowerups(dt) {
    for (let i = 0; i < G.powerups.length; i++) G.powerups[i].life -= dt;
    G.powerups = G.powerups.filter(function (pu) { return pu.life > 0; });

    const p = G.player;
    if (!p || !p.alive || p.spawning > 0) return;
    for (let i = G.powerups.length - 1; i >= 0; i--) {
      const pu = G.powerups[i];
      if (rectsOverlap(p.x + 2, p.y + 2, TS - 4, TS - 4, pu.x + 1, pu.y + 1, pu.size - 2, pu.size - 2)) {
        G.powerups.splice(i, 1);
        applyPowerup(pu.type);
      }
    }
  }

  function updateEffects(dt) {
    for (let i = 0; i < G.particles.length; i++) {
      const q = G.particles[i];
      q.life -= dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      const dragK = Math.exp(-(q.drag || 0) * dt);
      q.vx *= dragK;
      q.vy *= dragK;
      q.vy += (q.gravity || 0) * dt;
      if (q.kind === 'chip') q.rot += (q.vr || 0) * dt;
    }
    if (G.particles.length) G.particles = G.particles.filter(function (q) { return q.life > 0; });

    for (let i = 0; i < G.rings.length; i++) {
      const r = G.rings[i];
      r.life -= dt;
      r.r += r.vr * dt;
    }
    if (G.rings.length) G.rings = G.rings.filter(function (r) { return r.life > 0; });

    for (let i = 0; i < G.floaters.length; i++) {
      const f = G.floaters[i];
      f.life -= dt;
      f.y -= 30 * dt;
    }
    if (G.floaters.length) G.floaters = G.floaters.filter(function (f) { return f.life > 0; });
  }

  function update(dt) {
    G.clock += dt;

    if (G.freezeTimer > 0) G.freezeTimer = Math.max(0, G.freezeTimer - dt);
    if (G.shovelActive) {
      G.shovelTimer -= dt;
      if (G.shovelTimer <= 0) endShovel();
    }

    updatePlayer(dt);
    if (G.state !== 'playing') return;

    updateEnemies(dt);
    updateBullets(dt);
    G.enemies = G.enemies.filter(function (e) { return !e.dead; });
    if (G.state !== 'playing') return;

    updatePowerups(dt);
    G.enemies = G.enemies.filter(function (e) { return !e.dead; });
    if (G.state !== 'playing') return;

    updateSpawning(dt);

    if (G.queue.length === 0 && G.enemies.length === 0) levelClear();
  }

  /* ======================================================================
   * 10. 静态图块（预渲染）
   * ==================================================================== */

  function rr(c, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }

  function makeTileSprite(drawFn, res) {
    res = res || 3;
    const cv = document.createElement('canvas');
    cv.width = TILE * res;
    cv.height = TILE * res;
    const c = cv.getContext('2d');
    c.scale(res, res);
    drawFn(c);
    return cv;
  }

  const SPRITES = {
    brick: makeTileSprite(function (c) {
      c.fillStyle = '#2b1610';
      c.fillRect(0, 0, TILE, TILE);
      function brick(bx, by, w, h, variant) {
        c.fillStyle = variant ? '#b8582c' : '#ac4e26';
        c.fillRect(bx, by, w, h);
        c.fillStyle = 'rgba(255,214,170,0.34)';
        c.fillRect(bx, by, w, 1.4);
        c.fillRect(bx, by, 1.2, h);
        c.fillStyle = 'rgba(40,14,6,0.38)';
        c.fillRect(bx, by + h - 1.4, w, 1.4);
        c.fillRect(bx + w - 1.2, by, 1.2, h);
        c.fillStyle = 'rgba(60,25,12,0.32)';
        c.fillRect(bx + 4, by + 4.4, 3.2, 1);
        c.fillRect(bx + w - 8, by + 3, 2.2, 1.2);
      }
      for (let r = 0; r < 4; r++) {
        const yy = r * 9;
        const hh = 8;
        if (r % 2 === 0) {
          brick(0, yy, 17, hh, r === 0);
          brick(18, yy, 17, hh, false);
        } else {
          brick(0, yy, 8, hh, false);
          brick(9, yy, 17, hh, true);
          brick(27, yy, 8, hh, false);
        }
      }
    }),

    steel: makeTileSprite(function (c) {
      c.fillStyle = '#1c2636';
      c.fillRect(0, 0, TILE, TILE);
      function plate(px, py, s) {
        const g = c.createLinearGradient(px, py, px + s, py + s);
        g.addColorStop(0, '#edf2f8');
        g.addColorStop(0.48, '#b9c6d8');
        g.addColorStop(1, '#8393aa');
        rr(c, px, py, s, s, 2.6);
        c.fillStyle = g;
        c.fill();
        c.strokeStyle = 'rgba(18,28,46,0.8)';
        c.lineWidth = 1.2;
        c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.6)';
        c.fillRect(px + 2, py + 2, s - 4, 1.2);
        c.fillRect(px + 2, py + 2, 1.2, s - 4);
        c.fillStyle = 'rgba(30,42,62,0.6)';
        c.beginPath();
        c.arc(px + s / 2, py + s / 2, 2.3, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = 'rgba(255,255,255,0.5)';
        c.beginPath();
        c.arc(px + s / 2 - 0.75, py + s / 2 - 0.75, 0.95, 0, Math.PI * 2);
        c.fill();
      }
      plate(2, 2, 15);
      plate(19, 2, 15);
      plate(2, 19, 15);
      plate(19, 19, 15);
    }),

    tree: makeTileSprite(function (c) {
      let seed = 20240607;
      function rnd() {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      }
      // [x, y, r, 抖动x, 抖动y]
      const blobs = [
        [18, 18, 12.2, 1.2, 0],
        [10, 10, 7.4, 0.8, 0.8],
        [26, 10, 7.4, 0.8, 0.8],
        [10, 26, 7.4, 0.8, 0.8],
        [26, 26, 7.4, 0.8, 0.8],
        [18, 8.5, 6.0, 0.9, 0.5],
        [18, 27.5, 6.0, 0.9, 0.5],
        [8.5, 18, 6.0, 0.5, 0.9],
        [27.5, 18, 6.0, 0.5, 0.9]
      ];
      const pts = blobs.map(function (b) {
        return { x: b[0] + (rnd() - 0.5) * 2 * b[3], y: b[1] + (rnd() - 0.5) * 2 * b[4], r: b[2] };
      });
      // 深色描边层
      c.fillStyle = '#0b3220';
      pts.forEach(function (p) {
        c.beginPath();
        c.arc(p.x, p.y, p.r + 0.9, 0, Math.PI * 2);
        c.fill();
      });
      // 中层绿色
      pts.forEach(function (p, i) {
        c.fillStyle = i % 2 ? '#1c6f40' : '#19623a';
        c.beginPath();
        c.arc(p.x, p.y, p.r - 0.3, 0, Math.PI * 2);
        c.fill();
      });
      // 亮部
      pts.forEach(function (p, i) {
        c.fillStyle = i % 3 === 0 ? '#2d9456' : '#26864c';
        c.beginPath();
        c.arc(p.x - 1.6, p.y - 1.8, Math.max(2, p.r * 0.62), 0, Math.PI * 2);
        c.fill();
      });
      // 叶片高光点缀
      for (let i = 0; i < 14; i++) {
        const p = pts[(rnd() * pts.length) | 0];
        const a = rnd() * Math.PI * 2;
        const d = rnd() * p.r * 0.62;
        c.fillStyle = rnd() > 0.45 ? 'rgba(82,182,112,0.9)' : 'rgba(128,214,146,0.72)';
        c.beginPath();
        c.arc(p.x + Math.cos(a) * d - 1.2, p.y + Math.sin(a) * d - 1.4, 1.1 + rnd() * 1.9, 0, Math.PI * 2);
        c.fill();
      }
    })
  };

  /* ======================================================================
   * 11. 绘制
   * ==================================================================== */

  function drawFloor() {
    ctx.fillStyle = '#0d131d';
    ctx.fillRect(-40, -40, W + 80, H + 80);

    // 棋盘格底纹
    ctx.fillStyle = 'rgba(130,165,220,0.022)';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if ((r + c) % 2 === 0) ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
      }
    }
    // 网格线
    ctx.strokeStyle = 'rgba(130,160,210,0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < COLS; i++) {
      ctx.moveTo(i * TILE + 0.5, 0);
      ctx.lineTo(i * TILE + 0.5, H);
      ctx.moveTo(0, i * TILE + 0.5);
      ctx.lineTo(W, i * TILE + 0.5);
    }
    ctx.stroke();
    // 中心锚点
    ctx.fillStyle = 'rgba(150,185,235,0.11)';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        ctx.fillRect(c * TILE + TILE / 2 - 1, r * TILE + TILE / 2 - 1, 2, 2);
      }
    }
  }

  function drawIce(x, y, c, r) {
    const g = ctx.createLinearGradient(x, y, x + TILE, y + TILE);
    g.addColorStop(0, '#c2e8fc');
    g.addColorStop(0.55, '#93d3f1');
    g.addColorStop(1, '#6fb9e0');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, TILE, TILE);

    const sh = 0.25 + 0.18 * Math.sin(G.animTime * 1.8 + c * 0.7 + r * 0.5);
    ctx.strokeStyle = 'rgba(255,255,255,' + (sh + 0.28).toFixed(3) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 7, y + 29);
    ctx.lineTo(x + 27, y + 7);
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + 18, y + 31);
    ctx.lineTo(x + 31, y + 17);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(46,120,170,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 5, y + 9);
    ctx.lineTo(x + 12, y + 13);
    ctx.lineTo(x + 10, y + 20);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fillRect(x + 1, y + 1, TILE - 2, 1.6);
    ctx.strokeStyle = 'rgba(25,80,125,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
  }

  function drawWater(x, y, c, r) {
    const g = ctx.createLinearGradient(x, y, x, y + TILE);
    g.addColorStop(0, '#0a3357');
    g.addColorStop(1, '#0f4d80');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, TILE, TILE);

    const t = G.animTime;
    ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const yy = y + 8 + k * 10.5 + Math.sin(t * 2.2 + x * 0.06 + k * 1.9 + y * 0.04) * 2.1;
      ctx.strokeStyle = k === 1 ? 'rgba(125,211,252,0.45)' : 'rgba(56,189,248,0.32)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + 4, yy);
      ctx.quadraticCurveTo(x + 11, yy - 3, x + 18, yy);
      ctx.quadraticCurveTo(x + 25, yy + 3, x + 32, yy);
      ctx.stroke();
    }
    // 微光点
    const tw = 0.35 + 0.35 * Math.sin(t * 3 + c * 1.3 + r * 0.7);
    ctx.fillStyle = 'rgba(186,230,253,' + tw.toFixed(3) + ')';
    ctx.fillRect(x + 8 + ((c * 7 + r * 3) % 18), y + 5 + ((c * 5 + r * 11) % 24), 2, 2);
  }

  function drawPowerIcon(kind, cx, cy, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (kind === 'star') {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const R = i % 2 === 0 ? 10 : 4.4;
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const x = Math.cos(a) * R;
        const y = Math.sin(a) * R + 0.5;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,55,0,0.7)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(-2.6, -3, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'shield') {
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(8, -6.5);
      ctx.lineTo(8, 0.5);
      ctx.quadraticCurveTo(8, 7, 0, 10.5);
      ctx.quadraticCurveTo(-8, 7, -8, 0.5);
      ctx.lineTo(-8, -6.5);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(6,45,65,0.7)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -6.5);
      ctx.lineTo(4.5, -4.4);
      ctx.lineTo(4.5, 0);
      ctx.quadraticCurveTo(4.5, 4, 0, 6.5);
      ctx.quadraticCurveTo(-4.5, 4, -4.5, 0);
      ctx.lineTo(-4.5, -4.4);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-3.2, 0.3);
      ctx.lineTo(-0.6, 3);
      ctx.lineTo(3.6, -2.6);
      ctx.stroke();
    } else if (kind === 'clock') {
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      ctx.beginPath();
      ctx.arc(0, 1.5, 8.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = color;
      rr(ctx, -2, -11.2, 4, 3.6, 1);
      ctx.fill();
      ctx.strokeStyle = '#3b1d6e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 1.5);
      ctx.lineTo(0, -3.8);
      ctx.moveTo(0, 1.5);
      ctx.lineTo(4.2, 3.3);
      ctx.stroke();
    } else if (kind === 'shovel') {
      const cols = ['#ffd6a5', '#fb923c', '#fb923c', '#ffd6a5'];
      let idx = 0;
      for (let ry = 0; ry < 2; ry++) {
        for (let rx = 0; rx < 2; rx++) {
          const px = -9.2 + rx * 9.6;
          const py = -8.2 + ry * 8.6;
          rr(ctx, px, py, 8.6, 7.6, 1.6);
          ctx.fillStyle = cols[idx++];
          ctx.fill();
          ctx.strokeStyle = 'rgba(92,42,0,0.62)';
          ctx.lineWidth = 1.1;
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.fillRect(px + 1.6, py + 1.4, 5.4, 1);
        }
      }
    } else if (kind === 'grenade') {
      ctx.fillStyle = '#1e2938';
      ctx.beginPath();
      ctx.arc(0, 2.2, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.beginPath();
      ctx.ellipse(-3.2, -1, 2.5, 1.5, -0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4b5563';
      rr(ctx, -3, -7.8, 6, 3.8, 1.2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(3, -7.2);
      ctx.quadraticCurveTo(7, -9, 7.4, -12);
      ctx.stroke();
      // 火花
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const R = i % 2 === 0 ? 3.4 : 1.3;
        const a = i * Math.PI / 4;
        const x = 7.4 + Math.cos(a) * R;
        const y = -12 + Math.sin(a) * R;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'life') {
      ctx.beginPath();
      ctx.moveTo(0, 9.6);
      ctx.bezierCurveTo(-12, 1.6, -11.5, -8, -5.3, -8);
      ctx.bezierCurveTo(-2.4, -8, 0, -5.8, 0, -3.8);
      ctx.bezierCurveTo(0, -5.8, 2.4, -8, 5.3, -8);
      ctx.bezierCurveTo(11.5, -8, 12, 1.6, 0, 9.6);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(6,60,30,0.68)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(-4.6, -4.2, 2.2, 1.4, -0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPowerups() {
    for (let i = 0; i < G.powerups.length; i++) {
      const pu = G.powerups[i];
      const info = POWERUPS[pu.type];
      const bob = Math.sin(G.animTime * 4 + pu.born) * 2;
      let alpha = 1;
      if (pu.life < 4) alpha = 0.35 + 0.65 * Math.abs(Math.sin(pu.life * 11));
      const x = pu.x;
      const y = pu.y + bob;
      const s = pu.size;
      const pulse = 0.5 + 0.5 * Math.sin(G.animTime * 5 + pu.born);

      ctx.save();
      ctx.globalAlpha = alpha;
      // 光环
      const cxp = x + s / 2;
      const cyp = y + s / 2;
      ctx.fillStyle = rgbaHex(info.color, 0.1 + 0.07 * pulse);
      ctx.beginPath();
      ctx.arc(cxp, cyp, s * 0.72 + pulse * 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgbaHex(info.color, 0.32 + 0.28 * pulse);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cxp, cyp, s * 0.66 + pulse * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      // 卡片
      const g = ctx.createLinearGradient(x, y, x, y + s);
      g.addColorStop(0, '#1d2942');
      g.addColorStop(1, '#0c1321');
      ctx.fillStyle = g;
      rr(ctx, x, y, s, s, 8);
      ctx.fill();
      ctx.strokeStyle = info.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      rr(ctx, x + 2.5, y + 2.5, s - 5, s - 5, 5.5);
      ctx.stroke();
      // 图标
      drawPowerIcon(pu.type, cxp, cyp - 1, info.color);
      // 存活时间条
      const frac = clamp(pu.life / pu.maxLife, 0, 1);
      ctx.fillStyle = 'rgba(148,163,184,0.22)';
      ctx.fillRect(x + 5, y + s - 4.2, s - 10, 2);
      ctx.fillStyle = info.color;
      ctx.fillRect(x + 5, y + s - 4.2, (s - 10) * frac, 2);
      ctx.restore();
    }
  }

  function enemyPalette(e) {
    if (e.type === 'armor') {
      // 满血为绿色，受损后依次变为黄、橙、红
      const idx = clamp(PAL_ARMOR.length - Math.ceil(e.hp), 0, PAL_ARMOR.length - 1);
      return PAL_ARMOR[idx];
    }
    return PAL_ENEMY[e.type];
  }

  function drawTankSprite(t) {
    const pal = t.isPlayer ? PAL_PLAYER : enemyPalette(t);
    const cx = t.x + TS / 2;
    const cy = t.y + TS / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t.dir * Math.PI / 2);
    ctx.scale(1.08, 1.08); // 视觉上略微放大，碰撞体积保持不变

    // 车底阴影
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    rr(ctx, -14, -12.5, 29.5, 28.5, 7);
    ctx.fill();

    // 履带
    for (let k = 0; k < 2; k++) {
      const tx = k === 0 ? -15 : 9;
      ctx.save();
      rr(ctx, tx, -15, 6, 30, 2.4);
      ctx.clip();
      ctx.fillStyle = '#141a24';
      ctx.fillRect(tx, -15, 6, 30);
      ctx.fillStyle = '#414e66';
      const off = ((t.tread % 5) + 5) % 5;
      for (let y = -20 + off; y < 16; y += 5) ctx.fillRect(tx, y, 6, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(tx, -15, 1.5, 30);
      ctx.restore();
      ctx.strokeStyle = 'rgba(5,8,14,0.92)';
      ctx.lineWidth = 1;
      rr(ctx, tx + 0.5, -14.5, 5, 29, 2);
      ctx.stroke();
    }

    // 车身
    let g = ctx.createLinearGradient(0, -12, 0, 13);
    g.addColorStop(0, pal.light);
    g.addColorStop(0.45, pal.main);
    g.addColorStop(1, pal.dark);
    ctx.fillStyle = g;
    rr(ctx, -10, -11.5, 20, 24, 4);
    ctx.fill();
    ctx.strokeStyle = pal.deep;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 前装甲高光
    ctx.fillStyle = pal.light;
    rr(ctx, -10, -11.5, 20, 4.2, 3.2);
    ctx.fill();

    // 车身内板
    ctx.fillStyle = 'rgba(8,12,20,0.18)';
    rr(ctx, -6.5, -5.5, 13, 14.5, 2.5);
    ctx.fill();

    // 尾部散热格栅
    ctx.fillStyle = 'rgba(8,12,20,0.38)';
    ctx.fillRect(-5.5, 7.4, 11, 1.4);
    ctx.fillRect(-5.5, 10, 11, 1.4);

    // 炮塔
    g = ctx.createRadialGradient(-2, -3.5, 0.5, 0, -1, 8);
    g.addColorStop(0, pal.light);
    g.addColorStop(0.55, pal.main);
    g.addColorStop(1, pal.dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -1, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.deep;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(10,15,24,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, -1, 3.5, 0, Math.PI * 2);
    ctx.stroke();

    // 炮管
    ctx.fillStyle = pal.barrel;
    rr(ctx, -2.2, -21, 4.4, 19, 2);
    ctx.fill();
    ctx.strokeStyle = '#2b3648';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillRect(-1.2, -19.5, 1.2, 15.5);
    ctx.fillStyle = '#8ea0b8';
    rr(ctx, -3, -22.6, 6, 4.2, 1.5);
    ctx.fill();
    ctx.strokeStyle = '#2b3648';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.fillRect(-2, -22.2, 4, 1);

    // 受击闪白
    if (t.flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.75, t.flash * 6).toFixed(3) + ')';
      rr(ctx, -16, -23.5, 32, 39, 7);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStar4(cx, cy, R, rot, color, alpha) {
    ctx.fillStyle = rgbaHex(color, alpha);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? R : R * 0.34;
      const a = rot + i * Math.PI / 4;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawSpawnStar(cx, cy, p, isEnemy) {
    p = clamp(p, 0, 1);
    const ease = 1 - Math.pow(1 - Math.min(1, p * 1.12), 2);
    const grow = 17;
    let s = 4 + grow * ease;
    if (p > 0.82) s *= 1 - (p - 0.82) / 0.18 * 0.35;
    const rot = G.animTime * 9 + p * 6;
    const c0 = isEnemy ? '#ff6b6b' : '#38bdf8';
    const c1 = isEnemy ? '#ffd166' : '#ffffff';

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawStar4(cx, cy, s, rot, c0, 0.9);
    drawStar4(cx, cy, s * 0.62, rot + Math.PI / 4, c1, 0.95);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1.5, s * 0.16), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = rgbaHex(c0, 0.25 + 0.5 * (1 - p));
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 6 + (grow + 5) * ease, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawSnowflake(cx, cy, r, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI / 3;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(a) * r, cy - Math.sin(a) * r);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFrozen(e) {
    ctx.save();
    rr(ctx, e.x - 1, e.y - 1, TS + 2, TS + 2, 5);
    ctx.fillStyle = 'rgba(125,211,252,0.3)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(186,230,253,0.88)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(e.x + 4, e.y + TS - 5);
    ctx.lineTo(e.x + TS - 6, e.y + 4);
    ctx.stroke();
    drawSnowflake(e.x + TS - 7, e.y + 7, 4, 'rgba(240,250,255,0.95)');
    ctx.restore();
  }

  function drawShield(cx, cy, p) {
    const pulse = 0.5 + 0.5 * Math.sin(G.animTime * 7);
    let alpha = 1;
    if (p.shield < 1.6) alpha = Math.sin(G.animTime * 26) > 0 ? 1 : 0.32;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(cx, cy, 20.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56,189,248,' + (0.09 + 0.06 * pulse).toFixed(3) + ')';
    ctx.fill();
    ctx.strokeStyle = 'rgba(125,211,252,0.85)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(224,242,254,0.95)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = G.animTime * 2.4 + i * Math.PI * 2 / 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 20.5, a, a + 0.72);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBonusAura(cx, cy) {
    const pulse = 0.5 + 0.5 * Math.sin(G.animTime * 10);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,196,60,' + (0.08 + 0.1 * pulse).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(cx, cy, 19 + pulse * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,100,' + (0.38 + 0.45 * pulse).toFixed(3) + ')';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 18.5 + pulse * 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawTanks() {
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (e.dead) continue;
      const cx = e.x + TS / 2;
      const cy = e.y + TS / 2;
      if (e.spawning > 0) {
        drawSpawnStar(cx, cy, 1 - e.spawning / SPAWN_TIME, true);
        continue;
      }
      if (e.bonus) drawBonusAura(cx, cy);
      drawTankSprite(e);
      if (G.freezeTimer > 0) drawFrozen(e);
    }

    const p = G.player;
    if (p && p.alive) {
      const cx = p.x + TS / 2;
      const cy = p.y + TS / 2;
      if (p.spawning > 0) {
        drawSpawnStar(cx, cy, 1 - p.spawning / SPAWN_TIME, false);
      } else {
        drawTankSprite(p);
        if (p.shield > 0) drawShield(cx, cy, p);
      }
    }
  }

  function drawBullets() {
    for (let i = 0; i < G.bullets.length; i++) {
      const b = G.bullets[i];
      if (b.dead) continue;
      const isP = b.owner === 'player';
      const col = isP ? '255,196,64' : '255,96,120';
      const d = DIRS[b.dir];

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const tx = b.x - d.x * 16;
      const ty = b.y - d.y * 16;
      const grd = ctx.createLinearGradient(tx, ty, b.x, b.y);
      grd.addColorStop(0, 'rgba(' + col + ',0)');
      grd.addColorStop(1, 'rgba(' + col + ',0.78)');
      ctx.strokeStyle = grd;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.fillStyle = 'rgba(' + col + ',0.28)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(' + col + ',0.68)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawBase() {
    const x = BASE_COL * TILE;
    const y = BASE_ROW * TILE;
    const cx = x + TILE / 2;
    const cy = y + 19;

    if (!G.baseAlive) {
      ctx.fillStyle = '#141a24';
      rr(ctx, x + 2, y + 3, 32, 31, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#3a4356';
      ctx.beginPath();
      ctx.moveTo(x + 7, y + 31);
      ctx.lineTo(x + 13, y + 19);
      ctx.lineTo(x + 21, y + 23);
      ctx.lineTo(x + 19, y + 33);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#4b566c';
      ctx.beginPath();
      ctx.moveTo(x + 20, y + 32);
      ctx.lineTo(x + 24, y + 21);
      ctx.lineTo(x + 30, y + 27);
      ctx.lineTo(x + 28, y + 33);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 9, y + 8);
      ctx.lineTo(cx - 3, y + 15);
      ctx.lineTo(cx - 7, y + 21);
      ctx.lineTo(cx + 2, y + 27);
      ctx.moveTo(cx + 5, y + 6);
      ctx.lineTo(cx + 9, y + 13);
      ctx.stroke();
      return;
    }

    // 底座
    const g = ctx.createLinearGradient(x, y, x, y + TILE);
    g.addColorStop(0, '#303d54');
    g.addColorStop(1, '#18202f');
    ctx.fillStyle = g;
    rr(ctx, x + 2, y + 3, 32, 31, 5);
    ctx.fill();
    ctx.strokeStyle = '#576b8d';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const pulse = 0.5 + 0.5 * Math.sin(G.animTime * 2.4);
    ctx.fillStyle = 'rgba(255,190,60,' + (0.06 + 0.05 * pulse).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(cx, cy, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,77,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    // 金鹰徽章
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineJoin = 'round';
    const gold = '#f7b733';
    const goldLight = '#ffd76a';
    const goldDark = '#c07d18';
    const line = '#6d4208';

    function wing() {
      ctx.beginPath();
      ctx.moveTo(-2.5, -3);
      ctx.lineTo(-7, -8);
      ctx.lineTo(-13.5, -10.5);
      ctx.lineTo(-12.5, -5.5);
      ctx.lineTo(-15.5, -5);
      ctx.lineTo(-13, -1.5);
      ctx.lineTo(-15.5, 2.5);
      ctx.lineTo(-9, 3.5);
      ctx.lineTo(-7.5, 7.5);
      ctx.lineTo(-2.5, 7);
      ctx.closePath();
      const wg = ctx.createLinearGradient(-15, -9, 0, 6);
      wg.addColorStop(0, goldLight);
      wg.addColorStop(1, gold);
      ctx.fillStyle = wg;
      ctx.fill();
      ctx.strokeStyle = line;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120,72,10,0.55)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-4, -1.5);
      ctx.lineTo(-11.5, -6.5);
      ctx.moveTo(-4, 1);
      ctx.lineTo(-12.5, -1.5);
      ctx.moveTo(-4, 3.5);
      ctx.lineTo(-10.5, 2.5);
      ctx.stroke();
    }
    wing();
    ctx.save();
    ctx.scale(-1, 1);
    wing();
    ctx.restore();

    // 尾羽
    ctx.beginPath();
    ctx.moveTo(-4, 7);
    ctx.lineTo(0, 12.5);
    ctx.lineTo(4, 7);
    ctx.closePath();
    ctx.fillStyle = goldDark;
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.stroke();

    // 身体
    ctx.beginPath();
    ctx.ellipse(0, 3.2, 4.4, 6.8, 0, 0, Math.PI * 2);
    const bg = ctx.createLinearGradient(0, -3, 0, 10);
    bg.addColorStop(0, goldLight);
    bg.addColorStop(1, goldDark);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // 头部
    ctx.beginPath();
    ctx.arc(0, -5.4, 4.1, 0, Math.PI * 2);
    ctx.fillStyle = '#fff1c2';
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // 喙
    ctx.beginPath();
    ctx.moveTo(2.2, -6.4);
    ctx.lineTo(6.6, -4.4);
    ctx.lineTo(2.2, -3.2);
    ctx.closePath();
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.stroke();

    // 眼睛
    ctx.fillStyle = '#3b2306';
    ctx.beginPath();
    ctx.arc(-0.7, -6, 0.95, 0, Math.PI * 2);
    ctx.fill();

    // 胸口高光
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 3, 2.4, -2.4, -0.6);
    ctx.stroke();
    ctx.restore();
  }

  function drawEffects() {
    // 冲击波环
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < G.rings.length; i++) {
      const r = G.rings[i];
      const a = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = 'rgba(' + r.color + ',' + (a * 0.8).toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.5, r.width * a);
      ctx.beginPath();
      ctx.arc(r.x, r.y, Math.max(0, r.r), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 烟雾
    for (let i = 0; i < G.particles.length; i++) {
      const q = G.particles[i];
      if (q.kind !== 'smoke') continue;
      const a = Math.max(0, q.life / q.maxLife);
      const rad = q.size * (1 + (1 - a) * 1.5);
      ctx.fillStyle = 'rgba(' + q.color + ',' + (a * 0.32).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(q.x, q.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 碎砖 / 金属碎片
    for (let i = 0; i < G.particles.length; i++) {
      const q = G.particles[i];
      if (q.kind !== 'chip') continue;
      const a = Math.min(1, q.life / (q.maxLife * 0.4));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(q.x, q.y);
      ctx.rotate(q.rot || 0);
      ctx.fillStyle = q.color;
      ctx.fillRect(-q.size / 2, -q.size / 2, q.size, q.size * 0.72);
      ctx.restore();
    }

    // 火花
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < G.particles.length; i++) {
      const q = G.particles[i];
      if (q.kind !== 'spark') continue;
      const a = Math.max(0, q.life / q.maxLife);
      ctx.strokeStyle = q.color;
      ctx.globalAlpha = a;
      ctx.lineWidth = Math.max(0.6, q.size * a);
      ctx.beginPath();
      ctx.moveTo(q.x - q.vx * 0.028, q.y - q.vy * 0.028);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
    ctx.restore();

    // 飘字
    if (G.floaters.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 13px Consolas, "Courier New", monospace';
      for (let i = 0; i < G.floaters.length; i++) {
        const f = G.floaters[i];
        const a = Math.min(1, f.life / (f.maxLife * 0.5));
        ctx.globalAlpha = a;
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(6,10,18,0.85)';
        ctx.strokeText(f.text, f.x, f.y);
        ctx.fillStyle = f.color || '#ffe08a';
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.restore();
    }
  }

  function drawFreezeVignette() {
    if (G.freezeTimer <= 0 || G.state === 'menu') return;
    const a = Math.min(1, G.freezeTimer / 0.5);
    ctx.save();
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(125,211,252,0.20)');
    g.addColorStop(0.22, 'rgba(125,211,252,0)');
    g.addColorStop(0.78, 'rgba(125,211,252,0)');
    g.addColorStop(1, 'rgba(125,211,252,0.20)');
    ctx.globalAlpha = a;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(186,230,253,0.45)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(2, 2, W - 4, H - 4);
    ctx.restore();
  }

  function drawBanners() {
    if (G.state === 'intro') {
      const L = window.TANK_LEVELS[G.levelIndex];
      const p = 1 - clamp(G.introTimer / 1.7, 0, 1);
      const alpha = clamp(Math.min(p * 6, G.introTimer / 0.25), 0, 1);
      const cy = H / 2;
      ctx.save();
      ctx.fillStyle = 'rgba(6,10,18,' + (0.55 * alpha).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(9,14,24,0.78)';
      rr(ctx, W / 2 - 230, cy - 94, 460, 188, 20);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,176,32,0.38)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 14px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillStyle = '#ffbe55';
      ctx.fillText('—  第 ' + (G.levelIndex + 1) + ' 关  —', W / 2, cy - 54);
      ctx.font = '900 54px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
      ctx.shadowColor = 'rgba(255,140,20,0.75)';
      ctx.shadowBlur = 26;
      ctx.fillStyle = '#fff6df';
      ctx.fillText(L.name, W / 2, cy + 5);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffb020';
      ctx.fillRect(W / 2 - 34, cy + 40, 68, 3);
      ctx.font = '500 15px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillStyle = '#b9c7dc';
      ctx.fillText('敌军 ' + L.count + ' 辆  ·  守住基地', W / 2, cy + 63);
      ctx.restore();
    } else if (G.state === 'levelclear') {
      const t = 2.4 - clamp(G.clearTimer, 0, 2.4);
      const alpha = clamp(Math.min(t * 6, G.clearTimer / 0.25), 0, 1);
      const pop = 1 + 0.05 * Math.max(0, 1 - t * 5);
      const last = G.levelIndex + 1 >= window.TANK_LEVELS.length;
      ctx.save();
      ctx.fillStyle = 'rgba(6,10,18,' + (0.45 * alpha).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = alpha;
      ctx.translate(W / 2, H / 2);
      ctx.scale(pop, pop);
      ctx.fillStyle = 'rgba(10,16,28,0.88)';
      rr(ctx, -210, -88, 420, 176, 18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,176,32,0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 12px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#ffbe55';
      ctx.fillText('L E V E L   C L E A R', 0, -58);
      ctx.font = '900 44px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
      ctx.fillStyle = '#fff6df';
      ctx.shadowColor = 'rgba(255,140,20,0.6)';
      ctx.shadowBlur = 20;
      ctx.fillText('关卡完成', 0, -12);
      ctx.shadowBlur = 0;
      ctx.font = '800 20px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#ffd166';
      ctx.fillText('通关奖励  +' + G.clearBonus, 0, 34);
      ctx.font = '500 13px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillStyle = '#9fb0c9';
      ctx.fillText(last ? '全部关卡已通过！' : '下一关即将开始…', 0, 62);
      ctx.restore();
    }
  }

  function render() {
    ctx.save();

    // 屏幕震动
    if (G.shake > 0 && G.shakeDur > 0) {
      const k = G.shake / G.shakeDur;
      ctx.translate((Math.random() * 2 - 1) * G.shakeMag * k, (Math.random() * 2 - 1) * G.shakeMag * k);
    }

    drawFloor();

    // 冰面、水面、砖墙、钢板
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = G.grid[r][c];
        if (!t || t === T.TREE) continue;
        const x = c * TILE;
        const y = r * TILE;
        if (t === T.BRICK) ctx.drawImage(SPRITES.brick, x, y, TILE, TILE);
        else if (t === T.STEEL) ctx.drawImage(SPRITES.steel, x, y, TILE, TILE);
        else if (t === T.WATER) drawWater(x, y, c, r);
        else if (t === T.ICE) drawIce(x, y, c, r);
      }
    }

    drawBase();
    drawPowerups();
    drawTanks();
    drawBullets();

    // 树林覆盖在坦克与炮弹之上
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (G.grid[r][c] === T.TREE) ctx.drawImage(SPRITES.tree, c * TILE, r * TILE, TILE, TILE);
      }
    }

    drawEffects();
    ctx.restore();

    drawFreezeVignette();
    drawBanners();
  }

  /* ======================================================================
   * 12. 覆盖层（菜单 / 暂停 / 结算 / 帮助）
   * ==================================================================== */

  const OVERLAYS = {
    menu: function () {
      return '' +
        '<div class="ov-card ov-menu">' +
          '<div class="ov-kicker">经典街机 · 坦克对战</div>' +
          '<h2 class="ov-logo">坦克大战</h2>' +
          '<div class="ov-logo-en">TANK BATTLE</div>' +
          '<p class="ov-tagline">驾驶重型坦克，击退来犯之敌，守住最后的基地。</p>' +
          '<div class="ov-best"><span>历史最高分</span><b class="mono">' + fmtScore(G.high) + '</b></div>' +
          '<div class="ov-actions">' +
            '<button type="button" class="btn btn-primary btn-lg" data-action="start">开始游戏</button>' +
          '</div>' +
          '<p class="ov-hint">' + (isTouchDevice
            ? '点击按钮开始 · 使用下方方向键移动、开火键射击'
            : '按 <kbd>Enter</kbd> 或 <kbd>空格</kbd> 开始 · <kbd>WASD</kbd> / 方向键移动 · <kbd>空格</kbd> / <kbd>J</kbd> 开火') + '</p>' +
        '</div>';
    },
    pause: function () {
      const L = window.TANK_LEVELS[G.levelIndex];
      return '' +
        '<div class="ov-card">' +
          '<div class="ov-kicker ov-kicker-cyan">PAUSED</div>' +
          '<h2 class="ov-title">游戏暂停</h2>' +
          '<p class="ov-desc">第 ' + (G.levelIndex + 1) + ' 关 · ' + L.name + '<br>当前得分 <b class="mono">' + fmtScore(G.score) + '</b></p>' +
          '<div class="ov-actions">' +
            '<button type="button" class="btn btn-primary btn-lg" data-action="resume">继续游戏</button>' +
            '<div class="ov-actions-row">' +
              '<button type="button" class="btn btn-ghost" data-action="restart">重新开始</button>' +
              '<button type="button" class="btn btn-ghost" data-action="menu">返回主菜单</button>' +
            '</div>' +
          '</div>' +
          '<p class="ov-hint">' + (isTouchDevice ? '点击“继续游戏”回到战斗' : '按 <kbd>P</kbd> / <kbd>Esc</kbd> / <kbd>Enter</kbd> 继续') + '</p>' +
        '</div>';
    },
    gameover: function () {
      const base = G.overReason === 'base';
      return '' +
        '<div class="ov-card">' +
          '<div class="ov-kicker ov-kicker-red">GAME OVER</div>' +
          '<h2 class="ov-title">' + (base ? '基地陷落' : '坦克全灭') + '</h2>' +
          '<p class="ov-desc">' + (base ? '敌方炮火摧毁了基地，防线失守。' : '你的坦克已全部被击毁，敌军突破了防线。') + '</p>' +
          '<div class="ov-scoreboard">' +
            '<div><span>本局得分</span><b class="mono">' + fmtScore(G.score) + '</b></div>' +
            '<div><span>历史最高</span><b class="mono">' + fmtScore(G.high) + '</b></div>' +
          '</div>' +
          (G.newRecord ? '<div class="ov-record">★ 新纪录！★</div>' : '') +
          '<div class="ov-actions">' +
            '<button type="button" class="btn btn-primary btn-lg" data-action="start">再来一局</button>' +
            '<button type="button" class="btn btn-ghost" data-action="menu">返回主菜单</button>' +
          '</div>' +
          '<p class="ov-hint">' + (isTouchDevice ? '点击“再来一局”重新开始' : '按 <kbd>Enter</kbd> 或 <kbd>空格</kbd> 重新开始') + '</p>' +
        '</div>';
    },
    victory: function () {
      return '' +
        '<div class="ov-card">' +
          '<div class="ov-kicker">MISSION COMPLETE</div>' +
          '<h2 class="ov-title ov-title-gold">全境肃清</h2>' +
          '<p class="ov-desc">五关全部通过，基地安然无恙。你是当之无愧的王牌车长！</p>' +
          '<div class="ov-scoreboard">' +
            '<div><span>最终得分</span><b class="mono">' + fmtScore(G.score) + '</b></div>' +
            '<div><span>历史最高</span><b class="mono">' + fmtScore(G.high) + '</b></div>' +
          '</div>' +
          (G.newRecord ? '<div class="ov-record">★ 新纪录！★</div>' : '') +
          '<div class="ov-actions">' +
            '<button type="button" class="btn btn-primary btn-lg" data-action="start">再战一次</button>' +
            '<button type="button" class="btn btn-ghost" data-action="menu">返回主菜单</button>' +
          '</div>' +
          '<p class="ov-hint">' + (isTouchDevice ? '点击“再战一次”重新开始' : '按 <kbd>Enter</kbd> 或 <kbd>空格</kbd> 再战一次') + '</p>' +
        '</div>';
    },
    help: function () {
      return '' +
        '<div class="ov-card ov-sheet">' +
          '<div class="sheet-head">' +
            '<div><div class="ov-kicker ov-kicker-cyan">GUIDE</div><h2 class="sheet-title">作战指南</h2></div>' +
            '<button type="button" class="btn btn-primary btn-sm" data-action="close-help">知道了</button>' +
          '</div>' +
          '<div class="sheet-section">' +
            '<h3>任务目标</h3>' +
            '<p>消灭每关的全部敌方坦克即可过关。基地被摧毁或生命耗尽即告失败——别让炮弹落到基地上。每关通关还有额外奖励分。</p>' +
          '</div>' +
          '<div class="sheet-section">' +
            '<h3>地形要点</h3>' +
            '<ul class="terrain-list">' +
              '<li><i class="terrain-dot" style="--c:#b8582c"></i><span><b>砖墙</b>：可被炮弹击毁</span></li>' +
              '<li><i class="terrain-dot" style="--c:#b9c6d8"></i><span><b>钢板</b>：只有满级火力才能击穿</span></li>' +
              '<li><i class="terrain-dot" style="--c:#2b8bd0"></i><span><b>河流</b>：坦克无法通过，炮弹可越过</span></li>' +
              '<li><i class="terrain-dot" style="--c:#2f9457"></i><span><b>树林</b>：可穿行并隐藏坦克</span></li>' +
              '<li><i class="terrain-dot" style="--c:#9bd7f2"></i><span><b>冰面</b>：松开方向键后仍会滑行</span></li>' +
            '</ul>' +
          '</div>' +
          '<div class="sheet-section">' +
            '<h3>操作方式</h3>' +
            '<p><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 或方向键移动，<kbd>空格</kbd> / <kbd>J</kbd> 开火，<kbd>P</kbd> / <kbd>Esc</kbd> 暂停，<kbd>M</kbd> 静音。触屏设备可使用画面下方的方向键与开火键。</p>' +
          '</div>' +
          '<div class="sheet-section">' +
            '<h3>敌军与道具</h3>' +
            '<p>重甲坦克需要多次命中，颜色会随耐久变化。击毁带有<b class="gold">金色光环</b>的坦克会掉落道具：火力升级、能量护盾、时间冻结、基地钢化、全屏爆破或备用坦克。</p>' +
          '</div>' +
        '</div>';
    }
  };

  function showOverlay(mode) {
    G.overlayMode = mode;
    overlay.classList.remove('hidden');
    overlay.innerHTML = OVERLAYS[mode]();
    overlay.scrollTop = 0;
  }

  function hideOverlay() {
    G.overlayMode = null;
    overlay.classList.add('hidden');
    overlay.innerHTML = '';
  }

  function showGameOverOverlay() {
    const first = !G.overShown;
    G.overShown = true;
    showOverlay('gameover');
    if (first) sound.gameOver();
  }

  function showVictoryOverlay() {
    const first = !G.overShown;
    G.overShown = true;
    showOverlay('victory');
    if (first) sound.victory();
  }

  function bindOverlay() {
    overlay.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      sound.unlock();
      const action = btn.dataset.action;
      if (action === 'start' || action === 'restart') {
        sound.click();
        startGame();
      } else if (action === 'resume') {
        resumeGame();
      } else if (action === 'menu') {
        goMenu();
      } else if (action === 'close-help') {
        closeHelp();
      }
    });

    els.btnSound.addEventListener('click', function () {
      toggleMute();
      els.btnSound.blur();
    });
    els.btnHelp.addEventListener('click', function () {
      openHelp();
      els.btnHelp.blur();
    });
    els.btnPause.addEventListener('click', function () {
      sound.unlock();
      if (!G.helpOpen && G.state === 'playing') {
        if (G.paused) resumeGame(); else pauseGame();
      }
      els.btnPause.blur();
    });
  }

  /* ======================================================================
   * 13. HUD 更新
   * ==================================================================== */

  const PIP_SVG = '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="1" y="1.4" width="2.5" height="9.2" rx="1"/><rect x="8.5" y="1.4" width="2.5" height="9.2" rx="1"/><rect x="3" y="3.1" width="6" height="6.9" rx="1.7"/><rect x="5.05" y="0.5" width="1.9" height="2.8" rx="0.9"/></svg>';
  const hudCache = { score: '', high: '', level: '', lives: '', gun: '', enemyNum: '', pips: '', buffs: '' };

  function updateHud() {
    const L = window.TANK_LEVELS[G.levelIndex];

    const scoreStr = fmtScore(G.score);
    if (hudCache.score !== scoreStr) {
      hudCache.score = scoreStr;
      els.score.textContent = scoreStr;
    }

    const highStr = fmtScore(G.high);
    if (hudCache.high !== highStr) {
      hudCache.high = highStr;
      els.high.textContent = highStr;
    }

    const levelStr = '第 ' + (G.levelIndex + 1) + ' 关 · ' + L.name;
    if (hudCache.level !== levelStr) {
      hudCache.level = levelStr;
      els.level.textContent = levelStr;
    }

    const livesKey = String(G.lives);
    if (hudCache.lives !== livesKey) {
      hudCache.lives = livesKey;
      let html = '';
      const n = Math.min(9, Math.max(0, G.lives));
      for (let i = 0; i < n; i++) html += '<span class="life-icon">' + PIP_SVG + '</span>';
      if (!n) html = '<span class="buff-empty">无</span>';
      els.lives.innerHTML = html;
    }

    const gunKey = String(G.fireLevel);
    if (hudCache.gun !== gunKey) {
      hudCache.gun = gunKey;
      let html = '';
      for (let i = 1; i <= 3; i++) html += '<i class="' + (G.fireLevel >= i ? 'on' : '') + '"></i>';
      html += '<b>Lv.' + G.fireLevel + '</b>';
      els.gun.innerHTML = html;
    }

    let remaining;
    if (G.state === 'menu') remaining = L.count;
    else {
      remaining = G.queue.length;
      for (let i = 0; i < G.enemies.length; i++) if (!G.enemies[i].dead) remaining++;
    }
    const numStr = String(remaining);
    if (hudCache.enemyNum !== numStr) {
      hudCache.enemyNum = numStr;
      els.enemyNum.textContent = numStr;
    }

    const pipsKey = G.levelIndex + ':' + L.count + ':' + remaining;
    if (hudCache.pips !== pipsKey) {
      hudCache.pips = pipsKey;
      let html = '';
      for (let i = 0; i < L.count; i++) {
        html += '<span class="pip' + (i < remaining ? '' : ' gone') + '">' + PIP_SVG + '</span>';
      }
      els.enemyPips.innerHTML = html;
    }

    const showPause = G.state === 'playing';
    if (els.btnPause.hidden === showPause) els.btnPause.hidden = !showPause;
    const pauseLabel = G.paused ? '继续' : '暂停';
    if (els.pauseLabel.textContent !== pauseLabel) els.pauseLabel.textContent = pauseLabel;

    updateBuffs();
  }

  function updateBuffs() {
    const items = [];
    const p = G.player;
    const active = G.state === 'playing' || G.state === 'levelclear';
    if (active) {
      if (p && p.alive && p.spawning <= 0 && p.shield > 0) items.push({ label: '能量护盾', sec: p.shield, max: 8, color: '#22d3ee' });
      if (G.freezeTimer > 0) items.push({ label: '时间冻结', sec: G.freezeTimer, max: 6, color: '#c084fc' });
      if (G.shovelActive) items.push({ label: '基地钢化', sec: G.shovelTimer, max: 15, color: '#fb923c' });
    }

    let html = '';
    let key = '';
    if (!items.length) {
      key = 'empty';
      html = '<span class="buff-empty">暂无生效道具</span>';
    } else {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const sec = Math.max(0, it.sec);
        const pct = Math.round(clamp(sec / it.max, 0, 1) * 100 / 2) * 2;
        key += it.label + Math.round(sec * 10) + '|';
        html += '<div class="buff-chip" style="--c:' + it.color + '">' +
          '<div class="buff-top"><i class="buff-dot"></i><span class="buff-name">' + it.label + '</span><span class="buff-time">' + sec.toFixed(1) + 's</span></div>' +
          '<div class="buff-bar"><i style="width:' + pct + '%"></i></div>' +
          '</div>';
      }
    }
    if (hudCache.buffs !== key) {
      hudCache.buffs = key;
      els.buffs.innerHTML = html;
    }
  }

  /* ======================================================================
   * 14. 主循环
   * ==================================================================== */

  function updateMeta(dt) {
    G.animTime += dt;

    if (G.shake > 0) {
      G.shake -= dt;
      if (G.shake <= 0) {
        G.shake = 0;
        G.shakeDur = 0;
        G.shakeMag = 0;
      }
    }

    if (G.paused || G.helpOpen) return;

    if (G.state !== 'menu') updateEffects(dt);

    if (G.state === 'intro') {
      G.introTimer -= dt;
      if (G.introTimer <= 0) {
        G.introTimer = 0;
        G.state = 'playing';
        acc = 0;
      }
    } else if (G.state === 'levelclear') {
      G.clearTimer -= dt;
      if (G.clearTimer <= 0) {
        G.clearTimer = 0;
        nextLevel();
      }
    } else if (G.state === 'gameover' && !G.overShown) {
      G.overTimer -= dt;
      if (G.overTimer <= 0) {
        G.overTimer = 0;
        showGameOverOverlay();
      }
    } else if (G.state === 'victory' && !G.overShown) {
      G.overTimer -= dt;
      if (G.overTimer <= 0) {
        G.overTimer = 0;
        showVictoryOverlay();
      }
    }
  }

  function frame(now) {
    let dt = (now - lastTime) / 1000;
    lastTime = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.1) dt = 0.1;

    updateMeta(dt);

    if (G.state === 'playing' && !G.paused && !G.helpOpen) {
      acc += dt;
      if (acc > 0.12) acc = 0.12;
      let guard = 0;
      while (acc >= STEP && guard++ < 24) {
        update(STEP);
        acc -= STEP;
        if (G.state !== 'playing') { acc = 0; break; }
      }
    } else if (G.state !== 'playing') {
      acc = 0;
    }

    updateHud();
    render();
    window.requestAnimationFrame(frame);
  }

  /* ======================================================================
   * 15. 初始化
   * ==================================================================== */

  function init() {
    fitCanvas();
    if (window.ResizeObserver) {
      new ResizeObserver(function () { fitCanvas(); }).observe(shell);
    }
    window.addEventListener('resize', fitCanvas);

    bindInputs();
    bindTouch();
    bindOverlay();
    updateSoundUI();

    loadLevel(0);
    G.state = 'menu';
    showOverlay('menu');
    updateHud();

    // 供自动化测试与调试使用
    window.TankGame = {
      get state() { return G; },
      start: startGame,
      pause: pauseGame,
      resume: resumeGame,
      menu: goMenu,
      jumpTo: function (index) {
        if (!Number.isInteger(index) || index < 0 || index >= window.TANK_LEVELS.length) return;
        G.paused = false;
        G.helpOpen = false;
        loadLevel(index);
        G.state = 'intro';
        G.introTimer = 1.7;
        acc = 0;
        hideOverlay();
        clearInputs();
        updateHud();
      },
      levels: window.TANK_LEVELS
    };

    lastTime = window.performance.now();
    window.requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

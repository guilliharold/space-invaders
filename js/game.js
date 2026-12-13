// game.js — sprites, bunkers, game state, input, gameplay, drawing and the main loop.
// Loaded last, after config.js, audio.js and menu.js.

// ================= Sprites (pre-rendered with neon glow) =================
const FRAMES = [
  ["00100000100","00010001000","00111111100","01101110110","11111111111","10111111101","10100000101","00011011000"],
  ["00100000100","10010001001","10111111101","11101110111","11111111111","01111111110","00100000100","01000000010"],
];
const PIXEL = 2, PAD = 8;
let spriteCache = [];

function buildSprites() {
  spriteCache = T.rows.map(col => FRAMES.map(f => {
    const c = document.createElement("canvas");
    c.width = 11 * PIXEL + PAD * 2;
    c.height = 8 * PIXEL + PAD * 2;
    const g = c.getContext("2d");
    g.shadowColor = col; g.shadowBlur = 8; g.fillStyle = col;
    f.forEach((line, y) => [...line].forEach((px, x) => {
      if (px === "1") g.fillRect(PAD + x * PIXEL, PAD + y * PIXEL, PIXEL, PIXEL);
    }));
    return c;
  }));
}

function applyTheme() {
  T = THEMES[settings.theme];
  const r = document.documentElement.style;
  r.setProperty("--main", T.main);
  r.setProperty("--page", T.page);
  r.setProperty("--canvas", T.canvas);
  stage.classList.toggle("crt", settings.crt);
  buildSprites();
}

// ================= Bunkers (destructible shields) =================
const CELL = 4;
const SH_ROWS = [
  "00111111100",
  "01111111110",
  "11111111111",
  "11111111111",
  "11111111111",
  "11111111111",
  "11110001111",
  "11100000111",
];
const SH_COLS = SH_ROWS[0].length, SH_W = SH_COLS * CELL, SH_H = SH_ROWS.length * CELL, SH_Y = H - 125;
let shields = [];

function buildShields() {
  shields = [0, 1, 2, 3].map(i => ({
    x: Math.round((W * (i + 0.5)) / 4 - SH_W / 2),
    y: SH_Y,
    cells: SH_ROWS.map(r => [...r].map(c => c === "1")),
  }));
}

function damageShield(s, c, r) {
  const cx = s.x + (c + 0.5) * CELL, cy = s.y + (r + 0.5) * CELL;
  for (let rr = 0; rr < SH_ROWS.length; rr++)
    for (let cc = 0; cc < SH_COLS; cc++) {
      if (!s.cells[rr][cc]) continue;
      const d = Math.hypot(s.x + (cc + 0.5) * CELL - cx, s.y + (rr + 0.5) * CELL - cy);
      if (d < 5 + Math.random() * 5) s.cells[rr][cc] = false;
    }
  explode(cx, cy, T.main, 5, 1.5);
  sfx("bunker");
}

// Returns true if the bullet hit a bunker cell (and chips the bunker)
function shieldCollide(b, goingUp) {
  for (const s of shields) {
    if (b.x + b.w <= s.x || b.x >= s.x + SH_W || b.y + b.h <= s.y || b.y >= s.y + SH_H) continue;
    const c0 = Math.max(0, Math.floor((b.x - s.x) / CELL)), c1 = Math.min(SH_COLS - 1, Math.floor((b.x + b.w - 1 - s.x) / CELL));
    const r0 = Math.max(0, Math.floor((b.y - s.y) / CELL)), r1 = Math.min(SH_ROWS.length - 1, Math.floor((b.y + b.h - 1 - s.y) / CELL));
    for (let ri = 0; ri <= r1 - r0; ri++) {
      const r = goingUp ? r1 - ri : r0 + ri;           // first cell the bullet reaches
      for (let c = c0; c <= c1; c++) if (s.cells[r][c]) { damageShield(s, c, r); return true; }
    }
  }
  return false;
}

// Aliens that march into the bunkers simply erase what they touch
function crushShields() {
  for (const s of shields)
    for (const a of aliens) {
      if (a.x + a.w <= s.x || a.x >= s.x + SH_W || a.y + a.h <= s.y || a.y >= s.y + SH_H) continue;
      const c0 = Math.max(0, Math.floor((a.x - s.x) / CELL)), c1 = Math.min(SH_COLS - 1, Math.floor((a.x + a.w - s.x) / CELL));
      const r0 = Math.max(0, Math.floor((a.y - s.y) / CELL)), r1 = Math.min(SH_ROWS.length - 1, Math.floor((a.y + a.h - s.y) / CELL));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) s.cells[r][c] = false;
    }
}

// ================= Game state =================
const keys = {};
const stars = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: 0.2 + Math.random() * 1.2 }));
let player, bullets, enemyBullets, aliens, boss, ufo, pickups, particles, texts, powers, perks;
let dir, stepTimer, frame, score, lives, wave, state, paused;
let lastShot, invulnerable, shake, flash, clearTimer, bannerTime, bannerText, newBest = false;
let combo = 0, comboTimer = 0, maxCombo = 0, ufoTimer = 0, ufoBeep = 0;

function init() {
  perks = { pierce: 0, speed: 0, trigger: 0, magnet: 0, stretch: 0, shieldStart: 0, guard: 0 };
  player = { x: W / 2 - 15, y: H - 40, w: 30, h: 14, speed: 4, shield: false };
  bullets = []; enemyBullets = []; pickups = []; particles = []; texts = [];
  powers = { spread: 0, rapid: 0, slow: 0 };
  score = 0; lives = D().lives; wave = 1; lastShot = 0; invulnerable = 0;
  shake = 0; flash = 0; clearTimer = -1; paused = false; newBest = false; state = "playing";
  combo = 0; comboTimer = 0; maxCombo = 0; ufo = null; ufoTimer = 12000; ufoBeep = 0;
  musicTimer = 0; musicStep = 0; marchIdx = 0;
  startWave();
}

function spawnGrid(startY) {
  aliens = [];
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 9; c++)
      aliens.push({ x: 40 + c * 40, y: startY + r * 32, w: 22, h: 16, row: r });
}

function startWave() {
  // Note: pickups are deliberately NOT cleared here, so power-ups still falling
  // when a wave ends keep dropping into the next one (init() resets them for a new game).
  aliens = []; boss = null; ufo = null; enemyBullets = []; bullets = [];
  dir = 1; stepTimer = 0; frame = 0; clearTimer = -1;
  buildShields();
  player.speed = 4 + perks.speed * 0.6;
  if (perks.shieldStart) player.shield = true;
  if (wave % 5 === 0) {
    const hp = 30 + wave * 5;
    boss = { x: W / 2 - 60, y: 60, w: 120, h: 50, hp, maxHp: hp, dir: 1, t: 0, fireTimer: 0, shots: 0, hitFlash: 0 };
    bannerText = "BOSS WAVE " + wave;
  } else {
    spawnGrid(60 + Math.min(wave - 1, 6) * 12);
    bannerText = "WAVE " + wave;
  }
  bannerTime = 1600;
}

// ================= Input =================
addEventListener("keydown", e => {
  unlockAudio();
  keys[e.code] = true;
  if (["Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
  if (current) { menuKey(e); return; }
  if (state === "playing" && !e.repeat && (e.code === "KeyP" || e.code === "Escape")) pauseGame();
});
addEventListener("keyup", e => (keys[e.code] = false));
addEventListener("pointerdown", unlockAudio);
addEventListener("blur", () => { if (state === "playing" && !paused && !current) pauseGame(); });

// ================= Helpers =================
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

function explode(x, y, color, n = 14, speed = 3) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = (0.4 + Math.random()) * speed;
    const life = 400 + Math.random() * 400;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, color, size: 1 + Math.random() * 2 });
  }
}
function floatText(x, y, text, color) { texts.push({ x, y, text, color, life: 900 }); }

function dropPower(x, y, type) {
  const list = Object.keys(POWERS);
  type = type || list[Math.floor(Math.random() * list.length)];
  pickups.push({ x: x - 12, y, w: 24, h: 16, type });
}

// ---- Combo ----
const mult = () => Math.min(5, 1 + Math.floor(combo / 5));
function addScore(base) { const pts = base * mult(); score += pts; return pts; }
function registerHit() {
  const before = mult();
  combo++; comboTimer = 4000; maxCombo = Math.max(maxCombo, combo);
  if (mult() > before) { floatText(player.x + 15, player.y - 26, "COMBO x" + mult() + "!", T.accent); sfx("combo", mult()); }
}
function comboMiss() {
  if (combo > 0) combo = Math.floor(combo * (0.5 + 0.12 * perks.guard));
}

function killAlien(i, quiet) {
  const a = aliens[i];
  addScore((5 - a.row) * 10);
  registerHit();
  explode(a.x + 11, a.y + 8, T.rows[a.row]);
  shake = Math.max(shake, 2);
  if (!quiet) sfx("kill");
  if (Math.random() < D().drop) dropPower(a.x + a.w / 2, a.y);
  aliens.splice(i, 1);
}

function killBoss() {
  const pts = addScore(300 + wave * 40);
  for (let i = 0; i < 6; i++) explode(boss.x + Math.random() * boss.w, boss.y + Math.random() * boss.h, i % 2 ? T.boss : T.accent, 25, 4);
  shake = 22; flash = 1;
  sfx("bossdie");
  dropPower(boss.x + boss.w / 3, boss.y + boss.h);
  dropPower(boss.x + (boss.w * 2) / 3, boss.y + boss.h);
  floatText(boss.x + boss.w / 2, boss.y, "BOSS DOWN +" + pts, T.accent);
  boss = null;
  enemyBullets = [];
}

function killUfo() {
  const pts = addScore(ufo.pts);
  registerHit();
  explode(ufo.x + 18, ufo.y + 7, T.boss, 22, 3.5);
  floatText(ufo.x + 18, ufo.y + 22, "UFO +" + pts, T.accent);
  dropPower(ufo.x + 18, ufo.y + 14, Math.random() < 0.5 ? undefined : "shield");
  shake = Math.max(shake, 5);
  sfx("ufokill");
  ufo = null;
}

function applyPower(type) {
  const p = POWERS[type];
  floatText(player.x + 15, player.y - 10, p.name, p.color);
  if (type === "shield") { player.shield = true; sfx("pickup"); }
  else if (type === "bomb") {
    flash = 0.8; shake = 14; enemyBullets = [];
    sfx("bomb");
    for (let n = 0; n < 12 && aliens.length; n++) killAlien(Math.floor(Math.random() * aliens.length), true);
    if (boss) { boss.hp -= 8; boss.hitFlash = 150; if (boss.hp <= 0) killBoss(); }
  } else { powers[type] = p.time * (1 + 0.25 * perks.stretch); sfx("pickup"); }
}

function hurt() {
  if (invulnerable > 0) return;
  if (player.shield) {
    player.shield = false; invulnerable = 600; shake = 6;
    explode(player.x + 15, player.y + 7, T.main, 12);
    sfx("shieldbreak");
    return;
  }
  lives--; invulnerable = 1500; shake = 14; combo = 0;
  explode(player.x + 15, player.y + 7, T.main, 30, 4);
  sfx("hurt");
  if (lives <= 0) gameOver();
}

function gameOver() {
  state = "lost";
  sfx("gameover");
  if (score > getBest()) { bests[settings.diff] = score; newBest = true; saveBests(); }
  setTimeout(() => { if (state === "lost" && !current) show("over"); }, 900);  // let the explosion play out
}

// ================= Attract mode (self-playing demo behind the menu) =================
let demoTarget = null, demoRetarget = 0, demoClear = 0;

function demoShooters() {
  const cols = {};
  aliens.forEach(a => { if (!cols[a.x] || a.y > cols[a.x].y) cols[a.x] = a; });
  return Object.values(cols);
}

function demoUpdate(dt, k, now) {
  if (aliens.length) {
    stepTimer += dt;
    if (stepTimer > Math.max(150, aliens.length * 12)) {
      stepTimer = 0; frame = 1 - frame;
      const edge = aliens.some(a => (dir > 0 && a.x + a.w + 8 > W - 10) || (dir < 0 && a.x - 8 < 10));
      if (edge) { aliens.forEach(a => (a.y += 16)); dir *= -1; }
      else aliens.forEach(a => (a.x += 8 * dir));
    }
    if (Math.random() < 0.015 * k) {
      const sh = demoShooters(), s = sh[Math.floor(Math.random() * sh.length)];
      enemyBullets.push({ x: s.x + s.w / 2, y: s.y + s.h, w: 3, h: 10, vx: 0, vy: 4 + Math.min(wave - 1, 8) * 0.15, color: T.enemy });
    }
  }

  demoRetarget -= dt;
  if (!demoTarget || !aliens.includes(demoTarget) || demoRetarget <= 0) {
    const sh = demoShooters();
    demoTarget = sh.length ? sh[Math.floor(Math.random() * sh.length)] : null;
    demoRetarget = 900 + Math.random() * 900;
  }
  const px = player.x + player.w / 2;
  const threat = enemyBullets.find(b => b.y > player.y - 110 && b.y < player.y + 10 && Math.abs(b.x - px) < 26);
  if (threat) {
    player.x += (threat.x < px ? 1 : -1) * 3.2 * k;
  } else if (demoTarget) {
    const dx = demoTarget.x + demoTarget.w / 2 - px;
    player.x += Math.sign(dx) * Math.min(2.8 * k, Math.abs(dx));
    if (Math.abs(dx) < 10 && now - lastShot > 380 && bullets.length < 3) {
      bullets.push({ x: px - 1, y: player.y - 8, w: 3, h: 10, vx: 0 });
      lastShot = now;
    }
  }
  player.x = Math.max(0, Math.min(W - player.w, player.x));

  bullets.forEach(b => (b.y -= 8 * k));
  bullets = bullets.filter(b => b.y > -10);
  for (const b of bullets) {
    const i = aliens.findIndex(a => hit(b, a));
    if (i !== -1) {
      explode(aliens[i].x + 11, aliens[i].y + 8, T.rows[aliens[i].row]);
      aliens.splice(i, 1);
      b.y = -100;
    }
  }
  enemyBullets.forEach(b => (b.y += b.vy * k));
  enemyBullets = enemyBullets.filter(b => b.y < H);
  for (const b of enemyBullets) {
    if (hit(b, player)) { explode(b.x, player.y, T.main, 8, 2); b.y = H + 100; } // the demo ship is untouchable
  }

  const tooLow = aliens.some(a => a.y + a.h > player.y - 70);
  if (!aliens.length) demoClear += dt;
  if (tooLow || demoClear > 900) {
    spawnGrid(60); dir = 1; stepTimer = 0; demoClear = 0; demoTarget = null; enemyBullets = [];
  }
}

// ================= Update =================
function update(dt, now) {
  if (paused) return;
  const k = dt / 16.67;                  // frame-rate independent movement
  const ts = powers.slow > 0 ? 0.45 : 1; // slow-mo factor for enemies

  // Always-on visuals
  stars.forEach(s => { s.y += s.s * k; if (s.y > H) { s.y = 0; s.x = Math.random() * W; } });
  particles.forEach(p => { p.x += p.vx * k; p.y += p.vy * k; p.vy += 0.05 * k; p.life -= dt; });
  particles = particles.filter(p => p.life > 0);
  texts.forEach(t => { t.y -= 0.5 * k; t.life -= dt; });
  texts = texts.filter(t => t.life > 0);
  shake = Math.max(0, shake - 0.6 * k);
  flash = Math.max(0, flash - dt / 400);

  musicUpdate(dt);

  if (state === "menu") { demoUpdate(dt, k, now); return; }
  if (state !== "playing") return;

  // Timers
  for (const key of ["spread", "rapid", "slow"]) powers[key] = Math.max(0, powers[key] - dt);
  invulnerable = Math.max(0, invulnerable - dt);
  bannerTime = Math.max(0, bannerTime - dt);
  if (combo > 0) { comboTimer -= dt; if (comboTimer <= 0) combo = 0; }

  // Player movement & shooting
  if (keys.ArrowLeft || keys.KeyA) player.x -= player.speed * k;
  if (keys.ArrowRight || keys.KeyD) player.x += player.speed * k;
  player.x = Math.max(0, Math.min(W - player.w, player.x));

  const trig = Math.pow(0.9, perks.trigger);
  const cooldown = (powers.rapid > 0 ? 150 : 400) * trig;
  const maxBullets = ((powers.spread > 0 ? 9 : 3) + perks.trigger) * (powers.rapid > 0 ? 2 : 1);
  if (keys.Space && now - lastShot > cooldown && bullets.length < maxBullets) {
    const cx = player.x + player.w / 2 - 1;
    bullets.push({ x: cx, y: player.y - 8, w: 3, h: 10, vx: 0, main: true, pierce: perks.pierce });
    if (powers.spread > 0) {
      bullets.push({ x: cx, y: player.y - 8, w: 3, h: 10, vx: -1.8, pierce: perks.pierce });
      bullets.push({ x: cx, y: player.y - 8, w: 3, h: 10, vx: 1.8, pierce: perks.pierce });
    }
    lastShot = now;
    sfx("shoot");
  }
  bullets.forEach(b => { b.y -= 8 * k; b.x += b.vx * k; });
  const kept = [];
  for (const b of bullets) {
    if (b.y > -10 && b.x > -5 && b.x < W + 5) kept.push(b);
    else if (b.main && b.y > -50 && b.y <= -10) comboMiss();   // main shot left the screen without hitting anything
  }
  bullets = kept;

  // Pickups (the magnet perk pulls them in)
  pickups.forEach(p => {
    p.y += 1.6 * k;
    if (perks.magnet && p.type !== "bomb") {   // bombs are never pulled in; you have to go to them
      const dx = player.x + 15 - (p.x + 12), dy = player.y + 7 - (p.y + 8), d = Math.hypot(dx, dy);
      if (d < 60 + perks.magnet * 30 && d > 1) { p.x += (dx / d) * 3 * k; p.y += (dy / d) * 3 * k; }
    }
  });
  for (const p of pickups) if (hit(p, player)) { applyPower(p.type); p.y = H + 100; }
  pickups = pickups.filter(p => p.y < H);

  // Enemies only act once the wave banner is gone
  if (bannerTime <= 0) {
    // --- Aliens ---
    if (aliens.length) {
      const interval = Math.max(60, aliens.length * 14) * Math.max(0.35, 1 - (wave - 1) * 0.08) * D().speed;
      stepTimer += dt * ts;
      if (stepTimer > interval) {
        stepTimer = 0; frame = 1 - frame;
        const edge = aliens.some(a => (dir > 0 && a.x + a.w + 8 > W - 10) || (dir < 0 && a.x - 8 < 10));
        if (edge) { aliens.forEach(a => (a.y += 16)); dir *= -1; }
        else aliens.forEach(a => (a.x += 8 * dir));
        marchIdx = (marchIdx + 1) % 4;
        sfx("march", [110, 98, 87, 82][marchIdx]);
        if (aliens.some(a => a.y + a.h > SH_Y)) crushShields();
      }
      if (Math.random() < (0.02 + Math.min(wave, 15) * 0.004) * D().fire * k * ts) {
        const cols = {};
        aliens.forEach(a => { if (!cols[a.x] || a.y > cols[a.x].y) cols[a.x] = a; });
        const shooters = Object.values(cols);
        const s = shooters[Math.floor(Math.random() * shooters.length)];
        enemyBullets.push({ x: s.x + s.w / 2, y: s.y + s.h, w: 3, h: 10, vx: 0, vy: 4, color: T.enemy });
      }
    }

    // --- UFO bonus ship ---
    if (!boss) {
      if (!ufo) {
        ufoTimer -= dt;
        if (ufoTimer <= 0) {
          const d = Math.random() < 0.5 ? 1 : -1;
          ufo = { x: d > 0 ? -40 : W + 4, y: 44, w: 36, h: 14, dir: d, pts: [50, 100, 150, 300][Math.floor(Math.random() * 4)] };
          ufoTimer = 16000 + Math.random() * 12000;
        }
      } else {
        ufo.x += ufo.dir * 2.2 * k * ts;
        ufoBeep -= dt;
        if (ufoBeep <= 0) { ufoBeep = 110; sfx("ufo", Math.floor(now / 110) % 2); }
        if (ufo.x < -50 || ufo.x > W + 50) ufo = null;
      }
    }

    // --- Boss ---
    if (boss) {
      boss.t += dt * ts;
      boss.x += boss.dir * (1.5 + wave * 0.1) * k * ts;
      if (boss.x < 10) { boss.x = 10; boss.dir = 1; }
      if (boss.x + boss.w > W - 10) { boss.x = W - 10 - boss.w; boss.dir = -1; }
      boss.y = 60 + Math.sin(boss.t / 600) * 15;
      boss.hitFlash = Math.max(0, boss.hitFlash - dt);
      boss.fireTimer += dt * ts;
      if (boss.fireTimer > Math.max(400, 1200 - wave * 35) / D().fire) {
        boss.fireTimer = 0; boss.shots++;
        const cx = boss.x + boss.w / 2, cy = boss.y + boss.h;
        if (boss.shots % 2) {
          for (let i = -2; i <= 2; i++)
            enemyBullets.push({ x: cx, y: cy, w: 4, h: 10, vx: i * 1.1, vy: 3.2, color: T.enemy });
        } else {
          const dx = player.x + 15 - cx, dy = player.y - cy, len = Math.hypot(dx, dy);
          enemyBullets.push({ x: cx, y: cy, w: 5, h: 10, vx: (dx / len) * 4, vy: (dy / len) * 4, color: T.accent });
        }
      }
    }

    // Enemy bullets (bunkers soak them up first)
    enemyBullets.forEach(b => { b.x += b.vx * k * ts; b.y += b.vy * k * ts; });
    enemyBullets = enemyBullets.filter(b => b.y < H && b.x > -10 && b.x < W + 10);
    for (const b of enemyBullets) {
      if (shieldCollide(b, false)) { b.y = H + 100; continue; }
      if (hit(b, player)) { b.y = H + 100; hurt(); }
    }

    // Player bullets vs bunkers, UFO, aliens, boss
    for (const b of bullets) {
      if (b.y < -50) continue;
      if (shieldCollide(b, true)) { b.y = -100; continue; }
      if (ufo && hit(b, ufo)) { killUfo(); b.y = -100; continue; }
      const idx = aliens.findIndex(a => hit(b, a));
      if (idx !== -1) {
        killAlien(idx);
        if (b.pierce > 0) b.pierce--; else b.y = -100;
        continue;
      }
      if (boss && hit(b, boss)) {
        boss.hp--; boss.hitFlash = 80;
        addScore(5); registerHit();
        explode(b.x, b.y, T.accent, 4, 2);
        sfx("bosshit");
        b.y = -100;
        shake = Math.max(shake, 3);
        if (boss.hp <= 0) killBoss();
      }
    }

    // Lose if aliens reach the player
    if (aliens.some(a => a.y + a.h >= player.y)) { explode(player.x + 15, player.y, T.main, 40, 5); shake = 20; gameOver(); }

    // Wave cleared? -> upgrade screen
    if (state === "playing" && !boss && !aliens.length) {
      if (clearTimer < 0) clearTimer = 900;
      clearTimer -= dt;
      if (clearTimer <= 0) openUpgrades();
    }
  }
}

// ================= Draw =================
function glow(color, blur = 10) { ctx.shadowColor = color; ctx.shadowBlur = blur; }
function noGlow() { ctx.shadowBlur = 0; }

function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

  // Starfield
  stars.forEach(s => {
    ctx.fillStyle = `rgba(${T.star},${0.25 + s.s * 0.3})`;
    ctx.fillRect(s.x, s.y, s.s > 0.9 ? 2 : 1, s.s > 0.9 ? 2 : 1);
  });

  // Bunkers
  if (state !== "menu") {
    ctx.fillStyle = T.main; ctx.globalAlpha = 0.9;
    shields.forEach(s => s.cells.forEach((row, r) => row.forEach((on, c) => {
      if (on) ctx.fillRect(s.x + c * CELL, s.y + r * CELL, CELL - 1, CELL - 1);
    })));
    ctx.globalAlpha = 1;
  }

  // Aliens
  aliens.forEach(a => ctx.drawImage(spriteCache[a.row][frame], a.x - PAD, a.y - PAD));

  // UFO
  if (ufo) {
    glow(T.boss, 12); ctx.fillStyle = T.boss;
    ctx.fillRect(ufo.x + 12, ufo.y, 12, 3);
    ctx.fillRect(ufo.x + 6, ufo.y + 3, 24, 4);
    ctx.fillRect(ufo.x, ufo.y + 7, 36, 4);
    ctx.fillRect(ufo.x + 8, ufo.y + 11, 4, 3);
    ctx.fillRect(ufo.x + 24, ufo.y + 11, 4, 3);
    noGlow();
    ctx.fillStyle = "#000";
    [6, 16, 27].forEach(dx => ctx.fillRect(ufo.x + dx, ufo.y + 8, 3, 2));
  }

  // Boss
  if (boss) {
    const c = boss.hitFlash > 0 ? "#ffffff" : T.boss;
    glow(c, 16); ctx.fillStyle = c;
    ctx.fillRect(boss.x + 10, boss.y + 10, boss.w - 20, boss.h - 20);
    ctx.fillRect(boss.x, boss.y + 20, boss.w, 14);
    ctx.fillRect(boss.x + 20, boss.y, 16, 14);
    ctx.fillRect(boss.x + boss.w - 36, boss.y, 16, 14);
    ctx.fillRect(boss.x + 20, boss.y + boss.h - 8, 12, 8);
    ctx.fillRect(boss.x + boss.w - 32, boss.y + boss.h - 8, 12, 8);
    noGlow();
    ctx.fillStyle = "#000";
    ctx.fillRect(boss.x + 35, boss.y + 20, 14, 8);
    ctx.fillRect(boss.x + boss.w - 49, boss.y + 20, 14, 8);
  }

  // Pickups
  pickups.forEach(p => {
    const def = POWERS[p.type];
    glow(def.color, 12);
    ctx.strokeStyle = def.color; ctx.lineWidth = 2;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
    noGlow();
    ctx.fillStyle = def.color; ctx.font = "bold 12px 'Courier New', monospace"; ctx.textAlign = "center";
    ctx.fillText(def.label, p.x + p.w / 2, p.y + 12);
  });

  // Bullets
  glow("#ffffff", 8); ctx.fillStyle = "#fff";
  bullets.forEach(b => ctx.fillRect(b.x, b.y, b.w, b.h));
  enemyBullets.forEach(b => { glow(b.color, 8); ctx.fillStyle = b.color; ctx.fillRect(b.x, b.y, b.w, b.h); });
  noGlow();

  // Particles
  particles.forEach(p => {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  });
  ctx.globalAlpha = 1;

  // Player ship (blinks while invulnerable)
  const shipVisible = state === "playing" || state === "menu" || state === "upgrade";
  if (shipVisible && (invulnerable === 0 || Math.floor(invulnerable / 100) % 2)) {
    glow(T.main, 12); ctx.fillStyle = T.main;
    ctx.fillRect(player.x, player.y + 6, player.w, 8);
    ctx.fillRect(player.x + 12, player.y + 2, 6, 6);
    ctx.fillRect(player.x + 14, player.y - 2, 2, 4);
    noGlow();
  }
  if ((state === "playing" || state === "upgrade") && player.shield) {
    glow(T.main, 14); ctx.strokeStyle = T.main; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(player.x + 15, player.y + 8, 22, 0, Math.PI * 2); ctx.stroke();
    noGlow();
  }

  // Floating text
  ctx.font = "bold 14px 'Courier New', monospace"; ctx.textAlign = "center";
  texts.forEach(t => { ctx.globalAlpha = Math.min(1, t.life / 400); ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y); });
  ctx.globalAlpha = 1;

  ctx.restore();

  // ---- HUD (not shaken, hidden on the main menu) ----
  if (state !== "menu") {
    ctx.font = "16px 'Courier New', monospace";
    ctx.fillStyle = T.main;
    ctx.textAlign = "left";   ctx.fillText("SCORE " + score, 12, 24);
    ctx.textAlign = "center"; ctx.fillText("WAVE " + wave + "  BEST " + Math.max(getBest(), score), W / 2, 24);
    ctx.textAlign = "right";  ctx.fillText("LIVES " + "♥".repeat(Math.max(0, lives)), W - 12, 24);

    if (boss) {
      ctx.strokeStyle = T.boss; ctx.lineWidth = 1;
      ctx.strokeRect(20, 34, W - 40, 8);
      ctx.fillStyle = T.boss;
      ctx.fillRect(21, 35, (W - 42) * Math.max(0, boss.hp / boss.maxHp), 6);
    }

    // Active power-ups (bottom left)
    ctx.font = "12px 'Courier New', monospace"; ctx.textAlign = "left";
    let px = 12;
    const active = [];
    for (const key of ["spread", "rapid", "slow"]) if (powers[key] > 0) active.push([POWERS[key].name + " " + (powers[key] / 1000).toFixed(1), POWERS[key].color]);
    if (player.shield) active.push(["SHIELD", POWERS.shield.color]);
    active.forEach(([text, color]) => { ctx.fillStyle = color; ctx.fillText(text, px, H - 10); px += ctx.measureText(text).width + 16; });

    // Combo (bottom right)
    if (combo >= 2 && state === "playing") {
      ctx.textAlign = "right"; ctx.fillStyle = T.accent;
      ctx.font = "bold 13px 'Courier New', monospace";
      ctx.fillText("COMBO " + combo + "  x" + mult(), W - 12, H - 12);
      ctx.fillRect(W - 12 - 90 * Math.max(0, comboTimer / 4000), H - 7, 90 * Math.max(0, comboTimer / 4000), 2);
    }

    // Wave banner
    if (bannerTime > 0 && state === "playing") {
      ctx.globalAlpha = Math.min(1, bannerTime / 400);
      const bc = boss ? T.boss : T.main;
      glow(bc, 16); ctx.fillStyle = bc;
      ctx.font = "34px 'Courier New', monospace"; ctx.textAlign = "center";
      ctx.fillText(bannerText, W / 2, H / 2);
      noGlow(); ctx.globalAlpha = 1;
    }
  }

  // Flash overlay
  if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.6})`; ctx.fillRect(0, 0, W, H); }
}

// ================= Loop =================
let prev = performance.now();
function loop(now) {
  const dt = Math.min(now - prev, 50);
  prev = now;
  update(dt, now);
  draw();
  requestAnimationFrame(loop);
}

applyTheme();
init();
state = "menu";
show("main");
requestAnimationFrame(loop);

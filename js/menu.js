// menu.js — DOM overlay menus: main, settings, how to play, pause, upgrades, game over.

// ================= Menu system (DOM overlay) =================
let current = null, sel = 0;

function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
const cycle = (key, len, d) => { settings[key] = (settings[key] + d + len) % len; saveSettings(); };
const toggle = key => { settings[key] = !settings[key]; saveSettings(); sfx("select"); };

function startGame() { hide(); init(); sfx("wave"); }
function toMenu() { init(); state = "menu"; demoTarget = null; demoClear = 0; show("main"); }
function pauseGame() { paused = true; show("pause"); }
function resumeGame() { paused = false; hide(); }

function howToBody() {
  const p = el("div", undefined, "panel");
  const row = (k, v) => { const r = el("div", undefined, "row"); r.append(el("span", k, "key"), el("span", v)); p.append(r); };
  p.append(el("h3", "CONTROLS"));
  row("← → / A D", "Move");
  row("Space", "Shoot (hold to keep firing)");
  row("P / Esc", "Pause");
  p.append(el("h3", "POWER-UPS"));
  Object.values(POWERS).forEach(pw => {
    const r = el("div", undefined, "row");
    const chip = el("span", pw.label, "chip");
    chip.style.color = pw.color;
    r.append(chip, el("span", pw.name + " – " + pw.desc));
    p.append(r);
  });
  p.append(el("h3", "BONUSES"));
  row("COMBO", "Chain hits up to x5. A miss costs half.");
  row("BUNKERS", "They crumble from both sides.");
  row("UFO", "Shoot it for points + a power-up.");
  row("UPGRADES", "Pick one after every wave.");
  return p;
}

const screens = {
  main: {
    title: "SPACE INVADERS '26",
    sub: () => "HIGH SCORE (" + D().name + "): " + getBest(),
    items: [
      { label: "PLAY", action: startGame },
      { label: "DIFFICULTY", value: () => D().name, change: d => cycle("diff", DIFFS.length, d) },
      { label: "SETTINGS", action: () => show("settings") },
      { label: "HOW TO PLAY", action: () => show("howto") },
    ],
    hint: "↑ ↓ select · ← → change · Enter confirm",
  },
  settings: {
    title: "SETTINGS",
    items: [
      { label: "THEME", value: () => T.name, change: d => { cycle("theme", THEMES.length, d); applyTheme(); } },
      { label: "CRT EFFECT", value: () => (settings.crt ? "On" : "Off"), change: () => { settings.crt = !settings.crt; saveSettings(); applyTheme(); } },
      { label: "SOUND", value: () => (settings.sound ? "On" : "Off"), change: () => toggle("sound") },
      { label: "MUSIC", value: () => (settings.music ? "On" : "Off"), change: () => toggle("music") },
      { label: "BACK", action: () => show("main", 2) },
    ],
    hint: "← → change · Esc back",
    back: () => show("main", 2),
  },
  howto: { title: "HOW TO PLAY", body: howToBody, items: [{ label: "BACK", action: () => show("main", 3) }], back: () => show("main", 3) },
  pause: {
    title: "PAUSED",
    items: [
      { label: "RESUME", action: resumeGame },
      { label: "RESTART", action: startGame },
      { label: "MAIN MENU", action: toMenu },
    ],
    back: resumeGame,
  },
  upgrade: {
    title: "WAVE CLEARED",
    sub: () => "Choose an upgrade  (click, or press 1 · 2 · 3)",
    items: [],
  },
  over: {
    title: "GAME OVER",
    sub: () => "Score " + score + "  ·  Wave " + wave + (newBest ? "  ·  NEW BEST!" : "") + "\nBest combo " + maxCombo + "  ·  High score (" + D().name + "): " + getBest(),
    items: [
      { label: "PLAY AGAIN", action: startGame },
      { label: "MAIN MENU", action: toMenu },
    ],
    back: toMenu,
  },
};

// ---- Between-wave upgrades ----
function openUpgrades() {
  state = "upgrade";
  const pool = PERKS.filter(p => (p.id === "life" ? lives < MAX_LIVES : perks[p.id] < p.max));
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  screens.upgrade.items = pool.slice(0, 3).map((p, n) => {
    const lvl = p.id === "life" ? 0 : perks[p.id];
    return {
      label: (n + 1) + ". " + p.name,
      desc: p.desc(lvl),
      tag: p.id === "life" ? "Lives " + lives + " → " + (lives + 1) : "Lv " + lvl + " → " + (lvl + 1),
      action: () => pickPerk(p),
    };
  });
  sfx("perk");
  show("upgrade");
}

function pickPerk(p) {
  if (p.id === "life") lives = Math.min(MAX_LIVES, lives + 1);
  else perks[p.id]++;
  wave++;
  state = "playing";
  startWave();
  hide();
  sfx("wave");
}

function show(name, index = 0) { current = name; sel = index; render(); }
function hide() { current = null; overlay.className = "overlay hidden"; overlay.replaceChildren(); }

let itemEls = [];
function updateSel() { itemEls.forEach((li, i) => li.classList.toggle("sel", i === sel)); }

function render() {
  if (!current) return;
  const s = screens[current];
  overlay.className = "overlay " + current;
  overlay.replaceChildren();
  overlay.append(el("h2", s.title));
  if (s.sub) overlay.append(el("p", typeof s.sub === "function" ? s.sub() : s.sub, "sub"));
  if (s.body) overlay.append(s.body());

  const ul = document.createElement("ul");
  itemEls = [];
  s.items.forEach((it, i) => {
    const li = el("li", undefined, i === sel ? "sel" : "");
    const nameEl = el("span", undefined, "name");
    nameEl.append(document.createTextNode(it.label));
    if (it.desc) nameEl.append(el("small", it.desc, "desc"));
    li.append(nameEl);
    if (it.tag) li.append(el("span", it.tag, "tag"));
    if (it.value) {
      const v = el("span", undefined, "val");
      const mk = (txt, d) => {
        const b = el("button", txt, "arrow");
        b.type = "button"; b.tabIndex = -1;
        b.onmousedown = ev => ev.preventDefault();   // don't steal keyboard focus
        b.onclick = ev => { ev.stopPropagation(); sel = i; sfx("move"); it.change(d); render(); };
        return b;
      };
      v.append(mk("◀", -1), el("span", it.value()), mk("▶", 1));
      li.append(v);
    }
    li.onmouseenter = () => { if (sel !== i) { sel = i; updateSel(); } };
    li.onclick = () => {
      sel = i; unlockAudio(); sfx("select");
      if (it.action) it.action();
      else if (it.change) { it.change(1); render(); }
    };
    ul.append(li);
    itemEls.push(li);
  });
  overlay.append(ul);
  if (s.hint) overlay.append(el("p", s.hint, "hint"));
}

function menuKey(e) {
  const s = screens[current], items = s.items, it = items[sel];
  if (current === "upgrade" && /^Digit[1-3]$/.test(e.code)) {
    const pick = items[Number(e.code.slice(5)) - 1];
    if (pick && !e.repeat) { sfx("select"); pick.action(); }
    return;
  }
  switch (e.code) {
    case "ArrowUp": case "KeyW": sel = (sel - 1 + items.length) % items.length; updateSel(); sfx("move"); break;
    case "ArrowDown": case "KeyS": sel = (sel + 1) % items.length; updateSel(); sfx("move"); break;
    case "ArrowLeft": case "KeyA": if (it && it.change) { sfx("move"); it.change(-1); render(); } break;
    case "ArrowRight": case "KeyD": if (it && it.change) { sfx("move"); it.change(1); render(); } break;
    case "Enter":
      e.preventDefault();
      if (e.repeat || !it) break;
      sfx("select");
      if (it.action) it.action();
      else if (it.change) { it.change(1); render(); }
      break;
    case "Escape": case "KeyP": if (!e.repeat && s.back) s.back(); break;
  }
}

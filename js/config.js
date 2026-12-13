// config.js — DOM references, themes, difficulty, saved settings, power-ups & perks.
// Loaded first: every other script relies on these globals.

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const stage = document.getElementById("stage");
const overlay = document.getElementById("overlay");
const W = canvas.width, H = canvas.height;

// ================= Settings, themes & difficulty =================
const THEMES = [
  { name: "Classic",   main: "#7CFC9A", rows: ["#ff5c8a", "#ffb84d", "#ffe066", "#7CFC9A", "#5cc8ff"], enemy: "#ff5c8a", boss: "#ff5c8a", accent: "#ffe066", star: "160,200,255", page: "#05060f", canvas: "#000" },
  { name: "Synthwave", main: "#00f0ff", rows: ["#ff2a6d", "#ff6bcb", "#c77dff", "#7a5cff", "#05d9e8"], enemy: "#ff2a6d", boss: "#ff2a6d", accent: "#f9f871", star: "255,160,255", page: "#0d0221", canvas: "#10062b" },
  { name: "Amber CRT", main: "#ffb000", rows: ["#ffe08a", "#ffcc33", "#ffb000", "#ff9d00", "#e68a00"], enemy: "#ffd27a", boss: "#ffcc33", accent: "#fff1c1", star: "255,200,120", page: "#0a0600", canvas: "#050300" },
];
// fire = alien shot rate, speed = alien step interval multiplier (bigger = slower), drop = power-up chance
const DIFFS = [
  { name: "Easy",   lives: 5, fire: 0.6, speed: 1.25, drop: 0.15 },
  { name: "Normal", lives: 3, fire: 1.0, speed: 1.0,  drop: 0.10 },
  { name: "Hard",   lives: 2, fire: 1.5, speed: 0.75, drop: 0.07 },
];

let settings = { diff: 1, theme: 0, crt: true, sound: true, music: true };
try { Object.assign(settings, JSON.parse(localStorage.getItem("invaders-settings") || "{}")); } catch (e) {}
settings.diff = Math.min(Math.max(settings.diff | 0, 0), DIFFS.length - 1);
settings.theme = Math.min(Math.max(settings.theme | 0, 0), THEMES.length - 1);
settings.crt = !!settings.crt;
settings.sound = settings.sound !== false;
settings.music = settings.music !== false;
const saveSettings = () => { try { localStorage.setItem("invaders-settings", JSON.stringify(settings)); } catch (e) {} };

let bests = {};
try {
  bests = JSON.parse(localStorage.getItem("invaders-bests") || "{}");
  const old = Number(localStorage.getItem("invaders-best"));   // from an earlier version
  if (old && !bests[1]) bests[1] = old;
} catch (e) {}
const getBest = () => bests[settings.diff] || 0;
const saveBests = () => { try { localStorage.setItem("invaders-bests", JSON.stringify(bests)); } catch (e) {} };

let T = THEMES[settings.theme];
const D = () => DIFFS[settings.diff];

// ================= Power-ups & upgrades =================
const POWERS = {
  spread: { color: "#5cc8ff", label: "S", name: "SPREAD",  time: 8000, desc: "Three-way shot" },
  rapid:  { color: "#ffe066", label: "R", name: "RAPID",   time: 8000, desc: "Faster fire" },
  shield: { color: "#7CFC9A", label: "O", name: "SHIELD",  desc: "Absorbs one hit" },
  slow:   { color: "#c77dff", label: "T", name: "SLOW-MO", time: 6000, desc: "Slows the enemy" },
  bomb:   { color: "#ff5c8a", label: "B", name: "BOMB",    desc: "Clears bullets, hurts enemies" },
};

const MAX_LIVES = 5;
const PERKS = [
  { id: "life",        name: "EXTRA LIFE",     max: 99, desc: () => "+1 life" },
  { id: "pierce",      name: "PIERCING SHOTS", max: 2,  desc: l => "Shots pass through " + (l + 1) + " alien" + (l ? "s" : "") },
  { id: "speed",       name: "THRUSTERS",      max: 3,  desc: () => "Faster ship" },
  { id: "trigger",     name: "QUICK TRIGGER",  max: 3,  desc: () => "Faster fire, +1 bullet on screen" },
  { id: "magnet",      name: "MAGNET",         max: 3,  desc: () => "Pulls power-ups in from a little further" },
  { id: "stretch",     name: "POWER STRETCH",  max: 3,  desc: () => "Timed power-ups last 25% longer" },
  { id: "shieldStart", name: "AUTO SHIELD",    max: 1,  desc: () => "Start every wave with a shield" },
  { id: "guard",       name: "STEADY AIM",     max: 2,  desc: () => "Misses cost less of your combo" },
];

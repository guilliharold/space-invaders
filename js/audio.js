// audio.js — Web Audio sound effects and the background music sequencer.

// ================= Audio (Web Audio API – no files needed) =================
let AC = null, master, sfxG, musicG;

function audioInit() {
  if (AC) return;
  try {
    const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctor) return;
    AC = new Ctor();
    master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination);
    sfxG = AC.createGain();   sfxG.connect(master);
    musicG = AC.createGain(); musicG.gain.value = 0.7; musicG.connect(master);
  } catch (e) { AC = null; }
}
function unlockAudio() {
  audioInit();
  if (AC && AC.state === "suspended") AC.resume();
}

function tone(freq, dur, type = "square", vol = 0.2, slideTo = 0, delay = 0, dest) {
  if (!AC || !settings.sound) return;
  const t = AC.currentTime + delay;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest || sfxG);
  o.start(t); o.stop(t + dur + 0.03);
}
function noise(dur, vol = 0.2, cutoff = 2000, delay = 0) {
  if (!AC || !settings.sound) return;
  const t = AC.currentTime + delay;
  const len = Math.max(1, Math.floor(AC.sampleRate * dur));
  const buf = AC.createBuffer(1, len, AC.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = AC.createBufferSource(); src.buffer = buf;
  const f = AC.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cutoff;
  const g = AC.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(sfxG);
  src.start(t);
}
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

function sfx(name, a) {
  if (!AC || !settings.sound) return;
  switch (name) {
    case "shoot":  tone(900, 0.09, "square", 0.07, 200); break;
    case "kill":   noise(0.14, 0.16, 2500); tone(260, 0.12, "sawtooth", 0.07, 60); break;
    case "hurt":   noise(0.5, 0.3, 900); tone(180, 0.5, "sawtooth", 0.2, 35); break;
    case "shieldbreak": tone(700, 0.25, "triangle", 0.15, 200); noise(0.2, 0.15, 3000); break;
    case "pickup": [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.09, "triangle", 0.14, 0, i * 0.06)); break;
    case "bomb":   noise(0.7, 0.35, 1500); tone(120, 0.7, "sine", 0.3, 25); break;
    case "bosshit": tone(140, 0.06, "square", 0.09, 90); break;
    case "bossdie": noise(1.3, 0.4, 1200); tone(200, 1.1, "sawtooth", 0.22, 25); [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.15, "triangle", 0.12, 0, 0.5 + i * 0.09)); break;
    case "ufo":    tone(a ? 900 : 600, 0.1, "triangle", 0.06); break;
    case "ufokill": [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.1, "square", 0.1, 0, i * 0.06)); break;
    case "combo":  [523, 659, 784].forEach((f, i) => tone(f * (1 + (a || 1) * 0.12), 0.08, "square", 0.08, 0, i * 0.05)); break;
    case "bunker": noise(0.05, 0.08, 3000); break;
    case "wave":   [220, 262, 330, 440].forEach((f, i) => tone(f, 0.14, "square", 0.1, 0, i * 0.09)); break;
    case "perk":   [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, "triangle", 0.14, 0, i * 0.06)); break;
    case "gameover": [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, "sawtooth", 0.18, 0, i * 0.28)); break;
    case "march":  tone(a, 0.09, "square", 0.09); break;
    case "move":   tone(520, 0.04, "square", 0.05); break;
    case "select": tone(780, 0.09, "square", 0.08, 1200); break;
  }
}

// Background music: a small arpeggio sequencer driven by the game loop
const CHORDS_GAME = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];   // Am F C G
const CHORDS_BOSS = [[57, 60, 64], [58, 62, 65], [57, 60, 64], [52, 56, 59]];   // Am Bb Am E
const ARP = [0, 1, 2, 1, 0, 1, 2, 1];
let musicTimer = 0, musicStep = 0, marchIdx = 0;

function musicUpdate(dt) {
  if (!AC || !settings.music) return;
  if (state !== "menu" && state !== "playing") return;
  const mode = state === "menu" ? "menu" : (boss ? "boss" : "game");
  const beat = mode === "menu" ? 260 : mode === "boss" ? 120 : Math.max(110, 170 - wave * 3);
  musicTimer += dt;
  if (musicTimer < beat) return;
  musicTimer = Math.min(musicTimer - beat, beat);
  const chord = (mode === "boss" ? CHORDS_BOSS : CHORDS_GAME)[Math.floor(musicStep / 8) % 4];
  const i = musicStep % 8;
  const note = chord[ARP[i]] + (i % 4 === 3 ? 12 : 0);
  tone(mtof(note + 12), (beat / 1000) * 1.4, "triangle", 0.1, 0, 0, musicG);
  if (i === 0 || i === 4) tone(mtof(chord[0] - 12), (beat / 1000) * 2.2, "sine", 0.2, 0, 0, musicG);
  musicStep++;
}

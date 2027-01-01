const choices = ["piedra", "papel", "tijera"];
const emoji = { piedra: "🪨", papel: "📄", tijera: "✂️" };
const name = { piedra: "Piedra", papel: "Papel", tijera: "Tijera" };
// Cada jugada gana a la que le sigue en este mapa
const beats = { piedra: "tijera", papel: "piedra", tijera: "papel" };

let scoreYou = 0;
let scoreCpu = 0;
let playing = false;

// --- Soniditos (Web Audio API, sin archivos externos) ---
const AudioCtx = window.AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx;

function ensureAudio() {
  if (!audioCtx && AudioCtx) audioCtx = new AudioCtx();
}

function tone(freq, type, duration, vol = 0.08, delay = 0) {
  ensureAudio();
  if (!audioCtx) return;
  if (audioCtx.state === "suspended") audioCtx.resume();
  const t = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(t);
  osc.stop(t + duration);
}

const snd = {
  click: () => tone(400, "square", 0.05, 0.05),
  reveal: () => tone(650, "sine", 0.08, 0.06),
  win: () => {
    tone(520, "square", 0.12, 0.07);
    tone(660, "square", 0.12, 0.07, 0.12);
    tone(830, "square", 0.25, 0.09, 0.24);
  },
  lose: () => tone(180, "sawtooth", 0.45, 0.06),
  draw: () => {
    tone(400, "sine", 0.12, 0.06);
    tone(400, "sine", 0.12, 0.05, 0.12);
  },
};

function vibrate(ms) {
  if (navigator.vibrate) navigator.vibrate(ms);
}

// --- Música de fondo (Web Audio API, sin archivos externos) ---
let musicOn = false;
let musicTimeout;
let melodyIndex = 0;
const melody = [
  { note: 523.25, dur: 0.4 }, // Do5
  { note: 659.25, dur: 0.4 }, // Mi5
  { note: 783.99, dur: 0.4 }, // Sol5
  { note: 1046.5, dur: 0.6 }, // Do6
  { note: 783.99, dur: 0.4 }, // Sol5
  { note: 659.25, dur: 0.4 }, // Mi5
  { note: 523.25, dur: 0.4 }, // Do5
  { note: 783.99, dur: 0.4 }, // Sol5
];

function playMelody() {
  if (!musicOn) return;
  const m = melody[melodyIndex];
  tone(m.note, "triangle", m.dur, 0.05);
  melodyIndex = (melodyIndex + 1) % melody.length;
  musicTimeout = setTimeout(playMelody, m.dur * 1000 + 50);
}

function toggleMusic() {
  musicOn = !musicOn;
  btnMusic.classList.toggle("on", musicOn);
  if (musicOn) {
    ensureAudio();
    if (audioCtx.state === "suspended") audioCtx.resume();
    playMelody();
  } else {
    if (musicTimeout) clearTimeout(musicTimeout);
  }
  try {
    localStorage.setItem("ppt-music", musicOn ? "1" : "0");
  } catch (e) {
    // Ignorar
  }
}

// --- Confeti al ganar ---
function resizeConfetti() {
  const dpr = window.devicePixelRatio || 1;
  const rect = confettiCanvas.getBoundingClientRect();
  confettiCanvas.width = rect.width * dpr;
  confettiCanvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);
}

function confetti() {
  resizeConfetti();
  const w = confettiCanvas.width / (window.devicePixelRatio || 1);
  const h = confettiCanvas.height / (window.devicePixelRatio || 1);
  const count = 120;
  particles = [];
  for (let i = 0; i < count; i++) {
    particles.push({
      x: w / 2,
      y: h / 2,
      vx: (Math.random() - 0.5) * 22,
      vy: (Math.random() - 0.5) * 22 - 6,
      size: Math.random() * 6 + 4,
      color: `hsl(${Math.random() * 360}, 70%, 60%)`,
      life: 1,
      decay: Math.random() * 0.015 + 0.01
    });
  }
  animateConfetti();
}

function animateConfetti() {
  if (particles.length === 0) return;
  const dpr = window.devicePixelRatio || 1;
  ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
  let alive = false;
  for (const p of particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.45;
    p.life -= p.decay;
    if (p.life > 0) {
      alive = true;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.life;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  if (alive) requestAnimationFrame(animateConfetti);
}

// --- Historial de rondas ---
function addHistory(res, player, cpu) {
  history.unshift({
    res,
    player,
    cpu,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  });
  if (history.length > 50) history.pop();
  try {
    localStorage.setItem("ppt-history", JSON.stringify(history));
  } catch (e) {
    // Ignorar si no hay almacenamiento disponible
  }
}

function renderHistory() {
  if (history.length === 0) {
    historyList.innerHTML = '<div class="history-empty">Aún no hay rondas jugadas</div>';
    return;
  }
  historyList.innerHTML = history.map((h) => {
    const label = h.res === "win" ? "Ganaste" : h.res === "lose" ? "Perdiste" : "Empate";
    return `
      <div class="history-item ${h.res}">
        <span class="emoji">${emoji[h.player]} vs ${emoji[h.cpu]}</span>
        <span class="text">${label} — ${h.time}</span>
        <span class="res ${h.res}">${label}</span>
      </div>
    `;
  }).join("");
}

const scoreYouEl = document.getElementById("score-you");
const scoreCpuEl = document.getElementById("score-cpu");
const playerChoiceEl = document.getElementById("player-choice");
const cpuChoiceEl = document.getElementById("cpu-choice");
const resultTextEl = document.getElementById("result-text");
const resultDetailEl = document.getElementById("result-detail");
const btns = document.querySelectorAll(".choice-btn");
const resetBtn = document.getElementById("btn-reset");
const btnMusic = document.getElementById("btn-music");
const confettiCanvas = document.getElementById("confetti");
const ctx = confettiCanvas.getContext("2d");
const btnToggleHistory = document.getElementById("btn-toggle-history");
const historyList = document.getElementById("history-list");

let history = JSON.parse(localStorage.getItem("ppt-history") || "[]");
let particles = [];
let historyOpen = false;

function loadScore() {
  try {
    const stored = localStorage.getItem("ppt-score");
    if (stored) {
      const s = JSON.parse(stored);
      scoreYou = s.you || 0;
      scoreCpu = s.cpu || 0;
    }
  } catch (e) {
    // Si localStorage falla, se parte desde cero
  }
  renderScore();
}

function saveScore() {
  try {
    localStorage.setItem("ppt-score", JSON.stringify({ you: scoreYou, cpu: scoreCpu }));
  } catch (e) {
    // Ignorar si no hay almacenamiento disponible
  }
}

function renderScore() {
  scoreYouEl.textContent = scoreYou;
  scoreCpuEl.textContent = scoreCpu;
}

function resetChoices() {
  playerChoiceEl.innerHTML = '<div class="choice-placeholder">?</div>';
  cpuChoiceEl.innerHTML = '<div class="choice-placeholder">?</div>';
  playerChoiceEl.className = "side player-choice";
  cpuChoiceEl.className = "side cpu-choice";
  resultTextEl.textContent = "Elige tu jugada";
  resultTextEl.className = "";
  resultDetailEl.textContent = "";
  resultDetailEl.className = "";
}

function setPlaying(active) {
  playing = active;
  btns.forEach((b) => {
    b.disabled = active;
  });
}

function pickCpu() {
  return choices[Math.floor(Math.random() * choices.length)];
}

function showChoice(el, choice, visible) {
  if (visible) {
    el.innerHTML = `<div class="choice-emoji">${emoji[choice]}</div><div class="choice-name">${name[choice]}</div>`;
  } else {
    el.innerHTML = '<div class="choice-placeholder">?</div>';
  }
}

function determine(player, cpu) {
  if (player === cpu) return "draw";
  if (beats[player] === cpu) return "win";
  return "lose";
}

function showResult(res, player, cpu) {
  resultDetailEl.className = "";

  playerChoiceEl.classList.remove("win-glow", "lose-glow", "draw-glow", "shake");
  cpuChoiceEl.classList.remove("win-glow", "lose-glow", "draw-glow");

  if (res === "win") {
    scoreYou++;
    resultTextEl.textContent = "¡Ganaste!";
    resultTextEl.className = "win";
    resultDetailEl.textContent = `${name[player]} gana a ${name[cpu]}`;
  } else if (res === "lose") {
    scoreCpu++;
    resultTextEl.textContent = "Perdiste";
    resultTextEl.className = "lose";
    resultDetailEl.textContent = `${name[cpu]} gana a ${name[player]}`;
  } else {
    resultTextEl.textContent = "Empate";
    resultTextEl.className = "draw";
    resultDetailEl.textContent = `Ambos eligieron ${name[player]}`;
  }

  renderScore();
  saveScore();

  addHistory(res, player, cpu);
  renderHistory();

  if (res === "win") {
    snd.win();
    vibrate([20, 30, 20]);
    confetti();
    playerChoiceEl.classList.add("win-glow");
  } else if (res === "lose") {
    snd.lose();
    vibrate(80);
    cpuChoiceEl.classList.add("lose-glow");
    playerChoiceEl.classList.add("shake");
  } else {
    snd.draw();
    vibrate(40);
    playerChoiceEl.classList.add("draw-glow");
    cpuChoiceEl.classList.add("draw-glow");
  }
}

function play(playerChoice) {
  if (playing) return;

  snd.click();
  vibrate(6);
  setPlaying(true);
  showChoice(playerChoiceEl, playerChoice, true);
  playerChoiceEl.classList.add("reveal");
  resultTextEl.textContent = "Esperando al oponente…";
  resultTextEl.className = "";
  resultDetailEl.textContent = "";

  setTimeout(() => {
    const cpuChoice = pickCpu();
    showChoice(cpuChoiceEl, cpuChoice, true);
    cpuChoiceEl.classList.add("reveal");

    setTimeout(() => {
      const res = determine(playerChoice, cpuChoice);
      showResult(res, playerChoice, cpuChoice);
      setPlaying(false);
    }, 700);
  }, 700);
}

btns.forEach((btn) => {
  btn.addEventListener("click", () => {
    snd.click();
    vibrate(6);
    play(btn.dataset.choice);
  });
});

resetBtn.addEventListener("click", () => {
  snd.click();
  vibrate(10);
  scoreYou = 0;
  scoreCpu = 0;
  renderScore();
  saveScore();
  resetChoices();
});

btnMusic.addEventListener("click", () => {
  snd.click();
  vibrate(6);
  toggleMusic();
});

btnToggleHistory.addEventListener("click", () => {
  historyOpen = !historyOpen;
  historyList.classList.toggle("open", historyOpen);
  btnToggleHistory.classList.toggle("expanded", historyOpen);
  btnToggleHistory.textContent = historyOpen ? "Historial ▴" : "Historial ▾";
});

loadScore();
renderHistory();
resetChoices();

try {
  musicOn = localStorage.getItem("ppt-music") === "1";
  btnMusic.classList.toggle("on", musicOn);
} catch (e) {
  // Ignorar
}

const choices = ["piedra", "papel", "tijera"];
const emoji = { piedra: "🪨", papel: "📄", tijera: "✂️" };
const nameEs = { piedra: "Piedra", papel: "Papel", tijera: "Tijera" };
const beats = { piedra: "tijera", papel: "piedra", tijera: "papel" };

// ---------- Niveles locales (hasta que se conecte el servidor) ----------
const LEVELS = [
  { tier: 'Bronce',     mmrMin: 0,     mmrMax: 999,   color: '#cd7f32', emoji: '🥉', coinsPerWin: 10, coinsPerLoss: 2,  gemsOnRankUp: 0   },
  { tier: 'Plata',      mmrMin: 1000,  mmrMax: 1499,  color: '#c0c0c0', emoji: '🥈', coinsPerWin: 15, coinsPerLoss: 4,  gemsOnRankUp: 50  },
  { tier: 'Oro',        mmrMin: 1500,  mmrMax: 1999,  color: '#ffd700', emoji: '🥇', coinsPerWin: 20, coinsPerLoss: 6,  gemsOnRankUp: 100 },
  { tier: 'Platino',    mmrMin: 2000,  mmrMax: 2499,  color: '#8e44ad', emoji: '💎', coinsPerWin: 25, coinsPerLoss: 8,  gemsOnRankUp: 200 },
  { tier: 'Diamante',   mmrMin: 2500,  mmrMax: 2999,  color: '#2ecc71', emoji: '🔷', coinsPerWin: 30, coinsPerLoss: 10, gemsOnRankUp: 400 },
  { tier: 'Maestro',    mmrMin: 3000,  mmrMax: 3499,  color: '#e74c3c', emoji: '👑', coinsPerWin: 40, coinsPerLoss: 12, gemsOnRankUp: 800 },
  { tier: 'Gran Maestro',mmrMin: 3500, mmrMax: 3999,  color: '#9b59b6', emoji: '✨', coinsPerWin: 50, coinsPerLoss: 15, gemsOnRankUp: 1500 },
  { tier: 'Challenger', mmrMin: 4000,  mmrMax: Infinity, color: '#f1c40f', emoji: '⚡', coinsPerWin: 75, coinsPerLoss: 20, gemsOnRankUp: 3000 },
];

function getLevel(mmr) {
  for (const lvl of LEVELS) {
    if (mmr >= lvl.mmrMin && mmr <= lvl.mmrMax) return lvl;
  }
  return LEVELS[LEVELS.length - 1];
}

// ---------- Audio (Web Audio API, sin archivos externos) ----------
const AudioCtx = window.AudioContext || window.webkitAudioContext;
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

// ---------- Confeti al ganar ----------
const confettiCanvas = document.getElementById("confetti");
const ctx = confettiCanvas.getContext("2d");
let particles = [];

function resizeConfetti() {
  const dpr = window.devicePixelRatio || 1;
  const rect = confettiCanvas.getBoundingClientRect();
  confettiCanvas.width = rect.width * dpr;
  confettiCanvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);
}

function confetti() {
  resizeConfetti();
  const dpr = window.devicePixelRatio || 1;
  const w = confettiCanvas.width / dpr;
  const h = confettiCanvas.height / dpr;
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

// ---------- Estado del juego ----------
let scoreYou = 0;
let scoreCpu = 0;
let roundYou = 0;
let roundCpu = 0;
let playing = false;
let matchOver = false;
let currentMode = "local"; // "local" | "online"
let playerName = "Jugador";
let opponentName = "CPU";
let playerMmr = 1000;
let playerCoins = 0;
let playerGems = 0;
let history = [];
let ranking = [];
let socket = null;
let onlineGameId = null;

// ---------- Elementos DOM ----------
const screens = {
  menu: document.getElementById("screen-menu"),
  online: document.getElementById("screen-online"),
  ranking: document.getElementById("screen-ranking"),
  game: document.getElementById("screen-game"),
};

const scoreYouEl = document.getElementById("score-you");
const scoreCpuEl = document.getElementById("score-cpu");
const labelYouEl = document.getElementById("label-you");
const labelCpuEl = document.getElementById("label-cpu");
const playerChoiceEl = document.getElementById("player-choice");
const cpuChoiceEl = document.getElementById("cpu-choice");
const resultTextEl = document.getElementById("result-text");
const resultDetailEl = document.getElementById("result-detail");
const btns = document.querySelectorAll(".choice-btn");
const resetBtn = document.getElementById("btn-reset");

// ---------- Pantallas ----------
function showScreen(screenId) {
  console.log("showScreen:", screenId);
  Object.values(screens).forEach((s) => {
    if (s) s.classList.remove("active");
  });
  if (screens[screenId]) {
    screens[screenId].classList.add("active");
  } else {
    console.error("Pantalla no encontrada:", screenId);
  }
}

function renderScore() {
  if (scoreYouEl) scoreYouEl.textContent = scoreYou;
  if (scoreCpuEl) scoreCpuEl.textContent = scoreCpu;
  updateScoreLabels();
}

// ---------- Persistencia ----------
function loadData() {
  try {
    const storedScore = localStorage.getItem("ppt-score");
    if (storedScore) {
      const s = JSON.parse(storedScore);
      scoreYou = s.you || 0;
      scoreCpu = s.cpu || 0;
    }
  } catch (e) {
    console.warn("No se pudo cargar puntuación:", e);
  }

  try {
    ranking = JSON.parse(localStorage.getItem("ppt-ranking") || "[]");
  } catch (e) {
    ranking = [];
    console.warn("No se pudo cargar ranking:", e);
  }

  try {
    history = JSON.parse(localStorage.getItem("ppt-history") || "[]");
  } catch (e) {
    history = [];
    console.warn("No se pudo cargar historial:", e);
  }

  renderScore();
}

function saveScore() {
  try {
    localStorage.setItem("ppt-score", JSON.stringify({ you: scoreYou, cpu: scoreCpu }));
  } catch (e) {}
}

function saveRanking() {
  try {
    localStorage.setItem("ppt-ranking", JSON.stringify(ranking));
  } catch (e) {}
}

function saveHistory() {
  try {
    localStorage.setItem("ppt-history", JSON.stringify(history));
  } catch (e) {}
}

// ---------- Ranking ----------
function addToRanking(name, result, mmrChange, coinsEarned, gemsEarned, rankUp, newLevel) {
  let entry = ranking.find((r) => r.name === name);
  const now = new Date();
  if (!entry) {
    entry = {
      name,
      mmr: 1000,
      wins: 0,
      losses: 0,
      draws: 0,
      total_games: 0,
      streak: 0,
      best_mmr: 1000,
      coins: 0,
      gems: 0,
      last_seen: now.toISOString(),
    };
    ranking.push(entry);
  }

  entry.mmr = Math.max(0, entry.mmr + mmrChange);
  entry.best_mmr = Math.max(entry.best_mmr, entry.mmr);
  entry.coins = (entry.coins || 0) + coinsEarned;
  entry.gems = (entry.gems || 0) + gemsEarned;
  entry.last_seen = now.toISOString();

  if (result === "win") {
    entry.wins++;
    entry.streak = (entry.streak || 0) + 1;
    if (entry.streak % 3 === 0) entry.coins += 10;
  } else if (result === "lose") {
    entry.losses++;
    entry.streak = 0;
  } else {
    entry.draws++;
  }
  entry.total_games++;

  ranking.sort((a, b) => b.mmr - a.mmr);
  saveRanking();
}

function renderRanking() {
  const body = document.getElementById("ranking-body");
  const empty = document.getElementById("ranking-empty");
  if (!body || !empty) return;

  if (!ranking || ranking.length === 0) {
    body.innerHTML = "";
    empty.style.display = "block";
    return;
  }
  empty.style.display = "none";
  body.innerHTML = ranking
    .map((r, i) => {
      const lvl = getLevel(r.mmr);
      const isMe = r.name === playerName;
      return `
        <tr class="${isMe ? "ranking-me" : ""}">
          <td>${i + 1}</td>
          <td>${r.name}${isMe ? " (tú)" : ""}</td>
          <td><span style="color:${lvl.color}">${lvl.emoji} ${lvl.tier}</span></td>
          <td>${r.mmr}</td>
          <td>${r.wins}</td>
          <td>${r.losses}</td>
          <td>${r.draws}</td>
        </tr>
      `;
    })
    .join("");
}

// ---------- Historial ----------
function addHistory(res, player, cpu) {
  history.unshift({
    res,
    player,
    cpu,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  });
  if (history.length > 50) history.pop();
  saveHistory();
}

// ---------- Juego ----------
function resetChoices() {
  if (!playerChoiceEl || !cpuChoiceEl) return;
  playerChoiceEl.innerHTML = '<div class="choice-placeholder">?</div>';
  cpuChoiceEl.innerHTML = '<div class="choice-placeholder">?</div>';
  playerChoiceEl.className = "side player-choice";
  cpuChoiceEl.className = "side cpu-choice";
  if (resultTextEl) resultTextEl.textContent = "Elige tu jugada";
  if (resultTextEl) resultTextEl.className = "";
  if (resultDetailEl) resultDetailEl.textContent = "";
  if (resultDetailEl) resultDetailEl.className = "";
}

function updateScoreLabels() {
  if (labelYouEl) labelYouEl.textContent = currentMode === "online" ? playerName : "Tú";
  if (labelCpuEl) labelCpuEl.textContent = currentMode === "online" ? (opponentName || "CPU") : "CPU";
  // El valor grande muestra las RONDAS de la partida actual (mejor de 3)
  if (scoreYouEl) scoreYouEl.textContent = roundYou;
  if (scoreCpuEl) scoreCpuEl.textContent = roundCpu;
}

function resetMatch() {
  roundYou = 0;
  roundCpu = 0;
  matchOver = false;
  const btnNewMatch = document.getElementById("btn-new-match");
  if (btnNewMatch) btnNewMatch.style.display = "none";
  resetChoices();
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
  if (!el) return;
  if (visible && choice && emoji[choice]) {
    el.innerHTML = `<div class="choice-emoji">${emoji[choice]}</div><div class="choice-name">${nameEs[choice]}</div>`;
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
  if (resultDetailEl) resultDetailEl.className = "";

  playerChoiceEl.classList.remove("win-glow", "lose-glow", "draw-glow", "shake");
  cpuChoiceEl.classList.remove("win-glow", "lose-glow", "draw-glow");

  if (matchOver) return;

  // Contar rondas
  if (res === "win") roundYou++;
  else if (res === "lose") roundCpu++;

  // Texto de la ronda
  if (res === "win") {
    if (resultTextEl) { resultTextEl.textContent = "¡Ganaste la ronda!"; resultTextEl.className = "win"; }
    if (resultDetailEl) resultDetailEl.textContent = `${nameEs[player]} gana a ${nameEs[cpu]}`;
    snd.reveal();
    vibrate(30);
    playerChoiceEl.classList.add("win-glow");
  } else if (res === "lose") {
    if (resultTextEl) { resultTextEl.textContent = "Perdiste la ronda"; resultTextEl.className = "lose"; }
    if (resultDetailEl) resultDetailEl.textContent = `${nameEs[cpu]} gana a ${nameEs[player]}`;
    snd.reveal();
    vibrate(30);
    cpuChoiceEl.classList.add("lose-glow");
    playerChoiceEl.classList.add("shake");
  } else {
    if (resultTextEl) { resultTextEl.textContent = "Empate en la ronda"; resultTextEl.className = "draw"; }
    if (resultDetailEl) resultDetailEl.textContent = `Ambos eligieron ${nameEs[player]}`;
    snd.draw();
    vibrate(40);
    playerChoiceEl.classList.add("draw-glow");
    cpuChoiceEl.classList.add("draw-glow");
  }

  // Mostrar marcador de rondas en el detail
  if (resultDetailEl) {
    resultDetailEl.textContent += `  |  Rondas: Tú ${roundYou} - ${roundCpu} CPU`;
  }

  // ¿Terminó la partida? (mejor de 3 → primero en 2)
  if (roundYou >= 2 || roundCpu >= 2) {
    matchOver = true;

    // Resultado de la PARTIDA
    const matchWon = roundYou >= 2;

    // Actualizar marcador global de partidas
    if (matchWon) {
      scoreYou++;
      if (resultTextEl) { resultTextEl.textContent = "¡Ganaste la partida!"; resultTextEl.className = "win"; }
      snd.win();
      vibrate([20, 30, 20]);
      confetti();
    } else {
      scoreCpu++;
      if (resultTextEl) { resultTextEl.textContent = "Perdiste la partida"; resultTextEl.className = "lose"; }
      snd.lose();
      vibrate(80);
    }

    renderScore();
    saveScore();

    // MMR y recompensas por la partida completa
    let mmrChange = matchWon ? +25 : -25;
    const myLevel = getLevel(playerMmr);
    let coinsEarned = matchWon ? myLevel.coinsPerWin : Math.max(0, myLevel.coinsPerLoss);
    playerMmr = Math.max(0, playerMmr + mmrChange);
    const afterLevel = getLevel(playerMmr);
    let gemsEarned = 0;
    let rankUp = false;
    let newLevel = null;

    if (getLevelIndex(playerMmr) > getLevelIndex(playerMmr - mmrChange)) {
      rankUp = true;
      gemsEarned = afterLevel.gemsOnRankUp;
      newLevel = afterLevel;
    }

    playerCoins += coinsEarned;
    playerGems += gemsEarned;

    // Guardar en ranking e historial el resultado de la PARTIDA
    addHistory(matchWon ? "win" : "lose", playerName, matchWon ? "CPU" : "CPU");
    addToRanking(playerName, matchWon ? "win" : "lose", mmrChange, coinsEarned, gemsEarned, rankUp, newLevel);

    // Deshabilitar jugadas y mostrar botón nueva partida
    btns.forEach((b) => b.disabled = true);
    const btnNewMatch = document.getElementById("btn-new-match");
    if (btnNewMatch) btnNewMatch.style.display = "inline-block";

    if (rankUp) {
      setTimeout(() => {
        alert(`¡Subiste de rango a ${newLevel.emoji} ${newLevel.tier}!`);
      }, 500);
    }

    return;
  }

  // Si no terminó, preparar siguiente ronda tras un breve pausa
  setPlaying(true);
  setTimeout(() => {
    setPlaying(false);
    resetChoices();
  }, 1600);
}

function getLevelIndex(mmr) {
  return LEVELS.findIndex((l) => mmr >= l.mmrMin && mmr <= l.mmrMax);
}

function play(playerChoice) {
  if (playing || matchOver) return;

  snd.click();
  vibrate(6);
  setPlaying(true);
  showChoice(playerChoiceEl, playerChoice, true);
  playerChoiceEl.classList.add("reveal");
  if (resultTextEl) { resultTextEl.textContent = "Esperando al oponente…"; resultTextEl.className = ""; }
  if (resultDetailEl) resultDetailEl.textContent = "";

  setTimeout(() => {
    const cpuChoice = pickCpu();
    showChoice(cpuChoiceEl, cpuChoice, true);
    cpuChoiceEl.classList.add("reveal");

    setTimeout(() => {
      const res = determine(playerChoice, cpuChoice);
      showResult(res, playerChoice, cpuChoice);
    }, 700);
  }, 700);
}

// ---------- Conexión online (Socket.io) ----------
function conectarOnline(urlServidor) {
  socket = io(urlServidor);

  socket.on('connect', () => {
    console.log('Conectado al servidor online');
  });

  socket.on('disconnect', () => {
    console.log('Desconectado del servidor');
    const status = document.getElementById("online-status");
    if (status) {
      status.textContent = "Desconectado del servidor";
      status.className = "status-msg err";
    }
  });

  socket.on('queue-joined', (data) => {
    console.log('En cola:', data);
    const status = document.getElementById("online-status");
    if (status) {
      status.textContent = `Buscando oponente… (${data.level.emoji} ${data.level.tier})`;
      status.className = "status-msg info";
    }
  });

  socket.on('match-found', (data) => {
    onlineGameId = data.gameId;
    currentMode = "online";
    opponentName = data.opponent;
    roundYou = 0;
    roundCpu = 0;
    matchOver = false;
    showScreen("game");
    updateScoreLabels();

    if (resultTextEl) resultTextEl.textContent = "¡Oponente encontrado!";
    if (resultDetailEl) resultDetailEl.textContent = `Vs ${data.opponent} (${data.opponentLevel.emoji} ${data.opponentLevel.tier})`;
    if (resultDetailEl) resultDetailEl.textContent += `  |  Rondas: 0 - 0`;

    btns.forEach((b) => b.disabled = false);
  });

  socket.on('round-over', (data) => {
    btns.forEach((b) => b.disabled = false);

    const meWon = (data.roundResult === 'p1-win' && data.p1Name === playerName) ||
                  (data.roundResult === 'p2-win' && data.p2Name === playerName);
    const meLost = (data.roundResult === 'p1-win' && data.p2Name === playerName) ||
                   (data.roundResult === 'p2-win' && data.p1Name === playerName);

    if (data.roundResult === 'draw') {
      if (resultTextEl) { resultTextEl.textContent = "Empate en la ronda"; resultTextEl.className = "draw"; }
      snd.draw();
      vibrate(40);
      playerChoiceEl.classList.add("draw-glow");
      cpuChoiceEl.classList.add("draw-glow");
    } else if (meWon) {
      roundYou++;
      if (resultTextEl) { resultTextEl.textContent = "¡Ganaste la ronda!"; resultTextEl.className = "win"; }
      snd.win();
      vibrate([20, 30, 20]);
      confetti();
      playerChoiceEl.classList.add("win-glow");
    } else if (meLost) {
      roundCpu++;
      if (resultTextEl) { resultTextEl.textContent = "Perdiste la ronda"; resultTextEl.className = "lose"; }
      snd.lose();
      vibrate(80);
      cpuChoiceEl.classList.add("lose-glow");
      playerChoiceEl.classList.add("shake");
    }

    // Mostrar emojis de ambos (cada lado su propia jugada)
    const myMove = data.p1Name === playerName ? data.p1Move : data.p2Move;
    const oppMove = data.p1Name === playerName ? data.p2Move : data.p1Move;
    showChoice(playerChoiceEl, myMove, true);
    showChoice(cpuChoiceEl, oppMove, true);

    updateScoreLabels();

    if (resultDetailEl) {
      resultDetailEl.textContent = `${data.p1Name} ${emoji[data.p1Move]} vs ${data.p2Name} ${emoji[data.p2Move]}  |  Rondas: Tú ${roundYou} - ${roundCpu} ${data.p2Name}`;
    }

    // Si el servidor ya definió ganador, no hacer nada más aquí (esperar game-over)
  });

  socket.on('opponent-chose', () => {
    if (resultDetailEl) resultDetailEl.textContent = "Tu oponente eligió… esperando resultado";
  });

  socket.on('game-over', (data) => {
    btns.forEach((b) => b.disabled = true);
    onlineGameId = null;
    matchOver = true;

    const me = data.p1.name === playerName ? data.p1 : data.p2;
    const him = data.p1.name === playerName ? data.p2 : data.p1;

    showChoice(playerChoiceEl, data.p1.name === playerName ? data.p1Move : data.p2Move, true);
    showChoice(cpuChoiceEl, data.p1.name === playerName ? data.p2Move : data.p1Move, true);

    if (data.winner === playerName) {
      if (resultTextEl) { resultTextEl.textContent = "¡Ganaste la partida!"; resultTextEl.className = "win"; }
      snd.win();
      vibrate([20, 30, 20]);
      confetti();
    } else if (data.winner === null) {
      if (resultTextEl) { resultTextEl.textContent = "Empate en la partida"; resultTextEl.className = "draw"; }
      snd.draw();
      vibrate(40);
    } else {
      if (resultTextEl) { resultTextEl.textContent = "Perdiste la partida"; resultTextEl.className = "lose"; }
      snd.lose();
      vibrate(80);
    }

    if (resultDetailEl) {
      resultDetailEl.textContent = `${data.p1.name} ${emoji[data.p1Move]} vs ${data.p2.name} ${emoji[data.p2Move]}  |  Rondas: ${data.rounds.p1} - ${data.rounds.p2}`;
    }

    // Actualizar estado local con lo que dice el servidor
    playerCoins = me.coins;
    playerGems = me.gems;
    playerMmr = me.mmr;

    // Mostrar botón nueva partida
    const btnNewMatch = document.getElementById("btn-new-match");
    if (btnNewMatch) btnNewMatch.style.display = "inline-block";

    if (me.rankUp) {
      setTimeout(() => {
        alert(`¡Subiste de rango a ${me.level.emoji} ${me.level.tier}!`);
      }, 500);
    }
  });

  socket.on('opponent-disconnected', () => {
    const status = document.getElementById("online-status");
    if (status) {
      status.textContent = "El oponente se desconectó";
      status.className = "status-msg err";
    }
    showScreen("menu");
  });

  socket.on('game-cancelled', (data) => {
    alert("Partida cancelada: " + data.reason);
    showScreen("menu");
  });

  socket.on('error', (data) => {
    alert("Error: " + data.message);
  });
}

// ---------- Inicialización ----------
function init() {
  console.log("Iniciando PiPaTi...");
  loadData();
  renderRanking();
  resetChoices();
  showScreen("menu");

  // Helper para asignar listeners de forma segura
  function onClick(id, fn) {
    const el = document.getElementById(id);
    if (!el) {
      console.error("Botón no encontrado en el HTML:", id);
      return;
    }
    el.addEventListener("click", (e) => {
      e.preventDefault();
      try {
        fn();
      } catch (err) {
        console.error("Error en botón " + id + ":", err);
      }
    });
    console.log("Listener asignado a:", id);
  }

  // Menú
  onClick("btn-local", () => {
    snd.click();
    vibrate(6);
    currentMode = "local";
    opponentName = "CPU";
    playerName = "Jugador";
    playerMmr = 1000;
    playerCoins = 0;
    playerGems = 0;
    scoreYou = 0;
    scoreCpu = 0;
    roundYou = 0;
    roundCpu = 0;
    matchOver = false;
    renderScore();
    saveScore();
    resetMatch();
    updateScoreLabels();
    showScreen("game");
  });

  onClick("btn-online", () => {
    snd.click();
    vibrate(6);
    showScreen("online");
  });

  onClick("btn-ranking", () => {
    snd.click();
    vibrate(6);
    renderRanking();
    showScreen("ranking");
  });

  onClick("btn-salir", () => {
    snd.click();
    vibrate(10);
    if (window.close) {
      window.close();
    }
    setTimeout(() => {
      if (typeof navigator.app !== "undefined" && navigator.app.exitApp) {
        navigator.app.exitApp();
      }
    }, 100);
  });

  // Online (conectado al servidor Node.js)
  onClick("btn-search-online", () => {
    snd.click();
    vibrate(6);
    const nicknameEl = document.getElementById("nickname");
    const status = document.getElementById("online-status");
    const nickname = nicknameEl ? nicknameEl.value.trim() : "";
    if (!nickname) {
      if (status) {
        status.textContent = "Escribe tu nombre primero.";
        status.className = "status-msg err";
      }
      return;
    }

    playerName = nickname;
    playerMmr = 1000;
    roundYou = 0;
    roundCpu = 0;
    matchOver = false;

    const urlServidor = "https://ppt-servidor.onrender.com";
    conectarOnline(urlServidor);
    socket.emit('join-matchmaking', { name: playerName });

    if (status) {
      status.textContent = "Conectando al servidor…";
      status.className = "status-msg info";
    }
  });

  onClick("btn-back-menu", () => {
    snd.click();
    vibrate(6);
    showScreen("menu");
  });

  onClick("btn-back-ranking", () => {
    snd.click();
    vibrate(6);
    showScreen("menu");
  });

  onClick("btn-back-game", () => {
    snd.click();
    vibrate(6);
    showScreen("menu");
  });

  // Botones de jugada (Piedra / Papel / Tijera)
  btns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (matchOver) return;

      if (currentMode === "online") {
        if (socket && onlineGameId) {
          socket.emit('player-move', { gameId: onlineGameId, move: btn.dataset.choice });
          btns.forEach((b) => b.disabled = true);
          if (resultTextEl) resultTextEl.textContent = "Esperando al oponente…";
        }
        return;
      }
      play(btn.dataset.choice);
    });
  });

  onClick("btn-reset", () => {
    snd.click();
    vibrate(10);
    scoreYou = 0;
    scoreCpu = 0;
    roundYou = 0;
    roundCpu = 0;
    matchOver = false;
    renderScore();
    saveScore();
    resetMatch();
    updateScoreLabels();
    const btnNewMatch = document.getElementById("btn-new-match");
    if (btnNewMatch) btnNewMatch.style.display = "none";
  });

  onClick("btn-new-match", () => {
    snd.click();
    vibrate(10);
    resetMatch();
    updateScoreLabels();
    const btnNewMatch = document.getElementById("btn-new-match");
    if (btnNewMatch) btnNewMatch.style.display = "none";
    btns.forEach((b) => b.disabled = false);

    // Si estábamos en online, buscar otra partida
    if (currentMode === "online" && socket) {
      socket.emit('join-matchmaking', { name: playerName });
      const status = document.getElementById("online-status");
      if (status) {
        status.textContent = "Buscando nueva partida…";
        status.className = "status-msg info";
      }
    }
  });

  console.log("PiPaTi listo. Botones asignados.");
}

init();

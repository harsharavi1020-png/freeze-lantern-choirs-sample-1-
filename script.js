const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const comboEl = document.getElementById("combo");
const livesEl = document.getElementById("lives");
const bestEl = document.getElementById("best");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayDesc = document.getElementById("overlay-desc");
const finalScoreWrap = document.getElementById("final-score");
const finalScoreValue = document.getElementById("final-score-value");
const startBtn = document.getElementById("start-btn");
const pauseBtn = document.getElementById("pause-btn");
const restartBtn = document.getElementById("restart-btn");

const STORAGE_KEY = "freeze-lantern-choirs-best";

let width = 0;
let height = 0;
let dpr = 1;

let state = "menu"; // "menu" | "playing" | "paused" | "gameover"
let score = 0;
let combo = 1;
let lives = 3;
let best = Number(localStorage.getItem(STORAGE_KEY) || 0);

let lanterns = [];
let particles = [];
let snowflakes = [];
let spawnTimer = 0;
let lastTime = 0;

bestEl.textContent = best;

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (snowflakes.length === 0) {
    initSnow();
  }
}

function initSnow() {
  snowflakes = Array.from({ length: 55 }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    r: 1 + Math.random() * 2.2,
    vy: 18 + Math.random() * 28,
    vx: -10 + Math.random() * 20,
    alpha: 0.25 + Math.random() * 0.5
  }));
}

function frostLineY() {
  return height - 86;
}

function spawnLantern() {
  const isFrost = Math.random() < 0.28;
  const radius = isFrost ? 24 : 28;
  const margin = 60;
  const x = margin + Math.random() * Math.max(40, width - margin * 2);
  const speedBase = 58 + Math.min(score * 0.14, 95);

  lanterns.push({
    x,
    y: -radius - 20,
    r: radius,
    vy: speedBase + Math.random() * 28,
    swayPhase: Math.random() * Math.PI * 2,
    swayAmp: 14 + Math.random() * 18,
    type: isFrost ? "frost" : "gold",
    points: isFrost ? 25 : 10
  });
}

function createBurst(x, y, color) {
  for (let i = 0; i < 16; i++) {
    const angle = (Math.PI * 2 * i) / 16 + Math.random() * 0.2;
    const speed = 70 + Math.random() * 120;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 2 + Math.random() * 3,
      life: 0.55 + Math.random() * 0.25,
      maxLife: 0.8,
      color
    });
  }
}

function updateHUD() {
  scoreEl.textContent = score;
  comboEl.textContent = `x${combo}`;
  livesEl.textContent = lives;
  bestEl.textContent = best;
}

function startGame() {
  score = 0;
  combo = 1;
  lives = 3;
  lanterns = [];
  particles = [];
  spawnTimer = 0.25;
  state = "playing";

  updateHUD();
  overlay.classList.add("hidden");
  pauseBtn.disabled = false;
  restartBtn.disabled = false;
  pauseBtn.textContent = "Pause";
  lastTime = performance.now();
}

function togglePause() {
  if (state === "playing") {
    state = "paused";
    pauseBtn.textContent = "Resume";
    overlayTitle.textContent = "Paused";
    overlayDesc.textContent = "Take a breath. The choir waits for your signal.";
    finalScoreWrap.hidden = true;
    startBtn.textContent = "Resume";
    overlay.classList.remove("hidden");
  } else if (state === "paused") {
    state = "playing";
    pauseBtn.textContent = "Pause";
    overlay.classList.add("hidden");
    lastTime = performance.now();
  }
}

function endGame() {
  state = "gameover";
  if (score > best) {
    best = score;
    localStorage.setItem(STORAGE_KEY, String(best));
  }
  updateHUD();

  overlayTitle.textContent = "Harmony Faded";
  overlayDesc.textContent = "The lanterns drifted past the frost line. Ready for another chorus?";
  finalScoreValue.textContent = score;
  finalScoreWrap.hidden = false;
  startBtn.textContent = "Play Again";
  pauseBtn.disabled = true;
  overlay.classList.remove("hidden");
}

function handlePointer(clientX, clientY) {
  if (state !== "playing") return;

  for (let i = lanterns.length - 1; i >= 0; i--) {
    const l = lanterns[i];
    const dx = clientX - l.x;
    const dy = clientY - l.y;
    if (dx * dx + dy * dy <= (l.r + 12) * (l.r + 12)) {
      lanterns.splice(i, 1);
      score += l.points * combo;
      combo = Math.min(combo + 1, 8);
      if (score > best) {
        best = score;
        localStorage.setItem(STORAGE_KEY, String(best));
      }
      createBurst(l.x, l.y, l.type === "frost" ? "#7cd4f0" : "#f7c96b");
      updateHUD();
      return;
    }
  }

  // Missed click resets combo softly
  if (combo > 1) {
    combo = 1;
    updateHUD();
  }
}

function update(dt) {
  // Always drift snow for lively atmosphere
  for (const s of snowflakes) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.y > height + 5) {
      s.y = -5;
      s.x = Math.random() * width;
    }
    if (s.x < -5) s.x = width + 5;
    if (s.x > width + 5) s.x = -5;
  }

  // Update burst particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96;
    p.vy *= 0.96;
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
    }
  }

  if (state !== "playing") return;

  spawnTimer -= dt;
  const interval = Math.max(0.55, 1.35 - score * 0.0012);
  if (spawnTimer <= 0) {
    spawnLantern();
    spawnTimer = interval;
  }

  const lineY = frostLineY();
  for (let i = lanterns.length - 1; i >= 0; i--) {
    const l = lanterns[i];
    l.swayPhase += dt * 1.8;
    l.y += l.vy * dt;
    l.x += Math.sin(l.swayPhase) * l.swayAmp * dt;

    if (l.y - l.r > lineY) {
      lanterns.splice(i, 1);
      combo = 1;
      lives -= 1;
      createBurst(l.x, lineY, "#ff7b8a");
      updateHUD();
      if (lives <= 0) {
        endGame();
        return;
      }
    }
  }
}

function drawBackground() {
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "#07111e");
  grad.addColorStop(0.65, "#10233a");
  grad.addColorStop(1, "#183352");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Snowflakes
  for (const s of snowflakes) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(220, 240, 255, ${s.alpha})`;
    ctx.fill();
  }

  // Frost line
  const lineY = frostLineY();
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, lineY);
  ctx.lineTo(width, lineY);
  ctx.strokeStyle = "rgba(124, 212, 240, 0.35)";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.stroke();
  ctx.restore();
}

function drawLantern(l) {
  const isFrost = l.type === "frost";
  const glowColor = isFrost ? "rgba(124, 212, 240, 0.45)" : "rgba(247, 201, 107, 0.45)";
  const bodyColor = isFrost ? "#7cd4f0" : "#f7c96b";
  const coreColor = isFrost ? "#e6faff" : "#fff4cf";

  // Soft outer glow
  const glow = ctx.createRadialGradient(l.x, l.y, l.r * 0.2, l.x, l.y, l.r * 2.1);
  glow.addColorStop(0, glowColor);
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(l.x, l.y, l.r * 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Lantern string
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(l.x, l.y - l.r - 12);
  ctx.lineTo(l.x, l.y - l.r);
  ctx.stroke();

  // Lantern body
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.ellipse(l.x, l.y, l.r * 0.82, l.r, 0, 0, Math.PI * 2);
  ctx.fill();

  // Inner bright core
  ctx.fillStyle = coreColor;
  ctx.beginPath();
  ctx.ellipse(l.x, l.y + 2, l.r * 0.4, l.r * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Top cap
  ctx.fillStyle = "#0b1626";
  ctx.fillRect(l.x - l.r * 0.35, l.y - l.r - 3, l.r * 0.7, 5);
}

function drawParticles() {
  for (const p of particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function loop(now) {
  const dt = Math.min((now - lastTime) / 1000 || 0, 0.05);
  lastTime = now;

  update(dt);
  drawBackground();
  for (const l of lanterns) drawLantern(l);
  drawParticles();

  requestAnimationFrame(loop);
}

// Event listeners
window.addEventListener("resize", resize);

canvas.addEventListener("pointerdown", (e) => {
  handlePointer(e.clientX, e.clientY);
});

startBtn.addEventListener("click", () => {
  if (state === "paused") {
    togglePause();
  } else {
    startGame();
  }
});

pauseBtn.addEventListener("click", togglePause);
restartBtn.addEventListener("click", startGame);

window.addEventListener("keydown", (e) => {
  if (e.code === "Space" && (state === "playing" || state === "paused")) {
    e.preventDefault();
    togglePause();
  }
});

// Init
resize();
lastTime = performance.now();
requestAnimationFrame(loop);

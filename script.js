const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const levelEl = document.getElementById("level");
const scoreEl = document.getElementById("score");
const comboEl = document.getElementById("combo");
const energyEl = document.getElementById("energy");
const litEl = document.getElementById("lit");
const livesEl = document.getElementById("lives");
const bestEl = document.getElementById("best");
const tutorialBanner = document.getElementById("tutorial-banner");
const tutorialText = document.getElementById("tutorial-text");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayDesc = document.getElementById("overlay-desc");
const finalScoreWrap = document.getElementById("final-score");
const finalScoreValue = document.getElementById("final-score-value");
const startBtn = document.getElementById("start-btn");
const helpBtn = document.getElementById("help-btn");
const helpModal = document.getElementById("help-modal");
const closeHelpBtn = document.getElementById("close-help-btn");
const freezeBtn = document.getElementById("freeze-btn");
const pauseBtn = document.getElementById("pause-btn");
const restartBtn = document.getElementById("restart-btn");

const STORAGE_KEY = "freeze-lantern-choirs-best";

const LANTERN_PALETTE = [
  { name: "gold", body: "#f7c96b", glow: "rgba(247, 201, 107, 0.5)", core: "#fff7dc", points: 10 },
  { name: "frost", body: "#7cd4f0", glow: "rgba(124, 212, 240, 0.5)", core: "#ecfbff", points: 25 },
  { name: "violet", body: "#c084fc", glow: "rgba(192, 132, 252, 0.5)", core: "#f5e8ff", points: 20 },
  { name: "rose", body: "#fb7185", glow: "rgba(251, 113, 133, 0.5)", core: "#ffe8ec", points: 15 },
  { name: "emerald", body: "#6ee7b7", glow: "rgba(110, 231, 183, 0.5)", core: "#e6fff4", points: 30 }
];

let width = 0;
let height = 0;
let dpr = 1;

let state = "menu"; // "menu" | "playing" | "paused" | "gameover"
let level = 1;
let tutorialStep = 0; // 0: freeze a choir, 1: click a frozen lantern, 2: done
let score = 0;
let combo = 1;
let lives = 3;
let freezeEnergy = 100;
const FREEZE_COST = 30;
let best = Number(localStorage.getItem(STORAGE_KEY) || 0);

let lanterns = [];
let particles = [];
let floatingTexts = [];
let obstacles = [];
let snowflakes = [];

// Lightweight Web Audio API synthesizer for choir chimes & feedback
let audioCtx = null;
const CHIME_NOTES = {
  gold: 523.25,    // C5
  rose: 587.33,    // D5
  violet: 659.25,  // E5
  frost: 783.99,   // G5
  emerald: 880.0   // A5
};

function getAudio() {
  if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration = 0.45, type = "sine", gainPeak = 0.12) {
  const ctxAudio = getAudio();
  if (!ctxAudio) return;
  const now = ctxAudio.currentTime;
  const osc = ctxAudio.createOscillator();
  const gain = ctxAudio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
  osc.connect(gain);
  gain.connect(ctxAudio.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playChime(colorName, isFrozen = false) {
  const base = CHIME_NOTES[colorName] || 523.25;
  playTone(base, 0.55, "sine", 0.11);
  if (isFrozen) {
    playTone(base * 1.5, 0.65, "triangle", 0.07);
  }
}

function playFreezeSound() {
  playTone(987.77, 0.35, "triangle", 0.08);
  setTimeout(() => playTone(659.25, 0.45, "sine", 0.07), 60);
}

function playWinSound() {
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    setTimeout(() => playTone(freq, 0.85, "sine", 0.1), i * 110);
  });
}

function playFailSound() {
  playTone(329.63, 0.45, "triangle", 0.08);
  setTimeout(() => playTone(261.63, 0.65, "sine", 0.09), 160);
}

function addFloatingText(x, y, text, color = "#fff4cf") {
  floatingTexts.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
}
let ambientLanterns = [];
let stars = [];
let spawnTimer = 0;
let lastTime = 0;
let sceneTime = 0;

// Sample player character (Lantern Keeper) with smooth 4-way movement
const keys = { left: false, right: false, up: false, down: false };
const player = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  facing: 1,
  speed: 320,
  accel: 1800,
  friction: 0.86,
  bobPhase: 0,
  initialized: false
};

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

  initRoomScene();
  if (!player.initialized) {
    player.x = width / 2;
    player.y = frostLineY();
    player.initialized = true;
  } else {
    player.x = Math.max(50, Math.min(width - 50, player.x));
    player.y = Math.max(110, Math.min(frostLineY(), player.y));
  }
  if (snowflakes.length === 0) {
    initSnow();
  }
}

function initRoomScene() {
  const count = Math.max(7, Math.min(12, Math.floor(width / 130)));
  ambientLanterns = Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const x = width * (0.08 + t * 0.84);
    const archDrop = Math.sin(t * Math.PI) * 42;
    return {
      x,
      ropeLen: 50 + (i % 3) * 26 + archDrop,
      r: 10 + (i % 3) * 3.5,
      phase: i * 0.9,
      color: LANTERN_PALETTE[i % LANTERN_PALETTE.length],
      lit: false,
      lightAnim: 0
    };
  });
  updateHUD();

  stars = Array.from({ length: 28 }, () => ({
    x: 0.32 + Math.random() * 0.36,
    y: 0.1 + Math.random() * 0.45,
    r: 0.8 + Math.random() * 1.4,
    phase: Math.random() * Math.PI * 2
  }));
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

const PATTERNS = ["sway", "sine", "spiral", "zigzag"];
let nextGroupId = 1;

function spawnLantern() {
  // Higher chance of synchronized choir formations in Level 2
  const choirChance = level >= 2 ? 0.45 : 0.25;
  if (Math.random() < choirChance) {
    spawnChoirGroup();
    return;
  }

  const color = LANTERN_PALETTE[Math.floor(Math.random() * LANTERN_PALETTE.length)];
  const pattern = PATTERNS[Math.floor(Math.random() * PATTERNS.length)];
  const radius = color.name === "emerald" ? 22 : 25 + Math.random() * 5;
  const margin = 90;
  const x = margin + Math.random() * Math.max(40, width - margin * 2);
  const speedBase = (level >= 2 ? 58 : 44) + Math.min(score * 0.08, 55);

  lanterns.push({
    x,
    baseX: x,
    y: -radius - 20,
    r: radius,
    vy: speedBase + Math.random() * 24,
    age: 0,
    pattern,
    swayPhase: Math.random() * Math.PI * 2,
    swayAmp: pattern === "sine" ? 55 + Math.random() * 35 : 22 + Math.random() * 22,
    swayFreq: pattern === "zigzag" ? 2.4 : 1.5 + Math.random() * 0.8,
    pulsePhase: Math.random() * Math.PI * 2,
    groupId: null,
    color,
    points: color.points
  });
}

const CHOIR_RHYTHMS = [
  { name: "Adagio", pattern: "sway", speedMult: 0.78, swayAmp: 36, swayFreq: 1.05 },
  { name: "Andante", pattern: "sine", speedMult: 1.0, swayAmp: 58, swayFreq: 1.65 },
  { name: "Allegro", pattern: "zigzag", speedMult: 1.25, swayAmp: 44, swayFreq: 2.35 },
  { name: "Waltz", pattern: "spiral", speedMult: 0.92, swayAmp: 48, swayFreq: 1.85 }
];

function spawnChoirGroup() {
  const groupId = nextGroupId++;
  const color = LANTERN_PALETTE[Math.floor(Math.random() * LANTERN_PALETTE.length)];
  const rhythm = CHOIR_RHYTHMS[groupId % CHOIR_RHYTHMS.length];
  const margin = 150;
  const centerX = margin + Math.random() * Math.max(40, width - margin * 2);
  const baseSpeed = (level >= 2 ? 52 : 42) + Math.min(score * 0.07, 48);
  const speed = baseSpeed * rhythm.speedMult;
  const offsets = [-68, 0, 68];

  offsets.forEach((dx, idx) => {
    lanterns.push({
      x: centerX + dx,
      baseX: centerX + dx,
      y: -40 - Math.abs(idx - 1) * 28,
      r: idx === 1 ? 26 : 21,
      vy: speed,
      age: 0,
      pattern: rhythm.pattern,
      rhythmName: rhythm.name,
      swayPhase: idx * 0.25,
      swayAmp: rhythm.swayAmp,
      swayFreq: rhythm.swayFreq,
      pulsePhase: idx * 0.7,
      groupId,
      color,
      points: color.points + 5
    });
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

function lightUpByColor(colorName) {
  let litAny = false;
  for (const al of ambientLanterns) {
    if (!al.lit && al.color.name === colorName) {
      al.lit = true;
      al.lightAnim = 1;
      createBurst(al.x, al.ropeLen, al.color.body);
      litAny = true;
    }
  }
  if (litAny) {
    updateHUD();
    if (state === "playing" && ambientLanterns.length > 0 && ambientLanterns.every((al) => al.lit)) {
      winGame();
    }
  }
}

function winGame() {
  state = "gameover";

  // Efficiency bonus for remaining lives and freeze energy
  const livesBonus = lives * 100;
  const energyBonus = Math.floor(freezeEnergy) * 2;
  const totalBonus = livesBonus + energyBonus;
  score += totalBonus;

  if (score > best) {
    best = score;
    localStorage.setItem(STORAGE_KEY, String(best));
  }
  updateHUD();
  hideTutorial();

  for (const al of ambientLanterns) {
    createBurst(al.x, al.ropeLen, al.color.body);
  }

  playWinSound();
  overlayTitle.textContent = "Choir Awakened!";
  overlayDesc.textContent = `Every lantern is lit! Efficiency bonus: +${totalBonus} (${livesBonus} lives + ${energyBonus} energy).`;
  finalScoreValue.textContent = score;
  finalScoreWrap.hidden = false;
  startBtn.textContent = "Play Again";
  freezeBtn.disabled = true;
  pauseBtn.disabled = true;
  overlay.classList.remove("is-failure");
  overlay.classList.add("is-victory");
  overlay.classList.remove("hidden");
}

function updateHUD() {
  if (levelEl) levelEl.textContent = level;
  scoreEl.textContent = score;
  comboEl.textContent = `x${combo}`;
  if (energyEl) {
    energyEl.textContent = `${Math.floor(freezeEnergy)}%`;
  }
  if (litEl) {
    const litCount = ambientLanterns.filter((al) => al.lit).length;
    litEl.textContent = `${litCount}/${ambientLanterns.length}`;
  }
  livesEl.textContent = lives;
  bestEl.textContent = best;
}

function showTutorial(message) {
  if (!tutorialBanner || !tutorialText) return;
  tutorialText.innerHTML = message;
  tutorialBanner.hidden = false;
}

function hideTutorial() {
  if (tutorialBanner) tutorialBanner.hidden = true;
}

function completeTutorial() {
  if (level !== 1) return;
  tutorialStep = 2;
  showTutorial("Tutorial Complete! <strong>Level 2</strong> — multiple choirs awaken!");
  setTimeout(() => {
    if (state === "playing") {
      level = 2;
      updateHUD();
      hideTutorial();
      // Launch two simultaneous moving choir systems and shadow obstacles for Level 2
      initObstacles();
      spawnChoirGroup();
      spawnChoirGroup();
      spawnTimer = 0.85;
    }
  }, 1800);
}

function initObstacles() {
  obstacles = [
    { x: width * 0.28, y: height * 0.42, w: 100, h: 34, vx: 48 },
    { x: width * 0.72, y: height * 0.58, w: 115, h: 36, vx: -56 }
  ];
}

function startGame() {
  level = 1;
  tutorialStep = 0;
  score = 0;
  combo = 1;
  lives = 3;
  freezeEnergy = 100;
  lanterns = [];
  particles = [];
  obstacles = [];
  for (const al of ambientLanterns) {
    al.lit = false;
    al.lightAnim = 0;
  }
  spawnTimer = 2.0;
  state = "playing";

  // Spawn an easy starter choir group for the Level 1 tutorial
  spawnChoirGroup();
  showTutorial('Level 1: Press <strong>F</strong> or click <strong>Freeze</strong> to lock the lantern choir!');

  updateHUD();
  overlay.classList.remove("is-victory", "is-failure");
  overlay.classList.add("hidden");
  freezeBtn.disabled = false;
  pauseBtn.disabled = false;
  restartBtn.disabled = false;
  freezeBtn.textContent = "Freeze (F)";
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

  playFailSound();
  overlayTitle.textContent = "Harmony Faded";
  overlayDesc.textContent = "The lanterns drifted past the frost line. Ready for another chorus?";
  finalScoreValue.textContent = score;
  finalScoreWrap.hidden = false;
  startBtn.textContent = "Try Again";
  freezeBtn.disabled = true;
  pauseBtn.disabled = true;
  hideTutorial();
  overlay.classList.remove("is-victory");
  overlay.classList.add("is-failure");
  overlay.classList.remove("hidden");
}

function handlePointer(clientX, clientY) {
  if (state !== "playing") return;

  // Slowly recharge freeze energy in Level 2
  if (level >= 2 && freezeEnergy < 100) {
    freezeEnergy = Math.min(100, freezeEnergy + 9 * dt);
    if (energyEl) energyEl.textContent = `${Math.floor(freezeEnergy)}%`;
  }

  // Check if a moving shadow obstacle blocks the click
  for (const ob of obstacles) {
    const insideX = clientX >= ob.x - ob.w / 2 && clientX <= ob.x + ob.w / 2;
    const insideY = clientY >= ob.y - ob.h / 2 && clientY <= ob.y + ob.h / 2;
    if (insideX && insideY) {
      createBurst(clientX, clientY, "#64748b");
      if (combo > 1) {
        combo = 1;
        updateHUD();
      }
      return;
    }
  }

  for (let i = lanterns.length - 1; i >= 0; i--) {
    const l = lanterns[i];
    const dx = clientX - l.x;
    const dy = clientY - l.y;
    if (dx * dx + dy * dy <= (l.r + 12) * (l.r + 12)) {
      lanterns.splice(i, 1);
      const isFrozen = l.frozenTime > 0;
      const precisionBonus = isFrozen ? 20 : 0;
      const earned = (l.points + precisionBonus) * combo;
      score += earned;
      combo = Math.min(combo + 1, 8);
      if (level >= 2) {
        freezeEnergy = Math.min(100, freezeEnergy + 10);
      }
      if (score > best) {
        best = score;
        localStorage.setItem(STORAGE_KEY, String(best));
      }
      createBurst(l.x, l.y, l.color.body);
      playChime(l.color.name, isFrozen);
      addFloatingText(l.x, l.y - 12, isFrozen ? `+${earned} ✦` : `+${earned}`, l.color.core);
      lightUpByColor(l.color.name);
      if (level === 1 && tutorialStep === 1 && isFrozen) {
        completeTutorial();
      }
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

function updatePlayer(dt) {
  let inputX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  let inputY = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);

  // Normalize diagonal input so moving diagonally isn't faster
  if (inputX !== 0 && inputY !== 0) {
    const inv = 1 / Math.SQRT2;
    inputX *= inv;
    inputY *= inv;
  }

  if (inputX !== 0) {
    player.vx += inputX * player.accel * dt;
    player.facing = inputX > 0 ? 1 : -1;
  } else {
    player.vx *= Math.pow(player.friction, dt * 60);
    if (Math.abs(player.vx) < 2) player.vx = 0;
  }

  if (inputY !== 0) {
    player.vy += inputY * player.accel * dt;
  } else {
    player.vy *= Math.pow(player.friction, dt * 60);
    if (Math.abs(player.vy) < 2) player.vy = 0;
  }

  // Clamp total speed
  const speedMag = Math.hypot(player.vx, player.vy);
  if (speedMag > player.speed) {
    const scale = player.speed / speedMag;
    player.vx *= scale;
    player.vy *= scale;
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Keep player inside the room boundaries
  const padX = Math.min(72, width * 0.08) + 28;
  const minY = 110;
  const maxY = frostLineY();

  if (player.x < padX) {
    player.x = padX;
    player.vx = 0;
  } else if (player.x > width - padX) {
    player.x = width - padX;
    player.vx = 0;
  }

  if (player.y < minY) {
    player.y = minY;
    player.vy = 0;
  } else if (player.y > maxY) {
    player.y = maxY;
    player.vy = 0;
  }

  const moveRatio = Math.min(1, speedMag / player.speed);
  player.bobPhase += dt * (2.5 + moveRatio * 6);
}

const FREEZE_DURATION = 4;

function triggerFreeze() {
  if (state !== "playing") return;

  // Slowly recharge freeze energy in Level 2
  if (level >= 2 && freezeEnergy < 100) {
    freezeEnergy = Math.min(100, freezeEnergy + 9 * dt);
    if (energyEl) energyEl.textContent = `${Math.floor(freezeEnergy)}%`;
  }
  if (level >= 2 && freezeEnergy < FREEZE_COST) return;
  const active = lanterns.filter((l) => !l.frozenTime || l.frozenTime <= 0);
  if (active.length === 0) return;

  if (level >= 2) {
    freezeEnergy = Math.max(0, freezeEnergy - FREEZE_COST);
    updateHUD();
  }

  // Prefer freezing a moving choir group closest to the frost line, otherwise lowest lantern
  active.sort((a, b) => b.y - a.y);
  const target = active.find((l) => l.groupId != null) || active[0];

  if (target.groupId != null) {
    for (const l of lanterns) {
      if (l.groupId === target.groupId) {
        l.frozenTime = FREEZE_DURATION;
        createBurst(l.x, l.y, "#7cd4f0");
      }
    }
  } else {
    target.frozenTime = FREEZE_DURATION;
    createBurst(target.x, target.y, "#7cd4f0");
  }
  playFreezeSound();
  lightUpByColor("frost");
  addFloatingText(target.x, target.y - target.r - 12, "FROZEN!", "#b8f1ff");
  if (level === 1 && tutorialStep === 0) {
    tutorialStep = 1;
    showTutorial("Great! Now <strong>click a frozen lantern</strong> while others keep moving.");
  }

  freezeBtn.disabled = true;
  freezeBtn.textContent = "Frozen...";
  setTimeout(() => {
    if (state === "playing") {
      freezeBtn.disabled = false;
      freezeBtn.textContent = "Freeze (F)";
    }
  }, FREEZE_DURATION * 1000);
}

function update(dt) {
  sceneTime += dt;
  updatePlayer(dt);

  // Smoothly animate lighting-up pulse on room lanterns
  for (const al of ambientLanterns) {
    if (al.lightAnim > 0) {
      al.lightAnim = Math.max(0, al.lightAnim - dt * 1.4);
    }
  }

  // Always drift snow / magical motes for lively atmosphere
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

  // Update floating score/feedback popups
  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i];
    ft.y -= 42 * dt;
    ft.life -= dt;
    if (ft.life <= 0) {
      floatingTexts.splice(i, 1);
    }
  }

  if (state !== "playing") return;

  // Slowly recharge freeze energy in Level 2
  if (level >= 2 && freezeEnergy < 100) {
    freezeEnergy = Math.min(100, freezeEnergy + 9 * dt);
    if (energyEl) energyEl.textContent = `${Math.floor(freezeEnergy)}%`;
  }

  // Move shadow obstacles smoothly across the room
  if (obstacles.length > 0) {
    const minObX = 90;
    const maxObX = width - 90;
    for (const ob of obstacles) {
      ob.x += ob.vx * dt;
      if (ob.x - ob.w / 2 < minObX) {
        ob.x = minObX + ob.w / 2;
        ob.vx = Math.abs(ob.vx);
      } else if (ob.x + ob.w / 2 > maxObX) {
        ob.x = maxObX - ob.w / 2;
        ob.vx = -Math.abs(ob.vx);
      }
    }
  }

  spawnTimer -= dt;
  const baseInterval = level >= 2 ? 1.25 : 1.6;
  const interval = Math.max(0.7, baseInterval - score * 0.0009);
  if (spawnTimer <= 0) {
    spawnLantern();
    spawnTimer = interval;
  }

  const lineY = frostLineY();
  const minX = 56;
  const maxX = width - 56;

  for (let i = lanterns.length - 1; i >= 0; i--) {
    const l = lanterns[i];
    if (l.frozenTime > 0) {
      l.frozenTime -= dt;
      if (l.frozenTime <= 0) {
        l.frozenTime = 0;
      }
      continue;
    }
    l.age += dt;
    const t = l.age * l.swayFreq + l.swayPhase;

    if (l.pattern === "sine") {
      l.x = l.baseX + Math.sin(t) * l.swayAmp;
      l.y += l.vy * dt;
    } else if (l.pattern === "spiral") {
      l.x = l.baseX + Math.cos(t * 1.4) * (l.swayAmp * 0.9);
      l.y += (l.vy + Math.sin(t * 1.4) * 32) * dt;
    } else if (l.pattern === "zigzag") {
      const tri = (2 / Math.PI) * Math.asin(Math.sin(t));
      l.x = l.baseX + tri * (l.swayAmp * 1.3);
      l.y += l.vy * dt;
    } else {
      // Gentle sway
      l.x = l.baseX + Math.sin(t * 0.85) * l.swayAmp;
      l.y += l.vy * dt;
    }

    // Keep lanterns comfortably inside the room width
    l.x = Math.max(minX, Math.min(maxX, l.x));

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
  // Dark magical room wall gradient
  const wallGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.4,
    Math.min(width, height) * 0.08,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78
  );
  wallGrad.addColorStop(0, "#17253b");
  wallGrad.addColorStop(0.5, "#0d1626");
  wallGrad.addColorStop(1, "#060b14");
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, width, height);

  // Arched magical window in the center
  const winW = Math.min(340, width * 0.38);
  const winH = Math.min(height * 0.62, 460);
  const winX = (width - winW) / 2;
  const winY = height * 0.14;
  const archR = winW / 2;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(winX, winY + winH);
  ctx.lineTo(winX, winY + archR);
  ctx.arc(width / 2, winY + archR, archR, Math.PI, 0, false);
  ctx.lineTo(winX + winW, winY + winH);
  ctx.closePath();

  // Night sky inside window
  const skyGrad = ctx.createLinearGradient(0, winY, 0, winY + winH);
  skyGrad.addColorStop(0, "#050d1a");
  skyGrad.addColorStop(0.6, "#102442");
  skyGrad.addColorStop(1, "#1e3a5f");
  ctx.fillStyle = skyGrad;
  ctx.fill();

  // Soft moonlight clipped to window
  ctx.clip();
  const moonX = width / 2 + winW * 0.18;
  const moonY = winY + archR * 0.78;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 120);
  moonGlow.addColorStop(0, "rgba(220, 240, 255, 0.35)");
  moonGlow.addColorStop(1, "transparent");
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 120, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#e8f4ff";
  ctx.beginPath();
  ctx.arc(moonX, moonY, 22, 0, Math.PI * 2);
  ctx.fill();

  // Twinkling stars in the window
  for (const st of stars) {
    const twinkle = 0.45 + 0.55 * Math.sin(sceneTime * 1.6 + st.phase);
    ctx.fillStyle = `rgba(235, 246, 255, ${twinkle * 0.85})`;
    ctx.beginPath();
    ctx.arc(st.x * width, st.y * height, st.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle window mullions
  ctx.strokeStyle = "rgba(10, 18, 30, 0.75)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(width / 2, winY);
  ctx.lineTo(width / 2, winY + winH);
  ctx.moveTo(winX, winY + winH * 0.55);
  ctx.lineTo(winX + winW, winY + winH * 0.55);
  ctx.stroke();
  ctx.restore();

  // Window frame outline
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(winX, winY + winH);
  ctx.lineTo(winX, winY + archR);
  ctx.arc(width / 2, winY + archR, archR, Math.PI, 0, false);
  ctx.lineTo(winX + winW, winY + winH);
  ctx.strokeStyle = "rgba(124, 212, 240, 0.2)";
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();

  // Wooden/stone room floor
  const floorY = frostLineY();
  const floorGrad = ctx.createLinearGradient(0, floorY, 0, height);
  floorGrad.addColorStop(0, "#101a2c");
  floorGrad.addColorStop(1, "#050911");
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY, width, height - floorY);

  // Subtle moonlight reflection on the floor
  const reflectGrad = ctx.createRadialGradient(
    width / 2,
    floorY + 18,
    10,
    width / 2,
    floorY + 30,
    winW * 0.65
  );
  reflectGrad.addColorStop(0, "rgba(124, 212, 240, 0.14)");
  reflectGrad.addColorStop(1, "transparent");
  ctx.fillStyle = reflectGrad;
  ctx.fillRect(0, floorY, width, height - floorY);

  // Side room pillars
  const pillarW = Math.min(72, width * 0.08);
  const pillarGrad = ctx.createLinearGradient(0, 0, pillarW, 0);
  pillarGrad.addColorStop(0, "#050a12");
  pillarGrad.addColorStop(1, "#121f33");
  ctx.fillStyle = pillarGrad;
  ctx.fillRect(0, 0, pillarW, floorY);

  const rightPillarGrad = ctx.createLinearGradient(width - pillarW, 0, width, 0);
  rightPillarGrad.addColorStop(0, "#121f33");
  rightPillarGrad.addColorStop(1, "#050a12");
  ctx.fillStyle = rightPillarGrad;
  ctx.fillRect(width - pillarW, 0, pillarW, floorY);

  // Hanging magical room lanterns (decorative, gently swaying)
  for (const al of ambientLanterns) {
    const sway = Math.sin(sceneTime * 1.1 + al.phase) * 6;
    const pulse = 0.85 + 0.15 * Math.sin(sceneTime * 2.1 + al.phase);
    const lx = al.x + sway;
    const ly = al.ropeLen;

    // Hanging cord
    ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(al.x, 0);
    ctx.lineTo(lx, ly - al.r);
    ctx.stroke();

    // Hanging lantern glow (dim when waiting for condition, radiant when lit)
    const litBoost = al.lit ? 1 + al.lightAnim * 0.9 : 0.18;
    const glowR = al.r * (al.lit ? 5.8 : 2.6) * pulse * litBoost;
    const glow = ctx.createRadialGradient(lx, ly, al.r * 0.2, lx, ly, glowR);
    glow.addColorStop(0, al.lit ? al.color.glow : "rgba(180, 200, 225, 0.12)");
    glow.addColorStop(1, "transparent");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx, ly, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Lantern glass body
    ctx.save();
    ctx.globalAlpha = al.lit ? 1 : 0.32;
    ctx.fillStyle = al.color.body;
    ctx.beginPath();
    ctx.ellipse(lx, ly, al.r * 0.72, al.r, 0, 0, Math.PI * 2);
    ctx.fill();

    // Bright candle core
    ctx.fillStyle = al.lit ? al.color.core : "rgba(220, 230, 245, 0.35)";
    ctx.beginPath();
    ctx.arc(lx, ly + 1, al.r * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Floating magical dust motes / snow
  for (const s of snowflakes) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(225, 242, 255, ${s.alpha * 0.75})`;
    ctx.fill();
  }

  // Frost line marking the floor edge
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  ctx.lineTo(width, floorY);
  ctx.strokeStyle = "rgba(124, 212, 240, 0.38)";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.stroke();
  ctx.restore();
}

function drawLantern(l) {
  const pulse = 0.9 + 0.14 * Math.sin(sceneTime * 3 + (l.pulsePhase || 0));
  const glowR = l.r * 2.5 * pulse;

  // Soft outer glow
  const glow = ctx.createRadialGradient(l.x, l.y, l.r * 0.2, l.x, l.y, glowR);
  glow.addColorStop(0, l.color.glow);
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(l.x, l.y, glowR, 0, Math.PI * 2);
  ctx.fill();

  // Lantern string
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(l.x, l.y - l.r - 12);
  ctx.lineTo(l.x, l.y - l.r);
  ctx.stroke();

  // Lantern body
  ctx.fillStyle = l.color.body;
  ctx.beginPath();
  ctx.ellipse(l.x, l.y, l.r * 0.82, l.r, 0, 0, Math.PI * 2);
  ctx.fill();

  // Inner bright core
  ctx.fillStyle = l.color.core;
  ctx.beginPath();
  ctx.ellipse(l.x, l.y + 2, l.r * 0.4, l.r * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Top cap
  ctx.fillStyle = "#0b1626";
  ctx.fillRect(l.x - l.r * 0.35, l.y - l.r - 3, l.r * 0.7, 5);

  // Crystalline frost ring when frozen
  if (l.frozenTime > 0) {
    const ratio = Math.max(0, l.frozenTime / FREEZE_DURATION);
    ctx.save();
    ctx.strokeStyle = "#b8f1ff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(l.x, l.y, l.r + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
    ctx.restore();
  }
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

function drawPlayer() {
  const bob = Math.sin(player.bobPhase) * (Math.abs(player.vx) > 20 ? 3.5 : 1.5);
  const px = player.x;
  const py = player.y + bob;
  const f = player.facing;

  // Soft ground shadow
  const shadowScale = Math.max(0.45, 1 - (frostLineY() - player.y) / 140);
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.ellipse(px, frostLineY() + 2, 20 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gentle frost aura behind player
  const aura = ctx.createRadialGradient(px, py - 28, 6, px, py - 28, 52);
  aura.addColorStop(0, "rgba(124, 212, 240, 0.2)");
  aura.addColorStop(1, "transparent");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(px, py - 28, 52, 0, Math.PI * 2);
  ctx.fill();

  // Cloak body
  ctx.fillStyle = "#1f3a5c";
  ctx.beginPath();
  ctx.moveTo(px, py - 46);
  ctx.quadraticCurveTo(px - 22, py - 20, px - 18, py);
  ctx.lineTo(px + 18, py);
  ctx.quadraticCurveTo(px + 22, py - 20, px, py - 46);
  ctx.closePath();
  ctx.fill();

  // Frost trim along scarf
  ctx.fillStyle = "#7cd4f0";
  ctx.beginPath();
  ctx.ellipse(px, py - 38, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hood / Head
  ctx.fillStyle = "#2b4f7a";
  ctx.beginPath();
  ctx.arc(px, py - 50, 12, 0, Math.PI * 2);
  ctx.fill();

  // Glowing eyes facing movement direction
  ctx.fillStyle = "#fff4cf";
  ctx.beginPath();
  ctx.arc(px + f * 4, py - 51, 2, 0, Math.PI * 2);
  ctx.arc(px + f * 9, py - 51, 1.6, 0, Math.PI * 2);
  ctx.fill();

  // Handheld lantern with smooth sway
  const handX = px + f * 22;
  const handY = py - 24 + Math.sin(sceneTime * 3.2) * 2 - player.vx * 0.01;
  const lGlow = ctx.createRadialGradient(handX, handY, 2, handX, handY, 34);
  lGlow.addColorStop(0, "rgba(247, 201, 107, 0.55)");
  lGlow.addColorStop(1, "transparent");
  ctx.fillStyle = lGlow;
  ctx.beginPath();
  ctx.arc(handX, handY, 34, 0, Math.PI * 2);
  ctx.fill();

  // Arm/handle to lantern
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px + f * 10, py - 32);
  ctx.lineTo(handX, handY - 6);
  ctx.stroke();

  // Lantern core
  ctx.fillStyle = "#f7c96b";
  ctx.beginPath();
  ctx.ellipse(handX, handY, 5.5, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff9e2";
  ctx.beginPath();
  ctx.arc(handX, handY, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawChoirLinks() {
  const groups = new Map();
  for (const l of lanterns) {
    if (l.groupId == null) continue;
    if (!groups.has(l.groupId)) groups.set(l.groupId, []);
    groups.get(l.groupId).push(l);
  }

  for (const members of groups.values()) {
    if (members.length < 2) continue;
    members.sort((a, b) => a.x - b.x);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(members[0].x, members[0].y);
    for (let i = 1; i < members.length; i++) {
      ctx.lineTo(members[i].x, members[i].y);
    }
    ctx.strokeStyle = members[0].color.glow;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 6]);
    ctx.stroke();
    ctx.restore();
  }
}

function drawObstacles() {
  for (const ob of obstacles) {
    ctx.save();
    ctx.fillStyle = "rgba(10, 14, 24, 0.78)";
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.lineWidth = 2;

    const r = ob.h / 2;
    ctx.beginPath();
    ctx.roundRect(ob.x - ob.w / 2, ob.y - ob.h / 2, ob.w, ob.h, r);
    ctx.fill();
    ctx.stroke();

    // Subtle mist highlight
    ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
    ctx.beginPath();
    ctx.roundRect(ob.x - ob.w * 0.38, ob.y - ob.h * 0.32, ob.w * 0.76, ob.h * 0.28, r * 0.5);
    ctx.fill();
    ctx.restore();
  }
}

function drawFloatingTexts() {
  ctx.save();
  ctx.font = "700 16px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  for (const ft of floatingTexts) {
    const alpha = Math.max(0, ft.life / ft.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.restore();
}

function loop(now) {
  const dt = Math.min((now - lastTime) / 1000 || 0, 0.05);
  lastTime = now;

  update(dt);
  drawBackground();
  drawPlayer();
  drawChoirLinks();
  for (const l of lanterns) drawLantern(l);
  drawObstacles();
  drawParticles();
  drawFloatingTexts();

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

function openHelp() {
  if (!helpModal) return;
  helpModal.classList.remove("hidden");
}

function closeHelp() {
  if (!helpModal) return;
  helpModal.classList.add("hidden");
}

helpBtn.addEventListener("click", openHelp);
closeHelpBtn.addEventListener("click", closeHelp);
helpModal.addEventListener("click", (e) => {
  if (e.target === helpModal) closeHelp();
});
freezeBtn.addEventListener("click", triggerFreeze);
pauseBtn.addEventListener("click", togglePause);
restartBtn.addEventListener("click", startGame);

window.addEventListener("keydown", (e) => {
  if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true;
  if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;
  if (e.code === "ArrowUp" || e.code === "KeyW") keys.up = true;
  if (e.code === "ArrowDown" || e.code === "KeyS") keys.down = true;
  if (e.code === "KeyF" && state === "playing" && !freezeBtn.disabled) {
    triggerFreeze();
  }

  if (
    ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.code)
  ) {
    e.preventDefault();
  }

  if (e.code === "Escape") closeHelp();

  if (e.code === "Space" && (state === "playing" || state === "paused")) {
    e.preventDefault();
    togglePause();
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
  if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
  if (e.code === "ArrowUp" || e.code === "KeyW") keys.up = false;
  if (e.code === "ArrowDown" || e.code === "KeyS") keys.down = false;
});

// Init
resize();
lastTime = performance.now();
requestAnimationFrame(loop);

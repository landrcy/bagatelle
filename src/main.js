import { BagatelleAudio } from './audio.js';
import { BagatelleRenderer } from './renderer.js';
import { BagatelleSim } from './sim.js';

const canvas = document.getElementById('game-canvas');
const hudScore = document.getElementById('hud-score');
const hudFrame = document.getElementById('hud-frame');
const hudMult = document.getElementById('hud-mult');
const modeBadge = document.getElementById('mode-badge');

const ballRackEl = document.getElementById('ball-rack');
const ballsLeftEl = document.getElementById('balls-left-label');
const ballNoteEl = document.getElementById('current-ball-note');

const tiltStatusEl = document.getElementById('tilt-status');
const tiltNeedleEl = document.getElementById('tilt-needle');
const nudgeDotsEl = document.getElementById('nudge-dots');

const seedLabelEl = document.getElementById('seed-label');
const bestMatchEl = document.getElementById('best-match');
const bestDailyEl = document.getElementById('best-daily');

const fittingsCountEl = document.getElementById('fittings-count');
const fittingsListEl = document.getElementById('fittings-list');
const toastBannerEl = document.getElementById('toast-banner');

const titleOverlay = document.getElementById('title-overlay');
const draftOverlay = document.getElementById('draft-overlay');
const draftEyebrow = document.getElementById('draft-eyebrow');
const draftScoreLine = document.getElementById('draft-score-line');
const draftChoicesEl = document.getElementById('draft-choices');
const pauseOverlay = document.getElementById('pause-overlay');
const gameoverOverlay = document.getElementById('gameover-overlay');
const endEyebrow = document.getElementById('end-eyebrow');
const endHeading = document.getElementById('end-heading');
const endScoreBig = document.getElementById('end-score-big');
const endBreakdown = document.getElementById('end-breakdown');

const btnMute = document.getElementById('btn-mute');
const btnPause = document.getElementById('btn-pause');
const btnRestart = document.getElementById('btn-restart');
const btnPlayMatch = document.getElementById('btn-play-match');
const btnPlayDaily = document.getElementById('btn-play-daily');
const btnPlayFree = document.getElementById('btn-play-free');
const btnResume = document.getElementById('btn-resume');
const btnMenu = document.getElementById('btn-menu');
const btnPlayAgain = document.getElementById('btn-play-again');
const btnEndMenu = document.getElementById('btn-end-menu');
const btnDeskNudgeL = document.getElementById('btn-desk-nudge-l');
const btnDeskNudgeR = document.getElementById('btn-desk-nudge-r');
const btnMobLeft = document.getElementById('btn-mob-left');
const btnMobLaunch = document.getElementById('btn-mob-launch');
const btnMobRight = document.getElementById('btn-mob-right');

const audio = new BagatelleAudio();
const renderer = new BagatelleRenderer(canvas);
let sim = null;

function syncUI(state) {
  if (!state) return;

  hudScore.textContent = state.score.toLocaleString();
  hudFrame.textContent = state.mode === 'free' ? `${state.frame} / ∞` : `${state.frame} / ${state.totalFrames}`;
  hudMult.textContent = `×${state.chimeMult}`;

  if (state.mode === 'daily') {
    modeBadge.textContent = `DAILY · ${state.dailyDate}`;
    seedLabelEl.textContent = state.dailyDate;
  } else if (state.mode === 'free') {
    modeBadge.textContent = 'FREE PARLOR';
    seedLabelEl.textContent = 'ENDLESS';
  } else {
    modeBadge.textContent = 'PARLOR MATCH';
    seedLabelEl.textContent = '3 FRAMES';
  }

  bestMatchEl.textContent = state.records.matchBest.toLocaleString();
  bestDailyEl.textContent = state.records.dailyBest.toLocaleString();

  // Ball rack
  ballsLeftEl.textContent = `${state.ballsLeft} LEFT`;
  ballNoteEl.textContent = state.ballNote;
  ballRackEl.innerHTML = '';
  state.rack.forEach((kind, idx) => {
    const orb = document.createElement('span');
    orb.className = `rack-orb ${kind}`;
    if (idx < state.rackIndex) orb.classList.add('used');
    else if (idx === state.rackIndex && state.phase !== 'title') orb.classList.add('active');
    orb.title = kind === 'crimson' ? 'Crimson Carom (2×)' : kind === 'brass' ? 'Heavy Brass Boule (1.5×)' : 'Ivory Ball (1×)';
    ballRackEl.appendChild(orb);
  });

  // Tilt status & nudge dots
  tiltStatusEl.textContent = state.tilted ? 'TILTED' : state.nudgesRemaining === 0 ? 'HAIRLINE' : 'STEADY';
  tiltStatusEl.style.color = state.tilted ? '#ff8478' : '';
  nudgeDotsEl.innerHTML = '';
  for (let i = 0; i < 2; i++) {
    const dot = document.createElement('span');
    dot.className = 'nudge-dot';
    if (state.tilted) dot.classList.add('tilted');
    else if (i < state.nudgesRemaining) dot.classList.add('active');
    nudgeDotsEl.appendChild(dot);
  }

  // Installed fittings
  fittingsCountEl.textContent = `${state.installedFittings.length} / 2`;
  if (state.installedFittings.length === 0) {
    fittingsListEl.innerHTML =
      '<div class="empty-fitting">Complete Frame 1 to bolt your first heirloom brass fitting onto the table.</div>';
  } else {
    fittingsListEl.innerHTML = '';
    for (const fit of state.installedFittings) {
      const card = document.createElement('div');
      card.className = 'fitting-pill';
      card.innerHTML = `<div class="fitting-pill-name">${fit.name}</div><div class="fitting-pill-desc">${fit.desc}</div>`;
      fittingsListEl.appendChild(card);
    }
  }

  // Overlays visibility
  titleOverlay.classList.toggle('hidden', state.phase !== 'title');
  draftOverlay.classList.toggle('hidden', state.phase !== 'draft');
  pauseOverlay.classList.toggle('hidden', state.phase !== 'paused');
  gameoverOverlay.classList.toggle('hidden', state.phase !== 'gameover');
}

function showDraft(payload) {
  draftEyebrow.textContent = `FRAME ${payload.frame} COMPLETE`;
  draftScoreLine.textContent = `Frame Tally: +${payload.frameDelta.toLocaleString()} · Choose one heirloom fixture to bolt onto the baize.`;
  draftChoicesEl.innerHTML = '';
  for (const opt of payload.options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'draft-choice-btn';
    btn.innerHTML = `
      <div class="draft-choice-title">
        <span>${opt.name}</span>
        <span class="draft-choice-tag">${opt.tag}</span>
      </div>
      <div class="draft-choice-desc">${opt.desc}</div>
    `;
    btn.addEventListener('click', () => {
      if (sim) sim.chooseFitting(opt.id);
    });
    draftChoicesEl.appendChild(btn);
  }
}

function showGameOver(summary) {
  endEyebrow.textContent = summary.mode === 'daily' ? `DAILY TABLE · ${summary.dailyDate}` : '3-FRAME PARLOR MATCH';
  endHeading.textContent = summary.score >= 3500 ? 'GRAND MAÎTRE' : summary.score >= 2200 ? 'SALON CHAMPION' : 'PARLOR TALLY';
  endScoreBig.textContent = summary.score.toLocaleString();

  const rows = [
    ...summary.frameScores.map((fs, i) => [`Frame ${i + 1}`, fs.toLocaleString()]),
    ['Highest Cup Shot', summary.stats.bestCup.toLocaleString()],
    ['Crimson Caroms', String(summary.stats.caroms)],
    ['Chime Bell Sweeps', String(summary.stats.chimeSweeps)],
  ];
  endBreakdown.innerHTML = rows
    .map(([k, v]) => `<div class="end-row"><span>${k}</span><strong>${v}</strong></div>`)
    .join('');
}

function showToast(msg) {
  if (!msg) {
    toastBannerEl.classList.add('hidden');
    return;
  }
  toastBannerEl.textContent = msg;
  toastBannerEl.classList.remove('hidden');
}

sim = new BagatelleSim(audio, {
  onStateChange: (s) => {
    if (!sim) return;
    syncUI(s);
  },
  onDraftOpen: (payload) => {
    if (!sim) return;
    showDraft(payload);
  },
  onGameOver: (summary) => {
    if (!sim) return;
    showGameOver(summary);
  },
  onToast: (msg) => {
    showToast(msg);
  },
});

syncUI(sim.getHUDState());

// Pointer drag plunger control (initiated on canvas, tracked & released globally on window)
let pointerDragging = false;
let dragStartY = 0;

canvas.addEventListener('pointerdown', (e) => {
  if (!sim || sim.phase !== 'ready') return;
  audio.unlock();
  pointerDragging = true;
  dragStartY = e.clientY;
  sim.setPullPower(0.16);
});

window.addEventListener('pointermove', (e) => {
  if (!pointerDragging || !sim) return;
  const rect = canvas.getBoundingClientRect();
  const pullSpan = Math.max(90, rect.height * 0.22);
  const deltaY = Math.max(0, e.clientY - dragStartY);
  const power = Math.min(1, 0.14 + (deltaY / pullSpan) * 0.86);
  sim.setPullPower(power);
});

window.addEventListener('pointerup', () => {
  if (!pointerDragging || !sim) return;
  pointerDragging = false;
  sim.releasePlunger();
});

window.addEventListener('pointercancel', () => {
  if (!pointerDragging || !sim) return;
  pointerDragging = false;
  sim.releasePlunger();
});

const ICON_SOUND_ON =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
const ICON_SOUND_OFF =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

function updateMuteIcon(muted) {
  btnMute.innerHTML = muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
}

// Keyboard controls
window.addEventListener('keydown', (e) => {
  if (!sim) return;
  const key = e.key.toLowerCase();

  if (key === 'm') {
    updateMuteIcon(audio.toggleMute());
    return;
  }
  if (key === 'p' || key === 'escape') {
    sim.togglePause();
    return;
  }
  if (key === 'r' && sim.phase !== 'title') {
    sim.restart();
    return;
  }

  if (sim.phase === 'ready' && (e.code === 'Space' || e.key === 'ArrowDown' || key === 's')) {
    e.preventDefault();
    if (!e.repeat) sim.startKeyCharge();
    return;
  }

  if (sim.phase === 'playing') {
    if (e.key === 'ArrowLeft' || key === 'a') {
      e.preventDefault();
      if (!e.repeat) sim.nudge(-1);
    } else if (e.key === 'ArrowRight' || key === 'd') {
      e.preventDefault();
      if (!e.repeat) sim.nudge(1);
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (!sim) return;
  if (e.code === 'Space' || e.key === 'ArrowDown' || e.key.toLowerCase() === 's') {
    if (sim.keyCharging) {
      e.preventDefault();
      sim.releasePlunger();
    }
  }
});

// Button wiring
btnPlayMatch.addEventListener('click', () => sim.startGame('match'));
btnPlayDaily.addEventListener('click', () => sim.startGame('daily'));
btnPlayFree.addEventListener('click', () => sim.startGame('free'));
btnResume.addEventListener('click', () => sim.togglePause());
btnMenu.addEventListener('click', () => sim.returnToTitle());
btnPlayAgain.addEventListener('click', () => sim.restart());
btnEndMenu.addEventListener('click', () => sim.returnToTitle());

btnMute.addEventListener('click', () => {
  audio.unlock();
  updateMuteIcon(audio.toggleMute());
});
btnPause.addEventListener('click', () => sim.togglePause());
btnRestart.addEventListener('click', () => sim.restart());

btnDeskNudgeL.addEventListener('click', () => sim.nudge(-1));
btnDeskNudgeR.addEventListener('click', () => sim.nudge(1));
btnMobLeft.addEventListener('click', () => sim.nudge(-1));
btnMobRight.addEventListener('click', () => sim.nudge(1));

// Mobile Hold Plunger button
btnMobLaunch.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (sim) sim.startKeyCharge();
});
const releaseMobLaunch = () => {
  if (sim && sim.keyCharging) sim.releasePlunger();
};
btnMobLaunch.addEventListener('pointerup', releaseMobLaunch);
btnMobLaunch.addEventListener('pointercancel', releaseMobLaunch);
btnMobLaunch.addEventListener('pointerleave', releaseMobLaunch);

// Resize handling
const handleResize = () => renderer.resize();
window.addEventListener('resize', handleResize);
handleResize();

// Expose clean debug / QA handle
window.__bagatelle = {
  getState: () => sim.getHUDState(),
  sim,
};

// Main 60fps animation loop
let lastTs = performance.now();
function loop(ts) {
  const dt = (ts - lastTs) / 1000;
  lastTs = ts;

  sim.update(dt);
  renderer.render(sim);

  // Smoothly animate plumb-bob needle in left desk panel
  if (tiltNeedleEl) {
    const pct = 50 + sim.tiltVisual * 42;
    tiltNeedleEl.style.left = `${pct.toFixed(1)}%`;
  }

  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

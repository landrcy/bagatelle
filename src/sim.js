import {
  BALL_R,
  BOARD_H,
  BOARD_W,
  DOME_CX,
  DOME_CY,
  DOME_R,
  FITTINGS_CATALOG,
  LANE_DIVIDER_TOP,
  LANE_DIVIDER_X,
  LANE_RIGHT,
  PLAY_BOTTOM,
  PLAY_LEFT,
  PLAY_RIGHT,
  buildBoard,
  buildFrameRack,
  getTodayDateString,
  hashSeed,
  mulberry32,
} from './board.js';

const GRAVITY = 490;
const SUBSTEPS = 8;
const STORAGE_KEY = 'bagatelle_parlor_records_v1';

export const BALL_SPECS = {
  ivory: {
    label: 'Ivory Ball',
    mass: 1.0,
    mult: 1.0,
    note: 'Next: Ivory Ball (1× cup value)',
  },
  crimson: {
    label: 'Crimson Carom',
    mass: 1.0,
    mult: 2.0,
    note: 'Next: Crimson Carom (2× cup value, +35 on ivory clacks)',
  },
  brass: {
    label: 'Heavy Brass Boule',
    mass: 1.85,
    mult: 1.5,
    note: 'Next: Heavy Brass Boule (1.85× mass · 1.5× cup value)',
  },
};

export class BagatelleSim {
  constructor(audio, callbacks = {}) {
    this.audio = audio;
    this.cb = callbacks;

    this.mode = 'title'; // 'title' | 'match' | 'daily' | 'free'
    this.phase = 'title'; // 'title' | 'ready' | 'playing' | 'draft' | 'paused' | 'gameover'
    this.prevPhase = 'ready';

    this.frame = 1;
    this.totalFrames = 3;
    this.score = 0;
    this.frameScores = [];
    this.frameStartScore = 0;
    this.chimeMult = 1;
    this.chimeRounds = 0;

    this.installedFittings = [];
    this.draftOptions = [];
    this.dailyDate = getTodayDateString();
    this.seed = 1819;
    this.rng = mulberry32(1819);

    this.rack = buildFrameRack([]);
    this.rackIndex = 0;

    this.board = buildBoard([], 0);
    this.balls = [];
    this.activeBall = null;

    // Plunger state
    this.pulling = false;
    this.pullPower = 0; // 0..1
    this.lastRatchetStep = 0;
    this.keyCharging = false;

    // Plumb-bob tilt / nudge state
    this.nudgesUsed = 0;
    this.maxSafeNudges = 2;
    this.tilted = false;
    this.tiltVisual = 0; // -1..1 pendulum angle
    this.tiltVel = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakeMag = 0;

    // Visual juice
    this.popups = [];
    this.sparks = [];
    this.flapperAngle = 0;
    this.time = 0;
    this.toastTimer = 0;
    this.stats = {
      cupsHit: 0,
      caroms: 0,
      chimeSweeps: 0,
      bestCup: 0,
    };

    this.records = this._loadRecords();
    this._setupTitleDemo();
  }

  _loadRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          matchBest: Number(parsed.matchBest) || 0,
          dailyBest: Number(parsed.dailyBest) || 0,
          dailyDate: parsed.dailyDate || '',
        };
      }
    } catch (_) {
      // Ignore storage errors in sandboxed iframes
    }
    return { matchBest: 0, dailyBest: 0, dailyDate: '' };
  }

  _saveRecords() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.records));
    } catch (_) {
      // Ignore storage errors
    }
  }

  _setupTitleDemo() {
    this.mode = 'title';
    this.phase = 'title';
    this.installedFittings = [];
    this.board = buildBoard([], 0);
    this.balls = [];
    this.activeBall = null;
    this.popups = [];
    this.sparks = [];
    // Launch a gentle ambient demo ball so the title background is alive
    this._spawnDemoBall();
  }

  _spawnDemoBall() {
    const types = ['ivory', 'crimson', 'brass'];
    const kind = types[Math.floor(Math.random() * types.length)];
    const ball = this._makeBall(kind);
    ball.vy = -(880 + Math.random() * 400);
    ball.launched = true;
    this.balls = [ball];
    this.activeBall = ball;
  }

  startGame(mode = 'match') {
    this.audio.unlock();
    this.mode = mode;
    this.totalFrames = mode === 'free' ? 99 : 3;
    this.frame = 1;
    this.score = 0;
    this.frameScores = [];
    this.frameStartScore = 0;
    this.installedFittings = [];
    this.draftOptions = [];
    this.popups = [];
    this.sparks = [];
    this.stats = { cupsHit: 0, caroms: 0, chimeSweeps: 0, bestCup: 0 };

    if (mode === 'daily') {
      this.dailyDate = getTodayDateString();
      this.seed = hashSeed(`BAGATELLE-${this.dailyDate}`);
      this.rng = mulberry32(this.seed);
    } else {
      this.seed = Math.floor(Math.random() * 900000) + 100000;
      this.rng = mulberry32(this.seed);
    }

    this._startFrame(1);
    this._notifyState();
  }

  _startFrame(frameNum) {
    this.frame = frameNum;
    this.frameStartScore = this.score;
    this.chimeMult = 1;
    this.chimeRounds = 0;
    this.rack = buildFrameRack(this.installedFittings);
    this.rackIndex = 0;
    this.board = buildBoard(this.installedFittings, this.mode === 'daily' ? this.seed + frameNum * 97 : 0);
    this.balls = [];
    this.activeBall = null;
    this._teeNextBall();
  }

  _makeBall(kind) {
    const spec = BALL_SPECS[kind] || BALL_SPECS.ivory;
    return {
      id: Math.random().toString(36).slice(2, 9),
      kind,
      x: 394,
      y: 590,
      vx: 0,
      vy: 0,
      r: BALL_R,
      mass: spec.mass,
      invMass: 1 / spec.mass,
      mult: spec.mult,
      inLane: true,
      launched: false,
      settled: false,
      settleTimer: 0,
      stallTimer: 0,
      cupId: null,
      scoredPoints: 0,
      pinStreak: 0,
      trail: [],
    };
  }

  _teeNextBall() {
    this.pulling = false;
    this.pullPower = 0;
    this.keyCharging = false;
    this.lastRatchetStep = 0;
    this.nudgesUsed = 0;
    this.tilted = false;

    if (this.rackIndex >= this.rack.length) {
      this._finishFrame();
      return;
    }

    const kind = this.rack[this.rackIndex];
    const ball = this._makeBall(kind);
    this.balls.push(ball);
    this.activeBall = ball;
    this.phase = 'ready';
    this._notifyState();
  }

  _finishFrame() {
    const frameDelta = this.score - this.frameStartScore;
    this.frameScores.push(frameDelta);
    this.audio.playFanfare();

    if (this.mode !== 'free' && this.frame >= this.totalFrames) {
      this.phase = 'gameover';
      this._updateRecords();
      this._notifyState();
      if (this.cb.onGameOver) this.cb.onGameOver(this.getSummary());
      return;
    }

    // Prepare 3 heirloom brass fitting choices (filter out already installed)
    const remaining = FITTINGS_CATALOG.filter((f) => !this.installedFittings.includes(f.id));
    if (remaining.length > 0 && this.installedFittings.length < 3) {
      const pool = [...remaining];
      const picks = [];
      while (picks.length < 3 && pool.length > 0) {
        const idx = Math.floor(this.rng() * pool.length);
        picks.push(pool.splice(idx, 1)[0]);
      }
      this.draftOptions = picks;
      this.phase = 'draft';
      this._notifyState();
      if (this.cb.onDraftOpen) {
        this.cb.onDraftOpen({
          frame: this.frame,
          frameDelta,
          options: picks,
        });
      }
    } else {
      this._startFrame(this.frame + 1);
    }
  }

  chooseFitting(fittingId) {
    if (this.phase !== 'draft') return;
    if (fittingId && !this.installedFittings.includes(fittingId)) {
      this.installedFittings.push(fittingId);
      const item = FITTINGS_CATALOG.find((f) => f.id === fittingId);
      if (item) {
        this._toast(`INSTALLED: ${item.name.toUpperCase()}`);
      }
    }
    this.audio.playChimeBell(2, true);
    this._startFrame(this.frame + 1);
    this._notifyState();
  }

  _updateRecords() {
    let changed = false;
    if (this.mode === 'match' && this.score > this.records.matchBest) {
      this.records.matchBest = this.score;
      changed = true;
    }
    if (this.mode === 'daily') {
      if (this.records.dailyDate !== this.dailyDate || this.score > this.records.dailyBest) {
        this.records.dailyDate = this.dailyDate;
        this.records.dailyBest = Math.max(
          this.records.dailyDate === this.dailyDate ? this.records.dailyBest : 0,
          this.score,
        );
        changed = true;
      }
    }
    if (changed) this._saveRecords();
  }

  setPullPower(p) {
    if (this.phase !== 'ready' || !this.activeBall) return;
    const clamped = Math.max(0, Math.min(1, p));
    this.pulling = clamped > 0.02;
    this.pullPower = clamped;
    const step = Math.floor(clamped * 10);
    if (step > this.lastRatchetStep) {
      this.audio.playRatchet(step);
    }
    this.lastRatchetStep = step;
  }

  startKeyCharge() {
    if (this.phase !== 'ready' || !this.activeBall) return;
    this.audio.unlock();
    this.keyCharging = true;
    this.pulling = true;
  }

  releasePlunger() {
    if (this.phase !== 'ready' || !this.activeBall) {
      this.keyCharging = false;
      this.pulling = false;
      return;
    }
    const power = this.pullPower;
    this.keyCharging = false;
    this.pulling = false;
    this.pullPower = 0;
    this.lastRatchetStep = 0;

    if (power < 0.1) {
      return;
    }

    const ball = this.activeBall;
    // Calibrated launch velocity: 780 px/s gentle arch up to 1420 px/s full whip around the dome
    const speed = 780 + power * 640;
    // Tiny realistic natural jitter (+-6 px/s) keeps trajectories organic while preserving precision
    const jitter = (this.rng() - 0.5) * 12;
    ball.vy = -speed;
    ball.vx = jitter;
    ball.launched = true;
    ball.inLane = true;
    ball.settleTimer = 0;
    ball.stallTimer = 0;
    ball.pinStreak = 0;
    this.phase = 'playing';

    this.audio.playLaunch(power);
    this._spawnSparks(ball.x, ball.y + ball.r, 8, '#f2cf7e');
    this._notifyState();
  }

  nudge(dir) {
    if (this.phase !== 'playing' || !this.activeBall || this.activeBall.inLane) return;
    this.audio.unlock();

    if (this.tilted) {
      this._toast('TILTED — PLUMB-BOB LOCKED');
      return;
    }

    this.nudgesUsed += 1;
    const sign = dir < 0 ? -1 : 1;
    this.tiltVel += sign * 7.2;
    this.shakeX = sign * 5.5;
    this.shakeY = -2.2;
    this.shakeMag = 6.5;

    if (this.nudgesUsed > this.maxSafeNudges) {
      this.tilted = true;
      this.audio.playNudge(true);
      this._toast('TILT! BONUS HALVED FOR THIS BALL');
      this._addPopup(200, 320, 'TILT!', '#ff766b', 1.3);
      this._notifyState();
      return;
    }

    this.audio.playNudge(false);
    // Apply tactile horizontal impulse to non-lane moving balls
    for (const b of this.balls) {
      if (b.inLane) continue;
      if (b === this.activeBall || !b.settled) {
        b.vx += sign * 112;
        b.vy -= 26;
        b.settleTimer = 0;
      }
    }
    this._notifyState();
  }

  togglePause() {
    if (this.phase === 'title' || this.phase === 'draft' || this.phase === 'gameover') return;
    if (this.phase === 'paused') {
      this.phase = this.prevPhase;
    } else {
      this.prevPhase = this.phase;
      this.phase = 'paused';
    }
    this._notifyState();
  }

  returnToTitle() {
    this._setupTitleDemo();
    this._notifyState();
  }

  restart() {
    if (this.mode === 'title') {
      this.startGame('match');
    } else {
      this.startGame(this.mode);
    }
  }

  update(dt) {
    const clampedDt = Math.min(0.04, Math.max(0.001, dt));
    this.time += clampedDt;

    if (this.phase === 'paused' || this.phase === 'draft' || this.phase === 'gameover') {
      this._updateEffects(clampedDt);
      return;
    }

    // Keyboard / hold-button plunger charge
    if (this.phase === 'ready' && this.keyCharging) {
      // Smooth charge up to 1.0 over 0.95s, then gently breathes near top so player can time it
      const nextP = Math.min(1, this.pullPower + clampedDt * 1.08);
      this.setPullPower(nextP);
    }

    // Plumb-bob pendulum spring damping
    const tiltAccel = -28 * this.tiltVisual - 5.2 * this.tiltVel;
    this.tiltVel += tiltAccel * clampedDt;
    this.tiltVisual = Math.max(-1, Math.min(1, this.tiltVisual + this.tiltVel * clampedDt));

    // Cabinet shake decay
    this.shakeMag *= Math.pow(0.001, clampedDt);
    this.shakeX *= Math.pow(0.0006, clampedDt);
    this.shakeY *= Math.pow(0.0006, clampedDt);

    // One-way brass flapper animation decay
    this.flapperAngle *= Math.pow(0.015, clampedDt);

    // Sub-stepped rigid-body physics
    const subDt = clampedDt / SUBSTEPS;
    for (let s = 0; s < SUBSTEPS; s++) {
      this._stepPhysics(subDt);
    }

    // Update active ball trail & board glows
    this._updateEffects(clampedDt);

    // Check active ball settle or demo loop
    if (this.mode === 'title') {
      this._updateTitleDemo(clampedDt);
    } else if (this.phase === 'playing') {
      this._checkBallSettle(clampedDt);
    }
  }

  _updateTitleDemo(dt) {
    const b = this.activeBall;
    if (!b) {
      this._spawnDemoBall();
      return;
    }
    const speed = Math.hypot(b.vx, b.vy);
    if (!b.inLane && speed < 15) {
      b.settleTimer += dt;
      if (b.settleTimer > 1.2) {
        this._spawnDemoBall();
      }
    } else if (b.inLane && b.y > 580 && b.vy >= 0) {
      this._spawnDemoBall();
    }
  }

  _stepPhysics(dt) {
    const { pins, bells, spinners, kickers, segments, cups } = this.board;

    // Spinners rotate continuously with subtle angular damping toward idle spin
    for (const sp of spinners) {
      sp.angle += sp.omega * dt;
      const idle = sp.x < 200 ? 0.55 : -0.55;
      sp.omega += (idle - sp.omega) * Math.min(1, dt * 1.4);
    }

    for (const b of this.balls) {
      // Resting ball waiting on plunger
      if (!b.launched) {
        b.x = 394;
        b.y = 590 + this.pullPower * 54;
        b.vx = 0;
        b.vy = 0;
        continue;
      }

      // Gravity along inclined baize board
      b.vy += GRAVITY * dt;

      // Subtle felt rolling resistance
      const drag = Math.pow(0.87, dt);
      b.vx *= drag;
      b.vy *= drag;

      // Recessed wooden cup attraction well (gently cradles slow balls)
      if (!b.inLane) {
        for (const cup of cups) {
          const dx = cup.x - b.x;
          const dy = cup.y - b.y;
          const dist = Math.hypot(dx, dy);
          const pullR = cup.isGallery ? cup.r + 6 : cup.r + 3;
          if (dist < pullR) {
            const speed = Math.hypot(b.vx, b.vy);
            // Recessed wooden bevel pulls slow balls smoothly toward center
            const strength = cup.isGallery ? 780 : (speed < 190 ? 920 : 280);
            if (dist > 0.5) {
              b.vx += (dx / dist) * strength * dt;
              b.vy += (dy / dist) * strength * dt;
            }
            if (speed < 140) {
              const cupDamp = Math.pow(0.18, dt);
              b.vx *= cupDamp;
              b.vy *= cupDamp;
            }
          }
        }
      }

      // Integrate position
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // Check exit from shooter lane into main dome playfield
      if (b.inLane) {
        if (b.y < 192 && b.x < LANE_DIVIDER_X - 4) {
          b.inLane = false;
          this.flapperAngle = -0.65;
        }
      }

      // Outer cabinet walls & semicircular mahogany dome
      this._collideOuterCabinet(b);

      // Shooter lane one-way flapper guard (blocks re-entry once ball is in playfield)
      if (!b.inLane && b.y > 168 && b.x + b.r > LANE_DIVIDER_X) {
        if (b.y < LANE_DIVIDER_TOP + 6) {
          // Deflect cleanly back left off the closed brass spring gate
          this._collideSegment(b, LANE_DIVIDER_X, LANE_DIVIDER_TOP, LANE_RIGHT - 4, 170, 3.5, 0.72);
        }
      }

      // Wall & gallery divider segments
      for (const seg of segments) {
        this._collideSegment(b, seg.x1, seg.y1, seg.x2, seg.y2, seg.thickness, 0.68);
      }

      // If ball dropped back onto plunger without ever leaving the lane (soft pull safety!)
      if (b === this.activeBall && b.inLane && b.y >= 590 && b.vy > 0 && this.mode !== 'title') {
        b.launched = false;
        b.vx = 0;
        b.vy = 0;
        b.y = 590;
        this.phase = 'ready';
        this._toast('SOFT PULL — PULL AGAIN');
        this._notifyState();
        continue;
      }

      // Turned Brass Pins
      for (const pin of pins) {
        this._collidePin(b, pin);
      }

      // Tuning-Fork Chime Bells
      for (const bell of bells) {
        this._collideBell(b, bell);
      }

      // Gilded Spring Kickers
      for (const kicker of kickers) {
        this._collideKicker(b, kicker);
      }

      // Pivoting Brass Windmill Spinners
      for (const sp of spinners) {
        this._collideSpinner(b, sp);
      }
    }

    // Ball-to-ball elastic billiard collisions
    for (let i = 0; i < this.balls.length; i++) {
      const a = this.balls[i];
      if (!a.launched) continue;
      for (let j = i + 1; j < this.balls.length; j++) {
        const b = this.balls[j];
        if (!b.launched) continue;
        this._collideBalls(a, b);
      }
    }
  }

  _collideOuterCabinet(b) {
    // Upper semicircular dome (y < DOME_CY)
    if (b.y < DOME_CY) {
      const dx = b.x - DOME_CX;
      const dy = b.y - DOME_CY;
      const dist = Math.hypot(dx, dy);
      const maxDist = DOME_R - b.r;
      if (dist > maxDist && dist > 0.001) {
        const nx = dx / dist;
        const ny = dy / dist;
        b.x = DOME_CX + nx * maxDist;
        b.y = DOME_CY + ny * maxDist;
        const vn = b.vx * nx + b.vy * ny;
        if (vn > 0) {
          // Smooth low-bounce curve hug so the ball glides cleanly around the top dome
          const e = b.inLane ? 0.25 : 0.62;
          b.vx -= (1 + e) * vn * nx;
          b.vy -= (1 + e) * vn * ny;
          if (vn > 90 && this.mode !== 'title') {
            this.audio.playRailThock(vn);
          }
        }
      }
    } else {
      // Straight vertical left wall & outer right wall
      if (b.x - b.r < PLAY_LEFT) {
        b.x = PLAY_LEFT + b.r;
        if (b.vx < 0) {
          const imp = Math.abs(b.vx);
          b.vx = -b.vx * 0.68;
          if (imp > 85 && this.mode !== 'title') this.audio.playRailThock(imp);
        }
      }
      if (b.x + b.r > LANE_RIGHT) {
        b.x = LANE_RIGHT - b.r;
        if (b.vx > 0) {
          const imp = Math.abs(b.vx);
          b.vx = -b.vx * 0.62;
          if (imp > 85 && this.mode !== 'title') this.audio.playRailThock(imp);
        }
      }
    }

    // Bottom mahogany gallery floor
    if (b.y + b.r > PLAY_BOTTOM) {
      b.y = PLAY_BOTTOM - b.r;
      if (b.vy > 0) {
        const imp = Math.abs(b.vy);
        b.vy = -b.vy * 0.35;
        b.vx *= 0.85;
        if (imp > 80 && this.mode !== 'title') this.audio.playRailThock(imp);
      }
    }
  }

  _collideSegment(b, x1, y1, x2, y2, thickness, restitution) {
    const abx = x2 - x1;
    const aby = y2 - y1;
    const abLenSq = abx * abx + aby * aby;
    if (abLenSq < 0.0001) return;
    let t = ((b.x - x1) * abx + (b.y - y1) * aby) / abLenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + t * abx;
    const cy = y1 + t * aby;
    const dx = b.x - cx;
    const dy = b.y - cy;
    const dist = Math.hypot(dx, dy);
    const minDist = b.r + thickness;
    if (dist < minDist && dist > 0.0001) {
      const nx = dx / dist;
      const ny = dy / dist;
      b.x += nx * (minDist - dist);
      b.y += ny * (minDist - dist);
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= (1 + restitution) * vn * nx;
        b.vy -= (1 + restitution) * vn * ny;
        if (Math.abs(vn) > 85 && this.mode !== 'title') {
          this.audio.playRailThock(Math.abs(vn));
        }
      }
    }
  }

  _collidePin(b, pin) {
    const dx = b.x - pin.x;
    const dy = b.y - pin.y;
    const minDist = b.r + pin.r;
    const distSq = dx * dx + dy * dy;
    if (distSq < minDist * minDist && distSq > 0.0001) {
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      b.x = pin.x + nx * minDist;
      b.y = pin.y + ny * minDist;

      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        const restitution = pin.kind === 'cradle' ? 0.54 : 0.78;
        b.vx -= (1 + restitution) * vn * nx;
        b.vy -= (1 + restitution) * vn * ny;

        // Avoid dead-center vertical balance atop a pin
        if (Math.abs(nx) < 0.06 && Math.abs(b.vx) < 12) {
          b.vx += (this.rng() < 0.5 ? -1 : 1) * 24;
        }

        const impact = Math.abs(vn);
        if (impact > 42) {
          pin.glow = 1.0;
          if (b === this.activeBall && this.mode !== 'title') {
            this.audio.playPinTink(b.pinStreak, impact);
            b.pinStreak += 1;
            if (impact > 110) {
              this._spawnSparks(pin.x, pin.y, 4, '#f5d78c');
            }
          }
        }
      }
    }
  }

  _collideBell(b, bell) {
    const dx = b.x - bell.x;
    const dy = b.y - bell.y;
    const minDist = b.r + bell.r;
    const distSq = dx * dx + dy * dy;
    if (distSq < minDist * minDist && distSq > 0.0001) {
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      b.x = bell.x + nx * minDist;
      b.y = bell.y + ny * minDist;

      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        // Elastic brass bumper kick!
        const kick = Math.max(245, Math.abs(vn) * 1.15);
        b.vx = b.vx - vn * nx + nx * kick;
        b.vy = b.vy - vn * ny + ny * kick;

        bell.pulse = 1.0;
        if (this.mode !== 'title') {
          this._onBellHit(bell);
        }
      }
    }
  }

  _onBellHit(bell) {
    const hasOverdrive = this.installedFittings.includes('chime_overdrive');
    const wasLit = bell.lit;
    bell.lit = true;

    const allLit = this.board.bells.every((x) => x.lit);
    this.audio.playChimeBell(bell.id, allLit);
    this._spawnSparks(bell.x, bell.y, allLit ? 16 : 9, '#ffd97d');

    const baseBonus = hasOverdrive ? 45 : 20;
    const gained = this.tilted ? Math.round(baseBonus * 0.5) : baseBonus;
    this.score += gained;
    this._addPopup(bell.x, bell.y - 14, `+${gained}`, '#f7d982', 1.0);

    if (allLit) {
      this.chimeRounds += 1;
      this.stats.chimeSweeps += 1;
      const bump = hasOverdrive ? 2 : 1;
      this.chimeMult = Math.min(4, this.chimeMult + bump);
      // Reset bell jewels for another sweep if still below ×4
      if (this.chimeMult < 4) {
        for (const item of this.board.bells) item.lit = false;
      }
      this._toast(`CARILLON CHIME! FRAME MULTIPLIER ×${this.chimeMult}`);
      this._addPopup(200, 198, `CHIME ×${this.chimeMult}!`, '#ffe38d', 1.35);
    } else if (!wasLit && hasOverdrive && this.chimeMult < 4) {
      // Overdrive gives immediate +1x on the 2nd lit bell too
      const litCount = this.board.bells.filter((x) => x.lit).length;
      if (litCount === 2) {
        this.chimeMult = Math.min(4, this.chimeMult + 1);
        this._toast(`OVERDRIVE CHIME ×${this.chimeMult}!`);
      }
    }

    this._notifyState();
  }

  _collideKicker(b, kicker) {
    const dx = b.x - kicker.x;
    const dy = b.y - kicker.y;
    const minDist = b.r + kicker.r;
    const distSq = dx * dx + dy * dy;
    if (distSq < minDist * minDist && distSq > 0.0001) {
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      b.x = kicker.x + nx * minDist;
      b.y = kicker.y + ny * minDist;

      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        // Rocket the ball upward & inward for a lively second chance!
        const kickSpeed = 480;
        b.vx = nx * kickSpeed * 0.72 + (kicker.x < 200 ? 75 : -75);
        b.vy = -Math.abs(ny * kickSpeed) - 210;
        kicker.pulse = 1.0;

        if (this.mode !== 'title') {
          this.audio.playKickerBounce();
          this.score += 25;
          this._addPopup(kicker.x, kicker.y - 12, '+25 KICK', '#ffcb6b', 0.95);
          this._spawnSparks(kicker.x, kicker.y, 10, '#f2cf7e');
          this._notifyState();
        }
      }
    }
  }

  _collideSpinner(b, sp) {
    // Center brass axle collision
    const dx = b.x - sp.x;
    const dy = b.y - sp.y;
    const dist = Math.hypot(dx, dy);
    const axleR = 5.2;
    if (dist < b.r + axleR && dist > 0.001) {
      const nx = dx / dist;
      const ny = dy / dist;
      b.x = sp.x + nx * (b.r + axleR);
      b.y = sp.y + ny * (b.r + axleR);
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= 1.7 * vn * nx;
        b.vy -= 1.7 * vn * ny;
      }
      return;
    }

    // 4 rotating brass vanes
    if (dist < sp.r + b.r + 3) {
      for (let i = 0; i < 4; i++) {
        const a = sp.angle + (i * Math.PI) / 2;
        const x2 = sp.x + Math.cos(a) * sp.r;
        const y2 = sp.y + Math.sin(a) * sp.r;
        const abx = x2 - sp.x;
        const aby = y2 - sp.y;
        const t = Math.max(0.2, Math.min(1, ((b.x - sp.x) * abx + (b.y - sp.y) * aby) / (sp.r * sp.r)));
        const cx = sp.x + t * abx;
        const cy = sp.y + t * aby;
        const ddx = b.x - cx;
        const ddy = b.y - cy;
        const d = Math.hypot(ddx, ddy);
        const minD = b.r + 2.4;
        if (d < minD && d > 0.001) {
          const nx = ddx / d;
          const ny = ddy / d;
          b.x += nx * (minD - d);
          b.y += ny * (minD - d);

          // Tangential vane velocity at contact radius
          const rad = t * sp.r;
          const vVaneX = -Math.sin(a) * sp.omega * rad;
          const vVaneY = Math.cos(a) * sp.omega * rad;

          const rvx = b.vx - vVaneX;
          const rvy = b.vy - vVaneY;
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            b.vx -= 1.55 * vn * nx;
            b.vy -= 1.55 * vn * ny;
            // Transfer angular kick into spinner
            const torque = ((cx - sp.x) * (-ny * vn) - (cy - sp.y) * (nx * vn)) * 0.0024;
            sp.omega = Math.max(-14, Math.min(14, sp.omega + torque));
            if (Math.abs(vn) > 65 && this.mode !== 'title') {
              this.audio.playSpinnerTick();
              this.score += 10;
              this._spawnSparks(cx, cy, 4, '#f2cf7e');
            }
          }
        }
      }
    }
  }

  _collideBalls(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const minDist = a.r + b.r;
    const distSq = dx * dx + dy * dy;
    if (distSq >= minDist * minDist || distSq < 0.0001) return;

    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const ny = dy / dist;

    // Positional separation weighted by inverse mass
    const totalInv = a.invMass + b.invMass;
    const overlap = minDist - dist;
    a.x -= nx * overlap * (a.invMass / totalInv);
    a.y -= ny * overlap * (a.invMass / totalInv);
    b.x += nx * overlap * (b.invMass / totalInv);
    b.y += ny * overlap * (b.invMass / totalInv);

    // Elastic impulse transfer along normal
    const rvx = b.vx - a.vx;
    const rvy = b.vy - a.vy;
    const vn = rvx * nx + rvy * ny;
    if (vn >= 0) return;

    const e = 0.9;
    const j = (-(1 + e) * vn) / totalInv;
    a.vx -= j * a.invMass * nx;
    a.vy -= j * a.invMass * ny;
    b.vx += j * b.invMass * nx;
    b.vy += j * b.invMass * ny;

    const impact = Math.abs(vn);
    if (impact > 45) {
      // Unsettle struck ball if hit hard enough!
      if (impact > 95) {
        a.settled = false;
        b.settled = false;
        a.settleTimer = 0;
        b.settleTimer = 0;
      }

      if (this.mode !== 'title') {
        const isBrass = a.kind === 'brass' || b.kind === 'brass';
        this.audio.playIvoryClack(impact, isBrass);
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        this._spawnSparks(mx, my, 8, isBrass ? '#ffd778' : '#fff5e0');

        // Crimson Carom bonus whenever a Crimson ball clacks another ball!
        if ((a.kind === 'crimson' || b.kind === 'crimson') && impact > 70) {
          this.stats.caroms += 1;
          const bonus = this.tilted ? 15 : 35;
          this.score += bonus;
          this._addPopup(mx, my - 12, `+${bonus} CAROM`, '#ff8a80', 1.05);
          this._notifyState();
        }
      }
    }
  }

  _findCupForBall(ball) {
    let best = null;
    let bestDist = Infinity;
    for (const cup of this.board.cups) {
      const d = Math.hypot(ball.x - cup.x, ball.y - cup.y);
      const radius = cup.isGallery ? 36 : cup.r + 6;
      if (d < radius && d < bestDist) {
        best = cup;
        bestDist = d;
      }
    }
    // Fallback for bottom gallery zone
    if (!best && ball.y > 596 && !ball.inLane) {
      const gallery = this.board.cups.filter((c) => c.isGallery);
      for (const cup of gallery) {
        const d = Math.abs(ball.x - cup.x);
        if (d < bestDist) {
          best = cup;
          bestDist = d;
        }
      }
    }
    return best;
  }

  _checkBallSettle(dt) {
    const active = this.activeBall;
    if (!active || active.inLane) return;

    // Anti-stall guard: if any moving ball balances atop a pin outside all cups, gently nudge it free
    for (const b of this.balls) {
      if (!b.launched || b.inLane || b.settled) continue;
      const spd = Math.hypot(b.vx, b.vy);
      const cup = this._findCupForBall(b);
      if (spd < 14 && !cup) {
        b.stallTimer += dt;
        if (b.stallTimer > 0.65) {
          b.vx += (this.rng() < 0.5 ? -1 : 1) * 42;
          b.vy += 24;
          b.stallTimer = 0;
        }
      } else {
        b.stallTimer = 0;
      }
    }

    // Check if all launched balls have calmed down
    let allCalm = true;
    for (const b of this.balls) {
      if (!b.launched || b.inLane) continue;
      const spd = Math.hypot(b.vx, b.vy);
      const cup = this._findCupForBall(b);
      if (spd > 15 || !cup) {
        allCalm = false;
        b.settleTimer = 0;
      } else {
        b.settleTimer += dt;
      }
    }

    if (allCalm && active.settleTimer >= 0.45) {
      this._scoreSettledBalls();
    }
  }

  _scoreSettledBalls() {
    let highestCupAwarded = 0;
    let upgradedCount = 0;

    for (const b of this.balls) {
      if (!b.launched || b.inLane) continue;
      const cup = this._findCupForBall(b);
      if (!cup) continue;

      b.settled = true;
      b.vx = 0;
      b.vy = 0;
      // Gently align inside upper cup center so seated balls look crisp
      if (!cup.isGallery) {
        b.x = b.x * 0.35 + cup.x * 0.65;
        b.y = b.y * 0.35 + cup.y * 0.65;
      }

      const tiltFactor = b === this.activeBall && this.tilted ? 0.5 : 1.0;
      const cupVal = Math.round(cup.points * b.mult * this.chimeMult * tiltFactor);

      if (b === this.activeBall && b.scoredPoints === 0) {
        b.cupId = cup.id;
        b.scoredPoints = cupVal;
        this.score += cupVal;
        this.stats.cupsHit += 1;
        if (cupVal > this.stats.bestCup) this.stats.bestCup = cupVal;
        highestCupAwarded = Math.max(highestCupAwarded, cup.points);

        const tag =
          b.kind === 'crimson'
            ? `+${cupVal} (2×)`
            : b.kind === 'brass'
              ? `+${cupVal} (1.5×)`
              : `+${cupVal}`;
        this._addPopup(cup.x, cup.y - 16, tag, cup.points >= 250 ? '#ffe594' : '#f6eedc', cup.points >= 250 ? 1.3 : 1.1);
        this._spawnSparks(cup.x, cup.y, cup.points >= 250 ? 18 : 10, '#f2cf7e');
      } else if (b !== this.activeBall && cup.id !== b.cupId) {
        // Earlier ball got knocked into a different cup by a billiard carom!
        const newVal = Math.round(cup.points * b.mult * this.chimeMult);
        b.cupId = cup.id;
        if (newVal > b.scoredPoints) {
          const delta = newVal - b.scoredPoints;
          b.scoredPoints = newVal;
          this.score += delta;
          upgradedCount += 1;
          this._addPopup(cup.x, cup.y - 18, `+${delta} UPGRADE!`, '#98f5c4', 1.25);
          this._spawnSparks(cup.x, cup.y, 14, '#98f5c4');
        }
      }
    }

    if (upgradedCount > 0) {
      this._toast('CAROM UPGRADE! SEATED BALL KNOCKED HIGHER');
    }

    this.audio.playCupSettle(highestCupAwarded);
    this.rackIndex += 1;
    this._teeNextBall();
  }

  _updateEffects(dt) {
    // Trails
    for (const b of this.balls) {
      if (b.launched && !b.settled) {
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 14) b.trail.shift();
      } else if (b.trail.length > 0) {
        b.trail.shift();
      }
    }

    // Pin & bell glow decay
    for (const p of this.board.pins) {
      if (p.glow > 0) p.glow = Math.max(0, p.glow - dt * 3.4);
    }
    for (const bell of this.board.bells) {
      if (bell.pulse > 0) bell.pulse = Math.max(0, bell.pulse - dt * 2.4);
    }
    for (const k of this.board.kickers) {
      if (k.pulse > 0) k.pulse = Math.max(0, k.pulse - dt * 3.2);
    }

    // Sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 180 * dt;
      s.life -= dt;
      if (s.life <= 0) this.sparks.splice(i, 1);
    }

    // Score popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.y -= 28 * dt;
      p.life -= dt;
      if (p.life <= 0) this.popups.splice(i, 1);
    }

    // Toast decay
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0 && this.cb.onToast) {
        this.cb.onToast('');
      }
    }
  }

  _spawnSparks(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = 45 + Math.random() * 115;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        life: 0.28 + Math.random() * 0.22,
        maxLife: 0.5,
        r: 1.8 + Math.random() * 1.8,
        color,
      });
    }
  }

  _addPopup(x, y, text, color = '#f6eedc', scale = 1.0) {
    this.popups.push({
      x: Math.max(58, Math.min(PLAY_RIGHT - 34, x)),
      y: Math.max(44, y),
      text,
      color,
      scale,
      life: 1.15,
      maxLife: 1.15,
    });
  }

  _toast(msg) {
    this.toastTimer = 2.4;
    if (this.cb.onToast) this.cb.onToast(msg);
  }

  _notifyState() {
    if (this.cb.onStateChange) this.cb.onStateChange(this.getHUDState());
  }

  getHUDState() {
    const nextKind = this.rack[this.rackIndex] || null;
    const spec = nextKind ? BALL_SPECS[nextKind] : null;
    return {
      mode: this.mode,
      phase: this.phase,
      score: this.score,
      frame: this.frame,
      totalFrames: this.totalFrames,
      chimeMult: this.chimeMult,
      rack: this.rack,
      rackIndex: this.rackIndex,
      ballsLeft: Math.max(0, this.rack.length - this.rackIndex),
      ballNote: spec ? spec.note : 'Frame tallying…',
      nudgesRemaining: Math.max(0, this.maxSafeNudges - this.nudgesUsed),
      tilted: this.tilted,
      tiltVisual: this.tiltVisual,
      installedFittings: this.installedFittings.map((id) =>
        FITTINGS_CATALOG.find((f) => f.id === id),
      ).filter(Boolean),
      dailyDate: this.dailyDate,
      records: this.records,
    };
  }

  getSummary() {
    return {
      mode: this.mode,
      score: this.score,
      frameScores: [...this.frameScores],
      stats: { ...this.stats },
      installedFittings: this.installedFittings.map((id) =>
        FITTINGS_CATALOG.find((f) => f.id === id),
      ).filter(Boolean),
      records: { ...this.records },
      dailyDate: this.dailyDate,
    };
  }
}

export { BOARD_W, BOARD_H };

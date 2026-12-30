// Procedural Web Audio API acoustic engine for 1819 Parisian Bagatelle
// Synthesizes brass pin harmonic tinks, Flemish tuning-fork bells, ivory billiard clacks,
// mahogany rail thocks, plunger spring ratchets, and wooden cup plunks.

const PIN_SCALE_HZ = [
  587.33, // D5
  659.25, // E5
  739.99, // F#5
  880.0,  // A5
  987.77, // B5
  1174.66, // D6
  1318.51, // E6
  1479.98, // F#6
  1760.0,  // A6
];

const BELL_NOTES_HZ = [
  523.25, // C5
  659.25, // E5
  783.99, // G5
];

export class BagatelleAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noiseBuffer = null;
    this.lastPinTime = 0;
    this.lastClackTime = 0;
    this.lastRailTime = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);
      this._buildNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(flag) {
    this.muted = !!flag;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _buildNoiseBuffer() {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 0.25);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  _ready() {
    if (this.muted || !this.ctx || !this.master) return false;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  playRatchet(step = 0) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const base = 320 + step * 34;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 0.48, t + 0.028);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.03);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.034);
  }

  playLaunch(power = 0.6) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    // Coiled brass spring release twang + mahogany cue strike
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const f0 = 135 + power * 110;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f0 * 2.15, t + 0.055);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.72, t + 0.19);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.21);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.22);

    // Crisp transient click
    this._noiseBurst(t, 0.022, 1900, 3.2, 0.16 * (0.5 + power * 0.5));
  }

  playPinTink(streak = 0, impactSpeed = 200) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (t - this.lastPinTime < 0.022) return;
    this.lastPinTime = t;

    const vol = Math.min(0.22, Math.max(0.04, (impactSpeed / 520) * 0.18));
    const freq = PIN_SCALE_HZ[streak % PIN_SCALE_HZ.length];

    // Primary brass pin partial + bright upper harmonic
    const partials = [
      { mult: 1.0, amp: 1.0, dur: 0.22 },
      { mult: 2.756, amp: 0.34, dur: 0.11 },
    ];
    for (const p of partials) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * p.mult, t);
      g.gain.setValueAtTime(vol * p.amp, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + p.dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + p.dur + 0.01);
    }
  }

  playChimeBell(bellIndex = 0, allLit = false) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const fundamental = BELL_NOTES_HZ[bellIndex % BELL_NOTES_HZ.length] * (allLit ? 1.5 : 1.0);
    // Authentic Flemish bell partials: hum (0.5), prime (1.0), minor-third tierce (1.2), quint (1.5), nominal (2.0)
    const partials = [
      { r: 0.5, a: 0.11, d: 1.1 },
      { r: 1.0, a: 0.20, d: 0.9 },
      { r: 1.2, a: 0.13, d: 0.65 },
      { r: 1.5, a: 0.09, d: 0.52 },
      { r: 2.0, a: 0.14, d: 0.42 },
    ];
    for (const p of partials) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(fundamental * p.r, t);
      g.gain.setValueAtTime(p.a, t);
      g.gain.exponentialRampToValueAtTime(0.0007, t + p.d);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + p.d + 0.02);
    }
  }

  playIvoryClack(impactSpeed = 200, isBrass = false) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (t - this.lastClackTime < 0.02) return;
    this.lastClackTime = t;

    const strength = Math.min(1, Math.max(0.18, impactSpeed / 460));
    // Short high-Q woody/ivory transient
    this._noiseBurst(t, 0.016, isBrass ? 2600 : 3400, isBrass ? 4.5 : 6.0, 0.24 * strength);

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isBrass ? 1120 : 2150, t);
    osc.frequency.exponentialRampToValueAtTime(isBrass ? 680 : 1240, t + 0.028);
    g.gain.setValueAtTime(0.16 * strength, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + (isBrass ? 0.09 : 0.032));
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + (isBrass ? 0.1 : 0.04));
  }

  playRailThock(impactSpeed = 160) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (t - this.lastRailTime < 0.035) return;
    this.lastRailTime = t;

    const strength = Math.min(1, Math.max(0.12, impactSpeed / 480));
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, t);
    osc.frequency.exponentialRampToValueAtTime(88, t + 0.055);
    g.gain.setValueAtTime(0.16 * strength, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  playSpinnerTick() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._noiseBurst(t, 0.012, 2400, 4.0, 0.09);
  }

  playKickerBounce() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.09);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  playCupSettle(points = 100) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    // Warm hollow wooden cup plunk
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.08);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.12);

    // Musical celebration chord proportional to cup tier
    const chord =
      points >= 500
        ? [587.33, 739.99, 880.0, 1174.66, 1479.98]
        : points >= 200
          ? [587.33, 739.99, 880.0, 1174.66]
          : points >= 100
            ? [587.33, 739.99, 880.0]
            : [587.33, 739.99];

    chord.forEach((hz, idx) => {
      const start = t + 0.04 + idx * 0.052;
      const o = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(hz, start);
      gain.gain.setValueAtTime(0.11, start);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.42);
      o.connect(gain);
      gain.connect(this.master);
      o.start(start);
      o.stop(start + 0.44);
    });
  }

  playNudge(tilted = false) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(tilted ? 120 : 95, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(tilted ? 0.3 : 0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.15);

    if (tilted) {
      // Brass plumb-bob ring rattle
      [920, 1285].forEach((hz, idx) => {
        const o = this.ctx.createOscillator();
        const gg = this.ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(hz, t + idx * 0.03);
        gg.gain.setValueAtTime(0.12, t + idx * 0.03);
        gg.gain.exponentialRampToValueAtTime(0.0008, t + 0.38);
        o.connect(gg);
        gg.connect(this.master);
        o.start(t + idx * 0.03);
        o.stop(t + 0.4);
      });
    }
  }

  playFanfare() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const notes = [587.33, 739.99, 880.0, 1174.66, 1318.51, 1479.98];
    notes.forEach((hz, i) => {
      const start = t + i * 0.07;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(hz, start);
      g.gain.setValueAtTime(0.11, start);
      g.gain.exponentialRampToValueAtTime(0.0008, start + 0.55);
      o.connect(g);
      g.connect(this.master);
      o.start(start);
      o.stop(start + 0.58);
    });
  }

  _noiseBurst(startTime, dur, centerFreq, q, amp) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, startTime);
    filter.Q.setValueAtTime(q, startTime);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(amp, startTime);
    g.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(startTime);
    src.stop(startTime + dur + 0.01);
  }
}

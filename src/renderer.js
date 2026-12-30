import {
  BOARD_H,
  BOARD_W,
  DOME_CX,
  DOME_CY,
  DOME_R,
  LANE_DIVIDER_TOP,
  LANE_DIVIDER_X,
  LANE_RIGHT,
  PLAY_BOTTOM,
  PLAY_LEFT,
  PLAY_RIGHT,
} from './board.js';

export class BagatelleRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.baizeCanvas = this._buildBaizeTexture();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const w = Math.max(220, Math.round(rect.width * this.dpr));
    const h = Math.max(350, Math.round(rect.height * this.dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  _buildBaizeTexture() {
    // Offscreen subtle woven emerald baize felt grain so the surface looks tactile, never flat
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#125039';
    g.fillRect(0, 0, 128, 128);
    let seed = 1819;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let y = 0; y < 128; y += 2) {
      for (let x = 0; x < 128; x += 2) {
        const v = rand();
        g.fillStyle = v > 0.52 ? 'rgba(255,244,214,0.032)' : 'rgba(4,20,13,0.055)';
        g.fillRect(x, y, 2, 2);
      }
    }
    return c;
  }

  render(sim) {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const scaleX = cw / BOARD_W;
    const scaleY = ch / BOARD_H;
    const scale = Math.min(scaleX, scaleY);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const ox = (cw - BOARD_W * scale) * 0.5;
    const oy = (ch - BOARD_H * scale) * 0.5;
    ctx.translate(ox + sim.shakeX * scale, oy + sim.shakeY * scale);
    ctx.scale(scale, scale);

    this._drawCabinetBase(ctx);
    this._drawBaizeField(ctx, sim);
    this._drawFiligree(ctx, sim);
    this._drawCups(ctx, sim);
    this._drawSegments(ctx, sim);
    this._drawShooterPlunger(ctx, sim);
    this._drawKickers(ctx, sim);
    this._drawSpinners(ctx, sim);
    this._drawChimeBells(ctx, sim);
    this._drawPins(ctx, sim);
    this._drawBalls(ctx, sim);
    this._drawSparks(ctx, sim);
    this._drawPopups(ctx, sim);
    this._drawCabinetTrim(ctx, sim);

    ctx.restore();
  }

  _tracePlayfieldPath(ctx, rOffset = 0) {
    const r = DOME_R + rOffset;
    const left = PLAY_LEFT - rOffset;
    const right = LANE_RIGHT + rOffset;
    const bottom = PLAY_BOTTOM + rOffset;
    ctx.beginPath();
    ctx.moveTo(left, bottom);
    ctx.lineTo(left, DOME_CY);
    ctx.arc(DOME_CX, DOME_CY, r, Math.PI, 0, false);
    ctx.lineTo(right, bottom);
    ctx.closePath();
  }

  _drawCabinetBase(ctx) {
    // Rich Sheesham rosewood & dark mahogany outer cabinet
    const grad = ctx.createLinearGradient(0, 0, BOARD_W, BOARD_H);
    grad.addColorStop(0, '#4f2c1a');
    grad.addColorStop(0.45, '#3a1f12');
    grad.addColorStop(1, '#26130b');
    ctx.fillStyle = grad;
    this._roundedRect(ctx, 0, 0, BOARD_W, BOARD_H, 22);
    ctx.fill();

    // Subtle mahogany woodgrain striations
    ctx.save();
    this._roundedRect(ctx, 0, 0, BOARD_W, BOARD_H, 22);
    ctx.clip();
    ctx.strokeStyle = 'rgba(20, 8, 3, 0.22)';
    ctx.lineWidth = 2;
    for (let x = 6; x < BOARD_W; x += 11) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 4, BOARD_H * 0.33, x - 4, BOARD_H * 0.66, x + 2, BOARD_H);
      ctx.stroke();
    }
    ctx.restore();

    // Outer recessed bevel & brass corner inlays
    ctx.strokeStyle = 'rgba(242, 207, 126, 0.45)';
    ctx.lineWidth = 1.6;
    this._roundedRect(ctx, 6, 6, BOARD_W - 12, BOARD_H - 12, 18);
    ctx.stroke();

    // Decorative brass corner rivets at bottom
    const rivets = [
      [18, BOARD_H - 18],
      [BOARD_W - 18, BOARD_H - 18],
      [18, 36],
      [BOARD_W - 18, 36],
    ];
    for (const [rx, ry] of rivets) {
      this._drawBrassDot(ctx, rx, ry, 4.2);
    }
  }

  _drawBaizeField(ctx, sim) {
    // Deep shadow recess around emerald baize playfield
    ctx.save();
    this._tracePlayfieldPath(ctx, 3);
    ctx.fillStyle = '#180c06';
    ctx.fill();

    // Clip to playfield interior
    this._tracePlayfieldPath(ctx, 0);
    ctx.clip();

    // Textured baize fill
    const pat = ctx.createPattern(this.baizeCanvas, 'repeat');
    ctx.fillStyle = pat || '#125039';
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);

    // Warm parlor lamp spotlight gradient from top-center
    const spot = ctx.createRadialGradient(200, 175, 22, 200, 320, 380);
    spot.addColorStop(0, 'rgba(255, 238, 190, 0.14)');
    spot.addColorStop(0.55, 'rgba(18, 86, 60, 0.04)');
    spot.addColorStop(1, 'rgba(4, 22, 15, 0.52)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);

    // Darker walnut-lined shooter lane trough on the right
    const laneGrad = ctx.createLinearGradient(LANE_DIVIDER_X, 0, LANE_RIGHT, 0);
    laneGrad.addColorStop(0, '#0c3324');
    laneGrad.addColorStop(0.5, '#0f3d2b');
    laneGrad.addColorStop(1, '#0a291d');
    ctx.fillStyle = laneGrad;
    ctx.fillRect(LANE_DIVIDER_X, LANE_DIVIDER_TOP, LANE_RIGHT - LANE_DIVIDER_X, PLAY_BOTTOM - LANE_DIVIDER_TOP);

    // Subtle inlaid wooden arch guide in top dome
    ctx.strokeStyle = 'rgba(242, 207, 126, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(DOME_CX, DOME_CY, DOME_R - 14, Math.PI, 0, false);
    ctx.stroke();

    // Subtle aiming trajectory ribbon when pulling the plunger
    if (sim.phase === 'ready' && sim.pullPower > 0.08) {
      const p = sim.pullPower;
      ctx.save();
      ctx.strokeStyle = `rgba(242, 207, 126, ${0.24 + p * 0.48})`;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(394, 576);
      ctx.lineTo(394, 220);
      // Arc extent reflects launch strength!
      const sweep = Math.min(Math.PI * 0.96, 0.38 + p * 2.55);
      ctx.arc(DOME_CX, DOME_CY, DOME_R - 18, 0, -sweep, true);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  _drawFiligree(ctx, sim) {
    // Gold-leaf 1819 Parisian Empire linework stamped onto the emerald baize
    ctx.save();
    ctx.strokeStyle = 'rgba(232, 194, 114, 0.25)';
    ctx.lineWidth = 1.1;

    // Central diamond motif around the 200 Heart cup
    ctx.beginPath();
    ctx.moveTo(200, 112);
    ctx.lineTo(334, 344);
    ctx.lineTo(200, 560);
    ctx.lineTo(66, 344);
    ctx.closePath();
    ctx.stroke();

    // Inner gold ring around 200 heart
    ctx.beginPath();
    ctx.arc(200, 344, 48, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle engraved Roman numeral emblem at top center
    ctx.fillStyle = 'rgba(242, 207, 126, 0.34)';
    ctx.font = '700 9px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('PARIS · 1819', 200, 62);

    // Chime multiplier gilded crest below Heart cup
    ctx.fillStyle = sim.chimeMult > 1 ? 'rgba(255, 227, 134, 0.82)' : 'rgba(232, 194, 114, 0.28)';
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText(`CHIME ×${sim.chimeMult}`, 200, 466);

    ctx.restore();
  }

  _drawCups(ctx, sim) {
    for (const cup of sim.board.cups) {
      if (cup.isGallery) {
        // Scalloped lower gallery pocket recess
        const grad = ctx.createRadialGradient(cup.x, cup.y - 4, 2, cup.x, cup.y, cup.r + 4);
        grad.addColorStop(0, '#072217');
        grad.addColorStop(0.75, '#0b3324');
        grad.addColorStop(1, 'rgba(12, 51, 36, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cup.x, cup.y, cup.r + 2, 0, Math.PI * 2);
        ctx.fill();

        // Gold-leaf pocket value plaque above the resting spot
        ctx.fillStyle = cup.points >= 175 ? '#f5d484' : '#d5be8a';
        ctx.font = '700 13px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cup.label, cup.x, cup.y - 24);
      } else {
        // Upper inlaid carved mahogany & brass scoring cup
        const isCrown = cup.tier === 'crown';
        const ringR = cup.r + 3.5;

        // Brass horseshoe arch trim beneath the cup
        ctx.strokeStyle = isCrown ? '#f5d381' : '#c89943';
        ctx.lineWidth = isCrown ? 2.6 : 2.0;
        ctx.beginPath();
        ctx.arc(cup.x, cup.y, ringR + 3, 0.14 * Math.PI, 0.86 * Math.PI, false);
        ctx.stroke();

        // Recessed velvet/ebony cup dish
        const dishGrad = ctx.createRadialGradient(cup.x, cup.y + 3, 2, cup.x, cup.y, cup.r);
        dishGrad.addColorStop(0, '#061a12');
        dishGrad.addColorStop(0.72, '#0b2d1f');
        dishGrad.addColorStop(1, isCrown ? '#805719' : '#184b36');
        ctx.fillStyle = dishGrad;
        ctx.beginPath();
        ctx.arc(cup.x, cup.y, cup.r, 0, Math.PI * 2);
        ctx.fill();

        // Inlaid gold rim
        ctx.strokeStyle = isCrown ? '#ffe191' : 'rgba(232, 194, 114, 0.78)';
        ctx.lineWidth = isCrown ? 1.8 : 1.2;
        ctx.beginPath();
        ctx.arc(cup.x, cup.y, cup.r, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp ivory-gold numeral inside cup
        ctx.fillStyle = isCrown ? '#ffe8a8' : '#efe3c6';
        ctx.font = isCrown ? '700 12px Georgia, serif' : '700 11px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cup.label, cup.x, cup.y + 0.5);
      }
    }
  }

  _drawSegments(ctx, sim) {
    for (const seg of sim.board.segments) {
      ctx.save();
      ctx.lineCap = 'round';
      if (seg.kind === 'wood') {
        ctx.strokeStyle = '#1b0d06';
        ctx.lineWidth = seg.thickness * 2 + 2;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();

        ctx.strokeStyle = '#5e351e';
        ctx.lineWidth = seg.thickness * 2 - 1;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(242, 207, 126, 0.42)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(seg.x1 - 1, seg.y1);
        ctx.lineTo(seg.x2 - 1, seg.y2);
        ctx.stroke();
      } else {
        // Brass gallery divider rib
        ctx.strokeStyle = '#754e16';
        ctx.lineWidth = seg.thickness * 2 + 1;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();

        ctx.strokeStyle = '#e5bd67';
        ctx.lineWidth = seg.thickness * 1.1;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // One-way brass spring flapper gate at top of shooter lane
    ctx.save();
    ctx.translate(LANE_DIVIDER_X, LANE_DIVIDER_TOP);
    ctx.rotate(sim.flapperAngle);
    ctx.strokeStyle = '#e9c36e';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(34, -44);
    ctx.stroke();
    this._drawBrassDot(ctx, 0, 0, 4.6);
    ctx.restore();
  }

  _drawShooterPlunger(ctx, sim) {
    const laneCenterX = 394;
    const restTopY = 602;
    const pullOffset = sim.pullPower * 54;
    const headY = restTopY + pullOffset;

    // Graduated brass tension ruler ticks along the inner shooter wall
    ctx.save();
    for (let i = 0; i <= 10; i++) {
      const ty = restTopY + i * 5.4;
      const major = i % 5 === 0;
      ctx.strokeStyle = i / 10 <= sim.pullPower ? '#ffe18f' : 'rgba(207, 160, 73, 0.35)';
      ctx.lineWidth = major ? 1.6 : 1;
      ctx.beginPath();
      ctx.moveTo(LANE_DIVIDER_X + 4, ty);
      ctx.lineTo(LANE_DIVIDER_X + (major ? 12 : 8), ty);
      ctx.stroke();
    }

    // Coiled brass spring compressing between plunger head and base
    const springTop = headY + 7;
    const springBot = PLAY_BOTTOM - 2;
    const coils = 8;
    ctx.strokeStyle = '#d4a34a';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    for (let i = 0; i <= coils; i++) {
      const sy = springTop + ((springBot - springTop) * i) / coils;
      const sx = laneCenterX + (i % 2 === 0 ? -9 : 9);
      if (i === 0) ctx.moveTo(laneCenterX, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    // Central brass plunger shaft
    ctx.strokeStyle = '#f5d68a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(laneCenterX, headY + 4);
    ctx.lineTo(laneCenterX, PLAY_BOTTOM + 14);
    ctx.stroke();

    // Brass bushing collar mounted flush on lower mahogany cabinet frame
    ctx.fillStyle = '#9c6e22';
    this._roundedRect(ctx, laneCenterX - 9, PLAY_BOTTOM + 1, 18, 6, 2);
    ctx.fill();
    this._drawBrassDot(ctx, laneCenterX, PLAY_BOTTOM + 15, 5.2);

    // Felt-tipped brass plunger cap
    const capGrad = ctx.createLinearGradient(laneCenterX - 13, headY, laneCenterX + 13, headY);
    capGrad.addColorStop(0, '#8f621b');
    capGrad.addColorStop(0.45, '#fae09b');
    capGrad.addColorStop(1, '#7a5214');
    ctx.fillStyle = capGrad;
    this._roundedRect(ctx, laneCenterX - 13, headY, 26, 8, 3);
    ctx.fill();

    // Subtle "PULL" prompt inside shooter lane when ready and untouched
    if (sim.phase === 'ready' && sim.pullPower < 0.04) {
      const pulse = 0.55 + 0.35 * Math.sin(sim.time * 4.5);
      ctx.fillStyle = `rgba(246, 232, 192, ${pulse})`;
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PULL', laneCenterX, 558);
      ctx.fillText('↓', laneCenterX, 570);
    }

    ctx.restore();
  }

  _drawKickers(ctx, sim) {
    for (const k of sim.board.kickers) {
      const r = k.r + k.pulse * 3.5;
      ctx.save();
      // Halo glow on rebound
      if (k.pulse > 0.05) {
        ctx.fillStyle = `rgba(255, 217, 125, ${k.pulse * 0.45})`;
        ctx.beginPath();
        ctx.arc(k.x, k.y, r + 9, 0, Math.PI * 2);
        ctx.fill();
      }
      // Ruby-enamel & brass spring bumper
      const grad = ctx.createRadialGradient(k.x - 3, k.y - 3, 2, k.x, k.y, r);
      grad.addColorStop(0, '#ffefc0');
      grad.addColorStop(0.45, '#d99e38');
      grad.addColorStop(0.85, '#9d2b24');
      grad.addColorStop(1, '#58120e');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(k.x, k.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffe599';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = '#fff5d6';
      ctx.font = '700 10px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✦', k.x, k.y + 0.5);
      ctx.restore();
    }
  }

  _drawSpinners(ctx, sim) {
    for (const sp of sim.board.spinners) {
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.angle);

      // Soft drop shadow
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(1.5, 2.5);
        ctx.lineTo(Math.cos(a) * sp.r + 1.5, Math.sin(a) * sp.r + 2.5);
        ctx.stroke();
      }

      // 4 turned-brass windmill arms
      ctx.strokeStyle = '#e7be64';
      ctx.lineWidth = 3.2;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * sp.r, Math.sin(a) * sp.r);
        ctx.stroke();
        // Little brass ball tip on each vane
        this._drawBrassDot(ctx, Math.cos(a) * sp.r, Math.sin(a) * sp.r, 2.7);
      }

      // Center brass hub
      this._drawBrassDot(ctx, 0, 0, 5.4);
      ctx.restore();
    }
  }

  _drawChimeBells(ctx, sim) {
    for (const bell of sim.board.bells) {
      const r = bell.r + bell.pulse * 3.0;
      ctx.save();

      // Contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.arc(bell.x + 2, bell.y + 3, r + 1, 0, Math.PI * 2);
      ctx.fill();

      // Acoustic shimmer ring when struck
      if (bell.pulse > 0.02) {
        ctx.strokeStyle = `rgba(255, 232, 158, ${bell.pulse * 0.85})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bell.x, bell.y, r + (1 - bell.pulse) * 18, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Bronze/gold bell dome
      const grad = ctx.createRadialGradient(bell.x - 4, bell.y - 4, 2, bell.x, bell.y, r);
      if (bell.lit) {
        grad.addColorStop(0, '#fff9db');
        grad.addColorStop(0.5, '#f5c75d');
        grad.addColorStop(1, '#9c6614');
      } else {
        grad.addColorStop(0, '#e9d39d');
        grad.addColorStop(0.55, '#a87d34');
        grad.addColorStop(1, '#583b12');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bell.x, bell.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = bell.lit ? '#fff2be' : '#d8ae5d';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Enamel center jewel
      ctx.fillStyle = bell.lit ? '#1fd08a' : '#2c1c12';
      ctx.beginPath();
      ctx.arc(bell.x, bell.y, 4.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  _drawPins(ctx, sim) {
    for (const pin of sim.board.pins) {
      // Soft baize shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.beginPath();
      ctx.arc(pin.x + 1.5, pin.y + 2.2, pin.r + 0.5, 0, Math.PI * 2);
      ctx.fill();

      if (pin.glow > 0.04) {
        ctx.fillStyle = `rgba(255, 229, 148, ${pin.glow * 0.55})`;
        ctx.beginPath();
        ctx.arc(pin.x, pin.y, pin.r + 5 * pin.glow, 0, Math.PI * 2);
        ctx.fill();
      }

      this._drawBrassDot(ctx, pin.x, pin.y, pin.r);
    }
  }

  _drawBrassDot(ctx, x, y, r) {
    const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    grad.addColorStop(0, '#fff7d4');
    grad.addColorStop(0.55, '#d7a549');
    grad.addColorStop(1, '#6f4a14');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawBalls(ctx, sim) {
    for (const b of sim.balls) {
      // Subtle silk motion trail for fast balls
      if (b.trail.length > 2) {
        ctx.save();
        for (let i = 1; i < b.trail.length; i++) {
          const t = i / b.trail.length;
          ctx.strokeStyle =
            b.kind === 'crimson'
              ? `rgba(255, 118, 107, ${t * 0.28})`
              : b.kind === 'brass'
                ? `rgba(247, 212, 122, ${t * 0.32})`
                : `rgba(246, 238, 220, ${t * 0.24})`;
          ctx.lineWidth = b.r * 1.15 * t;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(b.trail[i - 1].x, b.trail[i - 1].y);
          ctx.lineTo(b.trail[i].x, b.trail[i].y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Soft contact drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
      ctx.beginPath();
      ctx.arc(b.x + 2.4, b.y + 3.4, b.r, 0, Math.PI * 2);
      ctx.fill();

      // Glossy 3D sphere shading by heirloom material
      const grad = ctx.createRadialGradient(
        b.x - b.r * 0.35,
        b.y - b.r * 0.38,
        b.r * 0.12,
        b.x,
        b.y,
        b.r,
      );
      if (b.kind === 'crimson') {
        grad.addColorStop(0, '#ffada6');
        grad.addColorStop(0.32, '#d13a31');
        grad.addColorStop(0.85, '#861813');
        grad.addColorStop(1, '#4c0b09');
      } else if (b.kind === 'brass') {
        grad.addColorStop(0, '#fff9d6');
        grad.addColorStop(0.36, '#e2b24e');
        grad.addColorStop(0.82, '#8b5c14');
        grad.addColorStop(1, '#4d3108');
      } else {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.42, '#f5ead2');
        grad.addColorStop(0.84, '#c7b28a');
        grad.addColorStop(1, '#8c7651');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();

      // Specular highlight dot
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.34, b.y - b.r * 0.34, b.r * 0.22, 0, Math.PI * 2);
      ctx.fill();

      // Subtle multiplier ring for Crimson / Heavy Brass
      if (b.kind === 'crimson' || b.kind === 'brass') {
        ctx.strokeStyle = b.kind === 'crimson' ? 'rgba(255, 219, 173, 0.65)' : 'rgba(255, 244, 198, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r - 1, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  _drawSparks(ctx, sim) {
    for (const s of sim.sparks) {
      const a = Math.max(0, s.life / s.maxLife);
      ctx.fillStyle = s.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _drawPopups(ctx, sim) {
    for (const p of sim.popups) {
      const alpha = Math.min(1, (p.life / p.maxLife) * 1.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(13 * p.scale)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(18, 10, 6, 0.85)';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
  }

  _drawCabinetTrim(ctx, sim) {
    // Crisp inner mahogany + brass rim framing the playfield cleanly
    ctx.save();
    this._tracePlayfieldPath(ctx, 1);
    ctx.strokeStyle = '#d3a54c';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Brass plumb-bob mini emblem embedded at bottom center of mahogany cabinet
    const bx = 200;
    const by = 683;
    ctx.fillStyle = sim.tilted ? '#c6372f' : '#2a160c';
    ctx.strokeStyle = sim.tilted ? '#ff9990' : '#cfa049';
    ctx.lineWidth = 1.2;
    this._roundedRect(ctx, bx - 54, by - 9, 108, 18, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = sim.tilted ? '#fff0ee' : '#f2cf7e';
    ctx.font = '700 9.5px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = sim.tilted
      ? 'TILTED'
      : `BALL ${Math.min(sim.rack.length, sim.rackIndex + 1)} / ${sim.rack.length}`;
    ctx.fillText(label, bx, by + 0.5);

    ctx.restore();
  }

  _roundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}

import { drawWorldBackdrop } from './backdropRenderer';
import {
  truncateKhmer,
  type GameInputEvent,
  type GameSnapshot,
  type MiniGameRenderer,
  type WorldVisualTheme,
} from './types';

type WaterRipple = {
  worldX: number;
  yOffset: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
};

type SplashDrop = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
};

const PAD_SPACING = 155;
const COMBINING_MARK = /^[\u17B6-\u17D3\u17DD]/u;

/**
 * Resolves the exact live label for an upcoming lilypad (`offset = 0` is the very
 * next pad ahead of the frog). Prefers `snapshot.upcomingKeyLabels` (1 pad per keystroke)
 * and falls back to `activeCluster`/`upcomingLabels` if absent.
 */
export function resolveLotusPadLabel(
  snapshot: GameSnapshot,
  offset: number,
): string | undefined {
  if (offset < 0) return undefined;
  const keyLabels = snapshot.upcomingKeyLabels;
  if (keyLabels && keyLabels.length > 0) {
    const raw = keyLabels[offset];
    if (!raw) return undefined;
    return COMBINING_MARK.test(raw) ? `\u25CC${raw}` : raw;
  }
  if (offset === 0) {
    return snapshot.activeCluster || snapshot.activeLabel || undefined;
  }
  return snapshot.upcomingLabels[offset - 1];
}

export class LotusRiverHopGame implements MiniGameRenderer {
  readonly id = 'lotus-hop' as const;
  readonly titleEn = 'Lotus River Hop';
  readonly titleKh = 'កង្កែបលោតស្លឹកឈូក';

  private time = 0;
  private padIndex = 0;
  private frogFromPad = 0;
  private frogToPad = 0;
  private hopT = 1; // 0..1 when hopping, 1 = landed
  private squash = 0; // positive = landing squash
  private wobbleTime = 0;
  private cameraX = 0;
  private ripples: WaterRipple[] = [];
  private droplets: SplashDrop[] = [];

  reset(_snapshot: GameSnapshot): void {
    this.time = 0;
    this.padIndex = 0;
    this.frogFromPad = 0;
    this.frogToPad = 0;
    this.hopT = 1;
    this.squash = 0;
    this.wobbleTime = 0;
    this.cameraX = 0;
    this.ripples = [];
    this.droplets = [];
  }

  onEvent(event: GameInputEvent, snapshot: GameSnapshot): void {
    if (event.type === 'stage-reset') {
      this.reset(snapshot);
      return;
    }

    if (event.type === 'key-hit') {
      this.frogFromPad = this.padIndex;
      this.padIndex += 1;
      this.frogToPad = this.padIndex;
      this.hopT = 0;
      this.wobbleTime = 0;

      // Spawn water ripple on takeoff pad
      this.ripples.push({
        worldX: this.frogFromPad * PAD_SPACING,
        yOffset: 0,
        radius: 18,
        maxRadius: 72,
        alpha: 0.75,
        color: '#6ee7b7',
      });
      return;
    }

    if (event.type === 'mistake') {
      this.wobbleTime = 0.36;
      this.ripples.push({
        worldX: this.frogToPad * PAD_SPACING,
        yOffset: 0,
        radius: 16,
        maxRadius: 56,
        alpha: 0.65,
        color: '#fda4af',
      });
      return;
    }

    if (event.type === 'stage-complete') {
      // Celebratory petal burst
      for (let i = 0; i < 24; i++) {
        const angle = (Math.PI * 2 * i) / 24;
        const speed = 75 + Math.random() * 110;
        this.droplets.push({
          x: this.frogToPad * PAD_SPACING,
          y: -20,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.4,
          size: 4 + Math.random() * 3,
          color: i % 2 === 0 ? '#fde047' : '#f472b6',
        });
      }
    }
  }

  update(dt: number, _width: number, _height: number, _snapshot: GameSnapshot): void {
    this.time += dt;

    // Advance frog parabolic jump
    if (this.hopT < 1) {
      this.hopT = Math.min(1, this.hopT + dt * 4.4);
      if (this.hopT >= 1) {
        this.squash = 1;
        // Landing ripple + droplets
        this.ripples.push({
          worldX: this.frogToPad * PAD_SPACING,
          yOffset: 0,
          radius: 22,
          maxRadius: 88,
          alpha: 0.85,
          color: '#fde68a',
        });
        for (let i = 0; i < 10; i++) {
          const angle = -Math.PI * (0.15 + Math.random() * 0.7);
          const speed = 50 + Math.random() * 85;
          this.droplets.push({
            x: this.frogToPad * PAD_SPACING,
            y: 4,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0,
            maxLife: 0.45 + Math.random() * 0.25,
            size: 2.5 + Math.random() * 2.5,
            color: i % 3 === 0 ? '#fde68a' : '#a7f3d0',
          });
        }
      }
    }

    this.squash = Math.max(0, this.squash - dt * 5.2);
    this.wobbleTime = Math.max(0, this.wobbleTime - dt);

    // Smooth camera glides to keep frog around 26% from left
    const frogWorldX =
      (this.frogFromPad + (this.frogToPad - this.frogFromPad) * this.hopT) *
      PAD_SPACING;
    this.cameraX += (frogWorldX - this.cameraX) * Math.min(1, dt * 6.5);

    // Update ripples
    this.ripples = this.ripples.filter((r) => {
      r.radius += dt * 95;
      r.alpha -= dt * 1.15;
      return r.alpha > 0.02 && r.radius < r.maxRadius;
    });

    // Update splash droplets
    this.droplets = this.droplets.filter((d) => {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 260 * dt;
      d.life += dt;
      return d.life < d.maxLife;
    });
  }

  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    theme: WorldVisualTheme,
    snapshot: GameSnapshot,
  ): void {
    const waterTopY = height * 0.54;
    const padBaseY = height * 0.73;
    const anchorScreenX = width * 0.26;

    // 1. World-themed sky & distant Angkor silhouettes
    drawWorldBackdrop(ctx, width, height, theme, this.cameraX, this.time, 0.56);

    // 2. Shimmering River Surface
    const riverGrad = ctx.createLinearGradient(0, waterTopY, 0, height);
    riverGrad.addColorStop(0, theme.waterTop);
    riverGrad.addColorStop(1, theme.waterBottom);
    ctx.fillStyle = riverGrad;
    ctx.fillRect(0, waterTopY, width, height - waterTopY);

    // Animated water shimmer lines
    ctx.strokeStyle = theme.waterShimmer;
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const rx = ((i * 150 - this.cameraX * 0.4) % (width + 160) + (width + 160)) % (width + 160) - 80;
      const ry = waterTopY + 14 + (i % 5) * ((height - waterTopY - 26) / 5);
      const len = 36 + Math.sin(this.time * 2 + i) * 14;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + len, ry);
      ctx.stroke();
    }

    // 3. Water Ripples
    for (const r of this.ripples) {
      const sx = anchorScreenX + (r.worldX - this.cameraX);
      const sy = padBaseY + 6 + r.yOffset;
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.alpha);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r.radius, r.radius * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Lotus Lily Pads
    const visibleStart = Math.max(0, Math.floor((this.cameraX - anchorScreenX) / PAD_SPACING) - 1);
    const visibleEnd = visibleStart + Math.ceil(width / PAD_SPACING) + 3;

    for (let idx = visibleStart; idx <= visibleEnd; idx++) {
      const worldX = idx * PAD_SPACING;
      const sx = anchorScreenX + (worldX - this.cameraX);
      const bob = Math.sin(this.time * 2.2 + idx * 1.1) * 3;
      const sy = padBaseY + bob;

      const isCompleted = idx < this.padIndex;
      const isNextTarget = idx === this.padIndex + 1;
      const isCurrent = idx === this.padIndex;

      // Soft glow under next target pad
      if (isNextTarget) {
        const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 68);
        glow.addColorStop(0, 'rgba(251, 191, 36, 0.45)');
        glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 68, 28, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Pad shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(sx, sy + 7, 46, 17, 0, 0, Math.PI * 2);
      ctx.fill();

      // Lily pad body (notched circle)
      ctx.fillStyle = isNextTarget
        ? '#10b981'
        : isCurrent
          ? '#059669'
          : isCompleted
            ? '#047857'
            : '#0f766e';
      ctx.strokeStyle = isNextTarget ? '#fde68a' : 'rgba(167, 243, 208, 0.45)';
      ctx.lineWidth = isNextTarget ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 45, 18, 0, 0.25, Math.PI * 2 - 0.15);
      ctx.lineTo(sx, sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Completed lotus bloom flower
      if (isCompleted) {
        this.drawLotusFlower(ctx, sx - 20, sy - 6);
      }

      // Target Khmer glyph on upcoming pads (synced live from upcomingKeyLabels)
      const label =
        idx > this.padIndex
          ? resolveLotusPadLabel(snapshot, idx - (this.padIndex + 1))
          : undefined;

      if (label) {
        ctx.save();
        ctx.font = '700 20px "Kantumruy Pro", "Noto Sans Khmer", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isNextTarget ? '#fef08a' : 'rgba(226, 232, 240, 0.82)';
        ctx.fillText(truncateKhmer(label, 4), sx, sy - 26);
        ctx.restore();
      }
    }

    // 5. Cute Cambodian Frog Mascot
    const frogWorldX =
      (this.frogFromPad + (this.frogToPad - this.frogFromPad) * this.hopT) *
      PAD_SPACING;
    const hopArcY = Math.sin(this.hopT * Math.PI) * 68;
    const frogBob =
      this.hopT >= 1 ? Math.sin(this.time * 2.2 + this.padIndex * 1.1) * 3 : 0;
    const wobbleX =
      this.wobbleTime > 0 ? Math.sin(this.wobbleTime * 42) * 7 : 0;

    const frogX = anchorScreenX + (frogWorldX - this.cameraX) + wobbleX;
    const frogY = padBaseY - 12 - hopArcY + frogBob;

    this.drawFrogMascot(ctx, frogX, frogY, this.squash, this.hopT < 1, this.wobbleTime > 0);

    // 6. Splash Droplets
    for (const d of this.droplets) {
      const sx = anchorScreenX + (d.x - this.cameraX);
      const sy = padBaseY + d.y;
      const alpha = Math.max(0, 1 - d.life / d.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(sx, sy, d.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawLotusFlower(ctx: CanvasRenderingContext2D, x: number, y: number) {
    ctx.save();
    ctx.translate(x, y);
    const petals = [-0.6, -0.3, 0, 0.3, 0.6];
    for (const ang of petals) {
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.ellipse(0, -6, 3.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, -3, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawFrogMascot(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    squash: number,
    inAir: boolean,
    wobbling: boolean,
  ) {
    ctx.save();
    ctx.translate(x, y);

    const scaleX = 1 + squash * 0.22 - (inAir ? 0.1 : 0);
    const scaleY = 1 - squash * 0.2 + (inAir ? 0.14 : 0);
    ctx.scale(scaleX, scaleY);

    // Back legs
    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.ellipse(-18, 8, 9, 6, -0.25, 0, Math.PI * 2);
    ctx.ellipse(18, 8, 9, 6, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Plump frog body
    ctx.fillStyle = '#4ade80';
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Warm cream belly
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.ellipse(0, 5, 13, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Big expressive eyes
    const eyeOffsets = [-10, 10];
    for (const ex of eyeOffsets) {
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(ex, -14, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, -14, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(ex + 1.5, -14, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + 2.5, -15.5, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Little golden lotus crown / cap
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(-7, -18);
    ctx.lineTo(-3, -26);
    ctx.lineTo(0, -21);
    ctx.lineTo(3, -26);
    ctx.lineTo(7, -18);
    ctx.closePath();
    ctx.fill();

    // Rosy cheeks (brighter if wobbling)
    ctx.fillStyle = wobbling ? 'rgba(251, 113, 133, 0.8)' : 'rgba(244, 114, 182, 0.45)';
    ctx.beginPath();
    ctx.arc(-13, -1, 4, 0, Math.PI * 2);
    ctx.arc(13, -1, 4, 0, Math.PI * 2);
    ctx.fill();

    // Smile
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (wobbling) {
      ctx.arc(0, 1, 4, Math.PI * 1.15, Math.PI * 1.85);
    } else {
      ctx.arc(0, -3, 6, 0.15 * Math.PI, 0.85 * Math.PI);
    }
    ctx.stroke();

    ctx.restore();
  }
}

import { heroSprites } from '../assets/assetManifest';
import { drawWorldBackdrop } from './backdropRenderer';
import { getCachedSprite, preloadWorldAssets } from './spriteLoader';
import type {
  GameInputEvent,
  GameSnapshot,
  MiniGameRenderer,
  WorldVisualTheme,
} from './types';

type RunnerPropKind = 'block' | 'coin' | 'hurdle';

type RunnerProp = {
  id: number;
  worldX: number;
  kind: RunnerPropKind;
  label: string;
  smashed: boolean;
};

type Debris = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  rot: number;
  vrot: number;
};

const PROP_SPACING = 118;

export class AngkorRunnerGame implements MiniGameRenderer {
  readonly id = 'angkor-runner' as const;
  readonly titleEn = 'Angkor Runner';
  readonly titleKh = 'អ្នករត់ប្រាសាទអង្គរ';

  private time = 0;
  private heroWorldX = 0;
  private targetWorldX = 0;
  private jumpT = 1; // 0..1 when leaping over hurdle or smashing block
  private jumpHeight = 52;
  private speedBurst = 0; // 0..1 golden speed burst on word complete
  private stumble = 0;
  private stepCount = 0;
  private props: RunnerProp[] = [];
  private debris: Debris[] = [];
  private nextPropId = 1;

  reset(snapshot: GameSnapshot): void {
    preloadWorldAssets(snapshot.worldId);
    this.time = 0;
    this.heroWorldX = 0;
    this.targetWorldX = 0;
    this.jumpT = 1;
    this.speedBurst = 0;
    this.stumble = 0;
    this.stepCount = 0;
    this.props = [];
    this.debris = [];
    this.ensurePropsAhead(snapshot);
  }

  private ensurePropsAhead(snapshot: GameSnapshot) {
    const minAheadX = this.targetWorldX + 1100;
    let lastX =
      this.props.length > 0
        ? this.props[this.props.length - 1].worldX
        : PROP_SPACING;

    while (lastX < minAheadX) {
      const idx = this.nextPropId++;
      const kind: RunnerPropKind =
        idx % 3 === 1 ? 'block' : idx % 3 === 2 ? 'coin' : 'hurdle';
      const label =
        idx === this.stepCount + 1
          ? snapshot.activeCluster || snapshot.activeLabel
          : snapshot.upcomingLabels[(idx - 1) % Math.max(1, snapshot.upcomingLabels.length)] ||
            snapshot.activeCluster ||
            '★';

      this.props.push({
        id: idx,
        worldX: lastX,
        kind,
        label,
        smashed: false,
      });
      lastX += PROP_SPACING;
    }

    // Keep prop list lean
    if (this.props.length > 24) {
      this.props = this.props.filter((p) => p.worldX > this.heroWorldX - 300);
    }
  }

  private spawnBurst(worldX: number, yOffset: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 70 + Math.random() * 140;
      this.debris.push({
        x: worldX,
        y: yOffset,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 75,
        size: 3.5 + Math.random() * 4,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.3,
        color: i % 2 === 0 ? '#fde047' : color,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 12,
      });
    }
  }

  onEvent(event: GameInputEvent, snapshot: GameSnapshot): void {
    if (event.type === 'stage-reset') {
      this.reset(snapshot);
      return;
    }

    if (event.type === 'key-hit') {
      this.stepCount += 1;
      this.targetWorldX += PROP_SPACING;
      this.stumble = 0;

      // Find the next unsmashed prop to interact with
      const nextProp = this.props.find((p) => !p.smashed);
      if (nextProp) {
        nextProp.smashed = true;
        if (nextProp.kind === 'hurdle') {
          this.jumpT = 0;
          this.jumpHeight = 62;
          this.spawnBurst(nextProp.worldX, -20, '#34d399', 8);
        } else if (nextProp.kind === 'coin') {
          this.jumpT = 0;
          this.jumpHeight = 42;
          this.spawnBurst(nextProp.worldX, -58, '#fbbf24', 12);
        } else {
          // Smash stone block
          this.jumpT = 0;
          this.jumpHeight = 28;
          this.spawnBurst(nextProp.worldX, -32, '#d97706', 14);
        }
      } else {
        this.jumpT = 0;
        this.jumpHeight = 32;
      }

      this.ensurePropsAhead(snapshot);
      return;
    }

    if (event.type === 'item-complete') {
      // Word completed -> exhilarating Speed Burst!
      this.speedBurst = 1;
      this.spawnBurst(this.heroWorldX + 20, -40, '#fde047', 22);
      return;
    }

    if (event.type === 'mistake') {
      this.stumble = 0.32;
      this.spawnBurst(this.heroWorldX, -8, '#fda4af', 6);
      return;
    }

    if (event.type === 'stage-complete') {
      this.speedBurst = 1;
      this.spawnBurst(this.heroWorldX + 40, -50, '#34d399', 28);
    }
  }

  update(dt: number, _width: number, _height: number, snapshot: GameSnapshot): void {
    this.time += dt;

    // Smooth forward dash toward targetWorldX
    const speedFactor = this.speedBurst > 0 ? 12 : 8.5;
    this.heroWorldX += (this.targetWorldX - this.heroWorldX) * Math.min(1, dt * speedFactor);

    if (this.jumpT < 1) {
      this.jumpT = Math.min(1, this.jumpT + dt * 5.2);
    }

    this.speedBurst = Math.max(0, this.speedBurst - dt * 1.4);
    this.stumble = Math.max(0, this.stumble - dt);

    this.debris = this.debris.filter((d) => {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 360 * dt;
      d.rot += d.vrot * dt;
      d.life += dt;
      return d.life < d.maxLife;
    });

    this.ensurePropsAhead(snapshot);
  }

  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    theme: WorldVisualTheme,
    snapshot: GameSnapshot,
  ): void {
    const groundY = height * 0.78;
    const heroScreenX = width * 0.24;

    // 1. World-themed parallax illustrated backdrop
    const hasIllustratedBg = drawWorldBackdrop(
      ctx,
      width,
      height,
      theme,
      this.heroWorldX,
      this.time,
      0.76,
    );

    // 2. Speed-burst anime wind streaks on word complete
    if (this.speedBurst > 0.05) {
      ctx.save();
      ctx.globalAlpha = this.speedBurst * 0.45;
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const sy = height * (0.24 + i * 0.07);
        const sx = ((width - ((this.time * 900 + i * 170) % (width + 200))) + 100);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 95, sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Carved Sandstone Causeway Ground (subtle translucent lane over illustrated backdrop)
    if (!hasIllustratedBg) {
      const groundGrad = ctx.createLinearGradient(0, groundY, 0, height);
      groundGrad.addColorStop(0, theme.groundTop);
      groundGrad.addColorStop(1, theme.groundBottom);
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, groundY, width, height - groundY);
    } else {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.fillRect(0, groundY, width, height - groundY);
    }

    // Top sandstone trim + scrolling stone brick seams
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(0, groundY, width, 4);
    ctx.globalAlpha = 1;

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = 2;
    const brickW = 64;
    const offset = ((this.heroWorldX % brickW) + brickW) % brickW;
    for (let x = -offset; x < width + brickW; x += brickW) {
      ctx.beginPath();
      ctx.moveTo(x, groundY + 4);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    // 4. Interactive Props (Stone Blocks, Floating Lotus Coins, Temple Hurdles)
    for (const p of this.props) {
      if (p.smashed) continue;
      const sx = heroScreenX + (p.worldX - this.heroWorldX);
      if (sx < -60 || sx > width + 80) continue;

      if (p.kind === 'block') {
        // Carved golden-rimmed Khmer stone rune block
        ctx.fillStyle = '#92400e';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(sx - 20, groundY - 42, 40, 40, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fef3c7';
        ctx.font = '700 15px "Kantumruy Pro", "Noto Sans Khmer", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.label.slice(0, 3), sx, groundY - 22);
      } else if (p.kind === 'coin') {
        // Spinning floating lotus coin
        const bob = Math.sin(this.time * 4 + p.id) * 5;
        const spinW = 6 + Math.abs(Math.cos(this.time * 4.5 + p.id)) * 11;
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(sx, groundY - 60 + bob, spinW, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Low temple stone hurdle
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx - 16, groundY);
        ctx.lineTo(sx - 10, groundY - 28);
        ctx.lineTo(sx + 10, groundY - 28);
        ctx.lineTo(sx + 16, groundY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // 5. Khmer Explorer Hero (with Speed Burst afterimages)
    const jumpArc = Math.sin(this.jumpT * Math.PI) * this.jumpHeight;
    const stumbleX = this.stumble > 0 ? Math.sin(this.stumble * 48) * 6 : 0;
    const heroY = groundY - jumpArc;
    const isMoving = Math.abs(this.targetWorldX - this.heroWorldX) > 2 || this.speedBurst > 0;

    if (this.speedBurst > 0.1) {
      for (let g = 1; g <= 2; g++) {
        ctx.save();
        ctx.globalAlpha = this.speedBurst * (0.35 / g);
        this.drawHero(ctx, heroScreenX - g * 18, heroY, true, theme.accent);
        ctx.restore();
      }
    }

    this.drawHero(ctx, heroScreenX + stumbleX, heroY, isMoving, theme.accent);

    // 6. Active word banner floating softly above hero during Speed Burst
    if (this.speedBurst > 0.15) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.speedBurst * 1.4);
      ctx.font = '700 18px "Kantumruy Pro", "Noto Sans Khmer", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText(`⚡ SPEED BURST! ${snapshot.combo}x`, heroScreenX + 20, heroY - 78);
      ctx.restore();
    }

    // 7. Sandstone Debris & Coin Sparkles
    for (const d of this.debris) {
      const sx = heroScreenX + (d.x - this.heroWorldX);
      const sy = groundY + d.y;
      const alpha = Math.max(0, 1 - d.life / d.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sx, sy);
      ctx.rotate(d.rot);
      ctx.fillStyle = d.color;
      ctx.fillRect(-d.size / 2, -d.size / 2, d.size, d.size);
      ctx.restore();
    }
  }

  private drawHero(
    ctx: CanvasRenderingContext2D,
    x: number,
    groundY: number,
    isMoving: boolean,
    accent: string,
  ) {
    const heroImg = getCachedSprite(heroSprites.angkorHero);
    ctx.save();
    ctx.translate(x, groundY);

    // Shadow on ground
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 24, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (heroImg) {
      const size = 112;
      const runBob = isMoving ? Math.abs(Math.sin(this.time * 16)) * 6 : Math.sin(this.time * 3) * 1.5;
      const lean = isMoving ? 0.08 : 0;
      ctx.translate(0, -runBob);
      ctx.rotate(lean);
      ctx.drawImage(heroImg, -size * 0.5, -size * 0.92, size, size);
      ctx.restore();
      return;
    }

    const stride = isMoving ? Math.sin(this.time * 18) * 9 : Math.sin(this.time * 3) * 1.5;

    // Flowing red/gold krama scarf trailing behind
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, -34);
    ctx.quadraticCurveTo(
      -20,
      -36 + Math.sin(this.time * 14) * 5,
      -32,
      -28 + Math.cos(this.time * 14) * 5,
    );
    ctx.stroke();

    // Animated legs
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-3, -18);
    ctx.lineTo(-4 + stride, -3);
    ctx.moveTo(3, -18);
    ctx.lineTo(4 - stride, -3);
    ctx.stroke();

    // Explorer tunic body
    ctx.fillStyle = accent;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-11, -38, 22, 22, 7);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -47, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Explorer headband / golden crest
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-11, -53, 22, 4);

    // Determined eyes facing right
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(4, -47, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

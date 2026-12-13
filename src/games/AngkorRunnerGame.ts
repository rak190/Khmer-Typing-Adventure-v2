import { heroSprites } from '../assets/assetManifest';
import { drawWorldBackdrop } from './backdropRenderer';
import { getCachedSprite, preloadWorldAssets } from './spriteLoader';
import type {
  GameInputEvent,
  GameSnapshot,
  MiniGameRenderer,
  WorldVisualTheme,
} from './types';

export type RunnerPropKind = 'overhead-block' | 'pipe' | 'enemy';

type RunnerProp = {
  id: number;
  worldX: number;
  kind: RunnerPropKind;
  cleared: boolean;
  clearT: number; // seconds since cleared
  offsetX: number; // enemy walking drift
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

type PoppingCoin = {
  worldX: number;
  t: number; // negative = waiting to pop
};

const PROP_SPACING = 132;
const KHMER_FONT = '"Kantumruy Pro", "Noto Sans Khmer", sans-serif';
const BLOCK_H = 44;
const PIPE_H = 56;
const COMBINING_MARK = /^[\u17B6-\u17D3\u17DD]/u;

/** Pure: kind of the n-th prop in the endless sequence (block, pipe, enemy, ...). */
export function runnerPropKindForId(id: number): RunnerPropKind {
  const m = (((id - 1) % 3) + 3) % 3;
  return m === 0 ? 'overhead-block' : m === 1 ? 'pipe' : 'enemy';
}

/** Pure: font size for a Khmer label so full clusters never clip. */
export function runnerLabelFontPx(label: string): number {
  const len = [...label].length;
  if (len <= 1) return 22;
  if (len <= 2) return 20;
  if (len <= 4) return 18;
  return 16;
}

function displayLabel(label: string): string {
  // Stand-alone combining marks (Coeng, vowels) get a dotted circle so they stay visible.
  return COMBINING_MARK.test(label) ? `\u25CC${label}` : label;
}

export class AngkorRunnerGame implements MiniGameRenderer {
  readonly id = 'angkor-runner' as const;
  readonly titleEn = 'Angkor Runner';
  readonly titleKh = 'អ្នករត់ប្រាសាទអង្គរ';

  private time = 0;
  private heroWorldX = 0;
  private targetWorldX = 0;
  private jumpT = 1;
  private jumpHeight = 52;
  private jumpSpeed = 4;
  private speedBurst = 0;
  private bonk = 0; // 0..BONK_TIME
  private mistakeFlash = 0;
  private shake = 0;
  private props: RunnerProp[] = [];
  private debris: Debris[] = [];
  private coins: PoppingCoin[] = [];
  private nextPropId = 1;
  private gateWorldX = Number.POSITIVE_INFINITY;
  private finished = false;
  private finishT = 0;
  private confettiTimer = 0;
  private pedestalLift = 0;

  reset(snapshot: GameSnapshot): void {
    preloadWorldAssets(snapshot.worldId);
    this.time = 0;
    this.heroWorldX = 0;
    this.targetWorldX = 0;
    this.jumpT = 1;
    this.speedBurst = 0;
    this.bonk = 0;
    this.mistakeFlash = 0;
    this.shake = 0;
    this.props = [];
    this.debris = [];
    this.coins = [];
    this.nextPropId = 1;
    this.gateWorldX = Number.POSITIVE_INFINITY;
    this.finished = false;
    this.finishT = 0;
    this.confettiTimer = 0;
    this.pedestalLift = 0;
    this.ensurePropsAhead();
  }

  private ensurePropsAhead() {
    const minAheadX = this.targetWorldX + 1300;
    let lastX =
      this.props.length > 0
        ? this.props[this.props.length - 1].worldX
        : this.targetWorldX;

    while (lastX < minAheadX) {
      const id = this.nextPropId++;
      lastX += PROP_SPACING;
      this.props.push({
        id,
        worldX: lastX,
        kind: runnerPropKindForId(id),
        cleared: false,
        clearT: 0,
        offsetX: 0,
      });
    }

    if (this.props.length > 24) {
      this.props = this.props.filter((p) => p.worldX > this.heroWorldX - 400);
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
    if (this.finished && event.type !== 'stage-complete') return;

    if (event.type === 'key-hit') {
      this.targetWorldX += PROP_SPACING;
      this.bonk = 0;
      this.mistakeFlash = 0;

      const next = this.props.find((p) => !p.cleared);
      if (next) {
        next.cleared = true;
        next.clearT = 0;
        this.jumpT = 0;
        if (next.kind === 'overhead-block') {
          // Hero leaps straight up and head-butts the golden ? block
          this.jumpHeight = 30;
          this.jumpSpeed = 6;
          this.coins.push({ worldX: next.worldX, t: -0.07 });
          this.spawnBurst(next.worldX, -(125 + BLOCK_H / 2), '#fbbf24', 10);
        } else if (next.kind === 'pipe') {
          // High parabolic Mario jump over the pillar, grabbing the rune badge
          this.jumpHeight = 82;
          this.jumpSpeed = 3.4;
          this.spawnBurst(next.worldX, -(PIPE_H + 36), '#67e8f9', 12);
        } else {
          // Stomp the temple imp
          this.jumpHeight = 64;
          this.jumpSpeed = 3.8;
          this.spawnBurst(next.worldX + next.offsetX, -16, '#fde047', 14);
        }
      } else {
        this.jumpT = 0;
        this.jumpHeight = 32;
        this.jumpSpeed = 5;
      }

      this.ensurePropsAhead();
      return;
    }

    if (event.type === 'item-complete') {
      this.speedBurst = 1;
      this.spawnBurst(this.heroWorldX + 20, -40, '#fde047', 22);
      return;
    }

    if (event.type === 'mistake') {
      // Comical Mario bonk: little backward bump + hop, micro-shake, red "!" flash
      this.bonk = 0.38;
      this.mistakeFlash = 0.55;
      this.shake = 0.22;
      return;
    }

    if (event.type === 'stage-complete') {
      this.finished = true;
      this.finishT = 0;
      if (Number.isFinite(this.gateWorldX)) {
        this.targetWorldX = this.gateWorldX;
      } else {
        this.gateWorldX = this.targetWorldX + PROP_SPACING;
        this.targetWorldX = this.gateWorldX;
      }
      this.jumpT = 0;
      this.jumpHeight = 72;
      this.jumpSpeed = 2.6;
      this.speedBurst = 1;
      this.spawnBurst(this.gateWorldX, -150, '#fde047', 28);
    }
  }

  update(dt: number, _width: number, _height: number, snapshot: GameSnapshot): void {
    this.time += dt;

    const speedFactor = this.speedBurst > 0 ? 12 : 8.5;
    this.heroWorldX += (this.targetWorldX - this.heroWorldX) * Math.min(1, dt * speedFactor);

    if (this.jumpT < 1) {
      this.jumpT = Math.min(1, this.jumpT + dt * this.jumpSpeed);
    }

    this.speedBurst = Math.max(0, this.speedBurst - dt * 1.4);
    this.bonk = Math.max(0, this.bonk - dt);
    this.mistakeFlash = Math.max(0, this.mistakeFlash - dt);
    this.shake = Math.max(0, this.shake - dt);

    for (const p of this.props) {
      if (p.cleared) {
        p.clearT += dt;
      } else if (p.kind === 'enemy') {
        p.offsetX = -((this.time * 20 + p.id * 13) % 26);
      }
    }

    // Victory gate placement: only on the final item
    if (!this.finished) {
      if (snapshot.itemIndex >= Math.max(0, snapshot.totalItems - 1)) {
        const remaining = Math.max(0, snapshot.totalStepsInItem - snapshot.stepIndex);
        this.gateWorldX = this.targetWorldX + (remaining + 1) * PROP_SPACING;
      } else {
        this.gateWorldX = Number.POSITIVE_INFINITY;
      }
    } else {
      this.finishT += dt;
      const onPedestal = Math.abs(this.gateWorldX - this.heroWorldX) < 16;
      this.pedestalLift +=
        ((onPedestal ? 28 : 0) - this.pedestalLift) * Math.min(1, dt * 12);
      if (this.finishT < 3.2) {
        this.confettiTimer -= dt;
        if (this.confettiTimer <= 0) {
          this.confettiTimer = 0.16;
          const colors = ['#fde047', '#f472b6', '#34d399', '#60a5fa'];
          this.spawnBurst(
            this.gateWorldX + (Math.random() - 0.5) * 220,
            -(120 + Math.random() * 70),
            colors[Math.floor(Math.random() * colors.length)],
            12,
          );
        }
      }
    }

    for (const c of this.coins) c.t += dt;
    this.coins = this.coins.filter((c) => c.t < 0.9);

    this.debris = this.debris.filter((d) => {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 360 * dt;
      d.rot += d.vrot * dt;
      d.life += dt;
      return d.life < d.maxLife;
    });

    this.ensurePropsAhead();
  }

  private drawLabelBadge(
    ctx: CanvasRenderingContext2D,
    label: string,
    cx: number,
    cy: number,
    active: boolean,
    minW: number,
    h: number,
    fill: string,
    stroke: string,
    textColor: string,
  ): number {
    const text = displayLabel(label);
    const fontPx = runnerLabelFontPx(label);
    ctx.font = `700 ${fontPx}px ${KHMER_FONT}`;
    const w = Math.max(minW, Math.ceil(ctx.measureText(text).width) + 22);

    ctx.save();
    if (active) {
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 20;
    }
    ctx.fillStyle = fill;
    ctx.strokeStyle = active ? '#fde047' : stroke;
    ctx.lineWidth = active ? 3 : 2;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = textColor;
    ctx.font = `700 ${fontPx}px ${KHMER_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 1);
    return w;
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
    const labels = snapshot.upcomingKeyLabels ?? [];

    ctx.save();
    if (this.shake > 0) {
      ctx.translate(
        Math.sin(this.time * 90) * 3 * (this.shake / 0.22),
        Math.cos(this.time * 77) * 2 * (this.shake / 0.22),
      );
    }

    const hasIllustratedBg = drawWorldBackdrop(
      ctx,
      width,
      height,
      theme,
      this.heroWorldX,
      this.time,
      0.76,
    );

    if (this.speedBurst > 0.05) {
      ctx.save();
      ctx.globalAlpha = this.speedBurst * 0.45;
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const sy = height * (0.24 + i * 0.07);
        const sx = width - ((this.time * 900 + i * 170) % (width + 200)) + 100;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 95, sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Ground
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

    // Victory archway (behind props/hero)
    if (Number.isFinite(this.gateWorldX)) {
      const gx = heroScreenX + (this.gateWorldX - this.heroWorldX);
      if (gx > -200 && gx < width + 200) {
        this.drawVictoryGate(ctx, gx, groundY, theme);
      }
    }

    // Props: labels are read LIVE from snapshot.upcomingKeyLabels by unsmashed index
    const blockBottom = Math.max(groundY - 125, 96);
    let unsmashedIndex = 0;
    let activeX = heroScreenX + PROP_SPACING;
    let activeY = groundY - 60;

    for (const p of this.props) {
      const baseSx = heroScreenX + (p.worldX - this.heroWorldX);
      const sx = p.kind === 'enemy' ? baseSx + p.offsetX : baseSx;
      let label = '';
      let isActive = false;

      if (!p.cleared) {
        const idx = unsmashedIndex++;
        if (idx >= labels.length) continue; // queue exhausted: no prop beyond the end
        label = labels[idx];
        isActive = idx === 0;
      }
      if (sx < -120 || sx > width + 140) continue;

      if (isActive) {
        activeX = sx;
        activeY =
          p.kind === 'overhead-block' ? blockBottom - BLOCK_H / 2 : groundY - PIPE_H;
      }

      if (p.kind === 'overhead-block') {
        const bounce =
          p.cleared && p.clearT > 0.07 && p.clearT < 0.3
            ? Math.sin(((p.clearT - 0.07) / 0.23) * Math.PI) * 16
            : 0;
        const cy = blockBottom - BLOCK_H / 2 - bounce;
        if (!p.cleared) {
          const w = this.drawLabelBadge(
            ctx,
            label,
            sx,
            cy,
            isActive,
            52,
            BLOCK_H,
            '#f59e0b',
            '#92400e',
            '#3b1d04',
          );
          // "?" rivet marker
          ctx.fillStyle = '#fff7ed';
          ctx.font = `800 11px ${KHMER_FONT}`;
          ctx.textAlign = 'left';
          ctx.fillText('?', sx - w / 2 + 5, cy - BLOCK_H / 2 + 10);
        } else {
          // Spent carved stone block
          ctx.fillStyle = '#78716c';
          ctx.strokeStyle = '#44403c';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(sx - 26, cy - BLOCK_H / 2, 52, BLOCK_H, 6);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = 'rgba(0,0,0,0.25)';
          ctx.beginPath();
          ctx.moveTo(sx - 14, cy);
          ctx.lineTo(sx + 14, cy);
          ctx.stroke();
        }
      } else if (p.kind === 'pipe') {
        // Carved temple pillar
        ctx.fillStyle = '#64748b';
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(sx - 20, groundY - PIPE_H, 40, PIPE_H, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(sx - 25, groundY - PIPE_H - 8, 50, 10);
        ctx.fillStyle = 'rgba(16,185,129,0.55)'; // moss
        ctx.fillRect(sx - 20, groundY - PIPE_H + 14, 40, 4);

        if (!p.cleared) {
          const bob = Math.sin(this.time * 4 + p.id) * 3;
          this.drawLabelBadge(
            ctx,
            label,
            sx,
            groundY - PIPE_H - 36 + bob,
            isActive,
            44,
            34,
            '#0f172a',
            '#67e8f9',
            '#e0f2fe',
          );
        }
      } else {
        // Temple imp / stone crab
        const squash = p.cleared ? Math.max(0.16, 1 - p.clearT * 8) : 1;
        const fade = p.cleared ? Math.max(0, 1 - Math.max(0, p.clearT - 0.6) / 0.5) : 1;
        if (fade > 0) {
          ctx.save();
          ctx.globalAlpha = fade;
          ctx.translate(sx, groundY);
          ctx.scale(p.cleared ? 1 + (1 - squash) * 0.7 : 1, squash);
          const scuttle = p.cleared ? 0 : Math.sin(this.time * 14 + p.id) * 2;
          ctx.fillStyle = '#b45309';
          ctx.strokeStyle = '#451a03';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(0, -14, 20, 14, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = '#451a03';
          ctx.beginPath();
          ctx.moveTo(-16, -4);
          ctx.lineTo(-22 + scuttle, 2);
          ctx.moveTo(16, -4);
          ctx.lineTo(22 - scuttle, 2);
          ctx.stroke();
          ctx.fillStyle = '#fef9c3';
          ctx.beginPath();
          ctx.arc(-7, -18, 4, 0, Math.PI * 2);
          ctx.arc(7, -18, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(-8, -18, 1.8, 0, Math.PI * 2);
          ctx.arc(6, -18, 1.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        if (!p.cleared) {
          this.drawLabelBadge(
            ctx,
            label,
            sx,
            groundY - 60,
            isActive,
            44,
            34,
            '#1e1b4b',
            '#fbbf24',
            '#fef3c7',
          );
        }
      }
    }

    // Popping lotus coins from head-butted blocks
    for (const c of this.coins) {
      if (c.t < 0) continue;
      const k = c.t / 0.8;
      const sx = heroScreenX + (c.worldX - this.heroWorldX);
      const sy = blockBottom - BLOCK_H - 8 - k * 70;
      const spinW = 3 + Math.abs(Math.cos(this.time * 14)) * 11;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k * k);
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sx, sy, spinW, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Hero
    const jumpArc = Math.sin(this.jumpT * Math.PI) * this.jumpHeight;
    const bonkK = this.bonk > 0 ? this.bonk / 0.38 : 0;
    const bonkX = bonkK > 0 ? -Math.sin((1 - bonkK) * Math.PI) * 16 : 0;
    const bonkHop = bonkK > 0 ? Math.sin((1 - bonkK) * Math.PI) * 14 : 0;
    const heroY = groundY - jumpArc - bonkHop - this.pedestalLift;
    const isMoving = Math.abs(this.targetWorldX - this.heroWorldX) > 2 || this.speedBurst > 0;

    if (this.speedBurst > 0.1) {
      for (let g = 1; g <= 2; g++) {
        ctx.save();
        ctx.globalAlpha = this.speedBurst * (0.35 / g);
        this.drawHero(ctx, heroScreenX - g * 18, heroY, true, theme.accent);
        ctx.restore();
      }
    }
    this.drawHero(ctx, heroScreenX + bonkX, heroY, isMoving, theme.accent);

    // Mistake feedback on the active obstacle: red flash + cartoon "!"
    if (this.mistakeFlash > 0) {
      const a = Math.min(1, this.mistakeFlash / 0.4);
      ctx.save();
      ctx.globalAlpha = a * 0.5;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(activeX, activeY, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = a;
      ctx.fillStyle = '#fef2f2';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(activeX, activeY - 46, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.font = '900 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', activeX, activeY - 45);
      ctx.restore();
    }

    if (this.speedBurst > 0.15) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.speedBurst * 1.4);
      ctx.font = `700 18px ${KHMER_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText(`\u26A1 SPEED BURST! ${snapshot.combo}x`, heroScreenX + 20, heroY - 120);
      ctx.restore();
    }

    // Debris, sparkles, confetti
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

    ctx.restore();
  }

  private drawVictoryGate(
    ctx: CanvasRenderingContext2D,
    gx: number,
    groundY: number,
    theme: WorldVisualTheme,
  ) {
    ctx.save();
    // Pedestal
    ctx.fillStyle = '#a8a29e';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(gx - 34, groundY - 28, 68, 28, 4);
    ctx.fill();
    ctx.stroke();

    // Pillars
    ctx.fillStyle = '#78716c';
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    for (const dx of [-62, 62]) {
      ctx.beginPath();
      ctx.roundRect(gx + dx - 14, groundY - 150, 28, 150, 4);
      ctx.fill();
      ctx.stroke();
    }
    // Arch lintel with golden trim
    ctx.fillStyle = '#57534e';
    ctx.beginPath();
    ctx.roundRect(gx - 84, groundY - 172, 168, 26, 8);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Tiered Angkor spire
    ctx.fillStyle = '#78716c';
    ctx.beginPath();
    ctx.moveTo(gx - 34, groundY - 172);
    ctx.lineTo(gx, groundY - 214);
    ctx.lineTo(gx + 34, groundY - 172);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Flagpole + waving flag
    ctx.strokeStyle = '#e7e5e4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(gx, groundY - 214);
    ctx.lineTo(gx, groundY - 250);
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    const wave = Math.sin(this.time * 6) * 4;
    ctx.moveTo(gx, groundY - 250);
    ctx.lineTo(gx + 30, groundY - 243 + wave);
    ctx.lineTo(gx, groundY - 234);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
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

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-3, -18);
    ctx.lineTo(-4 + stride, -3);
    ctx.moveTo(3, -18);
    ctx.lineTo(4 - stride, -3);
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-11, -38, 22, 22, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -47, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-11, -53, 22, 4);

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(4, -47, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

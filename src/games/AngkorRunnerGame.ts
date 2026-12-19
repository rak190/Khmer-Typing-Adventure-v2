import { heroSprites } from '../assets/assetManifest';
import { soundEngine } from '../audio/soundEngine';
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
  isStar?: boolean;
};

type DustPuff = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
};

type PoppingCoin = {
  worldX: number;
  t: number; // negative = waiting to pop
};

type FloatingPopup = {
  worldX: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  big?: boolean;
};

const PROP_SPACING = 132;
const KHMER_FONT = '"Kantumruy Pro", "Noto Sans Khmer", sans-serif';
const BLOCK_H = 44;
const PIPE_H = 56;
const COMBINING_MARK = /^[\u17B6-\u17D3\u17DD]/u;

const MAX_DEBRIS = 96;
const MAX_DUST = 28;
const MAX_POPUPS = 16;
const MAX_COINS = 10;
const HIT_STOP_SECONDS = 0.045; // 45ms crunchy freeze frame
const LAND_SQUASH_SECONDS = 0.16;
const DIZZY_SECONDS = 0.6;
const RAINBOW_STAR_COLORS = ['#fde047', '#38bdf8', '#f472b6', '#34d399', '#fb923c', '#c084fc'];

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
  private hitStopTimer = 0;
  private landSquashTimer = 0;
  private speedBurst = 0;
  private starPowerLerp = 0; // 0..1 smooth Angkor Star Power aura (combo >= 10)
  private starTrailAcc = 0;
  private currentCombo = 0;
  private bonk = 0; // 0..0.38 backward hop
  private dizzyTimer = 0; // 0..0.6 spinning 3-star dizzy halo
  private mistakeFlash = 0;
  private shake = 0;
  private props: RunnerProp[] = [];
  private debris: Debris[] = [];
  private dust: DustPuff[] = [];
  private coins: PoppingCoin[] = [];
  private popups: FloatingPopup[] = [];
  private nextPropId = 1;
  private gateWorldX = Number.POSITIVE_INFINITY;
  private finished = false;
  private finishT = 0;
  private fireworkTimer = 0;
  private pedestalLift = 0;
  private victoryHopT = 1;

  reset(snapshot: GameSnapshot): void {
    preloadWorldAssets(snapshot.worldId);
    this.time = 0;
    this.heroWorldX = 0;
    this.targetWorldX = 0;
    this.jumpT = 1;
    this.hitStopTimer = 0;
    this.landSquashTimer = 0;
    this.speedBurst = 0;
    this.starPowerLerp = 0;
    this.starTrailAcc = 0;
    this.currentCombo = snapshot.combo ?? 0;
    this.bonk = 0;
    this.dizzyTimer = 0;
    this.mistakeFlash = 0;
    this.shake = 0;
    this.props = [];
    this.debris = [];
    this.dust = [];
    this.coins = [];
    this.popups = [];
    this.nextPropId = 1;
    this.gateWorldX = Number.POSITIVE_INFINITY;
    this.finished = false;
    this.finishT = 0;
    this.fireworkTimer = 0;
    this.pedestalLift = 0;
    this.victoryHopT = 1;
    this.ensurePropsAhead();
  }

  private pushCapped<T>(arr: T[], item: T, max: number) {
    if (arr.length >= max) {
      arr.shift();
    }
    arr.push(item);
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

  private spawnBurst(
    worldX: number,
    yOffset: number,
    color: string,
    count: number,
    asStars = false,
  ) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 75 + Math.random() * 145;
      this.pushCapped(
        this.debris,
        {
          x: worldX,
          y: yOffset,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 80,
          size: asStars ? 5.5 + Math.random() * 3.5 : 3.5 + Math.random() * 4,
          life: 0,
          maxLife: 0.48 + Math.random() * 0.32,
          color: i % 2 === 0 ? '#fde047' : color,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 12,
          isStar: asStars,
        },
        MAX_DEBRIS,
      );
    }
  }

  private spawnLandingDust(worldX: number) {
    for (let i = 0; i < 6; i++) {
      const dir = i < 3 ? -1 : 1;
      this.pushCapped(
        this.dust,
        {
          x: worldX + dir * (8 + Math.random() * 10),
          y: -2,
          vx: dir * (35 + Math.random() * 55),
          vy: -14 - Math.random() * 24,
          radius: 4.5 + Math.random() * 4.5,
          life: 0,
          maxLife: 0.32 + Math.random() * 0.16,
        },
        MAX_DUST,
      );
    }
  }

  private spawnPopup(
    worldX: number,
    y: number,
    text: string,
    color: string,
    big = false,
  ) {
    this.pushCapped(
      this.popups,
      {
        worldX,
        y,
        vy: big ? -58 : -48,
        life: 0,
        maxLife: big ? 0.95 : 0.78,
        text,
        color,
        big,
      },
      MAX_POPUPS,
    );
  }

  onEvent(event: GameInputEvent, snapshot: GameSnapshot): void {
    if (event.type === 'stage-reset') {
      this.reset(snapshot);
      return;
    }
    this.currentCombo = snapshot.combo ?? this.currentCombo;
    if (this.finished && event.type !== 'stage-complete') return;

    if (event.type === 'key-hit') {
      this.targetWorldX += PROP_SPACING;
      this.bonk = 0;
      this.dizzyTimer = 0;
      this.mistakeFlash = 0;

      const next = this.props.find((p) => !p.cleared);
      if (next) {
        next.cleared = true;
        next.clearT = 0;
        this.jumpT = 0;
        if (next.kind === 'overhead-block') {
          // Hero leaps straight up and head-butts the golden ? block
          this.jumpHeight = 36;
          this.jumpSpeed = 5.6;
          this.hitStopTimer = HIT_STOP_SECONDS;
          this.pushCapped(this.coins, { worldX: next.worldX, t: -0.05 }, MAX_COINS);
          this.spawnBurst(next.worldX, -(125 + BLOCK_H / 2), '#fbbf24', 12, true);
          this.spawnPopup(next.worldX, -(125 + BLOCK_H + 18), '+50', '#fde047');
          soundEngine.playMarioCoinChime();
        } else if (next.kind === 'pipe') {
          // High parabolic Mario jump over the emerald temple pipe
          this.jumpHeight = 84;
          this.jumpSpeed = 3.4;
          this.spawnBurst(next.worldX, -(PIPE_H + 36), '#67e8f9', 12, true);
          this.spawnPopup(next.worldX, -(PIPE_H + 54), '+50', '#67e8f9');
        } else {
          // Stomp the googly-eyed temple crab into a squashed pancake!
          this.jumpHeight = 66;
          this.jumpSpeed = 3.8;
          this.hitStopTimer = HIT_STOP_SECONDS;
          this.spawnBurst(next.worldX + next.offsetX, -18, '#fde047', 14, true);
          this.spawnPopup(next.worldX + next.offsetX, -42, '+100', '#fef08a', true);
          soundEngine.playEnemyStompPop();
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
      this.spawnBurst(this.heroWorldX + 20, -44, '#fde047', 18, true);
      return;
    }

    if (event.type === 'mistake') {
      // Comical Mario bonk: backward hop, 0.6s 3-star dizzy halo, "BONK! 💫", cartoon bonk SFX
      this.bonk = 0.38;
      this.dizzyTimer = DIZZY_SECONDS;
      this.mistakeFlash = 0.55;
      this.shake = 0.22;
      this.spawnPopup(this.heroWorldX, -108, 'BONK! 💫', '#fda4af', true);
      soundEngine.playCartoonBonk();
      return;
    }

    if (event.type === 'stage-complete') {
      this.finished = true;
      this.finishT = 0;
      this.victoryHopT = 1;
      if (Number.isFinite(this.gateWorldX)) {
        this.targetWorldX = this.gateWorldX;
      } else {
        this.gateWorldX = this.targetWorldX + PROP_SPACING;
        this.targetWorldX = this.gateWorldX;
      }
      this.jumpT = 0;
      this.jumpHeight = 76;
      this.jumpSpeed = 2.6;
      this.speedBurst = 1;
      this.spawnBurst(this.gateWorldX, -165, '#fde047', 24, true);
    }
  }

  update(dt: number, _width: number, _height: number, snapshot: GameSnapshot): void {
    this.currentCombo = snapshot.combo ?? this.currentCombo;

    // Brief 45ms hit-stop freeze frame on block head-butts & enemy stomps
    let simDt = dt;
    if (this.hitStopTimer > 0) {
      const consumed = Math.min(this.hitStopTimer, dt);
      this.hitStopTimer -= consumed;
      simDt = dt - consumed;
      if (simDt <= 0) {
        return;
      }
    }

    this.time += simDt;

    const speedFactor = this.speedBurst > 0 || this.starPowerLerp > 0.4 ? 12.5 : 8.5;
    this.heroWorldX +=
      (this.targetWorldX - this.heroWorldX) * Math.min(1, simDt * speedFactor);

    // Track landing transition to trigger landing squash + sandstone dust puffs
    const wasInAir = this.jumpT < 1;
    if (this.jumpT < 1) {
      this.jumpT = Math.min(1, this.jumpT + simDt * this.jumpSpeed);
      if (wasInAir && this.jumpT >= 1) {
        this.landSquashTimer = LAND_SQUASH_SECONDS;
        this.spawnLandingDust(this.heroWorldX);
      }
    }

    this.landSquashTimer = Math.max(0, this.landSquashTimer - simDt);
    this.speedBurst = Math.max(0, this.speedBurst - simDt * 1.4);
    this.bonk = Math.max(0, this.bonk - simDt);
    this.dizzyTimer = Math.max(0, this.dizzyTimer - simDt);
    this.mistakeFlash = Math.max(0, this.mistakeFlash - simDt);
    this.shake = Math.max(0, this.shake - simDt);

    // Smooth Angkor Star Power combo skill (combo >= 10)
    const targetStarPower = this.currentCombo >= 10 && !this.finished ? 1 : 0;
    this.starPowerLerp +=
      (targetStarPower - this.starPowerLerp) * Math.min(1, simDt * 6.5);

    if (this.starPowerLerp > 0.3) {
      this.starTrailAcc += simDt * 24;
      while (this.starTrailAcc >= 1) {
        this.starTrailAcc -= 1;
        const col =
          RAINBOW_STAR_COLORS[
            Math.floor(Math.random() * RAINBOW_STAR_COLORS.length)
          ];
        this.pushCapped(
          this.debris,
          {
            x: this.heroWorldX - 18 + (Math.random() - 0.5) * 16,
            y: -26 - Math.random() * 58,
            vx: -70 - Math.random() * 55,
            vy: -25 - Math.random() * 40,
            size: 5 + Math.random() * 3.5,
            life: 0,
            maxLife: 0.45 + Math.random() * 0.2,
            color: col,
            rot: Math.random() * Math.PI,
            vrot: (Math.random() - 0.5) * 10,
            isStar: true,
          },
          MAX_DEBRIS,
        );
      }
    }

    for (const p of this.props) {
      if (p.cleared) {
        p.clearT += simDt;
      } else if (p.kind === 'enemy') {
        p.offsetX = -((this.time * 22 + p.id * 13) % 28);
      }
    }

    // Victory gate placement + multi-color temple fireworks + celebratory pedestal hops
    if (!this.finished) {
      if (snapshot.itemIndex >= Math.max(0, snapshot.totalItems - 1)) {
        const remaining = Math.max(0, snapshot.totalStepsInItem - snapshot.stepIndex);
        this.gateWorldX = this.targetWorldX + (remaining + 1) * PROP_SPACING;
      } else {
        this.gateWorldX = Number.POSITIVE_INFINITY;
      }
    } else {
      this.finishT += simDt;
      const onPedestal = Math.abs(this.gateWorldX - this.heroWorldX) < 18;
      this.pedestalLift +=
        ((onPedestal ? 28 : 0) - this.pedestalLift) * Math.min(1, simDt * 12);

      // Celebratory joyful hops on the pedestal!
      if (onPedestal && this.jumpT >= 1) {
        if (this.victoryHopT >= 1) {
          this.victoryHopT = 0;
        } else {
          const prevHop = this.victoryHopT;
          this.victoryHopT = Math.min(1, this.victoryHopT + simDt * 2.5);
          if (prevHop < 1 && this.victoryHopT >= 1) {
            this.landSquashTimer = LAND_SQUASH_SECONDS * 0.8;
            this.spawnLandingDust(this.heroWorldX);
          }
        }
      }

      if (this.finishT < 5.0) {
        this.fireworkTimer -= simDt;
        if (this.fireworkTimer <= 0) {
          this.fireworkTimer = 0.34;
          const fwColor =
            RAINBOW_STAR_COLORS[
              Math.floor(Math.random() * RAINBOW_STAR_COLORS.length)
            ];
          this.spawnBurst(
            this.gateWorldX + (Math.random() - 0.5) * 320,
            -(155 + Math.random() * 85),
            fwColor,
            16,
            true,
          );
        }
      }
    }

    for (const c of this.coins) c.t += simDt;
    this.coins = this.coins.filter((c) => c.t < 0.85);

    this.dust = this.dust.filter((d) => {
      d.x += d.vx * simDt;
      d.y += d.vy * simDt;
      d.radius += simDt * 14;
      d.life += simDt;
      return d.life < d.maxLife;
    });

    this.popups = this.popups.filter((p) => {
      p.y += p.vy * simDt;
      p.life += simDt;
      return p.life < p.maxLife;
    });

    this.debris = this.debris.filter((d) => {
      d.x += d.vx * simDt;
      d.y += d.vy * simDt;
      d.vy += (d.isStar ? 220 : 360) * simDt;
      d.rot += d.vrot * simDt;
      d.life += simDt;
      return d.life < d.maxLife;
    });

    this.ensurePropsAhead();
  }

  private drawStarShape(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    outerR: number,
    innerR: number,
    rot: number,
    color: string,
  ) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (Math.PI * i) / 5 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawLabelBadge(
    ctx: CanvasRenderingContext2D,
    label: string,
    cx: number,
    cy: number,
    active: boolean,
    minW: number,
    h: number,
    fill: string | CanvasGradient,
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
        Math.sin(this.time * 90) * 3.5 * (this.shake / 0.22),
        Math.cos(this.time * 77) * 2.5 * (this.shake / 0.22),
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

    if (this.speedBurst > 0.05 || this.starPowerLerp > 0.2) {
      ctx.save();
      ctx.globalAlpha = Math.max(this.speedBurst * 0.45, this.starPowerLerp * 0.38);
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        ctx.strokeStyle = i % 2 === 0 ? '#fde68a' : '#7dd3fc';
        const sy = height * (0.22 + i * 0.07);
        const sx = width - ((this.time * 940 + i * 170) % (width + 200)) + 100;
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

    // Multi-color Temple Fireworks behind Victory Archway on stage-complete
    if (this.finished) {
      for (const d of this.debris) {
        if (!d.isStar || d.y > -95) continue;
        const sx = heroScreenX + (d.x - this.heroWorldX);
        const sy = groundY + d.y;
        const alpha = Math.max(0, 1 - d.life / d.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        this.drawStarShape(ctx, sx, sy, d.size * 1.15, d.size * 0.5, d.rot, d.color);
        ctx.restore();
      }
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
        if (idx >= labels.length) continue;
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
          p.cleared && p.clearT < 0.26
            ? Math.sin((p.clearT / 0.26) * Math.PI) * 18
            : 0;
        const cy = blockBottom - BLOCK_H / 2 - bounce;
        if (!p.cleared) {
          // Shimmering golden beveled ? Temple Block
          const blockGrad = ctx.createLinearGradient(sx, cy - BLOCK_H / 2, sx, cy + BLOCK_H / 2);
          blockGrad.addColorStop(0, '#fde047');
          blockGrad.addColorStop(0.5, '#f59e0b');
          blockGrad.addColorStop(1, '#d97706');

          const w = this.drawLabelBadge(
            ctx,
            label,
            sx,
            cy,
            isActive,
            54,
            BLOCK_H,
            blockGrad,
            '#92400e',
            '#3b1d04',
          );

          // Shimmering sheen & 4 animated corner rivets
          const sheenAlpha = 0.2 + Math.abs(Math.sin(this.time * 3.8 + p.id)) * 0.25;
          ctx.save();
          ctx.fillStyle = `rgba(255, 255, 255, ${sheenAlpha})`;
          ctx.fillRect(sx - w / 2 + 4, cy - BLOCK_H / 2 + 3, w - 8, 5);

          const rivetPulse = 1.9 + Math.sin(this.time * 6 + p.id) * 0.45;
          ctx.fillStyle = '#78350f';
          for (const rx of [-w / 2 + 6, w / 2 - 6]) {
            for (const ry of [-BLOCK_H / 2 + 6, BLOCK_H / 2 - 6]) {
              ctx.beginPath();
              ctx.arc(sx + rx, cy + ry, rivetPulse, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        } else {
          // Carved bronze spent temple block (with brief golden flash on impact)
          const flash = p.clearT < 0.1 ? 1 - p.clearT / 0.1 : 0;
          ctx.save();
          const bronzeGrad = ctx.createLinearGradient(sx, cy - BLOCK_H / 2, sx, cy + BLOCK_H / 2);
          bronzeGrad.addColorStop(0, flash > 0.2 ? '#fef08a' : '#a16207');
          bronzeGrad.addColorStop(1, '#713f12');
          ctx.fillStyle = bronzeGrad;
          ctx.strokeStyle = '#451a03';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(sx - 27, cy - BLOCK_H / 2, 54, BLOCK_H, 6);
          ctx.fill();
          ctx.stroke();

          // Carved bronze Khmer motif line + corner bolts
          ctx.strokeStyle = 'rgba(254, 243, 199, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(sx - 21, cy - BLOCK_H / 2 + 6, 42, BLOCK_H - 12);
          ctx.restore();
        }
      } else if (p.kind === 'pipe') {
        // Richly shaded emerald/sandstone Khmer temple pipe
        const pipeW = 42;
        const pipeGrad = ctx.createLinearGradient(sx - pipeW / 2, 0, sx + pipeW / 2, 0);
        pipeGrad.addColorStop(0, '#064e3b');
        pipeGrad.addColorStop(0.32, '#10b981');
        pipeGrad.addColorStop(0.65, '#059669');
        pipeGrad.addColorStop(1, '#022c22');

        ctx.save();
        ctx.fillStyle = pipeGrad;
        ctx.strokeStyle = '#064e3b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(sx - pipeW / 2, groundY - PIPE_H, pipeW, PIPE_H, 4);
        ctx.fill();
        ctx.stroke();

        // Carved sandstone-gold rim lip
        const rimGrad = ctx.createLinearGradient(sx - 27, 0, sx + 27, 0);
        rimGrad.addColorStop(0, '#92400e');
        rimGrad.addColorStop(0.35, '#fbbf24');
        rimGrad.addColorStop(0.75, '#d97706');
        rimGrad.addColorStop(1, '#78350f');
        ctx.fillStyle = rimGrad;
        ctx.strokeStyle = '#451a03';
        ctx.beginPath();
        ctx.roundRect(sx - 27, groundY - PIPE_H - 10, 54, 13, 4);
        ctx.fill();
        ctx.stroke();

        // Subtle sandstone Khmer collar trim
        ctx.fillStyle = 'rgba(254, 243, 199, 0.35)';
        ctx.fillRect(sx - pipeW / 2 + 4, groundY - PIPE_H + 8, pipeW - 8, 3);
        ctx.restore();

        if (!p.cleared) {
          const bob = Math.sin(this.time * 4 + p.id) * 3.5;
          this.drawLabelBadge(
            ctx,
            label,
            sx,
            groundY - PIPE_H - 38 + bob,
            isActive,
            46,
            34,
            '#0f172a',
            '#67e8f9',
            '#e0f2fe',
          );
        }
      } else {
        // Funny Temple Crab / Stone Slime with blinking googly eyes + 0.35s squashed pancake stomp!
        const isSquashed = p.cleared;
        const fade = isSquashed
          ? p.clearT < 0.35
            ? 1
            : Math.max(0, 1 - (p.clearT - 0.35) / 0.25)
          : 1;

        if (fade > 0) {
          const scaleX = isSquashed ? 1.55 : 1 + Math.sin(this.time * 12 + p.id) * 0.05;
          const scaleY = isSquashed ? 0.22 : 1 - Math.sin(this.time * 12 + p.id) * 0.05;
          const waddle = isSquashed ? 0 : Math.sin(this.time * 16 + p.id) * 3.5;
          const blinkCycle = (this.time + p.id * 0.7) % 2.6;
          const isBlinking = !isSquashed && blinkCycle > 2.46;

          ctx.save();
          ctx.globalAlpha = fade;
          ctx.translate(sx, groundY);
          ctx.scale(scaleX, scaleY);

          // Waddling crab legs
          ctx.strokeStyle = '#7c2d12';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-16, -6);
          ctx.lineTo(-24, 1 + waddle);
          ctx.moveTo(-10, -4);
          ctx.lineTo(-15, 2 - waddle);
          ctx.moveTo(16, -6);
          ctx.lineTo(24, 1 - waddle);
          ctx.moveTo(10, -4);
          ctx.lineTo(15, 2 + waddle);
          ctx.stroke();

          // Cute stone-crab / slime body
          const bodyGrad = ctx.createRadialGradient(-4, -18, 3, 0, -14, 22);
          bodyGrad.addColorStop(0, '#fb923c');
          bodyGrad.addColorStop(1, '#b45309');
          ctx.fillStyle = bodyGrad;
          ctx.strokeStyle = '#451a03';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(0, -14, 21, 14, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Blinking Googly Eyes (or dizzy X eyes when squashed!)
          const eyeXs = [-7, 7];
          for (const ex of eyeXs) {
            if (isBlinking) {
              ctx.strokeStyle = '#451a03';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(ex - 4, -19);
              ctx.lineTo(ex + 4, -19);
              ctx.stroke();
            } else {
              ctx.fillStyle = '#ffffff';
              ctx.strokeStyle = '#451a03';
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.arc(ex, -19, 5.2, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              if (isSquashed) {
                ctx.strokeStyle = '#0f172a';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(ex - 2.5, -21.5);
                ctx.lineTo(ex + 2.5, -16.5);
                ctx.moveTo(ex + 2.5, -21.5);
                ctx.lineTo(ex - 2.5, -16.5);
                ctx.stroke();
              } else {
                const wiggle = Math.sin(this.time * 9 + p.id) * 1.1;
                ctx.fillStyle = '#0f172a';
                ctx.beginPath();
                ctx.arc(ex - 1.5 + wiggle, -19, 2.3, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
          ctx.restore();
        }

        if (!p.cleared) {
          this.drawLabelBadge(
            ctx,
            label,
            sx,
            groundY - 62,
            isActive,
            46,
            34,
            '#1e1b4b',
            '#fbbf24',
            '#fef3c7',
          );
        }
      }
    }

    // High-arcing spinning golden coins from ? Temple Blocks
    for (const c of this.coins) {
      if (c.t < 0) continue;
      const k = c.t / 0.85;
      const sx = heroScreenX + (c.worldX - this.heroWorldX);
      const arcY = Math.sin(Math.min(1, k * 1.25) * Math.PI) * 95;
      const sy = blockBottom - BLOCK_H - 6 - arcY;
      const spinW = 3 + Math.abs(Math.cos(this.time * 16)) * 12;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, k - 0.6) / 0.4);
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sx, sy, spinW, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Sandstone landing dust puffs
    for (const d of this.dust) {
      const sx = heroScreenX + (d.x - this.heroWorldX);
      const sy = groundY + d.y;
      const alpha = Math.max(0, (1 - d.life / d.maxLife) * 0.65);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#e7e5e4';
      ctx.beginPath();
      ctx.arc(sx, sy, d.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Hero position + Squash-and-Stretch + Victory Pedestal Hop
    const jumpArc = Math.sin(this.jumpT * Math.PI) * this.jumpHeight;
    const victoryHopArc =
      this.finished && this.victoryHopT < 1
        ? Math.sin(this.victoryHopT * Math.PI) * 32
        : 0;
    const bonkK = this.bonk > 0 ? this.bonk / 0.38 : 0;
    const bonkX = bonkK > 0 ? -Math.sin((1 - bonkK) * Math.PI) * 16 : 0;
    const bonkHop = bonkK > 0 ? Math.sin((1 - bonkK) * Math.PI) * 14 : 0;
    const heroY = groundY - jumpArc - victoryHopArc - bonkHop - this.pedestalLift;
    const isMoving =
      Math.abs(this.targetWorldX - this.heroWorldX) > 2 ||
      this.speedBurst > 0 ||
      this.starPowerLerp > 0.3;

    // Dynamic squash-and-stretch: stretch on takeoff (0.88, 1.15), squash on landing (1.18, 0.84)
    let heroScaleX = 1;
    let heroScaleY = 1;
    if (this.jumpT < 0.25) {
      const k = 1 - this.jumpT / 0.25;
      heroScaleX = 1 - 0.12 * k; // 0.88 at takeoff
      heroScaleY = 1 + 0.15 * k; // 1.15 at takeoff
    } else if (this.landSquashTimer > 0) {
      const k = Math.sin((this.landSquashTimer / LAND_SQUASH_SECONDS) * Math.PI);
      heroScaleX = 1 + 0.18 * k; // 1.18 on landing
      heroScaleY = 1 - 0.16 * k; // 0.84 on landing
    }

    // Angkor Star Power radiant golden-cyan aura behind hero (combo >= 10)
    if (this.starPowerLerp > 0.1) {
      ctx.save();
      ctx.translate(heroScreenX + bonkX, heroY - 52);
      ctx.globalAlpha = this.starPowerLerp * 0.65;
      const auraR = 64 + Math.sin(this.time * 12) * 8;
      const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, auraR);
      aura.addColorStop(0, 'rgba(253, 224, 71, 0.85)');
      aura.addColorStop(0.55, 'rgba(56, 189, 248, 0.5)');
      aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Sprint afterimages during Speed Burst or Angkor Star Power
    const ghostStrength = Math.max(this.speedBurst, this.starPowerLerp * 0.85);
    if (ghostStrength > 0.1) {
      const ghostCount = this.starPowerLerp > 0.4 ? 3 : 2;
      for (let g = 1; g <= ghostCount; g++) {
        ctx.save();
        ctx.globalAlpha = ghostStrength * (0.34 / g);
        this.drawHero(
          ctx,
          heroScreenX - g * 18,
          heroY,
          true,
          theme.accent,
          heroScaleX,
          heroScaleY,
        );
        ctx.restore();
      }
    }

    this.drawHero(
      ctx,
      heroScreenX + bonkX,
      heroY,
      isMoving,
      theme.accent,
      heroScaleX,
      heroScaleY,
    );

    // 3-Star Spinning Dizzy Halo orbiting above hero's head for 0.6s on mistake
    if (this.dizzyTimer > 0) {
      const dizzyAlpha = Math.min(1, this.dizzyTimer / 0.2);
      const haloCx = heroScreenX + bonkX;
      const haloCy = heroY - 96;
      ctx.save();
      ctx.globalAlpha = dizzyAlpha;
      for (let i = 0; i < 3; i++) {
        const ang = this.time * 9 + (i * Math.PI * 2) / 3;
        const sx = haloCx + Math.cos(ang) * 26;
        const sy = haloCy + Math.sin(ang) * 8;
        const scale = 0.85 + Math.sin(ang) * 0.25;
        this.drawStarShape(
          ctx,
          sx,
          sy,
          7 * scale,
          3.2 * scale,
          this.time * 7 + i,
          i === 0 ? '#fde047' : i === 1 ? '#38bdf8' : '#f472b6',
        );
      }
      ctx.restore();
    }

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

    // Exciting "⭐ STAR POWER!" callout badge (combo >= 10) or Speed Burst callout
    if (this.starPowerLerp > 0.35) {
      const pulse = 1 + Math.sin(this.time * 12) * 0.06;
      const callout = `⭐ STAR POWER! ${this.currentCombo}x`;
      ctx.save();
      ctx.translate(width * 0.5, height * 0.16);
      ctx.scale(pulse, pulse);
      ctx.globalAlpha = Math.min(1, this.starPowerLerp * 1.2);
      ctx.font = `900 15px ${KHMER_FONT}`;
      const pillW = Math.ceil(ctx.measureText(callout).width) + 32;
      const grad = ctx.createLinearGradient(-pillW / 2, 0, pillW / 2, 0);
      grad.addColorStop(0, '#0284c7');
      grad.addColorStop(0.5, '#eab308');
      grad.addColorStop(1, '#06b6d4');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-pillW / 2, -15, pillW, 30, 999);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(callout, 0, 1);
      ctx.restore();
    } else if (this.speedBurst > 0.15) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.speedBurst * 1.4);
      ctx.font = `700 18px ${KHMER_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText(`\u26A1 SPEED BURST! ${snapshot.combo}x`, heroScreenX + 20, heroY - 122);
      ctx.restore();
    }

    // Foreground Debris & Star Sparkles
    for (const d of this.debris) {
      if (this.finished && d.isStar && d.y <= -95) continue; // already rendered behind gate
      const sx = heroScreenX + (d.x - this.heroWorldX);
      const sy = groundY + d.y;
      const alpha = Math.max(0, 1 - d.life / d.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (d.isStar) {
        this.drawStarShape(ctx, sx, sy, d.size, d.size * 0.45, d.rot, d.color);
      } else {
        ctx.translate(sx, sy);
        ctx.rotate(d.rot);
        ctx.fillStyle = d.color;
        ctx.fillRect(-d.size / 2, -d.size / 2, d.size, d.size);
      }
      ctx.restore();
    }

    // Floating Score & Bonk Popups (+50, +100, BONK! 💫)
    for (const pop of this.popups) {
      const sx = heroScreenX + (pop.worldX - this.heroWorldX);
      const sy = groundY + pop.y;
      const alpha = Math.max(0, 1 - pop.life / pop.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${pop.big ? 19 : 16}px ${KHMER_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeText(pop.text, sx, sy);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, sx, sy);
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
    scaleX = 1,
    scaleY = 1,
  ) {
    const heroImg = getCachedSprite(heroSprites.angkorHero);
    ctx.save();
    ctx.translate(x, groundY);

    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 24 * scaleX, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Apply squash-and-stretch cleanly anchored at hero's feet
    ctx.scale(scaleX, scaleY);

    if (heroImg) {
      const size = 112;
      const runBob = isMoving
        ? Math.abs(Math.sin(this.time * 16)) * 6
        : Math.sin(this.time * 3) * 1.5;
      const lean = isMoving ? 0.08 : 0;
      ctx.translate(0, -runBob);
      ctx.rotate(lean);
      ctx.drawImage(heroImg, -size * 0.5, -size * 0.92, size, size);
      ctx.restore();
      return;
    }

    const stride = isMoving
      ? Math.sin(this.time * 18) * 9
      : Math.sin(this.time * 3) * 1.5;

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

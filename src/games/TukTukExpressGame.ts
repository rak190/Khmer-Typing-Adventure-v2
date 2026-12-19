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

type DeliveryTargetKind = 'mailbox' | 'stall';

type DeliveryTarget = {
  id: number;
  worldX: number;
  kind: DeliveryTargetKind;
  delivered: boolean;
  bounceT: number; // 0..1 happy bounce when parcel lands
  colorIdx: number;
};

type FlyingParcel = {
  targetId: number;
  startX: number;
  startY: number;
  targetWorldX: number;
  t: number; // 0..1 flight progress
  duration: number;
  rot: number;
  vrot: number;
  isBig: boolean; // item-complete vs cluster-complete
  popupText: string;
};

type ExhaustPuff = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  color: string;
  isSmokeRing?: boolean;
};

type DustPuff = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
};

type NitroFlame = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
};

type ConfettiParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  life: number;
  maxLife: number;
  color: string;
};

type FloatingPopup = {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  big?: boolean;
};

type ObstacleKind = 'coconut' | 'pothole' | 'chicken';

type RoadObstacle = {
  kind: ObstacleKind;
  x: number; // offset from tukX
  y: number; // offset from road surface
  vx: number;
  vy: number;
  rot: number;
  life: number;
  maxLife: number;
};

const MAX_EXHAUST = 36;
const MAX_DUST = 28;
const MAX_FLAMES = 32;
const MAX_CONFETTI = 64;
const MAX_POPUPS = 16;
const MAX_PARCELS = 12;
const MAX_OBSTACLES = 6;
const TARGET_SPACING = 310;
const KHMER_FONT = '"Kantumruy Pro", "Noto Sans Khmer", sans-serif';
const CONFETTI_COLORS = ['#fde047', '#38bdf8', '#34d399', '#fb7185', '#c084fc'];
const STALL_COLORS = ['#ef4444', '#f59e0b', '#10b981', '#8b5cf6'];

export class TukTukExpressGame implements MiniGameRenderer {
  readonly id = 'tuktuk-express' as const;
  readonly titleEn = 'Tuk-Tuk Express';
  readonly titleKh = 'រ៉ឺម៉កតុកតុករហ័ស';

  private time = 0;
  private roadScroll = 0;
  private speed = 140; // pixels/sec
  private rhythmGauge = 0.55; // 0..1 (0.45..0.90 is the sweet Green Zone)
  private bump = 0;
  private mistakeHopT = 1; // 0..1 comical mistake hop
  private beepTimer = 0; // "BEEP! 🦆" speech bubble timer
  private wheelieLerp = 0; // 0..1 smooth transition into Nitro Remork Wheelie
  private isTurboActive = false;
  private currentCombo = 0;
  private deliveries = 0;
  private obstacleCounter = 0;
  private nextTargetId = 1;
  private dustSpawnAcc = 0;
  private flameSpawnAcc = 0;
  private lastWidth = 960;
  private lastHeight = 360;

  private targets: DeliveryTarget[] = [];
  private parcels: FlyingParcel[] = [];
  private exhaust: ExhaustPuff[] = [];
  private dust: DustPuff[] = [];
  private flames: NitroFlame[] = [];
  private confetti: ConfettiParticle[] = [];
  private popups: FloatingPopup[] = [];
  private obstacles: RoadObstacle[] = [];

  reset(snapshot: GameSnapshot): void {
    preloadWorldAssets(snapshot.worldId);
    getCachedSprite(heroSprites.remorkHero);
    this.time = 0;
    this.roadScroll = 0;
    this.speed = 140;
    this.rhythmGauge = 0.55;
    this.bump = 0;
    this.mistakeHopT = 1;
    this.beepTimer = 0;
    this.wheelieLerp = 0;
    this.isTurboActive = false;
    this.currentCombo = snapshot.combo ?? 0;
    this.deliveries = 0;
    this.obstacleCounter = 0;
    this.nextTargetId = 1;
    this.dustSpawnAcc = 0;
    this.flameSpawnAcc = 0;
    this.targets = [];
    this.parcels = [];
    this.exhaust = [];
    this.dust = [];
    this.flames = [];
    this.confetti = [];
    this.popups = [];
    this.obstacles = [];
    this.ensureTargetsAhead();
  }

  private ensureTargetsAhead() {
    const minAhead = this.roadScroll + this.lastWidth + 420;
    let lastX =
      this.targets.length > 0
        ? this.targets[this.targets.length - 1].worldX
        : this.roadScroll + 260;

    while (lastX < minAhead) {
      const id = this.nextTargetId++;
      this.targets.push({
        id,
        worldX: lastX,
        kind: id % 2 === 1 ? 'mailbox' : 'stall',
        delivered: false,
        bounceT: 0,
        colorIdx: id % STALL_COLORS.length,
      });
      lastX += TARGET_SPACING;
    }

    if (this.targets.length > 10) {
      this.targets = this.targets.filter((t) => t.worldX > this.roadScroll - 220);
    }
  }

  private pushCapped<T>(arr: T[], item: T, max: number) {
    if (arr.length >= max) {
      arr.shift();
    }
    arr.push(item);
  }

  private spawnConfetti(screenX: number, screenY: number, count: number) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 75 + Math.random() * 145;
      this.pushCapped(
        this.confetti,
        {
          x: screenX,
          y: screenY,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 95,
          size: 4 + Math.random() * 4,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 14,
          life: 0,
          maxLife: 0.65 + Math.random() * 0.35,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        },
        MAX_CONFETTI,
      );
    }
  }

  private spawnPopup(x: number, y: number, text: string, color: string, big = false) {
    this.pushCapped(
      this.popups,
      {
        x,
        y,
        vy: big ? -58 : -46,
        life: 0,
        maxLife: big ? 1.05 : 0.85,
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

    this.currentCombo = snapshot.combo ?? 0;

    if (event.type === 'key-hit') {
      this.rhythmGauge = Math.min(0.96, this.rhythmGauge + 0.085);
      this.speed = Math.min(365, this.speed + 24);
      this.pushCapped(
        this.exhaust,
        {
          x: 0,
          y: 0,
          vx: -105 - Math.random() * 45,
          vy: -14 - Math.random() * 16,
          radius: 5 + Math.random() * 4,
          alpha: 0.72,
          color: this.isTurboActive ? '#38bdf8' : '#6ee7b7',
        },
        MAX_EXHAUST,
      );
      return;
    }

    if (event.type === 'cluster-complete' || event.type === 'item-complete') {
      this.deliveries += 1;
      this.ensureTargetsAhead();

      const tukScreenX = this.lastWidth * 0.3;
      const roadTopY = this.lastHeight * 0.73;
      const tukWorldX = this.roadScroll + tukScreenX;

      // Pick nearest undelivered mailbox/stall ahead of the Remork
      let target = this.targets.find(
        (t) => !t.delivered && t.worldX >= tukWorldX + 40 && t.worldX <= tukWorldX + this.lastWidth * 0.65,
      );
      if (!target) {
        const id = this.nextTargetId++;
        target = {
          id,
          worldX: tukWorldX + 260,
          kind: id % 2 === 1 ? 'mailbox' : 'stall',
          delivered: false,
          bounceT: 0,
          colorIdx: id % STALL_COLORS.length,
        };
        this.targets.push(target);
      }

      const isBig = event.type === 'item-complete';
      this.pushCapped(
        this.parcels,
        {
          targetId: target.id,
          startX: tukScreenX + 18,
          startY: roadTopY - 30,
          targetWorldX: target.worldX,
          t: 0,
          duration: 0.42,
          rot: 0,
          vrot: 13,
          isBig,
          popupText: isBig ? '+100 ល្អណាស់!' : '+50 📜',
        },
        MAX_PARCELS,
      );
      return;
    }

    if (event.type === 'mistake') {
      this.bump = 0.42;
      this.mistakeHopT = 0;
      this.beepTimer = 0.85;
      this.rhythmGauge = Math.max(0.22, this.rhythmGauge - 0.12);
      this.speed = Math.max(95, this.speed - 32);

      // Play playful synthesized tuk-tuk horn + spring boing
      soundEngine.playTukTukHornBoing();

      // Puff cartoon dark-gray exhaust smoke rings
      for (let i = 0; i < 3; i++) {
        this.pushCapped(
          this.exhaust,
          {
            x: -10 - i * 8,
            y: -4 - i * 3,
            vx: -75 - i * 25,
            vy: -22 - Math.random() * 18,
            radius: 8 + i * 2.5,
            alpha: 0.88,
            color: '#475569',
            isSmokeRing: true,
          },
          MAX_EXHAUST,
        );
      }

      // Spawn a cute slapstick road obstacle (coconut, pothole, or startled chicken)
      const kinds: ObstacleKind[] = ['chicken', 'coconut', 'pothole'];
      const kind = kinds[this.obstacleCounter % kinds.length];
      this.obstacleCounter += 1;

      if (kind === 'chicken') {
        this.pushCapped(
          this.obstacles,
          {
            kind: 'chicken',
            x: 82,
            y: -6,
            vx: 115,
            vy: -165,
            rot: 0,
            life: 0,
            maxLife: 1.0,
          },
          MAX_OBSTACLES,
        );
      } else if (kind === 'coconut') {
        this.pushCapped(
          this.obstacles,
          {
            kind: 'coconut',
            x: 78,
            y: -8,
            vx: 90,
            vy: -185,
            rot: 0,
            life: 0,
            maxLife: 0.95,
          },
          MAX_OBSTACLES,
        );
      } else {
        this.pushCapped(
          this.obstacles,
          {
            kind: 'pothole',
            x: 52,
            y: 12,
            vx: -this.speed * 0.95,
            vy: 0,
            rot: 0,
            life: 0,
            maxLife: 0.9,
          },
          MAX_OBSTACLES,
        );
      }
      return;
    }

    if (event.type === 'stage-complete') {
      this.rhythmGauge = 0.84;
      this.speed = 300;
      this.spawnConfetti(this.lastWidth * 0.42, this.lastHeight * 0.45, 22);
      this.spawnPopup(this.lastWidth * 0.42, this.lastHeight * 0.42, '🎉 ល្អណាស់!', '#fde047', true);
    }
  }

  update(dt: number, width: number, height: number, snapshot: GameSnapshot): void {
    this.time += dt;
    this.lastWidth = width;
    this.lastHeight = height;
    this.currentCombo = snapshot.combo ?? this.currentCombo;

    // Gentle cruise decay keeps the student typing smoothly in the green zone
    this.rhythmGauge = Math.max(0.2, this.rhythmGauge - dt * 0.085);
    const inGreenZone = this.rhythmGauge >= 0.45 && this.rhythmGauge <= 0.9;
    this.isTurboActive = this.currentCombo >= 8 || inGreenZone;

    const targetWheelie = this.isTurboActive && this.bump <= 0.05 ? 1 : 0;
    this.wheelieLerp += (targetWheelie - this.wheelieLerp) * Math.min(1, dt * 6.5);

    const turboBonus = this.currentCombo >= 8 ? 55 : 0;
    const targetSpeed = 115 + this.rhythmGauge * 215 + turboBonus;
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 3.8);
    this.roadScroll += this.speed * dt;

    this.bump = Math.max(0, this.bump - dt);
    this.beepTimer = Math.max(0, this.beepTimer - dt);
    if (this.mistakeHopT < 1) {
      this.mistakeHopT = Math.min(1, this.mistakeHopT + dt * 3.8);
    }

    // Continuous speed-scaled road dust puffs behind the rear tires
    this.dustSpawnAcc += dt * (this.speed / 28);
    while (this.dustSpawnAcc >= 1) {
      this.dustSpawnAcc -= 1;
      this.pushCapped(
        this.dust,
        {
          x: -54 + (Math.random() - 0.5) * 14,
          y: 2 + (Math.random() - 0.5) * 4,
          vx: -this.speed * (0.45 + Math.random() * 0.25),
          vy: -14 - Math.random() * 22,
          radius: 4 + (this.speed / 110) * (1.8 + Math.random() * 1.4),
          alpha: 0.45,
        },
        MAX_DUST,
      );
    }

    // Emit cyan-gold turbo nitro flames during Nitro Remork Wheelie
    if (this.wheelieLerp > 0.35) {
      this.flameSpawnAcc += dt * 36;
      while (this.flameSpawnAcc >= 1) {
        this.flameSpawnAcc -= 1;
        const isCyan = Math.random() < 0.55;
        this.pushCapped(
          this.flames,
          {
            x: -74,
            y: -10 + (Math.random() - 0.5) * 8,
            vx: -210 - Math.random() * 110,
            vy: (Math.random() - 0.5) * 28,
            size: 6 + Math.random() * 7,
            life: 0,
            maxLife: 0.22 + Math.random() * 0.14,
            color: isCyan ? '#38bdf8' : '#fde047',
          },
          MAX_FLAMES,
        );
      }
    }

    // Update mailbox/stall delivery bounce animations
    for (const t of this.targets) {
      if (t.bounceT > 0) {
        t.bounceT = Math.max(0, t.bounceT - dt * 2.4);
      }
    }

    // Update flying golden parcels toward their roadside targets
    const roadTopY = height * 0.73;
    this.parcels = this.parcels.filter((p) => {
      p.t += dt / p.duration;
      p.rot += p.vrot * dt;
      if (p.t >= 1) {
        const target = this.targets.find((t) => t.id === p.targetId);
        const landX = target
          ? target.worldX - this.roadScroll
          : p.targetWorldX - this.roadScroll;
        const landY = roadTopY - 38;
        if (target) {
          target.delivered = true;
          target.bounceT = 1;
        }
        this.spawnConfetti(landX, landY, p.isBig ? 16 : 9);
        this.spawnPopup(
          landX,
          landY - 16,
          p.popupText,
          p.isBig ? '#fde047' : '#6ee7b7',
          p.isBig,
        );
        return false;
      }
      return true;
    });

    // Update exhaust puffs & cartoon smoke rings
    this.exhaust = this.exhaust.filter((e) => {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.radius += dt * (e.isSmokeRing ? 22 : 14);
      e.alpha -= dt * (e.isSmokeRing ? 1.1 : 1.45);
      return e.alpha > 0.02;
    });

    // Update road dust
    this.dust = this.dust.filter((d) => {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.radius += dt * 16;
      d.alpha -= dt * 1.1;
      return d.alpha > 0.02;
    });

    // Update nitro flames
    this.flames = this.flames.filter((f) => {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.life += dt;
      return f.life < f.maxLife;
    });

    // Update confetti
    this.confetti = this.confetti.filter((c) => {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 320 * dt;
      c.rot += c.vrot * dt;
      c.life += dt;
      return c.life < c.maxLife;
    });

    // Update floating score popups
    this.popups = this.popups.filter((p) => {
      p.y += p.vy * dt;
      p.life += dt;
      return p.life < p.maxLife;
    });

    // Update slapstick road obstacles
    this.obstacles = this.obstacles.filter((o) => {
      o.life += dt;
      o.x += o.vx * dt;
      if (o.kind === 'coconut') {
        o.y += o.vy * dt;
        o.vy += 520 * dt;
        o.rot += dt * 11;
        if (o.y > 4) {
          o.y = 4;
          o.vy = -Math.abs(o.vy) * 0.55;
        }
      } else if (o.kind === 'chicken') {
        o.y += o.vy * dt;
        o.vy += 260 * dt;
        o.rot = Math.sin(this.time * 32) * 0.25;
      }
      return o.life < o.maxLife;
    });

    this.ensureTargetsAhead();
  }

  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    theme: WorldVisualTheme,
    snapshot: GameSnapshot,
  ): void {
    const roadTopY = height * 0.73;
    const tukX = width * 0.3;
    const tukBaseY = roadTopY + 18;

    // 1. Scenic World-Themed Backdrop
    drawWorldBackdrop(ctx, width, height, theme, this.roadScroll * 0.7, this.time, 0.73);

    // 2. Anime Wind Speed Lines during Turbo Remork Wheelie
    if (this.wheelieLerp > 0.15) {
      ctx.save();
      ctx.globalAlpha = this.wheelieLerp * 0.45;
      ctx.lineWidth = 2;
      for (let i = 0; i < 9; i++) {
        ctx.strokeStyle = i % 2 === 0 ? '#7dd3fc' : '#fde68a';
        const sy = height * (0.18 + i * 0.068);
        const sx = width - ((this.time * 980 + i * 190) % (width + 220)) + 110;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - (80 + (i % 3) * 35), sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Layered Roadside Scenery: Palm Trees & Glowing Temple Lanterns
    const treeStep = 230;
    const treeOffset = ((this.roadScroll * 0.88) % treeStep + treeStep) % treeStep;
    for (let x = -treeOffset; x < width + treeStep; x += treeStep) {
      this.drawPalmTree(ctx, x, roadTopY + 2, theme.silhouetteNear);
      this.drawTempleLanternPost(ctx, x + 115, roadTopY + 2, theme.accent);
    }

    // 4. Angkor Delivery Mailboxes & Colorful Market Stalls on Road Shoulder
    for (const target of this.targets) {
      const sx = target.worldX - this.roadScroll;
      if (sx < -90 || sx > width + 100) continue;
      const bounceOffset = target.bounceT > 0 ? Math.sin(target.bounceT * Math.PI) * 12 : 0;
      if (target.kind === 'mailbox') {
        this.drawAngkorMailbox(ctx, sx, roadTopY + 3 - bounceOffset, target.delivered, theme.accent);
      } else {
        this.drawMarketStall(
          ctx,
          sx,
          roadTopY + 4 - bounceOffset,
          target.delivered,
          STALL_COLORS[target.colorIdx],
        );
      }
    }

    // 5. Boulevard Road Surface & Moving Center Stripes
    ctx.fillStyle = theme.roadSurface;
    ctx.fillRect(0, roadTopY, width, height - roadTopY);

    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, roadTopY, width, 3);

    const stripeSpacing = 88;
    const stripeOff = ((this.roadScroll % stripeSpacing) + stripeSpacing) % stripeSpacing;
    ctx.fillStyle = theme.roadStripe;
    ctx.globalAlpha = 0.65;
    for (let x = -stripeOff; x < width + stripeSpacing; x += stripeSpacing) {
      ctx.fillRect(x, roadTopY + (height - roadTopY) * 0.45, 42, 4);
    }
    ctx.globalAlpha = 1;

    // 6. Potholes on road surface (drawn beneath Remork)
    for (const obs of this.obstacles) {
      if (obs.kind === 'pothole') {
        this.drawObstacle(ctx, tukX + obs.x, tukBaseY + obs.y, obs);
      }
    }

    // 7. Speed-Scaled Road Dust Puffs behind rear tires
    for (const d of this.dust) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, d.alpha);
      ctx.fillStyle = '#d6d3d1';
      ctx.beginPath();
      ctx.arc(tukX + d.x, tukBaseY + d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 8. Exhaust Sparkles & Cartoon Dark-Gray Smoke Rings
    for (const e of this.exhaust) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, e.alpha);
      ctx.strokeStyle = e.color;
      ctx.lineWidth = e.isSmokeRing ? 4 : 2;
      ctx.beginPath();
      ctx.arc(tukX - 58 + e.x, tukBaseY - 12 + e.y, e.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 9. Cyan-Gold Turbo Nitro Flames behind tailpipe
    for (const f of this.flames) {
      const alpha = Math.max(0, 1 - f.life / f.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.ellipse(tukX + f.x, tukBaseY + f.y, f.size * 1.5, f.size * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 10. Phnom Penh Remork Hero (with Wheelie, Squash-and-Stretch & Mistake Hop)
    const hopArc =
      this.mistakeHopT < 1 ? Math.sin(this.mistakeHopT * Math.PI) * 28 : 0;
    const turboBounce =
      this.wheelieLerp > 0.1 ? Math.abs(Math.sin(this.time * 20)) * 3.5 * this.wheelieLerp : 0;
    const suspensionBounce =
      Math.sin(this.time * 14) * 1.8 -
      hopArc -
      turboBounce +
      (this.bump > 0 ? Math.sin(this.bump * 45) * 4 : 0);

    // Energetic squash-and-stretch during wheelie or mistake hop
    const stretchPhase =
      this.mistakeHopT < 1
        ? Math.sin(this.mistakeHopT * Math.PI) * 0.14
        : Math.sin(this.time * 18) * 0.035 * this.wheelieLerp;
    const scaleX = 1 - stretchPhase * 0.55;
    const scaleY = 1 + stretchPhase;

    this.drawTukTuk(
      ctx,
      tukX,
      tukBaseY,
      suspensionBounce,
      scaleX,
      scaleY,
      this.roadScroll * 0.06,
      theme.accent,
      theme.secondary,
    );

    // 11. Comical "BEEP! 🦆" Speech Bubble on Mistake
    if (this.beepTimer > 0) {
      const bubbleAlpha = Math.min(1, this.beepTimer * 2.5);
      const bob = Math.sin(this.time * 24) * 3;
      this.drawSpeechBubble(ctx, tukX + 36, tukBaseY - 116 + bob, 'BEEP! 🦆', bubbleAlpha);
    }

    // 12. Startled Chickens & Bouncing Coconuts (drawn in foreground)
    for (const obs of this.obstacles) {
      if (obs.kind !== 'pothole') {
        this.drawObstacle(ctx, tukX + obs.x, tukBaseY + obs.y, obs);
      }
    }

    // 13. Flying Spinning Golden Palm-Leaf Scrolls / Gift Parcels
    for (const p of this.parcels) {
      const target = this.targets.find((t) => t.id === p.targetId);
      const endX = target
        ? target.worldX - this.roadScroll
        : p.targetWorldX - this.roadScroll;
      const endY = roadTopY - 38;
      const cx = p.startX + (endX - p.startX) * p.t;
      const arcLift = Math.sin(p.t * Math.PI) * (p.isBig ? 98 : 72);
      const cy = p.startY + (endY - p.startY) * p.t - arcLift;
      this.drawFlyingParcel(ctx, cx, cy, p.rot, p.isBig);
    }

    // 14. Confetti Bursts
    for (const c of this.confetti) {
      const alpha = Math.max(0, 1 - c.life / c.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size * 0.35, c.size, c.size * 0.7);
      ctx.restore();
    }

    // 15. Floating Score Popups (+100 / ល្អណាស់!)
    for (const pop of this.popups) {
      const alpha = Math.max(0, 1 - pop.life / pop.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${pop.big ? 19 : 15}px ${KHMER_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    // 16. Pulsing "🔥 TURBO REMORK!" Arcade Badge
    if (this.wheelieLerp > 0.35) {
      const pulse = 1 + Math.sin(this.time * 12) * 0.05;
      const badgeText =
        this.currentCombo >= 8
          ? `🔥 TURBO REMORK! ${this.currentCombo}x`
          : '🔥 TURBO REMORK!';
      ctx.save();
      ctx.translate(width * 0.5, height * 0.17);
      ctx.scale(pulse, pulse);
      ctx.globalAlpha = Math.min(1, this.wheelieLerp * 1.2);
      ctx.font = `900 15px ${KHMER_FONT}`;
      const textW = Math.ceil(ctx.measureText(badgeText).width);
      const pillW = textW + 30;
      const pillH = 30;

      const grad = ctx.createLinearGradient(-pillW / 2, 0, pillW / 2, 0);
      grad.addColorStop(0, '#0284c7');
      grad.addColorStop(0.5, '#f59e0b');
      grad.addColorStop(1, '#ea580c');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 999);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, 0, 1);
      ctx.restore();
    }

    // 17. Rhythm Speedometer Gauge (bottom-right of canvas sky)
    this.drawRhythmGauge(
      ctx,
      width - 104,
      height * 0.56,
      this.rhythmGauge,
      snapshot.cpm,
      this.deliveries,
    );
  }

  private drawPalmTree(ctx: CanvasRenderingContext2D, x: number, baseY: number, color: string) {
    const sway = Math.sin(this.time * 2.2 + x * 0.01) * 4;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x + 8 + sway * 0.4, baseY - 38, x + 2 + sway, baseY - 72);
    ctx.stroke();

    ctx.fillStyle = color;
    for (let i = 0; i < 5; i++) {
      const ang = -Math.PI * 0.85 + i * 0.42 + sway * 0.015;
      ctx.beginPath();
      ctx.ellipse(
        x + 2 + sway + Math.cos(ang) * 18,
        baseY - 72 + Math.sin(ang) * 10,
        20,
        5,
        ang,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.restore();
  }

  private drawTempleLanternPost(
    ctx: CanvasRenderingContext2D,
    x: number,
    baseY: number,
    accent: string,
  ) {
    ctx.save();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x, baseY - 56);
    ctx.lineTo(x + 14, baseY - 56);
    ctx.stroke();

    const sway = Math.sin(this.time * 3 + x * 0.02) * 2;
    const lx = x + 14 + sway;
    const ly = baseY - 46;

    const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 24);
    glow.addColorStop(0, accent);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx, ly, 24, 0, Math.PI * 2);
    ctx.fill();

    // Hanging glowing paper lantern
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(lx, ly, 7, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawAngkorMailbox(
    ctx: CanvasRenderingContext2D,
    x: number,
    baseY: number,
    delivered: boolean,
    accent: string,
  ) {
    ctx.save();
    ctx.translate(x, baseY);

    // Carved wooden post
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-4, -30, 8, 30);

    // Mailbox body
    ctx.fillStyle = delivered ? '#10b981' : '#f59e0b';
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-18, -50, 36, 22, 7);
    ctx.fill();
    ctx.stroke();

    // Angkor golden finial peak
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-10, -50);
    ctx.lineTo(0, -61);
    ctx.lineTo(10, -50);
    ctx.closePath();
    ctx.fill();

    // Delivery flag (pops up when delivered!)
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(16, -42);
    if (delivered) {
      ctx.lineTo(16, -62);
    } else {
      ctx.lineTo(26, -42);
    }
    ctx.stroke();
    if (delivered) {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(16, -62, 10, 7);
    }

    ctx.restore();
  }

  private drawMarketStall(
    ctx: CanvasRenderingContext2D,
    x: number,
    baseY: number,
    delivered: boolean,
    awningColor: string,
  ) {
    ctx.save();
    ctx.translate(x, baseY);

    // Stall legs & counter
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-26, -46, 4, 46);
    ctx.fillRect(22, -46, 4, 46);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-28, -22, 56, 12);

    // Fruit / lotus baskets on counter
    ctx.fillStyle = delivered ? '#34d399' : '#fbbf24';
    ctx.beginPath();
    ctx.arc(-12, -24, 6, Math.PI, 0);
    ctx.arc(0, -24, 6, Math.PI, 0);
    ctx.arc(12, -24, 6, Math.PI, 0);
    ctx.fill();

    // Striped canopy awning
    ctx.fillStyle = awningColor;
    ctx.beginPath();
    ctx.moveTo(-32, -44);
    ctx.lineTo(-24, -58);
    ctx.lineTo(24, -58);
    ctx.lineTo(32, -44);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(-16, -54, 10, 10);
    ctx.fillRect(6, -54, 10, 10);

    // Golden lotus checkmark glow when delivered
    if (delivered) {
      ctx.fillStyle = '#fde047';
      ctx.font = '700 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★', 0, -64);
    }

    ctx.restore();
  }

  private drawFlyingParcel(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rot: number,
    isBig: boolean,
  ) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    const w = isBig ? 26 : 18;
    const h = isBig ? 16 : 12;

    // Golden palm-leaf scroll / gift parcel with ribbon
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-2.5, -h / 2, 5, h);
    ctx.restore();
  }

  private drawSpeechBubble(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    alpha: number,
  ) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.font = '800 13px system-ui, sans-serif';
    const w = Math.ceil(ctx.measureText(text).width) + 22;
    const h = 28;

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 10);
    ctx.fill();
    ctx.stroke();

    // Pointer tail
    ctx.beginPath();
    ctx.moveTo(-6, h / 2 - 1);
    ctx.lineTo(-14, h / 2 + 9);
    ctx.lineTo(4, h / 2 - 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  }

  private drawObstacle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    obs: RoadObstacle,
  ) {
    const alpha = Math.max(0, 1 - Math.max(0, obs.life - obs.maxLife * 0.7) / (obs.maxLife * 0.3));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);

    if (obs.kind === 'pothole') {
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (obs.kind === 'coconut') {
      ctx.rotate(obs.rot);
      ctx.fillStyle = '#15803d';
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#86efac';
      ctx.beginPath();
      ctx.arc(-3, -3, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Startled fluttering cartoon chicken!
      ctx.rotate(obs.rot);
      const wingFlap = Math.sin(this.time * 42) * 10;
      ctx.fillStyle = '#fef9c3';
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Flapping wing
      ctx.beginPath();
      ctx.ellipse(-2, -2 + wingFlap * 0.3, 8, 5, wingFlap * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Red comb & beak
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(8, -10, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(13, -4);
      ctx.lineTo(20, -2);
      ctx.lineTo(13, 1);
      ctx.closePath();
      ctx.fill();

      // Wide startled eye
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(9, -4, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawTukTuk(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    suspensionBounce: number,
    scaleX: number,
    scaleY: number,
    wheelAngle: number,
    accent: string,
    secondary: string,
  ) {
    const remorkImg = getCachedSprite(heroSprites.remorkHero);

    ctx.save();
    ctx.translate(x, y);

    // Soft ground shadow anchored firmly on the road beneath the remork
    const shadowScale = Math.max(0.72, 1 + suspensionBounce * 0.008);
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 72 * shadowScale, 8 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Nitro Wheelie tilt (-0.12 rad lifts front upward!) or bump tilt
    const wheelieTilt = -0.12 * this.wheelieLerp;
    const bumpTilt = this.bump > 0 ? Math.sin(this.bump * 36) * 0.07 : 0;
    const totalTilt = wheelieTilt + bumpTilt;

    if (remorkImg) {
      const spriteW = 165;
      const aspect =
        remorkImg.naturalWidth > 0
          ? remorkImg.naturalHeight / remorkImg.naturalWidth
          : 2 / 3;
      const spriteH = Math.round(spriteW * aspect);

      // Warm headlight glow cone ahead of the remork
      ctx.save();
      ctx.translate(0, suspensionBounce);
      ctx.rotate(totalTilt * 0.6);
      const beam = ctx.createLinearGradient(66, -28, 192, -14);
      beam.addColorStop(0, 'rgba(254, 240, 138, 0.38)');
      beam.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(66, -34);
      ctx.lineTo(192, -56);
      ctx.lineTo(192, 6);
      ctx.lineTo(66, -18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Pivot near rear tire so wheelie lifts the front cleanly!
      ctx.translate(-34, suspensionBounce);
      ctx.rotate(totalTilt);
      ctx.scale(scaleX, scaleY);
      ctx.drawImage(remorkImg, -spriteW / 2 + 34, -spriteH + 10, spriteW, spriteH);

      // Glowing wheel-spin motion blur arcs during Turbo Remork Wheelie
      if (this.wheelieLerp > 0.25) {
        ctx.save();
        ctx.globalAlpha = this.wheelieLerp * 0.75;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        for (const wx of [0, 86]) {
          const wy = wx === 0 ? -8 : -10;
          ctx.beginPath();
          ctx.arc(wx, wy, 15, wheelAngle, wheelAngle + Math.PI * 0.75);
          ctx.stroke();
          ctx.strokeStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(wx, wy, 12, wheelAngle + Math.PI, wheelAngle + Math.PI * 1.65);
          ctx.stroke();
          ctx.strokeStyle = '#38bdf8';
        }
        ctx.restore();
      }

      ctx.restore();
      return;
    }

    // Procedural fallback while remorkHero loads
    ctx.translate(0, suspensionBounce);
    ctx.rotate(totalTilt);
    ctx.scale(scaleX, scaleY);

    const beam = ctx.createLinearGradient(54, -22, 165, -10);
    beam.addColorStop(0, 'rgba(254, 240, 138, 0.36)');
    beam.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(54, -24);
    ctx.lineTo(165, -44);
    ctx.lineTo(165, 6);
    ctx.lineTo(54, -14);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-52, -52, 66, 38, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-56, -50);
    ctx.quadraticCurveTo(-18, -72, 20, -50);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-46, -48);
    ctx.quadraticCurveTo(-20, -40, 10, -48);
    ctx.stroke();

    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.roundRect(14, -36, 40, 26, 8);
    ctx.fill();

    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(34, -36);
    ctx.lineTo(44, -52);
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(54, -20, 5, 0, Math.PI * 2);
    ctx.fill();

    const wheelPositions = [-34, 40];
    for (const wx of wheelPositions) {
      ctx.save();
      ctx.translate(wx, -6);
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.rotate(wheelAngle);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.8;
      for (let s = 0; s < 4; s++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(-9, 0);
        ctx.lineTo(9, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private drawRhythmGauge(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    value: number,
    cpm: number,
    deliveries: number,
  ) {
    const r = 42;
    const inGreen = value >= 0.45 && value <= 0.9;

    ctx.save();
    ctx.translate(cx, cy);

    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.strokeStyle = inGreen ? 'rgba(52, 211, 153, 0.7)' : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r + 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI * 0.8, Math.PI * 2.2);
    ctx.stroke();

    const startAng = Math.PI * 0.8;
    const span = Math.PI * 1.4;
    ctx.strokeStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(0, 0, r, startAng + span * 0.45, startAng + span * 0.9);
    ctx.stroke();

    const needleAng = startAng + span * Math.max(0, Math.min(1, value));
    ctx.strokeStyle = inGreen ? '#fde047' : '#f8fafc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(needleAng) * (r - 6), Math.sin(needleAng) * (r - 6));
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = inGreen ? '#6ee7b7' : '#cbd5e1';
    ctx.fillText(inGreen ? 'GREEN ZONE' : `${cpm} CPM`, 0, 22);
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(`📜 ${deliveries}`, 0, 35);

    ctx.restore();
  }
}

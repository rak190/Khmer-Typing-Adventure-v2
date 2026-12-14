import { heroSprites } from '../assets/assetManifest';
import { drawWorldBackdrop } from './backdropRenderer';
import { getCachedSprite, preloadWorldAssets } from './spriteLoader';
import type {
  GameInputEvent,
  GameSnapshot,
  MiniGameRenderer,
  WorldVisualTheme,
} from './types';

type FlyingScroll = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  label: string;
};

type ExhaustPuff = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  color: string;
};

export class TukTukExpressGame implements MiniGameRenderer {
  readonly id = 'tuktuk-express' as const;
  readonly titleEn = 'Tuk-Tuk Express';
  readonly titleKh = 'រ៉ឺម៉កតុកតុករហ័ស';

  private time = 0;
  private roadScroll = 0;
  private speed = 135; // pixels/sec
  private rhythmGauge = 0.55; // 0..1 (0.45..0.85 is the sweet Green Zone)
  private bump = 0;
  private deliveries = 0;
  private scrolls: FlyingScroll[] = [];
  private exhaust: ExhaustPuff[] = [];

  reset(snapshot: GameSnapshot): void {
    preloadWorldAssets(snapshot.worldId);
    getCachedSprite(heroSprites.remorkHero);
    this.time = 0;
    this.roadScroll = 0;
    this.speed = 135;
    this.rhythmGauge = 0.55;
    this.bump = 0;
    this.deliveries = 0;
    this.scrolls = [];
    this.exhaust = [];
  }

  onEvent(event: GameInputEvent, snapshot: GameSnapshot): void {
    if (event.type === 'stage-reset') {
      this.reset(snapshot);
      return;
    }

    if (event.type === 'key-hit') {
      this.rhythmGauge = Math.min(0.96, this.rhythmGauge + 0.085);
      this.speed = Math.min(340, this.speed + 24);
      this.exhaust.push({
        x: 0,
        y: 0,
        vx: -95 - Math.random() * 45,
        vy: -14 - Math.random() * 18,
        radius: 6 + Math.random() * 4,
        alpha: 0.75,
        color: '#6ee7b7',
      });
      return;
    }

    if (event.type === 'cluster-complete' || event.type === 'item-complete') {
      this.deliveries += 1;
      this.scrolls.push({
        x: 0,
        y: -38,
        vx: 110,
        vy: -115,
        life: 0,
        maxLife: 0.75,
        label:
          event.type === 'item-complete'
            ? '📜 Delivered!'
            : event.completedCluster || '📜',
      });
      return;
    }

    if (event.type === 'mistake') {
      this.bump = 0.35;
      this.rhythmGauge = Math.max(0.22, this.rhythmGauge - 0.12);
      this.speed = Math.max(95, this.speed - 30);
      this.exhaust.push({
        x: 0,
        y: 0,
        vx: -70,
        vy: -25,
        radius: 9,
        alpha: 0.7,
        color: '#fda4af',
      });
      return;
    }

    if (event.type === 'stage-complete') {
      this.rhythmGauge = 0.82;
      this.speed = 280;
    }
  }

  update(dt: number, _width: number, _height: number, _snapshot: GameSnapshot): void {
    this.time += dt;

    // Gentle cruise decay keeps the student typing smoothly in the green zone
    this.rhythmGauge = Math.max(0.2, this.rhythmGauge - dt * 0.09);
    const targetSpeed = 110 + this.rhythmGauge * 210;
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 3.5);
    this.roadScroll += this.speed * dt;
    this.bump = Math.max(0, this.bump - dt);

    this.exhaust = this.exhaust.filter((e) => {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.radius += dt * 14;
      e.alpha -= dt * 1.45;
      return e.alpha > 0.02;
    });

    this.scrolls = this.scrolls.filter((s) => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 180 * dt;
      s.life += dt;
      return s.life < s.maxLife;
    });
  }

  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    theme: WorldVisualTheme,
    snapshot: GameSnapshot,
  ): void {
    const roadTopY = height * 0.73;
    const tukX = width * 0.30;
    const tukBaseY = roadTopY + 18;

    // 1. Scenic World-Themed Backdrop
    drawWorldBackdrop(ctx, width, height, theme, this.roadScroll * 0.7, this.time, 0.73);

    // 2. Scrolling Roadside Palms & Golden Street Lamps
    const treeStep = 220;
    const treeOffset = ((this.roadScroll * 0.9) % treeStep + treeStep) % treeStep;
    for (let x = -treeOffset; x < width + treeStep; x += treeStep) {
      this.drawPalmTree(ctx, x, roadTopY + 2, theme.silhouetteNear);
      this.drawStreetLamp(ctx, x + 110, roadTopY + 2, theme.accent);
    }

    // 3. Boulevard Road Surface & Moving Center Stripes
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

    // 4. Exhaust Sparkle Rings behind Tuk-Tuk
    for (const e of this.exhaust) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, e.alpha);
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tukX - 54 + e.x, tukBaseY - 12 + e.y, e.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Phnom Penh Tuk-Tuk Hero
    const suspensionBounce =
      Math.sin(this.time * 14) * 1.8 + (this.bump > 0 ? Math.sin(this.bump * 45) * 6 : 0);
    this.drawTukTuk(
      ctx,
      tukX,
      tukBaseY,
      suspensionBounce,
      this.roadScroll * 0.06,
      theme.accent,
      theme.secondary,
    );

    // 6. Flying Delivered Scrolls
    for (const s of this.scrolls) {
      const alpha = Math.max(0, 1 - s.life / s.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 15px "Kantumruy Pro", "Noto Sans Khmer", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef08a';
      ctx.fillText(s.label, tukX + 35 + s.x, tukBaseY + s.y);
      ctx.restore();
    }

    // 7. Rhythm Speedometer Gauge (bottom-right of canvas sky)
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
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x + 8, baseY - 38, x + 2, baseY - 72);
    ctx.stroke();

    ctx.fillStyle = color;
    for (let i = 0; i < 5; i++) {
      const ang = -Math.PI * 0.85 + i * 0.42;
      ctx.beginPath();
      ctx.ellipse(
        x + 2 + Math.cos(ang) * 18,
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

  private drawStreetLamp(ctx: CanvasRenderingContext2D, x: number, baseY: number, accent: string) {
    ctx.save();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x, baseY - 54);
    ctx.lineTo(x + 12, baseY - 54);
    ctx.stroke();

    const glow = ctx.createRadialGradient(x + 12, baseY - 52, 2, x + 12, baseY - 52, 24);
    glow.addColorStop(0, accent);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x + 12, baseY - 52, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawTukTuk(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    suspensionBounce: number,
    wheelAngle: number,
    accent: string,
    secondary: string,
  ) {
    const remorkImg = getCachedSprite(heroSprites.remorkHero);
    const inGreenZone = this.rhythmGauge >= 0.45 && this.rhythmGauge <= 0.9;

    ctx.save();
    ctx.translate(x, y);

    if (remorkImg) {
      const spriteW = 165;
      const aspect =
        remorkImg.naturalWidth > 0
          ? remorkImg.naturalHeight / remorkImg.naturalWidth
          : 2 / 3;
      const spriteH = Math.round(spriteW * aspect);

      // Warm headlight beam cone ahead of the remork
      const beam = ctx.createLinearGradient(68, -28 + suspensionBounce, 185, -14);
      beam.addColorStop(0, 'rgba(254, 240, 138, 0.34)');
      beam.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(68, -34 + suspensionBounce);
      ctx.lineTo(185, -52);
      ctx.lineTo(185, 4);
      ctx.lineTo(68, -18 + suspensionBounce);
      ctx.closePath();
      ctx.fill();

      // Soft ground shadow anchored firmly on the road beneath the remork
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 72, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Suspension bounce + slight forward speed tilt in the green rhythm zone
      const speedTilt = inGreenZone ? 0.045 : this.bump > 0 ? -0.045 : 0;
      ctx.translate(0, suspensionBounce);
      ctx.rotate(speedTilt);
      ctx.drawImage(remorkImg, -spriteW / 2, -spriteH + 10, spriteW, spriteH);
      ctx.restore();
      return;
    }

    ctx.translate(0, suspensionBounce);

    // Headlight beam cone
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

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 62, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rear passenger carriage + canopy
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-52, -52, 66, 38, 8);
    ctx.fill();
    ctx.stroke();

    // Vibrant Khmer arched canopy roof
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-56, -50);
    ctx.quadraticCurveTo(-18, -72, 20, -50);
    ctx.closePath();
    ctx.fill();

    // Hanging golden lotus garland under canopy
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-46, -48);
    ctx.quadraticCurveTo(-20, -40, 10, -48);
    ctx.stroke();

    // Front scooter cab
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.roundRect(14, -36, 40, 26, 8);
    ctx.fill();

    // Windshield
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(34, -36);
    ctx.lineTo(44, -52);
    ctx.stroke();

    // Warm glowing headlight
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(54, -20, 5, 0, Math.PI * 2);
    ctx.fill();

    // Spinning spoked wheels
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

    // Backing disc
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.strokeStyle = inGreen ? 'rgba(52, 211, 153, 0.7)' : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r + 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Background arc
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI * 0.8, Math.PI * 2.2);
    ctx.stroke();

    // Green Zone sweet-spot arc (45%..90%)
    const startAng = Math.PI * 0.8;
    const span = Math.PI * 1.4;
    ctx.strokeStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(0, 0, r, startAng + span * 0.45, startAng + span * 0.9);
    ctx.stroke();

    // Needle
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

    // Labels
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

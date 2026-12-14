import { drawWorldBackdrop } from './backdropRenderer';
import {
  truncateKhmer,
  type GameInputEvent,
  type GameSnapshot,
  type MiniGameRenderer,
  type WorldVisualTheme,
} from './types';

type LanternSlot = {
  id: number;
  xRatio: number; // 0.18..0.82
  y: number;
  baseY: number;
  phase: number;
  colorIdx: number;
  label: string;
  pulse: number;
  wobble: number;
  isActive: boolean;
};

type SparkParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
};

type ShockwaveRing = {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  color: string;
};

const SLOT_X_RATIOS = [0.5, 0.28, 0.72, 0.18, 0.82];

export class FloatingLanternsGame implements MiniGameRenderer {
  readonly id = 'floating-lanterns' as const;
  readonly titleEn = 'Floating Lanterns';
  readonly titleKh = 'គោមអណ្តែតមេឃ';

  private time = 0;
  private lanterns: LanternSlot[] = [];
  private sparks: SparkParticle[] = [];
  private rings: ShockwaveRing[] = [];
  private nextId = 1;
  private lastWidth = 960;
  private lastHeight = 360;

  reset(snapshot: GameSnapshot): void {
    this.time = 0;
    this.sparks = [];
    this.rings = [];
    this.lanterns = [];
    this.nextId = 1;
    this.rebuildLanterns(snapshot);
  }

  private getTargetLanternLabels(snapshot: GameSnapshot): string[] {
    return [
      snapshot.activeLabel || snapshot.activeCluster,
      ...snapshot.upcomingLabels.slice(0, 4),
    ].filter(Boolean);
  }

  private rebuildLanterns(snapshot: GameSnapshot) {
    const labels = this.getTargetLanternLabels(snapshot);

    this.lanterns = labels.map((label, idx) => ({
      id: this.nextId++,
      xRatio: SLOT_X_RATIOS[idx % SLOT_X_RATIOS.length],
      y: idx === 0 ? 0.56 : 0.62 + idx * 0.08,
      baseY: idx === 0 ? 0.52 : 0.60 + idx * 0.06,
      phase: idx * 1.4,
      colorIdx: (snapshot.itemIndex + idx) % 5,
      label,
      pulse: idx === 0 ? 0.5 : 0,
      wobble: 0,
      isActive: idx === 0,
    }));
  }

  private spawnPopBurst(x: number, y: number, color: string) {
    this.rings.push({ x, y, radius: 18, alpha: 0.9, color: '#fde68a' });
    for (let i = 0; i < 28; i++) {
      const ang = (Math.PI * 2 * i) / 28 + Math.random() * 0.25;
      const spd = 70 + Math.random() * 170;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.45,
        size: 2.5 + Math.random() * 3.5,
        color: i % 2 === 0 ? '#fde047' : color,
      });
    }
  }

  onEvent(event: GameInputEvent, snapshot: GameSnapshot): void {
    if (event.type === 'stage-reset') {
      this.reset(snapshot);
      return;
    }

    const active = this.lanterns[0];
    const ax = active ? active.xRatio * this.lastWidth : this.lastWidth * 0.5;
    const ay = active ? active.y * this.lastHeight : this.lastHeight * 0.52;

    if (event.type === 'key-hit') {
      if (active) {
        active.pulse = 1;
        active.wobble = 0;
      }
      // Rising golden embers into the active lantern
      for (let i = 0; i < 8; i++) {
        this.sparks.push({
          x: ax + (Math.random() - 0.5) * 44,
          y: ay + 28,
          vx: (Math.random() - 0.5) * 45,
          vy: -85 - Math.random() * 75,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.2,
          size: 2.5 + Math.random() * 2,
          color: '#fde047',
        });
      }
      return;
    }

    if (event.type === 'item-complete') {
      this.spawnPopBurst(ax, ay, '#fbbf24');
      this.rebuildLanterns(snapshot);
      return;
    }

    if (event.type === 'mistake') {
      if (active) {
        active.wobble = 0.42;
      }
      for (let i = 0; i < 5; i++) {
        this.sparks.push({
          x: ax + (Math.random() - 0.5) * 30,
          y: ay,
          vx: (Math.random() - 0.5) * 35,
          vy: -25 - Math.random() * 25,
          life: 0,
          maxLife: 0.35,
          size: 3.5,
          color: 'rgba(251, 113, 133, 0.7)',
        });
      }
      return;
    }

    if (event.type === 'stage-complete') {
      this.spawnPopBurst(this.lastWidth * 0.35, this.lastHeight * 0.45, '#34d399');
      this.spawnPopBurst(this.lastWidth * 0.65, this.lastHeight * 0.45, '#f472b6');
    }
  }

  update(dt: number, width: number, height: number, snapshot: GameSnapshot): void {
    this.time += dt;
    this.lastWidth = width;
    this.lastHeight = height;

    // Keep lanterns [0..4] dynamically synced with live active + upcoming labels
    const targetLabels = this.getTargetLanternLabels(snapshot);
    if (this.lanterns.length !== targetLabels.length) {
      this.rebuildLanterns(snapshot);
    } else if (
      targetLabels.length > 0 &&
      this.lanterns[0].label !== targetLabels[0]
    ) {
      this.rebuildLanterns(snapshot);
    } else {
      for (let i = 0; i < targetLabels.length; i++) {
        this.lanterns[i].label = targetLabels[i];
      }
    }

    for (const l of this.lanterns) {
      // Gentle upward buoyancy toward baseY
      l.y += (l.baseY - l.y) * Math.min(1, dt * 3.2);
      l.pulse = Math.max(0, l.pulse - dt * 3.4);
      l.wobble = Math.max(0, l.wobble - dt);
    }

    this.sparks = this.sparks.filter((s) => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 120 * dt;
      s.life += dt;
      return s.life < s.maxLife;
    });

    this.rings = this.rings.filter((r) => {
      r.radius += dt * 165;
      r.alpha -= dt * 2.1;
      return r.alpha > 0.02;
    });
  }

  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    theme: WorldVisualTheme,
    snapshot: GameSnapshot,
  ): void {
    // 1. Evening World Sky & Temple Horizon
    drawWorldBackdrop(ctx, width, height, theme, this.time * 12, this.time, 0.84);

    // 2. Pop Shockwave Rings
    for (const r of this.rings) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.alpha);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Draw background lanterns first, then active lantern on top
    const liveLabels = this.getTargetLanternLabels(snapshot);
    const ordered = this.lanterns
      .map((lantern, slotIdx) => ({
        lantern,
        label: liveLabels[slotIdx] ?? lantern.label,
      }))
      .reverse();
    const stepFill =
      snapshot.totalStepsInItem > 0
        ? snapshot.stepIndex / snapshot.totalStepsInItem
        : 0;

    for (const { lantern: l, label } of ordered) {
      const swayX = Math.sin(this.time * 1.4 + l.phase) * (l.isActive ? 8 : 12);
      const bobY = Math.cos(this.time * 1.1 + l.phase) * 7;
      const wobbleRot = l.wobble > 0 ? Math.sin(l.wobble * 44) * 0.14 : 0;

      const cx = l.xRatio * width + swayX;
      const cy = l.y * height + bobY;
      const color = theme.lanternColors[l.colorIdx % theme.lanternColors.length];
      const scale = (l.isActive ? 1.14 : 0.78) + l.pulse * 0.09;

      this.drawLantern(ctx, cx, cy, scale, wobbleRot, color, label, l.isActive, stepFill);
    }

    // 4. Golden Spark Particles
    for (const s of this.sparks) {
      const alpha = Math.max(0, 1 - s.life / s.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawLantern(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    rotation: number,
    color: string,
    label: string,
    isActive: boolean,
    fillProgress: number,
  ) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.scale(scale, scale);

    // Warm outer halo for active lantern
    const haloRadius = isActive ? 78 : 44;
    const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, haloRadius);
    halo.addColorStop(
      0,
      isActive ? 'rgba(253, 224, 71, 0.42)' : 'rgba(255, 255, 255, 0.14)',
    );
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, haloRadius, 0, Math.PI * 2);
    ctx.fill();

    // Tassel hanging below
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 32);
    ctx.lineTo(0, 50);
    ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(0, 52, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Lantern rounded body
    const bodyGrad = ctx.createRadialGradient(0, -6, 6, 0, 0, 44);
    bodyGrad.addColorStop(0, isActive ? '#fef9c3' : '#f8fafc');
    bodyGrad.addColorStop(0.55, color);
    bodyGrad.addColorStop(1, '#0f172a');

    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = isActive ? '#fde047' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = isActive ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 42, 32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Lantern ribs
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 32, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Top & bottom wooden caps
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-16, -35, 32, 6);
    ctx.fillRect(-14, 29, 28, 6);

    // Step progress glow arc for active lantern
    if (isActive && fillProgress > 0) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 48, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fillProgress);
      ctx.stroke();
    }

    // Khmer target label printed crisply on the lantern
    ctx.font = '700 18px "Kantumruy Pro", "Noto Sans Khmer", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(truncateKhmer(label, 5), 0, 1);

    ctx.restore();
  }
}

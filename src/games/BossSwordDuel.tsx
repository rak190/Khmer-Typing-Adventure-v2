import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Award,
  CornerDownLeft,
  Flame,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Star,
  Swords,
  Unlock,
} from 'lucide-react';
import { getWorldBossArt } from '../data/bosses';
import { soundEffects } from '../engine/soundEffects';
import { drawWorldBackdrop } from './backdropRenderer';
import type {
  BossCombatHudState,
  GameInputEvent,
  GameSnapshot,
  MiniGameRenderer,
  StruggleKeySummary,
  WorldVisualTheme,
} from './types';

export const PLAYER_MAX_HP = 100;
export const BOSS_STRIKE_DAMAGE = 20;
export const TYPOS_BEFORE_BOSS_STRIKE = 3;

export const WAVE_BOSS_MAX_HP: Record<1 | 2 | 3, number> = {
  1: 1000,
  2: 1500,
  3: 2000,
};

export function clampHp(value: number, max: number): number {
  const safeMax = Number.isFinite(max) && max > 0 ? Math.round(max) : 0;
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(safeMax, Math.round(value)));
}

export function getCritMultiplier(combo: number): 1 | 1.5 | 2 {
  if (!Number.isFinite(combo) || combo < 5) return 1;
  if (combo >= 10) return 2;
  return 1.5;
}

export function computeBossChargeDuration(
  totalStepsInItem: number,
  waveNumber: 1 | 2 | 3,
): number {
  const safeSteps = Math.max(1, Number.isFinite(totalStepsInItem) ? totalStepsInItem : 4);
  const waveTempo = waveNumber === 3 ? 0.88 : waveNumber === 2 ? 0.94 : 1;
  const raw = (5.4 + safeSteps * 0.44) * waveTempo;
  return Math.max(6.5, Math.min(26, raw));
}

export function calculateSlashDamage(
  bossMaxHp: number,
  totalItems: number,
  combo: number,
  isFinalItem: boolean,
  currentBossHp: number,
): { damage: number; critMultiplier: 1 | 1.5 | 2 } {
  const critMultiplier = getCritMultiplier(combo);
  const safeItems = Math.max(1, totalItems);
  const baseDamage = Math.ceil(bossMaxHp / safeItems);
  const rawDamage = Math.round(baseDamage * critMultiplier);
  const damage = isFinalItem
    ? Math.max(rawDamage, clampHp(currentBossHp, bossMaxHp))
    : rawDamage;
  return { damage, critMultiplier };
}

type SlashParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
};

type DamagePopup = {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  scale: number;
};

export class BossSwordDuelRenderer implements MiniGameRenderer {
  readonly id = 'boss-duel' as const;
  readonly titleEn = 'Typing Sword Boss Duel';
  readonly titleKh = 'ប្រយុទ្ធដាវជាមួយ Boss';

  private time = 0;
  private playerHp = PLAYER_MAX_HP;
  private bossHp = WAVE_BOSS_MAX_HP[1];
  private bossMaxHp = WAVE_BOSS_MAX_HP[1];
  private waveNumber: 1 | 2 | 3 = 1;
  private consecutiveTypos = 0;
  private critMultiplier: 1 | 1.5 | 2 = 1;
  private playerDefeated = false;
  private bossKnockedOut = false;

  // Boss Attack Charge timer (starts once player types first keystroke in the wave)
  private battleStarted = false;
  private attackCharge = 0; // 0..1
  private chargeDuration = 8;

  // Animation states
  private swordCharge = 0; // 0..1 glow based on word progress
  private heroDashT = 1; // 0..1 during dash-and-slash
  private bossLungeT = 1; // 0..1 during boss attack
  private bossHitFlash = 0;
  private screenShake = 0;
  private redFlash = 0;
  private slashArcAlpha = 0;
  private particles: SlashParticle[] = [];
  private popups: DamagePopup[] = [];
  private lastWidth = 960;
  private lastHeight = 360;

  private onCombatStateChange?: (state: BossCombatHudState) => void;

  constructor(onCombatStateChange?: (state: BossCombatHudState) => void) {
    this.onCombatStateChange = onCombatStateChange;
  }

  setCombatStateListener(cb?: (state: BossCombatHudState) => void) {
    this.onCombatStateChange = cb;
  }

  getCombatState(): BossCombatHudState {
    return {
      playerHp: this.playerHp,
      playerMaxHp: PLAYER_MAX_HP,
      bossHp: this.bossHp,
      bossMaxHp: this.bossMaxHp,
      consecutiveTypos: this.consecutiveTypos,
      waveNumber: this.waveNumber,
      critMultiplier: this.critMultiplier,
      playerDefeated: this.playerDefeated,
      bossKnockedOut: this.bossKnockedOut,
    };
  }

  private emitCombatState() {
    this.onCombatStateChange?.(this.getCombatState());
  }

  reset(snapshot: GameSnapshot): void {
    const wave = snapshot.waveNumber ?? 1;
    this.waveNumber = wave;
    this.bossMaxHp = WAVE_BOSS_MAX_HP[wave] ?? WAVE_BOSS_MAX_HP[1];
    this.bossHp = this.bossMaxHp;
    this.playerHp = PLAYER_MAX_HP;
    this.consecutiveTypos = 0;
    this.critMultiplier = getCritMultiplier(snapshot.combo);
    this.playerDefeated = false;
    this.bossKnockedOut = false;

    this.battleStarted = false;
    this.attackCharge = 0;
    this.chargeDuration = computeBossChargeDuration(
      snapshot.totalStepsInItem,
      this.waveNumber,
    );

    this.swordCharge = 0;
    this.heroDashT = 1;
    this.bossLungeT = 1;
    this.bossHitFlash = 0;
    this.screenShake = 0;
    this.redFlash = 0;
    this.slashArcAlpha = 0;
    this.particles = [];
    this.popups = [];
    this.emitCombatState();
  }

  private spawnSparks(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 85 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        size: 3 + Math.random() * 4,
        life: 0,
        maxLife: 0.4 + Math.random() * 0.35,
        color: i % 2 === 0 ? '#fde047' : color,
      });
    }
  }

  private triggerBossStrike(reason: 'timer' | 'typos') {
    if (this.playerDefeated || this.bossKnockedOut) return;

    this.bossLungeT = 0;
    this.screenShake = 1;
    this.redFlash = 0.68;
    this.attackCharge = 0;
    this.consecutiveTypos = 0;
    this.critMultiplier = 1;
    this.playerHp = clampHp(this.playerHp - BOSS_STRIKE_DAMAGE, PLAYER_MAX_HP);

    const heroX = this.lastWidth * 0.24;
    const heroY = this.lastHeight * 0.56;
    this.spawnSparks(heroX, heroY, '#fb7185', 18);
    this.popups.push({
      x: heroX,
      y: heroY - 36,
      vy: -55,
      life: 0,
      maxLife: 1.0,
      text: reason === 'typos' ? `-${BOSS_STRIKE_DAMAGE} (3 TYPOS!)` : `-${BOSS_STRIKE_DAMAGE} HIT!`,
      color: '#fda4af',
      scale: 1.05,
    });

    soundEffects.playBossStrike();

    if (this.playerHp <= 0) {
      this.playerDefeated = true;
      soundEffects.playDefeatChime();
    }

    this.emitCombatState();
  }

  onEvent(event: GameInputEvent, snapshot: GameSnapshot): void {
    if (event.type === 'stage-reset') {
      this.reset(snapshot);
      return;
    }

    if (this.playerDefeated || this.bossKnockedOut) return;

    if (event.type === 'key-hit') {
      this.battleStarted = true;
      this.consecutiveTypos = 0;
      this.critMultiplier = getCritMultiplier(event.combo);
      this.swordCharge =
        event.totalStepsInItem > 0
          ? Math.min(1, event.stepIndex / event.totalStepsInItem)
          : 0.5;

      // Subtle charge spark around Hero's golden sword
      const heroSwordX = this.lastWidth * 0.29;
      const heroSwordY = this.lastHeight * 0.62;
      this.spawnSparks(heroSwordX, heroSwordY, '#fbbf24', 5);

      // On long sentences (Worlds 4-6 Wave 3), completing a space/word relieves Boss Attack Charge
      if (
        (event.typedGlyph === '␣' || event.typedGlyph === ' ') &&
        event.totalStepsInItem > 24
      ) {
        this.attackCharge = Math.max(0, this.attackCharge - 0.35);
      }

      this.emitCombatState();
      return;
    }

    if (event.type === 'item-complete') {
      this.battleStarted = true;
      this.consecutiveTypos = 0;
      const isFinalItem = event.itemIndex >= event.totalItems;
      const { damage, critMultiplier } = calculateSlashDamage(
        this.bossMaxHp,
        event.totalItems,
        event.combo,
        isFinalItem,
        this.bossHp,
      );

      this.critMultiplier = critMultiplier;
      this.bossHp = clampHp(this.bossHp - damage, this.bossMaxHp);
      this.attackCharge = 0;
      this.swordCharge = 0;
      this.chargeDuration = computeBossChargeDuration(
        snapshot.totalStepsInItem,
        this.waveNumber,
      );

      // Dash-and-Slash animation
      this.heroDashT = 0;
      this.bossHitFlash = 1;
      this.slashArcAlpha = 1;
      const critTier: 0 | 1 | 2 =
        critMultiplier === 2 ? 2 : critMultiplier === 1.5 ? 1 : 0;
      soundEffects.playSwordSlash(critTier);

      const bossX = this.lastWidth * 0.74;
      const bossY = this.lastHeight * 0.56;
      this.spawnSparks(
        bossX,
        bossY,
        critTier === 2 ? '#f59e0b' : critTier === 1 ? '#fde047' : '#38bdf8',
        critTier > 0 ? 28 : 16,
      );

      const critLabel =
        critMultiplier === 2
          ? `-${damage} SUPER CRIT 2x!`
          : critMultiplier === 1.5
            ? `-${damage} CRIT 1.5x!`
            : `-${damage}`;

      this.popups.push({
        x: bossX,
        y: bossY - 46,
        vy: -68,
        life: 0,
        maxLife: 1.05,
        text: critLabel,
        color:
          critMultiplier === 2
            ? '#f59e0b'
            : critMultiplier === 1.5
              ? '#fde047'
              : '#ffffff',
        scale: critMultiplier > 1 ? 1.2 : 1.0,
      });

      if (this.bossHp <= 0) {
        this.bossKnockedOut = true;
        this.spawnSparks(bossX, bossY, '#34d399', 36);
      }

      this.emitCombatState();
      return;
    }

    if (event.type === 'mistake') {
      this.battleStarted = true;
      this.consecutiveTypos += 1;
      this.critMultiplier = 1;

      if (this.consecutiveTypos >= TYPOS_BEFORE_BOSS_STRIKE) {
        this.triggerBossStrike('typos');
      } else {
        this.emitCombatState();
      }
      return;
    }

    if (event.type === 'stage-complete') {
      this.bossHp = 0;
      this.bossKnockedOut = true;
      this.attackCharge = 0;
      this.emitCombatState();
    }
  }

  update(dt: number, width: number, height: number, _snapshot: GameSnapshot): void {
    this.time += dt;
    this.lastWidth = width;
    this.lastHeight = height;

    // Advance Boss Attack Charge timer while battle is active
    if (this.battleStarted && !this.playerDefeated && !this.bossKnockedOut) {
      this.attackCharge += dt / this.chargeDuration;
      if (this.attackCharge >= 1) {
        this.triggerBossStrike('timer');
      }
    }

    if (this.heroDashT < 1) {
      this.heroDashT = Math.min(1, this.heroDashT + dt * 3.8);
    }
    if (this.bossLungeT < 1) {
      this.bossLungeT = Math.min(1, this.bossLungeT + dt * 3.6);
    }

    this.bossHitFlash = Math.max(0, this.bossHitFlash - dt * 4.5);
    this.screenShake = Math.max(0, this.screenShake - dt * 3.5);
    this.redFlash = Math.max(0, this.redFlash - dt * 2.4);
    this.slashArcAlpha = Math.max(0, this.slashArcAlpha - dt * 3.4);

    this.particles = this.particles.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 280 * dt;
      p.life += dt;
      return p.life < p.maxLife;
    });

    this.popups = this.popups.filter((pop) => {
      pop.y += pop.vy * dt;
      pop.life += dt;
      return pop.life < pop.maxLife;
    });
  }

  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    theme: WorldVisualTheme,
    snapshot: GameSnapshot,
  ): void {
    const bossArt = getWorldBossArt(snapshot.worldId);
    const groundY = height * 0.81;

    ctx.save();
    if (this.screenShake > 0.02) {
      const mag = this.screenShake * 9;
      ctx.translate(
        Math.sin(this.time * 58) * mag,
        Math.cos(this.time * 49) * mag * 0.6,
      );
    }

    // 1. World-themed Angkor Courtyard Backdrop
    drawWorldBackdrop(ctx, width, height, theme, 40, this.time, 0.74);

    // Floating warm temple lanterns in background sky
    for (let i = 0; i < 4; i++) {
      const lx = width * (0.34 + i * 0.11);
      const ly = height * (0.28 + (i % 2) * 0.07) + Math.sin(this.time * 1.5 + i) * 5;
      const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, 22);
      g.addColorStop(0, 'rgba(253, 224, 71, 0.55)');
      g.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 6, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Carved Angkor Sandstone Courtyard Floor
    const floorGrad = ctx.createLinearGradient(0, groundY, 0, height);
    floorGrad.addColorStop(0, theme.groundTop);
    floorGrad.addColorStop(1, theme.groundBottom);
    ctx.fillStyle = floorGrad;
    ctx.fillRect(-14, groundY, width + 28, height - groundY + 14);

    ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.fillRect(-14, groundY, width + 28, 3);

    // 2. Left Side: Angkor Hero (with Dash-and-Slash offset)
    const baseHeroX = width * 0.24;
    const baseBossX = width * 0.75;
    const dashCurve = Math.sin(this.heroDashT * Math.PI);
    const heroX = baseHeroX + dashCurve * (baseBossX - baseHeroX - 115);
    const heroBob = Math.sin(this.time * 3.2) * 3;
    this.drawAngkorHero(ctx, heroX, groundY + heroBob, this.swordCharge, dashCurve > 0.2);

    // 3. Right Side: World Guardian Boss (with Lunge offset)
    const bossLungeCurve = Math.sin(this.bossLungeT * Math.PI);
    const bossX = baseBossX - bossLungeCurve * (baseBossX - baseHeroX - 135);
    const bossBob = Math.sin(this.time * 2.4 + 1) * 4;
    this.drawWorldBoss(
      ctx,
      bossX,
      groundY + bossBob,
      snapshot.worldId,
      bossArt.accent,
      bossArt.glow,
      this.bossHitFlash,
      this.bossKnockedOut,
    );

    // 4. Sweeping Golden Crescent Slash Arc on Hit
    if (this.slashArcAlpha > 0.03) {
      ctx.save();
      ctx.globalAlpha = this.slashArcAlpha;
      ctx.strokeStyle = this.critMultiplier >= 2 ? '#f59e0b' : '#fde047';
      ctx.lineWidth = this.critMultiplier > 1 ? 10 : 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(baseBossX - 24, groundY - 62, 66, -Math.PI * 0.72, Math.PI * 0.28);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Left Combat Bar: HERO HP + Combo / Crit Meter
    this.drawHeroBars(
      ctx,
      Math.max(24, width * 0.08),
      height * 0.30,
      this.playerHp,
      PLAYER_MAX_HP,
      snapshot.combo,
      this.critMultiplier,
    );

    // 6. Right Combat Bar: BOSS HP + Attack Charge Timer + 3-Typo Pips
    this.drawBossBars(
      ctx,
      Math.min(width - 236, width * 0.70),
      height * 0.27,
      bossArt.name,
      this.bossHp,
      this.bossMaxHp,
      this.attackCharge,
      this.consecutiveTypos,
    );

    // 7. Sparks & Floating Damage Numbers
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const pop of this.popups) {
      const alpha = Math.max(0, 1 - pop.life / pop.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(18 * pop.scale)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
      ctx.lineWidth = 4;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    // 8. Red Hit Flash on Boss Strike
    if (this.redFlash > 0.02) {
      ctx.fillStyle = `rgba(225, 29, 72, ${(this.redFlash * 0.38).toFixed(2)})`;
      ctx.fillRect(-14, -14, width + 28, height + 28);
    }

    ctx.restore();
  }

  private drawAngkorHero(
    ctx: CanvasRenderingContext2D,
    x: number,
    groundY: number,
    swordCharge: number,
    isSlashing: boolean,
  ) {
    ctx.save();
    ctx.translate(x, groundY);

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 28, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flowing red-checkered Cambodian krama scarf
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, -56);
    ctx.quadraticCurveTo(
      -30,
      -54 + Math.sin(this.time * 10) * 6,
      -46,
      -42 + Math.cos(this.time * 10) * 5,
    );
    ctx.stroke();

    // Boots & stance legs
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-8, -28);
    ctx.lineTo(-14, -4);
    ctx.moveTo(8, -28);
    ctx.lineTo(15, -4);
    ctx.stroke();

    // Adventurer tunic & golden sash
    ctx.fillStyle = '#0f766e';
    ctx.strokeStyle = '#022c22';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-16, -60, 32, 34, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-16, -34, 32, 6);

    // Head & expressive eyes
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -73, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hair + Red Krama headband
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.arc(0, -78, 15, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-15, -82, 30, 5);

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(6, -73, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Glowing Golden Sword (rotates during slash, radiates stronger as swordCharge -> 1)
    ctx.save();
    ctx.translate(16, -46);
    ctx.rotate(isSlashing ? 0.55 : -0.42 - swordCharge * 0.22);

    const bladeGlow = 12 + swordCharge * 22;
    const aura = ctx.createRadialGradient(24, -18, 4, 24, -18, bladeGlow + 18);
    aura.addColorStop(0, `rgba(253, 224, 71, ${(0.3 + swordCharge * 0.5).toFixed(2)})`);
    aura.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(24, -18, bladeGlow + 18, 0, Math.PI * 2);
    ctx.fill();

    // Hilt & crossguard
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-4, -3, 12, 6);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(6, -11, 5, 22);

    // Blade
    const bladeGrad = ctx.createLinearGradient(11, 0, 62, 0);
    bladeGrad.addColorStop(0, '#fef08a');
    bladeGrad.addColorStop(0.6, '#fbbf24');
    bladeGrad.addColorStop(1, '#ffffff');
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(11, -6);
    ctx.lineTo(58, -3);
    ctx.lineTo(68, 0);
    ctx.lineTo(58, 3);
    ctx.lineTo(11, 6);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  private drawWorldBoss(
    ctx: CanvasRenderingContext2D,
    x: number,
    groundY: number,
    worldId: number,
    accent: string,
    glow: string,
    hitFlash: number,
    knockedOut: boolean,
  ) {
    ctx.save();
    ctx.translate(x, groundY);
    if (knockedOut) {
      ctx.globalAlpha = 0.45;
      ctx.rotate(0.22);
    }

    // Platform glow aura
    const aura = ctx.createRadialGradient(0, -54, 14, 0, -54, 88);
    aura.addColorStop(0, glow);
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -54, 88, 0, Math.PI * 2);
    ctx.fill();

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 48, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boss color body by World (1 Stone, 2 Naga Teal, 3 Garuda Violet, 4 Library Gold, 5 Volcano Obsidian, 6 Royal Gold)
    const bodyColors: Record<number, { main: string; trim: string; eye: string }> = {
      1: { main: '#64748b', trim: '#84cc16', eye: '#fde047' },
      2: { main: '#0e7490', trim: '#38bdf8', eye: '#67e8f9' },
      3: { main: '#5b21b6', trim: '#c084fc', eye: '#fef08a' },
      4: { main: '#b45309', trim: '#fbbf24', eye: '#fef9c3' },
      5: { main: '#3f1d1d', trim: '#f43f5e', eye: '#fb923c' },
      6: { main: '#78350f', trim: '#f59e0b', eye: '#fef08a' },
    };
    const pal = bodyColors[worldId] ?? bodyColors[1];
    const fillMain = hitFlash > 0.25 ? '#ffffff' : pal.main;

    // Wings for World 3 Garuda or Naga Hood for World 2
    if (worldId === 3) {
      ctx.fillStyle = pal.trim;
      ctx.beginPath();
      ctx.moveTo(0, -68);
      ctx.lineTo(54, -108);
      ctx.lineTo(44, -48);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -68);
      ctx.lineTo(-42, -102);
      ctx.lineTo(-26, -52);
      ctx.closePath();
      ctx.fill();
    } else if (worldId === 2) {
      // Multi-headed Naga crest halo
      ctx.fillStyle = pal.trim;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.ellipse(i * 15, -102 + Math.abs(i) * 6, 8, 16, i * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Heavy Guardian legs
    ctx.fillStyle = fillMain;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-30, -34, 22, 34, 7);
    ctx.roundRect(8, -34, 22, 34, 7);
    ctx.fill();
    ctx.stroke();

    // Hulking Guardian torso + carved shoulder pads
    ctx.beginPath();
    ctx.roundRect(-38, -88, 76, 58, 16);
    ctx.fill();
    ctx.stroke();

    // Glowing rune chest emblem
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, -76);
    ctx.lineTo(14, -60);
    ctx.lineTo(0, -44);
    ctx.lineTo(-14, -60);
    ctx.closePath();
    ctx.fill();

    // Guardian Head & Ornate Angkor Crown
    ctx.fillStyle = fillMain;
    ctx.beginPath();
    ctx.roundRect(-24, -114, 48, 32, 12);
    ctx.fill();
    ctx.stroke();

    // Spire Crown (Yaksha / Royal Angkor)
    ctx.fillStyle = pal.trim;
    ctx.beginPath();
    ctx.moveTo(-22, -114);
    ctx.lineTo(-12, -128);
    ctx.lineTo(0, -138);
    ctx.lineTo(12, -128);
    ctx.lineTo(22, -114);
    ctx.closePath();
    ctx.fill();

    // Fierce glowing eyes + tusks
    ctx.fillStyle = pal.eye;
    ctx.beginPath();
    ctx.arc(-10, -100, 4, 0, Math.PI * 2);
    ctx.arc(4, -100, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-14, -88);
    ctx.lineTo(-11, -95);
    ctx.lineTo(-7, -88);
    ctx.moveTo(2, -88);
    ctx.lineTo(5, -95);
    ctx.lineTo(9, -88);
    ctx.fill();

    // Boss Weapon (Angkor Mace / Trident held toward Hero)
    ctx.save();
    ctx.translate(-38, -58);
    ctx.rotate(-0.35 + Math.sin(this.time * 3) * 0.08);
    ctx.fillStyle = '#475569';
    ctx.fillRect(-5, -38, 10, 62);
    ctx.fillStyle = pal.trim;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -44, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  private drawHeroBars(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    hp: number,
    maxHp: number,
    combo: number,
    critMultiplier: 1 | 1.5 | 2,
  ) {
    const barW = 168;
    const hpRatio = maxHp > 0 ? clampHp(hp, maxHp) / maxHp : 0;

    ctx.save();
    // Backing panel
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x - 10, y - 22, barW + 20, 56, 10);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('❤ HERO', x, y - 7);
    ctx.textAlign = 'right';
    ctx.fillStyle = hpRatio <= 0.25 ? '#fda4af' : '#6ee7b7';
    ctx.fillText(`${hp} / ${maxHp}`, x + barW, y - 7);
    ctx.textAlign = 'left';

    // HP Bar track + fill
    ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
    ctx.beginPath();
    ctx.roundRect(x, y, barW, 11, 5);
    ctx.fill();

    ctx.fillStyle = hpRatio <= 0.25 ? '#f43f5e' : '#22c55e';
    if (hpRatio > 0) {
      ctx.beginPath();
      ctx.roundRect(x, y, Math.max(8, barW * hpRatio), 11, 5);
      ctx.fill();
    }

    // Combo / Crit Tier line
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.fillStyle =
      critMultiplier === 2
        ? '#f59e0b'
        : critMultiplier === 1.5
          ? '#fde047'
          : '#94a3b8';
    const critText =
      critMultiplier === 2
        ? `⚡ ${combo}x SUPER CRIT (2.0x DMG)`
        : critMultiplier === 1.5
          ? `🔥 ${combo}x CRIT READY (1.5x DMG)`
          : `Combo: ${combo}x (5+ for 1.5x Crit)`;
    ctx.fillText(critText, x, y + 25);

    ctx.restore();
  }

  private drawBossBars(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    bossName: string,
    bossHp: number,
    bossMaxHp: number,
    attackCharge: number,
    consecutiveTypos: number,
  ) {
    const barW = 210;
    const hpRatio = bossMaxHp > 0 ? clampHp(bossHp, bossMaxHp) / bossMaxHp : 0;
    const chargeRatio = Math.max(0, Math.min(1, attackCharge));

    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
    ctx.strokeStyle =
      chargeRatio > 0.75
        ? 'rgba(251, 113, 133, 0.8)'
        : 'rgba(251, 191, 36, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x - 10, y - 22, barW + 20, 68, 10);
    ctx.fill();
    ctx.stroke();

    // Boss Name & HP numbers
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(`☠ ${bossName.toUpperCase()}`, x, y - 7);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fca5a5';
    ctx.fillText(`${bossHp.toLocaleString()} / ${bossMaxHp.toLocaleString()}`, x + barW, y - 7);
    ctx.textAlign = 'left';

    // Boss HP Bar
    ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
    ctx.beginPath();
    ctx.roundRect(x, y, barW, 12, 5);
    ctx.fill();

    if (hpRatio > 0) {
      const hpGrad = ctx.createLinearGradient(x, 0, x + barW, 0);
      hpGrad.addColorStop(0, '#dc2626');
      hpGrad.addColorStop(1, '#f97316');
      ctx.fillStyle = hpGrad;
      ctx.beginPath();
      ctx.roundRect(x, y, Math.max(8, barW * hpRatio), 12, 5);
      ctx.fill();
    }

    // Attack Charge Timer Bar underneath
    ctx.font = '600 9.5px system-ui, sans-serif';
    ctx.fillStyle = chargeRatio > 0.75 ? '#fda4af' : '#cbd5e1';
    ctx.fillText('BOSS ATTACK CHARGE', x, y + 25);

    // 3-typo strike pips on right
    for (let i = 0; i < TYPOS_BEFORE_BOSS_STRIKE; i++) {
      ctx.fillStyle = i < consecutiveTypos ? '#f43f5e' : 'rgba(148, 163, 184, 0.35)';
      ctx.beginPath();
      ctx.arc(x + barW - (TYPOS_BEFORE_BOSS_STRIKE - 1 - i) * 11 - 4, y + 22, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
    ctx.beginPath();
    ctx.roundRect(x, y + 30, barW, 7, 3.5);
    ctx.fill();

    if (chargeRatio > 0) {
      ctx.fillStyle = chargeRatio > 0.75 ? '#f43f5e' : '#fbbf24';
      ctx.beginPath();
      ctx.roundRect(x, y + 30, Math.max(4, barW * chargeRatio), 7, 3.5);
      ctx.fill();
    }

    ctx.restore();
  }
}

export type BossSwordDuelOverlayProps = {
  worldId: number;
  worldTitleEn: string;
  nextWorldTitleEn?: string | null;
  activeBannerText: string;
  combatState: BossCombatHudState;
  stageComplete: boolean;
  stagePassed: boolean;
  earnedStars: number;
  cpm: number;
  accuracy: number;
  hasNextStage: boolean;
  struggleKeys: StruggleKeySummary[];
  onRetry: () => void;
  onNextStage: () => void;
};

/**
 * RPG Battle Overlay for Typing Sword Boss Duel:
 * - Center-top bold Khmer target battle banner & Wave indicator
 * - Wave 1 -> 2 -> 3 Victory Modal with World Boss Badge & Next World Unlock
 * - Encouraging "Try Again" Defeat Screen highlighting slow/mistyped Khmer keys
 */
export function BossSwordDuel({
  worldId,
  worldTitleEn,
  nextWorldTitleEn,
  activeBannerText,
  combatState,
  stageComplete,
  stagePassed,
  earnedStars,
  cpm,
  accuracy,
  hasNextStage,
  struggleKeys,
  onRetry,
  onNextStage,
}: BossSwordDuelOverlayProps) {
  const bossArt = getWorldBossArt(worldId);
  const isFinalWave = combatState.waveNumber === 3;
  const trimmedBanner =
    activeBannerText.length > 26
      ? `${activeBannerText.slice(0, 26)}…`
      : activeBannerText;

  return (
    <>
      {/* Center-Top Battle Banner */}
      {!stageComplete && !combatState.playerDefeated && (
        <div
          className="pointer-events-none absolute top-[54px] left-1/2 z-10 -translate-x-1/2"
          data-testid="boss-battle-banner"
        >
          <div className="flex flex-col items-center rounded-2xl border border-amber-400/50 bg-slate-950/85 px-6 py-1.5 shadow-xl shadow-amber-500/15 backdrop-blur-md">
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-amber-300">
              <Swords className="h-3 w-3" />
              <span data-testid="boss-wave-label">
                WAVE {combatState.waveNumber} / 3
              </span>
              {combatState.critMultiplier > 1 && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-amber-200">
                  <Flame className="h-3 w-3" />
                  {combatState.critMultiplier}x CRIT
                </span>
              )}
            </div>
            <div className="font-khmer text-2xl font-bold text-white leading-loose">
              {trimmedBanner}
            </div>
          </div>
        </div>
      )}

      {/* Boss Victory Modal (Wave 1 -> Wave 2 -> Wave 3 Badge + Unlock) */}
      <AnimatePresence>
        {stageComplete && !combatState.playerDefeated && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/82 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.9, y: 14 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 24 }}
              className="w-full max-w-lg rounded-2xl border border-amber-400/55 bg-slate-900/95 p-5 text-center shadow-2xl"
              data-testid="stage-complete-modal"
            >
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
                {isFinalWave ? (
                  <Award className="h-7 w-7" />
                ) : (
                  <Swords className="h-6 w-6" />
                )}
              </div>

              <h2 className="font-khmer text-xl font-bold text-amber-300 leading-normal">
                {isFinalWave
                  ? `ជ័យជម្នះលើ ${bossArt.name}!`
                  : `ឈ្នះ Wave ${combatState.waveNumber} ហើយ!`}
              </h2>

              <p className="text-xs font-medium text-slate-300">
                {isFinalWave
                  ? `World ${worldId} (${worldTitleEn}) Boss Defeated!`
                  : `Wave ${combatState.waveNumber} / 3 Cleared — Prepare for Wave ${combatState.waveNumber + 1}!`}
              </p>

              {/* World Boss Badge & Next World Unlock Pill on Wave 3 */}
              {isFinalWave && (
                <div
                  className="mt-2.5 flex flex-wrap items-center justify-center gap-2"
                  data-testid="boss-badge-awarded"
                >
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-200">
                    <Sparkles className="h-3.5 w-3.5" />
                    Badge Earned: {bossArt.name} Vanquisher
                  </span>
                  {nextWorldTitleEn && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/60 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-200">
                      <Unlock className="h-3.5 w-3.5" />
                      Unlocked: World {worldId + 1} ({nextWorldTitleEn})
                    </span>
                  )}
                </div>
              )}

              {/* 1-3 Star Rating */}
              <div
                className="mt-2.5 flex items-center justify-center gap-2"
                data-testid="stage-complete-stars"
                aria-label={`${earnedStars} out of 3 stars`}
              >
                {[1, 2, 3].map((starNum) => {
                  const earned = starNum <= (stagePassed ? Math.max(1, earnedStars) : earnedStars);
                  return (
                    <Star
                      key={starNum}
                      className={`h-7 w-7 ${
                        earned
                          ? 'fill-amber-400 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]'
                          : 'text-slate-600'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Speed
                  </div>
                  <div className="text-xl font-bold text-sky-300">{cpm} CPM</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Accuracy
                  </div>
                  <div className="text-xl font-bold text-emerald-300">
                    {accuracy}%
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onRetry}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Replay Wave</span>
                </button>
                {hasNextStage && (
                  <button
                    type="button"
                    onClick={onNextStage}
                    data-testid="next-stage-button"
                    className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
                  >
                    <span>
                      {isFinalWave
                        ? `Enter World ${worldId + 1}`
                        : `Next Wave (${combatState.waveNumber + 1}/3)`}
                    </span>
                    <span className="inline-flex items-center gap-0.5 rounded bg-slate-950/20 px-1.5 py-0.5 font-mono text-[11px]">
                      Enter
                      <CornerDownLeft className="h-3 w-3" />
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Encouraging "Try Again" Defeat Modal (Player HP = 0) */}
      <AnimatePresence>
        {combatState.playerDefeated && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.92, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="w-full max-w-lg rounded-2xl border border-rose-400/50 bg-slate-900/95 p-5 text-center shadow-2xl"
              data-testid="boss-defeat-modal"
            >
              <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300">
                <ShieldAlert className="h-6 w-6" />
              </div>

              <h2 className="font-khmer text-xl font-bold text-rose-200 leading-normal">
                កុំបោះបង់! ព្យាយាមម្តងទៀត!
              </h2>
              <p className="text-xs text-slate-300">
                {bossArt.name} landed a heavy hit — focus on these keys & clusters to strike back faster:
              </p>

              {/* Highlighted Slow / Mistyped Khmer Keys & Clusters */}
              <div
                className="mt-3 flex flex-wrap items-center justify-center gap-2"
                data-testid="boss-struggle-keys"
              >
                {struggleKeys.length > 0 ? (
                  struggleKeys.map((entry, idx) => (
                    <div
                      key={`${entry.glyph}-${idx}`}
                      className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-slate-950/90 px-3 py-1.5"
                    >
                      <span className="font-khmer text-lg font-bold text-amber-200 leading-normal">
                        {entry.glyph}
                      </span>
                      <div className="text-left leading-tight">
                        <div className="font-mono text-[11px] font-semibold text-slate-200">
                          {entry.keyHint}
                        </div>
                        <div className="text-[10px] text-rose-300">
                          {entry.mistakes > 0
                            ? `${entry.mistakes} typo${entry.mistakes > 1 ? 's' : ''}`
                            : `${(entry.avgMs / 1000).toFixed(1)}s`}
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <span className="text-xs text-slate-400">
                    Keep a steady rhythm to interrupt the Boss Attack Charge!
                  </span>
                )}
              </div>

              <div className="mt-4 flex items-center justify-center">
                <button
                  type="button"
                  onClick={onRetry}
                  data-testid="boss-try-again-button"
                  className="flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Try Again</span>
                  <span className="inline-flex items-center gap-0.5 rounded bg-slate-950/20 px-1.5 py-0.5 font-mono text-[11px]">
                    Enter
                    <CornerDownLeft className="h-3 w-3" />
                  </span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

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
import { heroSprites } from '../assets/assetManifest';
import { getWorldBossArt } from '../data/bosses';
import { soundEffects } from '../engine/soundEffects';
import { drawWorldBackdrop } from './backdropRenderer';
import { getCachedSprite, preloadWorldAssets } from './spriteLoader';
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
    preloadWorldAssets(snapshot.worldId);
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
    const groundY = height * 0.87;

    ctx.save();
    if (this.screenShake > 0.02) {
      const mag = this.screenShake * 9;
      ctx.translate(
        Math.sin(this.time * 58) * mag,
        Math.cos(this.time * 49) * mag * 0.6,
      );
    }

    // 1. World-themed Illustrated Angkor Courtyard Backdrop (bottom-anchored cover-fit)
    const hasIllustratedBackdrop = drawWorldBackdrop(
      ctx,
      width,
      height,
      theme,
      40,
      this.time,
      0.74,
    );

    // Only draw fallback solid floor & lanterns if the illustrated World jpeg is still decoding
    if (!hasIllustratedBackdrop) {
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

      const floorGrad = ctx.createLinearGradient(0, groundY - 22, 0, height);
      floorGrad.addColorStop(0, theme.groundTop);
      floorGrad.addColorStop(1, theme.groundBottom);
      ctx.fillStyle = floorGrad;
      ctx.fillRect(-14, groundY - 22, width + 28, height - groundY + 36);

      ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.fillRect(-14, groundY - 22, width + 28, 3);
    }

    // 2. Left Side: Illustrated Angkor Hero (with Dash-and-Slash lunge)
    const baseHeroX = width * 0.25;
    const baseBossX = width * 0.75;
    const dashCurve = Math.sin(this.heroDashT * Math.PI);
    const heroX = baseHeroX + dashCurve * (baseBossX - baseHeroX - 155);
    const heroHeight = Math.min(206, Math.max(132, height * 0.63));
    const bossHeight = Math.min(234, Math.max(152, height * 0.72));

    this.drawAngkorHero(
      ctx,
      heroX,
      groundY,
      heroHeight,
      this.swordCharge,
      dashCurve > 0.15,
    );

    // 3. Right Side: Illustrated World Guardian Boss (with Lunge & Hit Flash)
    const bossLungeCurve = Math.sin(this.bossLungeT * Math.PI);
    const bossX = baseBossX - bossLungeCurve * (baseBossX - baseHeroX - 165);
    this.drawWorldBoss(
      ctx,
      bossX,
      groundY,
      bossHeight,
      snapshot.worldId,
      bossArt.image,
      bossArt.accent,
      bossArt.glow,
      this.bossHitFlash,
      this.bossKnockedOut,
      bossLungeCurve > 0.15,
    );

    // 4. Sweeping Golden Clash Beam & Crescent Slash Arc on Hit
    if (this.slashArcAlpha > 0.03) {
      ctx.save();
      ctx.globalAlpha = this.slashArcAlpha;

      // Golden sword energy rays bursting between Hero and Boss
      const clashX = baseBossX - bossHeight * 0.26;
      const clashY = groundY - bossHeight * 0.45;
      const burstGrad = ctx.createRadialGradient(clashX, clashY, 4, clashX, clashY, 85);
      burstGrad.addColorStop(0, '#ffffff');
      burstGrad.addColorStop(0.35, 'rgba(253, 224, 71, 0.85)');
      burstGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = burstGrad;
      ctx.beginPath();
      ctx.arc(clashX, clashY, 85, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = this.critMultiplier >= 2 ? '#f59e0b' : '#fef08a';
      ctx.lineWidth = this.critMultiplier > 1 ? 10 : 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(clashX, clashY, 64, -Math.PI * 0.72, Math.PI * 0.28);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Reference-Style Floating HERO HP Bar (directly above Hero)
    const heroBarX = Math.max(26, baseHeroX - 88);
    const heroBarY = Math.max(46, groundY - heroHeight - 16);
    this.drawHeroBars(
      ctx,
      heroBarX,
      heroBarY,
      this.playerHp,
      PLAYER_MAX_HP,
      snapshot.combo,
      this.critMultiplier,
    );

    // 6. Reference-Style Floating BOSS HP Bar + Attack Charge Bar (directly above Boss)
    const bossBarX = Math.min(width - 230, baseBossX - 102);
    const bossBarY = Math.max(42, groundY - bossHeight - 14);
    this.drawBossBars(
      ctx,
      bossBarX,
      bossBarY,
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
    spriteSize: number,
    swordCharge: number,
    isSlashing: boolean,
  ) {
    const heroImg = getCachedSprite(heroSprites.angkorHero);

    ctx.save();
    ctx.translate(x, groundY);

    // Soft elliptical ground contact shadow on sandstone tiles
    ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 2, spriteSize * 0.28, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    if (heroImg) {
      const breathe = Math.sin(this.time * 3.1);
      const scaleY = 1 + breathe * 0.022;
      const scaleX = 1 - breathe * 0.012;
      ctx.scale(scaleX, scaleY);
      if (isSlashing) {
        ctx.rotate(0.11);
      }

      // Golden sword charge radiance behind blade tip (upper-right of hero sprite)
      const bladeX = spriteSize * 0.28;
      const bladeY = -spriteSize * 0.56;
      const auraR = 26 + swordCharge * 38;
      const aura = ctx.createRadialGradient(bladeX, bladeY, 4, bladeX, bladeY, auraR);
      aura.addColorStop(
        0,
        `rgba(254, 240, 138, ${(0.28 + swordCharge * 0.55).toFixed(2)})`,
      );
      aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(bladeX, bladeY, auraR, 0, Math.PI * 2);
      ctx.fill();

      ctx.drawImage(
        heroImg,
        -spriteSize * 0.5,
        -spriteSize * 0.94,
        spriteSize,
        spriteSize,
      );
      ctx.restore();
      return;
    }

    // Storybook 2D vector fallback while angkor-hero.png decodes
    const bob = Math.sin(this.time * 3.2) * 2.5;
    ctx.translate(0, bob);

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

    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-8, -28);
    ctx.lineTo(-14, -4);
    ctx.moveTo(8, -28);
    ctx.lineTo(15, -4);
    ctx.stroke();

    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-16, -60, 32, 34, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-16, -34, 32, 6);

    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -73, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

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

    ctx.fillStyle = '#b45309';
    ctx.fillRect(-4, -3, 12, 6);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(6, -11, 5, 22);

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
    spriteSize: number,
    worldId: number,
    bossImageUrl: string,
    accent: string,
    glow: string,
    hitFlash: number,
    knockedOut: boolean,
    isLunging: boolean,
  ) {
    const bossImg = getCachedSprite(bossImageUrl);

    ctx.save();
    ctx.translate(x, groundY);

    // Subtle ground contact shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 3, spriteSize * 0.3, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle world aura behind Boss
    const aura = ctx.createRadialGradient(
      0,
      -spriteSize * 0.45,
      14,
      0,
      -spriteSize * 0.45,
      spriteSize * 0.56,
    );
    aura.addColorStop(0, glow);
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -spriteSize * 0.45, spriteSize * 0.56, 0, Math.PI * 2);
    ctx.fill();

    if (knockedOut) {
      ctx.globalAlpha = 0.45;
      ctx.rotate(0.22);
    } else if (isLunging) {
      ctx.rotate(-0.1);
    }

    if (bossImg) {
      const breathe = Math.sin(this.time * 2.3 + 1.1);
      ctx.scale(1 - breathe * 0.014, 1 + breathe * 0.025);

      if (hitFlash > 0.15) {
        ctx.filter = `brightness(${(1 + hitFlash * 2.2).toFixed(2)}) saturate(${(1 - hitFlash * 0.7).toFixed(2)})`;
      }

      ctx.drawImage(
        bossImg,
        -spriteSize * 0.52,
        -spriteSize * 0.93,
        spriteSize,
        spriteSize,
      );
      ctx.filter = 'none';
      ctx.restore();
      return;
    }

    // Stylized 2D Guardian vector fallback for Worlds whose boss PNGs are still placeholders
    const bob = Math.sin(this.time * 2.4 + 1) * 3.5;
    ctx.translate(0, bob);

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
      ctx.fillStyle = pal.trim;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.ellipse(i * 15, -102 + Math.abs(i) * 6, 8, 16, i * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = fillMain;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-30, -34, 22, 34, 7);
    ctx.roundRect(8, -34, 22, 34, 7);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(-38, -88, 76, 58, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, -76);
    ctx.lineTo(14, -60);
    ctx.lineTo(0, -44);
    ctx.lineTo(-14, -60);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = fillMain;
    ctx.beginPath();
    ctx.roundRect(-24, -114, 48, 32, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.trim;
    ctx.beginPath();
    ctx.moveTo(-22, -114);
    ctx.lineTo(-12, -128);
    ctx.lineTo(0, -138);
    ctx.lineTo(12, -128);
    ctx.lineTo(22, -114);
    ctx.closePath();
    ctx.fill();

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
    const barW = 156;
    const barH = 18;
    const hpRatio = maxHp > 0 ? clampHp(hp, maxHp) / maxHp : 0;

    ctx.save();

    // Bold outlined "HERO" label above bar (matching reference mockup)
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.lineWidth = 3.5;
    ctx.strokeText('HERO', x + 22, y - 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('HERO', x + 22, y - 5);

    // Crisp pill-shaped HP bar track
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x + 12, y, barW, barH, 9);
    ctx.fill();
    ctx.stroke();

    // Bright green HP fill
    if (hpRatio > 0) {
      const fillGrad = ctx.createLinearGradient(x + 12, y, x + 12, y + barH);
      fillGrad.addColorStop(0, hpRatio <= 0.25 ? '#fb7185' : '#4ade80');
      fillGrad.addColorStop(1, hpRatio <= 0.25 ? '#e11d48' : '#16a34a');
      ctx.fillStyle = fillGrad;
      ctx.beginPath();
      ctx.roundRect(x + 14, y + 2, Math.max(10, (barW - 4) * hpRatio), barH - 4, 7);
      ctx.fill();
    }

    // Centered HP readout inside bar ("100 / 100")
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 2.5;
    const hpText = `${hp} / ${maxHp}`;
    ctx.strokeText(hpText, x + 12 + barW * 0.5, y + barH * 0.5 + 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(hpText, x + 12 + barW * 0.5, y + barH * 0.5 + 0.5);
    ctx.textBaseline = 'alphabetic';

    // Crimson Heart Icon overlapping left edge of bar
    const hx = x + 12;
    const hy = y + barH * 0.5;
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 10);
    ctx.bezierCurveTo(hx - 15, hy + 1, hx - 13, hy - 12, hx, hy - 4);
    ctx.bezierCurveTo(hx + 13, hy - 12, hx + 15, hy + 1, hx, hy + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Compact Crit Tier Pill underneath when 5+ streak active
    if (critMultiplier > 1) {
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.lineWidth = 3;
      const critLabel =
        critMultiplier === 2
          ? `⚡ ${combo}x SUPER CRIT (2x)`
          : `🔥 ${combo}x CRIT (1.5x)`;
      ctx.strokeText(critLabel, x + 12 + barW * 0.5, y + barH + 14);
      ctx.fillStyle = critMultiplier === 2 ? '#fbbf24' : '#fde047';
      ctx.fillText(critLabel, x + 12 + barW * 0.5, y + barH + 14);
    }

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
    const barW = 194;
    const barH = 19;
    const hpRatio = bossMaxHp > 0 ? clampHp(bossHp, bossMaxHp) / bossMaxHp : 0;
    const chargeRatio = Math.max(0, Math.min(1, attackCharge));
    const displayName = bossName.replace(/^Temple\s+/i, '').toUpperCase();

    ctx.save();

    // Bold outlined Boss Name above bar (matching "STONE GUARDIAN")
    ctx.font = '800 11.5px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.lineWidth = 3.5;
    ctx.strokeText(displayName, x + 24, y - 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(displayName, x + 24, y - 5);

    // Crisp pill-shaped Boss HP bar track
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x + 12, y, barW, barH, 9.5);
    ctx.fill();
    ctx.stroke();

    // Vibrant Crimson Red Boss HP Fill
    if (hpRatio > 0) {
      const hpGrad = ctx.createLinearGradient(x + 12, y, x + 12, y + barH);
      hpGrad.addColorStop(0, '#f87171');
      hpGrad.addColorStop(0.5, '#ef4444');
      hpGrad.addColorStop(1, '#b91c1c');
      ctx.fillStyle = hpGrad;
      ctx.beginPath();
      ctx.roundRect(x + 14, y + 2, Math.max(10, (barW - 4) * hpRatio), barH - 4, 7.5);
      ctx.fill();
    }

    // Centered HP readout inside bar ("1,240 / 2,000")
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.lineWidth = 2.5;
    const bossText = `${bossHp.toLocaleString()} / ${bossMaxHp.toLocaleString()}`;
    ctx.strokeText(bossText, x + 12 + barW * 0.5, y + barH * 0.5 + 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(bossText, x + 12 + barW * 0.5, y + barH * 0.5 + 0.5);
    ctx.textBaseline = 'alphabetic';

    // Guardian Skull Badge overlapping left edge of Boss HP Bar
    const sx = x + 12;
    const sy = y + barH * 0.5;
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy - 1, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Eyes & jaw
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(sx - 4, sy - 2, 2.3, 0, Math.PI * 2);
    ctx.arc(sx + 4, sy - 2, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(sx - 4, sy + 4, 8, 2.5);

    // Compact Attack Charge Bar + 3 Typo Warning Pips underneath
    const chargeY = y + barH + 5;
    const chargeW = barW - 34;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.strokeStyle = chargeRatio > 0.75 ? '#fb7185' : 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x + 14, chargeY, chargeW, 6, 3);
    ctx.fill();
    ctx.stroke();

    if (chargeRatio > 0) {
      ctx.fillStyle = chargeRatio > 0.75 ? '#f43f5e' : '#fbbf24';
      ctx.beginPath();
      ctx.roundRect(x + 15, chargeY + 1, Math.max(4, (chargeW - 2) * chargeRatio), 4, 2);
      ctx.fill();
    }

    // 3 typo warning pips right beside Attack Charge bar
    for (let i = 0; i < TYPOS_BEFORE_BOSS_STRIKE; i++) {
      ctx.fillStyle = i < consecutiveTypos ? '#f43f5e' : 'rgba(15, 23, 42, 0.7)';
      ctx.strokeStyle = i < consecutiveTypos ? '#fecdd3' : 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x + 14 + chargeW + 10 + i * 10, chargeY + 3, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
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
      {/* Center-Top Compact Wave & Crit Battle Banner (positioned cleanly inside canvas container) */}
      {!stageComplete && !combatState.playerDefeated && (
        <div
          className="pointer-events-none absolute top-2.5 left-1/2 z-10 -translate-x-1/2"
          data-testid="boss-battle-banner"
        >
          <div className="flex items-center gap-2.5 rounded-full border border-amber-400/55 bg-[#141730]/88 px-4 py-1 shadow-lg shadow-amber-500/15 backdrop-blur-md">
            <Swords className="h-3.5 w-3.5 text-amber-300" />
            <span
              className="text-[11px] font-extrabold tracking-widest text-amber-200 uppercase"
              data-testid="boss-wave-label"
            >
              WAVE {combatState.waveNumber} / 3
            </span>
            <span className="text-slate-500">·</span>
            <span className="font-khmer text-sm font-bold text-white leading-normal">
              {trimmedBanner}
            </span>
            {combatState.critMultiplier > 1 && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                <Flame className="h-3 w-3" />
                {combatState.critMultiplier}x CRIT
              </span>
            )}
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
              <div className="mx-auto mb-2 flex items-center justify-center gap-3">
                <div
                  className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/50 bg-slate-950/80 p-1 shadow-lg"
                  style={{ boxShadow: `0 0 22px ${bossArt.glow}` }}
                >
                  <img
                    src={bossArt.image}
                    alt={bossArt.name}
                    data-testid="boss-victory-portrait"
                    className="h-full w-full object-contain"
                  />
                  {isFinalWave && (
                    <span className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow">
                      <Award className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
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
              <div className="mx-auto mb-2 flex items-center justify-center">
                <div
                  className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-400/50 bg-slate-950/80 p-1 shadow-lg"
                  style={{ boxShadow: `0 0 20px ${bossArt.glow}` }}
                >
                  <img
                    src={bossArt.image}
                    alt={bossArt.name}
                    data-testid="boss-defeat-portrait"
                    className="h-full w-full object-contain"
                  />
                  <span className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full bg-rose-500 text-white shadow">
                    <ShieldAlert className="h-3.5 w-3.5" />
                  </span>
                </div>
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

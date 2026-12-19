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
import {
  truncateKhmer,
  type BossCombatHudState,
  type GameInputEvent,
  type GameSnapshot,
  type MiniGameRenderer,
  type StruggleKeySummary,
  type WorldVisualTheme,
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
  isPetal?: boolean;
  rot?: number;
  vrot?: number;
};

type ShockwaveRing = {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
  lineWidth: number;
};

type ElementalKind =
  | 'boulder-shockwave'
  | 'tidal-surge'
  | 'feather-lightning'
  | 'rune-beam'
  | 'magma-meteor'
  | 'imperial-halberd';

export type WorldBossElementalStyle = {
  worldId: number;
  kind: ElementalKind;
  primary: string;
  secondary: string;
  glow: string;
};

export const WORLD_BOSS_ELEMENTAL_STYLES: Record<number, WorldBossElementalStyle> = {
  1: {
    worldId: 1,
    kind: 'boulder-shockwave',
    primary: '#84cc16',
    secondary: '#a16207',
    glow: 'rgba(132, 204, 22, 0.55)',
  },
  2: {
    worldId: 2,
    kind: 'tidal-surge',
    primary: '#06b6d4',
    secondary: '#67e8f9',
    glow: 'rgba(6, 182, 212, 0.55)',
  },
  3: {
    worldId: 3,
    kind: 'feather-lightning',
    primary: '#a855f7',
    secondary: '#fde047',
    glow: 'rgba(168, 85, 247, 0.55)',
  },
  4: {
    worldId: 4,
    kind: 'rune-beam',
    primary: '#f59e0b',
    secondary: '#fef08a',
    glow: 'rgba(245, 158, 11, 0.55)',
  },
  5: {
    worldId: 5,
    kind: 'magma-meteor',
    primary: '#f97316',
    secondary: '#ef4444',
    glow: 'rgba(249, 115, 22, 0.6)',
  },
  6: {
    worldId: 6,
    kind: 'imperial-halberd',
    primary: '#e11d48',
    secondary: '#fbbf24',
    glow: 'rgba(225, 29, 72, 0.6)',
  },
};

export function getWorldBossElementalStyle(worldId: number): WorldBossElementalStyle {
  return WORLD_BOSS_ELEMENTAL_STYLES[worldId] ?? WORLD_BOSS_ELEMENTAL_STYLES[1];
}

type BossElementalProjectile = {
  kind: ElementalKind;
  primary: string;
  secondary: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  t: number; // 0..1
  duration: number;
  parried?: boolean;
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

const MAX_PARTICLES = 96;
const MAX_RINGS = 8;
const MAX_PROJECTILES = 6;
const MAX_POPUPS = 16;
const BOSS_SHATTER_DURATION = 0.8;
const KHMER_FONT = '"Kantumruy Pro", "Noto Sans Khmer", sans-serif';
const BOSS_TAUNTS = [
  'ហាហា! យឺតពេក!',
  'Try again! 😈',
  'ដាវខ្ញុំលឿនជាង! ⚡',
  'Almost! 🤭',
] as const;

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
  private bossRecoilX = 0;
  private screenShake = 0;
  private redFlash = 0;
  private slashArcAlpha = 0;
  private slashTier: 0 | 1 | 2 = 0; // 0=Normal, 1=Lotus Cross (5x), 2=Naga Lightning (10x+)
  private hitStopTimer = 0;
  private animeBackdropFlash = 0;
  private skillBannerTimer = 0;
  private skillBannerText = '';
  private skillBannerTier: 1 | 2 = 1;

  // Boss taunts & Hero Golden Aegis Shield Parry
  private bossTauntTimer = 0;
  private bossTauntText = '';
  private bossTauntIdx = 0;
  private bossChuckleTimer = 0;
  private parryWarningArmed = false;
  private parryCleanHits = 0;
  private parryShieldTimer = 0;

  // Boss defeat golden shatter sequence (0.8s)
  private bossDefeatTimer = 0;
  private shatterEmberAcc = 0;
  private chargeAuraAcc = 0;
  private currentWorldId = 1;

  private particles: SlashParticle[] = [];
  private rings: ShockwaveRing[] = [];
  private projectiles: BossElementalProjectile[] = [];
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
    this.bossRecoilX = 0;
    this.screenShake = 0;
    this.redFlash = 0;
    this.slashArcAlpha = 0;
    this.slashTier = 0;
    this.hitStopTimer = 0;
    this.animeBackdropFlash = 0;
    this.skillBannerTimer = 0;
    this.skillBannerText = '';
    this.bossTauntTimer = 0;
    this.bossTauntText = '';
    this.bossChuckleTimer = 0;
    this.parryWarningArmed = false;
    this.parryCleanHits = 0;
    this.parryShieldTimer = 0;
    this.bossDefeatTimer = 0;
    this.shatterEmberAcc = 0;
    this.chargeAuraAcc = 0;
    this.currentWorldId = snapshot.worldId;
    this.particles = [];
    this.rings = [];
    this.projectiles = [];
    this.popups = [];
    this.emitCombatState();
  }

  private pushCapped<T>(arr: T[], item: T, max: number) {
    if (arr.length >= max) {
      arr.shift();
    }
    arr.push(item);
  }

  private spawnSparks(
    x: number,
    y: number,
    color: string,
    count: number,
    asPetals = false,
  ) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = asPetals ? 45 + Math.random() * 110 : 85 + Math.random() * 190;
      this.pushCapped(
        this.particles,
        {
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: asPetals ? -65 - Math.random() * 110 : Math.sin(ang) * spd - 45,
          size: asPetals ? 5 + Math.random() * 4 : 3 + Math.random() * 4,
          life: 0,
          maxLife: asPetals ? 0.85 + Math.random() * 0.5 : 0.4 + Math.random() * 0.35,
          color: i % 2 === 0 ? '#fde047' : color,
          isPetal: asPetals,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 9,
        },
        MAX_PARTICLES,
      );
    }
  }

  private spawnRing(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    lineWidth = 5,
  ) {
    this.pushCapped(
      this.rings,
      { x, y, radius: 14, maxRadius, alpha: 0.95, color, lineWidth },
      MAX_RINGS,
    );
  }

  private spawnPopup(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1.0,
    vy = -62,
  ) {
    this.pushCapped(
      this.popups,
      { x, y, vy, life: 0, maxLife: 1.05, text, color, scale },
      MAX_POPUPS,
    );
  }

  private triggerBossStrike(reason: 'timer' | 'typos') {
    if (this.playerDefeated || this.bossKnockedOut) return;

    const elem = getWorldBossElementalStyle(this.currentWorldId);
    this.bossLungeT = 0;
    this.screenShake = 1;
    this.redFlash = 0.68;
    this.attackCharge = 0;
    this.consecutiveTypos = 0;
    this.parryWarningArmed = false;
    this.parryCleanHits = 0;
    this.critMultiplier = 1;
    this.playerHp = clampHp(this.playerHp - BOSS_STRIKE_DAMAGE, PLAYER_MAX_HP);

    const heroX = this.lastWidth * 0.25;
    const heroY = this.lastHeight * 0.58;
    const bossX = this.lastWidth * 0.73;
    const bossY = this.lastHeight * 0.55;

    // Launch world-specific boss elemental projectile toward Hero
    this.pushCapped(
      this.projectiles,
      {
        kind: elem.kind,
        primary: elem.primary,
        secondary: elem.secondary,
        startX: bossX - 30,
        startY: bossY,
        endX: heroX + 12,
        endY: heroY,
        t: 0,
        duration: 0.32,
      },
      MAX_PROJECTILES,
    );

    this.spawnSparks(heroX, heroY, elem.primary, 18);
    this.spawnRing(heroX, heroY, 85, elem.primary, 4);
    this.spawnPopup(
      heroX,
      heroY - 36,
      reason === 'typos' ? `-${BOSS_STRIKE_DAMAGE} (3 TYPOS!)` : `-${BOSS_STRIKE_DAMAGE} HIT!`,
      '#fda4af',
      1.05,
      -55,
    );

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
    this.currentWorldId = snapshot.worldId;

    if (event.type === 'key-hit') {
      this.battleStarted = true;
      if (this.attackCharge >= 0.5 || this.consecutiveTypos > 0) {
        this.parryWarningArmed = true;
      }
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

      // Hero Golden Aegis Shield Parry: 3 clean hits right after boss charge/warning!
      if (this.parryWarningArmed) {
        this.parryCleanHits += 1;
        if (this.parryCleanHits >= 3) {
          this.parryWarningArmed = false;
          this.parryCleanHits = 0;
          this.parryShieldTimer = 0.65;
          this.attackCharge = Math.max(0, this.attackCharge - 0.25);

          const heroX = this.lastWidth * 0.25;
          const heroY = this.lastHeight * 0.58;
          const elem = getWorldBossElementalStyle(snapshot.worldId);
          this.spawnSparks(heroX + 36, heroY - 8, '#fde047', 16);
          this.spawnSparks(heroX + 36, heroY - 8, elem.primary, 10);
          this.spawnRing(heroX + 26, heroY - 8, 92, '#fde047', 4.5);
          this.spawnPopup(heroX + 18, heroY - 58, '🛡️ PARRY!', '#fef08a', 1.18, -56);
          soundEffects.playShieldParry();
        }
      }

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
      this.parryWarningArmed = false;
      this.parryCleanHits = 0;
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

      // 3-Tier Hero Sword Skills!
      const critTier: 0 | 1 | 2 =
        critMultiplier === 2 ? 2 : critMultiplier === 1.5 ? 1 : 0;
      this.slashTier = critTier;
      this.heroDashT = 0;
      this.bossHitFlash = 1;
      this.slashArcAlpha = 1;
      soundEffects.playSwordSlash(critTier);

      const bossX = this.lastWidth * 0.74;
      const bossY = this.lastHeight * 0.56;

      if (critTier === 2) {
        // 10x+ Ultimate — Naga Lightning Slash (ដាវនាគរាជ!)
        this.hitStopTimer = 0.07; // 70ms crunchy ultimate hit-stop
        this.animeBackdropFlash = 1;
        this.screenShake = 1.15;
        this.bossRecoilX = 42;
        this.skillBannerTier = 2;
        this.skillBannerText = '⚡ ULTIMATE CRIT ×2! · ដាវនាគរាជ!';
        this.skillBannerTimer = 1.15;
        this.spawnRing(bossX, bossY, 155, '#f59e0b', 7);
        this.spawnRing(bossX, bossY, 115, '#ef4444', 4.5);
        this.spawnSparks(bossX, bossY, '#ef4444', 32);
      } else if (critTier === 1) {
        // 5x Combo Skill — Lotus Cross Slash (ភ្លៀងផ្កាឈូក)
        this.hitStopTimer = 0.045; // 45ms hit-stop
        this.screenShake = 0.65;
        this.bossRecoilX = 18;
        this.skillBannerTier = 1;
        this.skillBannerText = '🌸 ភ្លៀងផ្កាឈូក · LOTUS CROSS SLASH!';
        this.skillBannerTimer = 0.95;
        this.spawnRing(bossX, bossY, 125, '#fde047', 5.5);
        this.spawnSparks(bossX, bossY, '#f472b6', 24, true);
      } else {
        // Normal Cyan Crescent Slash
        this.screenShake = 0.25;
        this.bossRecoilX = 8;
        this.spawnSparks(bossX, bossY, '#38bdf8', 16);
      }

      const critLabel =
        critMultiplier === 2
          ? `-${damage} ULTIMATE ×2!`
          : critMultiplier === 1.5
            ? `-${damage} LOTUS CRIT 1.5x!`
            : `-${damage}`;

      this.spawnPopup(
        bossX,
        bossY - 46,
        critLabel,
        critMultiplier === 2
          ? '#fb923c'
          : critMultiplier === 1.5
            ? '#fde047'
            : '#e0f2fe',
        critMultiplier === 2 ? 1.3 : critMultiplier === 1.5 ? 1.15 : 1.0,
        -68,
      );

      if (this.bossHp <= 0) {
        this.bossKnockedOut = true;
        this.bossDefeatTimer = 0;
        this.screenShake = 1.1;
        this.spawnRing(bossX, bossY, 180, '#fde047', 7);
        this.spawnSparks(bossX, bossY, '#f472b6', 36, true);
        this.spawnSparks(bossX, bossY, '#fde047', 24);
        soundEffects.playBossShatterVictoryChord();
      }

      this.emitCombatState();
      return;
    }

    if (event.type === 'mistake') {
      this.battleStarted = true;
      this.consecutiveTypos += 1;
      this.parryWarningArmed = true;
      this.parryCleanHits = 0;
      this.critMultiplier = 1;

      if (this.consecutiveTypos >= TYPOS_BEFORE_BOSS_STRIKE) {
        this.triggerBossStrike('typos');
      } else {
        // Playful Boss Taunt Bubble + Comical Chuckle Bounce!
        this.bossTauntText = BOSS_TAUNTS[this.bossTauntIdx % BOSS_TAUNTS.length];
        this.bossTauntIdx += 1;
        this.bossTauntTimer = 1.15;
        this.bossChuckleTimer = 0.42;
        soundEffects.playBossTauntChuckle();
        this.emitCombatState();
      }
      return;
    }

    if (event.type === 'stage-complete') {
      const wasAlive = !this.bossKnockedOut;
      this.bossHp = 0;
      this.bossKnockedOut = true;
      this.attackCharge = 0;
      if (wasAlive) {
        this.bossDefeatTimer = 0;
        const bossX = this.lastWidth * 0.74;
        const bossY = this.lastHeight * 0.56;
        this.spawnRing(bossX, bossY, 175, '#fde047', 6);
        this.spawnSparks(bossX, bossY, '#f472b6', 30, true);
        soundEffects.playBossShatterVictoryChord();
      }
      this.emitCombatState();
    }
  }

  update(dt: number, width: number, height: number, snapshot: GameSnapshot): void {
    this.lastWidth = width;
    this.lastHeight = height;
    this.currentWorldId = snapshot.worldId;

    // Hit-stop freeze frame (45ms Lotus Cross / 70ms Naga Lightning)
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

    // Advance Boss Attack Charge timer while battle is active
    if (this.battleStarted && !this.playerDefeated && !this.bossKnockedOut) {
      this.attackCharge += simDt / this.chargeDuration;
      if (this.attackCharge >= 0.55) {
        this.parryWarningArmed = true;
      }
      if (this.attackCharge >= 1) {
        this.triggerBossStrike('timer');
      }

      // World-specific charging elemental aura particles around the Boss
      if (this.attackCharge > 0.38) {
        this.chargeAuraAcc += simDt * (10 + this.attackCharge * 18);
        const elem = getWorldBossElementalStyle(snapshot.worldId);
        const bx = width * 0.75;
        const by = height * 0.55;
        while (this.chargeAuraAcc >= 1) {
          this.chargeAuraAcc -= 1;
          const ang = Math.random() * Math.PI * 2;
          const rad = 58 + Math.random() * 44;
          this.pushCapped(
            this.particles,
            {
              x: bx + Math.cos(ang) * rad,
              y: by + Math.sin(ang) * rad,
              vx: -Math.cos(ang) * 75,
              vy: -Math.sin(ang) * 75 - 15,
              size: 3 + Math.random() * 3.5,
              life: 0,
              maxLife: 0.42,
              color: Math.random() < 0.5 ? elem.primary : elem.secondary,
            },
            MAX_PARTICLES,
          );
        }
      }
    }

    // Epic 0.8s Boss Defeat golden shatter embers & rising lotus petals
    if (this.bossKnockedOut) {
      this.bossDefeatTimer = Math.min(2.0, this.bossDefeatTimer + simDt);
      if (this.bossDefeatTimer < BOSS_SHATTER_DURATION + 0.3) {
        this.shatterEmberAcc += simDt * 42;
        const bx = width * 0.75;
        const by = height * 0.62;
        while (this.shatterEmberAcc >= 1) {
          this.shatterEmberAcc -= 1;
          this.pushCapped(
            this.particles,
            {
              x: bx + (Math.random() - 0.5) * 110,
              y: by + (Math.random() - 0.5) * 90,
              vx: (Math.random() - 0.5) * 55,
              vy: -90 - Math.random() * 110,
              size: 4 + Math.random() * 4.5,
              life: 0,
              maxLife: 0.8 + Math.random() * 0.4,
              color: Math.random() < 0.6 ? '#fde047' : '#f472b6',
              isPetal: true,
              rot: Math.random() * Math.PI,
              vrot: (Math.random() - 0.5) * 7,
            },
            MAX_PARTICLES,
          );
        }
      }
    }

    if (this.heroDashT < 1) {
      this.heroDashT = Math.min(1, this.heroDashT + simDt * 3.8);
    }
    if (this.bossLungeT < 1) {
      this.bossLungeT = Math.min(1, this.bossLungeT + simDt * 3.6);
    }

    this.bossHitFlash = Math.max(0, this.bossHitFlash - simDt * 4.2);
    this.bossRecoilX *= Math.max(0, 1 - simDt * 9);
    this.screenShake = Math.max(0, this.screenShake - simDt * 3.4);
    this.redFlash = Math.max(0, this.redFlash - simDt * 2.4);
    this.slashArcAlpha = Math.max(0, this.slashArcAlpha - simDt * 2.9);
    this.animeBackdropFlash = Math.max(0, this.animeBackdropFlash - simDt * 2.3);
    this.skillBannerTimer = Math.max(0, this.skillBannerTimer - simDt);
    this.bossTauntTimer = Math.max(0, this.bossTauntTimer - simDt);
    this.bossChuckleTimer = Math.max(0, this.bossChuckleTimer - simDt);
    this.parryShieldTimer = Math.max(0, this.parryShieldTimer - simDt);

    this.rings = this.rings.filter((r) => {
      r.radius += (r.maxRadius - r.radius) * Math.min(1, simDt * 9.5) + simDt * 65;
      r.alpha -= simDt * 2.4;
      return r.alpha > 0.03 && r.radius < r.maxRadius * 1.1;
    });

    this.projectiles = this.projectiles.filter((proj) => {
      proj.t += simDt / proj.duration;
      return proj.t < 1;
    });

    this.particles = this.particles.filter((p) => {
      p.x += p.vx * simDt;
      p.y += p.vy * simDt;
      if (p.isPetal) {
        p.x += Math.sin(this.time * 7 + (p.rot ?? 0)) * 28 * simDt;
        p.vy += 40 * simDt;
        p.rot = (p.rot ?? 0) + (p.vrot ?? 0) * simDt;
      } else {
        p.vy += 260 * simDt;
      }
      p.life += simDt;
      return p.life < p.maxLife;
    });

    this.popups = this.popups.filter((pop) => {
      pop.y += pop.vy * simDt;
      pop.life += simDt;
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

    // 1b. Dramatic Dark-Indigo Anime Flash & Speed-Lines during 10x+ Naga Lightning Ultimate
    if (this.animeBackdropFlash > 0.02) {
      ctx.save();
      ctx.fillStyle = `rgba(12, 14, 42, ${(this.animeBackdropFlash * 0.68).toFixed(2)})`;
      ctx.fillRect(-16, -16, width + 32, height + 32);

      // Radial anime speed lines focusing on Boss
      const focusX = width * 0.72;
      const focusY = height * 0.52;
      ctx.globalAlpha = this.animeBackdropFlash * 0.55;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 16; i++) {
        const ang = (Math.PI * 2 * i) / 16 + this.time * 0.8;
        ctx.beginPath();
        ctx.moveTo(focusX + Math.cos(ang) * 95, focusY + Math.sin(ang) * 95);
        ctx.lineTo(focusX + Math.cos(ang) * 420, focusY + Math.sin(ang) * 420);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Left Side: Illustrated Angkor Hero (with Dash-and-Slash lunge & Victory Sword Raise)
    const baseHeroX = width * 0.25;
    const baseBossX = width * 0.75;
    const dashCurve = Math.sin(this.heroDashT * Math.PI);
    const heroX = baseHeroX + dashCurve * (baseBossX - baseHeroX - 155);
    const heroHeight = Math.min(206, Math.max(132, height * 0.63));
    const bossHeight = Math.min(234, Math.max(152, height * 0.72));

    // Victory golden light pillar behind hero when boss is defeated
    if (this.bossKnockedOut) {
      ctx.save();
      const pillarGrad = ctx.createLinearGradient(heroX, 0, heroX, groundY);
      pillarGrad.addColorStop(0, 'rgba(253, 224, 71, 0)');
      pillarGrad.addColorStop(0.5, 'rgba(253, 224, 71, 0.25)');
      pillarGrad.addColorStop(1, 'rgba(253, 224, 71, 0.45)');
      ctx.fillStyle = pillarGrad;
      ctx.fillRect(heroX - 46, 0, 92, groundY);
      ctx.restore();
    }

    this.drawAngkorHero(
      ctx,
      heroX,
      groundY,
      heroHeight,
      this.swordCharge,
      dashCurve > 0.15,
      this.bossKnockedOut,
    );

    // Hero Golden Aegis Shield Parry Dome (🛡️ PARRY!)
    if (this.parryShieldTimer > 0) {
      const pAlpha = Math.min(1, this.parryShieldTimer / 0.25);
      const sx = heroX + 24;
      const sy = groundY - heroHeight * 0.48;
      const r = heroHeight * 0.44 + (0.65 - this.parryShieldTimer) * 18;
      ctx.save();
      ctx.globalAlpha = pAlpha;
      const shieldGrad = ctx.createRadialGradient(sx, sy, r * 0.3, sx, sy, r);
      shieldGrad.addColorStop(0, 'rgba(254, 240, 138, 0.12)');
      shieldGrad.addColorStop(0.75, 'rgba(251, 191, 36, 0.45)');
      shieldGrad.addColorStop(1, 'rgba(255, 255, 255, 0.9)');
      ctx.fillStyle = shieldGrad;
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sx, sy, r, -Math.PI * 0.65, Math.PI * 0.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Right Side: Illustrated World Guardian Boss (with Lunge, Recoil, Chuckle Bounce & 0.8s Golden Shatter)
    const bossLungeCurve = Math.sin(this.bossLungeT * Math.PI);
    const chuckleY =
      this.bossChuckleTimer > 0
        ? -Math.abs(Math.sin(this.bossChuckleTimer * 28)) * 12
        : 0;
    const shatterProgress = this.bossKnockedOut
      ? Math.min(1, this.bossDefeatTimer / BOSS_SHATTER_DURATION)
      : 0;
    const shatterShakeX =
      this.bossKnockedOut && shatterProgress < 1
        ? Math.sin(this.time * 75) * 11 * (1 - shatterProgress * 0.4)
        : 0;
    const bossX =
      baseBossX -
      bossLungeCurve * (baseBossX - baseHeroX - 165) +
      this.bossRecoilX +
      shatterShakeX;

    this.drawWorldBoss(
      ctx,
      bossX,
      groundY + chuckleY,
      bossHeight,
      snapshot.worldId,
      bossArt.image,
      bossArt.accent,
      bossArt.glow,
      this.bossKnockedOut && shatterProgress < 1 ? 1 : this.bossHitFlash,
      this.bossKnockedOut,
      bossLungeCurve > 0.15,
      shatterProgress,
    );

    // Playful Boss Taunt Speech Bubble on Mistake
    if (this.bossTauntTimer > 0 && !this.bossKnockedOut) {
      const tAlpha = Math.min(1, this.bossTauntTimer * 2.5);
      this.drawTauntBubble(
        ctx,
        bossX - bossHeight * 0.28,
        groundY - bossHeight * 0.86 + chuckleY,
        this.bossTauntText,
        tAlpha,
      );
    }

    // 3b. World-Specific Boss Elemental Projectiles
    for (const proj of this.projectiles) {
      this.drawElementalProjectile(ctx, proj);
    }

    // 4. 3-Tier Anime Sword Slash VFX (Normal Cyan / 5x Lotus Cross / 10x+ Naga Lightning)
    if (this.slashArcAlpha > 0.03) {
      this.drawSlashVfx(
        ctx,
        baseBossX - bossHeight * 0.22,
        groundY - bossHeight * 0.46,
        this.slashTier,
        this.slashArcAlpha,
      );
    }

    // 4b. Expanding Shockwave Rings
    for (const r of this.rings) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.alpha);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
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

    // 7. Sparks, Rising Lotus Petals & Floating Damage Numbers
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.isPetal) {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot ?? 0);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.15, p.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // 7b. Bold Combo Skill / Ultimate Banner (Lotus Cross Slash / Naga Lightning Ultimate!)
    if (this.skillBannerTimer > 0) {
      const alpha = Math.min(1, this.skillBannerTimer * 2.4);
      const scale = 1 + Math.sin(this.time * 14) * 0.04;
      ctx.save();
      ctx.translate(width * 0.5, height * 0.24);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${this.skillBannerTier === 2 ? 17 : 14}px ${KHMER_FONT}`;
      const pillW = Math.ceil(ctx.measureText(this.skillBannerText).width) + 34;
      const grad = ctx.createLinearGradient(-pillW / 2, 0, pillW / 2, 0);
      if (this.skillBannerTier === 2) {
        grad.addColorStop(0, '#991b1b');
        grad.addColorStop(0.5, '#f59e0b');
        grad.addColorStop(1, '#dc2626');
      } else {
        grad.addColorStop(0, '#be185d');
        grad.addColorStop(0.5, '#eab308');
        grad.addColorStop(1, '#db2777');
      }
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-pillW / 2, -16, pillW, 32, 999);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.skillBannerText, 0, 1);
      ctx.restore();
    }

    for (const pop of this.popups) {
      const alpha = Math.max(0, 1 - pop.life / pop.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(18 * pop.scale)}px ${KHMER_FONT}`;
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

  private drawSlashVfx(
    ctx: CanvasRenderingContext2D,
    clashX: number,
    clashY: number,
    tier: 0 | 1 | 2,
    alpha: number,
  ) {
    ctx.save();
    ctx.globalAlpha = alpha;

    if (tier === 0) {
      // Normal Slash: glowing cyan crescent slash arc
      const burstGrad = ctx.createRadialGradient(clashX, clashY, 4, clashX, clashY, 72);
      burstGrad.addColorStop(0, '#ffffff');
      burstGrad.addColorStop(0.4, 'rgba(56, 189, 248, 0.85)');
      burstGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = burstGrad;
      ctx.beginPath();
      ctx.arc(clashX, clashY, 72, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(clashX, clashY, 62, -Math.PI * 0.72, Math.PI * 0.28);
      ctx.stroke();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(clashX, clashY, 62, -Math.PI * 0.65, Math.PI * 0.2);
      ctx.stroke();
    } else if (tier === 1) {
      // 5x Combo Skill: Lotus Cross Slash (golden twin X-slash!)
      const burstGrad = ctx.createRadialGradient(clashX, clashY, 6, clashX, clashY, 102);
      burstGrad.addColorStop(0, '#ffffff');
      burstGrad.addColorStop(0.35, 'rgba(253, 224, 71, 0.9)');
      burstGrad.addColorStop(0.7, 'rgba(244, 114, 182, 0.45)');
      burstGrad.addColorStop(1, 'rgba(244, 114, 182, 0)');
      ctx.fillStyle = burstGrad;
      ctx.beginPath();
      ctx.arc(clashX, clashY, 102, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineCap = 'round';
      for (const diag of [-1, 1]) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(clashX - 78, clashY - 64 * diag);
        ctx.quadraticCurveTo(clashX, clashY - 12 * diag, clashX + 78, clashY + 64 * diag);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(clashX - 66, clashY - 54 * diag);
        ctx.quadraticCurveTo(clashX, clashY - 10 * diag, clashX + 66, clashY + 54 * diag);
        ctx.stroke();
      }
    } else {
      // 10x+ Ultimate: Naga Lightning Slash (massive golden-crimson dragon/lightning wave!)
      const burstGrad = ctx.createRadialGradient(clashX, clashY, 10, clashX, clashY, 140);
      burstGrad.addColorStop(0, '#ffffff');
      burstGrad.addColorStop(0.35, 'rgba(251, 191, 36, 0.95)');
      burstGrad.addColorStop(0.68, 'rgba(225, 29, 72, 0.65)');
      burstGrad.addColorStop(1, 'rgba(225, 29, 72, 0)');
      ctx.fillStyle = burstGrad;
      ctx.beginPath();
      ctx.arc(clashX, clashY, 140, 0, Math.PI * 2);
      ctx.fill();

      // Massive sweeping dragon wave arc
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(clashX - 10, clashY, 96, -Math.PI * 0.82, Math.PI * 0.36);
      ctx.stroke();

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(clashX - 10, clashY, 96, -Math.PI * 0.78, Math.PI * 0.32);
      ctx.stroke();

      // Jagged golden-white lightning bolts crackling across Boss
      for (const offsetY of [-38, 12]) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(clashX - 120, clashY + offsetY);
        ctx.lineTo(clashX - 52, clashY + offsetY - 22);
        ctx.lineTo(clashX - 12, clashY + offsetY + 18);
        ctx.lineTo(clashX + 44, clashY + offsetY - 16);
        ctx.lineTo(clashX + 105, clashY + offsetY + 6);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawElementalProjectile(
    ctx: CanvasRenderingContext2D,
    proj: BossElementalProjectile,
  ) {
    const x = proj.startX + (proj.endX - proj.startX) * proj.t;
    const y =
      proj.startY +
      (proj.endY - proj.startY) * proj.t -
      Math.sin(proj.t * Math.PI) * (proj.kind === 'magma-meteor' ? 42 : 16);

    ctx.save();
    ctx.translate(x, y);

    if (proj.kind === 'boulder-shockwave') {
      ctx.rotate(this.time * 14);
      ctx.fillStyle = proj.secondary;
      ctx.strokeStyle = proj.primary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (proj.kind === 'tidal-surge') {
      ctx.fillStyle = proj.primary;
      ctx.strokeStyle = proj.secondary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 26, Math.PI * 0.55, Math.PI * 1.45);
      ctx.quadraticCurveTo(18, 0, 0, 26);
      ctx.fill();
      ctx.stroke();
    } else if (proj.kind === 'feather-lightning') {
      ctx.strokeStyle = proj.secondary;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(32, -8);
      ctx.lineTo(8, 10);
      ctx.lineTo(-10, -8);
      ctx.lineTo(-34, 6);
      ctx.stroke();
      ctx.fillStyle = proj.primary;
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 6, -0.25, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.kind === 'rune-beam') {
      ctx.fillStyle = proj.primary;
      ctx.strokeStyle = proj.secondary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-36, -8, 72, 16, 8);
      ctx.fill();
      ctx.stroke();
    } else if (proj.kind === 'magma-meteor') {
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 24);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.5, proj.primary);
      grad.addColorStop(1, proj.secondary);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // World 6 Imperial Halberd Wave
      ctx.strokeStyle = proj.primary;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(14, 0, 34, Math.PI * 0.65, Math.PI * 1.35);
      ctx.stroke();
      ctx.strokeStyle = proj.secondary;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(14, 0, 34, Math.PI * 0.68, Math.PI * 1.32);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawTauntBubble(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    alpha: number,
  ) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.font = `700 13px ${KHMER_FONT}`;
    const w = Math.ceil(ctx.measureText(text).width) + 24;
    const h = 28;

    ctx.fillStyle = '#fef2f2';
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 11);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(8, h / 2 - 1);
    ctx.lineTo(18, h / 2 + 8);
    ctx.lineTo(18, h / 2 - 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#7f1d1d';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  }

  private drawAngkorHero(
    ctx: CanvasRenderingContext2D,
    x: number,
    groundY: number,
    spriteSize: number,
    swordCharge: number,
    isSlashing: boolean,
    isVictorious = false,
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
      const victoryHop = isVictorious ? Math.abs(Math.sin(this.time * 6)) * 12 : 0;
      const scaleY = 1 + breathe * 0.022;
      const scaleX = 1 - breathe * 0.012;
      ctx.translate(0, -victoryHop);
      ctx.scale(scaleX, scaleY);
      if (isSlashing) {
        ctx.rotate(0.11);
      } else if (isVictorious) {
        ctx.rotate(-0.06);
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
    shatterProgress = 0,
  ) {
    if (knockedOut && shatterProgress >= 1) {
      return; // Dissolved into golden embers & lotus petals!
    }
    const bossImg = getCachedSprite(bossImageUrl);

    ctx.save();
    ctx.translate(x, groundY);

    // Soft ground contact shadow
    ctx.fillStyle = `rgba(15, 23, 42, ${(0.38 * (1 - shatterProgress)).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(0, 3, spriteSize * 0.3, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // World-specific elemental aura behind Boss (intensifies as attackCharge builds)
    const elem = getWorldBossElementalStyle(worldId);
    const aura = ctx.createRadialGradient(
      0,
      -spriteSize * 0.45,
      14,
      0,
      -spriteSize * 0.45,
      spriteSize * (0.56 + this.attackCharge * 0.14),
    );
    aura.addColorStop(0, this.attackCharge > 0.45 ? elem.glow : glow);
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -spriteSize * 0.45, spriteSize * (0.56 + this.attackCharge * 0.14), 0, Math.PI * 2);
    ctx.fill();

    if (knockedOut) {
      ctx.globalAlpha = Math.max(0, 1 - shatterProgress);
      ctx.rotate(0.18 * shatterProgress);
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
  const trimmedBanner = truncateKhmer(activeBannerText, 20);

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
            transition={{ delay: 0.72, duration: 0.24 }}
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

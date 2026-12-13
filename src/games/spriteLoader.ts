import { getWorldBackdropUrl, heroSprites } from '../assets/assetManifest';
import { getWorldBossArt } from '../data/bosses';

type SpriteEntry = {
  img: HTMLImageElement;
  status: 'loading' | 'ready' | 'error';
};

const MIN_REAL_SPRITE_PX = 16;
const spriteCache = new Map<string, SpriteEntry>();

/**
 * Checks whether a loaded image is a real illustrated asset (not a 1x1 placeholder stub).
 */
export function isRenderableSprite(
  img: Pick<HTMLImageElement, 'complete' | 'naturalWidth' | 'naturalHeight'> | null | undefined,
): boolean {
  if (!img) return false;
  return (
    Boolean(img.complete) &&
    img.naturalWidth > MIN_REAL_SPRITE_PX &&
    img.naturalHeight > MIN_REAL_SPRITE_PX
  );
}

/**
 * Loads and caches an image asynchronously. Returns the HTMLImageElement once decoded
 * and verified to be larger than a placeholder (> 16x16), or null while loading / on fallback.
 */
export function getCachedSprite(src: string | null | undefined): HTMLImageElement | null {
  if (!src || typeof Image === 'undefined') return null;

  let entry = spriteCache.get(src);
  if (!entry) {
    const img = new Image();
    entry = { img, status: 'loading' };
    spriteCache.set(src, entry);

    img.onload = () => {
      if (entry) {
        entry.status = isRenderableSprite(img) ? 'ready' : 'error';
      }
    };
    img.onerror = () => {
      if (entry) {
        entry.status = 'error';
      }
    };
    img.src = src;

    // Handle images already decoded synchronously from browser cache
    if (img.complete && isRenderableSprite(img)) {
      entry.status = 'ready';
    }
  }

  if (entry.status === 'ready' && isRenderableSprite(entry.img)) {
    return entry.img;
  }
  return null;
}

let idlePreloadScheduled = false;

/**
 * Lazily preloads remaining Worlds (outside the active World) during browser idle time
 * so initial page load and typing input stay snappy.
 */
export function scheduleIdlePreloadRemainingWorlds(activeWorldId: number): void {
  if (idlePreloadScheduled || typeof window === 'undefined') return;
  idlePreloadScheduled = true;

  const remainingWorldIds = [1, 2, 3, 4, 5, 6].filter((id) => id !== activeWorldId);
  let idx = 0;

  const loadNext = () => {
    if (idx >= remainingWorldIds.length) return;
    const wid = remainingWorldIds[idx++];
    getCachedSprite(getWorldBackdropUrl(wid));
    getCachedSprite(getWorldBossArt(wid).image);

    if (idx < remainingWorldIds.length) {
      scheduleIdle(loadNext);
    }
  };

  const scheduleIdle = (cb: () => void) => {
    const win = window as Window & {
      requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(cb, { timeout: 2500 });
    } else {
      window.setTimeout(cb, 1200);
    }
  };

  scheduleIdle(loadNext);
}

/**
 * Proactively preloads ONLY the active World's backdrop, Hero sprite, and active Boss sprite
 * immediately, then schedules remaining Worlds lazily during idle time.
 */
export function preloadWorldAssets(worldId: number): void {
  getCachedSprite(heroSprites.angkorHero);
  getCachedSprite(getWorldBackdropUrl(worldId));
  getCachedSprite(getWorldBossArt(worldId).image);
  scheduleIdlePreloadRemainingWorlds(worldId);
}

export type CoverBottomRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/**
 * Computes cover-fit scaling anchored strictly to the bottom edge so the sandstone
 * courtyard floor aligns cleanly beneath the Hero and Boss across 1280x720, 1440x900, and 1920x1080.
 */
export function computeCoverBottomRect(
  imgWidth: number,
  imgHeight: number,
  canvasWidth: number,
  canvasHeight: number,
  parallaxX = 0,
): CoverBottomRect {
  const safeImgW = Math.max(1, imgWidth);
  const safeImgH = Math.max(1, imgHeight);
  const scale = Math.max(canvasWidth / safeImgW, canvasHeight / safeImgH);
  const width = safeImgW * scale;
  const height = safeImgH * scale;
  const maxPan = Math.max(0, (width - canvasWidth) * 0.5);
  const clampedParallax = Math.max(-maxPan, Math.min(maxPan, parallaxX));
  const x = (canvasWidth - width) * 0.5 + clampedParallax;
  const y = canvasHeight - height;
  return { x, y, width, height };
}

/**
 * Draws an image onto the 2D canvas using bottom-anchored cover-fit scaling.
 */
export function drawCoverBottomAnchored(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  canvasWidth: number,
  canvasHeight: number,
  parallaxX = 0,
): void {
  const rect = computeCoverBottomRect(
    img.naturalWidth,
    img.naturalHeight,
    canvasWidth,
    canvasHeight,
    parallaxX,
  );
  ctx.drawImage(img, rect.x, rect.y, rect.width, rect.height);
}

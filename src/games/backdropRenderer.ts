import type { WorldVisualTheme } from './types';

function drawPrasatTower(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  scale: number,
) {
  ctx.beginPath();
  ctx.moveTo(cx - 24 * scale, baseY);
  ctx.lineTo(cx - 20 * scale, baseY - 22 * scale);
  ctx.lineTo(cx - 14 * scale, baseY - 26 * scale);
  ctx.lineTo(cx - 11 * scale, baseY - 46 * scale);
  ctx.lineTo(cx - 6 * scale, baseY - 52 * scale);
  ctx.lineTo(cx, baseY - 74 * scale);
  ctx.lineTo(cx + 6 * scale, baseY - 52 * scale);
  ctx.lineTo(cx + 11 * scale, baseY - 46 * scale);
  ctx.lineTo(cx + 14 * scale, baseY - 26 * scale);
  ctx.lineTo(cx + 20 * scale, baseY - 22 * scale);
  ctx.lineTo(cx + 24 * scale, baseY);
  ctx.closePath();
  ctx.fill();
}

/**
 * Renders a layered 2D parallax backdrop adapted to the active World (1..6).
 * Purely 2D Canvas, zero external images required, 60fps friendly.
 */
export function drawWorldBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: WorldVisualTheme,
  scrollOffset: number,
  time: number,
  horizonRatio = 0.72,
) {
  const horizonY = h * horizonRatio;

  // 1. Multi-stop World Sky Gradient
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 30);
  sky.addColorStop(0, theme.skyTop);
  sky.addColorStop(0.55, theme.skyMid);
  sky.addColorStop(1, theme.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // 2. Soft celestial sun/moon halo
  const moonX = w * 0.78;
  const moonY = h * 0.25;
  const halo = ctx.createRadialGradient(moonX, moonY, 6, moonX, moonY, 85);
  halo.addColorStop(0, theme.accentGlow);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 85, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 250, 230, 0.26)';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 18, 0, Math.PI * 2);
  ctx.fill();

  // 3. Twinkling fireflies / stars
  for (let i = 0; i < 24; i++) {
    const sx = (((i * 97.3) % 100) / 100) * w;
    const sy = (((i * 43.7) % 58) / 100) * h + Math.sin(time * 0.9 + i) * 3;
    const alpha = 0.2 + 0.35 * Math.abs(Math.sin(time * 1.1 + i * 1.7));
    ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 1 + (i % 3) * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Far Parallax Hills
  const farScroll = scrollOffset * 0.18;
  ctx.fillStyle = theme.silhouetteFar;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 40; x += 36) {
    const wx = x + farScroll;
    const y =
      horizonY -
      14 +
      Math.sin(wx * 0.0055) * 20 +
      Math.cos(wx * 0.013) * 10;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // 5. World-specific Temple / Landmark Silhouettes (mid-parallax)
  const midScroll = scrollOffset * 0.35;
  const tileW = 340;
  const startTile = Math.floor(midScroll / tileW) - 1;
  const endTile = startTile + Math.ceil(w / tileW) + 3;

  ctx.fillStyle = theme.silhouetteNear;
  for (let t = startTile; t <= endTile; t++) {
    const baseX = t * tileW - midScroll + 160;
    if (theme.landmarkType === 'royal-angkor') {
      // Classic 3-tower Angkor Wat cluster
      drawPrasatTower(ctx, baseX - 38, horizonY + 8, 0.72);
      drawPrasatTower(ctx, baseX, horizonY + 8, 1.05);
      drawPrasatTower(ctx, baseX + 38, horizonY + 8, 0.72);
    } else if (theme.landmarkType === 'volcano-spire') {
      ctx.beginPath();
      ctx.moveTo(baseX - 75, horizonY + 12);
      ctx.lineTo(baseX - 18, horizonY - 68);
      ctx.lineTo(baseX + 18, horizonY - 68);
      ctx.lineTo(baseX + 75, horizonY + 12);
      ctx.closePath();
      ctx.fill();
      // Subtle magma glow at crater rim
      ctx.fillStyle = 'rgba(251, 113, 133, 0.32)';
      ctx.fillRect(baseX - 16, horizonY - 68, 32, 4);
      ctx.fillStyle = theme.silhouetteNear;
    } else if (theme.landmarkType === 'sky-pagoda') {
      drawPrasatTower(ctx, baseX, horizonY + 4, 0.92);
      // Soft cloud band
      ctx.fillStyle = 'rgba(196, 181, 253, 0.12)';
      ctx.beginPath();
      ctx.ellipse(baseX, horizonY + 2, 62, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.silhouetteNear;
    } else {
      drawPrasatTower(ctx, baseX, horizonY + 8, 0.85);
    }
  }
}

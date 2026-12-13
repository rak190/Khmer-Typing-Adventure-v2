import world1AngkorCourtyard from './worlds/world-angkor-courtyard.jpeg';
import world2RiverRuins from './worlds/world2-river-ruins.jpeg';
import world3SkyPagoda from './worlds/world3-sky-pagoda.jpeg';
import world4GoldenLibrary from './worlds/world4-golden-library.jpeg';
import world5ShadowVolcano from './worlds/world5-shadow-volcano.jpeg';
import world6RoyalAngkor from './worlds/world6-royal-angkor.jpeg';
import angkorHeroSprite from './hero/angkor-hero.png';

export const mapImages = {
  world1: world1AngkorCourtyard,
  world2: world2RiverRuins,
  world3: world3SkyPagoda,
  world4: world4GoldenLibrary,
  world5: world5ShadowVolcano,
  world6: world6RoyalAngkor,
} as const;

export const worldBackdrops: Record<number, string> = {
  1: world1AngkorCourtyard,
  2: world2RiverRuins,
  3: world3SkyPagoda,
  4: world4GoldenLibrary,
  5: world5ShadowVolcano,
  6: world6RoyalAngkor,
};

export const heroSprites = {
  angkorHero: angkorHeroSprite,
} as const;

export function getWorldBackdropUrl(worldId: number): string {
  return worldBackdrops[worldId] ?? worldBackdrops[1];
}

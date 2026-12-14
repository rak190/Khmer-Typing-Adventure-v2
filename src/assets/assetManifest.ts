import world1AngkorCourtyard from './worlds/world-angkor-courtyard.webp';
import world2RiverRuins from './worlds/world2-river-ruins.webp';
import world3SkyPagoda from './worlds/world3-sky-pagoda.webp';
import world4GoldenLibrary from './worlds/world4-golden-library.webp';
import world5ShadowVolcano from './worlds/world5-shadow-volcano.webp';
import world6RoyalAngkor from './worlds/world6-royal-angkor.webp';
import angkorHeroSprite from './hero/angkor-hero.webp';
import remorkHeroSprite from './hero/remork-hero.webp';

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
  remorkHero: remorkHeroSprite,
} as const;

export function getWorldBackdropUrl(worldId: number): string {
  return worldBackdrops[worldId] ?? worldBackdrops[1];
}

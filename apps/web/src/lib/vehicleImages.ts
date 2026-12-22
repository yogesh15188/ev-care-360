/**
 * Studio vehicle photography (premium light-grey automotive studio set).
 * Each asset is a 1280×854 JPEG (≈80–100 KB) generated for Tata EV Care as
 * original brand imagery; served from /public/vehicles with immutable caching.
 * The customer's registered model resolves to its own photograph wherever available.
 */
const VEHICLE_IMAGES: Record<string, string> = {
  'tiago-ev': '/vehicles/tiago-ev.jpg',
  'tigor-ev': '/vehicles/tigor-ev.jpg',
  'punch-ev': '/vehicles/punch-ev.jpg',
  'nexon-ev': '/vehicles/nexon-ev.jpg',
  'curvv-ev': '/vehicles/curvv-ev.jpg',
  'harrier-ev': '/vehicles/harrier-ev.jpg',
  'sierra-ev': '/vehicles/sierra-ev.jpg',
};

export function vehicleImage(slug?: string | null): string | null {
  if (!slug) return null;
  return VEHICLE_IMAGES[slug] ?? null;
}

export const HERO_IMAGE = '/vehicles/hero-dark.jpg';
export const VEHICLE_SLUGS = Object.keys(VEHICLE_IMAGES);

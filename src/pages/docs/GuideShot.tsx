import shots from './guideShots.json';

/**
 * A screenshot of the site for the Welcome page and the tour. The files in
 * public/guide/ and the sizes and positions in guideShots.json are written by
 * scripts/mvp/guide_shots.mjs. Do not edit either by hand: run it again.
 *
 * For the WordPress plugin (`main`), which serves the site from /gist/: wrap
 * the address below in publicAsset(), as `main` does for /renderables/.
 */
export type ShotName = keyof typeof shots.pictures;

export function GuideShot({ name, alt, lazy = true }: { name: ShotName; alt: string; lazy?: boolean }) {
  const { width, height } = shots.pictures[name];
  return (
    <img
      src={`/guide/${name}.jpg`}
      width={width}
      height={height}
      alt={alt}
      loading={lazy ? 'lazy' : undefined}
      className="block h-auto w-full"
    />
  );
}

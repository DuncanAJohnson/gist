import { registerVisual } from '../registry';
import type { DrawContext, PixelVisual } from '../types';
import { loadImage } from './imageCache';
import { getManifestItem, getRenderablePath } from '../../../../lib/renderableManifest';

/**
 * Fill for a sprite name the manifest does not know (VM finding O1,
 * 2026-12-08). Neutral on purpose: it must read as "a placeholder for
 * something", never as a chosen colour that a teacher might take for meaning.
 */
const UNKNOWN_SPRITE_FILL = '#9ca3af';
const UNKNOWN_SPRITE_STROKE = '#4b5563';

function drawRenderable(drawCtx: DrawContext, visual: PixelVisual) {
  if (visual.type !== 'renderable') return;

  const { ctx, position, opacity, w2c } = drawCtx;
  const w = w2c.dimension(visual.width);
  const h = w2c.dimension(visual.height);

  // UNKNOWN NAME → draw the body as a plain filled rectangle. Before this, an
  // unknown `svg` (a guessed `"ball"`, say) got a rectangle COLLIDER from
  // ObjectRenderer and no picture at all: an invisible body that still
  // collided. The rectangle is the collider's own footprint, so the picture
  // and the physics agree again. ObjectRenderer reports the name on the bus.
  //
  // Decided HERE, at draw time, and not when the renderable is synthesized:
  // synthesis and the expansion seam can run before the manifest has loaded
  // (invariant #8's race), so a check there would grey out every sprite on
  // first render. Drawing happens inside BaseSimulation's manifest gate. If the
  // manifest failed to load, every sprite draws this way, which is honest.
  // No mirror: a centred rectangle is its own reflection.
  if (!getManifestItem(visual.name)) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(position.x, position.y);
    ctx.rotate(position.angle);
    ctx.fillStyle = UNKNOWN_SPRITE_FILL;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = UNKNOWN_SPRITE_STROKE;
    ctx.lineWidth = 1;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
    return;
  }

  const img = loadImage(getRenderablePath(visual.name));
  if (!img.complete || img.naturalWidth === 0) return;

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(position.x, position.y);
  ctx.rotate(position.angle);
  // Mirror in the BODY frame — after the rotate, inside the save/restore. A
  // screen-space mirror would shear the sprite off any inclined surface; this
  // maps the body's own contact edge to itself, so a seated body stays flush.
  if (visual.flipX) ctx.scale(-1, 1);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

registerVisual('renderable', drawRenderable);

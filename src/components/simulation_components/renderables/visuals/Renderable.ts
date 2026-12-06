import { registerVisual } from '../registry';
import type { DrawContext, PixelVisual } from '../types';
import { loadImage } from './imageCache';
import { getRenderablePath } from '../../../../lib/renderableManifest';

function drawRenderable(drawCtx: DrawContext, visual: PixelVisual) {
  if (visual.type !== 'renderable') return;
  const img = loadImage(getRenderablePath(visual.name));
  if (!img.complete || img.naturalWidth === 0) return;

  const { ctx, position, opacity, w2c } = drawCtx;
  const w = w2c.dimension(visual.width);
  const h = w2c.dimension(visual.height);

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

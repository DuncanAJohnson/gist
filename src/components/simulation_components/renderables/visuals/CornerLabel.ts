import { registerVisual } from '../registry';
import type { DrawContext, PixelVisual } from '../types';

const CAPTION_FONT = '600 10px system-ui, sans-serif';
const TEXT_FONT = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
const PAD_X = 10;
const GAP = 8;
const HEIGHT = 26;
const MARGIN = 10;
const RADIUS = 6;

/**
 * One line of text in a rounded box at the top-right of the visible play area
 * (play area ∩ viewport, like the grid's axis labels, so it stays in the
 * corner when a zoomed canvas is scrolled). Drawn on the canvas, not in the
 * DOM, so its zIndex can put it under the sprites: objects move over it.
 */
function drawCornerLabel(drawCtx: DrawContext, visual: PixelVisual) {
  if (visual.type !== 'corner-label') return;
  const { ctx, position, opacity, viewport } = drawCtx;
  const { caption, text, playWidthPx, playHeightPx } = visual;
  if (playWidthPx <= 0 || playHeightPx <= 0) return;

  const right = Math.min(position.x + playWidthPx, viewport.left + viewport.width);
  const top = Math.max(position.y - playHeightPx, viewport.top);

  ctx.save();
  ctx.globalAlpha = opacity;

  ctx.font = CAPTION_FONT;
  const captionText = caption.toUpperCase();
  const captionW = ctx.measureText(captionText).width;
  ctx.font = TEXT_FONT;
  const textW = ctx.measureText(text).width;

  const w = PAD_X + captionW + GAP + textW + PAD_X;
  const x = right - MARGIN - w;
  const y = top + MARGIN;

  ctx.beginPath();
  ctx.roundRect(x, y, w, HEIGHT, RADIUS);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#d1d5db';
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = CAPTION_FONT;
  ctx.fillStyle = '#6b7280';
  ctx.fillText(captionText, x + PAD_X, y + HEIGHT / 2 + 0.5);
  ctx.font = TEXT_FONT;
  ctx.fillStyle = '#1f2937';
  ctx.fillText(text, x + PAD_X + captionW + GAP, y + HEIGHT / 2 + 0.5);

  ctx.restore();
}

registerVisual('corner-label', drawCornerLabel);

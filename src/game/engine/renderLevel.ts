import type { LevelDefinition } from "../levelData";
import type { MagnetSurfaceInfo } from "./terrainBuilder";

export interface LevelRenderOptions {
  collected: Set<string>;
  hiddenFound: Set<string>;
  brokenObstacles?: Set<string>;
  orbOverrides?: Map<string, { x: number; y: number }>;
  bounceAnimations?: Map<string, number>;
  activeCheckpointId: string | null;
  attachedSurfaceId: string | null;
  nearMagnetIds: Set<string>;
  magnetSurfaces: MagnetSurfaceInfo[];
  timeSec: number;
  fastMobile?: boolean;
}

function visibleSlice(chain: { x: number; y: number }[], toX: (x: number) => number, width: number, margin: number) {
  let lo = 0;
  let hi = chain.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (toX(chain[mid].x) <= -margin) lo = mid;
    else hi = mid - 1;
  }
  const startIdx = lo;

  lo = startIdx;
  hi = chain.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (toX(chain[mid].x) >= width + margin) hi = mid;
    else lo = mid + 1;
  }
  const endIdx = lo;
  return { startIdx, endIdx };
}

export function renderLevel(
  ctx: CanvasRenderingContext2D,
  toX: (x: number) => number,
  toY: (y: number) => number,
  width: number,
  height: number,
  level: LevelDefinition,
  opts: LevelRenderOptions
) {
  const margin = 140;

  // Updraft flight zones (visible rising wind ribbons)
  for (const zone of level.flightZones) {
    const x1 = toX(zone.startX);
    const x2 = toX(zone.endX);
    if (x2 < -margin || x1 > width + margin) continue;
    const zoneW = Math.max(40, x2 - x1);
    const visLeft = Math.max(-margin, x1);
    const visRight = Math.min(width + margin, x2);
    ctx.save();
    const updraftGrad = ctx.createLinearGradient(0, height, 0, 80);
    updraftGrad.addColorStop(0, "rgba(158, 242, 255, 0.03)");
    updraftGrad.addColorStop(0.5, "rgba(158, 242, 255, 0.12)");
    updraftGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = updraftGrad;
    ctx.fillRect(visLeft, 80, visRight - visLeft, height - 80);

    const spacing = 75;
    const count = Math.ceil(zoneW / spacing);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    for (let i = 0; i < count; i++) {
      const sx = x1 + i * spacing + 28;
      if (sx < -40 || sx > width + 40) continue;
      const cycle = ((opts.timeSec * 90 + i * 73) % 280);
      const sy = toY(640) - cycle;
      const sway = Math.sin(opts.timeSec * 3 + i) * 7;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + sway, sy - 24, sx - sway * 0.5, sy - 48);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Ground chains
  for (const chain of level.groundPolylines) {
    if (chain.length < 2) continue;
    if (toX(chain[chain.length - 1].x) < -margin || toX(chain[0].x) > width + margin) continue;
    const { startIdx, endIdx } = visibleSlice(chain, toX, width, margin);
    if (endIdx <= startIdx) continue;

    ctx.beginPath();
    ctx.moveTo(toX(chain[startIdx].x), toY(chain[startIdx].y));
    for (let i = startIdx + 1; i <= endIdx; i++) ctx.lineTo(toX(chain[i].x), toY(chain[i].y));
    ctx.lineTo(toX(chain[endIdx].x), height + 80);
    ctx.lineTo(toX(chain[startIdx].x), height + 80);
    ctx.closePath();
    if (opts.fastMobile) {
      ctx.fillStyle = level.groundBottom;
      ctx.fill();
    } else {
      const grad = ctx.createLinearGradient(0, toY(chain[0].y), 0, height);
      grad.addColorStop(0, lighten(level.groundBottom));
      grad.addColorStop(0.08, level.groundBottom);
      grad.addColorStop(1, level.groundBottom);
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // grass cap
    ctx.beginPath();
    ctx.moveTo(toX(chain[startIdx].x), toY(chain[startIdx].y));
    for (let i = startIdx + 1; i <= endIdx; i++) ctx.lineTo(toX(chain[i].x), toY(chain[i].y));
    ctx.lineWidth = 10;
    ctx.strokeStyle = level.groundTop;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
    if (!opts.fastMobile) {
      ctx.lineWidth = 4;
      ctx.strokeStyle = lighten(level.groundTop);
      ctx.stroke();
    }
  }

  // Platforms
  for (const p of level.platforms) {
    const x = toX(p.x);
    const pad = p.angle ? Math.hypot(p.w, p.h) : 0;
    if (x + p.w + pad < -margin || x - pad > width + margin) continue;
    const y = toY(p.y);
    ctx.save();
    ctx.translate(x + p.w / 2, y + p.h / 2);
    if (p.angle) ctx.rotate(p.angle);
    ctx.fillStyle = level.groundBottom;
    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.fillStyle = level.groundTop;
    ctx.fillRect(-p.w / 2, -p.h / 2 - 4, p.w, 6);
    ctx.strokeStyle = lighten(level.groundBottom);
    ctx.lineWidth = 2;
    ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.restore();
  }

  // Hazards (spike strip)
  for (const h of level.hazards) {
    const baseX = toX(h.x);
    if (baseX + h.w < -margin || baseX > width + margin) continue;
    const baseY = toY(h.y);
    ctx.fillStyle = "#3a2b22";
    ctx.fillRect(baseX, baseY, h.w, h.h);
    ctx.fillStyle = "#e4594f";
    const spikeW = 22;
    for (let sx = 0; sx < h.w; sx += spikeW) {
      ctx.beginPath();
      ctx.moveTo(baseX + sx, baseY);
      ctx.lineTo(baseX + sx + spikeW / 2, baseY - 20);
      ctx.lineTo(baseX + sx + spikeW, baseY);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Solid course obstacles
  for (const [index, obstacle] of (level.obstacles ?? []).entries()) {
    if (opts.brokenObstacles?.has(`obstacle:${index}:${obstacle.kind}`)) continue;
    const x = toX(obstacle.x);
    const pad = obstacle.angle ? Math.hypot(obstacle.w, obstacle.h) : 0;
    if (x + obstacle.w + pad < -margin || x - pad > width + margin) continue;
    const y = toY(obstacle.y);
    const hw = obstacle.w / 2;
    const hh = obstacle.h / 2;
    ctx.save();
    ctx.translate(x + hw, y + hh);
    if (obstacle.angle) ctx.rotate(obstacle.angle);
    ctx.fillStyle = obstacle.kind === "tower" ? "#5d416e" : obstacle.kind === "barrier" ? "#b35b3e" : "#8a5a36";
    ctx.strokeStyle = "#2c2550";
    ctx.lineWidth = 3;
    ctx.fillRect(-hw, -hh, obstacle.w, obstacle.h);
    ctx.strokeRect(-hw, -hh, obstacle.w, obstacle.h);

    if (obstacle.kind === "tower") {
      ctx.fillStyle = "#ffd23f";
      ctx.fillRect(-hw + obstacle.w * 0.22, -hh + obstacle.h * 0.18, obstacle.w * 0.56, 6);
      ctx.fillRect(-hw + obstacle.w * 0.22, -hh + obstacle.h * 0.52, obstacle.w * 0.56, 6);
    } else if (obstacle.kind === "barrier") {
      ctx.strokeStyle = "#ffd23f";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-hw + 5, hh - 5);
      ctx.lineTo(hw - 5, -hh + 5);
      ctx.moveTo(-hw + 5, -hh + 5);
      ctx.lineTo(hw - 5, hh - 5);
      ctx.stroke();
    } else {
      ctx.strokeStyle = "#d99b58";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-hw + 5, -hh + 5);
      ctx.lineTo(hw - 5, hh - 5);
      ctx.moveTo(hw - 5, -hh + 5);
      ctx.lineTo(-hw + 5, hh - 5);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Boost pads
  for (const pad of level.boostPads ?? []) {
    const w = pad.w ?? 120;
    const x = toX(pad.x);
    if (x + w < -margin || x > width + margin) continue;
    const y = toY(pad.y ?? 560);
    ctx.save();
    ctx.translate(x + w / 2, y);
    if (pad.angle) ctx.rotate(pad.angle);
    ctx.fillStyle = "#1c2c44";
    ctx.fillRect(-w / 2, -8, w, 10);
    ctx.strokeStyle = "#5eead4";
    ctx.lineWidth = 2;
    ctx.strokeRect(-w / 2, -8, w, 10);
    const chevronPhase = (opts.timeSec * 60) % 22;
    ctx.strokeStyle = "#ffd23f";
    ctx.lineWidth = 2.5;
    for (let cx = -w / 2 + 10 + chevronPhase; cx < w / 2 - 8; cx += 22) {
      ctx.beginPath();
      ctx.moveTo(cx - 5, -6);
      ctx.lineTo(cx + 2, -3);
      ctx.lineTo(cx - 5, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Bounce pads (mushroom caps in Mushroom Hollow, spring pads elsewhere)
  for (const pad of level.bouncePads ?? []) {
    const w = pad.w ?? 86;
    const x = toX(pad.x);
    if (x + w < -margin || x > width + margin) continue;
    const y = toY(pad.y ?? 560);
    const bounceAnim = opts.bounceAnimations?.get(pad.id) ?? 0;
    const squashY = 1 - Math.sin(bounceAnim * Math.PI) * 0.25;
    const cx = x + w / 2;
    ctx.save();
    ctx.translate(cx, y);
    if (pad.angle) ctx.rotate(pad.angle);
    ctx.scale(1 + (1 - squashY) * 0.35, squashY);
    if (level.background.scenery === "hollow") {
      // Mushroom stem + bouncy spotted cap
      ctx.fillStyle = "#f7ead9";
      ctx.fillRect(-w * 0.16, -12, w * 0.32, 16);
      ctx.fillStyle = "#ff5fae";
      ctx.beginPath();
      ctx.ellipse(0, -14, w * 0.5, 13, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#8a295d";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = "#fff5fa";
      ctx.beginPath();
      ctx.arc(-w * 0.2, -20, 3.5, 0, Math.PI * 2);
      ctx.arc(w * 0.05, -22, 4, 0, Math.PI * 2);
      ctx.arc(w * 0.24, -19, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Brass spring pad
      ctx.fillStyle = "#3a455c";
      ctx.fillRect(-w * 0.42, -7, w * 0.84, 9);
      ctx.fillStyle = "#ffbe3b";
      ctx.beginPath();
      ctx.roundRect(-w * 0.48, -17, w * 0.96, 11, 5);
      ctx.fill();
      ctx.strokeStyle = "#7a4a00";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Magnet surfaces
  for (const surf of opts.magnetSurfaces) {
    const x1 = toX(surf.x1);
    const x2 = toX(surf.x2);
    if (Math.max(x1, x2) < -margin || Math.min(x1, x2) > width + margin) continue;
    const y1 = toY(surf.y1);
    const y2 = toY(surf.y2);
    const isActive = opts.attachedSurfaceId === surf.id;
    const isNear = opts.nearMagnetIds.has(surf.id);
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = isActive ? "#ff5fae" : isNear ? "#ffa3d4" : "#8d7fe0";
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = "#2c2550";
    ctx.lineWidth = 16;
    ctx.setLineDash([2, 14]);
    ctx.stroke();
    ctx.setLineDash([]);

    // animated chevrons indicating magnetic pull
    const len = Math.hypot(x2 - x1, y2 - y1);
    const dirX = (x2 - x1) / (len || 1);
    const dirY = (y2 - y1) / (len || 1);
    const nx = -dirY;
    const ny = dirX;
    const phase = (opts.timeSec * 40) % 28;
    ctx.fillStyle = isActive ? "#ffe3f3" : "#d8d2ff";
    for (let d = phase; d < len; d += 28) {
      const cx = x1 + dirX * d;
      const cy = y1 + dirY * d;
      ctx.beginPath();
      ctx.arc(cx + nx * 10, cy + ny * 10, 2.2, 0, Math.PI * 2);
      ctx.arc(cx - nx * 10, cy - ny * 10, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Collectibles
  for (const c of level.collectibles) {
    if (opts.collected.has(c.id)) continue;
    const pos = opts.orbOverrides?.get(c.id) ?? c;
    const cx = toX(pos.x);
    if (cx < -margin || cx > width + margin) continue;
    drawOrb(ctx, cx, toY(pos.y), opts.timeSec, "#ffd23f", "#ff9a3f", 13, false, opts.fastMobile);
  }
  for (const c of level.hiddenCollectibles) {
    if (opts.hiddenFound.has(c.id)) continue;
    const cx = toX(c.x);
    if (cx < -margin || cx > width + margin) continue;
    drawOrb(ctx, cx, toY(c.y), opts.timeSec, "#9ef2ff", "#4fc3ff", 17, true, opts.fastMobile);
  }

  // Checkpoints
  for (const cp of level.checkpoints) {
    const x = toX(cp.x);
    if (x < -margin || x > width + margin) continue;
    const y = toY(cp.y + 56);
    const active = opts.activeCheckpointId === cp.id;
    ctx.strokeStyle = "#5a4634";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 140);
    ctx.stroke();
    ctx.fillStyle = active ? "#54e08a" : "#9aa0ad";
    ctx.beginPath();
    ctx.moveTo(x, y - 140);
    ctx.lineTo(x + 38, y - 124);
    ctx.lineTo(x, y - 108);
    ctx.closePath();
    ctx.fill();
    if (active) {
      ctx.strokeStyle = "#2f7d52";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // Finish gate
  {
    const x = toX(level.finish.x);
    if (x + level.finish.w >= -margin && x - level.finish.w <= width + margin) {
      const y = toY(level.finish.y);
      const h = level.finish.h;
      ctx.save();
      ctx.strokeStyle = "#7a5230";
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(x - level.finish.w / 2, y + h / 2);
      ctx.lineTo(x - level.finish.w / 2, y - h / 2);
      ctx.lineTo(x + level.finish.w / 2, y - h / 2);
      ctx.lineTo(x + level.finish.w / 2, y + h / 2);
      ctx.stroke();
      ctx.fillStyle = "#ffd23f";
      for (let i = 0; i < 5; i++) {
        const fx = x - level.finish.w / 2 + (i / 4) * level.finish.w;
        ctx.beginPath();
        ctx.arc(fx, y - h / 2, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#2c2550";
      ctx.font = "bold 20px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("FINISH", x, y - h / 2 - 18);
      ctx.restore();
    }
  }

  // Landmark signposts
  for (const l of level.landmarks) {
    const x = toX(l.x);
    const y = toY(l.y);
    if (x < -60 || x > width + 60) continue;
    drawSign(ctx, x, y, l.label);
  }
}

function lighten(hex: string): string {
  const value = Number.parseInt(hex.slice(1), 16);
  const channels = [value >> 16, (value >> 8) & 255, value & 255].map((channel) =>
    Math.min(255, channel + 32).toString(16).padStart(2, "0")
  );
  return `#${channels.join("")}`;
}

function drawOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  colorA: string,
  colorB: string,
  r: number,
  sparkle = false,
  fastMobile = false
) {
  const bob = Math.sin(t * 3 + x * 0.01) * 5;
  const yy = y + bob;
  if (fastMobile) {
    ctx.fillStyle = `${colorA}44`;
    ctx.beginPath();
    ctx.arc(x, yy, r * 1.75, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = colorA;
    ctx.beginPath();
    ctx.arc(x, yy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffffaa";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#ffffffcc";
    ctx.beginPath();
    ctx.arc(x - r * 0.3, yy - r * 0.3, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.save();
  const glow = ctx.createRadialGradient(x, yy, 2, x, yy, r * 2.6);
  glow.addColorStop(0, `${colorA}99`);
  glow.addColorStop(1, `${colorA}00`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, yy, r * 2.6, 0, Math.PI * 2);
  ctx.fill();

  const grad = ctx.createLinearGradient(x, yy - r, x, yy + r);
  grad.addColorStop(0, colorA);
  grad.addColorStop(1, colorB);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, yy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffffaa";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#ffffffcc";
  ctx.beginPath();
  ctx.arc(x - r * 0.3, yy - r * 0.3, r * 0.3, 0, Math.PI * 2);
  ctx.fill();

  if (sparkle) {
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + t * 1.5;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (r + 6), yy + Math.sin(a) * (r + 6));
      ctx.lineTo(x + Math.cos(a) * (r + 14), yy + Math.sin(a) * (r + 14));
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSign(ctx: CanvasRenderingContext2D, x: number, y: number, label: string) {
  ctx.save();
  ctx.strokeStyle = "#6e4730";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 60);
  ctx.stroke();
  ctx.fillStyle = "#fff8e8";
  ctx.strokeStyle = "#6e4730";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x - 24, y - 92, 48, 34, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#2c2550";
  ctx.font = "bold 20px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const glyph = label === "jump" ? "⤴" : label === "glide" ? "✦" : label === "magnet" ? "⊛" : "★";
  ctx.fillText(glyph, x, y - 75);
  ctx.restore();
}

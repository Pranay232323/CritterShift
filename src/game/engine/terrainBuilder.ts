import Matter from "matter-js";
import { CAT } from "./categories";
import type { BouncePad, BoostPad, CourseObstacle, LevelDefinition, MagnetSegment } from "../levelData";

const { Bodies } = Matter;

export interface MagnetSurfaceInfo {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  length: number;
  tx: number; // tangent unit vector
  ty: number;
  nx: number; // normal unit vector (points "outward" - arbitrary but consistent)
  ny: number;
  zoneBody: Matter.Body;
}

export interface BuiltWorld {
  staticBodies: Matter.Body[];
  sensorBodies: Matter.Body[];
  collectibleBodies: Map<string, Matter.Body>;
  hiddenBodies: Map<string, Matter.Body>;
  checkpointBodies: Map<string, Matter.Body>;
  obstacleBodies: Map<string, { body: Matter.Body; obstacle: CourseObstacle }>;
  bouncePadMap: Map<string, Required<BouncePad>>;
  boostPadMap: Map<string, Required<BoostPad>>;
  hazardBodies: Matter.Body[];
  finishBody: Matter.Body;
  magnetSurfaces: MagnetSurfaceInfo[];
}

function segmentBody(x1: number, y1: number, x2: number, y2: number, thickness: number, label: string) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy) || 1;
  const angle = Math.atan2(dy, dx);
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const isMagnet = label === "magnet-surface";
  const body = Bodies.rectangle(cx, cy, isMagnet ? length : length + thickness * 0.75, thickness, {
    isStatic: true,
    angle,
    friction: label === "ground" ? 0.65 : 0.8,
    frictionStatic: 0.9,
    restitution: 0,
    chamfer: { radius: Math.max(2, thickness * 0.45), quality: 6 },
    label,
    collisionFilter: { category: isMagnet ? CAT.MAGNET_SOLID : CAT.GROUND, mask: 0xffffffff },
    render: { visible: false },
  });
  return body;
}

export function buildWorld(level: LevelDefinition): BuiltWorld {
  const staticBodies: Matter.Body[] = [];
  const sensorBodies: Matter.Body[] = [];

  // Invisible left boundary wall so the player cannot reverse off the world start
  const firstPoint = level.groundPolylines[0]?.[0];
  const leftWallX = (firstPoint ? firstPoint.x : level.worldMinX) + 24;
  staticBodies.push(
    Bodies.rectangle(leftWallX - 25, 300, 50, 1400, {
      isStatic: true,
      friction: 0.1,
      restitution: 0.15,
      label: "boundary",
      collisionFilter: { category: CAT.GROUND, mask: 0xffffffff },
      render: { visible: false },
    })
  );

  // Ground chains + solid cliff side walls so players can never enter inside terrain under gaps
  for (let cIdx = 0; cIdx < level.groundPolylines.length; cIdx++) {
    const chain = level.groundPolylines[cIdx];
    for (let i = 0; i < chain.length - 1; i++) {
      const a = chain[i];
      const b = chain[i + 1];
      if (Math.hypot(b.x - a.x, b.y - a.y) < 1) continue;
      staticBodies.push(segmentBody(a.x, a.y, b.x, b.y, 12, "ground"));
    }
    if (chain.length >= 2) {
      const wallDepth = Math.max(400, level.deathY + 250);
      const first = chain[0];
      const last = chain[chain.length - 1];
      if (cIdx > 0) {
        const leftWallH = wallDepth - (first.y + 8);
        if (leftWallH > 20) {
          staticBodies.push(
            Bodies.rectangle(first.x + 14, first.y + 8 + leftWallH / 2, 28, leftWallH, {
              isStatic: true,
              friction: 0.02,
              frictionStatic: 0,
              restitution: 0.08,
              chamfer: { radius: 4 },
              label: "cliff-wall",
              collisionFilter: { category: CAT.GROUND, mask: 0xffffffff },
              render: { visible: false },
            })
          );
        }
      }
      if (cIdx < level.groundPolylines.length - 1) {
        const rightWallH = wallDepth - (last.y + 8);
        if (rightWallH > 20) {
          staticBodies.push(
            Bodies.rectangle(last.x - 14, last.y + 8 + rightWallH / 2, 28, rightWallH, {
              isStatic: true,
              friction: 0.02,
              frictionStatic: 0,
              restitution: 0.08,
              chamfer: { radius: 4 },
              label: "cliff-wall",
              collisionFilter: { category: CAT.GROUND, mask: 0xffffffff },
              render: { visible: false },
            })
          );
        }
      }
    }
  }

  // Platforms
  for (const p of level.platforms) {
    const body = Bodies.rectangle(p.x + p.w / 2, p.y + p.h / 2, p.w, p.h, {
      isStatic: true,
      angle: p.angle ?? 0,
      friction: 0.9,
      label: "platform",
      collisionFilter: { category: CAT.GROUND, mask: 0xffffffff },
      render: { visible: false },
    });
    staticBodies.push(body);
  }

  // Solid course obstacles that must be jumped over (crates can be smashed at high speed).
  const obstacleBodies = new Map<string, { body: Matter.Body; obstacle: CourseObstacle }>();
  for (const [index, obstacle] of (level.obstacles ?? []).entries()) {
    const label = `obstacle:${index}:${obstacle.kind}`;
    const body = Bodies.rectangle(obstacle.x + obstacle.w / 2, obstacle.y + obstacle.h / 2, obstacle.w, obstacle.h, {
      isStatic: true,
      angle: obstacle.angle ?? 0,
      friction: 0.25,
      restitution: 0.05,
      chamfer: { radius: 4 },
      label,
      collisionFilter: { category: CAT.GROUND, mask: 0xffffffff },
      render: { visible: false },
    });
    staticBodies.push(body);
    obstacleBodies.set(label, { body, obstacle });
  }

  // Bounce pads (mushroom caps / spring bumpers)
  const bouncePadMap = new Map<string, Required<BouncePad>>();
  for (const pad of level.bouncePads ?? []) {
    const w = pad.w ?? 86;
    const y = pad.y ?? 560;
    const power = pad.power ?? 12.5;
    const angle = pad.angle ?? 0;
    const resolved: Required<BouncePad> = { id: pad.id, x: pad.x, y, w, power, angle };
    bouncePadMap.set(pad.id, resolved);
    const body = Bodies.rectangle(pad.x + w / 2, y - 10, w, 24, {
      isStatic: true,
      isSensor: true,
      angle,
      label: `bounce:${pad.id}`,
      collisionFilter: { category: CAT.INTERACTIVE, mask: CAT.PLAYER },
      render: { visible: false },
    });
    sensorBodies.push(body);
  }

  // Boost pads (speed strips)
  const boostPadMap = new Map<string, Required<BoostPad>>();
  for (const pad of level.boostPads ?? []) {
    const w = pad.w ?? 120;
    const y = pad.y ?? 560;
    const power = pad.power ?? 1.45;
    const angle = pad.angle ?? 0;
    const resolved: Required<BoostPad> = { id: pad.id, x: pad.x, y, w, power, angle };
    boostPadMap.set(pad.id, resolved);
    const body = Bodies.rectangle(pad.x + w / 2, y - 10, w, 24, {
      isStatic: true,
      isSensor: true,
      angle,
      label: `boost:${pad.id}`,
      collisionFilter: { category: CAT.INTERACTIVE, mask: CAT.PLAYER },
      render: { visible: false },
    });
    sensorBodies.push(body);
  }

  // Magnet surfaces: solid thin body + wider sensor detection zone
  const magnetSurfaces: MagnetSurfaceInfo[] = [];
  for (const seg of level.magnetSegments as MagnetSegment[]) {
    const solid = segmentBody(seg.x1, seg.y1, seg.x2, seg.y2, 18, "magnet-surface");
    staticBodies.push(solid);

    const dx = seg.x2 - seg.x1;
    const dy = seg.y2 - seg.y1;
    const length = Math.hypot(dx, dy) || 1;
    const tx = dx / length;
    const ty = dy / length;
    // normal = tangent rotated 90deg
    const nx = -ty;
    const ny = tx;

    const cx = (seg.x1 + seg.x2) / 2;
    const cy = (seg.y1 + seg.y2) / 2;
    const angle = Math.atan2(dy, dx);
    const zoneBody = Bodies.rectangle(cx, cy, length + 40, 120, {
      isStatic: true,
      isSensor: true,
      angle,
      label: `magnet-zone:${seg.id}`,
      collisionFilter: { category: CAT.MAGNET_ZONE, mask: CAT.PLAYER },
      render: { visible: false },
    });
    sensorBodies.push(zoneBody);

    magnetSurfaces.push({ id: seg.id, x1: seg.x1, y1: seg.y1, x2: seg.x2, y2: seg.y2, length, tx, ty, nx, ny, zoneBody });
  }

  // Hazards
  const hazardBodies: Matter.Body[] = [];
  for (const h of level.hazards) {
    const body = Bodies.rectangle(h.x + h.w / 2, h.y + h.h / 2, h.w, h.h, {
      isStatic: true,
      isSensor: true,
      label: "hazard",
      collisionFilter: { category: CAT.HAZARD, mask: CAT.PLAYER },
      render: { visible: false },
    });
    hazardBodies.push(body);
    sensorBodies.push(body);
  }

  // Collectibles
  const collectibleBodies = new Map<string, Matter.Body>();
  for (const c of level.collectibles) {
    const body = Bodies.circle(c.x, c.y, 15, {
      isStatic: true,
      isSensor: true,
      label: `collectible:${c.id}`,
      collisionFilter: { category: CAT.COLLECTIBLE, mask: CAT.PLAYER },
      render: { visible: false },
    });
    collectibleBodies.set(c.id, body);
    sensorBodies.push(body);
  }

  const hiddenBodies = new Map<string, Matter.Body>();
  for (const c of level.hiddenCollectibles) {
    const body = Bodies.circle(c.x, c.y, 18, {
      isStatic: true,
      isSensor: true,
      label: `hidden:${c.id}`,
      collisionFilter: { category: CAT.COLLECTIBLE, mask: CAT.PLAYER },
      render: { visible: false },
    });
    hiddenBodies.set(c.id, body);
    sensorBodies.push(body);
  }

  // Checkpoints
  const checkpointBodies = new Map<string, Matter.Body>();
  for (const cp of level.checkpoints) {
    const body = Bodies.rectangle(cp.x, cp.y, 40, 140, {
      isStatic: true,
      isSensor: true,
      label: `checkpoint:${cp.id}`,
      collisionFilter: { category: CAT.CHECKPOINT, mask: CAT.PLAYER },
      render: { visible: false },
    });
    checkpointBodies.set(cp.id, body);
    sensorBodies.push(body);
  }

  // Finish
  const finishBody = Bodies.rectangle(level.finish.x, level.finish.y, level.finish.w, level.finish.h, {
    isStatic: true,
    isSensor: true,
    label: "finish",
    collisionFilter: { category: CAT.FINISH, mask: CAT.PLAYER },
    render: { visible: false },
  });
  sensorBodies.push(finishBody);

  return {
    staticBodies,
    sensorBodies,
    collectibleBodies,
    hiddenBodies,
    checkpointBodies,
    obstacleBodies,
    bouncePadMap,
    boostPadMap,
    hazardBodies,
    finishBody,
    magnetSurfaces,
  };
}

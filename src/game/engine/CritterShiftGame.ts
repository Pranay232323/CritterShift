import Matter from "matter-js";
import { buildWorld, type BuiltWorld } from "./terrainBuilder";
import { ShiftlingPlayer, type InputState } from "./player";
import { drawShiftling } from "./drawShiftling";
import { drawBackground } from "./background";
import { renderLevel } from "./renderLevel";
import { ParticleSystem } from "./particles";
import { audio } from "./audio";
import type { LevelDefinition } from "../levelData";
import type { VehicleDefinition } from "../vehicles";
import type { ColorScheme, GhostFrame, HudSnapshot, MovementForm } from "../types";

const { Engine, World, Events } = Matter;
const HUD_UPDATE_INTERVAL = 1 / 12;
const GHOST_SAMPLE_INTERVAL = 0.12;
const GHOST_COLORS: ColorScheme = {
  id: "ghost",
  name: "Ghost",
  cost: 0,
  primary: "#7dd3fc",
  secondary: "#e0f2fe",
  accent: "#ffffff",
};
const BIOME_DUST_COLORS: Record<LevelDefinition["background"]["scenery"], string> = {
  garden: "#bde8be",
  hollow: "#f5b8d9",
  canopy: "#b6e6dc",
  desert: "#f0c276",
  alpine: "#eaf7ff",
};

export interface CritterShiftCallbacks {
  onHud: (hud: HudSnapshot) => void;
  onComplete: (stats: {
    levelId: string;
    timeMs: number;
    energy: number;
    totalEnergy: number;
    hidden: number;
    totalHidden: number;
    hiddenIds: string[];
    ghostFrames: GhostFrame[];
  }) => void;
  onEnergyCollected: (orbId: string) => void;
  onBonusEnergy?: (amount: number) => void;
}

const FIXED_DT = 1 / 60;
export class CritterShiftGame {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private engine: Matter.Engine;
  private world: BuiltWorld;
  private player: ShiftlingPlayer;
  private level: LevelDefinition;
  private particles = new ParticleSystem();
  private callbacks: CritterShiftCallbacks;

  private width = 960;
  private height = 540;

  private rafId = 0;
  private lastTime = 0;
  private accumulator = 0;
  private running = false;
  paused = false;

  private camX = 0;
  private camY = 0;

  private collected = new Set<string>();
  private hiddenFound = new Set<string>();
  private brokenObstacles = new Set<string>();
  private orbOverrides = new Map<string, { x: number; y: number }>();
  private padCooldowns = new Map<string, number>();
  private bounceAnimations = new Map<string, number>();
  private shakeIntensity = 0;
  private activeCheckpointId: string;
  private activeCheckpointPos: { x: number; y: number };

  private elapsedMs = 0;
  private levelComplete = false;
  private respawnCooldown = 0;
  private recoverFlashTimer = 0;
  private dustTimer = 0;
  private hudUpdateAccumulator = 0;
  private ghostSampleAccumulator = 0;
  private bestGhost: GhostFrame[];
  private recordedGhost: GhostFrame[] = [];

  private keys = {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
  };
  private pendingJump = false;
  private pendingForm = false;
  private pendingFlip = false;
  private pendingRecover = false;

  private timeSec = 0;
  private touchHintsEnabled = false;
  private fastMobile = false;

  private prevCamX = 0;
  private prevCamY = 0;
  private prevPx = 0;
  private prevPy = 0;
  private prevAngle = 0;
  private prevWb: { x: number; y: number; angle: number } | null = null;
  private prevWf: { x: number; y: number; angle: number } | null = null;

  private keydownHandler = (e: KeyboardEvent) => this.onKeyDown(e);
  private keyupHandler = (e: KeyboardEvent) => this.onKeyUp(e);
  private blurHandler = () => this.clearInputs();

  constructor(
    canvas: HTMLCanvasElement,
    colors: ColorScheme,
    level: LevelDefinition,
    vehicle: VehicleDefinition,
    upgrades: { engine: number; suspension: number; jump: number },
    callbacks: CritterShiftCallbacks,
    bestGhost: GhostFrame[] = []
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D canvas context unavailable");
    this.ctx = ctx;
    this.callbacks = callbacks;
    this.level = level;
    this.bestGhost = bestGhost;
    audio.setBiome(level.background.scenery);
    this.camX = level.startPosition.x;
    this.camY = level.startPosition.y - 60;
    this.prevCamX = this.camX;
    this.prevCamY = this.camY;
    this.prevPx = level.startPosition.x;
    this.prevPy = level.startPosition.y;
    const firstCheckpoint = level.checkpoints[0];
    this.activeCheckpointId = firstCheckpoint?.id ?? "";
    this.activeCheckpointPos = firstCheckpoint
      ? { x: firstCheckpoint.x, y: firstCheckpoint.y }
      : { ...level.startPosition };

    this.engine = Engine.create();
    this.engine.gravity.y = 1;
    this.engine.gravity.scale = 0.001;
    this.engine.positionIterations = 6;
    this.engine.velocityIterations = 4;

    this.world = buildWorld(level);
    World.add(this.engine.world, [...this.world.staticBodies, ...this.world.sensorBodies]);

    this.player = new ShiftlingPlayer(
      this.engine.world,
      this.engine,
      level.startPosition.x,
      level.startPosition.y,
      colors,
      vehicle,
      upgrades,
      {
        onLand: (impact) => {
          audio.play("land");
          if (impact > 0.3) {
            this.particles.spawnBurst(this.player.position.x, this.player.position.y + 14, "#f2e9d8", 6, { gravity: 0.3 });
          }
          if (impact > 0.45) {
            this.shakeIntensity = Math.max(this.shakeIntensity, impact * 6);
          }
        },
        onJump: () => audio.play("jump"),
        onFlip: (count, dir) => {
          const bonus = count * 2;
          const label = count >= 2 ? `+${bonus}⚡ ${count}x ${dir.toUpperCase()}FLIP!` : `+${bonus}⚡ ${dir.toUpperCase()}FLIP!`;
          this.particles.spawnText(this.player.position.x, this.player.position.y - 48, label, "#ffd23f");
          this.particles.spawnBurst(this.player.position.x, this.player.position.y, "#ffd23f", 14, { gravity: 0.12 });
          audio.play("hidden");
          this.callbacks.onBonusEnergy?.(bonus);
        },
        onFlap: () => {
          audio.play("flap");
          this.particles.spawnBurst(this.player.position.x, this.player.position.y + 8, "#d7ecff", 4, { gravity: 0.05 });
        },
        onFormChange: () => audio.play("transform"),
        onMagnetAttach: () => {
          audio.play("magnetAttach");
          this.particles.spawnBurst(this.player.position.x, this.player.position.y, "#ff5fae", 10, { gravity: 0.04 });
          this.particles.spawnBurst(this.player.position.x, this.player.position.y, "#9ef2ff", 6, { gravity: 0.04 });
        },
        onMagnetDetach: () => audio.play("magnetDetach"),
      }
    );

    this.setupCollisions();
    window.addEventListener("keydown", this.keydownHandler);
    window.addEventListener("keyup", this.keyupHandler);
    window.addEventListener("blur", this.blurHandler);
  }

  setColors(colors: ColorScheme) {
    this.player.colors = colors;
  }

  resize(width: number, height: number, dpr: number) {
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  start() {
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  pause() {
    this.paused = true;
    this.clearInputs();
  }

  clearInputs() {
    this.keys.left = false;
    this.keys.right = false;
    this.keys.up = false;
    this.keys.down = false;
    this.keys.jump = false;
    this.pendingJump = false;
    this.pendingForm = false;
    this.pendingFlip = false;
    this.pendingRecover = false;
  }

  resume() {
    this.paused = false;
    this.lastTime = performance.now();
  }

  setTouchHintsEnabled(enabled: boolean) {
    this.touchHintsEnabled = enabled;
  }

  setFastMobile(enabled: boolean) {
    this.fastMobile = enabled;
  }

  setControl(control: "left" | "right" | "up" | "down" | "jump", active: boolean) {
    if (active) audio.resume();
    if (control === "jump" && active && !this.keys.jump) this.pendingJump = true;
    this.keys[control] = active;
  }

  triggerAction(action: "form" | "flip" | "recover") {
    audio.resume();
    if (action === "form") this.pendingForm = true;
    else if (action === "flip") this.pendingFlip = true;
    else this.pendingRecover = true;
  }

  destroy() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("keydown", this.keydownHandler);
    window.removeEventListener("keyup", this.keyupHandler);
    window.removeEventListener("blur", this.blurHandler);
    World.clear(this.engine.world, false);
    Engine.clear(this.engine);
  }

  private onKeyDown(e: KeyboardEvent) {
    switch (e.code) {
      case "ArrowLeft":
      case "KeyA":
        this.keys.left = true;
        e.preventDefault();
        break;
      case "ArrowRight":
      case "KeyD":
        this.keys.right = true;
        e.preventDefault();
        break;
      case "ArrowUp":
      case "KeyW":
        this.keys.up = true;
        e.preventDefault();
        break;
      case "ArrowDown":
      case "KeyS":
        this.keys.down = true;
        e.preventDefault();
        break;
      case "Space":
        if (!this.keys.jump) this.pendingJump = true;
        this.keys.jump = true;
        e.preventDefault();
        break;
      case "KeyQ":
        this.pendingForm = true;
        break;
      case "KeyE":
      case "ShiftLeft":
      case "ShiftRight":
        this.pendingFlip = true;
        break;
      case "KeyR":
        this.pendingRecover = true;
        break;
      default:
        break;
    }
  }

  private onKeyUp(e: KeyboardEvent) {
    switch (e.code) {
      case "ArrowLeft":
      case "KeyA":
        this.keys.left = false;
        break;
      case "ArrowRight":
      case "KeyD":
        this.keys.right = false;
        break;
      case "ArrowUp":
      case "KeyW":
        this.keys.up = false;
        break;
      case "ArrowDown":
      case "KeyS":
        this.keys.down = false;
        break;
      case "Space":
        this.keys.jump = false;
        break;
      default:
        break;
    }
  }

  private isPlayerBody(body: Matter.Body): boolean {
    return Boolean(body.plugin && (body.plugin as { isPlayer?: boolean }).isPlayer);
  }

  private setupCollisions() {
    Events.on(this.engine, "collisionStart", (evt) => {
      for (const pair of evt.pairs) {
        this.handlePair(pair.bodyA, pair.bodyB);
        this.handlePair(pair.bodyB, pair.bodyA);
      }
    });
    Events.on(this.engine, "collisionActive", (evt) => {
      for (const pair of evt.pairs) {
        const normalY = pair.collision.normal.y;
        this.handleActivePair(pair.bodyA, pair.bodyB, normalY);
        this.handleActivePair(pair.bodyB, pair.bodyA, -normalY);
      }
    });
    Events.on(this.engine, "collisionEnd", (evt) => {
      for (const pair of evt.pairs) {
        this.handleEndPair(pair.bodyA, pair.bodyB);
        this.handleEndPair(pair.bodyB, pair.bodyA);
      }
    });
  }

  private collectEnergyOrb(id: string, x: number, y: number) {
    if (this.collected.has(id)) return;
    this.collected.add(id);
    this.orbOverrides.delete(id);
    this.player.refillWings(0.12);
    audio.play("collect");
    this.particles.spawnBurst(x, y, "#ffd23f", 10);
    this.callbacks.onEnergyCollected(id);
  }

  private handlePair(a: Matter.Body, b: Matter.Body) {
    if (!this.isPlayerBody(a)) return;
    const label = b.label;
    if (label.startsWith("collectible:")) {
      const id = label.split(":")[1];
      const pos = this.orbOverrides.get(id) ?? b.position;
      this.collectEnergyOrb(id, pos.x, pos.y);
    } else if (label.startsWith("hidden:")) {
      const id = label.split(":")[1];
      if (!this.hiddenFound.has(id)) {
        this.hiddenFound.add(id);
        this.player.refillWings(1);
        audio.play("hidden");
        this.particles.spawnBurst(b.position.x, b.position.y, "#9ef2ff", 18);
        this.particles.spawnText(b.position.x, b.position.y - 28, "✦ CRYSTAL!", "#9ef2ff");
      }
    } else if (label.startsWith("bounce:")) {
      const id = label.slice("bounce:".length);
      if ((this.padCooldowns.get(id) ?? 0) <= 0) {
        const pad = this.world.bouncePadMap.get(id);
        if (pad) {
          this.padCooldowns.set(id, 0.25);
          this.bounceAnimations.set(id, 1);
          this.player.applyBounce(pad.power);
          audio.play("bounce");
          this.shakeIntensity = Math.max(this.shakeIntensity, 4);
          this.particles.spawnBurst(b.position.x, b.position.y - 6, "#ff8ad4", 12, { gravity: 0.12 });
        }
      }
    } else if (label.startsWith("boost:")) {
      const id = label.slice("boost:".length);
      if ((this.padCooldowns.get(id) ?? 0) <= 0) {
        const pad = this.world.boostPadMap.get(id);
        if (pad) {
          this.padCooldowns.set(id, 0.35);
          this.player.applyBoost(pad.power);
          audio.play("boost");
          this.shakeIntensity = Math.max(this.shakeIntensity, 3);
          this.particles.spawnBurst(b.position.x, b.position.y - 6, "#5eead4", 12, { gravity: 0.05 });
        }
      }
    } else if (label.endsWith(":crate") && !this.brokenObstacles.has(label)) {
      const speed = Math.hypot(this.player.velocity.x, this.player.velocity.y);
      if (speed >= 5.8 || (this.player.form === "glide" && this.player.velocity.y > 3.0)) {
        const entry = this.world.obstacleBodies.get(label);
        if (entry) {
          this.brokenObstacles.add(label);
          World.remove(this.engine.world, entry.body);
          audio.play("smash");
          this.shakeIntensity = Math.max(this.shakeIntensity, 5);
          this.particles.spawnBurst(entry.body.position.x, entry.body.position.y, "#d99b58", 14, { gravity: 0.25 });
          this.particles.spawnBurst(entry.body.position.x, entry.body.position.y, "#8a5a36", 8, { gravity: 0.3 });
          this.particles.spawnText(entry.body.position.x, entry.body.position.y - 26, "SMASH!", "#ffb15a");
        }
      }
    } else if (label.startsWith("checkpoint:")) {
      const id = label.split(":")[1];
      if (this.activeCheckpointId !== id) {
        this.activeCheckpointId = id;
        const cp = this.level.checkpoints.find((c) => c.id === id);
        if (cp) this.activeCheckpointPos = { x: cp.x, y: cp.y };
        audio.play("checkpoint");
        this.particles.spawnBurst(b.position.x, b.position.y, "#54e08a", 14);
      }
    } else if (label === "hazard") {
      this.triggerRespawn();
    } else if (label === "finish") {
      this.triggerFinish();
    }
  }

  private handleActivePair(a: Matter.Body, b: Matter.Body, normalY: number) {
    if (!this.isPlayerBody(a)) return;
    if (
      b.label === "ground"
      || b.label === "platform"
      || b.label === "magnet-surface"
      || b.label.startsWith("obstacle:")
    ) {
      this.player.markGroundContact(normalY);
    } else if (b.label.startsWith("magnet-zone:")) {
      const id = b.label.split(":")[1];
      this.player.setNearMagnetZone(id, true);
    }
  }

  private handleEndPair(a: Matter.Body, b: Matter.Body) {
    if (!this.isPlayerBody(a)) return;
    if (b.label.startsWith("magnet-zone:")) {
      const id = b.label.split(":")[1];
      this.player.setNearMagnetZone(id, false);
    }
  }

  private triggerRespawn() {
    if (this.respawnCooldown > 0) return;
    this.respawnCooldown = 1.2;
    this.recoverFlashTimer = 0.75;
    this.shakeIntensity = Math.max(this.shakeIntensity, 7);
    audio.play("hurt");
    this.particles.spawnBurst(this.player.position.x, this.player.position.y, "#ffffff", 12);
    this.player.respawn(this.activeCheckpointPos.x, this.activeCheckpointPos.y);
  }

  manualRecover() {
    this.triggerRespawn();
  }

  private triggerFinish() {
    if (this.levelComplete) return;
    this.levelComplete = true;
    audio.play("finish");
    for (let i = 0; i < 3; i++) {
      setTimeout(
        () => this.particles.spawnBurst(this.player.position.x, this.player.position.y - 20, "#ffd23f", 20, { gravity: 0.08 }),
        i * 140
      );
    }
    this.player.celebrating = true;
    this.callbacks.onComplete({
      levelId: this.level.id,
      timeMs: Math.round(this.elapsedMs),
      energy: this.collected.size,
      totalEnergy: this.level.collectibles.length,
      hidden: this.hiddenFound.size,
      totalHidden: this.level.hiddenCollectibles.length,
      hiddenIds: [...this.hiddenFound],
      ghostFrames: this.recordedGhost,
    });
  }

  private loop = (t: number) => {
    if (!this.running) return;
    const dtMs = Math.min(120, t - this.lastTime);
    this.lastTime = t;
    if (!this.paused && !this.levelComplete) {
      this.accumulator += dtMs / 1000;
      let steps = 0;
      while (this.accumulator >= FIXED_DT && steps < 6) {
        this.fixedUpdate(FIXED_DT);
        this.accumulator -= FIXED_DT;
        steps++;
      }
      if (this.accumulator >= FIXED_DT) this.accumulator %= FIXED_DT;
    }
    this.timeSec += dtMs / 1000;
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private fixedUpdate(dt: number) {
    this.prevCamX = this.camX;
    this.prevCamY = this.camY;
    this.prevPx = this.player.chassis.position.x;
    this.prevPy = this.player.chassis.position.y;
    this.prevAngle = this.player.chassis.angle;
    this.prevWb = this.player.wheelBack
      ? { x: this.player.wheelBack.position.x, y: this.player.wheelBack.position.y, angle: this.player.wheelBack.angle }
      : null;
    this.prevWf = this.player.wheelFront
      ? { x: this.player.wheelFront.position.x, y: this.player.wheelFront.position.y, angle: this.player.wheelFront.angle }
      : null;

    this.respawnCooldown = Math.max(0, this.respawnCooldown - dt);
    this.recoverFlashTimer = Math.max(0, this.recoverFlashTimer - dt);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 18);
    this.elapsedMs += dt * 1000;
    for (const [id, cd] of this.padCooldowns) {
      if (cd - dt <= 0) this.padCooldowns.delete(id);
      else this.padCooldowns.set(id, cd - dt);
    }
    for (const [id, anim] of this.bounceAnimations) {
      if (anim - dt * 3.5 <= 0) this.bounceAnimations.delete(id);
      else this.bounceAnimations.set(id, anim - dt * 3.5);
    }

    const inUpdraft = this.level.flightZones.some(
      (zone) => this.player.position.x >= zone.startX && this.player.position.x <= zone.endX
    );
    this.player.inUpdraft = inUpdraft;

    const input: InputState = {
      left: this.keys.left,
      right: this.keys.right,
      up: this.keys.up,
      down: this.keys.down,
      jumpHeld: this.keys.jump,
      jumpPressed: this.pendingJump,
      formPressed: this.pendingForm,
      flipPressed: this.pendingFlip,
      recoverPressed: this.pendingRecover,
    };
    this.pendingJump = false;
    this.pendingFlip = false;

    if (this.pendingForm) {
      const nearMagnet = this.player.nearMagnetZones.size > 0;
      if (this.player.form === "magnet" || this.player.form === "glide") {
        this.player.switchForm("roll", this.world.magnetSurfaces);
      } else if (nearMagnet) {
        this.player.switchForm("magnet", this.world.magnetSurfaces);
      } else if ((!this.player.grounded && this.player.wingEnergy > 0.05) || inUpdraft) {
        this.player.switchForm("glide", this.world.magnetSurfaces, inUpdraft);
      }
      this.pendingForm = false;
    }
    if (this.pendingRecover) {
      this.triggerRespawn();
      this.pendingRecover = false;
    }

    this.player.update(dt, input, this.world.magnetSurfaces);

    // Subtle orb magnet pull so collecting feels crisp and magnet mode pulls from farther away
    const pullRadius = this.player.form === "magnet" ? 135 : 52;
    const px = this.player.position.x;
    const py = this.player.position.y;
    for (const c of this.level.collectibles) {
      if (this.collected.has(c.id)) continue;
      const cur = this.orbOverrides.get(c.id) ?? { x: c.x, y: c.y };
      const dx = px - cur.x;
      const dy = py - cur.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 28) {
        this.collectEnergyOrb(c.id, cur.x, cur.y);
      } else if (dist < pullRadius) {
        const pullSpeed = (this.player.form === "magnet" ? 420 : 260) * dt;
        const step = Math.min(dist, pullSpeed) / dist;
        this.orbOverrides.set(c.id, { x: cur.x + dx * step, y: cur.y + dy * step });
      }
    }

    // Biome-tinted dust while rolling, wind trail while gliding, sparks on magnet rails
    const dustColor = BIOME_DUST_COLORS[this.level.background.scenery] ?? "#f2e9d8";
    this.dustTimer -= dt;
    if (this.player.form === "roll" && this.player.grounded && Math.abs(this.player.velocity.x) > 2.5 && this.dustTimer <= 0) {
      this.dustTimer = 0.07;
      this.particles.spawnDust(this.player.position.x - this.player.facing * 22, this.player.position.y + 16, this.player.facing * Math.sign(this.player.velocity.x || 1), dustColor);
    } else if (this.player.form === "glide" && this.dustTimer <= 0 && Math.hypot(this.player.velocity.x, this.player.velocity.y) > 4) {
      this.dustTimer = 0.09;
      this.particles.spawnDust(this.player.position.x - this.player.facing * 24, this.player.position.y, this.player.facing, "#d7ecff");
    } else if (this.player.form === "magnet" && this.player.attachedSurface && this.dustTimer <= 0 && Math.hypot(this.player.velocity.x, this.player.velocity.y) > 1.5) {
      this.dustTimer = 0.08;
      this.particles.spawnDust(this.player.position.x, this.player.position.y, this.player.facing, "#ff8ad4");
    }

    // Record PB ghost samples at ~8.3 Hz
    this.ghostSampleAccumulator += dt;
    if (this.ghostSampleAccumulator >= GHOST_SAMPLE_INTERVAL && this.recordedGhost.length < 900) {
      this.ghostSampleAccumulator %= GHOST_SAMPLE_INTERVAL;
      const m: 0 | 1 | 2 = this.player.form === "glide" ? 1 : this.player.form === "magnet" ? 2 : 0;
      this.recordedGhost.push({
        t: Math.round(this.elapsedMs),
        x: Math.round(this.player.position.x),
        y: Math.round(this.player.position.y),
        a: Math.round(this.player.chassis.angle * 100) / 100,
        f: this.player.facing,
        m,
      });
    }

    if (this.player.position.y > this.level.deathY) this.triggerRespawn();

    Engine.update(this.engine, dt * 1000);
    this.particles.update(dt);

    // camera smoothing with mild look-ahead
    const lookAhead = Matter.Common.clamp(this.player.velocity.x * 10, -90, 90);
    const targetX = Matter.Common.clamp(this.player.position.x + lookAhead, this.level.worldMinX, this.level.worldMaxX);
    const targetY = Matter.Common.clamp(this.player.position.y - 40, -50, 760);
    this.camX += (targetX - this.camX) * Math.min(1, dt * 3.5);
    this.camY += (targetY - this.camY) * Math.min(1, dt * 3.5);

    this.hudUpdateAccumulator += dt;
    if (this.hudUpdateAccumulator >= HUD_UPDATE_INTERVAL) {
      this.hudUpdateAccumulator %= HUD_UPDATE_INTERVAL;
      this.emitHud();
    }

    // Prevent render-interpolation streaks across checkpoint respawns/teleports.
    if (Math.hypot(this.player.chassis.position.x - this.prevPx, this.player.chassis.position.y - this.prevPy) > 120) {
      this.prevCamX = this.camX;
      this.prevCamY = this.camY;
      this.prevPx = this.player.chassis.position.x;
      this.prevPy = this.player.chassis.position.y;
      this.prevAngle = this.player.chassis.angle;
      this.prevWb = null;
      this.prevWf = null;
    }
  }

  private emitHud() {
    const nearMagnet = this.player.nearMagnetZones.size > 0;
    const inUpdraft = this.player.inUpdraft;
    const isTouch = this.touchHintsEnabled;
    let message: string | null = null;
    if (nearMagnet && this.player.form !== "magnet") {
      message = isTouch ? "Tap MAGNET to snap onto rails!" : "Press Q to snap onto MAGNET rails!";
    } else if (this.player.form === "glide") {
      if (isTouch) {
        message = inUpdraft ? "Updraft! Hold FLAP to soar" : "Hold FLAP to glide · tap ROLL to drop";
      } else {
        message = inUpdraft ? "Updraft thermal! Hold Space to soar" : "Hold Space to flap · press Q to roll";
      }
    } else if (this.player.form === "magnet" && this.player.attachedSurface) {
      message = isTouch
        ? "D-Pad ride & switch side · FLIP to invert · LAUNCH to jump"
        : "↑↓←→ ride & switch side · E flip rod side · Space launch";
    } else if (inUpdraft && this.player.form === "roll") {
      message = isTouch ? "Updraft zone! Tap WINGS for unlimited lift" : "Updraft zone! Press Q to deploy wings with unlimited lift";
    }

    this.callbacks.onHud({
      form: this.player.form,
      energy: this.collected.size,
      totalEnergyInLevel: this.level.collectibles.length,
      hiddenFound: this.hiddenFound.size,
      totalHidden: this.level.hiddenCollectibles.length,
      elapsedMs: this.elapsedMs,
      speedKph: this.player.speedKph(),
      progress: Matter.Common.clamp(
        (this.player.position.x - this.level.startPosition.x) /
          (this.level.finish.x - this.level.startPosition.x),
        0,
        1
      ),
      grounded: this.player.grounded,
      nearMagnetSurface: nearMagnet,
      canGlide: (!this.player.grounded && this.player.wingEnergy > 0.05) || inUpdraft,
      wingEnergy: this.player.wingEnergy,
      inUpdraft,
      recovering: this.recoverFlashTimer > 0,
      magnetAttached: Boolean(this.player.attachedSurface),
      message,
    });
  }

  private getCameraZoom(): number {
    // Keep at least ~860x490 virtual world units visible on narrow/short mobile screens
    return Math.min(1, Math.max(0.45, Math.min(this.width / 860, this.height / 490)));
  }

  private render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    const zoom = this.getCameraZoom();
    const viewW = this.width / zoom;
    const viewH = this.height / zoom;
    const alpha = this.paused || this.levelComplete ? 1 : Math.min(1, Math.max(0, this.accumulator / FIXED_DT));
    const rCamX = this.prevCamX + (this.camX - this.prevCamX) * alpha;
    const rCamY = this.prevCamY + (this.camY - this.prevCamY) * alpha;

    ctx.save();
    ctx.scale(zoom, zoom);
    drawBackground(ctx, viewW, viewH, rCamX, rCamY, this.timeSec, this.level.background, this.fastMobile);

    const shakeX = this.shakeIntensity > 0.1 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
    const shakeY = this.shakeIntensity > 0.1 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;

    const toX = (x: number) => x - rCamX + viewW / 2 + shakeX;
    const toY = (y: number) => y - rCamY + viewH / 2 + shakeY;

    renderLevel(ctx, toX, toY, viewW, viewH, this.level, {
      collected: this.collected,
      hiddenFound: this.hiddenFound,
      brokenObstacles: this.brokenObstacles,
      orbOverrides: this.orbOverrides,
      bounceAnimations: this.bounceAnimations,
      activeCheckpointId: this.activeCheckpointId,
      attachedSurfaceId: this.player.attachedSurface?.id ?? null,
      nearMagnetIds: this.player.nearMagnetZones,
      magnetSurfaces: this.world.magnetSurfaces,
      timeSec: this.timeSec,
      fastMobile: this.fastMobile,
    });

    this.particles.draw(ctx, toX, toY);

    // Draw Personal Best Ghost Shiftling if available
    this.drawGhost(ctx, toX, toY);

    // High-speed motion streaks
    const speedRatio = Math.abs(this.player.velocity.x) / Math.max(1, this.player.vehicle.maxSpeed);
    if (speedRatio > 0.9) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(0.32, (speedRatio - 0.9) * 0.55)})`;
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      for (let i = 0; i < 6; i++) {
        const sy = ((i * 89 + Math.floor(this.timeSec * 30)) % (viewH * 0.75)) + 60;
        const sx = ((i * 211 - this.timeSec * 900) % viewW + viewW) % viewW;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 55 + i * 8, sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    const rPx = this.prevPx + (this.player.chassis.position.x - this.prevPx) * alpha;
    const rPy = this.prevPy + (this.player.chassis.position.y - this.prevPy) * alpha;
    const px = toX(rPx);
    const py = toY(rPy);
    const wb = this.player.wheelBack
      ? {
          x: toX(this.prevWb ? this.prevWb.x + (this.player.wheelBack.position.x - this.prevWb.x) * alpha : this.player.wheelBack.position.x),
          y: toY(this.prevWb ? this.prevWb.y + (this.player.wheelBack.position.y - this.prevWb.y) * alpha : this.player.wheelBack.position.y),
          angle: this.prevWb ? this.prevWb.angle + (this.player.wheelBack.angle - this.prevWb.angle) * alpha : this.player.wheelBack.angle,
        }
      : null;
    const wf = this.player.wheelFront
      ? {
          x: toX(this.prevWf ? this.prevWf.x + (this.player.wheelFront.position.x - this.prevWf.x) * alpha : this.player.wheelFront.position.x),
          y: toY(this.prevWf ? this.prevWf.y + (this.player.wheelFront.position.y - this.prevWf.y) * alpha : this.player.wheelFront.position.y),
          angle: this.prevWf ? this.prevWf.angle + (this.player.wheelFront.angle - this.prevWf.angle) * alpha : this.player.wheelFront.angle,
        }
      : null;

    drawShiftling(
      ctx,
      px,
      py,
      this.player.colors,
      {
        form: this.player.form,
        vehicleId: this.player.vehicle.id,
        wheelRadius: this.player.vehicle.wheelRadius,
        angle: this.prevAngle + (this.player.chassis.angle - this.prevAngle) * alpha,
        facing: this.player.facing,
        squash: this.player.squash,
        wingT: this.player.wingT,
        magnetGlow: this.player.form === "magnet" ? Math.max(this.player.magnetGlow, 0.25) : 0,
        eyeBlink: this.player.eyeBlink,
        transformFlash: this.player.transformFlash,
        grounded: this.player.grounded,
        airTime: this.player.airTime,
        timeSec: this.timeSec,
        celebrating: this.player.celebrating,
      },
      wb,
      wf
    );
    ctx.restore();
  }

  private drawGhost(ctx: CanvasRenderingContext2D, toX: (x: number) => number, toY: (y: number) => number) {
    if (this.bestGhost.length < 2) return;
    const t = this.elapsedMs;
    if (t > this.bestGhost[this.bestGhost.length - 1].t) return;

    let lo = 0;
    let hi = this.bestGhost.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.bestGhost[mid].t <= t) lo = mid;
      else hi = mid;
    }
    const a = this.bestGhost[lo];
    const b = this.bestGhost[hi];
    const span = Math.max(1, b.t - a.t);
    const ratio = Math.max(0, Math.min(1, (t - a.t) / span));
    const gx = toX(a.x + (b.x - a.x) * ratio);
    const gy = toY(a.y + (b.y - a.y) * ratio);
    const ga = a.a + (b.a - a.a) * ratio;
    const gForm: MovementForm = a.m === 1 ? "glide" : a.m === 2 ? "magnet" : "roll";

    ctx.save();
    ctx.globalAlpha = 0.36;
    drawShiftling(
      ctx,
      gx,
      gy,
      GHOST_COLORS,
      {
        form: gForm,
        vehicleId: this.player.vehicle.id,
        wheelRadius: this.player.vehicle.wheelRadius,
        angle: ga,
        facing: a.f,
        squash: 0,
        wingT: gForm === "glide" ? 1 : 0,
        magnetGlow: gForm === "magnet" ? 0.6 : 0,
        eyeBlink: false,
        transformFlash: 0,
        grounded: gForm === "roll",
        airTime: 0,
        timeSec: this.timeSec,
        celebrating: false,
      },
      null,
      null
    );
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = "#e0f2fe";
    ctx.font = "900 10px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("PB", gx, gy - 26);
    ctx.restore();
  }
}

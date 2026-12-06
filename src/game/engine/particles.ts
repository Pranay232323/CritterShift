export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export class ParticleSystem {
  particles: Particle[] = [];
  texts: FloatingText[] = [];

  spawnBurst(x: number, y: number, color: string, count: number, opts: Partial<Particle> = {}) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 3.5;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 1,
        life: 0.5 + Math.random() * 0.5,
        maxLife: 1,
        size: 2 + Math.random() * 3,
        color,
        gravity: 0.15,
        ...opts,
      });
    }
  }

  spawnDust(x: number, y: number, dir: number, color = "#f2e9d8") {
    for (let i = 0; i < 4; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 4,
        vx: -dir * (1 + Math.random() * 2),
        vy: -Math.random() * 1.5,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        size: 2 + Math.random() * 2.2,
        color,
        gravity: 0.05,
      });
    }
  }

  spawnText(x: number, y: number, text: string, color = "#ffd23f") {
    this.texts.push({
      x,
      y,
      vy: -52,
      text,
      color,
      life: 1.15,
      maxLife: 1.15,
    });
  }

  update(dt: number) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const ft of this.texts) {
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.96;
    }
    this.texts = this.texts.filter((ft) => ft.life > 0);
  }

  draw(ctx: CanvasRenderingContext2D, toScreenX: (x: number) => number, toScreenY: (y: number) => number) {
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(toScreenX(p.x), toScreenY(p.y), p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const ft of this.texts) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.6);
      const sx = toScreenX(ft.x);
      const sy = toScreenY(ft.y);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = "900 18px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(15, 23, 42, 0.85)";
      ctx.strokeText(ft.text, sx, sy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sx, sy);
      ctx.restore();
    }
  }
}

/**
 * Refresh-rate-independent particle burst system.
 * Uses dt-normalized physics, 250-particle cap, swap-and-pop removal,
 * zero per-particle ctx.save()/restore(), debounced resize,
 * and respects prefers-reduced-motion.
 */

const MAX_PARTICLES = 250;
const FRAME_MS_60HZ = 16.6667;
const MAX_DT_MS = 50;
const RESIZE_DEBOUNCE_MS = 100;

export class ParticleSystem {
  constructor(canvas, maxParticles = MAX_PARTICLES) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.maxParticles = maxParticles;
    this.particles = [];
    this.animId = null;
    this.lastTime = 0;
    this.dpr = 1;
    this.resizeTimeout = null;

    this._onResize = () => {
      if (this.resizeTimeout !== null) {
        clearTimeout(this.resizeTimeout);
      }
      this.resizeTimeout = setTimeout(() => {
        this.resizeTimeout = null;
        this.resize();
      }, RESIZE_DEBOUNCE_MS);
    };

    if (this.canvas) {
      this.resize();
      window.addEventListener('resize', this._onResize, { passive: true });
    }
  }

  resize() {
    if (!this.canvas || !this.canvas.parentElement) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.dpr = dpr;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.canvas.style.width = `${rect.width}px`;
    this.canvas.style.height = `${rect.height}px`;
  }

  burst(x, y, color) {
    if (!this.ctx) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const count = 10;
    const remainingCapacity = this.maxParticles - this.particles.length;
    const toSpawn = Math.min(count, Math.max(0, remainingCapacity));

    for (let i = 0; i < toSpawn; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 4.5;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.2,
        size: 4 + Math.random() * 4,
        color,
        alpha: 1,
        life: 1,
        decay: 0.025 + Math.random() * 0.035,
      });
    }

    if (!this.animId && this.particles.length > 0) {
      this.lastTime = performance.now();
      this.animId = requestAnimationFrame((now) => this.update(now));
    }
  }

  update(now = performance.now()) {
    if (!this.ctx || !this.canvas) {
      this.animId = null;
      return;
    }

    const dt = Math.max(0, Math.min(now - this.lastTime, MAX_DT_MS)) / FRAME_MS_60HZ;
    this.lastTime = now;

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    const dpr = this.dpr || 1;
    const radius = 2 * dpr;
    const hasRoundRect = typeof ctx.roundRect === 'function';
    const particles = this.particles;

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.12 * dt;
      p.life -= p.decay * dt;

      if (p.life <= 0) {
        const lastIdx = particles.length - 1;
        if (i !== lastIdx) {
          particles[i] = particles[lastIdx];
        }
        particles.pop();
        continue;
      }

      p.alpha = p.life;
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;

      const px = p.x * dpr;
      const py = p.y * dpr;
      const pSize = p.size * dpr;

      if (hasRoundRect) {
        ctx.beginPath();
        ctx.roundRect(px, py, pSize, pSize, radius);
        ctx.fill();
      } else {
        ctx.fillRect(px, py, pSize, pSize);
      }
    }

    ctx.globalAlpha = 1;

    if (particles.length > 0) {
      this.animId = requestAnimationFrame((t) => this.update(t));
    } else {
      this.animId = null;
    }
  }

  destroy() {
    if (this.animId !== null) {
      cancelAnimationFrame(this.animId);
      this.animId = null;
    }
    if (this.resizeTimeout !== null) {
      clearTimeout(this.resizeTimeout);
      this.resizeTimeout = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this._onResize);
    }
    this.particles.length = 0;
  }
}

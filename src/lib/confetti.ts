const COLORS = [
  '#7c6cff',
  '#4cc9f0',
  '#ffd166',
  '#ff6bb5',
  '#3ddc97',
  '#ff5d7a',
  '#ffffff',
  '#c8beff',
];

type Shape = 'rect' | 'circle' | 'ribbon' | 'triangle' | 'spark';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  spin: number;
  flip: number;
  flipSpeed: number;
  color: string;
  shape: Shape;
  age: number;
  maxLife: number;
  delay: number;
  gravity: number;
  drag: number;
  wobble: number;
  wobblePhase: number;
  wobbleSpeed: number;
}

interface Ring {
  x: number;
  y: number;
  age: number;
  duration: number;
  startRadius: number;
  endRadius: number;
  color: string;
  width: number;
}

/* Shared full-screen overlay so several bursts compose into one canvas with one loop. */
let canvas: HTMLCanvasElement | null = null;
let context: CanvasRenderingContext2D | null = null;
let width = 0;
let height = 0;
let dpr = 1;
let particles: Particle[] = [];
let rings: Ring[] = [];
let rafId = 0;
let lastFrame = 0;

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickColor(): string {
  return COLORS[Math.floor(Math.random() * COLORS.length)];
}

function resizeCanvas(): void {
  if (!canvas || !context) return;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function teardown(): void {
  if (rafId) {
    window.cancelAnimationFrame(rafId);
    rafId = 0;
  }
  window.removeEventListener('resize', resizeCanvas);
  canvas?.remove();
  canvas = null;
  context = null;
  particles = [];
  rings = [];
  lastFrame = 0;
}

function ensureCanvas(): CanvasRenderingContext2D | null {
  if (canvas && context) {
    resizeCanvas();
    return context;
  }
  canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999';
  document.body.appendChild(canvas);
  context = canvas.getContext('2d');
  if (!context) {
    canvas.remove();
    canvas = null;
    return null;
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  return context;
}

function makeShape(): Shape {
  const roll = Math.random();
  if (roll < 0.46) return 'rect';
  if (roll < 0.66) return 'ribbon';
  if (roll < 0.8) return 'triangle';
  if (roll < 0.92) return 'circle';
  return 'spark';
}

function spawnFan(
  ox: number,
  oy: number,
  count: number,
  options: {
    speedMin: number;
    speedMax: number;
    spread: number;
    aim: number;
    delay?: number;
    sparkRatio?: number;
  },
): void {
  if (particles.length > 900) return;
  const { speedMin, speedMax, spread, aim, delay = 0, sparkRatio = 0.08 } = options;
  for (let i = 0; i < count; i += 1) {
    const shape: Shape = Math.random() < sparkRatio ? 'spark' : makeShape();
    const isSpark = shape === 'spark';
    const angle = aim + (Math.random() - 0.5) * spread;
    const speed = randomBetween(speedMin, speedMax) * (isSpark ? 1.25 : 1);
    const size = isSpark ? randomBetween(2.5, 5.5) : randomBetween(6, 13);
    particles.push({
      x: ox + randomBetween(-34, 34),
      y: oy + randomBetween(-14, 14),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size,
      rotation: Math.random() * Math.PI * 2,
      spin: randomBetween(-9, 9),
      flip: Math.random() * Math.PI * 2,
      flipSpeed: randomBetween(5, 13) * (Math.random() > 0.5 ? 1 : -1),
      color: pickColor(),
      shape,
      age: 0,
      maxLife: isSpark ? randomBetween(0.65, 1.25) : randomBetween(2.4, 3.9) + delay,
      delay: delay + (i < count / 3 ? randomBetween(0, 0.08) : 0),
      gravity: isSpark ? 160 : randomBetween(680, 920),
      drag: isSpark ? 2.6 : randomBetween(0.85, 1.45),
      wobble: isSpark ? 0 : randomBetween(20, 72),
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleSpeed: randomBetween(5, 11),
    });
  }
}

/* -------------------------------- Rendering ------------------------------- */

function drawSpark(ctx: CanvasRenderingContext2D, p: Particle, alpha: number): void {
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.fillStyle = p.color;
  ctx.strokeStyle = p.color;
  const r = p.size * 0.62;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.globalAlpha = alpha * 0.75;
  ctx.beginPath();
  ctx.moveTo(-r * 4, 0);
  ctx.lineTo(r * 4, 0);
  ctx.moveTo(0, -r * 4);
  ctx.lineTo(0, r * 4);
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
}

function drawParticle(ctx: CanvasRenderingContext2D, p: Particle, alpha: number): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = p.color;

  if (p.shape === 'spark') {
    drawSpark(ctx, p, alpha);
    ctx.restore();
    return;
  }

  ctx.rotate(p.rotation);

  if (p.shape === 'rect') {
    // Paper flutter: squash horizontally as it flips through the air.
    const flat = 0.28 + 0.72 * Math.abs(Math.cos(p.flip));
    ctx.scale(flat, 1);
    ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.62);
  } else if (p.shape === 'circle') {
    ctx.beginPath();
    ctx.ellipse(0, 0, p.size / 2.2, (p.size / 2.2) * (0.45 + 0.55 * Math.abs(Math.cos(p.flip))), 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.shape === 'triangle') {
    ctx.scale(0.35 + 0.65 * Math.abs(Math.cos(p.flip)), 1);
    ctx.beginPath();
    ctx.moveTo(0, -p.size * 0.56);
    ctx.lineTo(p.size * 0.52, p.size * 0.42);
    ctx.lineTo(-p.size * 0.52, p.size * 0.42);
    ctx.closePath();
    ctx.fill();
  } else {
    // Ribbon streamer with a soft wave.
    ctx.strokeStyle = p.color;
    ctx.lineWidth = Math.max(2.2, p.size * 0.36);
    ctx.lineCap = 'round';
    const length = p.size * 2.1;
    const wave = Math.sin(p.age * 9 + p.wobblePhase) * p.size * 0.34;
    ctx.beginPath();
    ctx.moveTo(-length / 2, 0);
    ctx.quadraticCurveTo(0, wave, length / 2, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRing(ctx: CanvasRenderingContext2D, ring: Ring): void {
  const progress = Math.min(1, ring.age / ring.duration);
  const eased = 1 - Math.pow(1 - progress, 3);
  const radius = ring.startRadius + (ring.endRadius - ring.startRadius) * eased;
  ctx.save();
  ctx.globalAlpha = (1 - progress) * 0.75;
  ctx.strokeStyle = ring.color;
  ctx.lineWidth = ring.width * (1 - progress * 0.6);
  ctx.beginPath();
  ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function frame(now: number): void {
  const ctx = context;
  if (!ctx || !canvas) return;
  if (lastFrame === 0) lastFrame = now;
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;

  ctx.clearRect(0, 0, width, height);

  for (const ring of rings) {
    ring.age += dt;
    drawRing(ctx, ring);
  }
  rings = rings.filter((ring) => ring.age < ring.duration);

  const alive: Particle[] = [];
  for (const p of particles) {
    if (p.delay > 0) {
      p.delay -= dt;
      alive.push(p);
      continue;
    }
    p.age += dt;
    if (p.age >= p.maxLife) continue;

    const damping = Math.exp(-p.drag * dt);
    p.vx *= damping;
    p.vy *= damping;
    p.vy += p.gravity * dt;
    const drift = p.wobble ? Math.sin(p.age * p.wobbleSpeed + p.wobblePhase) * p.wobble : 0;
    p.x += (p.vx + drift) * dt;
    p.y += p.vy * dt;
    p.rotation += p.spin * dt;
    p.flip += p.flipSpeed * dt;

    const lifeLeft = p.maxLife - p.age;
    const fade = p.shape === 'spark' ? Math.min(1, lifeLeft / 0.35) : Math.min(1, lifeLeft / 0.55);
    const alpha = Math.max(0, fade);

    if (p.y > height + 60 || p.x < -80 || p.x > width + 80) continue;
    if (alpha > 0.01) drawParticle(ctx, p, alpha);
    alive.push(p);
  }
  particles = alive;

  if (particles.length === 0 && rings.length === 0) {
    teardown();
    return;
  }
  rafId = window.requestAnimationFrame(frame);
}

/**
 * Celebratory confetti burst on a shared temporary canvas overlay.
 * Paper pieces, curled ribbons, triangles and additive sparkles fan out from
 * the origin, with a soft shockwave ring and a short delayed second pop.
 * Respects prefers-reduced-motion.
 */
export function fireConfetti(origin: { x: number; y: number } = { x: 0.5, y: 0.35 }): void {
  if (typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = ensureCanvas();
  if (!ctx) return;

  const ox = width * origin.x;
  const oy = height * origin.y;

  // Main fan upward, then a lighter delayed pop for a layered double-burst.
  spawnFan(ox, oy, 96, {
    speedMin: 300,
    speedMax: 980,
    spread: Math.PI * 1.05,
    aim: -Math.PI / 2,
    sparkRatio: 0.1,
  });
  spawnFan(ox, oy, 42, {
    speedMin: 170,
    speedMax: 620,
    spread: Math.PI * 1.6,
    aim: -Math.PI / 2,
    delay: 0.16,
    sparkRatio: 0.16,
  });

  rings.push(
    {
      x: ox,
      y: oy,
      age: 0,
      duration: 0.55,
      startRadius: 16,
      endRadius: 230,
      color: 'rgba(255, 255, 255, 0.9)',
      width: 3,
    },
    {
      x: ox,
      y: oy,
      age: 0,
      duration: 0.72,
      startRadius: 24,
      endRadius: 330,
      color: 'rgba(255, 107, 181, 0.75)',
      width: 2,
    },
  );

  if (!rafId) {
    lastFrame = 0;
    rafId = window.requestAnimationFrame(frame);
  }
}

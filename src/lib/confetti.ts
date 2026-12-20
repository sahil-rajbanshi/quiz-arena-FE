const COLORS = ['#7c6cff', '#4cc9f0', '#ffd166', '#ff6bb5', '#3ddc97', '#ff5d7a', '#ffffff'];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  spin: number;
  color: string;
  shape: 'rect' | 'circle';
  life: number;
}

/**
 * Small dependency-free confetti burst on a temporary canvas overlay.
 * Respects prefers-reduced-motion.
 */
export function fireConfetti(origin: { x: number; y: number } = { x: 0.5, y: 0.35 }): void {
  if (typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const canvas = document.createElement('canvas');
  canvas.style.cssText =
    'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999';
  document.body.appendChild(canvas);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }
  const context = ctx;
  context.scale(dpr, dpr);

  const ox = width * origin.x;
  const oy = height * origin.y;
  const count = 150;
  const particles: Particle[] = Array.from({ length: count }, () => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.15;
    const speed = 7 + Math.random() * 12;
    return {
      x: ox + (Math.random() - 0.5) * 80,
      y: oy + (Math.random() - 0.5) * 20,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 5 + Math.random() * 6,
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      shape: Math.random() > 0.35 ? 'rect' : 'circle',
      life: 1,
    };
  });

  const start = performance.now();
  const duration = 3200;

  function frame(now: number) {
    const elapsed = now - start;
    const progress = elapsed / duration;
    if (progress >= 1) {
      canvas.remove();
      return;
    }
    context.clearRect(0, 0, width, height);

    for (const p of particles) {
      p.vy += 0.32; // gravity
      p.vx *= 0.992;
      p.vy *= 0.992;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.spin;
      p.life = Math.max(0, 1 - Math.max(0, progress - 0.65) / 0.35);

      context.save();
      context.globalAlpha = p.life;
      context.translate(p.x, p.y);
      context.rotate(p.rotation);
      context.fillStyle = p.color;
      if (p.shape === 'rect') {
        context.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      } else {
        context.beginPath();
        context.arc(0, 0, p.size / 2.4, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

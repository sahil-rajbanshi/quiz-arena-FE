/**
 * Lightweight CSS-only stand-in for the WebGL arena core. Used while the
 * Three.js chunk loads, when WebGL is unavailable, and for reduced-motion users.
 */
export function ArenaCoreFallback() {
  return (
    <div className="arena-fallback" aria-hidden="true">
      <span className="arena-fallback__glow" />
      <span className="arena-fallback__orbit arena-fallback__orbit--a" />
      <span className="arena-fallback__orbit arena-fallback__orbit--b" />
      <span className="arena-fallback__orbit arena-fallback__orbit--c" />
      <span className="arena-fallback__core" />
      <span className="arena-fallback__spark arena-fallback__spark--a" />
      <span className="arena-fallback__spark arena-fallback__spark--b" />
      <span className="arena-fallback__spark arena-fallback__spark--c" />
      <span className="arena-fallback__spark arena-fallback__spark--d" />
    </div>
  );
}

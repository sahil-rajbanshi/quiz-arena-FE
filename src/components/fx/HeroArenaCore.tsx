import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import * as THREE from 'three';
import {
  animate,
  createTimeline,
  stagger,
  type JSAnimation,
  type Timeline,
} from 'animejs';
import 'animejs/adapters/three';
import { cancelAnimation, prefersReducedMotion } from '../../lib/motion';
import { ArenaCoreFallback } from './ArenaCoreFallback';

const CORE_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform float uAmp;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vPos;
  varying float vWave;

  float wav(vec3 p) {
    return sin(p.x * 1.9 + p.y * 1.3) * 0.5
      + sin(p.y * 2.3 + p.z * 1.7) * 0.3
      + sin(p.z * 2.1 + p.x * 1.1) * 0.2;
  }

  void main() {
    vec3 n = normalize(position);
    float w = wav(n * 2.2 + vec3(0.0, uTime * 0.34, uTime * 0.22));
    float w2 = wav(n * 4.4 - vec3(uTime * 0.28, 0.0, uTime * 0.17));
    float disp = (w * 0.062 + w2 * 0.026) * uAmp
      + 0.042 * sin(uTime * 2.1 + n.y * 4.2)
      + uPulse * 0.14;
    vec3 p = position + n * disp;
    vWave = w * 0.66 + w2 * 0.34;
    vPos = p;
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const CORE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform float uReveal;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vPos;
  varying float vWave;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vView);
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.35);
    float flow = 0.5 + 0.5 * sin(vPos.y * 4.2 + vPos.x * 2.6 + uTime * 1.2 + vWave * 3.3);
    float veins = pow(0.5 + 0.5 * sin(vPos.z * 6.0 - vPos.y * 3.0 + uTime * 0.85 + vWave * 2.0), 3.0);
    vec3 base = mix(uColorA, uColorB, smoothstep(0.12, 0.9, flow));
    base = mix(base, uColorC, veins * 0.45 + fres * 0.35);
    vec3 L = normalize(vec3(0.45, 0.85, 0.75));
    float diff = max(dot(N, L), 0.0);
    float spec = pow(max(dot(reflect(-L, N), V), 0.0), 28.0);
    vec3 col = base * (0.42 + diff * 0.85) + uColorC * fres * 0.9
      + vec3(1.0, 0.92, 1.0) * spec * 0.62;
    col += uColorB * uPulse * (0.3 + fres * 0.5);
    float alpha = clamp(uReveal * (0.94 + fres * 0.06), 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const TOKEN_DEFS = [
  { kind: 'octa', color: '#a897ff', edge: '#e2dcff', radius: 2.32, speed: 0.42, phase: 0.4, tiltX: 0.32, tiltZ: 0.24 },
  { kind: 'box', color: '#4cc9f0', edge: '#d7f7ff', radius: 2.56, speed: -0.34, phase: 2.2, tiltX: -0.44, tiltZ: 0.36 },
  { kind: 'tetra', color: '#ff6bb5', edge: '#ffe0f1', radius: 2.18, speed: 0.52, phase: 3.8, tiltX: 0.56, tiltZ: -0.28 },
  { kind: 'icosa', color: '#ffd166', edge: '#fff2cf', radius: 2.72, speed: -0.28, phase: 5.1, tiltX: -0.24, tiltZ: -0.42 },
  { kind: 'dodeca', color: '#3ddc97', edge: '#d5ffee', radius: 2.42, speed: 0.37, phase: 1.3, tiltX: 0.22, tiltZ: 0.5 },
] as const;

const RING_DEFS = [
  { radius: 2.95, tube: 0.014, color: '#8b7bff', opacity: 0.62, rx: 1.16, ry: 0.15, rz: 0.2, speed: 0.24 },
  { radius: 3.22, tube: 0.011, color: '#ff6bb5', opacity: 0.5, rx: -1.02, ry: 0.62, rz: 0.5, speed: -0.18 },
  { radius: 3.48, tube: 0.009, color: '#4cc9f0', opacity: 0.42, rx: 0.42, ry: -0.55, rz: -0.4, speed: 0.14 },
] as const;

function makeGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.22, 'rgba(255,255,255,0.72)');
    gradient.addColorStop(0.5, 'rgba(255,255,255,0.2)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeDotTexture(): THREE.CanvasTexture {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.35, 'rgba(255,255,255,0.8)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function tokenGeometry(kind: (typeof TOKEN_DEFS)[number]['kind']): THREE.BufferGeometry {
  switch (kind) {
    case 'box':
      return new THREE.BoxGeometry(0.3, 0.3, 0.3);
    case 'tetra':
      return new THREE.TetrahedronGeometry(0.28, 0);
    case 'icosa':
      return new THREE.IcosahedronGeometry(0.24, 0);
    case 'dodeca':
      return new THREE.DodecahedronGeometry(0.25, 0);
    case 'octa':
    default:
      return new THREE.OctahedronGeometry(0.28, 0);
  }
}

function createDotsShell(count: number, radius: number): THREE.BufferGeometry {
  const positions = new Float32Array(count * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    positions[i * 3] = Math.cos(theta) * r * radius;
    positions[i * 3 + 1] = y * radius;
    positions[i * 3 + 2] = Math.sin(theta) * r * radius;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geometry;
}

export default function HeroArenaCore() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const pulseRef = useRef<(() => void) | null>(null);
  const [mode, setMode] = useState<'loading' | 'ready' | 'fallback'>(() =>
    prefersReducedMotion() ? 'fallback' : 'loading',
  );
  const [ripple, setRipple] = useState<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    if (mode === 'fallback') return;
    const wrap = wrapRef.current;
    const mount = mountRef.current;
    if (!wrap || !mount) return;

    let disposed = false;
    let renderer: THREE.WebGLRenderer | null = null;
    let frameId = 0;
    let resizeObserver: ResizeObserver | null = null;
    let visibilityObserver: IntersectionObserver | null = null;
    let autoPulseTimer = 0;
    let introTimeline: Timeline | null = null;
    let pulseTimeline: Timeline | null = null;
    const idleAnimations: JSAnimation[] = [];
    const disposables: { dispose: () => void }[] = [];

    const track = <T extends { dispose: () => void }>(resource: T): T => {
      disposables.push(resource);
      return resource;
    };

    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setMode('fallback');
      return;
    }

    const canvas = renderer.domElement;
    canvas.className = 'arena-core__canvas';
    canvas.setAttribute('aria-hidden', 'true');
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    const isCompact = window.innerWidth < 720;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCompact ? 1.5 : 2));
    mount.appendChild(canvas);

    const onContextLost = (event: Event) => {
      event.preventDefault();
      if (disposed) return;
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearInterval(autoPulseTimer);
      introTimeline?.revert();
      pulseTimeline?.revert();
      idleAnimations.forEach(cancelAnimation);
      renderer?.dispose();
      canvas.remove();
      setMode('fallback');
    };
    canvas.addEventListener('webglcontextlost', onContextLost, false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
    camera.position.set(0, 0, 11.4);
    camera.lookAt(0, 0, 0);

    const arena = new THREE.Group();
    scene.add(arena);

    const glowTexture = track(makeGlowTexture());
    const dotTexture = track(makeDotTexture());

    // ---- Lights for the faceted answer tokens ----
    scene.add(new THREE.AmbientLight(0x8c82ff, 1.15));
    const lightA = new THREE.PointLight(0x8b7bff, 42, 22, 2);
    lightA.position.set(4, 3, 5);
    scene.add(lightA);
    const lightB = new THREE.PointLight(0xff6bb5, 34, 22, 2);
    lightB.position.set(-4.5, -2.5, 4);
    scene.add(lightB);
    const lightC = new THREE.PointLight(0x4cc9f0, 26, 18, 2);
    lightC.position.set(0, 4.5, -3);
    scene.add(lightC);

    // ---- Halo behind the core ----
    const halo = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: 0x7b66ff,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    halo.position.set(0, 0, -1.2);
    halo.scale.setScalar(0.6);
    arena.add(halo);

    const haloPink = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: 0xff5aae,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    haloPink.position.set(1.2, -0.8, -1.5);
    haloPink.scale.setScalar(0.4);
    arena.add(haloPink);

    // ---- Core group: shader orb + wire cage + dot shell ----
    const coreGroup = new THREE.Group();
    arena.add(coreGroup);

    const coreMaterial = track(
      new THREE.ShaderMaterial({
        vertexShader: CORE_VERTEX,
        fragmentShader: CORE_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uPulse: { value: 0 },
          uAmp: { value: 1 },
          uReveal: { value: 0 },
          uColorA: { value: new THREE.Color('#573dff') },
          uColorB: { value: new THREE.Color('#ff4aa8') },
          uColorC: { value: new THREE.Color('#52e7ff') },
        },
        transparent: true,
        depthWrite: true,
      }),
    );
    const coreGeometry = track(new THREE.IcosahedronGeometry(1.34, 14));
    const coreMesh = new THREE.Mesh(coreGeometry, coreMaterial);
    coreMesh.scale.setScalar(0.001);
    coreGroup.add(coreMesh);

    const cageMaterial = track(
      new THREE.MeshBasicMaterial({
        color: 0x9a8bff,
        wireframe: true,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const cageGeometry = track(new THREE.IcosahedronGeometry(1.92, 1));
    const cage = new THREE.Mesh(cageGeometry, cageMaterial);
    cage.scale.setScalar(0.001);
    coreGroup.add(cage);

    const dotsMaterial = track(
      new THREE.PointsMaterial({
        size: 0.065,
        map: dotTexture,
        color: 0xd9d2ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    const dotsGeometry = track(createDotsShell(isCompact ? 150 : 240, 2.18));
    const dotsShell = new THREE.Points(dotsGeometry, dotsMaterial);
    dotsShell.scale.setScalar(0.001);
    coreGroup.add(dotsShell);

    // ---- Orbit rings + satellites ----
    const rings: Array<{
      group: THREE.Group;
      mesh: THREE.Mesh;
      satellite: THREE.Mesh;
      speed: number;
      radius: number;
      phase: number;
    }> = [];
    const ringMeshes: THREE.Mesh[] = [];
    const satellites: THREE.Mesh[] = [];

    RING_DEFS.forEach((def, index) => {
      const group = new THREE.Group();
      group.rotation.set(def.rx, def.ry, def.rz);
      const material = track(
        new THREE.MeshBasicMaterial({
          color: def.color,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const geometry = track(new THREE.TorusGeometry(def.radius, def.tube, 10, 180));
      const mesh = new THREE.Mesh(geometry, material);
      mesh.scale.setScalar(0.3);
      group.add(mesh);

      const satelliteMaterial = track(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const satellite = new THREE.Mesh(track(new THREE.SphereGeometry(0.065, 12, 12)), satelliteMaterial);
      satellite.scale.setScalar(0.001);
      const satelliteGlow = new THREE.Sprite(
        track(
          new THREE.SpriteMaterial({
            map: glowTexture,
            color: def.color,
            transparent: true,
            opacity: 0.65,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
      satelliteGlow.scale.setScalar(0.75);
      satellite.add(satelliteGlow);
      group.add(satellite);

      arena.add(group);
      rings.push({ group, mesh, satellite, speed: def.speed, radius: def.radius, phase: index * 2.1 });
      ringMeshes.push(mesh);
      satellites.push(satellite);
    });

    // ---- Floating answer tokens ----
    const tokens: Array<{
      orbit: THREE.Group;
      mesh: THREE.Mesh;
      speed: number;
      phase: number;
      radius: number;
    }> = [];
    const tokenMeshes: THREE.Mesh[] = [];

    TOKEN_DEFS.forEach((def) => {
      const orbit = new THREE.Group();
      orbit.rotation.set(def.tiltX, def.phase, def.tiltZ);
      const geometry = track(tokenGeometry(def.kind));
      const material = track(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(def.color),
          emissive: new THREE.Color(def.color),
          emissiveIntensity: 0.42,
          metalness: 0.55,
          roughness: 0.24,
          flatShading: true,
        }),
      );
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(def.radius, 0, 0);
      mesh.scale.setScalar(0.001);
      mesh.add(
        new THREE.LineSegments(
          track(new THREE.EdgesGeometry(geometry)),
          track(
            new THREE.LineBasicMaterial({
              color: new THREE.Color(def.edge),
              transparent: true,
              opacity: 0.55,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            }),
          ),
        ),
      );
      const glow = new THREE.Sprite(
        track(
          new THREE.SpriteMaterial({
            map: glowTexture,
            color: new THREE.Color(def.color),
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
      glow.scale.setScalar(1.55);
      mesh.add(glow);
      orbit.add(mesh);
      arena.add(orbit);
      tokens.push({ orbit, mesh, speed: def.speed, phase: def.phase, radius: def.radius });
      tokenMeshes.push(mesh);
    });

    // ---- Click/timed shockwave ring ----
    const pulseRingMaterial = track(
      new THREE.MeshBasicMaterial({
        color: 0xa79bff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const pulseRing = new THREE.Mesh(
      track(new THREE.RingGeometry(1.55, 1.63, 96)),
      pulseRingMaterial,
    );
    pulseRing.position.z = 0.25;
    pulseRing.scale.setScalar(0.7);
    arena.add(pulseRing);

    // ---- Fit + render loop ----
    let width = 1;
    let height = 1;
    let targetZ = 8.6;
    let introDone = false;
    let pointerTargetX = 0;
    let pointerTargetY = 0;
    let pointerX = 0;
    let pointerY = 0;
    let inView = true;
    let elapsed = 0;
    let lastFrame = performance.now();

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      renderer?.setSize(width, height, false);
      const aspect = width / height;
      camera.aspect = aspect;
      targetZ = aspect < 1.02 ? 9.25 : width < 480 ? 7.75 : 8.55;
      if (introDone) camera.position.z = targetZ;
      camera.updateProjectionMatrix();
    };
    resize();

    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(wrap);

    visibilityObserver = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 },
    );
    visibilityObserver.observe(wrap);

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') {
        pointerTargetX = 0;
        pointerTargetY = 0;
        return;
      }
      const rect = wrap.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerTargetX = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
      pointerTargetY = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2));
    };
    const onPointerReset = () => {
      pointerTargetX = 0;
      pointerTargetY = 0;
    };
    wrap.addEventListener('pointermove', onPointerMove, { passive: true });
    wrap.addEventListener('pointerleave', onPointerReset, { passive: true });

    const renderFrame = (now: number) => {
      if (disposed) return;
      frameId = window.requestAnimationFrame(renderFrame);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
      lastFrame = now;
      elapsed += dt;

      if (!inView || document.hidden) return;

      pointerX += (pointerTargetX - pointerX) * Math.min(1, dt * 3.2);
      pointerY += (pointerTargetY - pointerY) * Math.min(1, dt * 3.2);

      coreGroup.rotation.y = elapsed * 0.11 + pointerX * 0.4;
      coreGroup.rotation.x = -0.08 + pointerY * 0.26;
      cage.rotation.y = -elapsed * 0.07;
      cage.rotation.x = elapsed * 0.03;
      dotsShell.rotation.y = elapsed * 0.045;
      dotsShell.rotation.z = elapsed * 0.018;

      coreMaterial.uniforms.uTime.value = elapsed;

      for (const ring of rings) {
        ring.group.rotation.z += dt * ring.speed;
        const angle = elapsed * ring.speed * 2.4 + ring.phase;
        ring.satellite.position.set(
          Math.cos(angle) * ring.radius,
          Math.sin(angle) * ring.radius,
          0,
        );
      }

      for (const token of tokens) {
        token.orbit.rotation.y = token.phase + elapsed * token.speed;
        token.mesh.position.y = Math.sin(elapsed * 1.25 + token.phase * 2.2) * 0.2;
        token.mesh.position.x = Math.cos(elapsed * 0.9 + token.phase) * 0.08;
      }

      camera.position.x += (pointerX * 0.42 - camera.position.x) * Math.min(1, dt * 2.6);
      camera.position.y += (-pointerY * 0.28 - camera.position.y) * Math.min(1, dt * 2.6);
      camera.lookAt(0, 0, 0);

      renderer?.render(scene, camera);
    };
    frameId = window.requestAnimationFrame(renderFrame);

    // ---- anime.js Three.js adapter timeline ----
    const startIdleSpins = () => {
      if (disposed) return;
      tokenMeshes.forEach((mesh, index) => {
        const spin = animate(mesh, {
          rotateY: 360,
          rotateX: 360,
          duration: 11500 + index * 1650,
          loop: true,
          ease: 'linear',
        });
        idleAnimations.push(spin);
      });
    };

    const triggerPulse = () => {
      if (disposed) return;
      if (pulseTimeline && !pulseTimeline.completed) pulseTimeline.revert();
      coreMaterial.uniforms.uPulse.value = 0;
      coreMesh.scale.setScalar(1);
      pulseRing.scale.setScalar(0.7);
      pulseRingMaterial.opacity = 0;

      pulseTimeline = createTimeline({
        onComplete: () => {
          pulseRingMaterial.opacity = 0;
          pulseTimeline = null;
        },
      })
        .add(coreMaterial, { uPulse: 1.55, duration: 190, ease: 'outQuad' }, 0)
        .add(coreMesh, { scale: 1.065, duration: 190, ease: 'outQuad' }, 0)
        .add(pulseRing, { scale: 3.7, duration: 1100, ease: 'outExpo' }, 0)
        .add(pulseRing, { opacity: [0.85, 0], duration: 1100, ease: 'outQuad' }, 0)
        .add(coreMaterial, { uPulse: 0, duration: 820, ease: 'outCubic' }, 210)
        .add(coreMesh, { scale: 1, duration: 900, ease: 'outElastic(1, 0.55)' }, 210);
    };
    pulseRef.current = triggerPulse;

    introTimeline = createTimeline({
      defaults: { ease: 'outExpo' },
      onComplete: () => {
        if (disposed) return;
        introDone = true;
        camera.position.z = targetZ;
        startIdleSpins();
      },
    })
      .add(camera, { z: targetZ, duration: 1800, ease: 'outExpo' }, 0)
      .add(coreMesh, { scale: 1, duration: 1650, ease: 'outElastic(1, 0.62)' }, 60)
      .add(coreMaterial, { uReveal: 1, duration: 1150, ease: 'outCubic' }, 0)
      .add(halo, { scale: 7.9, duration: 1700, ease: 'outExpo' }, 0)
      .add(halo, { opacity: 0.52, duration: 1300, ease: 'outCubic' }, 0)
      .add(haloPink, { scale: 5.8, duration: 1700, ease: 'outExpo' }, 180)
      .add(haloPink, { opacity: 0.34, duration: 1300, ease: 'outCubic' }, 180)
      .add(cage, { scale: 1, duration: 1300, ease: 'outExpo' }, 220)
      .add(cage, { opacity: 0.17, duration: 1100, ease: 'outCubic' }, 220)
      .add(dotsShell, { scale: 1, duration: 1300, ease: 'outExpo' }, 300)
      .add(dotsShell, { opacity: 0.7, duration: 1000, ease: 'outCubic' }, 300)
      .add(ringMeshes, { scale: 1, duration: 1200, delay: stagger(130), ease: 'outBack' }, 420)
      .add(satellites, { scale: 1, duration: 700, delay: stagger(120), ease: 'outBack' }, 800)
      .add(tokenMeshes, { scale: 1, duration: 1100, delay: stagger(105), ease: 'outBack' }, 620);
    ringMeshes.forEach((mesh, index) => {
      introTimeline?.add(
        mesh,
        { opacity: RING_DEFS[index].opacity, duration: 900, ease: 'outCubic' },
        420 + index * 110,
      );
    });

    autoPulseTimer = window.setInterval(() => {
      if (!disposed && inView && !document.hidden) triggerPulse();
    }, 6800);

    setMode('ready');

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearInterval(autoPulseTimer);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      wrap.removeEventListener('pointermove', onPointerMove);
      wrap.removeEventListener('pointerleave', onPointerReset);
      resizeObserver?.disconnect();
      visibilityObserver?.disconnect();
      if (introTimeline && !introTimeline.completed) introTimeline.revert();
      if (pulseTimeline && !pulseTimeline.completed) pulseTimeline.revert();
      idleAnimations.forEach(cancelAnimation);
      pulseRef.current = null;
      for (const resource of disposables) resource.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
      canvas.remove();
    };
    // Scene lifecycle is tied to the wrapper once; StrictMode-safe cleanup above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode === 'fallback']);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (mode !== 'ready' || event.pointerType === 'touch') return; // tap on touch would scroll-block; keep clicks desktop-only
    const rect = event.currentTarget.getBoundingClientRect();
    setRipple({
      id: Date.now(),
      x: ((event.clientX - rect.left) / rect.width) * 100,
      y: ((event.clientY - rect.top) / rect.height) * 100,
    });
    pulseRef.current?.();
  };

  const handleTouchCore = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (mode !== 'ready' || event.pointerType !== 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    setRipple({
      id: Date.now(),
      x: ((event.clientX - rect.left) / rect.width) * 100,
      y: ((event.clientY - rect.top) / rect.height) * 100,
    });
    pulseRef.current?.();
  };

  return (
    <div
      ref={wrapRef}
      className={`arena-core${mode === 'ready' ? ' is-ready' : ''}${mode === 'fallback' ? ' is-fallback' : ''}`}
      aria-hidden="true"
      onPointerDown={handlePointerDown}
      onPointerUp={handleTouchCore}
    >
      {mode !== 'ready' && <ArenaCoreFallback />}
      <div ref={mountRef} className="arena-core__mount" />
      {mode === 'ready' && <span className="arena-core__hint">Click the core</span>}
      {ripple && (
        <span
          key={ripple.id}
          className="arena-core__ripple"
          style={{ left: `${ripple.x}%`, top: `${ripple.y}%` }}
        />
      )}
    </div>
  );
}

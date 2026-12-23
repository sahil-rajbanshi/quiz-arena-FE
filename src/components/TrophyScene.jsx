import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { gsap } from 'gsap';

function makeTrophy() {
  const trophy = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({
    color: 0xf5af50,
    metalness: 0.55,
    roughness: 0.26,
  });
  const lightGold = new THREE.MeshStandardMaterial({
    color: 0xffda8a,
    metalness: 0.45,
    roughness: 0.24,
  });
  const copper = new THREE.MeshStandardMaterial({
    color: 0xa84628,
    metalness: 0.35,
    roughness: 0.36,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x64291e, metalness: 0.25, roughness: 0.4 });
  const add = (geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    trophy.add(mesh);
    return mesh;
  };
  const lathe = (points, material) =>
    add(
      new THREE.LatheGeometry(
        points.map(([x, y]) => new THREE.Vector2(x, y)),
        64,
      ),
      material,
    );
  const ring = (radius, tube, y, material) => {
    const mesh = add(new THREE.TorusGeometry(radius, tube, 10, 64), material, 0, y);
    mesh.rotation.x = Math.PI / 2;
  };

  // A hollow cup, turned foot and rolled rim catch the light from the stage.
  lathe(
    [
      [0.07, 0.03],
      [0.18, 0.07],
      [0.34, 0.17],
      [0.49, 0.35],
      [0.61, 0.62],
      [0.69, 0.94],
      [0.72, 1.18],
      [0.76, 1.2],
      [0.76, 1.27],
      [0.69, 1.27],
      [0.66, 1.17],
      [0.63, 0.95],
      [0.55, 0.64],
      [0.43, 0.4],
      [0.28, 0.23],
      [0.07, 0.15],
    ],
    gold,
  );
  ring(0.727, 0.027, 1.24, lightGold);
  ring(0.675, 0.018, 1.12, lightGold);
  lathe(
    [
      [0.04, -0.58],
      [0.34, -0.58],
      [0.35, -0.53],
      [0.29, -0.48],
      [0.17, -0.39],
      [0.13, -0.2],
      [0.17, -0.06],
      [0.22, 0.02],
      [0.15, 0.08],
    ],
    gold,
  );
  ring(0.32, 0.025, -0.53, lightGold);
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.68, 1.03, 0),
      new THREE.Vector3(side * 1.02, 1.08, 0),
      new THREE.Vector3(side * 1.12, 0.83, 0),
      new THREE.Vector3(side * 0.98, 0.52, 0),
      new THREE.Vector3(side * 0.52, 0.36, 0),
    ]);
    add(new THREE.TubeGeometry(curve, 36, 0.073, 10, false), gold);
  }

  // Fine fluting follows the cup's curved lower surface.
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const points = [
      [0.2, 0.37],
      [0.35, 0.495],
      [0.5, 0.565],
      [0.62, 0.615],
    ];
    const curve = new THREE.CatmullRomCurve3(
      points.map(
        ([y, radius]) => new THREE.Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius),
      ),
    );
    add(new THREE.TubeGeometry(curve, 12, 0.009, 5, false), lightGold);
  }

  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 ? 0.13 : 0.29;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) star.moveTo(x, y);
    else star.lineTo(x, y);
  }
  star.closePath();
  const emblem = new THREE.ExtrudeGeometry(star, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  // Wrap the badge around the bowl so its edges remain visible at an angle.
  const vertices = emblem.attributes.position;
  const profile = [
    [0.35, 0.49],
    [0.62, 0.61],
    [0.94, 0.69],
    [1.18, 0.72],
  ];
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i);
    const y = vertices.getY(i) + 0.82;
    const upper = profile.findIndex(([height]) => height >= y);
    const end = upper < 1 ? (upper === 0 ? 1 : profile.length - 1) : upper;
    const [y0, r0] = profile[end - 1];
    const [y1, r1] = profile[end];
    const radius = r0 + (r1 - r0) * ((y - y0) / (y1 - y0));
    vertices.setXYZ(
      i,
      x,
      y,
      Math.sqrt(Math.max(0, radius * radius - x * x)) + vertices.getZ(i) + 0.012,
    );
  }
  emblem.computeVertexNormals();
  add(emblem, copper);

  const base = (top, bottom, height, y, material, sx = 1, sz = 1) => {
    const mesh = add(new THREE.CylinderGeometry(top, bottom, height, 64), material, 0, y);
    mesh.scale.set(sx, 1, sz);
  };
  base(0.53, 0.6, 0.13, -0.63, gold);
  base(0.7, 0.72, 0.18, -0.78, copper, 1.1, 0.9);
  base(0.72, 0.73, 0.035, -0.69, lightGold, 1.1, 0.9);
  base(0.94, 1.02, 0.21, -0.97, dark, 1.1, 0.9);
  base(1.02, 1.05, 0.055, -1.1, copper, 1.1, 0.9);
  base(0.95, 0.96, 0.035, -0.86, gold, 1.1, 0.9);
  return trophy;
}

export default function TrophyScene({ onReady }) {
  const mount = useRef(null);
  useEffect(() => {
    const element = mount.current;
    if (!element) return;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
      });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    element.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-2, 2, 1.75, -1.75, 0.1, 40);
    camera.position.set(3.1, 2.2, 7.4);
    camera.lookAt(0, 0.05, 0);
    const trophy = makeTrophy();
    scene.add(trophy);
    scene.add(new THREE.HemisphereLight(0xffe5b9, 0xe88861, 1.7));
    const light = (color, intensity, x, y, z) => {
      const source = new THREE.DirectionalLight(color, intensity);
      source.position.set(x, y, z);
      scene.add(source);
    };
    light(0xffe0a3, 3.4, 3, 5, 4);
    light(0xffa46d, 2.6, -3, 2, -3);
    light(0xffe9c7, 1.1, -3, 1, 4);

    const render = () => renderer.render(scene, camera);
    const resize = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (!width || !height) return;
      const aspect = width / height;
      const halfHeight = Math.max(1.67, 1.8 / aspect);
      camera.left = -halfHeight * aspect;
      camera.right = halfHeight * aspect;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      render();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    onReady(true);

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let entrance;
    const resetMotion = () => {
      entrance?.kill();
      gsap.killTweensOf(trophy.rotation);
      gsap.killTweensOf(trophy.position);
      trophy.rotation.set(0, 0, 0);
      trophy.position.set(0, 0, 0);
      if (!motion.matches) {
        entrance = gsap
          .timeline({ onUpdate: render })
          .fromTo(trophy.rotation, { y: -0.24 }, { y: 0, duration: 0.95, ease: 'power3.out' }, 0)
          .fromTo(trophy.position, { y: -0.09 }, { y: 0, duration: 0.95, ease: 'power3.out' }, 0);
      }
      render();
    };
    const move = (event) => {
      if (motion.matches || entrance?.isActive()) return;
      const bounds = element.getBoundingClientRect();
      const x = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
      gsap.to(trophy.rotation, {
        y: x * 0.19,
        duration: 0.45,
        ease: 'power2.out',
        overwrite: true,
        onUpdate: render,
      });
    };
    const leave = () => {
      if (motion.matches) return;
      gsap.to(trophy.rotation, {
        y: 0,
        duration: 0.65,
        ease: 'power2.out',
        overwrite: true,
        onUpdate: render,
      });
    };
    const lost = (event) => {
      event.preventDefault();
      onReady(false);
    };
    const restored = () => {
      resize();
      onReady(true);
    };
    resetMotion();
    motion.addEventListener('change', resetMotion);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerleave', leave);
    renderer.domElement.addEventListener('webglcontextlost', lost);
    renderer.domElement.addEventListener('webglcontextrestored', restored);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', resetMotion);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerleave', leave);
      renderer.domElement.removeEventListener('webglcontextlost', lost);
      renderer.domElement.removeEventListener('webglcontextrestored', restored);
      entrance?.kill();
      gsap.killTweensOf(trophy.rotation);
      gsap.killTweensOf(trophy.position);
      const materials = new Set();
      trophy.traverse((object) => {
        object.geometry?.dispose();
        if (object.material) materials.add(object.material);
      });
      materials.forEach((material) => material.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [onReady]);
  return <div className="arena-stage-canvas" ref={mount} />;
}

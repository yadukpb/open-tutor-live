import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
export type TutorMood = "ready" | "speaking" | "listening" | "encouraging";
/** Original procedural character. Speech motion is state-driven, not phoneme lip-sync. */
export function Avatar({
  mood,
  reduced,
}: {
  mood: TutorMood;
  reduced: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const current = useRef(mood);
  current.current = mood;
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
    renderer.setClearColor(0x000000, 0);
    container.append(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 0.1, 7);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9aab99, 3));
    const light = new THREE.DirectionalLight(0xffeedb, 4);
    light.position.set(3, 4, 5);
    scene.add(light);
    const group = new THREE.Group();
    scene.add(group);
    const mesh = (
      geometry: THREE.BufferGeometry,
      color: number,
      position: [number, number, number],
      scale: [number, number, number] = [1, 1, 1],
    ) => {
      const m = new THREE.Mesh(
        geometry,
        new THREE.MeshStandardMaterial({ color, roughness: 0.6 }),
      );
      m.position.set(...position);
      m.scale.set(...scale);
      group.add(m);
      return m;
    };
    const sphere = () => new THREE.SphereGeometry(1, 40, 32);
    mesh(sphere(), 0x1e6662, [0, -1.15, 0], [1.05, 0.9, 0.55]);
    mesh(sphere(), 0xefbe9a, [0, -0.45, 0.12], [0.27, 0.45, 0.26]);
    mesh(sphere(), 0xf4c6a3, [0, 0.35, 0], [0.76, 0.92, 0.66]);
    mesh(sphere(), 0xe8ad87, [-0.75, 0.25, 0], [0.13, 0.22, 0.14]);
    mesh(sphere(), 0xe8ad87, [0.75, 0.25, 0], [0.13, 0.22, 0.14]);
    // Sculpted hair cap and a swept fringe.
    mesh(sphere(), 0x302c32, [0, 0.89, -0.13], [0.78, 0.55, 0.67]);
    mesh(
      sphere(),
      0x302c32,
      [-0.29, 1.05, 0.35],
      [0.56, 0.3, 0.35],
    ).rotation.z = -0.25;
    mesh(sphere(), 0x302c32, [0.4, 0.99, 0.35], [0.35, 0.22, 0.3]).rotation.z =
      -0.35;
    const eyes: THREE.Mesh[] = [];
    for (const x of [-0.28, 0.28]) {
      mesh(sphere(), 0xfffbf2, [x, 0.43, 0.588], [0.16, 0.19, 0.06]);
      eyes.push(
        mesh(sphere(), 0x293b38, [x, 0.43, 0.645], [0.075, 0.1, 0.035]),
      );
      mesh(
        sphere(),
        0xffffff,
        [x - 0.022, 0.465, 0.677],
        [0.022, 0.026, 0.012],
      );
      mesh(
        new THREE.CapsuleGeometry(0.025, 0.23, 4, 12),
        0x40313a,
        [x, 0.72, 0.58],
        [1, 1, 1],
      ).rotation.z = Math.PI / 2;
    }
    mesh(sphere(), 0xeeb08c, [0, 0.2, 0.65], [0.11, 0.15, 0.12]);
    const mouth = mesh(
      sphere(),
      0x8b4644,
      [0, -0.04, 0.6],
      [0.19, 0.045, 0.055],
    );
    mesh(sphere(), 0xe6a18d, [-0.46, 0.1, 0.51], [0.12, 0.065, 0.03]);
    mesh(sphere(), 0xe6a18d, [0.46, 0.1, 0.51], [0.12, 0.065, 0.03]);
    let raf = 0;
    let disposed = false;
    const start = performance.now();
    const resize = () => {
      const { width, height } = container.getBoundingClientRect();
      renderer.setSize(width, height);
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();
    const lost = (e: Event) => {
      e.preventDefault();
      setFailed(true);
    };
    renderer.domElement.addEventListener("webglcontextlost", lost);
    function frame() {
      if (disposed) return;
      const t = (performance.now() - start) / 1000;
      if (!document.hidden) {
        group.rotation.y = reduced ? 0 : Math.sin(t * 0.5) * 0.09;
        group.rotation.z = reduced ? 0 : Math.sin(t * 0.7) * 0.015;
        group.position.y = reduced ? 0 : Math.sin(t * 1.2) * 0.025;
        const speaking = current.current === "speaking";
        mouth.scale.y =
          speaking && !reduced
            ? 0.045 + Math.abs(Math.sin(t * 12)) * 0.12
            : 0.045;
        mouth.scale.x = current.current === "encouraging" ? 0.24 : 0.19;
        const blink = !reduced && t % 4.8 > 4.65;
        for (const eye of eyes) eye.scale.y = blink ? 0.012 : 0.1;
        renderer.render(scene, camera);
      }
      raf = requestAnimationFrame(frame);
    }
    frame();
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const materials = Array.isArray(o.material)
            ? o.material
            : [o.material];
          materials.forEach((m) => m.dispose());
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [reduced]);
  return (
    <div
      className="avatar-canvas"
      ref={host}
      role="img"
      aria-label={`Milo, your tutor, ${mood}`}
      style={failed ? { background: "#e2eee7" } : undefined}
    >
      {failed && (
        <div className="avatar-fallback" aria-hidden="true">
          ◡
        </div>
      )}
    </div>
  );
}

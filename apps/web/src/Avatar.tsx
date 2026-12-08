import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
export type TutorMood = "ready" | "speaking" | "listening" | "encouraging";
export type MouthCue = "rest" | "open" | "wide" | "round" | "closed";
/** An original, locally rendered 3D character. Mouth cues follow browser speech boundaries when available. */
export function Avatar({
  mood,
  reduced,
  mouthCue = "rest",
}: {
  mood: TutorMood;
  reduced: boolean;
  mouthCue?: MouthCue;
}) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef({ mood, mouthCue });
  state.current = { mood, mouthCue };
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "low-power",
      });
    } catch {
      setFailed(true);
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    renderer.setClearColor(0x000000, 0);
    container.append(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
    camera.position.set(0, 0.03, 6.9);
    scene.add(new THREE.HemisphereLight(0xfff8eb, 0x8aa8a1, 3.1));
    const key = new THREE.DirectionalLight(0xffe6c8, 3.2);
    key.position.set(-3, 5, 5);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xb5eee0, 1.5);
    fill.position.set(3, 2, -1);
    scene.add(fill);
    const root = new THREE.Group();
    scene.add(root);
    const body = new THREE.Group();
    root.add(body);
    const head = new THREE.Group();
    root.add(head);
    const face = new THREE.Group();
    head.add(face);
    const sphere = new THREE.SphereGeometry(1, 32, 24);
    const make = (
      parent: THREE.Group,
      color: number,
      pos: [number, number, number],
      scale: [number, number, number],
      roughness = 0.75,
    ) => {
      const object = new THREE.Mesh(
        sphere,
        new THREE.MeshStandardMaterial({ color, roughness }),
      );
      object.position.set(...pos);
      object.scale.set(...scale);
      parent.add(object);
      return object;
    };
    const skin = 0xdba981,
      shadowSkin = 0xc88e6f,
      hair = 0x292a2d,
      shirt = 0x205e59;
    // A bust with separate neck and shoulders makes breathing and nodding legible.
    make(body, shirt, [0, -1.25, 0], [1.05, 0.68, 0.48]);
    make(body, 0x34766d, [0, -0.82, 0.3], [0.35, 0.24, 0.2]);
    make(body, skin, [0, -0.66, 0], [0.25, 0.38, 0.25]);
    const arms = [-1, 1].map((side) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.78, -0.94, 0);
      body.add(arm);
      make(arm, shirt, [side * 0.18, -0.26, 0], [0.27, 0.48, 0.31]);
      make(arm, skin, [side * 0.33, -0.58, 0.14], [0.16, 0.19, 0.13]);
      return arm;
    });
    make(head, skin, [0, 0.28, 0], [0.72, 0.87, 0.63]);
    make(head, shadowSkin, [-0.71, 0.14, 0], [0.115, 0.19, 0.14]);
    make(head, shadowSkin, [0.71, 0.14, 0], [0.115, 0.19, 0.14]);
    make(head, hair, [0, 0.89, -0.14], [0.74, 0.44, 0.64]);
    make(head, hair, [-0.31, 1.01, 0.31], [0.43, 0.24, 0.36]).rotation.z =
      -0.22;
    make(head, hair, [0.12, 1.02, 0.39], [0.44, 0.19, 0.33]).rotation.z = 0.15;
    make(head, hair, [0.49, 0.88, 0.23], [0.25, 0.25, 0.4]);
    make(head, hair, [-0.61, 0.52, -0.04], [0.12, 0.37, 0.38]);
    make(head, hair, [0.61, 0.52, -0.04], [0.12, 0.37, 0.38]);
    const brows: THREE.Mesh[] = [],
      lids: THREE.Mesh[] = [],
      pupils: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const x = side * 0.275;
      make(face, 0xfff8ef, [x, 0.37, 0.555], [0.153, 0.125, 0.052], 0.35);
      const pupil = make(
        face,
        0x283c39,
        [x, 0.37, 0.608],
        [0.066, 0.079, 0.032],
        0.32,
      );
      pupils.push(pupil);
      make(
        face,
        0xffffff,
        [x - 0.022, 0.405, 0.638],
        [0.018, 0.021, 0.009],
        0.2,
      );
      const lid = make(face, skin, [x, 0.49, 0.6], [0.17, 0.01, 0.045]);
      lids.push(lid);
      const brow = make(face, hair, [x, 0.64, 0.535], [0.17, 0.027, 0.04]);
      brows.push(brow);
      make(face, 0xe2a080, [side * 0.47, 0.055, 0.49], [0.12, 0.045, 0.019]);
    }
    make(face, shadowSkin, [0, 0.17, 0.61], [0.09, 0.15, 0.11]);
    make(face, skin, [0, 0.205, 0.692], [0.082, 0.1, 0.065]);
    const mouth = make(face, 0x6e3a3b, [0, -0.12, 0.595], [0.16, 0.018, 0.041]);
    const lowerLip = make(
      face,
      0xb97570,
      [0, -0.177, 0.596],
      [0.16, 0.024, 0.028],
    );
    const teeth = make(
      face,
      0xfff4e5,
      [0, -0.105, 0.632],
      [0.12, 0.012, 0.013],
      0.3,
    );
    const chin = make(face, shadowSkin, [0, -0.31, 0.5], [0.2, 0.025, 0.025]);
    let raf = 0,
      disposed = false,
      mouthAmount = 0.02,
      smile = 0,
      gaze = 0;
    const start = performance.now();
    const resize = () => {
      const r = container.getBoundingClientRect();
      renderer.setSize(Math.max(1, r.width), Math.max(1, r.height));
      camera.aspect = r.width / Math.max(1, r.height);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();
    const lost = (event: Event) => {
      event.preventDefault();
      setFailed(true);
    };
    renderer.domElement.addEventListener("webglcontextlost", lost);
    function frame() {
      if (disposed) return;
      const t = (performance.now() - start) / 1000,
        { mood, mouthCue } = state.current;
      const speaking = mood === "speaking",
        listening = mood === "listening",
        happy = mood === "encouraging";
      const breath = reduced ? 0 : Math.sin(t * 1.55) * 0.025;
      body.scale.y = 1 + breath;
      body.rotation.z = reduced ? 0 : Math.sin(t * 0.68) * 0.012;
      head.rotation.y = reduced
        ? 0
        : Math.sin(t * 0.65) * 0.09 + (listening ? -0.045 : 0);
      head.rotation.x = reduced
        ? 0
        : Math.sin(t * 0.91) * 0.045 + (listening ? -0.035 : 0);
      head.rotation.z = reduced
        ? 0
        : Math.sin(t * 0.78) * 0.025 + (happy ? -0.04 : 0);
      head.position.y = reduced ? 0 : Math.sin(t * 1.55) * 0.018;
      arms[0].rotation.z = reduced ? 0 : Math.sin(t * 0.66) * 0.025;
      arms[1].rotation.z = reduced
        ? 0
        : -Math.sin(t * 0.66) * 0.025 -
          (speaking ? Math.sin(t * 2.1) * 0.06 : 0);
      const blinkPhase = t % 4.4,
        blink = !reduced && blinkPhase > 4.19 && blinkPhase < 4.35;
      lids.forEach((l) => {
        l.scale.y = blink ? 0.12 : 0.01;
        l.position.y = blink ? 0.39 : 0.49;
      });
      const browLift = happy ? 0.045 : listening ? 0.025 : speaking ? 0.012 : 0;
      brows.forEach((b, i) => {
        b.position.y =
          0.64 +
          browLift +
          (speaking && !reduced ? Math.sin(t * 2.1 + i) * 0.012 : 0);
        b.rotation.z =
          (i === 0 ? -0.08 : 0.08) + (happy ? (i === 0 ? -0.08 : 0.08) : 0);
      });
      gaze += ((listening ? -0.025 : 0) - gaze) * 0.06;
      pupils.forEach((p, index) => {
        const center = index === 0 ? -0.275 : 0.275;
        p.position.x += (center + gaze - p.position.x) * 0.08;
      });
      const cueAmount =
        mouthCue === "open"
          ? 0.17
          : mouthCue === "wide"
            ? 0.105
            : mouthCue === "round"
              ? 0.14
              : mouthCue === "closed"
                ? 0.015
                : 0.06;
      const target = speaking
        ? mouthCue === "rest" && !reduced
          ? 0.035 + Math.abs(Math.sin(t * 9) * Math.sin(t * 3.1)) * 0.13
          : cueAmount
        : 0.018;
      mouthAmount += (target - mouthAmount) * 0.32;
      smile += ((happy ? 1 : 0) - smile) * 0.1;
      mouth.scale.y = mouthAmount;
      mouth.scale.x =
        mouthCue === "round" && speaking ? 0.1 : 0.16 + smile * 0.035;
      lowerLip.position.y = -0.165 - mouthAmount * 0.5;
      lowerLip.scale.x = mouth.scale.x;
      teeth.visible = speaking && mouthAmount > 0.07;
      chin.position.y = -0.31 - mouthAmount * 0.13;
      renderer.render(scene, camera);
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

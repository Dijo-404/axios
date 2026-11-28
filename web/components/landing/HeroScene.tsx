"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Float, Lightformer, Line, MeshTransmissionMaterial, RoundedBox } from "@react-three/drei";
import { Color, MathUtils, Vector3, type Group, type MeshBasicMaterial } from "three";
import { TRIP_END, TRIP_START, tripScroll } from "./heroTrip";

const CREAM = new Color("#fffaf0");
const INK = "#0a0a0a";
const CORAL = "#ff7759";
const MINT = "#a4d4c5";

// Pointer in -1..1 over the whole window (the canvas only sees events over itself).
const pointer = { x: 0, y: 0 };

/** Fraction of the first screen scrolled, 0..1: drives the slab turn, the core's trip and the shapes' drift. */
function scrollProgress() {
  return Math.min(1, window.scrollY / window.innerHeight);
}

/** How far the core is on its trip to the buyer: 0 in the slab, 1 in the wallet (eased; see heroTrip). */
function tripProgress(canvas: HTMLElement) {
  const s = tripScroll(window.scrollY, window.innerHeight, canvas.getBoundingClientRect().bottom);
  return MathUtils.smootherstep(s, TRIP_START, TRIP_END);
}

// The buyer's wallet marker: left of the slab, in front of it, toward the headline. HeroObject's DOM label and the
// SVG fallback's ring sit where this projects (11% across, ring centre 45% down).
const WALLET = new Vector3(-1.38, 0.2, 1.4);
const START = new Vector3(0, 0, 0);

/** Glass receipt: the slab turns with pointer and scroll; the rebate core starts inside it. */
function Receipt() {
  const rig = useRef<Group>(null);
  useFrame((_, dt) => {
    const s = scrollProgress();
    const g = rig.current;
    if (g) {
      g.rotation.y = MathUtils.damp(g.rotation.y, -0.42 + pointer.x * 0.22 + s * 0.9, 3, dt);
      g.rotation.x = MathUtils.damp(g.rotation.x, 0.08 - pointer.y * 0.12 + s * 0.15, 3, dt);
    }
  });

  return (
    <>
      <group ref={rig}>
        <RoundedBox args={[2.1, 2.9, 0.34]} radius={0.14} smoothness={10}>
          <MeshTransmissionMaterial
            background={CREAM}
            samples={10}
            resolution={1024}
            transmission={1}
            roughness={0.02}
            thickness={0.6}
            backside
            backsideThickness={0.3}
            ior={1.25}
            chromaticAberration={0.015}
            anisotropy={0}
            distortion={0.02}
            distortionScale={0.3}
            temporalDistortion={0}
            clearcoat={1}
            envMapIntensity={1}
            color="#ffffff"
          />
        </RoundedBox>
        {/* Receipt lines printed on the front face (z just past depth/2), so they render crisp instead of through the refraction buffer. */}
        <group position={[0, 0, 0.176]}>
          <mesh position={[-0.45, 1.08, 0]}>
            <planeGeometry args={[0.8, 0.09]} />
            <meshBasicMaterial color={INK} />
          </mesh>
          {[0.78, 0.6, 0.42].map((y, i) => (
            <mesh key={y} position={[-0.2 + i * 0.05, y, 0]}>
              <planeGeometry args={[1.3 - i * 0.1, 0.03]} />
              <meshBasicMaterial color={INK} transparent opacity={0.55} />
            </mesh>
          ))}
          {[-0.86, -0.58, -0.3, -0.02, 0.26, 0.54, 0.82].map((x) => (
            <mesh key={x} position={[x, -0.86, 0]}>
              <planeGeometry args={[0.16, 0.022]} />
              <meshBasicMaterial color={INK} transparent opacity={0.5} />
            </mesh>
          ))}
          <mesh position={[0.5, -1.12, 0]}>
            <planeGeometry args={[0.6, 0.1]} />
            <meshBasicMaterial color={INK} />
          </mesh>
        </group>
        <Axes />
      </group>
      <Rebate rig={rig} />
    </>
  );
}

/**
 * The reserved rebate. At rest it glows inside the slab (it follows the slab's turn); as the page scrolls, it leaves
 * the glass on an arc and lands in the buyer's wallet, which fills mint and reads "+4.00 tUSDC".
 */
function Rebate({ rig }: { rig: RefObject<Group | null> }) {
  const core = useRef<Group>(null);
  const ring = useRef<Group>(null);
  const fill = useRef<MeshBasicMaterial>(null);
  const pos = useRef(new Vector3());

  useFrame((state, dt) => {
    const t = tripProgress(state.gl.domElement);
    const c = core.current;
    if (c) {
      pos.current.lerpVectors(START, WALLET, t);
      // Lift the middle of the trip toward the viewer, so it reads as leaving the glass.
      pos.current.z += Math.sin(t * Math.PI) * 0.9;
      pos.current.y += Math.sin(t * Math.PI) * 0.35;
      c.position.x = MathUtils.damp(c.position.x, pos.current.x, 6, dt);
      c.position.y = MathUtils.damp(c.position.y, pos.current.y, 6, dt);
      c.position.z = MathUtils.damp(c.position.z, pos.current.z, 6, dt);
      // Inside the slab it lies in the glass; on its way it turns to face the viewer.
      const r = rig.current?.rotation;
      if (r) c.rotation.set(r.x * (1 - t), r.y * (1 - t), 0);
      const k = MathUtils.lerp(1, 0.42, t);
      c.scale.set(k, k, MathUtils.lerp(0.3, 0.6, t) * k);
    }
    const arrived = t > 0.96;
    const g = ring.current;
    if (g) {
      const k = MathUtils.damp(g.scale.x, arrived ? 1.14 : 1, 8, dt);
      g.scale.set(k, k, k);
    }
    if (fill.current) fill.current.opacity = MathUtils.damp(fill.current.opacity, arrived ? 1 : 0, 8, dt);
  });

  return (
    <>
      <group ref={core}>
        <mesh>
          <sphereGeometry args={[0.42, 96, 96]} />
          <meshStandardMaterial color={CORAL} emissive={CORAL} emissiveIntensity={0.6} roughness={0.4} toneMapped={false} />
        </mesh>
        <pointLight color={CORAL} intensity={4} distance={3} />
      </group>
      {/* The buyer's wallet: an ink ring that fills mint when the rebate lands (its label is DOM, in HeroObject). */}
      <group ref={ring} position={WALLET}>
        <mesh>
          <torusGeometry args={[0.3, 0.014, 24, 128]} />
          <meshBasicMaterial color={INK} />
        </mesh>
        <mesh position={[0, 0, -0.02]}>
          <circleGeometry args={[0.29, 96]} />
          <meshBasicMaterial ref={fill} color={MINT} transparent opacity={0} />
        </mesh>
      </group>
    </>
  );
}

/** Thin ink blueprint axes with arrowheads, just behind the slab. */
function Axes() {
  const ink = { color: INK, lineWidth: 1, transparent: true, opacity: 0.75 } as const;
  return (
    <group position={[0, 0, -0.6]}>
      {/* The y axis runs behind the slab, so the glass bends it. */}
      <Line points={[[-1.9, -1.75, 0], [1.75, -1.75, 0]]} {...ink} />
      <Line points={[[-0.55, -2.05, 0], [-0.55, 2.05, 0]]} {...ink} />
      <Line points={[[-0.55, -1.75, 0], [-0.55, -1.75, 2]]} {...ink} dashed dashSize={0.08} gapSize={0.07} />
      <mesh position={[1.81, -1.75, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.045, 0.14, 32]} />
        <meshBasicMaterial color={INK} />
      </mesh>
      <mesh position={[-0.55, 2.11, 0]}>
        <coneGeometry args={[0.045, 0.14, 32]} />
        <meshBasicMaterial color={INK} />
      </mesh>
      {[-1.5, -1, 0, 0.5, 1, 1.5].map((x) => (
        <Line key={x} points={[[x, -1.81, 0], [x, -1.69, 0]]} {...ink} />
      ))}
    </group>
  );
}

/** Parallax: a shape drifts with the pointer and rises with scroll, by its depth (nearer = more). */
function Drift({ depth, children }: { depth: number; children: ReactNode }) {
  const g = useRef<Group>(null);
  useFrame((_, dt) => {
    const el = g.current;
    if (!el) return;
    el.position.x = MathUtils.damp(el.position.x, pointer.x * 0.14 * depth, 2.5, dt);
    el.position.y = MathUtils.damp(el.position.y, -pointer.y * 0.1 * depth + scrollProgress() * 0.5 * depth, 2.5, dt);
  });
  return <group ref={g}>{children}</group>;
}

/** Soft clay props: peach coin, lavender tag, mint pill. Clearcoat over a matte base. */
function Clay() {
  const clay = { roughness: 0.55, clearcoat: 0.7, clearcoatRoughness: 0.25 } as const;
  return (
    <>
      <Drift depth={1}>
        <Float speed={1.4} rotationIntensity={0.5} floatIntensity={0.7}>
          <mesh position={[1.3, 1.3, 0.8]} rotation={[0.85, 0.4, 0.25]}>
            <cylinderGeometry args={[0.46, 0.46, 0.14, 128]} />
            <meshPhysicalMaterial color="#ffb084" {...clay} />
          </mesh>
        </Float>
      </Drift>
      <Drift depth={0.6}>
        <Float speed={1.1} rotationIntensity={0.6} floatIntensity={0.8}>
          <group position={[-1.32, -1.2, 0.9]} rotation={[0.2, 0.3, 0.45]}>
            <RoundedBox args={[0.95, 0.52, 0.14]} radius={0.07} smoothness={8}>
              <meshPhysicalMaterial color="#b8a4ed" {...clay} />
            </RoundedBox>
            <mesh position={[-0.3, 0, 0.075]}>
              <circleGeometry args={[0.065, 64]} />
              <meshBasicMaterial color="#fffaf0" />
            </mesh>
          </group>
        </Float>
      </Drift>
      <Drift depth={1.5}>
        <Float speed={1.7} rotationIntensity={0.7} floatIntensity={0.6}>
          <mesh position={[1.25, -1.35, 0]} rotation={[0.4, 0, -0.9]}>
            <capsuleGeometry args={[0.17, 0.42, 16, 64]} />
            <meshPhysicalMaterial color="#a4d4c5" {...clay} />
          </mesh>
        </Float>
      </Drift>
    </>
  );
}

/**
 * Hero 3D object (landing only, loaded with next/dynamic ssr:false). `active` false stops the render loop
 * (off-screen); `onReady` fires once the first frame is drawn so the SVG fallback underneath can fade out.
 */
export default function HeroScene({ active, onReady }: { active: boolean; onReady: () => void }) {
  useEffect(() => {
    const move = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);

  return (
    <Canvas
      // flat: no tone mapping, so the cream behind the glass and the coral core keep their exact brand colours.
      flat
      dpr={[1, 2]}
      frameloop={active ? "always" : "never"}
      camera={{ position: [0, 0, 8.8], fov: 32 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => requestAnimationFrame(() => gl.domElement.isConnected && onReady())}
    >
      <ambientLight intensity={0.7} />
      <directionalLight position={[3, 5, 4]} intensity={1.8} />
      <directionalLight position={[-4, -2, 2]} intensity={0.5} color="#ffd9c4" />
      <Receipt />
      <Clay />
      {/* Studio light from in-scene light panels: no HDR file to download. Rendered once. */}
      <Environment resolution={512} frames={1}>
        <Lightformer form="rect" intensity={2.5} position={[0, 4, -3]} scale={[10, 2, 1]} />
        <Lightformer form="rect" intensity={1.5} position={[-5, 0, 2]} rotation-y={Math.PI / 2} scale={[6, 4, 1]} />
        <Lightformer form="circle" intensity={2} color="#ffd2bf" position={[4, 1, 3]} scale={2} />
        <Lightformer form="rect" intensity={1} position={[0, -4, 2]} rotation-x={-Math.PI / 2} scale={[8, 2, 1]} />
      </Environment>
    </Canvas>
  );
}

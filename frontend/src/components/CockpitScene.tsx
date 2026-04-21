import React, { useRef, useMemo, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimulationData } from '../types/simulation';
import { SpaceBackground } from './SpaceBackground';

// ─── Props ────────────────────────────────────────────────────────────────────

interface CockpitSceneProps {
  data: SimulationData[];
  activeView: 'COCKPIT' | 'TRAJECTORY' | 'VITALS';
  mouseX: number;
  mouseY: number;
}

// ─── Camera Controller ────────────────────────────────────────────────────────

const PARALLAX_ENABLED = true;
const PARALLAX_Y = 0.04;
const PARALLAX_LERP = 0.04;

const CameraController: React.FC<{
  activeView: string;
  mouseX: number;
  mouseY: number;
}> = ({ activeView, mouseX, mouseY }) => {
  const { camera } = useThree();

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    if (activeView === 'TRAJECTORY') {
      camera.position.set(0, 50, 50);
      cam.fov = 60;
      cam.updateProjectionMatrix();
      camera.lookAt(0, 0, 0);
    } else {
      camera.position.set(0, 0.8, 4.5);
      cam.fov = 70;
      cam.updateProjectionMatrix();
      camera.lookAt(0, 0, -1);
    }
  }, [activeView, camera]);

  useFrame(() => {
    if (!PARALLAX_ENABLED || activeView !== 'COCKPIT') return;
    camera.rotation.y = THREE.MathUtils.lerp(
      camera.rotation.y,
      mouseX * -PARALLAX_Y,
      PARALLAX_LERP,
    );
  });

  return null;
};

// ─── Shared Materials ─────────────────────────────────────────────────────────
// Key fix: much lighter base colors so geometry is actually visible against the
// dark starfield. Subtle blue/teal emissive tints give a "cockpit at night" feel.

const useCockpitMaterials = () =>
  useMemo(
    () => ({
      // Main panel surfaces — dark grey with visible blue undertone
      darkPanel: new THREE.MeshStandardMaterial({
        color: '#1a2535',
        roughness: 0.72,
        metalness: 0.40,
      }),
      // Metal trim edges and bezels — lighter, shinier
      metalTrim: new THREE.MeshStandardMaterial({
        color: '#2a3a50',
        roughness: 0.22,
        metalness: 0.88,
      }),
      // Walls, ceiling, floor — deepest surfaces but still visible
      hull: new THREE.MeshStandardMaterial({
        color: '#111a28',
        roughness: 0.78,
        metalness: 0.30,
      }),
      // Monitor screen face — darker with teal emissive glow
      screenFace: new THREE.MeshStandardMaterial({
        color: '#040c18',
        emissive: new THREE.Color('#0a3050'),
        emissiveIntensity: 1.5,
        roughness: 0.05,
        metalness: 0.10,
      }),
      // Glowing accent strips (panel edges)
      accentStrip: new THREE.MeshStandardMaterial({
        color: '#0a2848',
        emissive: new THREE.Color('#1a6090'),
        emissiveIntensity: 3.0,
        roughness: 0.3,
        metalness: 0.5,
      }),
      // Console top surface — slightly lighter than sides
      consoleTop: new THREE.MeshStandardMaterial({
        color: '#1e3040',
        roughness: 0.55,
        metalness: 0.55,
      }),
    }),
    [],
  );

// ─── Cockpit Interior ────────────────────────────────────────────────────────

const KNOB_POSITIONS: [number, number, number][] = [
  [-0.55, 0.08, 1.4],
  [0,     0.08, 1.4],
  [0.55,  0.08, 1.4],
  [-0.30, 0.08, 0.9],
  [0.30,  0.08, 0.9],
];

const INDICATORS: { pos: [number, number, number]; color: string }[] = [
  { pos: [-1.55, 0.08, 1.3],  color: '#22c55e' },
  { pos: [-1.75, 0.08, 1.0],  color: '#3b82f6' },
  { pos: [ 1.55, 0.08, 1.3],  color: '#f59e0b' },
  { pos: [ 1.75, 0.08, 1.0],  color: '#22c55e' },
  { pos: [ 1.95, 0.08, 0.7],  color: '#ef4444' },
];

const CockpitInterior: React.FC<{ data: SimulationData[] }> = ({ data }) => {
  const mats = useCockpitMaterials();

  return (
    <>
      {/* ═══ LIGHTING — much brighter, multi-source ════════════════════════ */}

      {/* Global ambient: warm enough to see all geometry */}
      <ambientLight intensity={0.6} color="#b0c4de" />

      {/* Primary overhead key light — strong, slightly warm white */}
      <directionalLight
        position={[0, 6, 2]}
        intensity={1.8}
        color="#dce8ff"
        castShadow={false}
      />

      {/* Console-level fill: lights the desk + panels from above-front */}
      <pointLight position={[0, 3, 4]} intensity={35} color="#c8deff" distance={12} decay={2} />

      {/* Left side fill */}
      <pointLight position={[-5, 2, 0]} intensity={15} color="#4080c0" distance={10} decay={2} />
      {/* Right side fill */}
      <pointLight position={[5, 2, 0]} intensity={15} color="#4080c0" distance={10} decay={2} />

      {/* Console rim (from front edge) — blue tinted */}
      <pointLight position={[0, 0.5, 3]} intensity={20} color="#2060a0" distance={8} decay={2} />

      {/* Left monitor glow — teal spill onto surrounding surfaces */}
      <pointLight position={[-3.2, 0.8, -0.8]} intensity={8} color="#0e7490" distance={5} decay={2} />
      {/* Right monitor glow */}
      <pointLight position={[3.2, 0.8, -0.8]} intensity={8} color="#0e7490" distance={5} decay={2} />

      {/* Behind-camera subtle fill so back faces aren't pitch black */}
      <pointLight position={[0, 1, 8]} intensity={10} color="#1e3a5f" distance={14} decay={2} />

      {/* ═══ CEILING ═══════════════════════════════════════════════════════ */}
      <mesh position={[0, 3.5, -2]} material={mats.hull}>
        <boxGeometry args={[14, 0.4, 14]} />
      </mesh>
      {/* Overhead accent strip — glowing blue line */}
      <mesh position={[0, 3.3, 1.0]} material={mats.accentStrip}>
        <boxGeometry args={[8, 0.06, 0.15]} />
      </mesh>
      {/* Second accent behind */}
      <mesh position={[0, 3.3, -1.0]} material={mats.accentStrip}>
        <boxGeometry args={[6, 0.04, 0.10]} />
      </mesh>

      {/* ═══ SIDE WALLS — angled inward ════════════════════════════════════ */}
      <mesh position={[-5.2, 0.5, -2]} rotation={[0, 0.25, 0]} material={mats.hull}>
        <boxGeometry args={[0.35, 8, 14]} />
      </mesh>
      <mesh position={[5.2, 0.5, -2]} rotation={[0, -0.25, 0]} material={mats.hull}>
        <boxGeometry args={[0.35, 8, 14]} />
      </mesh>

      {/* Side wall accent strips — vertical glowing lines */}
      <mesh position={[-4.9, 0.5, 0.5]} rotation={[0, 0.25, 0]} material={mats.accentStrip}>
        <boxGeometry args={[0.04, 4, 0.08]} />
      </mesh>
      <mesh position={[4.9, 0.5, 0.5]} rotation={[0, -0.25, 0]} material={mats.accentStrip}>
        <boxGeometry args={[0.04, 4, 0.08]} />
      </mesh>

      {/* ═══ BACK WALL ═════════════════════════════════════════════════════ */}
      <mesh position={[0, 0.5, -6]} material={mats.hull}>
        <boxGeometry args={[14, 10, 0.35]} />
      </mesh>

      {/* ═══ FLOOR ═════════════════════════════════════════════════════════ */}
      <mesh position={[0, -2.8, -2]} material={mats.hull}>
        <boxGeometry args={[14, 0.25, 14]} />
      </mesh>

      {/* ═══ CONSOLE DESK — main slab ══════════════════════════════════════ */}
      <mesh position={[0, -0.45, 0.3]} rotation={[-0.08, 0, 0]} material={mats.darkPanel}>
        <boxGeometry args={[10, 0.28, 3.8]} />
      </mesh>
      {/* Console top plate — slightly lighter for contrast */}
      <mesh position={[0, -0.30, 0.3]} rotation={[-0.08, 0, 0]} material={mats.consoleTop}>
        <boxGeometry args={[10.02, 0.04, 3.82]} />
      </mesh>
      {/* Front-lip edge trim — bright metal */}
      <mesh position={[0, -0.28, 2.15]} material={mats.metalTrim}>
        <boxGeometry args={[10.1, 0.08, 0.10]} />
      </mesh>
      {/* Front edge accent glow */}
      <mesh position={[0, -0.22, 2.18]} material={mats.accentStrip}>
        <boxGeometry args={[9.5, 0.03, 0.05]} />
      </mesh>

      {/* Console underside fascia (visible below desk edge) */}
      <mesh position={[0, -0.70, 1.8]} material={mats.hull}>
        <boxGeometry args={[10.1, 0.4, 0.15]} />
      </mesh>

      {/* ═══ LEFT SUB-PANEL HOUSING ════════════════════════════════════════ */}
      {/* Horizontal shelf */}
      <mesh position={[-3.2, -0.10, 0.1]} material={mats.darkPanel}>
        <boxGeometry args={[3.2, 0.50, 2.4]} />
      </mesh>
      {/* Vertical riser behind monitor */}
      <mesh position={[-3.2, 0.85, -1.2]} rotation={[0.15, 0, 0]} material={mats.darkPanel}>
        <boxGeometry args={[3.1, 2.2, 0.20]} />
      </mesh>
      {/* Left panel edge accent */}
      <mesh position={[-3.2, 0.16, 1.2]} material={mats.accentStrip}>
        <boxGeometry args={[3.1, 0.03, 0.06]} />
      </mesh>

      {/* ═══ RIGHT SUB-PANEL HOUSING ═══════════════════════════════════════ */}
      <mesh position={[3.2, -0.10, 0.1]} material={mats.darkPanel}>
        <boxGeometry args={[3.2, 0.50, 2.4]} />
      </mesh>
      <mesh position={[3.2, 0.85, -1.2]} rotation={[0.15, 0, 0]} material={mats.darkPanel}>
        <boxGeometry args={[3.1, 2.2, 0.20]} />
      </mesh>
      <mesh position={[3.2, 0.16, 1.2]} material={mats.accentStrip}>
        <boxGeometry args={[3.1, 0.03, 0.06]} />
      </mesh>

      {/* ═══ CENTER RISER ══════════════════════════════════════════════════ */}
      <mesh position={[0, -0.15, 0.3]} material={mats.darkPanel}>
        <boxGeometry args={[2.0, 0.95, 2.8]} />
      </mesh>
      {/* Riser top metal plate */}
      <mesh position={[0, 0.33, 0.3]} material={mats.metalTrim}>
        <boxGeometry args={[1.96, 0.06, 2.76]} />
      </mesh>
      {/* Center riser accent line */}
      <mesh position={[0, 0.36, 1.32]} material={mats.accentStrip}>
        <boxGeometry args={[1.6, 0.025, 0.04]} />
      </mesh>

      {/* ═══ PANEL SEPARATION TRIM LINES ═══════════════════════════════════ */}
      {/* Left panel front edge */}
      <mesh position={[-3.2, 0.16, 1.22]} material={mats.metalTrim}>
        <boxGeometry args={[3.15, 0.05, 0.08]} />
      </mesh>
      {/* Right panel front edge */}
      <mesh position={[3.2, 0.16, 1.22]} material={mats.metalTrim}>
        <boxGeometry args={[3.15, 0.05, 0.08]} />
      </mesh>

      {/* ═══ DECORATIVE KNOBS ══════════════════════════════════════════════ */}
      {KNOB_POSITIONS.map((pos, i) => (
        <group key={`knob-group-${i}`}>
          <mesh position={pos} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.06, 0.075, 0.10, 16]} />
            <meshStandardMaterial color="#2a3a50" roughness={0.18} metalness={0.95} />
          </mesh>
          {/* Glinting top cap */}
          <mesh position={[pos[0], pos[1] + 0.052, pos[2]]}>
            <cylinderGeometry args={[0.045, 0.045, 0.015, 16]} />
            <meshStandardMaterial
              color="#3a5068" roughness={0.05} metalness={1.0}
              emissive="#1a3050" emissiveIntensity={0.8}
            />
          </mesh>
        </group>
      ))}

      {/* ═══ INDICATOR LIGHTS ══════════════════════════════════════════════ */}
      {INDICATORS.map(({ pos, color }, i) => (
        <group key={`ind-group-${i}`}>
          {/* Socket base */}
          <mesh position={[pos[0], pos[1] - 0.02, pos[2]]}>
            <cylinderGeometry args={[0.055, 0.055, 0.04, 12]} />
            <meshStandardMaterial color="#1a2535" roughness={0.6} metalness={0.5} />
          </mesh>
          {/* Glowing light bulb */}
          <mesh position={pos}>
            <sphereGeometry args={[0.05, 12, 12]} />
            <meshStandardMaterial
              color={color} emissive={color}
              emissiveIntensity={4.0} roughness={0.05} metalness={0.0}
            />
          </mesh>
          {/* Per-indicator point light for local illumination */}
          <pointLight position={pos} intensity={2} color={color} distance={1.5} decay={2} />
        </group>
      ))}

      {/* ═══ LEFT MONITOR ══════════════════════════════════════════════════ */}
      <group position={[-3.2, 0.80, -1.3]} rotation={[0.15, 0.12, 0]}>
        {/* Bezel frame */}
        <mesh material={mats.metalTrim}>
          <boxGeometry args={[2.8, 2.0, 0.14]} />
        </mesh>
        {/* Screen face — content rendered as DOM overlay in CockpitHUD */}
        <mesh position={[0, 0, 0.072]} material={mats.screenFace}>
          <boxGeometry args={[2.52, 1.78, 0.01]} />
        </mesh>
        {/* Top bezel accent */}
        <mesh position={[0, 0.92, 0.072]} material={mats.accentStrip}>
          <boxGeometry args={[2.52, 0.025, 0.03]} />
        </mesh>
      </group>

      {/* ═══ RIGHT MONITOR ═════════════════════════════════════════════════ */}
      <group position={[3.2, 0.80, -1.3]} rotation={[0.15, -0.12, 0]}>
        <mesh material={mats.metalTrim}>
          <boxGeometry args={[2.8, 2.0, 0.14]} />
        </mesh>
        <mesh position={[0, 0, 0.072]} material={mats.screenFace}>
          <boxGeometry args={[2.52, 1.78, 0.01]} />
        </mesh>
        <mesh position={[0, 0.92, 0.072]} material={mats.accentStrip}>
          <boxGeometry args={[2.52, 0.025, 0.03]} />
        </mesh>
      </group>

      {/* ═══ OVERHEAD INSTRUMENT PANEL (above windshield area) ═════════════ */}
      <mesh position={[0, 2.8, -2.5]} rotation={[0.3, 0, 0]} material={mats.darkPanel}>
        <boxGeometry args={[6, 0.25, 1.2]} />
      </mesh>
      {/* Overhead panel accent line */}
      <mesh position={[0, 2.72, -1.95]} rotation={[0.3, 0, 0]} material={mats.accentStrip}>
        <boxGeometry args={[5.5, 0.03, 0.05]} />
      </mesh>
      {/* Small indicator row on overhead panel */}
      {[-1.5, -0.75, 0, 0.75, 1.5].map((x, i) => (
        <mesh key={`overhead-ind-${i}`} position={[x, 2.88, -2.3]} rotation={[0.3, 0, 0]}>
          <sphereGeometry args={[0.035, 8, 8]} />
          <meshStandardMaterial
            color={i < 3 ? '#22c55e' : '#f59e0b'}
            emissive={i < 3 ? '#22c55e' : '#f59e0b'}
            emissiveIntensity={3.0}
          />
        </mesh>
      ))}

      {/* ═══ OBLIQUE PORTHOLE WINDOWS (small, ISS-style) ═══════════════════ */}
      {/* Right porthole */}
      <group position={[3.8, 1.8, -3.5]} rotation={[0.06, -0.20, 0]}>
        {/* Outer frame */}
        <mesh material={mats.metalTrim}>
          <boxGeometry args={[1.5, 0.9, 0.16]} />
        </mesh>
        {/* Glass pane — translucent to see stars through */}
        <mesh position={[0, 0, 0.06]}>
          <boxGeometry args={[1.28, 0.68, 0.02]} />
          <meshStandardMaterial
            color="#0a1525" transparent opacity={0.30}
            roughness={0.0} metalness={0.05}
          />
        </mesh>
        {/* Window frame accent */}
        <mesh position={[0, 0.38, 0.06]} material={mats.accentStrip}>
          <boxGeometry args={[1.28, 0.025, 0.03]} />
        </mesh>
      </group>
      {/* Left porthole */}
      <group position={[-3.8, 1.8, -3.5]} rotation={[0.06, 0.20, 0]}>
        <mesh material={mats.metalTrim}>
          <boxGeometry args={[1.5, 0.9, 0.16]} />
        </mesh>
        <mesh position={[0, 0, 0.06]}>
          <boxGeometry args={[1.28, 0.68, 0.02]} />
          <meshStandardMaterial
            color="#0a1525" transparent opacity={0.30}
            roughness={0.0} metalness={0.05}
          />
        </mesh>
        <mesh position={[0, 0.38, 0.06]} material={mats.accentStrip}>
          <boxGeometry args={[1.28, 0.025, 0.03]} />
        </mesh>
      </group>

      {/* ═══ SIDE CONSOLE WINGS (flanking main desk) ═══════════════════════ */}
      {/* Left wing */}
      <mesh position={[-4.8, -0.25, 0.5]} rotation={[0, 0.15, 0]} material={mats.darkPanel}>
        <boxGeometry args={[0.8, 0.35, 2.5]} />
      </mesh>
      <mesh position={[-4.8, -0.06, 0.5]} rotation={[0, 0.15, 0]} material={mats.consoleTop}>
        <boxGeometry args={[0.78, 0.04, 2.48]} />
      </mesh>
      {/* Right wing */}
      <mesh position={[4.8, -0.25, 0.5]} rotation={[0, -0.15, 0]} material={mats.darkPanel}>
        <boxGeometry args={[0.8, 0.35, 2.5]} />
      </mesh>
      <mesh position={[4.8, -0.06, 0.5]} rotation={[0, -0.15, 0]} material={mats.consoleTop}>
        <boxGeometry args={[0.78, 0.04, 2.48]} />
      </mesh>
    </>
  );
};

// ─── Main Export ──────────────────────────────────────────────────────────────

export const CockpitScene: React.FC<CockpitSceneProps> = ({
  data,
  activeView,
  mouseX,
  mouseY,
}) => (
  <>
    <CameraController activeView={activeView} mouseX={mouseX} mouseY={mouseY} />
    <SpaceBackground isMoving={activeView !== 'TRAJECTORY'} />
    {activeView === 'COCKPIT' && <CockpitInterior data={data} />}
  </>
);

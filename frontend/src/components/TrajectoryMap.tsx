import React, { useRef, useMemo, Suspense, useEffect } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { Sphere, OrbitControls, Line, Html } from '@react-three/drei';
import * as THREE from 'three';

// =============================================================================
// SCALE REFERENCE  (1 scene unit = 2,124 km)
// =============================================================================
// Earth radius = 3 units,  Moon at [181, 0, 0],  Moon radius = 1.8 (exaggerated)
// Inner Belt r = 3.5-6.8,  Outer Belt r = 8.6-14.8
// Perilune distance from Moon center = 3.9 units
// =============================================================================

// ---------------------------------------------------------------------------
// Torus helper
// ---------------------------------------------------------------------------
const TorusGeom = ({ args, children, ...props }: any) => (
  <mesh {...props}>
    <torusGeometry args={args} />
    {children}
  </mesh>
);

// ---------------------------------------------------------------------------
// Volumetric Bow-Shock Shader
// ---------------------------------------------------------------------------
// The reference image shows nested crescent/kidney shapes:
//   - Gentle compression on sunward side (not a sharp point)
//   - Smooth elongation into magnetotail on anti-sunward side
//   - Overall shape: fat crescent, NOT a pointed chevron
// ---------------------------------------------------------------------------
const bowShockVertexShader = `
  varying vec2 vUv;
  varying vec3 vPosition;
  void main() {
    vUv = uv;
    vec3 pos = position;

    // Use the normalized direction to smoothly vary distortion
    vec3 dir = normalize(pos);
    float sunward = dir.x;

    // Gentle continuous compression on sunward side (crescent, not chevron)
    // anti-sunward side stretches into a long tail
    float compression = 1.0 - 0.35 * max(sunward, 0.0);
    float stretch     = 1.0 + 1.2 * max(-sunward, 0.0);
    pos.x *= compression * stretch;

    // Very subtle Y/Z flare on sunward face (bow shock bulge)
    float bulge = 0.08 * max(sunward, 0.0);
    pos.y *= (1.0 + bulge);
    pos.z *= (1.0 + bulge);

    vPosition = pos;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const bowShockFragmentShader = `
  uniform vec3 color1;
  uniform vec3 color2;
  varying vec2 vUv;
  varying vec3 vPosition;
  void main() {
    float gradient   = abs(vUv.y - 0.5) * 2.0;
    float intensity  = pow(1.0 - gradient, 2.5);
    vec3  finalColor = mix(color2, color1, intensity);
    float alphaTail  = smoothstep(-60.0, 5.0, vPosition.x);
    float alphaNose  = smoothstep(12.0, 2.0, vPosition.x);
    float finalAlpha = intensity * alphaTail * alphaNose * 0.65;
    gl_FragColor = vec4(finalColor, finalAlpha);
  }
`;

const BowShockTorus = ({ args, innerColor, outerColor, ...props }: any) => {
  const shaderRef = useRef<THREE.ShaderMaterial>(null);
  return (
    <TorusGeom args={args} {...props}>
      <shaderMaterial
        ref={shaderRef}
        vertexShader={bowShockVertexShader}
        fragmentShader={bowShockFragmentShader}
        uniforms={{
          color1: { value: new THREE.Color(innerColor) },
          color2: { value: new THREE.Color(outerColor) }
        }}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        side={THREE.DoubleSide}
      />
    </TorusGeom>
  );
};

// ---------------------------------------------------------------------------
interface TrajectoryMapProps {
  phase: string;
  showRadiationField?: boolean;
  isStarted?: boolean;
  selectedPhaseIndex?: number | null;
}

// ---------------------------------------------------------------------------
// Main TrajectoryMap
// ---------------------------------------------------------------------------
export const TrajectoryMap: React.FC<TrajectoryMapProps> = ({ phase, showRadiationField = true, isStarted = false, selectedPhaseIndex = null }) => {
  const earthRef = useRef<THREE.Mesh>(null);
  const moonRef  = useRef<THREE.Mesh>(null);
  const shipRef  = useRef<THREE.Mesh>(null);
  const startTime = useRef<number>(performance.now());

  // Reset start time when mission restarts
  useEffect(() => {
    if (isStarted) startTime.current = performance.now();
  }, [isStarted]);

  const [earthColor, earthNormal, earthSpecular, moonColor] = useLoader(THREE.TextureLoader, [
    '/textures/earth_atmos.jpg',
    '/textures/earth_normal.jpg',
    '/textures/earth_specular.jpg',
    '/textures/moon.jpg'
  ]);

  // =========================================================================
  // ARTEMIS II FREE-RETURN TRAJECTORY — Physics-Based
  // =========================================================================
  // Derived from JPL HORIZONS data via kvsankar/moon-mission config.json5
  // Spacecraft ID: -1024 (Orion / Integrity)
  //
  // Orbital mechanics parameters:
  //   LEO altitude:        185 km  → r = 3.08 units (6,556 km / 2,124)
  //   HEO apogee:       70,377 km → orbit-raise phase grows r to 4.0
  //   TLI Δv:              388 m/s → escape trajectory toward Moon
  //   Closest approach:  8,282 km  → 3.9 units from Moon center
  //   Max Earth dist:  413,146 km  → ~194 units (past Moon orbit)
  //   Mission duration:  ~9 days   (Apr 1–10, 2026)
  //
  // Shape: thin elongated "leaf" — outbound +Z, return -Z, ~5 unit spread
  // The trajectory converges at both Earth and Moon ends.
  // =========================================================================
  const { curve, points, innerCrossings, outerCrossings, tliPoint, perilunePos } = useMemo(() => {
    const waypoints: THREE.Vector3[] = [];

    // -- Constants ----------------------------------------------------------
    const LEO_R = 3.08;          // LEO radius: 6,556 km / 2,124
    const HEO_R_MAX = 4.0;      // Max radius after orbit-raise burns
    const MOON_X = 181;          // Moon scene distance
    const PERILUNE_R = 3.9;      // 8,282 km / 2,124 from Moon center
    const COAST_START_X = 5;     // X where coast computation begins
    const COAST_END_X = 170;     // X where coast meets flyby transition

    // =====================================================================
    // PHASE 1: LEO Parking Orbit (2 complete revolutions)
    // =====================================================================
    // Circular orbit in XZ plane at r = 3.08 (185 km altitude)
    // x = r·sin(θ),  z = r·cos(θ),  y = 0
    // At θ = 0: position = (0, 0, r), velocity = (+x, 0, 0) → toward Moon
    const N_LEO = 80;
    for (let i = 0; i <= N_LEO; i++) {
      const angle = (i / N_LEO) * 4 * Math.PI;   // 2 full revolutions
      waypoints.push(new THREE.Vector3(
        LEO_R * Math.sin(angle),
        0,
        LEO_R * Math.cos(angle)
      ));
    }

    // =====================================================================
    // PHASE 2: HEO Orbit Raise (1 revolution, r grows 3.08 → 4.0)
    // =====================================================================
    // Represents: Perigee Raise 1 (23:25 UTC), Apogee Raise (00:23 UTC),
    //             Perigee Raise 2 (11:30 UTC) — orbit shaping before TLI
    // Radius grows linearly over one full revolution.
    // Ends at θ = 6π: position = (0, y, r_max), velocity → +X (toward Moon)
    const N_HEO = 40;
    for (let i = 1; i <= N_HEO; i++) {
      const t = i / N_HEO;
      const r = LEO_R + t * (HEO_R_MAX - LEO_R);       // 3.08 → 4.0
      const angle = 4 * Math.PI + t * 2 * Math.PI;      // one full revolution
      waypoints.push(new THREE.Vector3(
        r * Math.sin(angle),
        t * 0.15,                                         // very slight Y drift
        r * Math.cos(angle)
      ));
    }
    // HEO end: sin(6π)=0, cos(6π)=1 → position ≈ (0, 0.15, 4.0)
    // Velocity at θ=6π points in +X direction → toward Moon ✓

    // TLI burn marker: placed at HEO → coast transition
    const tliPt = waypoints[waypoints.length - 1].clone();

    // =====================================================================
    // PHASE 3: Trans-Lunar Outbound Coast
    // =====================================================================
    // TLI burn (23:49 UTC, Δv ≈ 388 m/s) sends Orion on escape trajectory.
    // The outbound leg has a +Z offset that decreases from ~4.0 (orbit
    // departure) to ~2.0 (approaching Moon), creating the upper edge of
    // the thin leaf. Y has a gentle sin-curve inclination.
    //
    // z_out(t) = 4.0 - 2.0·t     (4.0 at Earth → 2.0 at Moon)
    // y_out(t) = 0.8·sin(π·t)    (peaks at 0.8 at midpoint)
    const N_COAST = 18;
    for (let i = 0; i <= N_COAST; i++) {
      const t = i / N_COAST;
      const x = COAST_START_X + t * (COAST_END_X - COAST_START_X);  // 5 → 170
      const z = 4.0 - t * 2.0;                                       // 4.0 → 2.0
      const y = 0.8 * Math.sin(t * Math.PI);                         // 0 → 0.8 → 0
      waypoints.push(new THREE.Vector3(x, y, z));
    }

    // =====================================================================
    // PHASE 4: Outbound → Flyby Transition
    // =====================================================================
    // Smooth waypoints from coast end (x≈170, z≈2.0) to flyby ellipse entry
    waypoints.push(new THREE.Vector3(173, 0.2, 2.0));
    waypoints.push(new THREE.Vector3(176, 0.15, 2.0));

    // =====================================================================
    // PHASE 5: Lunar Flyby (elliptical arc around Moon)
    // =====================================================================
    // Closest approach: 8,282 km from Moon center (6,545 km above surface)
    // Timestamp: Apr 06, 23:01:12 UTC
    //
    // Modeled as an elliptical arc:
    //   Center:  (181.5, 0, -0.5)  — slightly past Moon, slightly below
    //   rx = 3.0,  rz = 3.4       — periapsis at z = -3.9 from center
    //   Arc: 287° clockwise from θ=133° to θ=206° (the long way around)
    //
    // This sweeps: approach from Earth-side (+Z) → above Moon → far side
    //              → periapsis (below Moon, z=-3.9) → back to Earth-side (-Z)
    const FC_X = 181.5, FC_Z = -0.5;   // flyby ellipse center
    const FRX = 3.0, FRZ = 3.4;         // ellipse radii
    const ARC_START_DEG = 133;           // entry angle (Earth-side, z≈+2)
    const ARC_EXTENT_DEG = 287;          // clockwise sweep (nearly full loop)
    const N_FLYBY = 20;

    for (let i = 0; i <= N_FLYBY; i++) {
      const t = i / N_FLYBY;
      const angleDeg = ARC_START_DEG - t * ARC_EXTENT_DEG;  // clockwise
      const angleRad = (angleDeg * Math.PI) / 180;
      const x = FC_X + FRX * Math.cos(angleRad);
      const z = FC_Z + FRZ * Math.sin(angleRad);
      const y = 0.2 * (1 - 2 * t);  // smooth transition from +0.2 to -0.2
      waypoints.push(new THREE.Vector3(x, y, z));
    }

    // Periapsis position (at θ ≈ 270°, where z is most negative)
    const periPt = new THREE.Vector3(
      FC_X + FRX * Math.cos((270 * Math.PI) / 180),   // ≈ 181.5
      0,
      FC_Z + FRZ * Math.sin((270 * Math.PI) / 180)    // ≈ -3.9
    );

    // =====================================================================
    // PHASE 6: Flyby → Return Transition
    // =====================================================================
    // Flyby exit: θ=206° → position ≈ (178.8, -0.2, -2.0)
    waypoints.push(new THREE.Vector3(176, -0.2, -2.0));
    waypoints.push(new THREE.Vector3(173, -0.25, -2.0));

    // =====================================================================
    // PHASE 7: Trans-Lunar Return Coast
    // =====================================================================
    // Free-return arc back to Earth. The return leg has a -Z offset,
    // creating the lower edge of the thin leaf.
    //
    // z_ret(t) = -2.0 + 1.5·t    (-2.0 at Moon → -0.5 at Earth)
    // y_ret(t) = -0.4·sin(π·t)   (slight negative Y dip)
    for (let i = 0; i <= N_COAST; i++) {
      const t = i / N_COAST;
      const x = COAST_END_X - t * (COAST_END_X - COAST_START_X);   // 170 → 5
      const z = -2.0 + t * 1.5;                                      // -2.0 → -0.5
      const y = -0.4 * Math.sin(t * Math.PI);                        // 0 → -0.4 → 0
      waypoints.push(new THREE.Vector3(x, y, z));
    }

    // =====================================================================
    // PHASE 8: Earth Reentry Approach
    // =====================================================================
    // Entry interface at 122 km altitude (Apr 10, 23:53:12 UTC)
    // Splashdown off San Diego (Apr 11, 00:07:12 UTC)
    // The return coast ends at x≈5, z≈-0.5; reentry curves down to
    // the bottom of the LEO circle at (0, 0, -3.08)
    waypoints.push(new THREE.Vector3(3.5, 0, -1.2));
    waypoints.push(new THREE.Vector3(2.0, 0, -2.0));
    waypoints.push(new THREE.Vector3(0.8, 0, -2.7));
    waypoints.push(new THREE.Vector3(0.0, 0, -LEO_R));    // splashdown at bottom of LEO circle

    // =====================================================================
    // Generate smooth spline + sample points
    // =====================================================================
    const spline = new THREE.CatmullRomCurve3(waypoints, false);
    const pts = spline.getPoints(1200);

    // -- Belt-crossing markers --------------------------------------------
    const innerCrossings: THREE.Vector3[] = [];
    const outerCrossings: THREE.Vector3[] = [];
    let lastInner = -99, lastOuter = -99;
    pts.forEach((p, i) => {
      const r = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
      if (Math.abs(r - 5.0) < 0.5 && i - lastInner > 50) {
        innerCrossings.push(p.clone());
        lastInner = i;
      }
      if (Math.abs(r - 11.0) < 0.8 && i - lastOuter > 50) {
        outerCrossings.push(p.clone());
        lastOuter = i;
      }
    });

    return {
      curve: spline, points: pts,
      innerCrossings, outerCrossings,
      tliPoint: tliPt, perilunePos: periPt,
    };
  }, []);

  // Color-coded segments
  const { freePts, innerPts, outerPts } = useMemo(() => {
    const free: THREE.Vector3[] = [];
    const inner: THREE.Vector3[] = [];
    const outer: THREE.Vector3[] = [];
    points.forEach((p) => {
      const r = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
      if (r < 6.8)       inner.push(p);
      else if (r < 14.8) outer.push(p);
      else               free.push(p);
    });
    return {
      freePts:  free.length > 1 ? free : points,
      innerPts: inner,
      outerPts: outer,
    };
  }, [points]);

  // Slice points for highlight
  const highlightPts = useMemo(() => {
    if (selectedPhaseIndex === undefined || selectedPhaseIndex === null) return [];
    // Approximate t-ranges for the 7 visual phases (0 to 1) 
    const segments = [
      [0.000, 0.430], // LEO
      [0.430, 0.650], // VAN ALLEN OUT
      [0.650, 0.750], // TRANS-LUNAR
      [0.750, 0.880], // LUNAR FLYBY
      [0.880, 0.960], // TRANS-EARTH
      [0.960, 0.980], // VAN ALLEN IN
      [0.980, 1.000]  // RE-ENTRY
    ];
    const [startRatio, endRatio] = segments[selectedPhaseIndex] || [0,0];
    const startIdx = Math.floor(startRatio * points.length);
    const endIdx = Math.floor(endRatio * points.length);
    return points.slice(Math.max(0, startIdx), Math.min(points.length, endIdx));
  }, [points, selectedPhaseIndex]);

  // Ship animation
  useFrame(() => {
    if (earthRef.current) earthRef.current.rotation.y += 0.001;
    if (moonRef.current)  moonRef.current.rotation.y  += 0.005;
    if (shipRef.current) {
      if (isStarted) {
        const elapsed = performance.now() - startTime.current;
        const t = (elapsed * 0.00006) % 1;
        const pos = curve.getPointAt(Math.min(t, 0.9999));
        shipRef.current.position.copy(pos);
      } else {
        // Hold at T=0 (Launch/LEO start)
        const pos = curve.getPointAt(0);
        shipRef.current.position.copy(pos);
      }
    }
  });

  return (
    <Suspense fallback={null}>
      <ambientLight intensity={0.15} />
      <directionalLight position={[500, 50, 20]} intensity={3.5} color="#fff8e7" />
      <OrbitControls
        enablePan enableZoom enableRotate
        maxDistance={500}
        minDistance={4}
        target={[90, 0, 0]}
      />

      {/* == EARTH ========================================================= */}
      <Sphere ref={earthRef} args={[3, 64, 64]} position={[0, 0, 0]}>
        <meshPhongMaterial
          map={earthColor}
          normalMap={earthNormal}
          specularMap={earthSpecular}
          shininess={15}
        />
        <Html position={[0, 4.5, 0]} center>
          <div style={{ color: '#94a3b8', fontSize: '0.75rem', fontWeight: '800', pointerEvents: 'none', letterSpacing: '3px', textShadow: '0 0 12px #000' }}>EARTH</div>
        </Html>
      </Sphere>

      {/* == TRAJECTORY ===================================================== */}
      {/* Glow underlay */}
      <Line points={points} color="#3b82f6" lineWidth={7} transparent opacity={0.1} />
      {/* Free-space */}
      {freePts.length > 1 && (
        <Line points={freePts} color="#60a5fa" lineWidth={2} transparent opacity={0.75} />
      )}
      {/* Outer belt zone */}
      {outerPts.length > 1 && (
        <Line points={outerPts} color="#16a34a" lineWidth={3.5} transparent opacity={1.0} />
      )}
      {/* Inner belt zone */}
      {innerPts.length > 1 && (
        <Line points={innerPts} color="#f97316" lineWidth={4.5} transparent opacity={1.0} />
      )}
      
      {/* Highlight Phase */}
      {highlightPts.length > 1 && (
        <Line points={highlightPts} color="#eab308" lineWidth={12} transparent opacity={0.8} />
      )}

      {/* == BELT CROSSING MARKERS ========================================== */}
      {innerCrossings.slice(0, 8).map((p, i) => (
        <mesh key={`ic-${i}`} position={p.toArray()}>
          <octahedronGeometry args={[0.35, 0]} />
          <meshStandardMaterial color="#f97316" emissive="#f97316" emissiveIntensity={4} />
        </mesh>
      ))}
      {outerCrossings.slice(0, 8).map((p, i) => (
        <mesh key={`oc-${i}`} position={p.toArray()}>
          <octahedronGeometry args={[0.45, 0]} />
          <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={3} />
        </mesh>
      ))}

      {/* == TLI BURN MARKER ================================================ */}
      <mesh position={tliPoint.toArray()}>
        <octahedronGeometry args={[0.3, 0]} />
        <meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={5} />
        <Html position={[0, 1.3, 0]} center>
          <div style={{ color: '#facc15', fontSize: '0.5rem', fontWeight: 'bold', pointerEvents: 'none', letterSpacing: '2px', textShadow: '0 0 8px #000' }}>TLI BURN</div>
        </Html>
      </mesh>

      {/* == ORION ========================================================== */}
      <Sphere ref={shipRef} args={[0.35, 16, 16]} position={[0, 0, 3.08]}>
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={2.5} />
        <Html position={[0, 1.2, 0]} center>
          <div style={{ color: '#38bdf8', fontSize: '0.55rem', fontWeight: 'bold', pointerEvents: 'none', letterSpacing: '2px', textShadow: '0 0 8px #000' }}>ORION</div>
        </Html>
      </Sphere>

      {/* == MOON =========================================================== */}
      <Sphere ref={moonRef} args={[1.8, 64, 64]} position={[181, 0, 0]}>
        <meshStandardMaterial map={moonColor} roughness={0.9} metalness={0.0} />
        <Html position={[0, 3, 0]} center>
          <div style={{ color: '#94a3b8', fontSize: '0.65rem', fontWeight: 'bold', pointerEvents: 'none', letterSpacing: '2px', textShadow: '0 0 10px #000' }}>LUNA</div>
        </Html>
      </Sphere>

      {/* == PERILUNE ======================================================= */}
      <mesh position={perilunePos.toArray()}>
        <octahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial color="#f8fafc" emissive="#f8fafc" emissiveIntensity={3} transparent opacity={0.85} />
        <Html position={[0, 1.3, 0]} center>
          <div style={{ color: '#e2e8f0', fontSize: '0.5rem', pointerEvents: 'none', letterSpacing: '1px', textShadow: '0 0 8px #000' }}>PERILUNE</div>
        </Html>
      </mesh>

      {/* == VAN ALLEN BELTS (Bow Shock Toruses) ============================ */}
      {showRadiationField && (
        <group>
          {/* Inner Belt (proton) */}
          <BowShockTorus
            args={[5.1, 1.65, 64, 128]}
            position={[0, 0, 0]}
            rotation={[Math.PI / 2 + 0.19, 0, 0]}
            innerColor="#f97316"
            outerColor="#ef4444"
          />
          {/* Outer Belt (electron) */}
          <BowShockTorus
            args={[11.7, 3.1, 64, 128]}
            position={[0, 0, 0]}
            rotation={[Math.PI / 2 + 0.19, 0, 0]}
            innerColor="#16a34a"
            outerColor="#0ea5e9"
          />
          {/* Outermost magnetosphere envelope */}
          <BowShockTorus
            args={[18, 5.5, 48, 96]}
            position={[0, 0, 0]}
            rotation={[Math.PI / 2 + 0.19, 0, 0]}
            innerColor="#1e3a8a"
            outerColor="#0c4a6e"
          />
        </group>
      )}
    </Suspense>
  );
};

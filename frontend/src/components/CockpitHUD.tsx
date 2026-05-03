import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { LineChart, Line, ResponsiveContainer } from 'recharts';
import type { SimulationData } from '../types/simulation';
import { PhysiologyChart } from './PhysiologyChart';
import { PhaseSpaceGraph } from './PhaseSpaceGraph';
import { RiskHeatmap } from './RiskHeatmap';
import { TrajectoryMap } from './TrajectoryMap';
import { CockpitScene } from './CockpitScene';
import { DoseRateLegend } from './DoseRateLegend';
import { NutritionPanel } from './NutritionPanel';
import {
  Heart, Wind, Activity as Meds, Shield, AlertTriangle, Activity, Database,
} from 'lucide-react';
import '../App.css';

// ─── Compact monitor display components (DOM overlays over 3D screens) ─────────

const monStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  background: 'linear-gradient(160deg, #020c16 0%, #04121e 100%)',
  color: '#7dd3fc',
  fontFamily: '"Courier New", monospace',
  padding: '10px',
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  overflow: 'hidden',
};

const mLabel: React.CSSProperties = {
  fontSize: '8px',
  letterSpacing: '2px',
  color: '#38bdf8',
  fontWeight: 'bold',
  textTransform: 'uppercase',
  marginBottom: '1px',
  flexShrink: 0,
};

const mDivider: React.CSSProperties = {
  height: '1px',
  background: 'linear-gradient(90deg, transparent, #1e4a6a, transparent)',
  flexShrink: 0,
  margin: '2px 0',
};

const LeftMonitorOverlay: React.FC<{ data: SimulationData[] }> = ({ data }) => {
  const last = data[data.length - 1];
  const hr   = last?.HR_filtered   ?? 0;
  const resp = last?.Resp_filtered ?? 0;
  const hrData   = data.slice(-60).map(d => ({ v: d.HR_filtered   }));
  const respData = data.slice(-60).map(d => ({ v: d.Resp_filtered }));

  return (
    <div style={monStyle}>
      <div style={mLabel}>● Cardiac Overview</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', flexShrink: 0 }}>
        <span style={{ fontSize: '22px', fontWeight: 'bold', color: '#f87171', lineHeight: 1 }}>{hr.toFixed(0)}</span>
        <span style={{ fontSize: '9px', color: '#94a3b8' }}>BPM</span>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={hrData} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
            <Line type="monotone" dataKey="v" stroke="#ef4444" dot={false} strokeWidth={1.5} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div style={mDivider} />

      <div style={mLabel}>● Respiratory Overview</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', flexShrink: 0 }}>
        <span style={{ fontSize: '22px', fontWeight: 'bold', color: '#60a5fa', lineHeight: 1 }}>{resp.toFixed(1)}</span>
        <span style={{ fontSize: '9px', color: '#94a3b8' }}>/min</span>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={respData} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
            <Line type="monotone" dataKey="v" stroke="#3b82f6" dot={false} strokeWidth={1.5} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

const RightMonitorOverlay: React.FC<{ data: SimulationData[] }> = ({ data }) => {
  const last     = data[data.length - 1];
  const dose_mSv = (last?.Absorbed_Dose ?? 0) * 1000;
  const systolic = last?.Systolic ?? 120;
  const diastolic = last?.Diastolic ?? 80;
  const spo2     = last?.SpO2_filtered ?? 99;
  const riskPhase = last?.Mission_Phase ?? 'AWAITING';
  const doseColor = dose_mSv > 500 ? '#ef4444' : dose_mSv > 100 ? '#f59e0b' : '#22c55e';
  const doseData  = data.slice(-60).map(d => ({ v: d.Absorbed_Dose * 1000 }));

  return (
    <div style={monStyle}>
      <div style={mLabel}>● Dosimetry Breakdown</div>
      <div style={{ fontSize: '7px', color: '#64748b', letterSpacing: '1px', flexShrink: 0 }}>ABSORBED DOSE (μGy/hr)</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', flexShrink: 0 }}>
        <span style={{ fontSize: '22px', fontWeight: 'bold', color: doseColor, lineHeight: 1 }}>{dose_mSv.toFixed(3)}</span>
        <span style={{ fontSize: '9px', color: '#94a3b8' }}>mSv</span>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={doseData} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
            <Line type="monotone" dataKey="v" stroke={doseColor} dot={false} strokeWidth={1.5} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div style={mDivider} />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', flexShrink: 0 }}>
        <div>
          <div style={{ fontSize: '7px', color: '#64748b', letterSpacing: '1px' }}>BLOOD PRESSURE</div>
          <div style={{ fontSize: '16px', fontWeight: 'bold', color: '#a78bfa' }}>
            {systolic.toFixed(0)}<span style={{ fontSize: '9px' }}>/{diastolic.toFixed(0)}</span>
          </div>
          <div style={{ fontSize: '7px', color: '#475569' }}>mmHg</div>
        </div>
        <div>
          <div style={{ fontSize: '7px', color: '#64748b', letterSpacing: '1px' }}>SpO₂</div>
          <div style={{ fontSize: '16px', fontWeight: 'bold', color: '#34d399' }}>
            {spo2.toFixed(1)}<span style={{ fontSize: '9px' }}>%</span>
          </div>
          <div style={{ fontSize: '7px', color: '#475569' }}>SATURATION</div>
        </div>
      </div>

      <div style={mDivider} />
      <div style={{ fontSize: '7px', color: '#475569', letterSpacing: '1px', flexShrink: 0 }}>
        PHASE: <span style={{ color: '#7dd3fc' }}>{riskPhase.toUpperCase()}</span>
      </div>
    </div>
  );
};

export const CockpitHUD: React.FC = () => {
  const [data, setData]         = useState<SimulationData[]>([]);
  const [allData, setAllData]   = useState<SimulationData[]>([]); // full mission accumulator
  const [status, setStatus]     = useState<'connecting' | 'connected' | 'disconnected' | 'simulating' | 'idle' | 'complete'>('idle');
  const [engineMessage, setEngineMessage] = useState<string>('');
  const [currentPhase, setCurrentPhase]   = useState<string>('MISSION PRE-START');
  const [showPhaseSplash, setShowPhaseSplash] = useState(false);
  const [ws, setWs]             = useState<WebSocket | null>(null);
  const [chartViewMode, setChartViewMode] = useState<'phase' | 'mission'>('phase');

  // Simulation params
  const [mode, setMode]         = useState<'live' | 'replay'>('replay');
  const [doseRate, setDoseRate] = useState<number>(0.05);
  const [speedFactor, setSpeedFactor] = useState<number>(10); // 10x = 20ms/row

  // Derived: animation duration in ms to match server emit rate
  const animDurationMs = Math.round(200 / speedFactor);

  // UI state
  const [activeView, setActiveView]               = useState<'COCKPIT' | 'TRAJECTORY' | 'VITALS'>('COCKPIT');
  const [selectedPhaseIndex, setSelectedPhaseIndex] = useState<number | null>(null);
  const [showTimeline, setShowTimeline]           = useState<boolean>(true);
  const [expandedChart, setExpandedChart]         = useState<'HR_filtered' | 'MAP_filtered' | 'Norepinephrine'>('HR_filtered');
  const [showRadiationField, setShowRadiationField] = useState(true);
  const [shieldActive, setShieldActive]           = useState(false);
  const [medsActive, setMedsActive]               = useState(false);
  const [showConfig, setShowConfig]               = useState(true); // Default to true to show config before start

  // Mouse position — used for cockpit parallax
  const [mouseX, setMouseX] = useState(0);
  const [mouseY, setMouseY] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!containerRef.current) return;
    const { left, top, width, height } = containerRef.current.getBoundingClientRect();
    setMouseX(((e.clientX - left) / width) * 2 - 1);
    setMouseY(-((e.clientY - top) / height) * 2 + 1);
  }, []);

  const current: SimulationData = data[data.length - 1] ?? {
    Time: 0, HeartRate: 0, MAP: 0, Absorbed_Dose: 0,
    HR_filtered: 0, MAP_filtered: 0, Resp_filtered: 0, SpO2_filtered: 0,
    Risk_Level: 'Normal', Mission_Phase: 'AWAITING TELEMETRY',
    Systolic: 120, Diastolic: 80, BloodVolume: 5000,
    CardiacOutput: 5600, Time_To_Critical_HR: Infinity,
  };

  // ── WebSocket ──────────────────────────────────────────────────────────────

  const startMission = useCallback(() => {
    if (ws) { ws.onclose = null; ws.close(); } 
    
    // Hard clear buffers before attempting new connection
    setData([]);
    setAllData([]);
    setStatus('connecting');
    setShowConfig(false);

    const newWs = new WebSocket('ws://localhost:8000/ws/data');
    newWs.onopen = () => {
      setChartViewMode('phase');
      newWs.send(JSON.stringify({ 
        mode, 
        dose_rate: doseRate, 
        monte_carlo: true, 
        speed_factor: speedFactor,
        shielding_active: shieldActive,
        meds_active: medsActive
      }));
    };
    newWs.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'STATUS') {
          if (msg.message === 'MISSION_COMPLETE') {
            // Mission done — re-enable the restart button and switch to full-mission view
            setStatus('complete');
            setChartViewMode('mission');
            setEngineMessage('MISSION COMPLETE');
          } else {
            setStatus('simulating');
            setEngineMessage(msg.message.replace(/_/g, ' '));
          }
        } else if (msg.type === 'PHASE_START') {
          setCurrentPhase(msg.phase);
          setData([]);  // Clear ONLY the per-phase buffer
          setShowPhaseSplash(true);
          setTimeout(() => setShowPhaseSplash(false), 3500);
        } else if (msg.type === 'DATA') {
          setStatus('connected');
          const pt: SimulationData = msg.payload;
          setData(prev => {
            const updated = [...prev, pt];
            return updated.length > 500 ? updated.slice(updated.length - 500) : updated;
          });
          setAllData(prev => [...prev, pt]);
        } else if (msg.type === 'DATA_BATCH') {
          setStatus('connected');
          const pts: SimulationData[] = msg.payload;
          setData(prev => {
            const updated = [...prev, ...pts];
            return updated.length > 500 ? updated.slice(updated.length - 500) : updated;
          });
          setAllData(prev => [...prev, ...pts]);
        }
      } catch (err) { console.error('WS parse error:', err); }
    };
    newWs.onclose = () => { setStatus('idle'); };
    setWs(newWs);
  }, [ws, mode, doseRate, speedFactor]);

  const toggleShield = useCallback(() => {
    setShieldActive(prev => {
      const next = !prev;
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ action: next ? 'SHIELD_ON' : 'SHIELD_OFF' }));
      return next;
    });
  }, [ws]);

  const toggleMeds = useCallback(() => {
    setMedsActive(prev => {
      const next = !prev;
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ action: next ? 'MEDS_ON' : 'MEDS_OFF' }));
      return next;
    });
  }, [ws]);

  useEffect(() => { return () => ws?.close(); }, [ws]);

  // ── Derived values ──────────────────────────────────────────────────────────

  const timeToCriticalValue =
    current.Time_To_Critical_HR !== undefined &&
    current.Time_To_Critical_HR !== null &&
    Number.isFinite(current.Time_To_Critical_HR)
      ? current.Time_To_Critical_HR
      : Math.max(0, (1.0 - current.Absorbed_Dose) / doseRate);

  const timeToCritical = timeToCriticalValue > 1000 ? 'N/A' : timeToCriticalValue.toFixed(1) + 's';

  const isCritical  = current.Risk_Level?.includes('Red') ?? false;
  const isWarning   = current.Risk_Level?.includes('Yellow') ?? false;
  const isVanAllen  = (current.Mission_Phase || '').toUpperCase().includes('VAN ALLEN');
  const dose_mSv    = current.Absorbed_Dose * 1000;

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <>
      <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      style={{
        position: 'relative', width: '100vw', height: '100vh',
        overflow: 'hidden', backgroundColor: 'black',
        color: '#e2e8f0', fontFamily: '"Inter", sans-serif',
      }}
    >

      {/* ── WebGL canvas: stars + cockpit geometry + trajectory ────────────── */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 0 }}>
        <Canvas camera={{ position: [0, 1.2, 6], fov: 65 }}>
          {/* CockpitScene manages camera switching internally */}
          <CockpitScene
            data={data}
            activeView={activeView}
            mouseX={mouseX}
            mouseY={mouseY}
          />

          {/* Trajectory map — rendered alongside when in TRAJECTORY view */}
          {activeView === 'TRAJECTORY' && (
            <TrajectoryMap
              phase={current.Mission_Phase || 'IDLE'}
              showRadiationField={showRadiationField}
              isStarted={status === 'simulating' || status === 'connected'}
              selectedPhaseIndex={selectedPhaseIndex}
            />
          )}
        </Canvas>
      </div>

      {/* ── Monitor screen DOM overlays ─────────────────────────────────────── */}
      {/* These are absolutely-positioned DOM panels layered over the 3D monitor geometry. */}
      {/* Positions tuned to match the 3D screen locations at camera [0, 0.8, 4.5] FOV 70. */}
      {activeView === 'COCKPIT' && (
        <>
          {/* Left monitor — cardiac / respiratory */}
          <div style={{
            position: 'absolute',
            left: '19%', top: '17%',
            width: '20%', height: '32%',
            zIndex: 9,
            pointerEvents: 'none',
            border: '1px solid rgba(26,90,140,0.6)',
            borderRadius: '3px',
            overflow: 'hidden',
            boxShadow: '0 0 20px rgba(14,116,144,0.15), inset 0 0 15px rgba(6,18,30,0.8)',
          }}>
            <LeftMonitorOverlay data={data} />
          </div>

          {/* Right monitor — dosimetry / haemodynamics */}
          <div style={{
            position: 'absolute',
            right: '19%', top: '17%',
            width: '20%', height: '32%',
            zIndex: 9,
            pointerEvents: 'none',
            border: '1px solid rgba(26,90,140,0.6)',
            borderRadius: '3px',
            overflow: 'hidden',
            boxShadow: '0 0 20px rgba(14,116,144,0.15), inset 0 0 15px rgba(6,18,30,0.8)',
          }}>
            <RightMonitorOverlay data={data} />
          </div>
        </>
      )}

      {/* ── Vitals detail view (DOM, no WebGL risk) ─────────────────────── */}
      {activeView === 'VITALS' && (
        <div style={{
          position: 'absolute', inset: '11vh 6vw 24vh 6vw', zIndex: 15,
          display: 'flex', flexDirection: 'column', gap: '0.8rem',
          overflowY: 'auto', paddingRight: '10px'
        }}>
          {(() => {
            const chartData = chartViewMode === 'mission' 
              ? allData 
              : (selectedPhaseIndex !== null ? allData.filter(d => d.Phase_Index === selectedPhaseIndex) : data);
            return (
              <>

                {/* Chart view mode toggle */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '-0.2rem' }}>
                  <div style={{ display: 'flex', gap: '4px', background: '#0f172a', padding: '3px', borderRadius: '0.5rem', border: '1px solid #1e293b' }}>
                    <button
                      onClick={() => setChartViewMode('phase')}
                      style={{ padding: '0.3rem 0.8rem', borderRadius: '4px', border: 'none', cursor: 'pointer', fontSize: '0.7rem', fontWeight: 700,
                        background: chartViewMode === 'phase' ? '#38bdf8' : 'transparent', color: chartViewMode === 'phase' ? '#0f172a' : '#64748b' }}
                    >
                      📡 PHASE VIEW
                    </button>
                    <button
                      onClick={() => setChartViewMode('mission')}
                      style={{ padding: '0.3rem 0.8rem', borderRadius: '4px', border: 'none', cursor: 'pointer', fontSize: '0.7rem', fontWeight: 700,
                        background: chartViewMode === 'mission' ? '#f59e0b' : 'transparent', color: chartViewMode === 'mission' ? '#0f172a' : '#64748b' }}
                    >
                      🛸 MISSION PORTFOLIO
                    </button>
                  </div>
                  <span style={{ fontSize: '0.65rem', color: '#475569' }}>
                    {chartData.length} pts · {chartViewMode === 'mission' ? 'All 7 phases' : `${currentPhase}`}
                  </span>
                  {status === 'complete' && (
                    <span style={{ fontSize: '0.65rem', color: '#10b981', fontWeight: 700, letterSpacing: '1px', animation: 'pulse 2s infinite' }}>
                      ✓ MISSION COMPLETE
                    </span>
                  )}
                </div>

                <div style={{ background: 'rgba(2,6,23,0.8)', padding: '1rem', borderRadius: '1rem', border: '1px solid #1e293b', display: 'flex', flexDirection: 'column', minHeight: '350px' }}>
                  
                  {/* Dynamic Chart Tabs */}
                  <div style={{ display: 'flex', gap: '8px', marginBottom: '1rem', borderBottom: '1px solid #1e293b', paddingBottom: '0.5rem' }}>
                    <button onClick={() => setExpandedChart('HR_filtered')} style={{ background: expandedChart === 'HR_filtered' ? '#ef4444' : 'transparent', color: expandedChart === 'HR_filtered' ? '#fff' : '#94a3b8', border: 'none', padding: '0.5rem 1rem', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.75rem', transition: 'all 0.2s' }}>
                      ❤️ HEART RATE
                    </button>
                    <button onClick={() => setExpandedChart('MAP_filtered')} style={{ background: expandedChart === 'MAP_filtered' ? '#a78bfa' : 'transparent', color: expandedChart === 'MAP_filtered' ? '#fff' : '#94a3b8', border: 'none', padding: '0.5rem 1rem', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.75rem', transition: 'all 0.2s' }}>
                      🩸 BLOOD PRESSURE
                    </button>
                    <button onClick={() => setExpandedChart('Norepinephrine')} style={{ background: expandedChart === 'Norepinephrine' ? '#d946ef' : 'transparent', color: expandedChart === 'Norepinephrine' ? '#fff' : '#94a3b8', border: 'none', padding: '0.5rem 1rem', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.75rem', transition: 'all 0.2s' }}>
                      💊 NOREPINEPHRINE
                    </button>
                    
                    <div style={{ marginLeft: 'auto', alignSelf: 'center', color: '#64748b', fontSize: '0.7rem', fontWeight: 600, letterSpacing: '1px' }}>
                      {chartViewMode === 'mission' ? 'MISSION PORTFOLIO VIEW' : 'PHASE VIEW'}
                    </div>
                  </div>

                  {/* Render only the selected chart large and cleanly */}
                  <div style={{ flex: 1, minHeight: '200px' }}>
                    {expandedChart === 'HR_filtered' && (
                      <PhysiologyChart data={chartData} dataKey="HR_filtered" baselineKey="HeartRate" unit="BPM" color="#ef4444" animDuration={chartViewMode === 'phase' ? animDurationMs : 0} />
                    )}
                    {expandedChart === 'MAP_filtered' && (
                      <PhysiologyChart data={chartData} dataKey="MAP_filtered" baselineKey="MAP" unit="mmHg" color="#a78bfa" animDuration={chartViewMode === 'phase' ? animDurationMs : 0} />
                    )}
                    {expandedChart === 'Norepinephrine' && (
                      <PhysiologyChart data={chartData} dataKey="Norepinephrine" baselineKey="Norepinephrine" unit="ug/L" color="#d946ef" animDuration={chartViewMode === 'phase' ? animDurationMs : 0} />
                    )}
                  </div>
                </div>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '1rem', minHeight: '220px' }}>
                  <div style={{ background: 'rgba(2,6,23,0.8)', padding: '1rem', borderRadius: '1rem', border: '1px solid #1e293b' }}>
                    <RiskHeatmap data={chartData} dataLength={chartData.length} />
                  </div>
                  <div style={{ background: 'rgba(2,6,23,0.8)', padding: '1rem', borderRadius: '1rem', border: '1px solid #1e293b' }}>
                    <div style={{ color: '#94a3b8', fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '0.5rem', letterSpacing: '1px' }}>PHYSIOLOGICAL ATTRACTOR (HR vs MAP)</div>
                    <div style={{ height: '180px' }}><PhaseSpaceGraph data={chartData} /></div>
                  </div>
                </div>

                {/* ── Nutrition (scroll down to see) ──────────────────────── */}
                <div style={{ background: 'rgba(2,6,23,0.8)', padding: '1rem', borderRadius: '1rem', border: '1px solid #1e293b' }}>
                  <div style={{ color: '#94a3b8', fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '1rem', letterSpacing: '1px' }}>
                    🥗 CREW NUTRITION &amp; HYDRATION
                  </div>
                  <NutritionPanel data={allData} />
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* ── Phase Splash Screen ─────────────────────────────────────────── */}
      {showPhaseSplash && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 1000,
          background: 'rgba(2,6,23,0.9)', display: 'flex', flexDirection: 'column',
          justifyContent: 'center', alignItems: 'center', pointerEvents: 'none',
          animation: 'fadeInOut 3.5s forwards',
        }}>
          <div style={{ fontSize: '1rem', color: '#38bdf8', letterSpacing: '8px', marginBottom: '1rem', fontWeight: 900 }}>COMMENCING MISSION PHASE</div>
          <div style={{ fontSize: '4rem', color: '#fff', fontWeight: 900, textAlign: 'center', letterSpacing: '2px', textTransform: 'uppercase' }}>
            {currentPhase}
          </div>
          <div style={{ marginTop: '2rem', width: '300px', height: '2px', background: 'linear-gradient(90deg, transparent, #38bdf8, transparent)' }} />
        </div>
      )}

      {/* ── Mission Progress Timeline (Always present at top) ───────────── */}
      <button 
        onClick={() => setShowTimeline(!showTimeline)}
        style={{
          position: 'absolute', top: '4.2rem', right: '2rem', zIndex: 95,
          background: 'transparent', border: '1px solid #334155', borderRadius: '4px',
          color: '#94a3b8', padding: '0.2rem 0.6rem', cursor: 'pointer',
          fontSize: '0.55rem', fontWeight: 800, letterSpacing: '1px',
          transition: 'all 0.2s'
        }}
      >
        {showTimeline ? 'HIDE TIMELINE' : 'SHOW TIMELINE'}
      </button>

      {showTimeline && (
        <div style={{ position: 'absolute', top: '5.5rem', left: '2rem', right: '2rem', zIndex: 90, display: 'flex', gap: '8px' }}>
          {['LEO', 'VAN ALLEN OUT', 'TRANS-LUNAR', 'LUNAR FLYBY', 'TRANS-EARTH', 'VAN ALLEN IN', 'RE-ENTRY'].map((p, idx) => {
            const isPhaseActive = currentPhase.toUpperCase().includes(p.replace(' ', '')) || current.Mission_Phase?.toUpperCase().includes(p);
            const isSelected = selectedPhaseIndex === idx;
            const isFaded = selectedPhaseIndex !== null && selectedPhaseIndex !== idx;
            return (
              <div key={p} 
                onClick={() => setSelectedPhaseIndex(isSelected ? null : idx)}
                style={{
                  flex: 1, display: 'flex', flexDirection: 'column', gap: '6px',
                  cursor: 'pointer', transition: 'all 0.3s',
                  opacity: isFaded ? 0.3 : 1
                }}
              >
                {/* The Timeline Bar */}
                <div style={{
                  height: '8px', background: isPhaseActive || isSelected ? '#38bdf8' : '#475569',
                  borderRadius: '4px', transition: 'all 0.5s',
                  boxShadow: isPhaseActive || isSelected ? '0 0 12px #38bdf8' : 'none',
                }} />
                {/* The Phase Label */}
                <div style={{ 
                  fontSize: '0.65rem', textAlign: 'center', fontWeight: 800, letterSpacing: '1px',
                  color: isPhaseActive || isSelected ? '#ffffff' : '#e2e8f0',
                  textShadow: isPhaseActive || isSelected ? '0 0 10px rgba(56,189,248,0.8)' : 'none'
                }}>
                  {p}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── View selector tabs ───────────────────────────────────────────── */}
      <div style={{
        position: 'absolute', top: '1.5rem', left: '2rem', zIndex: 100,
        display: 'flex', gap: '0.5rem',
        background: 'rgba(15,23,42,0.5)', padding: '0.5rem',
        borderRadius: '1rem', backdropFilter: 'blur(8px)', border: '1px solid #334155',
      }}>
        {(['COCKPIT', 'TRAJECTORY', 'VITALS'] as const).map(view => (
          <button
            key={view}
            onClick={() => setActiveView(view)}
            style={{
              padding: '0.75rem 1.5rem', borderRadius: '0.5rem',
              border: 'none', cursor: 'pointer',
              background: activeView === view ? '#38bdf8' : 'transparent',
              color:      activeView === view ? '#020617' : '#94a3b8',
              fontWeight: 800, fontSize: '0.85rem',
              letterSpacing: '1px', transition: 'all 0.2s', pointerEvents: 'auto',
            }}
          >
            {view}
          </button>
        ))}
      </div>

      {/* ── Mission status visor ─────────────────────────────────────────── */}
      <div style={{ position: 'absolute', top: '2rem', left: '50%', transform: 'translateX(-50%)', zIndex: 100 }}>
        <div style={{
          padding: '0.75rem 3rem',
          background: isVanAllen ? 'rgba(220,38,38,0.3)' : 'rgba(15,23,42,0.5)',
          border: `1px solid ${isVanAllen ? '#ef4444' : '#334155'}`,
          borderRadius: '1rem',
          color: isVanAllen ? '#fca5a5' : '#e2e8f0',
          fontWeight: 800, letterSpacing: '4px',
          backdropFilter: 'blur(8px)',
          boxShadow: isVanAllen ? '0 0 20px rgba(239,68,68,0.4)' : 'none',
        }}>
          MISSION STATUS: {selectedPhaseIndex !== null 
            ? ['LEO', 'VAN ALLEN OUT', 'TRANS-LUNAR', 'LUNAR FLYBY', 'TRANS-EARTH', 'VAN ALLEN IN', 'RE-ENTRY'][selectedPhaseIndex]
            : current.Mission_Phase || 'IDLE'
          }
        </div>
      </div>

      {/* ── Holographic HUD overlay ───────────────────────────────────────── */}
      <div style={{
        position: 'absolute', inset: 'min(4vw,4vh)', zIndex: 10,
        display: 'flex', flexDirection: 'column', pointerEvents: 'none',
      }}>

        {/* Top-center risk status */}
        {activeView !== 'VITALS' && (
          <div style={{
            alignSelf: 'center', marginTop: '8vh', padding: '1rem 3rem',
            background: isCritical ? 'rgba(220,38,38,0.2)' : isWarning ? 'rgba(217,119,6,0.2)' : 'rgba(16,185,129,0.1)',
            backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
            border: `1px solid ${isCritical ? '#ef4444' : isWarning ? '#fbbf24' : '#10b981'}`,
            borderRadius: '0.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center',
            boxShadow: `0 0 20px ${isCritical ? 'rgba(239,68,68,0.5)' : 'rgba(16,185,129,0.2)'}`,
          }}>
            <div style={{ fontSize: '1rem', letterSpacing: '4px', color: isCritical ? '#ef4444' : isWarning ? '#fbbf24' : '#10b981', fontWeight: 900 }}>
              {current.Risk_Level.toUpperCase()}
            </div>
          </div>
        )}

        {/* Left-side vitals hologram */}
        {activeView === 'TRAJECTORY' && (
          <div style={{ position: 'absolute', left: '2vw', top: '20vh', width: '320px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <VitalsHoloCard title="Heart Rate"     value={current.HR_filtered.toFixed(0)}   unit="BPM"  icon={<Heart     size={24} color="#f87171" />} alert={current.HR_filtered > 100} />
            <VitalsHoloCard title="Blood Pressure" value={`${current.Systolic?.toFixed(0)}/${current.Diastolic?.toFixed(0)}`} unit="mmHg" icon={<Activity  size={24} color="#60a5fa" />} />
            <VitalsHoloCard title="SpO2"           value={current.SpO2_filtered?.toFixed(1)} unit="%"    icon={<Wind      size={24} color="#34d399" />} />
            <VitalsHoloCard title="Absorbed Dose"  value={dose_mSv.toFixed(1)}               unit="mSv"  icon={<AlertTriangle size={24} color={dose_mSv > 50 ? '#f87171' : '#c084fc'} />} alert={dose_mSv > 50} />
          </div>
        )}
      </div>

      {/* ── radiation field legend (TRAJECTORY view) ─────────────────────── */}
      {activeView === 'TRAJECTORY' && showRadiationField && <DoseRateLegend />}

      {/* ── Physical console layer (bottom DOM) ──────────────────────────── */}
      <div style={{
        position: 'absolute', bottom: 0, left: 0, right: 0, height: '22vh',
        background: 'linear-gradient(to bottom, transparent, #090e17 20%, #020617)',
        zIndex: 20, display: 'flex', justifyContent: 'space-between',
        alignItems: 'flex-end', padding: '2rem 6vw',
      }}>

        {/* Left: intervention indicators */}
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
          <div style={{ 
            padding: '0.5rem 1rem', borderRadius: '0.5rem', border: '1px solid #1e293b',
            background: shieldActive ? 'rgba(59,130,246,0.2)' : 'rgba(15,23,42,0.5)',
            color: shieldActive ? '#60a5fa' : '#475569', fontSize: '0.7rem', fontWeight: 900
          }}>
            SHIELDING: {shieldActive ? 'ACTIVE' : 'OFF'}
          </div>
          <div style={{ 
            padding: '0.5rem 1rem', borderRadius: '0.5rem', border: '1px solid #1e293b',
            background: medsActive ? 'rgba(16,185,129,0.2)' : 'rgba(15,23,42,0.5)',
            color: medsActive ? '#34d399' : '#475569', fontSize: '0.7rem', fontWeight: 900
          }}>
            PROPHYLAXIS: {medsActive ? 'ADMINISTERED' : 'NONE'}
          </div>
        </div>

        {/* Center: mission control */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem', paddingBottom: '1rem' }}>
          
          {/* Mode: Replay / Live */}
          <div style={{ display: 'flex', gap: '1rem', background: '#0f172a', padding: '0.4rem', borderRadius: '1rem', border: '1px solid #1e293b' }}>
            <button onClick={() => setMode('replay')} style={{ ...radioStyle, background: mode === 'replay' ? '#334155' : 'transparent', color: mode === 'replay' ? '#fff' : '#64748b' }}>Replay</button>
            <button onClick={() => setMode('live')}   style={{ ...radioStyle, background: mode === 'live'   ? '#ef4444' : 'transparent', color: mode === 'live'   ? '#fff' : '#64748b' }}>Live Mode</button>
          </div>

          {/* Speed selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.65rem', color: '#64748b', letterSpacing: '1px', fontWeight: 700 }}>SIM SPEED</span>
            <div style={{ display: 'flex', gap: '4px', background: '#0f172a', padding: '3px', borderRadius: '0.5rem', border: '1px solid #1e293b' }}>
              {([1, 10, 50, 100] as const).map(s => (
                <button
                  key={s}
                  onClick={() => setSpeedFactor(s)}
                  style={{
                    ...radioStyle,
                    padding: '0.25rem 0.6rem',
                    fontSize: '0.7rem',
                    background: speedFactor === s ? '#38bdf8' : 'transparent',
                    color:      speedFactor === s ? '#0f172a' : '#64748b',
                    fontWeight: speedFactor === s ? 900 : 600,
                    borderRadius: '4px',
                  }}
                >
                  {s}x
                </button>
              ))}
            </div>
            <span style={{ fontSize: '0.6rem', color: '#475569' }}>
              ~{Math.round(200 / speedFactor)}ms/pt
            </span>
          </div>

          <button
            onClick={() => {
              if (status === 'complete' || status === 'idle' || allData.length > 0) {
                 setShowConfig(true); 
              } else {
                 startMission();
              }
            }}
            disabled={status === 'simulating' || status === 'connecting'}
            style={{
              padding: '1rem 3rem', borderRadius: '0.5rem', border: '2px solid #ef4444',
              background: (status === 'simulating' || status === 'connecting') ? '#7f1d1d' : '#ef4444',
              color: 'white', fontSize: '1.2rem', fontWeight: 900,
              letterSpacing: '2px', cursor: (status === 'simulating' || status === 'connecting') ? 'not-allowed' : 'pointer',
              boxShadow: (status === 'simulating' || status === 'connecting') ? 'none' : '0 0 15px rgba(239,68,68,0.4)',
              textTransform: 'uppercase', transition: 'all 0.2s',
            }}
          >
            {status === 'simulating' || status === 'connecting'
              ? 'ENGINE RUNNING'
              : allData.length > 0
              ? 'NEW SIMULATION'
              : 'INITIALIZE MISSION'}
          </button>
        </div>

        {/* Right: trajectory toggles */}
        <div style={{ paddingBottom: '1rem', width: '220px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {activeView === 'TRAJECTORY' && (
            <button
              onClick={() => setShowRadiationField(!showRadiationField)}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '1rem',
                background: showRadiationField ? '#3b82f6' : '#1e293b',
                border: '1px solid #334155', borderRadius: '0.75rem',
                color: showRadiationField ? 'white' : '#94a3b8',
                fontSize: '0.85rem', fontWeight: 800, cursor: 'pointer',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.1)',
                transition: 'all 0.2s', alignSelf: 'flex-end', pointerEvents: 'auto',
              }}
            >
              <Database size={16} /> RADIATION FIELD
            </button>
          )}
        </div>
      </div>
    </div>

    {/* ── Mission Configuration Modal (Pre-Flight Decisions) ───────────────── */}
    {showConfig && (
      <div style={{
        position: 'absolute', inset: 0, zIndex: 5000,
        background: 'rgba(2, 6, 23, 0.95)', backdropFilter: 'blur(15px)',
        display: 'flex', justifyContent: 'center', alignItems: 'center'
      }}>
        <div style={{
          width: '600px', background: '#0f172a', border: '1px solid #1e293b',
          borderRadius: '1.5rem', padding: '3rem', display: 'flex', flexDirection: 'column',
          gap: '2rem', boxShadow: '0 25px 50px -12px rgba(0,0,0,1)',
          animation: 'modalSlideUp 0.4s ease-out'
        }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ color: '#38bdf8', fontSize: '0.9rem', fontWeight: 900, letterSpacing: '4px', marginBottom: '0.5rem' }}>STRATEGIC MISSION SETUP</div>
            <h1 style={{ fontSize: '2.5rem', fontWeight: 900, color: 'white', margin: 0, letterSpacing: '-1px' }}>ARTEMIS II DIGITAL TWIN</h1>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div style={{ 
              background: shieldActive ? 'rgba(59,130,246,0.1)' : '#1e293b', 
              padding: '1.5rem', borderRadius: '1rem', border: `1px solid ${shieldActive ? '#3b82f6' : '#334155'}`,
              transition: 'all 0.3s'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ color: 'white', fontWeight: 900, fontSize: '1.1rem' }}>Electromagnetic Shielding</div>
                  <div style={{ color: '#94a3b8', fontSize: '0.8rem' }}>Reduces GCR/Belt exposure by 40%</div>
                </div>
                <button 
                  onClick={() => setShieldActive(!shieldActive)}
                  style={{ 
                    width: '60px', height: '30px', borderRadius: '15px', 
                    background: shieldActive ? '#3b82f6' : '#020617',
                    border: '2px solid #334155', cursor: 'pointer', transition: 'all 0.3s',
                    position: 'relative'
                  }}>
                  <div style={{ 
                    width: '20px', height: '20px', borderRadius: '50%', background: 'white',
                    position: 'absolute', top: '3px',
                    left: shieldActive ? '33px' : '3px', transition: 'all 0.3s'
                  }} />
                </button>
              </div>
            </div>

            <div style={{ 
              background: medsActive ? 'rgba(16,185,129,0.1)' : '#1e293b', 
              padding: '1.5rem', borderRadius: '1rem', border: `1px solid ${medsActive ? '#10b981' : '#334155'}`,
              transition: 'all 0.3s'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ color: 'white', fontWeight: 900, fontSize: '1.1rem' }}>Radioprotectant Prophylaxis</div>
                  <div style={{ color: '#94a3b8', fontSize: '0.8rem' }}>Internal stress-response attenuation (25%)</div>
                </div>
                <button 
                  onClick={() => setMedsActive(!medsActive)}
                  style={{ 
                    width: '60px', height: '30px', borderRadius: '15px', 
                    background: medsActive ? '#10b981' : '#020617',
                    border: '2px solid #334155', cursor: 'pointer', transition: 'all 0.3s',
                    position: 'relative'
                  }}>
                  <div style={{ 
                    width: '20px', height: '20px', borderRadius: '50%', background: 'white',
                    position: 'absolute', top: '3px',
                    left: medsActive ? '33px' : '3px', transition: 'all 0.3s'
                  }} />
                </button>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
            {allData.length > 0 && (
              <button 
                onClick={() => setShowConfig(false)}
                style={{ flex: 1, padding: '1.2rem', background: 'transparent', border: '1px solid #334155', color: '#94a3b8', borderRadius: '0.75rem', fontWeight: 900, cursor: 'pointer' }}
              >
                RESUME VIEW
              </button>
            )}
            <button 
              onClick={startMission}
              style={{ flex: 2, padding: '1.2rem', background: '#38bdf8', border: 'none', color: '#020617', borderRadius: '0.75rem', fontWeight: 900, cursor: 'pointer', letterSpacing: '1px' }}
            >
              LAUNCH SIMULATION
            </button>
          </div>
        </div>
        <style>{`
          @keyframes modalSlideUp {
            from { opacity: 0; transform: translateY(40px); }
            to { opacity: 1; transform: translateY(0); }
          }
        `}</style>
      </div>
    )}
      </>
    );
  };

// ── Subcomponents ─────────────────────────────────────────────────────────────

const VitalsStatCard = ({ label, value, unit, color, trend, dataKey }: {
  label: string; value: string; unit: string; color: string; trend?: SimulationData[]; dataKey?: string;
}) => (
  <div style={{
    background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(10px)',
    border: '1px solid #1e293b', borderRadius: '1rem', padding: '1rem',
    display: 'flex', flexDirection: 'column', gap: '0.2rem',
    boxShadow: '0 4px 6px -1px rgba(0,0,0,0.3)',
  }}>
    <div style={{ fontSize: '0.65rem', color: '#94a3b8', letterSpacing: '1.5px', fontWeight: 900 }}>{label}</div>
    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
      <div style={{ fontSize: '2.2rem', fontWeight: 900, color: '#f8fafc', fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      <div style={{ fontSize: '0.8rem', fontWeight: 800, color: color }}>{unit}</div>
    </div>
    {trend && dataKey && (
       <div style={{ height: '30px', marginTop: '4px' }}>
         <ResponsiveContainer width="100%" height="100%">
           <LineChart data={trend.slice(-30)}>
             <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
           </LineChart>
         </ResponsiveContainer>
       </div>
    )}
  </div>
);

const VitalsHoloCard = ({ title, value, unit, icon, alert = false }: {
  title: string; value: string | undefined; unit: string;
  icon: React.ReactNode; alert?: boolean;
}) => (
  <div style={{
    padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1.25rem',
    background: alert ? 'rgba(239,68,68,0.1)' : 'rgba(15,23,42,0.4)',
    backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
    border: `1px solid ${alert ? 'rgba(239,68,68,0.5)' : 'rgba(51,65,85,0.5)'}`,
    borderLeft: `4px solid ${alert ? '#ef4444' : '#3b82f6'}`,
    borderRadius: '0.5rem', boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
    pointerEvents: 'auto',
  }}>
    <div style={{ padding: '0.75rem', background: 'rgba(0,0,0,0.3)', borderRadius: '0.5rem' }}>{icon}</div>
    <div>
      <div style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '0.2rem' }}>{title}</div>
      <div style={{ fontSize: '1.75rem', fontWeight: 900, color: alert ? '#fca5a5' : '#f8fafc', textShadow: '0 0 10px rgba(255,255,255,0.2)' }}>
        {value} <span style={{ fontSize: '0.9rem', color: '#64748b', fontWeight: 'bold' }}>{unit}</span>
      </div>
    </div>
  </div>
);

const ConsoleSwitch = ({ active, onClick, label, sublabel, color, icon }: {
  active: boolean; onClick: () => void;
  label: string; sublabel: string; color: string;
  icon: React.ReactNode;
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', pointerEvents: 'auto' }}>
    <button
      onClick={onClick}
      style={{
        width: '80px', height: '80px', borderRadius: '50%',
        background: active ? `radial-gradient(circle at center, ${color}, #0f172a)` : '#1e293b',
        border: `3px solid ${active ? color : '#334155'}`,
        color: active ? '#fff' : '#64748b',
        display: 'flex', justifyContent: 'center', alignItems: 'center',
        cursor: 'pointer',
        boxShadow: active ? `0 0 20px ${color}` : 'inset 0 5px 10px rgba(0,0,0,0.5)',
        transition: 'all 0.2s', transform: active ? 'translateY(2px)' : 'none',
      }}
    >
      {icon}
    </button>
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: '0.85rem', fontWeight: 900, color: active ? color : '#94a3b8', letterSpacing: '1px' }}>{label}</div>
      <div style={{ fontSize: '0.7rem', color: '#475569', textTransform: 'uppercase' }}>{sublabel}</div>
    </div>
  </div>
);

const radioStyle: React.CSSProperties = {
  border: 'none', padding: '0.4rem 1rem', borderRadius: '0.75rem',
  fontSize: '0.85rem', fontWeight: 800, cursor: 'pointer', transition: 'all 0.2s',
};

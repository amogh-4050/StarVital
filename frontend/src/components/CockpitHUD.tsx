import React, { useState, useEffect, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import type { SimulationData } from '../types/simulation';
import { PhysiologyChart } from './PhysiologyChart';
import { PhaseSpaceGraph } from './PhaseSpaceGraph';
import { RiskHeatmap } from './RiskHeatmap';
import { TrajectoryMap } from './TrajectoryMap';
import { SpaceBackground } from './SpaceBackground';
import { DoseRateLegend } from './DoseRateLegend';
import { 
  Heart, Wind, Activity as Meds, Shield, AlertTriangle, Activity, Database
} from 'lucide-react';
import '../App.css';

const CockpitStruts = () => (
  <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 5 }}>
    {/* Top overhang canopy */}
    <polygon points="0,0 100,0 90,10 10,10" fill="#020617" opacity="0.95" stroke="#1e293b" strokeWidth="0.2" />
    {/* Left Pillar */}
    <polygon points="0,0 10,10 5,90 0,100" fill="#020617" opacity="0.95" stroke="#1e293b" strokeWidth="0.2" />
    {/* Right Pillar */}
    <polygon points="100,0 90,10 95,90 100,100" fill="#020617" opacity="0.95" stroke="#1e293b" strokeWidth="0.2" />
    {/* Bottom Dash */}
    <polygon points="0,100 5,90 95,90 100,100" fill="#020617" opacity="0.98" stroke="#1e293b" strokeWidth="0.2" />
  </svg>
);

export const CockpitHUD: React.FC = () => {
  const [data, setData] = useState<SimulationData[]>([]);
  const [status, setStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'simulating' | 'idle'>('idle');
  const [engineMessage, setEngineMessage] = useState<string>('');
  const [ws, setWs] = useState<WebSocket | null>(null);

  // Simulation Params
  const [mode, setMode] = useState<'live' | 'replay'>('replay');
  const [doseRate, setDoseRate] = useState<number>(0.05);

  // UI State
  const [activeView, setActiveView] = useState<'COCKPIT' | 'TRAJECTORY' | 'VITALS'>('COCKPIT');
  const [showRadiationField, setShowRadiationField] = useState(true);
  const [shieldActive, setShieldActive] = useState(false);
  const [medsActive, setMedsActive] = useState(false);

  const current = data[data.length - 1] || {
    Time: 0, HeartRate: 0, MAP: 0, Absorbed_Dose: 0, HR_filtered: 0, MAP_filtered: 0, 
    Resp_filtered: 0, SpO2_filtered: 0, Risk_Level: "Normal", Mission_Phase: "AWAITING TELEMETRY",
    Systolic: 120, Diastolic: 80, BloodVolume: 5000, CardiacOutput: 5600, Time_To_Critical_HR: Infinity
  };

  const startMission = useCallback(() => {
    if (ws) ws.close();
    const newWs = new WebSocket('ws://localhost:8000/ws/data');
    newWs.onopen = () => {
      setStatus('connecting');
      setData([]);
      newWs.send(JSON.stringify({ mode, dose_rate: doseRate, monte_carlo: true }));
    };
    newWs.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'STATUS') {
          setStatus('simulating');
          setEngineMessage(msg.message.replace('_', ' '));
        } else if (msg.type === 'DATA') {
          setStatus('connected');
          const newDataPoint: SimulationData = msg.payload;
          setData(prev => {
            const updated = [...prev, newDataPoint];
            return updated.length > 500 ? updated.slice(updated.length - 500) : updated;
          });
        }
      } catch (err) { console.error('Error:', err); }
    };
    newWs.onclose = () => { setStatus('idle'); };
    setWs(newWs);
  }, [ws, mode, doseRate]);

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

  const timeToCriticalValue = current.Time_To_Critical_HR !== undefined && current.Time_To_Critical_HR !== null && Number.isFinite(current.Time_To_Critical_HR)
      ? current.Time_To_Critical_HR 
      : Math.max(0, (1.0 - current.Absorbed_Dose) / doseRate);
  
  const timeToCritical = timeToCriticalValue > 1000 ? "N/A" : timeToCriticalValue.toFixed(1) + "s";

  const isCritical = current.Risk_Level.includes('Red');
  const isWarning = current.Risk_Level.includes('Yellow');
  const isVanAllen = current.Mission_Phase?.toUpperCase().includes('VAN ALLEN');
  const dose_mSv = current.Absorbed_Dose * 1000;

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden', backgroundColor: 'black', color: '#e2e8f0', fontFamily: '"Inter", sans-serif' }}>
      
      {/* Dynamic Background Base: Maintained persistently to prevent WebGL Context Loss */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 0 }}>
        <Canvas camera={{ position: activeView === 'TRAJECTORY' ? [0, 50, 50] : [0, 0, 15], fov: 60 }}>
          {/* SpaceBackground sits underneath all views, but only drifts smoothly in Cockpit mode! */}
          <SpaceBackground isMoving={activeView !== 'TRAJECTORY'} />
          
          {/* Trajectory map conditionally loads on top */}
          {activeView === 'TRAJECTORY' && (
             <TrajectoryMap phase={current.Mission_Phase || 'IDLE'} showRadiationField={showRadiationField} />
          )}
        </Canvas>
      </div>

      {/* Vitals Tab (Standard DOM, No Crash Risk) */}
      {activeView === 'VITALS' && (
        <div style={{ 
          position: 'absolute', inset: '12vh 6vw 25vh 6vw', zIndex: 15,
          display: 'flex', flexDirection: 'column', gap: '1rem'
        }}>
          <h2 style={{ margin: 0, fontSize: '1.8rem', color: '#38bdf8', letterSpacing: '2px', borderBottom: '1px solid #1e293b', paddingBottom: '0.5rem' }}>BIOGEARS MEDICAL SUBSYSTEM</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', flex: 1, maxHeight: '320px' }}>
            <div style={{ background: 'rgba(2,6,23,0.8)', padding: '1rem', borderRadius: '1rem', border: '1px solid #1e293b' }}>
              <PhysiologyChart data={data} dataKey="HR_filtered" baselineKey="HeartRate" unit="BPM" color="#ef4444" />
            </div>
            <div style={{ background: 'rgba(2,6,23,0.8)', padding: '1rem', borderRadius: '1rem', border: '1px solid #1e293b' }}>
              <PhysiologyChart data={data} dataKey="Resp_filtered" baselineKey="Resp_filtered" unit="/m" color="#3b82f6" />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', flex: 1 }}>
            <div style={{ background: 'rgba(2,6,23,0.8)', padding: '1rem', borderRadius: '1rem', border: '1px solid #1e293b' }}>
              <PhaseSpaceGraph data={data} />
            </div>
            <div style={{ background: 'rgba(2,6,23,0.8)', padding: '1rem', borderRadius: '1rem', border: '1px solid #1e293b' }}>
              <RiskHeatmap data={data} dataLength={data.length} />
            </div>
          </div>
        </div>
      )}

      {/* View Selector Tabs */}
      <div style={{ position: 'absolute', top: '1.5rem', left: '2rem', zIndex: 100, display: 'flex', gap: '0.5rem', background: 'rgba(15, 23, 42, 0.5)', padding: '0.5rem', borderRadius: '1rem', backdropFilter: 'blur(8px)', border: '1px solid #334155' }}>
        {['COCKPIT', 'TRAJECTORY', 'VITALS'].map(view => (
          <button 
            key={view} 
            onClick={() => setActiveView(view as any)}
            style={{
              padding: '0.75rem 1.5rem', borderRadius: '0.5rem', border: 'none', cursor: 'pointer',
              background: activeView === view ? '#38bdf8' : 'transparent',
              color: activeView === view ? '#020617' : '#94a3b8',
              fontWeight: 800, fontSize: '0.85rem', letterSpacing: '1px', transition: 'all 0.2s', pointerEvents: 'auto'
            }}
          >
            {view}
          </button>
        ))}
      </div>

      {/* Mission Status Visor Overlay */}
      <div style={{ position: 'absolute', top: '2rem', left: '50%', transform: 'translateX(-50%)', zIndex: 100 }}>
        <div style={{ padding: '0.75rem 3rem', background: isVanAllen ? 'rgba(220, 38, 38, 0.3)' : 'rgba(15, 23, 42, 0.5)', border: `1px solid ${isVanAllen ? '#ef4444' : '#334155'}`, borderRadius: '1rem', color: isVanAllen ? '#fca5a5' : '#e2e8f0', fontWeight: '800', letterSpacing: '4px', backdropFilter: 'blur(8px)', boxShadow: isVanAllen ? '0 0 20px rgba(239, 68, 68, 0.4)' : 'none' }}>
          MISSION STATUS: {current.Mission_Phase}
        </div>
      </div>

      {/* Fixed Holographic HUD Layer */}
      <div style={{ position: 'absolute', inset: 'min(4vw, 4vh)', zIndex: 10, display: 'flex', flexDirection: 'column', pointerEvents: 'none' }}>
        
        {/* Top Center: HUD Risk Alert */}
        {activeView !== 'VITALS' && (
        <div style={{ alignSelf: 'center', marginTop: '8vh', padding: '1rem 3rem', background: isCritical ? 'rgba(220,38,38,0.2)' : isWarning ? 'rgba(217,119,6,0.2)' : 'rgba(16,185,129,0.1)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', border: `1px solid ${isCritical ? '#ef4444' : isWarning ? '#fbbf24' : '#10b981'}`, borderRadius: '0.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center', boxShadow: `0 0 20px ${isCritical ? 'rgba(239,68,68,0.5)' : 'rgba(16,185,129,0.2)'}` }}>
          <div style={{ fontSize: '0.9rem', letterSpacing: '2px', textTransform: 'uppercase', color: '#94a3b8', fontWeight: '800' }}>Time to Critical</div>
          <div style={{ fontSize: '3rem', fontWeight: 'bold', color: isCritical ? '#fca5a5' : '#6ee7b7', textShadow: '0 0 10px currentColor' }}>
            {timeToCritical === "N/A" ? "T-∞" : `T-${timeToCritical}`}
          </div>
          <div style={{ fontSize: '1rem', letterSpacing: '4px', marginTop: '0.5rem', color: isCritical ? '#ef4444' : isWarning ? '#fbbf24' : '#10b981' }}>
            {current.Risk_Level.toUpperCase()}
          </div>
        </div>
        )}

        {/* Center-Left: Vitals Hologram */}
        {activeView !== 'VITALS' && (
          <div style={{ position: 'absolute', left: '2vw', top: '20vh', width: '320px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <VitalsHoloCard title="Heart Rate" value={current.HR_filtered.toFixed(0)} unit="BPM" icon={<Heart size={24} color="#f87171" />} alert={current.HR_filtered > 100} />
            <VitalsHoloCard title="Blood Pressure" value={`${current.Systolic?.toFixed(0)}/${current.Diastolic?.toFixed(0)}`} unit="mmHg" icon={<Activity size={24} color="#60a5fa" />} />
            <VitalsHoloCard title="SpO2" value={current.SpO2_filtered?.toFixed(1)} unit="%" icon={<Wind size={24} color="#34d399" />} />
            <VitalsHoloCard title="Absorbed Dose" value={dose_mSv.toFixed(1)} unit="mSv" icon={<AlertTriangle size={24} color={dose_mSv > 50 ? '#f87171' : '#c084fc'} />} alert={dose_mSv > 50} />
          </div>
        )}

      </div>

      {/* Massive immersive structural spaceship window framing on top of everything! */}
      {activeView !== 'TRAJECTORY' && <CockpitStruts />}

      {/* Volumetric UI Overlay for Dose mapping */}
      {activeView === 'TRAJECTORY' && showRadiationField && <DoseRateLegend />}

      {/* Physical Console Layer (Bottom Desk) */}
      <div style={{ 
        position: 'absolute', bottom: 0, left: 0, right: 0, height: '22vh', 
        background: 'linear-gradient(to bottom, transparent, #090e17 20%, #020617)',
        zIndex: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', padding: '2rem 6vw'
      }}>
        
        {/* Left Console: Interventions */}
        <div style={{ display: 'flex', gap: '2rem', alignItems: 'center' }}>
          <ConsoleSwitch 
            active={shieldActive} 
            onClick={toggleShield} 
            label="DEFLECTOR SHIELD" 
            sublabel="Electromagnetic" 
            color="#3b82f6" 
            icon={<Shield size={28} />}
          />
          <ConsoleSwitch 
            active={medsActive} 
            onClick={toggleMeds} 
            label="ADMINISTER MEDS" 
            sublabel="Radioprotectant" 
            color="#10b981"
            icon={<Meds size={28} />}
          />
        </div>

        {/* Center Console: Mission Control */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', paddingBottom: '1rem' }}>
          <div style={{ display: 'flex', gap: '1rem', background: '#0f172a', padding: '0.4rem', borderRadius: '1rem', border: '1px solid #1e293b' }}>
            <button onClick={() => setMode('replay')} style={{ ...radioStyle, background: mode === 'replay' ? '#334155' : 'transparent', color: mode === 'replay' ? '#fff' : '#64748b' }}>Replay</button>
            <button onClick={() => setMode('live')} style={{ ...radioStyle, background: mode === 'live' ? '#ef4444' : 'transparent', color: mode === 'live' ? '#fff' : '#64748b' }}>Live Mode</button>
          </div>
          <button 
            onClick={startMission} 
            disabled={status === 'simulating'}
            style={{
              padding: '1rem 3rem', borderRadius: '0.5rem', border: '2px solid #ef4444',
              background: status === 'simulating' ? '#7f1d1d' : '#ef4444',
              color: 'white', fontSize: '1.2rem', fontWeight: '900', letterSpacing: '2px', cursor: 'pointer',
              boxShadow: status === 'simulating' ? 'none' : '0 0 15px rgba(239, 68, 68, 0.4)',
              textTransform: 'uppercase', transition: 'all 0.2s'
            }}
          >
            {status === 'simulating' ? 'ENGINE RUNNING' : 'START MISSION'}
          </button>
        </div>

        {/* Right Console: Trajectory Toggles */}
        <div style={{ paddingBottom: '1rem', width: '220px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
           {activeView === 'TRAJECTORY' && (
           <button 
             onClick={() => setShowRadiationField(!showRadiationField)}
             style={{
               display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '1rem',
               background: showRadiationField ? '#3b82f6' : '#1e293b', border: '1px solid #334155', borderRadius: '0.75rem',
               color: showRadiationField ? 'white' : '#94a3b8', fontSize: '0.85rem', fontWeight: '800', cursor: 'pointer',
               boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.1)', transition: 'all 0.2s', alignSelf: 'flex-end', pointerEvents: 'auto'
             }}
           >
             <Database size={16} />
             RADIATION FIELD
           </button>
           )}
        </div>

      </div>
    </div>
  );
};

// ---------------------- Subcomponents ----------------------

const VitalsHoloCard = ({ title, value, unit, icon, alert = false }: any) => (
  <div style={{ 
    padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1.25rem',
    background: alert ? 'rgba(239, 68, 68, 0.1)' : 'rgba(15, 23, 42, 0.4)',
    backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
    border: `1px solid ${alert ? 'rgba(239, 68, 68, 0.5)' : 'rgba(51, 65, 85, 0.5)'}`,
    borderLeft: `4px solid ${alert ? '#ef4444' : '#3b82f6'}`,
    borderRadius: '0.5rem',
    boxShadow: '0 10px 30px rgba(0,0,0,0.5)', pointerEvents: 'auto'
  }}>
    <div style={{ padding: '0.75rem', background: 'rgba(0,0,0,0.3)', borderRadius: '0.5rem' }}>
      {icon}
    </div>
    <div>
      <div style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '0.2rem' }}>{title}</div>
      <div style={{ fontSize: '1.75rem', fontWeight: '900', color: alert ? '#fca5a5' : '#f8fafc', textShadow: '0 0 10px rgba(255,255,255,0.2)' }}>
        {value} <span style={{ fontSize: '0.9rem', color: '#64748b', fontWeight: 'bold' }}>{unit}</span>
      </div>
    </div>
  </div>
);

const ConsoleSwitch = ({ active, onClick, label, sublabel, color, icon }: any) => (
  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', pointerEvents: 'auto' }}>
    <button 
      onClick={onClick}
      style={{
        width: '80px', height: '80px', borderRadius: '50%',
        background: active ? `radial-gradient(circle at center, ${color}, #0f172a)` : '#1e293b',
        border: `3px solid ${active ? color : '#334155'}`,
        color: active ? '#fff' : '#64748b',
        display: 'flex', justifyContent: 'center', alignItems: 'center',
        cursor: 'pointer', boxShadow: active ? `0 0 20px ${color}` : 'inset 0 5px 10px rgba(0,0,0,0.5)',
        transition: 'all 0.2s', transform: active ? 'translateY(2px)' : 'none'
      }}
    >
      {icon}
    </button>
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: '0.85rem', fontWeight: '900', color: active ? color : '#94a3b8', letterSpacing: '1px' }}>{label}</div>
      <div style={{ fontSize: '0.7rem', color: '#475569', textTransform: 'uppercase' }}>{sublabel}</div>
    </div>
  </div>
);

const radioStyle = {
  border: 'none', padding: '0.4rem 1rem', borderRadius: '0.75rem',
  fontSize: '0.85rem', fontWeight: 800, cursor: 'pointer', transition: 'all 0.2s', pointerEvents: 'auto' as any
};

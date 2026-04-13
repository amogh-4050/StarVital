import React, { useState, useEffect, useCallback, useMemo } from 'react';
import type { SimulationData } from '../types/simulation';
import { PhysiologyChart } from './PhysiologyChart';
import { PhaseSpaceGraph } from './PhaseSpaceGraph';
import { RiskHeatmap } from './RiskHeatmap';
import { Activity, Heart, Zap, Shield, Activity as Meds, Play, BarChart3, Binary, Droplets, Wind, AlertTriangle } from 'lucide-react';
import '../App.css';

// ---------------------------------------------------------
// Sub-Component: Data Visualizer (Memoized to prevent re-renders on slider move)
// ---------------------------------------------------------
const DataVisualizer = React.memo(({ data }: { data: SimulationData[] }) => {
  const current = data[data.length - 1] || {
    Time: 0, HeartRate: 0, MAP: 0, Absorbed_Dose: 0, HR_filtered: 0, MAP_filtered: 0, Risk_Level: "Normal",
    Systolic: 120, Diastolic: 80, BloodVolume: 5000, CardiacOutput: 5600
  };

  const peakHR = useMemo(() => {
    if (data.length === 0) return 0;
    return Math.max(...data.map(d => d.HR_filtered || 0));
  }, [data]);

  const timeAtRisk = useMemo(() => {
    return data.filter(d => d.Risk_Level && d.Risk_Level !== 'Normal').length * 0.02;
  }, [data]);

  return (
    <main style={{ flex: 1, padding: '1.25rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '0.75rem' }}>
        <div className="gradient-card" style={{ padding: '1rem', borderRadius: '0.75rem', position: 'relative', overflow: 'hidden' }}>
          <div style={{ fontSize: '0.6rem', color: '#94a3b8', textTransform: 'uppercase', marginBottom: '0.4rem' }}>HR / Peak</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '900', color: current.HR_filtered > 100 ? '#ef4444' : '#f8fafc' }}>{current.HR_filtered.toFixed(0)} <span style={{ fontSize: '0.65rem', color: '#64748b' }}>/ {peakHR.toFixed(0)}</span></div>
          <div style={{ position: 'absolute', right: '-8px', bottom: '-8px', opacity: 0.1 }}><Heart size={40} /></div>
        </div>
        <div className="gradient-card" style={{ padding: '1rem', borderRadius: '0.75rem' }}>
          <div style={{ fontSize: '0.6rem', color: '#94a3b8', textTransform: 'uppercase', marginBottom: '0.4rem' }}>Blood Pressure</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '900' }}>{current.Systolic?.toFixed(0)}<span style={{ fontSize: '0.8rem', color: '#64748b' }}>/</span>{current.Diastolic?.toFixed(0)}</div>
        </div>
        <div className="gradient-card" style={{ padding: '1rem', borderRadius: '0.75rem' }}>
          <div style={{ fontSize: '0.6rem', color: '#94a3b8', textTransform: 'uppercase', marginBottom: '0.4rem' }}>Blood Volume</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '900', color: '#10b981' }}>{((current.BloodVolume || 0) / 1000).toFixed(2)} <span style={{ fontSize: '0.65rem', color: '#64748b' }}>L</span></div>
          <div style={{ position: 'absolute', right: '-8px', bottom: '-8px', opacity: 0.1 }}><Droplets size={40} color="#10b981" /></div>
        </div>
        <div className="gradient-card" style={{ padding: '1rem', borderRadius: '0.75rem' }}>
          <div style={{ fontSize: '0.6rem', color: '#94a3b8', textTransform: 'uppercase', marginBottom: '0.4rem' }}>Cardiac Output</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '900', color: '#3b82f6' }}>{((current.CardiacOutput || 0) / 1000).toFixed(2)} <span style={{ fontSize: '0.65rem', color: '#64748b' }}>L/m</span></div>
          <div style={{ position: 'absolute', right: '-8px', bottom: '-8px', opacity: 0.1 }}><Wind size={40} color="#3b82f6" /></div>
        </div>
        <div className="gradient-card" style={{ padding: '1rem', borderRadius: '0.75rem' }}>
          <div style={{ fontSize: '0.6rem', color: '#94a3b8', textTransform: 'uppercase', marginBottom: '0.4rem' }}>Absorbed Dose</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '900', color: current.Absorbed_Dose > 1 ? '#ef4444' : '#3b82f6' }}>{current.Absorbed_Dose.toFixed(3)} <span style={{ fontSize: '0.65rem', color: '#64748b' }}>Sv</span></div>
          <div style={{ position: 'absolute', right: '-8px', bottom: '-8px', opacity: 0.1 }}><Zap size={40} /></div>
        </div>
        <div className={`gradient-card ${current.Risk_Level.includes('Red') ? 'status-critical' : ''}`} style={{ padding: '1rem', borderRadius: '0.75rem' }}>
          <div style={{ fontSize: '0.6rem', color: current.Risk_Level.includes('Red') ? '#ef4444' : '#94a3b8', textTransform: 'uppercase', marginBottom: '0.4rem' }}>Risk Level / Exposure</div>
          <div style={{ fontSize: '0.85rem', fontWeight: '900', color: current.Risk_Level.includes('Red') ? '#ef4444' : current.Risk_Level.includes('Yellow') ? '#fbbf24' : '#10b981' }}>
            {current.Risk_Level.toUpperCase()}
            <span style={{ fontSize: '0.6rem', color: '#64748b', marginLeft: '0.5rem', fontWeight: 'normal' }}>({timeAtRisk.toFixed(1)}s)</span>
          </div>
          <div style={{ position: 'absolute', right: '-8px', bottom: '-8px', opacity: 0.1 }}><AlertTriangle size={40} /></div>
        </div>
      </div>

      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1.25rem', minHeight: '0' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="gradient-card" style={{ flex: 1, borderRadius: '1rem', padding: '1.25rem', display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ fontSize: '0.7rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '0.4rem', margin: '0 0 1rem 0' }}><Heart size={12} color="#ef4444" /> CARDIAC PHYSIOLOGY</h3>
            <div style={{ flex: 1, minHeight: '0' }}><PhysiologyChart data={data} dataKey="HR_filtered" baselineKey="HeartRate" unit="BPM" color="#ef4444" /></div>
          </div>
          <div className="gradient-card" style={{ flex: 1, borderRadius: '1rem', padding: '1.25rem', display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ fontSize: '0.7rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '0.4rem', margin: '0 0 1rem 0' }}><Zap size={12} color="#3b82f6" /> HEMODYNAMIC PRESSURE</h3>
            <div style={{ flex: 1, minHeight: '0' }}><PhysiologyChart data={data} dataKey="MAP_filtered" baselineKey="MAP" unit="mmHg" color="#3b82f6" /></div>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="gradient-card" style={{ flex: 2, borderRadius: '1rem', padding: '1.25rem', display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ fontSize: '0.7rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '0.4rem', margin: '0 0 1rem 0' }}><Binary size={12} color="#10b981" /> PHYSIOLOGICAL PHASE SPACE</h3>
            <div style={{ flex: 1, minHeight: '0' }}><PhaseSpaceGraph data={data} /></div>
          </div>
          <div className="gradient-card" style={{ flex: 1, borderRadius: '1rem', padding: '1.25rem', display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ fontSize: '0.7rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '0.4rem', margin: '0 0 1rem 0' }}><BarChart3 size={12} color="#fbbf24" /> CHRONO-RISK HEATMAP</h3>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center' }}><RiskHeatmap data={data} dataLength={data.length} /></div>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="gradient-card" style={{ flex: 1, borderRadius: '1rem', padding: '1.25rem', display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ fontSize: '0.7rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '0.4rem', margin: '0 0 1rem 0' }}><Droplets size={12} color="#10b981" /> BLOOD VOLUME TREND</h3>
            <div style={{ flex: 1, minHeight: '0' }}><PhysiologyChart data={data} dataKey="BloodVolume" baselineKey="BloodVolume" unit="mL" color="#10b981" /></div>
          </div>
          <div className="gradient-card" style={{ flex: 1, borderRadius: '1rem', padding: '1.25rem', display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ fontSize: '0.7rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '0.4rem', margin: '0 0 1rem 0' }}><Wind size={12} color="#3b82f6" /> CARDIAC OUTPUT TREND</h3>
            <div style={{ flex: 1, minHeight: '0' }}><PhysiologyChart data={data} dataKey="CardiacOutput" baselineKey="CardiacOutput" unit="mL/m" color="#3b82f6" /></div>
          </div>
        </div>
      </div>
    </main>
  );
});

// ---------------------------------------------------------
// Sub-Component: Control Sidebar
// ---------------------------------------------------------
const ControlPanel = React.memo(({ 
  status, engineMessage, mode, setMode, doseRate, setDoseRate, 
  monteCarlo, setMonteCarlo, shieldActive, toggleShield, 
  medsActive, toggleMeds, startMission 
}: any) => {
  return (
    <aside style={{ width: '300px', borderRight: '1px solid #1e293b', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '2rem', background: '#0f172a' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
        <div style={{ padding: '0.5rem', borderRadius: '0.5rem', background: '#3b82f622', color: '#3b82f6' }}>
          <Activity size={24} />
        </div>
        <div>
          <h1 style={{ fontSize: '1rem', margin: 0, fontWeight: '800', letterSpacing: '-0.02em' }}>MISSION <span style={{ color: '#3b82f6' }}>CONTROL</span></h1>
          <div style={{ fontSize: '0.65rem', color: '#64748b' }}>DT-1 ASTRONAUT TWIN</div>
        </div>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <div style={{ background: '#1e293b44', padding: '1rem', borderRadius: '0.75rem', border: '1px solid #334155' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.65rem', color: '#64748b', textTransform: 'uppercase' }}>Engine Status</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: status === 'connected' ? '#10b981' : status === 'simulating' ? '#fbbf24' : '#64748b' }}></div>
              <span style={{ fontSize: '0.6rem', fontWeight: 'bold' }}>{status.toUpperCase()}</span>
            </div>
          </div>
          {status === 'simulating' && <div style={{ fontSize: '0.6rem', color: '#fbbf24' }}>{engineMessage}</div>}
        </div>

        <div>
          <h2 style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '1.25rem' }}>Parameters</h2>
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
              <label style={{ fontSize: '0.875rem', color: '#94a3b8' }}>Radiation Intensity</label>
              <span style={{ fontSize: '0.875rem', color: '#3b82f6', fontWeight: 'bold' }}>{doseRate} Sv/s</span>
            </div>
            <input type="range" min="0" max="0.5" step="0.01" value={doseRate} onChange={(e) => setDoseRate(parseFloat(e.target.value))} style={{ width: '100%', cursor: 'pointer' }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
            <label style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase' }}>Engine Mode</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <button onClick={() => setMode('replay')} className={`btn-control ${mode === 'replay' ? 'btn-active' : ''}`}>REPLAY</button>
              <button onClick={() => setMode('live')} className={`btn-control ${mode === 'live' ? 'btn-active-danger' : ''}`}>LIVE</button>
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.875rem', color: '#94a3b8', cursor: 'pointer', background: '#1e293b44', padding: '0.75rem', borderRadius: '0.5rem' }}>
            <input type="checkbox" checked={monteCarlo} onChange={(e) => setMonteCarlo(e.target.checked)} />
            <span style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>MONTE CARLO RUNS</span>
          </label>
        </div>

        <div>
          <h2 style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '1rem' }}>Active Interventions</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <button onClick={toggleShield} className={`btn-control ${shieldActive ? 'btn-active' : ''}`} style={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', color: '#3b82f6', padding: '0.75rem', borderRadius: '0.5rem', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
              <Shield size={20} /> <span style={{ fontSize: '0.65rem', fontWeight: 'bold' }}>SHIELD</span>
            </button>
            <button onClick={toggleMeds} className={`btn-control ${medsActive ? 'btn-active-success' : ''}`} style={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', color: '#10b981', padding: '0.75rem', borderRadius: '0.5rem', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
              <Meds size={20} /> <span style={{ fontSize: '0.65rem', fontWeight: 'bold' }}>MEDS</span>
            </button>
          </div>
        </div>
      </div>

      <button onClick={startMission} disabled={status === 'simulating' || status === 'connecting'} className="btn-control" style={{ padding: '1rem', borderRadius: '0.75rem', backgroundColor: '#ef4444', border: 'none', color: 'white', fontWeight: '800', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', boxShadow: '0 4px 14px 0 rgba(239, 68, 68, 0.39)', opacity: (status === 'simulating' || status === 'connecting') ? 0.5 : 1 }}>
        <Play size={20} fill="currentColor" /> RUN SIMULATION
      </button>
    </aside>
  );
});

// ---------------------------------------------------------
// Main Component
// ---------------------------------------------------------
export const Dashboard: React.FC = () => {
  const [data, setData] = useState<SimulationData[]>([]);
  const [status, setStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'simulating' | 'idle'>('idle');
  const [engineMessage, setEngineMessage] = useState<string>('');
  const [ws, setWs] = useState<WebSocket | null>(null);

  const [mode, setMode] = useState<'live' | 'replay'>('replay');
  const [doseRate, setDoseRate] = useState<number>(0.05);
  const [monteCarlo, setMonteCarlo] = useState<boolean>(false);

  const [shieldActive, setShieldActive] = useState(false);
  const [medsActive, setMedsActive] = useState(false);

  const startMission = useCallback(() => {
    if (ws) ws.close();
    const newWs = new WebSocket('ws://localhost:8000/ws/data');
    newWs.onopen = () => {
      setStatus('connecting');
      setData([]);
      newWs.send(JSON.stringify({ mode, dose_rate: doseRate, monte_carlo: monteCarlo }));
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
  }, [ws, mode, doseRate, monteCarlo]);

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

  return (
    <div className="dashboard-layout" style={{ display: 'flex', height: '100vh', width: '100vw', backgroundColor: '#020617', color: '#f8fafc', overflow: 'hidden' }}>
      <ControlPanel 
        status={status} 
        engineMessage={engineMessage}
        mode={mode} setMode={setMode}
        doseRate={doseRate} setDoseRate={setDoseRate}
        monteCarlo={monteCarlo} setMonteCarlo={setMonteCarlo}
        shieldActive={shieldActive} toggleShield={toggleShield}
        medsActive={medsActive} toggleMeds={toggleMeds}
        startMission={startMission}
      />
      <DataVisualizer data={data} />
    </div>
  );
};

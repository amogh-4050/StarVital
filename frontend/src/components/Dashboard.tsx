import React, { useState, useEffect, useCallback, useMemo } from 'react';
import type { SimulationData, MissionEvent, PhaseVerification } from '../types/simulation';
import { PhysiologyChart } from './PhysiologyChart';
import { PhaseSpaceGraph } from './PhaseSpaceGraph';
import { RiskHeatmap } from './RiskHeatmap';
import { NutritionPanel } from './NutritionPanel';
import {
  Activity, Heart, Zap, Shield, Activity as Meds, Play,
  BarChart3, Binary, Droplets, Wind, AlertTriangle,
  LayoutDashboard, LineChart, ShieldAlert, Thermometer,
  ZapOff, Apple
} from 'lucide-react';
import '../App.css';

// ---------------------------------------------------------
// Sub-Component: Navigation Tabs
// ---------------------------------------------------------
const Sidebar = ({ activeTab, setActiveTab, status }: any) => {
  const tabs = [
    { id: 'overview',   label: 'Overview',    icon: LayoutDashboard },
    { id: 'vitals',     label: 'Vitals',       icon: LineChart },
    { id: 'risk',       label: 'Risk Analysis', icon: ShieldAlert },
    { id: 'nutrition',  label: 'Nutrition',    icon: Apple },
  ];

  return (
    <aside style={{ width: '320px', borderRight: '2px solid #1e293b', padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2.5rem', background: '#0f172a' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
        <div style={{ padding: '0.75rem', borderRadius: '0.75rem', background: '#3b82f622', color: '#3b82f6' }}>
          <Activity size={36} />
        </div>
        <div>
          <h1 style={{ fontSize: '1.5rem', margin: 0, fontWeight: '950', letterSpacing: '-0.02em' }}>STAR<span style={{ color: '#3b82f6' }}>VITAL</span></h1>
          <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '900', letterSpacing: '0.05em' }}>ASTRONAUT DIGITAL TWIN</div>
        </div>
      </div>

      <nav style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '1rem',
              padding: '1rem 1.5rem',
              borderRadius: '0.75rem',
              border: 'none',
              background: activeTab === tab.id ? '#3b82f6' : 'transparent',
              color: activeTab === tab.id ? 'white' : '#94a3b8',
              cursor: 'pointer',
              textAlign: 'left',
              fontSize: '1.15rem',
              fontWeight: activeTab === tab.id ? '800' : '600',
              transition: 'all 0.2s'
            }}
          >
            <tab.icon size={24} />
            {tab.label}
          </button>
        ))}
      </nav>

      <div style={{ background: '#1e293b66', padding: '1.5rem', borderRadius: '1rem', border: '2px solid #334155' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '0.85rem', color: '#cbd5e1', textTransform: 'uppercase', fontWeight: '900' }}>System Status</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: status === 'connected' ? '#10b981' : status === 'simulating' ? '#fbbf24' : '#64748b' }}></div>
            <span style={{ fontSize: '0.9rem', fontWeight: '900', color: '#f8fafc' }}>{status.toUpperCase()}</span>
          </div>
        </div>
      </div>
    </aside>
  );
};

// ---------------------------------------------------------
// Sub-Component: Top Stats Bar
// ---------------------------------------------------------
const StatsBar = ({ current }: { current: any }) => {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '1.25rem', padding: '1.5rem', borderBottom: '2px solid #1e293b' }}>
      <div className="gradient-card" style={{ padding: '1rem', borderRadius: '0.75rem' }}>
        <div style={{ fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: '900', marginBottom: '0.4rem' }}>Mission Phase</div>
        <div style={{ fontSize: '1.2rem', fontWeight: '950', color: '#3b82f6', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{current.Mission_Phase || 'INITIATING'}</div>
      </div>
      <div className="gradient-card" style={{ padding: '1rem', borderRadius: '0.75rem' }}>
        <div style={{ fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: '900', marginBottom: '0.4rem' }}>Heart Rate</div>
        <div style={{ fontSize: '1.8rem', fontWeight: '950', color: current.HR_filtered > 100 ? '#ef4444' : '#f8fafc' }}>{current.HR_filtered.toFixed(0)} <span style={{ fontSize: '0.8rem', color: '#64748b' }}>BPM</span></div>
      </div>
      <div className="gradient-card" style={{ padding: '1rem', borderRadius: '0.75rem' }}>
        <div style={{ fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: '900', marginBottom: '0.4rem' }}>Blood Pressure</div>
        <div style={{ fontSize: '1.8rem', fontWeight: '950' }}>{current.Systolic?.toFixed(0)}/{current.Diastolic?.toFixed(0)}</div>
      </div>
      <div className="gradient-card" style={{ padding: '1rem', borderRadius: '0.75rem' }}>
        <div style={{ fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: '900', marginBottom: '0.4rem' }}>Norepinephrine</div>
        <div style={{ fontSize: '1.8rem', fontWeight: '950', color: '#d946ef' }}>{current.Norepinephrine?.toFixed(2) || '0.00'} <span style={{ fontSize: '0.8rem', color: '#64748b' }}>ug/L</span></div>
      </div>
      <div className="gradient-card" style={{ padding: '1rem', borderRadius: '0.75rem' }}>
        <div style={{ fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: '900', marginBottom: '0.4rem' }}>SpO2</div>
        <div style={{ fontSize: '1.8rem', fontWeight: '950', color: '#3b82f6' }}>{current.SpO2_filtered?.toFixed(1)}<span style={{ fontSize: '0.8rem', color: '#64748b' }}>%</span></div>
      </div>
      <div className="gradient-card" style={{ padding: '1rem', borderRadius: '0.75rem' }}>
        <div style={{ fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: '900', marginBottom: '0.4rem' }}>Absorbed Dose</div>
        <div style={{ fontSize: '1.8rem', fontWeight: '950', color: current.Absorbed_Dose > 1 ? '#ef4444' : '#3b82f6' }}>{current.Absorbed_Dose.toFixed(3)} <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Sv</span></div>
      </div>
      <div className={`gradient-card ${current.Risk_Level.includes('Red') ? 'status-critical' : ''}`} style={{ padding: '1rem', borderRadius: '0.75rem' }}>
        <div style={{ fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: '900', marginBottom: '0.4rem' }}>Risk Level</div>
        <div style={{ fontSize: '1.2rem', fontWeight: '1000', color: current.Risk_Level.includes('Red') ? '#ef4444' : current.Risk_Level.includes('Yellow') ? '#fbbf24' : '#10b981' }}>{current.Risk_Level.toUpperCase()}</div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------
// Main Component
// ---------------------------------------------------------
export const Dashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState('overview');
  const [data, setData] = useState<SimulationData[]>([]);
  const [status, setStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'simulating' | 'idle'>('idle');
  const [engineMessage, setEngineMessage] = useState<string>('');
  const [ws, setWs] = useState<WebSocket | null>(null);

  // Simulation Params
  const [mode, setMode] = useState<'live' | 'replay'>('replay');
  const [doseRate, setDoseRate] = useState<number>(0.05);
  const [monteCarlo, setMonteCarlo] = useState<boolean>(false);

  // Intervention State
  const [shieldActive, setShieldActive] = useState(false);
  const [medsActive, setMedsActive] = useState(false);

  // Events + Verification
  const [missionEvents, setMissionEvents] = useState<MissionEvent[]>([]);
  const [verifications, setVerifications] = useState<PhaseVerification[]>([]);

  const current = data[data.length - 1] || {
    Time: 0, HeartRate: 0, MAP: 0, Absorbed_Dose: 0, HR_filtered: 0, MAP_filtered: 0, 
    Resp_filtered: 0, SpO2_filtered: 0, Risk_Level: "Normal",
    Systolic: 120, Diastolic: 80, BloodVolume: 5000, CardiacOutput: 5600
  };

  const startMission = useCallback(() => {
    if (ws) ws.close();
    const newWs = new WebSocket('ws://localhost:8000/ws/data');
    newWs.onopen = () => {
      setStatus('connecting');
      setData([]);
      setMissionEvents([]);
      setVerifications([]);
      newWs.send(JSON.stringify({
        mode,
        dose_rate: doseRate,
        monte_carlo: monteCarlo,
        mission_type: medsActive ? 'protected' : 'baseline',
        shielding_active: shieldActive,
        meds_active: medsActive,
      }));
    };
    newWs.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'STATUS') {
          setStatus('simulating');
          setEngineMessage(msg.message.replace('_', ' '));
        } else if (msg.type === 'MISSION_META') {
          console.log('Mission Meta:', msg.payload);
        } else if (msg.type === 'DATA') {
          setStatus('connected');
          const newDataPoint: SimulationData = msg.payload;
          setData(prev => {
            const updated = [...prev, newDataPoint];
            return updated.length > 500 ? updated.slice(updated.length - 500) : updated;
          });
        } else if (msg.type === 'DATA_BATCH') {
          setStatus('connected');
          setData(prev => {
            const updated = [...prev, ...msg.payload];
            return updated.length > 2000 ? updated.slice(updated.length - 2000) : updated;
          });
        } else if (msg.type === 'EVENT') {
          const ev: MissionEvent = {
            phase:          msg.phase,
            label:          msg.label,
            category:       msg.category,
            detail:         msg.detail,
            time_frac:      msg.time_frac,
            mission_time_h: msg.mission_time_h,
          };
          setMissionEvents(prev => [...prev, ev]);
        } else if (msg.type === 'PHASE_VERIFICATION') {
          setVerifications(prev => {
            const filtered = prev.filter(v => v.phase !== msg.verification.phase);
            return [...filtered, msg.verification];
          });
        } else if (msg.type === 'PHASE_START') {
          // Pre-load events from PHASE_START so chart lines appear immediately
          if (msg.events) {
            const phaseEvts: MissionEvent[] = (msg.events as any[]).map((e: any) => ({
              phase:          msg.phase,
              label:          e.label,
              category:       e.category,
              detail:         e.detail,
              time_frac:      e.time_frac,
              mission_time_h: 0, // will be updated when EVENT message fires
            }));
            setMissionEvents(prev => [
              ...prev.filter(e => e.phase !== msg.phase),
              ...phaseEvts,
            ]);
          }
        }
      } catch (err) { console.error('WS error:', err); }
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
    <div style={{ display: 'flex', height: '100vh', width: '100vw', backgroundColor: '#020617', color: '#f8fafc', overflow: 'hidden' }}>
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} status={status} />
      
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <StatsBar current={current} />

        <main style={{ flex: 1, padding: '1.25rem', overflowY: 'auto' }}>
          {activeTab === 'overview' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
                <div className="gradient-card" style={{ padding: '1.5rem', borderRadius: '1.25rem', height: '400px' }}>
                  <h3 style={{ fontSize: '1.1rem', color: '#cbd5e1', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem', fontWeight: '900', textTransform: 'uppercase' }}><Heart size={20} color="#ef4444" /> CARDIAC OVERVIEW</h3>
                  <PhysiologyChart data={data} dataKey="HR_filtered" baselineKey="HeartRate" unit="BPM" color="#ef4444" events={missionEvents} />
                </div>
                <div className="gradient-card" style={{ padding: '1.5rem', borderRadius: '1.25rem', height: '400px' }}>
                  <h3 style={{ fontSize: '1.1rem', color: '#cbd5e1', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem', fontWeight: '900', textTransform: 'uppercase' }}><Wind size={20} color="#3b82f6" /> RESPIRATORY OVERVIEW</h3>
                  <PhysiologyChart data={data} dataKey="Resp_filtered" baselineKey="Resp_filtered" unit="/m" color="#3b82f6" events={missionEvents} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1.5rem' }}>
                <div className="gradient-card" style={{ padding: '1.75rem', borderRadius: '1.25rem' }}>
                  <h3 style={{ fontSize: '1.1rem', color: '#cbd5e1', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem', fontWeight: '900', textTransform: 'uppercase' }}><AlertTriangle size={20} color="#fbbf24" /> RISK ASSESSMENT</h3>
                  <RiskStatusCard current={current} data={data} />
                </div>

                <div className="gradient-card" style={{ padding: '1.75rem', borderRadius: '1.25rem' }}>
                  <h3 style={{ fontSize: '1.1rem', color: '#cbd5e1', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem', fontWeight: '900', textTransform: 'uppercase' }}><Shield size={20} color="#3b82f6" /> INTERVENTIONS</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    <div style={{ border: '2px solid #334155', borderRadius: '0.75rem', overflow: 'hidden' }}>
                      <button 
                        onClick={toggleShield} 
                        style={{ width: '100%', padding: '1rem', border: 'none', background: shieldActive ? '#3b82f6' : 'transparent', color: shieldActive ? 'white' : '#3b82f6', fontSize: '1.1rem', fontWeight: '1000', cursor: 'pointer', transition: 'all 0.2s' }}
                      >
                        {shieldActive ? '🛡 SHIELD ACTIVE' : 'ACTIVATE SHIELD'}
                      </button>
                      <div style={{ padding: '0.6rem', fontSize: '0.8rem', color: '#94a3b8', textAlign: 'center', background: '#02061766', fontWeight: '800' }}>
                        {shieldActive ? 'REDUCING DOSE RATE BY 60%' : 'ELECTROMAGNETIC DEFLECTION'}
                      </div>
                    </div>
                    
                    <div style={{ border: '2px solid #334155', borderRadius: '0.75rem', overflow: 'hidden' }}>
                      <button 
                        onClick={toggleMeds} 
                        style={{ width: '100%', padding: '1rem', border: 'none', background: medsActive ? '#10b981' : 'transparent', color: medsActive ? 'white' : '#10b981', fontSize: '1.1rem', fontWeight: '1000', cursor: 'pointer', transition: 'all 0.2s' }}
                      >
                        {medsActive ? '💊 INTERVENTION ENABLED' : 'ENABLE INTERVENTION'}
                      </button>
                      <div style={{ padding: '0.6rem', fontSize: '0.8rem', color: '#94a3b8', textAlign: 'center', background: '#02061766', fontWeight: '800' }}>
                        {medsActive ? 'NATIVE BIOGEARS PHARMACOLOGY' : 'ARS COUNTERMEASURES'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="gradient-card" style={{ padding: '1.75rem', borderRadius: '1.25rem' }}>
                  <h3 style={{ fontSize: '1.1rem', color: '#cbd5e1', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem', fontWeight: '900', textTransform: 'uppercase' }}><Meds size={20} color="#d946ef" /> PHARMACOLOGY</h3>
                  <PhysiologyChart data={data} dataKey="Norepinephrine" baselineKey="Norepinephrine" unit="ug/L" color="#d946ef" />
                </div>

                <div className="gradient-card" style={{ padding: '1.75rem', borderRadius: '1.25rem' }}>
                  <h3 style={{ fontSize: '1.1rem', color: '#cbd5e1', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem', fontWeight: '900', textTransform: 'uppercase' }}><Shield size={20} color="#3b82f6" /> CABIN STATUS</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.75rem', background: '#02061766', borderRadius: '0.5rem', border: '1px solid #334155' }}>
                      <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontWeight: '800' }}>PRESSURE</span>
                      <span style={{ fontSize: '0.9rem', color: '#f8fafc', fontWeight: '900' }}>10.2 PSI</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.75rem', background: '#02061766', borderRadius: '0.5rem', border: '1px solid #334155' }}>
                      <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontWeight: '800' }}>O2 FRACTION</span>
                      <span style={{ fontSize: '0.9rem', color: '#34d399', fontWeight: '900' }}>30%</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.75rem', background: '#02061766', borderRadius: '0.5rem', border: '1px solid #334155' }}>
                      <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontWeight: '800' }}>CO2 LEVELS</span>
                      <span style={{ fontSize: '0.9rem', color: '#f8fafc', fontWeight: '900' }}>NOMINAL</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Event Log */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
                <div className="gradient-card" style={{ padding: '1.5rem', borderRadius: '1.25rem', maxHeight: '340px', overflowY: 'auto' }}>
                  <h3 style={{ fontSize: '1rem', color: '#cbd5e1', marginBottom: '1rem', fontWeight: '900', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Zap size={18} color="#fbbf24" /> MISSION EVENT LOG
                  </h3>
                  {missionEvents.length === 0 ? (
                    <div style={{ color: '#475569', fontSize: '0.85rem', fontStyle: 'italic' }}>No events yet — start mission</div>
                  ) : (
                    [...missionEvents].reverse().map((ev, i) => {
                      const col = ev.category === 'insult' ? '#f87171' : ev.category === 'intervention' ? '#34d399' : '#60a5fa';
                      const icon = ev.category === 'insult' ? '⚠' : ev.category === 'intervention' ? '💊' : '▶';
                      return (
                        <div key={i} style={{ padding: '0.6rem 0.75rem', marginBottom: '0.5rem', borderRadius: '0.5rem', borderLeft: `3px solid ${col}`, background: '#0f172a88', fontSize: '0.78rem' }}>
                          <div style={{ color: col, fontWeight: '900', marginBottom: '0.2rem' }}>{icon} {ev.label}</div>
                          <div style={{ color: '#64748b', fontSize: '0.7rem' }}>{ev.phase} · {ev.detail}</div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Phase Verification */}
                <div className="gradient-card" style={{ padding: '1.5rem', borderRadius: '1.25rem', maxHeight: '340px', overflowY: 'auto' }}>
                  <h3 style={{ fontSize: '1rem', color: '#cbd5e1', marginBottom: '1rem', fontWeight: '900', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Shield size={18} color="#10b981" /> PHASE VERIFICATION
                  </h3>
                  {verifications.length === 0 ? (
                    <div style={{ color: '#475569', fontSize: '0.85rem', fontStyle: 'italic' }}>No phases completed yet</div>
                  ) : (
                    verifications.map((v, i) => (
                      <div key={i} style={{ marginBottom: '0.75rem', padding: '0.75rem', borderRadius: '0.5rem', border: `1px solid ${v.passed ? '#10b981' : '#ef4444'}`, background: '#0f172a88' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                          <span style={{ fontSize: '0.75rem', fontWeight: '900', color: '#cbd5e1' }}>{v.phase}</span>
                          <span style={{ fontSize: '0.75rem', fontWeight: '900', color: v.passed ? '#10b981' : '#ef4444' }}>{v.passed ? 'PASS ✓' : 'FAIL ✗'}</span>
                        </div>
                        {v.criteria.map((c, j) => (
                          <div key={j} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: c.passed ? '#94a3b8' : '#fca5a5', marginBottom: '0.15rem' }}>
                            <span>{c.label}</span>
                            <span style={{ color: c.passed ? '#34d399' : '#f87171' }}>{c.value} {c.op} {c.threshold}</span>
                          </div>
                        ))}
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="gradient-card" style={{ padding: '1.75rem', borderRadius: '1.25rem' }}>
                <h3 style={{ fontSize: '1.1rem', color: '#cbd5e1', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem', fontWeight: '900', textTransform: 'uppercase' }}><Play size={20} color="#10b981" /> MISSION CONTROL</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <button onClick={() => setMode('replay')} style={{ flex: 1, padding: '0.8rem', borderRadius: '0.5rem', border: '2px solid #334155', background: mode === 'replay' ? '#3b82f6' : 'transparent', color: 'white', fontSize: '1rem', cursor: 'pointer', fontWeight: '900' }}>REPLAY</button>
                    <button onClick={() => setMode('live')} style={{ flex: 1, padding: '0.8rem', borderRadius: '0.5rem', border: '2px solid #334155', background: mode === 'live' ? '#ef4444' : 'transparent', color: 'white', fontSize: '1rem', cursor: 'pointer', fontWeight: '900' }}>LIVE</button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem', background: '#02061766', borderRadius: '0.5rem', border: '2px solid #334155' }}>
                    <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontWeight: '1000' }}>MONTE CARLO</span>
                    <button 
                      onClick={() => setMonteCarlo(!monteCarlo)} 
                      style={{ padding: '0.4rem 1rem', borderRadius: '0.4rem', border: 'none', background: monteCarlo ? '#10b981' : '#334155', color: 'white', fontSize: '0.85rem', cursor: 'pointer', fontWeight: '1000' }}
                    >
                      {monteCarlo ? 'ENABLED' : 'DISABLED'}
                    </button>
                  </div>
                  <button onClick={startMission} disabled={status === 'simulating'} style={{ padding: '1rem', borderRadius: '0.75rem', background: '#ef4444', border: 'none', color: 'white', fontWeight: '1000', cursor: 'pointer', fontSize: '1.1rem', letterSpacing: '0.05em' }}>
                    {status === 'simulating' ? 'ENGINE RUNNING...' : 'START MISSION'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'vitals' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
                <div className="gradient-card" style={{ padding: '1.25rem', borderRadius: '1rem', height: '350px' }}>
                  <h3 style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '1rem' }}>HEART RATE (BPM)</h3>
                  <PhysiologyChart data={data} dataKey="HR_filtered" unit="BPM" color="#ef4444" />
                </div>
                <div className="gradient-card" style={{ padding: '1.25rem', borderRadius: '1rem', height: '350px' }}>
                  <h3 style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '1rem' }}>RESPIRATION RATE (BRPM)</h3>
                  <PhysiologyChart data={data} dataKey="Resp_filtered" unit="/m" color="#10b981" />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
                <div className="gradient-card" style={{ padding: '1.25rem', borderRadius: '1rem', height: '350px' }}>
                  <h3 style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '1rem' }}>MEAN ARTERIAL PRESSURE (mmHg)</h3>
                  <PhysiologyChart data={data} dataKey="MAP_filtered" unit="mmHg" color="#3b82f6" />
                </div>
                <div className="gradient-card" style={{ padding: '1.25rem', borderRadius: '1rem', height: '350px' }}>
                  <h3 style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '1rem' }}>OXYGEN SATURATION (SpO2 %)</h3>
                  <PhysiologyChart data={data} dataKey="SpO2_filtered" unit="%" color="#fbbf24" />
                </div>
                <div className="gradient-card" style={{ padding: '1.25rem', borderRadius: '1rem', height: '350px' }}>
                  <h3 style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '1rem' }}>NOREPINEPHRINE (ug/L)</h3>
                  <PhysiologyChart data={data} dataKey="Norepinephrine" unit="ug/L" color="#d946ef" />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'risk' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '1.25rem' }}>
              <div className="gradient-card" style={{ padding: '1.25rem', borderRadius: '1rem', height: '450px' }}>
                <h3 style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '1rem' }}>PHYSIOLOGICAL PHASE SPACE</h3>
                <PhaseSpaceGraph data={data} />
              </div>
              <div className="gradient-card" style={{ padding: '1.25rem', borderRadius: '1rem', height: '450px' }}>
                <h3 style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '1rem' }}>CHRONO-RISK HEATMAP</h3>
                <RiskHeatmap data={data} dataLength={data.length} />
              </div>
            </div>
          )}

          {activeTab === 'nutrition' && (
            <NutritionPanel data={data} />
          )}
        </main>
      </div>
    </div>
  );
};

const RiskStatusCard = ({ current, data }: { current: any, data: any[] }) => {
  const riskColor = current.Risk_Level.includes('Red') ? '#ef4444' : current.Risk_Level.includes('Yellow') ? '#fbbf24' : '#10b981';
  
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        <div style={{ fontSize: '2.5rem', fontWeight: '900', color: riskColor }}>{current.Risk_Level.split(':')[0]}</div>
        <div style={{ flex: 1, height: '4px', background: '#1e293b', borderRadius: '2px', overflow: 'hidden' }}>
          <div style={{ width: current.Absorbed_Dose * 100 + '%', height: '100%', background: riskColor }}></div>
        </div>
      </div>
      <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
        {current.Risk_Level.includes('Red') ? 
          'CRITICAL: Immediate evacuation or intervention required. Dose threshold breached.' : 
          current.Risk_Level.includes('Yellow') ? 
          'CAUTION: Radiation exposure elevated. Limit strenuous activity.' : 
          'NOMINAL: Physiological parameters within expected ranges for deep space transit.'
        }
      </div>
    </div>
  );
};

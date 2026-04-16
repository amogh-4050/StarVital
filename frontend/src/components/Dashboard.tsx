import React, { useState, useEffect, useCallback, useMemo } from 'react';
import type { SimulationData } from '../types/simulation';
import { PhysiologyChart } from './PhysiologyChart';
import { PhaseSpaceGraph } from './PhaseSpaceGraph';
import { RiskHeatmap } from './RiskHeatmap';
import { 
  Activity, Heart, Zap, Shield, Activity as Meds, Play, 
  BarChart3, Binary, Droplets, Wind, AlertTriangle, 
  LayoutDashboard, LineChart, ShieldAlert, Thermometer,
  ZapOff
} from 'lucide-react';
import '../App.css';

// ---------------------------------------------------------
// Sub-Component: Navigation Tabs
// ---------------------------------------------------------
const Sidebar = ({ activeTab, setActiveTab, status }: any) => {
  const tabs = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'vitals', label: 'Vitals', icon: LineChart },
    { id: 'risk', label: 'Risk Analysis', icon: ShieldAlert },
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
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '1.5rem', padding: '1.75rem', borderBottom: '2px solid #1e293b' }}>
      <div className="gradient-card" style={{ padding: '1.25rem', borderRadius: '0.75rem' }}>
        <div style={{ fontSize: '0.8rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: '900', marginBottom: '0.4rem' }}>Heart Rate</div>
        <div style={{ fontSize: '2rem', fontWeight: '950', color: current.HR_filtered > 100 ? '#ef4444' : '#f8fafc' }}>{current.HR_filtered.toFixed(0)} <span style={{ fontSize: '0.9rem', color: '#64748b', fontWeight: 'bold' }}>BPM</span></div>
      </div>
      <div className="gradient-card" style={{ padding: '1.25rem', borderRadius: '0.75rem' }}>
        <div style={{ fontSize: '0.8rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: '900', marginBottom: '0.4rem' }}>Blood Pressure</div>
        <div style={{ fontSize: '2rem', fontWeight: '950' }}>{current.Systolic?.toFixed(0)}/{current.Diastolic?.toFixed(0)}</div>
      </div>
      <div className="gradient-card" style={{ padding: '1.25rem', borderRadius: '0.75rem' }}>
        <div style={{ fontSize: '0.8rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: '900', marginBottom: '0.4rem' }}>Respiration</div>
        <div style={{ fontSize: '2rem', fontWeight: '950', color: '#34d399' }}>{current.Resp_filtered?.toFixed(1)} <span style={{ fontSize: '0.9rem', color: '#64748b', fontWeight: 'bold' }}>/m</span></div>
      </div>
      <div className="gradient-card" style={{ padding: '1.25rem', borderRadius: '0.75rem' }}>
        <div style={{ fontSize: '0.8rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: '900', marginBottom: '0.4rem' }}>SpO2</div>
        <div style={{ fontSize: '2rem', fontWeight: '950', color: '#3b82f6' }}>{current.SpO2_filtered?.toFixed(1)}<span style={{ fontSize: '0.9rem', color: '#64748b', fontWeight: 'bold' }}>%</span></div>
      </div>
      <div className="gradient-card" style={{ padding: '1.25rem', borderRadius: '0.75rem' }}>
        <div style={{ fontSize: '0.8rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: '900', marginBottom: '0.4rem' }}>Absorbed Dose</div>
        <div style={{ fontSize: '2rem', fontWeight: '950', color: current.Absorbed_Dose > 1 ? '#ef4444' : '#3b82f6' }}>{current.Absorbed_Dose.toFixed(3)} <span style={{ fontSize: '0.9rem', color: '#64748b', fontWeight: 'bold' }}>Sv</span></div>
      </div>
      <div className={`gradient-card ${current.Risk_Level.includes('Red') ? 'status-critical' : ''}`} style={{ padding: '1.25rem', borderRadius: '0.75rem' }}>
        <div style={{ fontSize: '0.8rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: '900', marginBottom: '0.4rem' }}>Risk Level</div>
        <div style={{ fontSize: '1.4rem', fontWeight: '1000', color: current.Risk_Level.includes('Red') ? '#ef4444' : current.Risk_Level.includes('Yellow') ? '#fbbf24' : '#10b981' }}>{current.Risk_Level.toUpperCase()}</div>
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
                  <PhysiologyChart data={data} dataKey="HR_filtered" baselineKey="HeartRate" unit="BPM" color="#ef4444" />
                </div>
                <div className="gradient-card" style={{ padding: '1.5rem', borderRadius: '1.25rem', height: '400px' }}>
                  <h3 style={{ fontSize: '1.1rem', color: '#cbd5e1', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem', fontWeight: '900', textTransform: 'uppercase' }}><Wind size={20} color="#3b82f6" /> RESPIRATORY OVERVIEW</h3>
                  <PhysiologyChart data={data} dataKey="Resp_filtered" baselineKey="Resp_filtered" unit="/m" color="#3b82f6" />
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
                        {medsActive ? '💊 MEDS INFUSING' : 'ADMINISTER MEDS'}
                      </button>
                      <div style={{ padding: '0.6rem', fontSize: '0.8rem', color: '#94a3b8', textAlign: 'center', background: '#02061766', fontWeight: '800' }}>
                        {medsActive ? 'STABILIZING STRESS' : 'ARS RADIOPROTECTANT'}
                      </div>
                    </div>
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

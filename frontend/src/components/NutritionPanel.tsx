import React, { useMemo } from 'react';
import {
  AreaChart, Area, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine,
} from 'recharts';
import type { SimulationData } from '../types/simulation';
import { Droplets, Flame, Apple, Activity } from 'lucide-react';

interface Props {
  data: SimulationData[];
}

const card: React.CSSProperties = {
  background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
  border: '2px solid #1e293b',
  borderRadius: '1.25rem',
  padding: '1.5rem',
};

const label: React.CSSProperties = {
  fontSize: '0.7rem',
  color: '#94a3b8',
  textTransform: 'uppercase',
  fontWeight: 900,
  letterSpacing: '0.06em',
  marginBottom: '0.4rem',
};

const bigNum: React.CSSProperties = {
  fontSize: '2rem',
  fontWeight: 950,
  lineHeight: 1.1,
};

const unit: React.CSSProperties = {
  fontSize: '0.75rem',
  color: '#64748b',
  fontWeight: 700,
  marginLeft: '0.25rem',
};

function StatCard({ icon: Icon, iconColor, title, value, unitStr, sub }: {
  icon: any; iconColor: string; title: string;
  value: string; unitStr: string; sub?: string;
}) {
  return (
    <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.25rem' }}>
        <Icon size={18} color={iconColor} />
        <span style={label}>{title}</span>
      </div>
      <div style={bigNum}>
        {value}<span style={unit}>{unitStr}</span>
      </div>
      {sub && <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700 }}>{sub}</div>}
    </div>
  );
}

export const NutritionPanel: React.FC<Props> = ({ data }) => {
  const latest = data[data.length - 1];

  const plotData = useMemo(() => {
    if (data.length <= 600) return data;
    const step = Math.ceil(data.length / 600);
    return data.filter((_, i) => i % step === 0);
  }, [data]);

  // Running totals for the current mission so far
  const totalExpended = useMemo(() => {
    if (!data.length) return 0;
    const last = data[data.length - 1];
    // Caloric_Balance = cumulative (intake - expenditure); we need expenditure from MetRate
    // Approximate from the last balance + intake estimate
    return last.Caloric_Expenditure
      ? data.reduce((acc, d) => acc + (d.Caloric_Expenditure ?? 0), 0) / data.length * data.length / 60
      : 0;
  }, [data]);

  const hydStatus = latest?.Hydration_Status ?? '—';
  const hydMl = latest?.Hydration_mL ?? 0;
  const balance = latest?.Caloric_Balance ?? 0;
  const expRate = latest?.Caloric_Expenditure ?? 0;
  const intakeRate = latest?.Caloric_Intake ?? 0;

  const hydColor = hydStatus === 'Optimal' ? '#34d399' : hydStatus === 'Monitor' ? '#fbbf24' : '#ef4444';
  const balColor = balance >= 0 ? '#34d399' : '#ef4444';

  const tickFmt = (v: number) => {
    const day = Math.floor(v / 24) + 1;
    const h = Math.floor(v % 24);
    return `D${day} ${h}h`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

      {/* ── Top stat cards ─────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1.25rem' }}>
        <StatCard
          icon={Flame} iconColor="#f97316" title="Burn Rate"
          value={expRate.toFixed(0)} unitStr="kcal/h"
          sub="from TotalMetabolicRate"
        />
        <StatCard
          icon={Apple} iconColor="#34d399" title="Intake Rate"
          value={intakeRate.toFixed(0)} unitStr="kcal/h"
          sub={intakeRate > 0 ? 'Meal in progress' : 'Between meals'}
        />
        <StatCard
          icon={Activity} iconColor={balColor} title="Caloric Balance"
          value={(balance >= 0 ? '+' : '') + balance.toFixed(0)} unitStr="kcal"
          sub={balance >= 0 ? 'Surplus' : 'Deficit'}
        />
        <StatCard
          icon={Droplets} iconColor={hydColor} title="Hydration"
          value={hydMl.toFixed(0)} unitStr="mL"
          sub={hydStatus}
        />
      </div>

      {/* ── Caloric balance chart ───────────────────────────────────── */}
      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
          <Flame size={18} color="#f97316" />
          <span style={{ ...label, marginBottom: 0, fontSize: '0.85rem' }}>CALORIC BALANCE — MISSION TIMELINE</span>
        </div>
        {data.length === 0 ? (
          <div style={{ color: '#475569', fontSize: '0.85rem', fontStyle: 'italic', padding: '2rem 0', textAlign: 'center' }}>
            Start mission to see nutrition data
          </div>
        ) : (
          <div style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={plotData} margin={{ top: 10, right: 20, left: 10, bottom: 20 }}>
                <defs>
                  <linearGradient id="balGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#34d399" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#34d399" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="balGradNeg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#ef4444" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                <XAxis dataKey="Mission_Time_h" type="number" domain={['auto','auto']}
                  stroke="#94a3b8" tick={{ fontSize: 11, fill: '#64748b', fontWeight: 700 }}
                  tickFormatter={tickFmt} />
                <YAxis stroke="#94a3b8" tick={{ fontSize: 12, fill: '#f8fafc', fontWeight: 700 }}
                  unit=" kcal" width={80} />
                <Tooltip
                  contentStyle={{ background: '#020617', border: '2px solid #475569', borderRadius: '10px', fontSize: '13px' }}
                  formatter={(v: any) => [`${Number(v).toFixed(0)} kcal`, 'Balance']}
                  labelFormatter={tickFmt}
                />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="4 4" />
                <Area type="monotone" dataKey="Caloric_Balance"
                  stroke="#34d399" strokeWidth={2}
                  fill="url(#balGrad)" connectNulls dot={false}
                  isAnimationActive={false} name="Caloric Balance" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* ── Hydration + Macros row ──────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.5rem' }}>

        {/* Hydration timeline */}
        <div style={card}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
            <Droplets size={18} color="#38bdf8" />
            <span style={{ ...label, marginBottom: 0, fontSize: '0.85rem' }}>HYDRATION RESERVE — mL</span>
          </div>
          {data.length === 0 ? (
            <div style={{ color: '#475569', fontSize: '0.85rem', fontStyle: 'italic', padding: '2rem 0', textAlign: 'center' }}>—</div>
          ) : (
            <div style={{ height: 200 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={plotData} margin={{ top: 10, right: 20, left: 10, bottom: 20 }}>
                  <defs>
                    <linearGradient id="hydGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="#38bdf8" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                  <XAxis dataKey="Mission_Time_h" type="number" domain={['auto','auto']}
                    stroke="#94a3b8" tick={{ fontSize: 11, fill: '#64748b', fontWeight: 700 }}
                    tickFormatter={tickFmt} />
                  <YAxis stroke="#94a3b8" tick={{ fontSize: 12, fill: '#f8fafc', fontWeight: 700 }}
                    unit=" mL" domain={[0, 3000]} width={75} />
                  <Tooltip
                    contentStyle={{ background: '#020617', border: '2px solid #475569', borderRadius: '10px', fontSize: '13px' }}
                    formatter={(v: any) => [`${Number(v).toFixed(0)} mL`, 'Hydration']}
                    labelFormatter={tickFmt}
                  />
                  <ReferenceLine y={1200} stroke="#34d399" strokeDasharray="4 4"
                    label={{ value: 'Optimal', position: 'right', fill: '#34d399', fontSize: 10 }} />
                  <ReferenceLine y={600} stroke="#fbbf24" strokeDasharray="4 4"
                    label={{ value: 'Monitor', position: 'right', fill: '#fbbf24', fontSize: 10 }} />
                  <Area type="monotone" dataKey="Hydration_mL"
                    stroke="#38bdf8" strokeWidth={2}
                    fill="url(#hydGrad)" connectNulls dot={false}
                    isAnimationActive={false} name="Hydration" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Meal macro breakdown */}
        <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.25rem' }}>
            <Apple size={18} color="#34d399" />
            <span style={{ ...label, marginBottom: 0, fontSize: '0.85rem' }}>MEAL MACROS (per meal)</span>
          </div>
          {[
            { label: 'Carbohydrate', val: '300 g', color: '#fbbf24', pct: 68 },
            { label: 'Protein',      val: '80 g',  color: '#ef4444', pct: 18 },
            { label: 'Fat',          val: '27 g',  color: '#d946ef', pct: 10 },
            { label: 'Sodium',       val: '3 g',   color: '#94a3b8', pct: 2  },
            { label: 'Water',        val: '1.33 L', color: '#38bdf8', pct: null },
          ].map(m => (
            <div key={m.label}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem' }}>
                <span style={{ fontSize: '0.78rem', color: '#cbd5e1', fontWeight: 800 }}>{m.label}</span>
                <span style={{ fontSize: '0.78rem', color: m.color, fontWeight: 900 }}>{m.val}</span>
              </div>
              {m.pct !== null && (
                <div style={{ height: '4px', background: '#1e293b', borderRadius: '2px', overflow: 'hidden' }}>
                  <div style={{ width: `${m.pct}%`, height: '100%', background: m.color, borderRadius: '2px' }} />
                </div>
              )}
            </div>
          ))}
          <div style={{ marginTop: 'auto', padding: '0.6rem', background: '#02061766', borderRadius: '0.5rem', border: '1px solid #334155' }}>
            <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 800, marginBottom: '0.2rem' }}>DAILY TARGET</div>
            <div style={{ fontSize: '1rem', fontWeight: 900, color: '#f8fafc' }}>2,500 kcal</div>
            <div style={{ fontSize: '0.68rem', color: '#64748b' }}>NASA ISS Standard — 3 meals/day</div>
          </div>
        </div>
      </div>

      {/* ── Burn rate sparkline ─────────────────────────────────────── */}
      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
          <Activity size={18} color="#f97316" />
          <span style={{ ...label, marginBottom: 0, fontSize: '0.85rem' }}>METABOLIC BURN RATE — kcal/h</span>
        </div>
        {data.length === 0 ? (
          <div style={{ color: '#475569', fontSize: '0.85rem', fontStyle: 'italic', padding: '2rem 0', textAlign: 'center' }}>—</div>
        ) : (
          <div style={{ height: 180 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={plotData} margin={{ top: 5, right: 20, left: 10, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                <XAxis dataKey="Mission_Time_h" type="number" domain={['auto','auto']}
                  stroke="#94a3b8" tick={{ fontSize: 11, fill: '#64748b', fontWeight: 700 }}
                  tickFormatter={tickFmt} />
                <YAxis stroke="#94a3b8" tick={{ fontSize: 12, fill: '#f8fafc', fontWeight: 700 }}
                  unit=" kcal/h" domain={['auto','auto']} width={90} />
                <Tooltip
                  contentStyle={{ background: '#020617', border: '2px solid #475569', borderRadius: '10px', fontSize: '13px' }}
                  formatter={(v: any) => [`${Number(v).toFixed(0)} kcal/h`, 'Expenditure']}
                  labelFormatter={tickFmt}
                />
                <ReferenceLine y={104} stroke="#34d399" strokeDasharray="4 4"
                  label={{ value: 'Intake avg', position: 'right', fill: '#34d399', fontSize: 10 }} />
                <Line type="monotone" dataKey="Caloric_Expenditure"
                  stroke="#f97316" strokeWidth={2} dot={false}
                  isAnimationActive={false} name="Burn Rate" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};

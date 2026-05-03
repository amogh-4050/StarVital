import React, { useMemo } from 'react';
import { Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area, Brush, ReferenceLine } from 'recharts';
import type { SimulationData, MissionEvent } from '../types/simulation';
import { ZoomIn } from 'lucide-react';

const EVENT_COLORS: Record<string, string> = {
  action:       '#60a5fa', // blue
  insult:       '#f87171', // red
  intervention: '#34d399', // green
};

interface ChartProps {
  data: SimulationData[];
  dataKey: string;
  baselineKey: string;
  unit: string;
  color: string;
  animDuration?: number;
  events?: MissionEvent[];
}

export const PhysiologyChart: React.FC<ChartProps> = React.memo(({ data, dataKey, baselineKey, unit, color, animDuration = 0, events = [] }) => {
  const [isMounted, setIsMounted] = React.useState(false);
  React.useEffect(() => { setIsMounted(true); }, []);
  const upperKey = dataKey.replace('_filtered', '_upper');
  const lowerKey = dataKey.replace('_filtered', '_lower');
  const gradientId = `gradient-${dataKey}`;

  // Check if MC data exists for this specific key
  const hasMC = useMemo(() => {
    return data.length > 0 && 
           upperKey in data[data.length - 1] && 
           lowerKey in data[data.length - 1];
  }, [data, upperKey, lowerKey]);

  // COMPARISON KEY: Mapping correctly to the server-provided baseline columns
  const baseKey = dataKey.includes('HR') ? 'HR_baseline' : 
                  dataKey.includes('MAP') ? 'MAP_baseline' : 
                  baselineKey;

  // PERFORMANCE: Downsample data for rendering if array is too large (> 500 pts)
  const plotData = useMemo(() => {
    if (data.length <= 500) return data;
    const step = Math.ceil(data.length / 500);
    return data.filter((_, i) => i % step === 0);
  }, [data]);

  return (
    <div className="chart-container" style={{ height: '100%', width: '100%', position: 'relative', minHeight: '250px' }}>
      <div style={{ position: 'absolute', top: '-25px', right: '10px', display: 'flex', alignItems: 'center', gap: '5px', opacity: 0.5, zIndex: 10 }}>
         <ZoomIn size={12} /> <span style={{ fontSize: '0.6rem' }}>DRAG BRUSH TO ZOOM</span>
      </div>
      {isMounted && (
      <div style={{ width: '100%', height: 250 }}>
        <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={plotData} margin={{ top: 10, right: 30, left: 10, bottom: 40 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.3}/>
              <stop offset="95%" stopColor={color} stopOpacity={0}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
          <XAxis 
            dataKey="Mission_Time_h" 
            type="number" 
            domain={['auto', 'auto']} 
            stroke="#94a3b8"
            tick={{ fontSize: 13, fill: '#64748b', fontWeight: 'bold' }}
            tickFormatter={(value) => {
              const day = Math.floor(value / 24) + 1;
              const hour = Math.floor(value % 24);
              return `D${day} ${hour}h`;
            }}
            hide={false}
          />
          <YAxis 
            stroke="#94a3b8" 
            tick={{ fontSize: 14, fill: '#f8fafc', fontWeight: 'bold' }}
            unit={unit}
            domain={['auto', 'auto']}
            width={80}
            allowDecimals={true}
          />
          <Tooltip 
            contentStyle={{ backgroundColor: '#020617', border: '2px solid #475569', color: '#f8fafc', borderRadius: '12px', fontSize: '15px', fontWeight: 'bold', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)' }}
            itemStyle={{ color: '#f8fafc', padding: '6px 0' }}
            cursor={{ stroke: '#f8fafc', strokeWidth: 2 }}
          />
          
          {hasMC && (
            <Area 
              type="monotone" 
              dataKey={(obj: any) => [obj[lowerKey], obj[upperKey]]} 
              stroke={color} 
              strokeDasharray="4 4"
              strokeOpacity={0.8}
              strokeWidth={2}
              fill={color} 
              fillOpacity={0.15} 
              connectNulls
              isAnimationActive={false}
              name="Uncertainty Range"
            />
          )}

          <Area 
            type="monotone" 
            dataKey={dataKey} 
            stroke="none" 
            fill={`url(#${gradientId})`} 
            fillOpacity={0.4}
            isAnimationActive={false}
          />

          <Line 
            type="monotone" 
            dataKey={baseKey} 
            stroke="#475569" 
            strokeDasharray="5 5" 
            dot={false}
            strokeWidth={1.5}
            name="Baseline Risk"
            isAnimationActive={false}
          />
          <Line 
            type="monotone" 
            dataKey={dataKey} 
            stroke={color} 
            dot={false} 
            strokeWidth={2.5}
            name="Digital Twin"
            isAnimationActive={animDuration > 0}
            animationDuration={animDuration}
            animationEasing="linear"
          />
          
          {events.map((ev, i) => (
            <ReferenceLine
              key={i}
              x={ev.mission_time_h}
              stroke={EVENT_COLORS[ev.category] ?? '#94a3b8'}
              strokeDasharray="4 3"
              strokeWidth={1.5}
              label={{
                value: ev.category === 'insult' ? '⚠' : ev.category === 'intervention' ? '💊' : '▶',
                position: 'top',
                fill: EVENT_COLORS[ev.category] ?? '#94a3b8',
                fontSize: 11,
              }}
            />
          ))}

          <Brush
            dataKey="Mission_Time_h"
            height={30}
            stroke="#334155"
            fill="#0f172a"
            travellerWidth={10}
            tickFormatter={(value) => `D${Math.floor(value/24)+1}`}
          />
        </AreaChart>
      </ResponsiveContainer>
      </div>
      )}
    </div>
  );
});

import React from 'react';
import { Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area, Brush } from 'recharts';
import type { SimulationData } from '../types/simulation';
import { ZoomIn } from 'lucide-react';

interface ChartProps {
  data: SimulationData[];
  dataKey: string;
  baselineKey: string;
  unit: string;
  color: string;
}

export const PhysiologyChart: React.FC<ChartProps> = React.memo(({ data, dataKey, baselineKey, unit, color }) => {
  const upperKey = dataKey.replace('_filtered', '_upper');
  const lowerKey = dataKey.replace('_filtered', '_lower');
  const gradientId = `gradient-${dataKey}`;

  return (
    <div className="chart-container" style={{ height: '300px', position: 'relative' }}>
      <div style={{ position: 'absolute', top: '-25px', right: '10px', display: 'flex', alignItems: 'center', gap: '5px', opacity: 0.5 }}>
         <ZoomIn size={12} /> <span style={{ fontSize: '0.6rem' }}>DRAG BRUSH TO ZOOM</span>
      </div>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.3}/>
              <stop offset="95%" stopColor={color} stopOpacity={0}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
          <XAxis 
            dataKey="Time" 
            type="number" 
            domain={['auto', 'auto']} 
            stroke="#94a3b8"
            tick={{ fontSize: 10 }}
            hide={false}
          />
          <YAxis 
            stroke="#94a3b8" 
            tick={{ fontSize: 10 }}
            unit={unit}
            domain={['auto', 'auto']}
            width={60}
          />
          <Tooltip 
            contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', color: '#f8fafc', borderRadius: '8px', fontSize: '10px' }}
            itemStyle={{ color: '#f8fafc' }}
          />
          
          <Area 
            type="monotone" 
            dataKey={(obj: any) => [obj[lowerKey], obj[upperKey]]} 
            stroke={color} 
            strokeDasharray="3 3"
            strokeOpacity={0.5}
            fill={color} 
            fillOpacity={0.2} 
            connectNulls
          />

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
            dataKey={baselineKey} 
            stroke="#64748b" 
            strokeDasharray="5 5" 
            dot={false}
            name="Baseline"
          />
          <Line 
            type="monotone" 
            dataKey={dataKey} 
            stroke={color} 
            dot={false} 
            strokeWidth={2}
            name="Digital Twin"
            isAnimationActive={false}
          />
          
          <Brush 
            dataKey="Time" 
            height={20} 
            stroke="#334155" 
            fill="#0f172a"
            travellerWidth={10}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
});

import React from 'react';
import { ScatterChart, Scatter, XAxis, YAxis, ZAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import type { SimulationData } from '../types/simulation';

interface PhaseSpaceGraphProps {
  data: SimulationData[];
}

export const PhaseSpaceGraph: React.FC<PhaseSpaceGraphProps> = React.memo(({ data }) => {
  const [isMounted, setIsMounted] = React.useState(false);
  React.useEffect(() => { setIsMounted(true); }, []);
  // Use the last 50 points to show trajectory
  const recentData = data.slice(-50);

  const getRiskColor = (risk: string) => {
    if (risk.includes('Red')) return '#ef4444';
    if (risk.includes('Yellow')) return '#fbbf24';
    return '#10b981';
  };

  return (
    <div style={{ height: '100%', width: '100%', minHeight: '200px' }}>
      {isMounted && (
      <div style={{ width: '100%', height: 220 }}>
        <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 10, right: 10, bottom: 10, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
          <XAxis 
            type="number" 
            dataKey="HR_filtered" 
            name="Heart Rate" 
            unit=" BPM" 
            domain={['auto', 'auto']} 
            stroke="#94a3b8"
            tick={{ fontSize: 10 }}
            label={{ value: 'Heart Rate', position: 'bottom', fill: '#64748b', fontSize: 10 }}
          />
          <YAxis 
            type="number" 
            dataKey="MAP_filtered" 
            name="MAP" 
            unit=" mmHg" 
            domain={['auto', 'auto']} 
            stroke="#94a3b8"
            tick={{ fontSize: 10 }}
            label={{ value: 'MAP', angle: -90, position: 'left', fill: '#64748b', fontSize: 10 }}
          />
          <ZAxis type="number" dataKey="Mission_Time_h" range={[20, 100]} />
          <Tooltip 
            cursor={{ strokeDasharray: '3 3' }} 
            contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', color: '#f8fafc', fontSize: '10px' }}
          />
          <Scatter name="Physiological State" data={recentData} fill="#3b82f6" isAnimationActive={false}>
            {recentData.map((entry, index) => (
              <Cell 
                key={`cell-${index}`} 
                fill={getRiskColor(entry.Risk_Level)} 
                fillOpacity={0.4 + (index / recentData.length) * 0.6} 
              />
            ))}
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
      </div>
      )}
    </div>
  );
});

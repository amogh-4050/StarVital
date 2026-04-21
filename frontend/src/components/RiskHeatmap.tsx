import React from 'react';
import type { SimulationData } from '../types/simulation';

interface RiskHeatmapProps {
  data: SimulationData[];
  dataLength: number; // Force re-render on length change
}

export const RiskHeatmap: React.FC<RiskHeatmapProps> = React.memo(({ data, dataLength }) => {
  // Show last 120 points (e.g., 2 minutes of 1Hz data or similar)
  // Re-renders triggered by dataLength: ${dataLength}
  const recentData = data.slice(-120);
  
  const getRiskColor = (risk: string) => {
    if (risk.includes('Red')) return '#ef4444';
    if (risk.includes('Yellow')) return '#fbbf24';
    return '#10b981';
  };

  return (
    <div 
      data-len={dataLength}
      style={{ 
        padding: '1rem', 
        background: 'rgba(15, 23, 42, 0.5)', 
        borderRadius: '0.75rem', 
        border: '1px solid rgba(51, 65, 85, 0.5)',
        backdropFilter: 'blur(8px)',
        width: '100%'
    }}>
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(30, 1fr)', 
        gap: '3px',
        marginBottom: '0.75rem'
      }}>
        {recentData.map((d, i) => {
          const isCritical = d.Risk_Level.includes('Red');
          const missionHour = d.Mission_Time_h.toFixed(1);
          return (
            <div 
              key={`${d.Mission_Time_h}-${i}`} 
              title={`Day ${Math.floor(d.Mission_Time_h/24)+1}, ${missionHour}h | Risk: ${d.Risk_Level}`}
              className={isCritical ? 'pulse-mini' : ''}
              style={{ 
                height: '12px', 
                borderRadius: '2px', 
                background: getRiskColor(d.Risk_Level),
                boxShadow: isCritical ? `0 0 10px #ef4444aa` : 'none',
                transition: 'all 0.3s ease',
                cursor: 'pointer'
              }} 
            />
          );
        })}
        {Array.from({ length: Math.max(0, 120 - recentData.length) }).map((_, i) => (
          <div key={`empty-${i}`} style={{ height: '12px', borderRadius: '2px', background: 'rgba(30, 41, 59, 0.3)' }} />
        ))}
      </div>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.5rem', borderTop: '1px solid rgba(51, 65, 85, 0.3)' }}>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }}></div>
            <span style={{ fontSize: '0.55rem', color: '#64748b' }}>NOMINAL</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#fbbf24' }}></div>
            <span style={{ fontSize: '0.55rem', color: '#64748b' }}>CAUTION</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#ef4444' }}></div>
            <span style={{ fontSize: '0.55rem', color: '#64748b' }}>CRITICAL</span>
          </div>
        </div>
        <span style={{ fontSize: '0.55rem', color: '#475569', fontWeight: 'bold', letterSpacing: '0.05em' }}>TEMPORAL RISK DENSITY</span>
      </div>

      <style>{`
        .pulse-mini {
          animation: pulse-red-mini 2s infinite;
        }
        @keyframes pulse-red-mini {
          0% { transform: scale(1); }
          50% { transform: scale(1.1); filter: brightness(1.3); }
          100% { transform: scale(1); }
        }
      `}</style>
    </div>
  );
});

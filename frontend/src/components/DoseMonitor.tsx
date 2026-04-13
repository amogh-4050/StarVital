import React from 'react';
import { Radiation } from 'lucide-react';

interface DoseProps {
  absorbedDose: number;
}

export const DoseMonitor: React.FC<DoseProps> = ({ absorbedDose }) => {
  const threshold = 1.0; // Sv
  const percentage = Math.min((absorbedDose / threshold) * 100, 100);
  
  return (
    <div className="card" style={{ marginTop: '1rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <h3 style={{ margin: 0, fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Radiation size={16} /> RADIATION DOSE
        </h3>
        <span style={{ fontSize: '0.875rem', fontWeight: 'bold' }}>{absorbedDose.toFixed(3)} Sv</span>
      </div>

      <div style={{ height: '8px', backgroundColor: '#334155', borderRadius: '4px', overflow: 'hidden' }}>
        <div 
          style={{ 
            height: '100%', 
            width: `${percentage}%`, 
            backgroundColor: percentage > 80 ? '#ef4444' : percentage > 50 ? '#f59e0b' : '#10b981',
            transition: 'width 0.3s ease'
          }} 
        />
      </div>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.5rem', fontSize: '0.75rem', color: '#64748b' }}>
        <span>0.0 Sv</span>
        <span>THRES: {threshold} Sv</span>
      </div>
    </div>
  );
};

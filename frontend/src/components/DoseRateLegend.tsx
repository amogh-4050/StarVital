import React from 'react';

export const DoseRateLegend: React.FC = () => {
  return (
    <div style={{
      position: 'absolute',
      bottom: '24vh', // Keep it above the console desk
      right: '2vw',
      padding: '16px',
      background: 'rgba(2, 6, 23, 0.65)',
      border: '1px solid #1e293b',
      borderRadius: '8px',
      backdropFilter: 'blur(10px)',
      color: 'white',
      zIndex: 10,
      width: '260px',
      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.5)',
      fontFamily: 'monospace'
    }}>
      <h4 style={{ margin: '0 0 12px 0', fontSize: '0.85rem', color: '#94a3b8', letterSpacing: '1px' }}>
        RADIATION DOSE RATE
      </h4>
      
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ width: '14px', height: '14px', background: 'radial-gradient(circle, #f97316 0%, #dc2626 100%)', marginRight: '12px', borderRadius: '3px', boxShadow: '0 0 5px #f97316' }} />
        <span style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>Extreme (&gt; 400 mSv/hr)<br/><span style={{ color: '#64748b', fontWeight: 'normal', fontSize: '0.65rem' }}>Inner Belt Core (Proton)</span></span>
      </div>
      
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ width: '14px', height: '14px', background: 'radial-gradient(circle, #22c55e 0%, #16a34a 100%)', marginRight: '12px', borderRadius: '3px', boxShadow: '0 0 5px #22c55e' }} />
        <span style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>High (~ 10 mSv/hr)<br/><span style={{ color: '#64748b', fontWeight: 'normal', fontSize: '0.65rem' }}>Outer Belt Core (Electron)</span></span>
      </div>
      
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <div style={{ width: '14px', height: '14px', background: 'radial-gradient(circle, #38bdf8 0%, #0284c7 100%)', marginRight: '12px', borderRadius: '3px', boxShadow: '0 0 5px #38bdf8' }} />
        <span style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>Low (~ 1 µSv/hr)<br/><span style={{ color: '#64748b', fontWeight: 'normal', fontSize: '0.65rem' }}>Periphery & Trails</span></span>
      </div>
    </div>
  );
};

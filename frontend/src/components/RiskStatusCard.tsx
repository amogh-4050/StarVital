import React from 'react';
import { ShieldAlert, AlertTriangle, CheckCircle } from 'lucide-react';

interface RiskProps {
  riskLevel: string;
}

export const RiskStatusCard: React.FC<RiskProps> = ({ riskLevel }) => {
  const isCritical = riskLevel.includes('Red');
  const isCaution = riskLevel.includes('Yellow');

  const getRecommendations = () => {
    if (isCritical) return "DEPLOY RADIATION SHIELDING IMMEDIATELY. ADMINISTER COUNTERMEASURES.";
    if (isCaution) return "ELEVATED STRESS DETECTED. MONITOR VITAL SIGNS CLOSELY.";
    return "PHYSIOLOGICAL STATUS NOMINAL.";
  };

  return (
    <div className={`card ${isCritical ? 'status-critical' : isCaution ? 'status-caution' : ''}`}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
        {isCritical ? <ShieldAlert size={24} color="#ef4444" /> : 
         isCaution ? <AlertTriangle size={24} color="#f59e0b" /> : 
         <CheckCircle size={24} color="#10b981" />}
        <h2 style={{ margin: 0, fontSize: '1.25rem' }}>HEALTH STATUS</h2>
      </div>

      <div style={{ 
        fontSize: '1.5rem', 
        fontWeight: 'bold', 
        marginBottom: '0.5rem',
        color: isCritical ? '#ef4444' : isCaution ? '#f59e0b' : '#10b981'
      }}>
        {riskLevel.toUpperCase()}
      </div>

      <p style={{ fontSize: '0.875rem', color: '#94a3b8', lineHeight: '1.4' }}>
        {getRecommendations()}
      </p>

      {isCritical && (
        <div style={{ marginTop: '1.5rem', padding: '0.75rem', backgroundColor: 'rgba(239, 68, 68, 0.1)', borderRadius: '0.5rem', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
          <div style={{ fontSize: '0.75rem', color: '#ef4444', fontWeight: 'bold' }}>PREDICTIVE ALERT</div>
          <div style={{ fontSize: '0.875rem', color: '#f8fafc' }}>TTC: &lt; 15 seconds</div>
        </div>
      )}
    </div>
  );
};

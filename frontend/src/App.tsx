import { useState } from 'react';
import { Dashboard } from './components/Dashboard';
import { CockpitHUD } from './components/CockpitHUD';
import { Monitor, Rocket } from 'lucide-react';
import './App.css';

function App() {
  const [useNewUI, setUseNewUI] = useState(true);

  return (
    <div className="App" style={{ position: 'relative' }}>
      {/* UI Selection Toggle */}
      <div style={{ position: 'absolute', top: '1rem', right: '1rem', zIndex: 1000, display: 'flex', gap: '0.5rem', background: 'rgba(2, 6, 23, 0.8)', padding: '0.4rem', borderRadius: '2rem', border: '1px solid #1e293b', backdropFilter: 'blur(8px)' }}>
        <button 
          onClick={() => setUseNewUI(false)}
          title="Vintage Dashboard"
          style={{ 
            display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', borderRadius: '1.5rem', border: 'none', cursor: 'pointer',
            background: !useNewUI ? '#3b82f6' : 'transparent', color: !useNewUI ? 'white' : '#94a3b8',
            fontSize: '0.85rem', fontWeight: 800, transition: 'all 0.2s'
          }}
        >
          <Monitor size={16} /> <span className="hidden-mobile">Vintage Dashboard</span>
        </button>
        <button 
          onClick={() => setUseNewUI(true)}
          title="Immersive Cockpit HUD"
          style={{ 
            display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', borderRadius: '1.5rem', border: 'none', cursor: 'pointer',
            background: useNewUI ? '#10b981' : 'transparent', color: useNewUI ? 'white' : '#94a3b8',
            fontSize: '0.85rem', fontWeight: 800, transition: 'all 0.2s'
          }}
        >
          <Rocket size={16} /> <span className="hidden-mobile">Cockpit HUD</span>
        </button>
      </div>

      {useNewUI ? <CockpitHUD /> : <Dashboard />}
    </div>
  );
}

export default App;

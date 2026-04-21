# StarVital: Artemis II Cardiovascular Digital Twin

An integrated physiology engine and predictive digital twin system designed to monitor and safeguard astronauts during deep-space transit. Developed for the Artemis II mission simulation.

## 🚀 Scientific & Technical Core

### 1. The Digital Twin Engine (`backend/cv_digital_twin.py`)
At the heart of StarVital is a high-fidelity physiological model that extends raw **BioGears** simulation data with space-specific stressors:
- **Radio-Physiological Modeling**: Simulates Galactic Cosmic Rays (GCR) and Van Allen Belt radiation flux. The model calculates the cumulative absorbed dose and its acute impact on Mean Arterial Pressure (MAP) and Heart Rate (HR).
- **Stochastic Risk Projection**: Uses a Monte Carlo approach to generate confidence intervals (Upper/Lower bounds) for cardiovascular stability, accounting for individual physiological variability.
- **Predictive Analytics**: Implemented a "Time to Critical" forecast that uses current dose rates to estimate the remaining clinical safety window before a threshold (e.g., HR > 150 BPM) is breached.

### 2. Dual-Track Clinical Comparison
A key feature for mission medical officers is the ability to run **Dual-Track Simulations**:
- **Baseline Risk Profile**: A control path showing the predicted physiological strain without intervention.
- **Mitigated Projection**: A real-time calculated path showing the benefit of strategic decisions like **Electromagnetic Shielding** (40% radiation reduction) or **Radioprotectant Prophylaxis** (25% stress attenuation).

---

## 🛰 Artemis II Mission Timeline
The simulation covers the 7 critical phases of the Artemis II flight profile:
1. **LEO Phase**: Initial orbit and system checkout.
2. **Van Allen Outpass**: High-dose transit through the radiation belts.
3. **Trans-Lunar Injection**: Deep space transit featuring GCR exposure.
4. **Lunar Flyby**: Far-side traversal with potential solar event risk.
5. **Trans-Earth Return**: Velocity-matched return trajectory.
6. **Van Allen Inpass**: Secondary high-dose belt transit.
7. **Re-Entry**: High G-force physiological stressor phase.

---

## 🕹 Advanced Visualization & UX

### Immersive Diegetic Cockpit
Instead of a flat dashboard, StarVital uses a **React Three Fiber (R3F)** 3D environment:
- **3D Cockpit Geometry**: A spacecraft interior where telemetry monitors are physically layered into the geometry using diegetic DOM overlays.
- **Dynamic Camera Parallax**: Realistic cockpit perspective shifts based on user mouse movement, enhancing spatial awareness.
- **Trajectory Mapping**: Real-time 3D flight path visualization synced with the physiological telemetry stream.

### Performance Optimizations
- **Batch Streaming**: The WebSocket server emits data in batches of 10 points. This reduces React re-render overhead by 90%, enabling liquid-smooth 60FPS updates even at 100x simulation speed.
- **Adaptive Downsampling**: Frontend charts automatically downsample multi-day mission data for history reviews, maintaining interaction responsiveness while preserving data integrity for clinical analysis.

---

## 🛠 System Orchestration

### Prerequisites
- **BioGears 8.2.0**: The gold-standard physiology engine.
- **FastAPI / Uvicorn**: High-performance backend bridge.
- **Vite / React Three Fiber**: Immersive frontend stack.

### Launch Procedure
1. **Initialize Backend**:
   ```bash
   cd backend && python3 live_server.py
   ```
2. **Launch HUD**:
   ```bash
   cd frontend && pnpm dev
   ```
3. **Mission Setup**:
   Through the "Initialize Mission" modal, select your protective strategy (Shielding/Meds) to generate the Mitigated Projection for the mission.

---

## 📂 Project Structure
```text
Astronaut-Digital-Twin/
├── backend/
│   ├── cv_digital_twin.py   # Physiology & Risk Modeling Engine
│   ├── live_server.py       # WebSocket Batch Streaming Server
│   └── mission_results/     # Pre-calculated Artemis II phase data
├── frontend/src/
│   ├── components/
│   │   ├── CockpitHUD.tsx   # Diegetic HUD & Protocol Handler
│   │   ├── CockpitScene.tsx # R3F Lighting & Geometry
│   │   └── PhysiologyChart.tsx # Comparative Data Visualization
│   └── types/               # TypeScript Definitions for Telemetry
└── workload_distribution.md # Team contribution details
```

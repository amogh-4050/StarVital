# Astronaut Cardiovascular Digital Twin

An integrated physiology engine and digital twin monitoring system for astronauts, designed to track and predict radiation-induced cardiovascular stress during deep-space missions.

## 🚀 Project Overview

This project simulates astronaut physiology using the **BioGears** engine and processes it through a **Digital Twin** pipeline. The system detects real-time risks like heart rate spikes and predicts "Time to Critical" thresholds (when radiation exposure will cause physiological failure), streaming the data via WebSockets to a React mission control dashboard.

---

## 🛠 Architecture & Components

### 1. Backend: Physiology & Digital Twin
- **`backend/cv_digital_twin.py`**: The "Twin" engine. 
  - **Filtering**: Implements a 10-point moving average to clean raw simulation data.
  - **Radiation Modelling**: Simulates cumulative radiation dose and its impact on HR and MAP (Mean Arterial Pressure).
  - **Predictive Alerting**: Forecasts the time remaining until a physiological threshold is breached based on current dose rates.
  - **Risk Classification**: Multi-tiered monitoring (Normal, Yellow: Caution, Red: Critical).
- **`backend/live_server.py`**: FastAPI-based WebSocket server.
  - **Streaming**: Streams telemetry at ~50Hz (configurable).
  - **Monte Carlo Mode**: Can simulate 15+ variations of the twin simultaneously to calculate confidence intervals (Upper/Lower bounds).
  - **Intervention Hooks**: Listens for commands from the UI (Shielding/Medication) and modifies the twin's state in real-time.

### 2. Frontend: Mission Control Dashboard
- **Real-time Charts**: Visualizes HR, MAP, and Blood Volume with Recharts.
- **Dose Monitor**: Tracks cumulative radiation absorption.
- **Risk Heatmap**: Shows physiological stability across the mission timeline.
- **Mission Control**: Interactive toggles for:
  - **Radiation Shielding**: Reduces incoming dose rate.
  - **Emergency Meds**: Stabilizes heart rate and blood pressure.

---

## 📋 Detailed Simulation Workflow (`run_biogears_simulation.sh`)

You can run the entire pipeline with a single command. Here is what happens behind the scenes:

1.  **BioGears Initialization**: The script locates the BioGears engine and triggers a `howto-hemorrhage` scenario (simulating physiological stress).
2.  **Telemetry Capture**: Raw data is piped into `biogears_run.log` and the resulting CSV (`HowToHemorrhage.csv`) is captured.
3.  **Data Extraction**: The results are copied into the `backend/` directory as `simulation_results.csv`.
4.  **Twin Analysis**: The script automatically executes `cv_digital_twin.py` which:
    - Loads the baseline BioGears data.
    - Overlays a simulated radiation event.
    - Generates a visualization plot (`cardiovascular_digital_twin_output.png`).
    - **Exports processed data** to `frontend/src/assets/simulation_data.json` for UI hydration.

---

## 🚦 Getting Started

### Prerequisites
- **BioGears 8.2.0**: Should be in the directory *above* this project (`../Biogears-8.2.0-Linux`).
- **Python 3.10+** (Pandas, FastAPI, Uvicorn, Matplotlib, Numpy).
- **Node.js & pnpm**.

### Quick Run
1.  **Run Simulation & Export Data**:
    ```bash
    cd backend
    bash run_biogears_simulation.sh
    ```
2.  **Start Telemetry Server (for Live Mode)**:
    ```bash
    cd backend
    python3 live_server.py
    ```
3.  **Launch Dashboard**:
    ```bash
    cd frontend
    pnpm install
    pnpm dev
    ```

---

## 📂 Project Structure
```text
Astronaut-Digital-Twin/
├── backend/
│   ├── cv_digital_twin.py        # Core Twin logic (Analysis)
│   ├── live_server.py           # Real-time WebSocket bridge
│   ├── run_biogears_simulation.sh # Orchestration script
│   └── simulation_results.csv    # BioGears output (cached)
├── frontend/
│   ├── src/components/           # UI Dashboards & Charts
│   └── src/assets/               # Simulation JSON exports
├── .gitignore                    # Excludes logs, node_modules, etc.
└── README.md                     # This file
```

# Astronaut Digital Twin Frontend: Implementation Plan

This document outlines the strategy for building a React-based dashboard to visualize the Astronaut Cardiovascular Digital Twin data.

## 1. Project Initialization
- **Tech Stack:** React (TypeScript), Vite, pnpm, TailwindCSS (optional, but vanilla CSS preferred per system defaults).
- **Visualization Library:** `Recharts` (optimized for time-series data).
- **Icons:** `lucide-react`.

### Initialization Commands
```bash
cd astronaut_ui
pnpm create vite . --template react-ts
pnpm install
pnpm add recharts lucide-react clsx tailwind-merge
```

## 2. Core Components Architecture

### `Dashboard.tsx`
The main orchestrator. It will manage the "Simulation State" and handle the data ingestion from the Digital Twin's CSV/JSON outputs.

### `PhysiologyChart.tsx`
A reusable time-series chart component using Recharts to display:
- Baseline Heart Rate vs. Twin Heart Rate (Filtered).
- Mean Arterial Pressure (MAP) trends.
- Highlighted "Risk Zones" (Yellow/Red overlays).

### `RiskStatusCard.tsx`
A high-visibility card that displays:
- Current Risk Level (Normal, Caution, Critical).
- Actionable Recommendation (e.g., "Deploy Shielding").
- Predicted "Time to Critical" (TTC) countdown.

### `DoseMonitor.tsx`
A progress-bar style visualization of the `Absorbed_Dose` vs. the safety threshold.

## 3. Data Integration Strategy
- **Phase 1 (Mock):** Use a JSON export of the current `simulation_results.csv` to hydrate the UI.
- **Phase 2 (Live):** Implement a simple FastAPI or Flask bridge to serve the Python Digital Twin's output via a REST endpoint.

## 4. UI Aesthetic & UX
- **Theme:** Dark "Mission Control" aesthetic (Dark grays, high-contrast status colors).
- **Interactivity:**
  - Hover over charts to see exact HR/MAP/Dose at specific time points.
  - "Simulation Playback" toggle to animate the data over time.

## 5. Development Roadmap
1.  **Environment Setup:** Initialize Vite + pnpm.
2.  **Data Mocking:** Convert a snippet of the Digital Twin output to a JSON asset.
3.  **Base Layout:** Create the 2-column dashboard layout.
4.  **Chart Implementation:** Wire up Recharts to the twin data.
5.  **Status Logic:** Implement the color-coded risk classification logic in React.
6.  **Polishing:** Add animations for "Critical" alerts (pulsing red borders).

---
*Created on 2026-03-29 - Ready for implementation.*

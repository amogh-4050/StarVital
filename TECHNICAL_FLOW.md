# StarVital: Project Architecture & Flow Simplified

This guide explains how the "Artemis II Digital Twin" works under the hood, broken down into simple layers.

---

## 🛠 For the Lead Developer (How it Works)

The system is a **Real-Time Physiological Feedback Loop** consisting of three main parts:

### 1. The Source (BioGears Data)
We use the **BioGears Engine** to generate "clean" astronaut data (heart rate, blood pressure, etc.). This data acts as a baseline for a healthy person in standard conditions.

### 2. The Brain (Digital Twin Engine)
The file `cv_digital_twin.py` takes that clean data and "twins" it. 
- It adds **Radiation Stress**: It simulates how Galactic Cosmic Rays or the Van Allen Belts would physically affect an astronaut's heart rate and blood volume.
- It calculates **Risk**: It looks at the vitals and asks, "How many seconds until this person collapses?" (Time to Critical).
- It creates **Two Tracks**: It calculates one version with NO shielding (Baseline) and one WITH shielding (Mitigated) so we can compare them.

### 3. The Bridge (Batch Streaming)
The `live_server.py` file uses a **WebSocket**. 
- It doesn't just send data row-by-row; it groups them into **Batches of 10**.
- **Why?** If we send 100 rows per second one-by-one, the browser freezes. By sending 10 batches per second, the browser stays perfectly smooth.

### 4. The HUD (React + Three.js)
The frontend draws the data.
- **CockpitHUD**: Manages the mission state, calculates the UI layout, and handles the "Launch" button.
- **CockpitScene**: Uses 3D math to render the spacecraft interior and make the camera move realistically when you move your mouse (Parallax).
- **PhysiologyChart**: Draws the "Baseline Risk" (dashed line) vs "Mitigated Path" (solid line).

---

## 👥 For the Team (Quick Summary)

"Our project is a **Mission Control Dashboard** for a trip to the Moon. Here is what we built:"

1.  **The Digital Twin**: A computer model that predicts how radiation in space will hurt an astronaut's heart and blood pressure.
2.  **Live Streaming**: A high-speed data connection that pushes mission telemetry from our Python server to our React dashboard.
3.  **The 3D Cockpit**: An immersive environment where the user chooses "Shielding" or "Medication" strategies before launch.
4.  **Mission Control**: A visual display that shows exactly how much your "Shielding" decision helped save the astronaut by comparing the risk levels in real-time.

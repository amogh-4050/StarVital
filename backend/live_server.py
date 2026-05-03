import asyncio
import json
import os
import sys
import numpy as np
import pandas as pd
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

# Add current directory to path so we can import cv_digital_twin
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import cv_digital_twin as twin
from nutrition_model import compute_nutrition_series

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global process registry for graceful cleanup
active_processes = []

# ---------------------------------------------------------
# Configurable Playback Speed
# ---------------------------------------------------------
# SIM_SPEED sets the target delay between each emitted data row.
# Formula: ms_per_row = BASE_INTERVAL_MS / speed_factor
# At 1x, base interval = 200ms per row (recommended for demos).
#
# Preset   speed_factor   ms/row   300-pt phase duration
# 1x       1.0            200ms    60s  (way too slow)
# 10x      10.0           20ms     6s
# 50x      50.0           4ms      1.2s  (current demo target)
# 100x     100.0          2ms      0.6s
#
# Default SIM_SPEED = 10x → 20ms/row → ~6s per 300-pt phase
# Override via the WebSocket config message: {"speed_factor": 10}
# ---------------------------------------------------------
SIM_SPEED_PRESETS = {
    "1x":   1.0,
    "10x":  10.0,
    "50x":  50.0,
    "100x": 100.0,
}
BASE_INTERVAL_MS   = 200.0  # ms between each data row at 1x speed
PHASE_PAUSE_S      = 3.0    # seconds to wait between phases (matches splash duration)
DEFAULT_SPEED      = 10.0   # default speed_factor: 10x → 20ms/row


@app.on_event("shutdown")
async def shutdown_event():
    print("\n[SERVER] Shutting down... cleaning up active simulations.")
    for p in active_processes:
        try:
            p.terminate()
            await p.wait()
        except:
            pass
    print("[SERVER] Cleanup complete.")

def sanitize_for_json(obj):
    if isinstance(obj, dict):
        return {k: sanitize_for_json(v) for k, v in obj.items()}
    elif isinstance(obj, list):
        return [sanitize_for_json(v) for v in obj]
    elif isinstance(obj, float):
        if np.isnan(obj) or np.isinf(obj):
            return 0.0
    return obj

def run_monte_carlo(cv_df, dose_rate, iterations=15):
    """
    Runs multiple parallel Digital Twin scenarios with randomized 
    sensitivity parameters to build a 'Risk Envelope'.
    """
    mc_results = {
        "HR": [], "MAP": [], "Resp": [], "SpO2": []
    }
    
    for _ in range(iterations):
        # 1. Randomized baseline adaptation
        temp_df = cv_df.copy()
        
        # 2. Simulate radiation with specific MC sensitivity for this run
        # Note: calibrate_radiation_effects internal noise handles some of this, 
        # but we add extra jitter to parameters here if desired.
        temp_df = twin.simulate_radiation_event(temp_df, dose_rate=dose_rate)
        
        # 3. Add point-wise physiological noise
        temp_df["HeartRate"] += np.random.normal(0, 1.5, len(temp_df))
        temp_df["MAP"]       += np.random.normal(0, 1.0, len(temp_df))
        
        # 4. Filter
        temp_df = twin.process_signals(temp_df)
        
        # 5. Store for stats after ensuring columns exist
        if "HR_filtered" in temp_df.columns:
            mc_results["HR"].append(temp_df["HR_filtered"].values)
        if "MAP_filtered" in temp_df.columns:
            mc_results["MAP"].append(temp_df["MAP_filtered"].values)
        if "Resp_filtered" in temp_df.columns:
            mc_results["Resp"].append(temp_df["Resp_filtered"].values)
        if "SpO2_filtered" in temp_df.columns:
            mc_results["SpO2"].append(temp_df["SpO2_filtered"].values)

    def get_stats(arr_list):
        if not arr_list: return None
        arr = np.array(arr_list)
        return {
            "mean":  np.mean(arr, axis=0),
            "lower": np.percentile(arr, 5, axis=0),  # 5th percentile
            "upper": np.percentile(arr, 95, axis=0) # 95th percentile
        }

    return {
        "HR":   get_stats(mc_results["HR"]),
        "MAP":  get_stats(mc_results["MAP"]),
        "Resp": get_stats(mc_results["Resp"]),
        "SpO2": get_stats(mc_results["SpO2"])
    }


# ---------------------------------------------------------
# Phase Events: actions / insults / interventions
# time_frac: 0.0–1.0 = position within phase stream where event fires
# category: "action" | "insult" | "intervention"
# ---------------------------------------------------------
PHASE_EVENTS = {
    "PHASE 1: LEO/HEO": [
        {"label": "Launch — 3g Acceleration",         "time_frac": 0.02, "category": "action",       "detail": "Exercise proxy 0.3 — sustained g-load on CV system"},
        {"label": "Radiation: LEO Ambient (1.4 mGy)", "time_frac": 0.03, "category": "insult",       "detail": "Low-dose ionising radiation; LEO proton flux"},
        {"label": "AcuteStress: Launch (sev 0.5)",    "time_frac": 0.03, "category": "insult",       "detail": "Epinephrine surge, HR↑, MAP↑"},
        {"label": "MECO — Microgravity Onset",        "time_frac": 0.10, "category": "action",       "detail": "Exercise drops to 0.05; fluid shift begins"},
        {"label": "AcuteStress: Fluid Shift (0.4)",   "time_frac": 0.11, "category": "insult",       "detail": "Orthostatic intolerance — cephalad fluid redistribution"},
        {"label": "NE Infusion 0.025 mL/min",         "time_frac": 0.12, "category": "intervention", "detail": "Prophylactic NE to maintain MAP against fluid shift (protected only)"},
        {"label": "Stress Resolved — Rest",           "time_frac": 0.72, "category": "action",       "detail": "AcuteStress cleared; pre-TLI rest period"},
    ],
    "PHASE 2: OUTBOUND VAN ALLEN": [
        {"label": "Radiation: Van Allen (10 mGy)",    "time_frac": 0.01, "category": "insult",       "detail": "Peak proton/electron flux — highest dose rate of mission"},
        {"label": "AcuteStress: Radiation (0.6)",     "time_frac": 0.02, "category": "insult",       "detail": "Radiation-induced physiological stress response"},
        {"label": "NE Infusion 0.0934 mL/min",        "time_frac": 0.03, "category": "intervention", "detail": "NE infusion initiated for MAP maintenance (protected only)"},
        {"label": "Inner Belt — Peak Flux (0.7)",     "time_frac": 0.26, "category": "insult",       "detail": "Highest ionising radiation in inner belt — HR and MAP response"},
        {"label": "NE Escalated: 0.1557 mL/min",      "time_frac": 0.27, "category": "intervention", "detail": "NE rate increased to match peak flux cardiovascular demand"},
        {"label": "Outer Belt — Flux Subsiding",      "time_frac": 0.52, "category": "insult",       "detail": "Transition zone; radiation stress reducing"},
        {"label": "Belt Exit — Stress Cleared",       "time_frac": 0.90, "category": "action",       "detail": "AcuteStress zeroed; NE stopped"},
    ],
    "PHASE 3: TRANS-LUNAR COAST": [
        {"label": "Radiation: GCR (1.58 mGy)",        "time_frac": 0.01, "category": "insult",       "detail": "Galactic Cosmic Radiation — deep space ambient; ~0.5 mGy/day"},
        {"label": "AcuteStress: Deconditioning (0.2)","time_frac": 0.02, "category": "insult",       "detail": "Progressive cardiovascular deconditioning — fluid shift ongoing"},
        {"label": "NE Maintenance 0.016 mL/min",      "time_frac": 0.03, "category": "intervention", "detail": "Continuous low-dose NE maintaining venous tone (protected only)"},
        {"label": "Rest Period — Stress Clears",      "time_frac": 0.38, "category": "action",       "detail": "Exercise 0.0; AcuteStress cleared during crew rest"},
        {"label": "Activity Resumed",                 "time_frac": 0.63, "category": "action",       "detail": "Light exercise 0.1; mild deconditioning stress resumes"},
    ],
    "PHASE 4: LUNAR FLYBY": [
        {"label": "Radiation: GCR (0.72 mGy)",        "time_frac": 0.01, "category": "insult",       "detail": "Lunar proximity GCR; partial shielding from Moon"},
        {"label": "AcuteStress: Nav Stress (0.4)",    "time_frac": 0.02, "category": "insult",       "detail": "Pre-approach psychological + physiological alertness"},
        {"label": "Closest Approach — 8,282 km",      "time_frac": 0.27, "category": "action",       "detail": "Exercise 0.2; active piloting; closest lunar approach Apr-06 23:01 UTC"},
        {"label": "AcuteStress: Peak Flyby (0.5)",    "time_frac": 0.28, "category": "insult",       "detail": "Peak stress at closest approach — HR and epinephrine surge"},
        {"label": "Earthrise Window",                 "time_frac": 0.52, "category": "action",       "detail": "Crew observes Earthrise; psychological stress maintained at 0.2"},
        {"label": "Return Trajectory Confirmed",      "time_frac": 0.78, "category": "action",       "detail": "Stress cleared; exercise drops to 0.05 — coast away from Moon"},
    ],
    "PHASE 5: TRANS-EARTH COAST": [
        {"label": "Radiation: GCR (1.62 mGy)",        "time_frac": 0.01, "category": "insult",       "detail": "Return GCR exposure; crew fatigue accumulating — mission days 6-9"},
        {"label": "AcuteStress: Fatigue (0.3)",       "time_frac": 0.02, "category": "insult",       "detail": "Cumulative deconditioning + fatigue — more severe than Phase 3"},
        {"label": "Rest Period",                      "time_frac": 0.38, "category": "action",       "detail": "Exercise 0.0; stress cleared"},
        {"label": "Re-entry Anticipation (0.25)",     "time_frac": 0.64, "category": "insult",       "detail": "Psychological stress builds as splashdown approaches"},
    ],
    "PHASE 6: INBOUND VAN ALLEN": [
        {"label": "Radiation: Van Allen (10 mGy)",    "time_frac": 0.01, "category": "insult",       "detail": "Inbound belt — same dose as outbound but crew is deconditioned"},
        {"label": "AcuteStress: Radiation+Decon(0.6)","time_frac": 0.02, "category": "insult",       "detail": "Radiation stress compounded by ~9 days cardiovascular deconditioning"},
        {"label": "NE Infusion 0.1557 mL/min",        "time_frac": 0.03, "category": "intervention", "detail": "Higher NE rate than Phase 2 — deconditioned CV needs more vasopressor support"},
        {"label": "Inner Belt — Peak (0.7)",          "time_frac": 0.26, "category": "insult",       "detail": "Most dangerous moment — peak radiation + maximally deconditioned crew"},
        {"label": "NE Escalated: 0.218 mL/min",       "time_frac": 0.27, "category": "intervention", "detail": "Peak NE intervention — highest rate of entire mission"},
        {"label": "Belt Exit — Stress Cleared",       "time_frac": 0.88, "category": "action",       "detail": "AcuteStress zeroed; NE stopped; reentry sequence begins"},
    ],
    "PHASE 7: REENTRY": [
        {"label": "CM Separation",                    "time_frac": 0.02, "category": "action",       "detail": "Crew module separates; raise burn at Apr-10 23:36 UTC"},
        {"label": "AcuteStress: Pre-entry (0.5)",     "time_frac": 0.03, "category": "insult",       "detail": "Pre-entry psychological stress; plasma blackout anticipated"},
        {"label": "NE Infusion 0.218 mL/min",         "time_frac": 0.04, "category": "intervention", "detail": "NE initiated for reentry g-force protection (protected only)"},
        {"label": "Entry Interface @ 122 km",         "time_frac": 0.18, "category": "action",       "detail": "Apr-10 23:53 UTC — exercise 0.5; sustained 4g deceleration begins"},
        {"label": "AcuteStress: 4g + Heating (0.7)", "time_frac": 0.19, "category": "insult",       "detail": "Peak physiological insult — g-load + plasma heating; epinephrine surge"},
        {"label": "NE Peak: 0.311 mL/min",            "time_frac": 0.20, "category": "intervention", "detail": "Maximum NE bolus — peak g-force cardiovascular protection"},
        {"label": "Drogue Deploy @ 11 km",            "time_frac": 0.45, "category": "action",       "detail": "Sharp deceleration shock; exercise 0.4"},
        {"label": "Main Chutes @ 1.8 km",             "time_frac": 0.54, "category": "action",       "detail": "Sustained load at 0.2; NE reduced to 0.0934"},
        {"label": "Splashdown — Pacific",             "time_frac": 0.80, "category": "action",       "detail": "Apr-11 00:07 UTC — ~50mi west of San Diego; stress cleared"},
    ],
}

# ---------------------------------------------------------
# Phase Verification Criteria
# Evaluated on the last 10% of each phase's CSV data
# pass if all criteria met, fail otherwise
# ---------------------------------------------------------
PHASE_VERIFICATION = {
    "PHASE 1: LEO/HEO": [
        {"metric": "HeartRate",           "op": "<",  "threshold": 100,  "label": "HR < 100 bpm"},
        {"metric": "MeanArterialPressure","op": ">",  "threshold": 70,   "label": "MAP > 70 mmHg"},
        {"metric": "OxygenSaturation",    "op": ">",  "threshold": 0.95, "label": "SpO2 > 95%"},
    ],
    "PHASE 2: OUTBOUND VAN ALLEN": [
        {"metric": "HeartRate",           "op": "<",  "threshold": 120,  "label": "HR < 120 bpm"},
        {"metric": "MeanArterialPressure","op": ">",  "threshold": 65,   "label": "MAP > 65 mmHg"},
    ],
    "PHASE 3: TRANS-LUNAR COAST": [
        {"metric": "HeartRate",           "op": "<",  "threshold": 90,   "label": "HR < 90 bpm"},
        {"metric": "MeanArterialPressure","op": ">",  "threshold": 65,   "label": "MAP > 65 mmHg"},
        {"metric": "BloodVolume",         "op": ">",  "threshold": 4800, "label": "BloodVol > 4800 mL"},
    ],
    "PHASE 4: LUNAR FLYBY": [
        {"metric": "HeartRate",           "op": "<",  "threshold": 110,  "label": "HR < 110 bpm"},
        {"metric": "MeanArterialPressure","op": ">",  "threshold": 65,   "label": "MAP > 65 mmHg"},
    ],
    "PHASE 5: TRANS-EARTH COAST": [
        {"metric": "HeartRate",           "op": "<",  "threshold": 95,   "label": "HR < 95 bpm"},
        {"metric": "MeanArterialPressure","op": ">",  "threshold": 60,   "label": "MAP > 60 mmHg"},
        {"metric": "BloodVolume",         "op": ">",  "threshold": 4700, "label": "BloodVol > 4700 mL"},
    ],
    "PHASE 6: INBOUND VAN ALLEN": [
        {"metric": "HeartRate",           "op": "<",  "threshold": 125,  "label": "HR < 125 bpm"},
        {"metric": "MeanArterialPressure","op": ">",  "threshold": 60,   "label": "MAP > 60 mmHg (deconditioned threshold)"},
    ],
    "PHASE 7: REENTRY": [
        {"metric": "HeartRate",           "op": "<",  "threshold": 140,  "label": "HR < 140 bpm"},
        {"metric": "MeanArterialPressure","op": ">",  "threshold": 55,   "label": "MAP > 55 mmHg"},
        {"metric": "OxygenSaturation",    "op": ">",  "threshold": 0.90, "label": "SpO2 > 90%"},
    ],
}


def run_phase_verification(df: "pd.DataFrame", phase_name: str) -> dict:
    """Evaluate pass/fail criteria on last 10% of phase data."""
    criteria = PHASE_VERIFICATION.get(phase_name, [])
    tail = df.tail(max(1, len(df) // 10))
    results = []
    for c in criteria:
        col = c["metric"]
        if col not in tail.columns:
            continue
        val = float(tail[col].mean())
        passed = (val < c["threshold"]) if c["op"] == "<" else (val > c["threshold"])
        results.append({
            "label":     c["label"],
            "value":     round(val, 2),
            "threshold": c["threshold"],
            "op":        c["op"],
            "passed":    passed,
        })
    overall = all(r["passed"] for r in results) if results else True
    return {"phase": phase_name, "passed": overall, "criteria": results}


# ---------------------------------------------------------
# Artemis II Mission Phases — actual Artemis II Apr 2026 timeline
# ---------------------------------------------------------
MISSION_PHASES = [
    {
        "file":       "mission_results/Phase1_LEO_results.csv",
        "name":       "PHASE 1: LEO/HEO",
        "duration_h": 24.0,
        "dose_rate":  5.555e-9,
        "points":     240,
    },
    {
        "file":       "mission_results/Phase2_VanAllenOut_results.csv",
        "name":       "PHASE 2: OUTBOUND VAN ALLEN",
        "duration_h": 1.0,
        "dose_rate":  1.666e-6,
        "points":     60,
    },
    {
        "file":       "mission_results/Phase3_TransLunar_results.csv",
        "name":       "PHASE 3: TRANS-LUNAR COAST",
        "duration_h": 72.0,
        "dose_rate":  1.666e-8,
        "points":     300,
    },
    {
        "file":       "mission_results/Phase4_LunarFlyby_results.csv",
        "name":       "PHASE 4: LUNAR FLYBY",
        "duration_h": 2.0,
        "dose_rate":  1.805e-8,
        "points":     120,
    },
    {
        "file":       "mission_results/Phase5_TransEarth_results.csv",
        "name":       "PHASE 5: TRANS-EARTH COAST",
        "duration_h": 72.0,
        "dose_rate":  1.666e-8,
        "points":     300,
    },
    {
        "file":       "mission_results/Phase6_VanAllenIn_results.csv",
        "name":       "PHASE 6: INBOUND VAN ALLEN",
        "duration_h": 1.0,
        "dose_rate":  1.666e-6,
        "points":     60,
    },
    {
        "file":       "mission_results/Phase7_Reentry_results.csv",
        "name":       "PHASE 7: REENTRY",
        "duration_h": 1.0,
        "dose_rate":  1.388e-7,
        "points":     60,
    }
]

TOTAL_MISSION_HOURS = sum(p["duration_h"] for p in MISSION_PHASES)  # ~226 h


@app.websocket("/ws/data")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    try:
        config_msg = await websocket.receive_text()
        config = json.loads(config_msg)
        mode         = config.get("mode",          "replay")
        mission_type = config.get("mission_type",  "baseline")
        use_mc       = config.get("monte_carlo",   False)
        # speed_factor: 1.0 = 200ms/row, 10.0 = 20ms/row, 50.0 = 4ms/row
        speed_factor = float(config.get("speed_factor", DEFAULT_SPEED))
        # Compute ms per row from the speed factor
        ms_per_row   = BASE_INTERVAL_MS / speed_factor
        sleep_s      = ms_per_row / 1000.0
        print(f"[BRIDGE] Playback: {speed_factor}x → {ms_per_row:.0f}ms/row")
        
        if mode == "live":
            await websocket.send_text(json.dumps({"type": "STATUS", "message": "ENGINE_RUNNING"}))
            current_dir = os.path.dirname(os.path.abspath(__file__))
            biogears_script = os.path.join(current_dir, "run_biogears_simulation.sh")
            proc = await asyncio.create_subprocess_exec(
                "bash", biogears_script, mission_type,
                stdout=sys.stdout,
                stderr=sys.stderr
            )
            active_processes.append(proc)
            await proc.wait()
            if proc in active_processes:
                active_processes.remove(proc)
        
        await websocket.send_text(json.dumps({"type": "STATUS", "message": "CALCULATING_TWIN"}))
        current_dir = os.path.dirname(os.path.abspath(__file__))
        
        # Send mission metadata so the frontend knows total scope
        total_points = sum(p["points"] for p in MISSION_PHASES)
        await websocket.send_text(json.dumps({
            "type": "MISSION_META",
            "payload": {
                "total_phases":        len(MISSION_PHASES),
                "total_mission_hours": TOTAL_MISSION_HOURS,
                "total_points":        total_points,
                "phases": [
                    {"name": p["name"], "duration_h": p["duration_h"], "points": p["points"]}
                    for p in MISSION_PHASES
                ]
            }
        }))

        # Get pre-flight strategic decisions
        shield_select = config.get("shielding_active", False)
        meds_select   = config.get("meds_active",      False)
        
        cumulative_time     = 0.0       # hours into mission
        cumulative_dose_bsl = 0.0       # cumulative Sv absorbed (baseline)
        cumulative_dose_mit = 0.0       # cumulative Sv absorbed (mitigated)
        nutr_balance_offset = 0.0       # carry caloric balance across phases
        nutr_hydration_offset = 1500.0  # carry hydration across phases (start at 1500 mL)

        for phase_idx, phase in enumerate(MISSION_PHASES):
            data_file = os.path.join(current_dir, phase["file"])
            if not os.path.exists(data_file):
                print(f"[BRIDGE] Missing {data_file}, skipping phase.")
                continue
            
            print(f"\n[BRIDGE] ===== {phase['name']} ({phase['duration_h']}h) =====")
            
            # 1. Load raw BioGears output
            cv_df_raw = twin.load_biogears_data(data_file)
            
            # 2. Interpolate to target point count
            cv_df_interp = twin.interpolate_phase_data(cv_df_raw, target_points=phase["points"])
            
            # 3. RUN BASELINE TRACK (No interventions)
            cv_df_bsl = twin.apply_phase_physiology(cv_df_interp.copy(), phase["name"], meds_active=False)
            cv_df_bsl = twin.simulate_radiation_event(cv_df_bsl, dose_rate=phase["dose_rate"], shielding_active=False)
            cv_df_bsl["Absorbed_Dose"] = cv_df_bsl["Absorbed_Dose"] + cumulative_dose_bsl
            cv_df_bsl = twin.process_signals(cv_df_bsl)
            cv_df_bsl = twin.monitor_risks(cv_df_bsl)
            
            # 4. RUN MITIGATED TRACK (Using selected strategies)
            cv_df_mit = twin.apply_phase_physiology(cv_df_interp.copy(), phase["name"], meds_active=meds_select)
            cv_df_mit = twin.simulate_radiation_event(cv_df_mit, dose_rate=phase["dose_rate"], shielding_active=shield_select)
            cv_df_mit["Absorbed_Dose"] = cv_df_mit["Absorbed_Dose"] + cumulative_dose_mit
            cv_df_mit = twin.process_signals(cv_df_mit)
            cv_df_mit = twin.monitor_risks(cv_df_mit)

            # 4b. Monte Carlo uncertainty bands — direct perturbation of HR_filtered/MAP_filtered.
            # The legacy run_monte_carlo() adds noise to HeartRate but process_signals() reads
            # HR_twin, so for low-dose phases (e.g. Phase 1) the bands collapse to zero width.
            # This version perturbs the already-filtered output directly.
            if use_mc and "HR_filtered" in cv_df_mit.columns and "MAP_filtered" in cv_df_mit.columns:
                _rng   = np.random.default_rng()
                _hr    = cv_df_mit["HR_filtered"].values
                _mp    = cv_df_mit["MAP_filtered"].values
                _n_pts = len(_hr)
                _N     = 200  # virtual patients
                _hr_rest  = np.percentile(_hr, 10)
                _map_rest = np.percentile(_mp, 10)
                _hr_s  = np.array([
                    _hr_rest + (_hr - _hr_rest) * _rng.normal(1.0, 0.15)
                    + _rng.normal(0, 1.5, _n_pts)
                    for _ in range(_N)
                ])
                _map_s = np.array([
                    _map_rest + (_mp - _map_rest) * _rng.normal(1.0, 0.15)
                    + _rng.normal(0, 1.0, _n_pts)
                    for _ in range(_N)
                ])
                mc_bands = {
                    "HR_upper":  np.percentile(_hr_s,  95, axis=0),
                    "HR_lower":  np.percentile(_hr_s,   5, axis=0),
                    "MAP_upper": np.percentile(_map_s, 95, axis=0),
                    "MAP_lower": np.percentile(_map_s,  5, axis=0),
                }
            else:
                mc_bands = None

            # 5. Combine and align
            # We use 'mit' as the primary data and append 'bsl' columns for comparison
            cv_df = cv_df_mit.copy()
            cv_df["HR_baseline"]   = cv_df_bsl["HR_filtered"]
            cv_df["MAP_baseline"]  = cv_df_bsl["MAP_filtered"]
            cv_df["Dose_baseline"] = cv_df_bsl["Absorbed_Dose"]
            
            # Update cumulative trackers for next phase
            cumulative_dose_bsl = cv_df_bsl["Absorbed_Dose"].iloc[-1]
            cumulative_dose_mit = cv_df_mit["Absorbed_Dose"].iloc[-1]

            # 5b. Attach MC bands to cv_df
            if mc_bands:
                for col, arr in mc_bands.items():
                    cv_df[col] = arr

            # 5. Remap Time axis to mission hours
            #    BioGears time is in seconds (0-300s). We remap to actual phase hours.
            phase_duration_s = phase["duration_h"] * 3600.0
            n_pts            = len(cv_df)
            mission_time_h   = np.linspace(
                cumulative_time,
                cumulative_time + phase["duration_h"],
                n_pts
            )
            cv_df["Mission_Time_h"] = mission_time_h

            # 5c. Nutrition overlay (carry balance + hydration forward across phases)
            nutr = compute_nutrition_series(
                cv_df, phase["name"], cumulative_time, phase["duration_h"],
                caloric_balance_offset=nutr_balance_offset,
                hydration_offset=nutr_hydration_offset,
            )
            for col in nutr.columns:
                cv_df[col] = nutr[col].values
            nutr_balance_offset   = float(nutr["Caloric_Balance"].iloc[-1])
            nutr_hydration_offset = float(nutr["Hydration_mL"].iloc[-1])

            cumulative_time += phase["duration_h"]

            # 6. Build records list
            ui_cols = ["Time", "Mission_Time_h", "HeartRate", "MAP", "Systolic", "Diastolic",
                       "BloodVolume", "CardiacOutput", "HR_filtered", "MAP_filtered",
                       "Resp_filtered", "SpO2_filtered", "Absorbed_Dose", "Risk_Level",
                       "Time_To_Critical_HR", "HR_upper", "HR_lower", "MAP_upper", "MAP_lower",
                       "Norepinephrine",
                       "Caloric_Expenditure", "Caloric_Intake", "Caloric_Balance",
                       "Hydration_mL", "Hydration_Status"]
            available_cols = [c for c in ui_cols if c in cv_df.columns]
            records = cv_df[available_cols].to_dict(orient="records")

            for r in records:
                r["Mission_Phase"]    = phase["name"]
                r["Phase_Index"]      = phase_idx
                r["Phase_Duration_h"] = phase["duration_h"]

            # Run phase verification before streaming
            verification = run_phase_verification(cv_df, phase["name"])

            # Emit PHASE_START with events + verification criteria
            phase_events = PHASE_EVENTS.get(phase["name"], [])
            await websocket.send_text(json.dumps({
                "type":         "PHASE_START",
                "phase":        phase["name"],
                "duration_h":   phase["duration_h"],
                "total_pts":    len(cv_df),
                "events":       phase_events,
                "verification": verification,
            }))

            await asyncio.sleep(PHASE_PAUSE_S)

            total_pts = len(records)
            eta_s     = total_pts * sleep_s
            print(f"[BRIDGE] Streaming {total_pts} pts | {ms_per_row:.0f}ms/row | ETA: {eta_s:.1f}s | phase: {phase['name']}")

            # Build a lookup: at which record index should each event fire?
            event_triggers: dict[int, list] = {}
            for ev in phase_events:
                idx = min(int(ev["time_frac"] * total_pts), total_pts - 1)
                event_triggers.setdefault(idx, []).append(ev)

            chunk_size = 10
            for i in range(0, total_pts, chunk_size):
                chunk = records[i:i + chunk_size]

                # Fire any events that fall within this chunk
                for j in range(i, min(i + chunk_size, total_pts)):
                    for ev in event_triggers.get(j, []):
                        try:
                            await websocket.send_text(json.dumps({
                                "type":        "EVENT",
                                "phase":       phase["name"],
                                "label":       ev["label"],
                                "category":    ev["category"],
                                "detail":      ev["detail"],
                                "time_frac":   ev["time_frac"],
                                "mission_time_h": records[j].get("Mission_Time_h", 0),
                            }))
                        except Exception:
                            pass

                try:
                    await websocket.send_text(json.dumps({
                        "type":    "DATA_BATCH",
                        "payload": [sanitize_for_json(r) for r in chunk]
                    }))
                except Exception:
                    break

                await asyncio.sleep(sleep_s * len(chunk))

            # Emit verification result at end of phase
            await websocket.send_text(json.dumps({
                "type":         "PHASE_VERIFICATION",
                "phase":        phase["name"],
                "verification": verification,
            }))
            status_str = "PASS ✓" if verification["passed"] else "FAIL ✗"
            print(f"[BRIDGE] Verification {phase['name']}: {status_str}")

        print("[BRIDGE] Full mission stream complete.")
        await websocket.send_text(json.dumps({"type": "STATUS", "message": "MISSION_COMPLETE"}))
        while True:
            await asyncio.sleep(5)
            await websocket.send_text(json.dumps({"type": "KEEPALIVE"}))

    except WebSocketDisconnect:
        print("[BRIDGE] Client disconnected")
    except Exception as e:
        import traceback
        print(f"[ERROR] {e}")
        traceback.print_exc()
        try:
            await websocket.close()
        except:
            pass


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

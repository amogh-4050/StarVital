import asyncio
import json
import os
import sys
import numpy as np
import pandas as pd
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# Add current directory to path so we can import cv_digital_twin
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import cv_digital_twin as twin
from nutrition_model import compute_nutrition_series
import mission_sync

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {"status": "ok"}


# ---------------------------------------------------------
# Animation Phase Sync — receives elapsed time from artemis2-ui starvital-sync.js
# ---------------------------------------------------------
_current_phase_state: dict = {}


class SyncPhaseRequest(BaseModel):
    elapsed_seconds: float


@app.post("/api/sync-phase")
async def sync_phase(body: SyncPhaseRequest):
    global _current_phase_state
    phase = mission_sync.get_phase_from_elapsed(body.elapsed_seconds)
    _current_phase_state = {
        "elapsed_seconds": body.elapsed_seconds,
        "phase": phase,
    }
    return {"status": "ok", "phase": phase}


@app.get("/api/current-phase")
async def current_phase():
    return _current_phase_state or {"status": "no_sync_received"}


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
# Updated to match kvsankar/moon-mission Artemis II data — was: 7 phases
# Events and time_frac values derived from config.json5 event timestamps converted to
# seconds-from-launch, then normalised within each phase window.
# Launch T+0 = 2026-04-01T22:35:12Z
PHASE_EVENTS = {
    "PHASE 1: LAUNCH & EARTH ORBIT": [
        # phase window: 0s – 90840s
        {"label": "Launch — SLS from LC-39B",       "time_frac": 0.000, "category": "action",       "detail": "SLS launches Artemis II from Kennedy Space Center LC-39B"},
        {"label": "Solar Arrays Deploy",             "time_frac": 0.013, "category": "action",       "detail": "Orion deploys solar arrays in Earth orbit (T+1200s)"},
        {"label": "Perigee Raise Burn",              "time_frac": 0.033, "category": "action",       "detail": "ICPS raises perigee targeting 2223×185 km orbit (T+2990s)"},
        {"label": "Apogee Raise Burn",               "time_frac": 0.071, "category": "action",       "detail": "ICPS stretches orbit to 70,377 km apogee (T+6477s)"},
        {"label": "ICPS Separation",                 "time_frac": 0.135, "category": "action",       "detail": "Orion separates from ICPS — free-flight ephemeris begins (T+12258s)"},
        {"label": "AcuteStress: Fluid Shift",        "time_frac": 0.136, "category": "insult",       "detail": "Cephalad fluid redistribution — orthostatic intolerance onset"},
        {"label": "NE Infusion 0.025 mL/min",        "time_frac": 0.140, "category": "intervention", "detail": "Prophylactic NE to maintain MAP against fluid shift (protected only)"},
        {"label": "CubeSats Deploy",                 "time_frac": 0.201, "category": "action",       "detail": "International CubeSats released at 1-min intervals (T+18240s)"},
        {"label": "Perigee Raise 2",                 "time_frac": 0.512, "category": "action",       "detail": "Final Earth-orbit shaping burn before TLI (T+46500s)"},
        {"label": "TLI Burn Start",                  "time_frac": 0.999, "category": "action",       "detail": "Trans-lunar injection burn begins — 388 m/s delta-v (T+90840s)"},
    ],
    "PHASE 2: OUTBOUND TRANSLUNAR COAST": [
        # phase window: 90840s – 371012s (duration 280172s)
        # time_frac = (event_s - 90840) / 280172
        {"label": "TLI Complete",                    "time_frac": 0.001, "category": "action",       "detail": "Delta-v ~388 m/s — Orion on free-return trajectory (T+91140s)"},
        {"label": "Earth Shadow Entry",              "time_frac": 0.004, "category": "insult",       "detail": "Orion enters Earth shadow post-TLI (T+92100s)"},
        {"label": "Earth Shadow Exit",               "time_frac": 0.019, "category": "action",       "detail": "Orion exits Earth shadow (T+96060s)"},
        {"label": "Radiation: GCR — Deep Space",    "time_frac": 0.020, "category": "insult",       "detail": "Galactic Cosmic Radiation — deep space ambient ~0.72 mGy/day"},
        {"label": "AcuteStress: Deconditioning",     "time_frac": 0.021, "category": "insult",       "detail": "Progressive cardiovascular deconditioning; fluid shift ongoing"},
        {"label": "OTC-1 (Cancelled)",               "time_frac": 0.294, "category": "action",       "detail": "Outbound correction burn #1 cancelled (T+173280s)"},
        {"label": "OTC-2 (Cancelled)",               "time_frac": 0.616, "category": "action",       "detail": "Outbound correction burn #2 cancelled (T+263280s)"},
        {"label": "OTC-3 Burn",                      "time_frac": 0.967, "category": "action",       "detail": "18s correction burn, Δv ~3 m/s (T+361685s)"},
        {"label": "Lunar SOI Entry",                 "time_frac": 1.000, "category": "action",       "detail": "Orion enters lunar sphere of influence — 62,800 km from Moon (T+371012s)"},
    ],
    "PHASE 3: LUNAR FLYBY": [
        # phase window: 371012s – 496080s (duration 125068s)
        # time_frac = (event_s - 371012) / 125068
        {"label": "Radiation: GCR + Lunar Proximity","time_frac": 0.010, "category": "insult",       "detail": "GCR in deep space; partial lunar shielding near closest approach"},
        {"label": "Earthset Behind Lunar Limb",      "time_frac": 0.490, "category": "action",       "detail": "Earth sets behind lunar limb from Orion's perspective (Apr-06 22:41 UTC)"},
        {"label": "Lunar Closest Approach",          "time_frac": 0.500, "category": "insult",       "detail": "~8,282 km from Moon — physiological alertness peak (Apr-06 23:01 UTC)"},
        {"label": "Maximum Earth Distance",          "time_frac": 0.502, "category": "action",       "detail": "413,146 km from Earth — farthest humans have ever been (Apr-06 23:05 UTC)"},
        {"label": "Earthrise",                       "time_frac": 0.510, "category": "action",       "detail": "Earth rises over the lunar horizon (Apr-06 23:22 UTC)"},
        {"label": "Solar Eclipse Entry",             "time_frac": 0.545, "category": "insult",       "detail": "Orion enters solar eclipse (Apr-07 00:34 UTC)"},
        {"label": "Solar Eclipse Exit",              "time_frac": 0.571, "category": "action",       "detail": "Orion exits solar eclipse (Apr-07 01:28 UTC)"},
        {"label": "Lunar SOI Exit",                  "time_frac": 1.000, "category": "action",       "detail": "Orion exits lunar sphere of influence — return coast begins (Apr-07 16:23 UTC)"},
    ],
    "PHASE 4: RETURN COAST": [
        # phase window: 496080s – 781080s (duration 285000s)
        # time_frac = (event_s - 496080) / 285000
        {"label": "Radiation: GCR Return Leg",       "time_frac": 0.010, "category": "insult",       "detail": "Return GCR; cumulative crew fatigue — mission days 5–9"},
        {"label": "AcuteStress: Fatigue + Decon",    "time_frac": 0.011, "category": "insult",       "detail": "Heavier deconditioning than outbound — cardiac output reduced"},
        {"label": "RTC-1 Burn",                      "time_frac": 0.097, "category": "action",       "detail": "15s return correction, Δv ~0.49 m/s (Apr-08 00:03 UTC)"},
        {"label": "Manual Demo (Cancelled)",         "time_frac": 0.436, "category": "action",       "detail": "Manual piloting demonstration cancelled (Apr-09 02:55 UTC)"},
        {"label": "RTC-2 Burn",                      "time_frac": 0.726, "category": "action",       "detail": "9s return correction, Δv ~1.62 m/s (Apr-10 01:53 UTC)"},
        {"label": "RTC-3 Burn",                      "time_frac": 0.928, "category": "action",       "detail": "Final return correction before entry preparations (Apr-10 17:53 UTC)"},
        {"label": "Van Allen Inbound + Suit-up",     "time_frac": 0.960, "category": "insult",       "detail": "Inbound Van Allen transit + pre-reentry stress — deconditioned crew"},
        {"label": "NE Infusion 0.218 mL/min",        "time_frac": 0.965, "category": "intervention", "detail": "Higher NE rate needed — CV deconditioning requires more vasopressor support"},
    ],
    "PHASE 5: ENTRY & RECOVERY": [
        # phase window: 781080s – 784020s (duration 2940s)
        # time_frac = (event_s - 781080) / 2940
        {"label": "CSM Separation",                  "time_frac": 0.000, "category": "action",       "detail": "Crew and service module separate (Apr-10 23:33 UTC)"},
        {"label": "CM Raise Burn",                   "time_frac": 0.061, "category": "action",       "detail": "Crew module raise burn before atmospheric entry (Apr-10 23:36 UTC)"},
        {"label": "AcuteStress: Pre-entry (0.7)",    "time_frac": 0.062, "category": "insult",       "detail": "Pre-entry psychological stress — plasma blackout and 4g deceleration imminent"},
        {"label": "NE Infusion 0.311 mL/min",        "time_frac": 0.063, "category": "intervention", "detail": "Peak NE bolus for reentry g-force cardiovascular protection (protected only)"},
        {"label": "Entry Interface @ 122 km",        "time_frac": 0.408, "category": "insult",       "detail": "4g sustained deceleration — plasma blackout begins (Apr-10 23:53 UTC)"},
        {"label": "Drogue Deploy @ 6.7 km",          "time_frac": 0.694, "category": "action",       "detail": "Sharp deceleration shock from drogue chutes (Apr-11 00:03 UTC)"},
        {"label": "Main Chutes @ 1.8 km",            "time_frac": 0.735, "category": "action",       "detail": "Main parachutes deploy (Apr-11 00:04 UTC)"},
        {"label": "Pacific Splashdown",              "time_frac": 0.867, "category": "action",       "detail": "Splashdown ~50 mi west of San Diego — stress clears (Apr-11 00:07 UTC)"},
        {"label": "Final Power Down",                "time_frac": 1.000, "category": "action",       "detail": "Orion powers down — Artemis II mission complete (Apr-11 00:22 UTC)"},
    ],
}

# ---------------------------------------------------------
# Phase Verification Criteria
# Evaluated on the last 10% of each phase's CSV data
# pass if all criteria met, fail otherwise
# ---------------------------------------------------------
# Updated to match kvsankar/moon-mission Artemis II data — was: 7 phases (LEO/HEO through REENTRY)
PHASE_VERIFICATION = {
    "PHASE 1: LAUNCH & EARTH ORBIT": [
        {"metric": "HeartRate",           "op": "<",  "threshold": 100,  "label": "HR < 100 bpm"},
        {"metric": "MeanArterialPressure","op": ">",  "threshold": 70,   "label": "MAP > 70 mmHg"},
        {"metric": "OxygenSaturation",    "op": ">",  "threshold": 0.95, "label": "SpO2 > 95%"},
    ],
    "PHASE 2: OUTBOUND TRANSLUNAR COAST": [
        {"metric": "HeartRate",           "op": "<",  "threshold": 90,   "label": "HR < 90 bpm"},
        {"metric": "MeanArterialPressure","op": ">",  "threshold": 65,   "label": "MAP > 65 mmHg"},
        {"metric": "BloodVolume",         "op": ">",  "threshold": 4800, "label": "BloodVol > 4800 mL"},
    ],
    "PHASE 3: LUNAR FLYBY": [
        {"metric": "HeartRate",           "op": "<",  "threshold": 110,  "label": "HR < 110 bpm"},
        {"metric": "MeanArterialPressure","op": ">",  "threshold": 65,   "label": "MAP > 65 mmHg"},
    ],
    "PHASE 4: RETURN COAST": [
        {"metric": "HeartRate",           "op": "<",  "threshold": 95,   "label": "HR < 95 bpm"},
        {"metric": "MeanArterialPressure","op": ">",  "threshold": 60,   "label": "MAP > 60 mmHg"},
        {"metric": "BloodVolume",         "op": ">",  "threshold": 4700, "label": "BloodVol > 4700 mL"},
    ],
    "PHASE 5: ENTRY & RECOVERY": [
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
# Updated to match kvsankar/moon-mission Artemis II data — was: 7 phases (LEO/HEO, Van Allen ×2, etc.)
# Durations derived from config.json5 event timestamps; Van Allen transits absorbed into adjacent phases.
# ---------------------------------------------------------
MISSION_PHASES = [
    {
        "file":       "mission_results/Phase1_LEO_results.csv",
        "name":       "PHASE 1: LAUNCH & EARTH ORBIT",
        "duration_h": 25.23,   # 90840s / 3600 — was: 24.0h (LEO/HEO only, separate Van Allen phase)
        "dose_rate":  5.787e-8,
        "points":     240,
    },
    {
        "file":       "mission_results/Phase3_TransLunar_results.csv",
        "name":       "PHASE 2: OUTBOUND TRANSLUNAR COAST",
        "duration_h": 77.83,   # 280172s / 3600 — was: 72.0h (TRANS-LUNAR COAST, excl. Van Allen)
        "dose_rate":  2.0e-7,
        "points":     300,
    },
    {
        "file":       "mission_results/Phase4_LunarFlyby_results.csv",
        "name":       "PHASE 3: LUNAR FLYBY",
        "duration_h": 34.74,   # 125068s / 3600 — was: 2.0h (just closest-approach window)
        "dose_rate":  1.736e-7,
        "points":     300,
    },
    {
        "file":       "mission_results/Phase5_TransEarth_results.csv",
        "name":       "PHASE 4: RETURN COAST",
        "duration_h": 79.17,   # 285000s / 3600 — was: 72.0h (TRANS-EARTH COAST, excl. Van Allen)
        "dose_rate":  2.0e-7,
        "points":     300,
    },
    {
        "file":       "mission_results/Phase7_Reentry_results.csv",
        "name":       "PHASE 5: ENTRY & RECOVERY",
        "duration_h": 0.82,    # 2940s / 3600 — was: 1.0h (REENTRY)
        "dose_rate":  1.389e-8,
        "points":     60,
    },
]

TOTAL_MISSION_HOURS = sum(p["duration_h"] for p in MISSION_PHASES)  # ~217.78h — was: ~226h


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

            # Pull live multipliers from artemis2-ui animation sync; fall back to phase defaults
            _sync = _current_phase_state.get("phase") or {}
            rad_multiplier = float(_sync.get("radiation_multiplier", 1.0))
            g_multiplier   = float(_sync.get("g_force_multiplier",   1.0))
            effective_dose_rate = phase["dose_rate"] * rad_multiplier
            print(f"\n[BRIDGE] ===== {phase['name']} ({phase['duration_h']}h) | rad×{rad_multiplier} g×{g_multiplier} =====")

            # 1. Load raw BioGears output
            cv_df_raw = twin.load_biogears_data(data_file)

            # 2. Interpolate to target point count
            cv_df_interp = twin.interpolate_phase_data(cv_df_raw, target_points=phase["points"])

            # 3. RUN BASELINE TRACK (No interventions)
            cv_df_bsl = twin.apply_phase_physiology(cv_df_interp.copy(), phase["name"], meds_active=False, g_force_multiplier=g_multiplier)
            cv_df_bsl = twin.simulate_radiation_event(cv_df_bsl, dose_rate=effective_dose_rate, shielding_active=False)
            cv_df_bsl["Absorbed_Dose"] = cv_df_bsl["Absorbed_Dose"] + cumulative_dose_bsl
            cv_df_bsl = twin.process_signals(cv_df_bsl)
            cv_df_bsl = twin.monitor_risks(cv_df_bsl)

            # 4. RUN MITIGATED TRACK (Using selected strategies)
            cv_df_mit = twin.apply_phase_physiology(cv_df_interp.copy(), phase["name"], meds_active=meds_select, g_force_multiplier=g_multiplier)
            cv_df_mit = twin.simulate_radiation_event(cv_df_mit, dose_rate=effective_dose_rate, shielding_active=shield_select)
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

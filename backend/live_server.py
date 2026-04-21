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
# Artemis II Mission Phases
# Durations based on actual mission timeline (Wikipedia / NASA)
# Radiation dose rates from NASA HERA instrument + MSL RAD proxy data
# ---------------------------------------------------------
#
# Actual Artemis II timeline (April 1–11, 2026):
#   Phase 1  LEO/HEO        : ~24 h   (launch + systems checkout)
#   Phase 2  Outbound VAB   : ~1 h    (rapid transit through radiation belts)
#   Phase 3  Trans-Lunar    : ~96 h   (4-day coast to Moon)
#   Phase 4  Lunar Flyby    : ~7 h    (closest approach + maneuvers)
#   Phase 5  Trans-Earth    : ~96 h   (4-day return coast)
#   Phase 6  Inbound VAB    : ~1 h    (rapid inbound belt transit)
#   Phase 7  Re-entry       : ~1 h    (de-orbit burn + reentry + splashdown)
#
# Total: ~226 hours  (9 days 2 hours, matches ~10-day mission)
#
MISSION_PHASES = [
    {
        "file":       "mission_results/file_1_leo_heo_results.csv",
        "name":       "PHASE 1: LEO/HEO",
        "duration_h": 24.0,
        "dose_rate":  twin.PHASE_DOSE_RATES_SV_PER_S["PHASE 1: LEO/HEO"],
        "points":     240,   # data points to interpolate to for this phase
    },
    {
        "file":       "mission_results/file_2_van_allen_transit_results.csv",
        "name":       "PHASE 2: OUTBOUND VAN ALLEN",
        "duration_h": 1.0,
        "dose_rate":  twin.PHASE_DOSE_RATES_SV_PER_S["PHASE 2: OUTBOUND VAN ALLEN"],
        "points":     60,
    },
    {
        "file":       "mission_results/file_3_lunar_transit_results.csv",
        "name":       "PHASE 3: TRANS-LUNAR COAST",
        "duration_h": 96.0,
        "dose_rate":  twin.PHASE_DOSE_RATES_SV_PER_S["PHASE 3: TRANS-LUNAR COAST"],
        "points":     300,
    },
    {
        "file":       "mission_results/file_4_lunar_flyby_results.csv",
        "name":       "PHASE 4: LUNAR FLYBY",
        "duration_h": 7.0,
        "dose_rate":  twin.PHASE_DOSE_RATES_SV_PER_S["PHASE 4: LUNAR FLYBY"],
        "points":     80,
    },
    {
        "file":       "mission_results/file_5_return_transit_results.csv",
        "name":       "PHASE 5: TRANS-EARTH COAST",
        "duration_h": 96.0,
        "dose_rate":  twin.PHASE_DOSE_RATES_SV_PER_S["PHASE 5: TRANS-EARTH COAST"],
        "points":     300,
    },
    {
        # NOTE: file_6 does not yet exist from BioGears. Re-use file_2 as proxy
        # until BioGears is re-run with corrected scenario XMLs.
        "file":       "mission_results/file_2_van_allen_transit_results.csv",
        "name":       "PHASE 6: INBOUND VAN ALLEN",
        "duration_h": 1.0,
        "dose_rate":  twin.PHASE_DOSE_RATES_SV_PER_S["PHASE 6: INBOUND VAN ALLEN"],
        "points":     60,
    },
    {
        # NOTE: file_7 does not yet exist from BioGears. Re-use file_1 as proxy
        # until BioGears is re-run with corrected scenario XMLs.
        "file":       "mission_results/file_1_leo_heo_results.csv",
        "name":       "PHASE 7: RE-ENTRY",
        "duration_h": 1.0,
        "dose_rate":  twin.PHASE_DOSE_RATES_SV_PER_S["PHASE 7: RE-ENTRY"],
        "points":     80,
    },
]

TOTAL_MISSION_HOURS = sum(p["duration_h"] for p in MISSION_PHASES)  # ~226 h


@app.websocket("/ws/data")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    try:
        config_msg = await websocket.receive_text()
        config = json.loads(config_msg)
        mode         = config.get("mode",          "replay")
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
                "bash", biogears_script,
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

            # 5. Combine and align
            # We use 'mit' as the primary data and append 'bsl' columns for comparison
            cv_df = cv_df_mit.copy()
            cv_df["HR_baseline"]   = cv_df_bsl["HR_filtered"]
            cv_df["MAP_baseline"]  = cv_df_bsl["MAP_filtered"]
            cv_df["Dose_baseline"] = cv_df_bsl["Absorbed_Dose"]
            
            # Update cumulative trackers for next phase
            cumulative_dose_bsl = cv_df_bsl["Absorbed_Dose"].iloc[-1]
            cumulative_dose_mit = cv_df_mit["Absorbed_Dose"].iloc[-1]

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
            cumulative_time += phase["duration_h"]

            # 6. Build records list
            ui_cols = ["Time", "Mission_Time_h", "HeartRate", "MAP", "Systolic", "Diastolic",
                       "BloodVolume", "CardiacOutput", "HR_filtered", "MAP_filtered",
                       "Resp_filtered", "SpO2_filtered", "Absorbed_Dose", "Risk_Level",
                       "Time_To_Critical_HR", "HR_upper", "HR_lower", "MAP_upper", "MAP_lower"]
            available_cols = [c for c in ui_cols if c in cv_df.columns]
            records = cv_df[available_cols].to_dict(orient="records")

            # 7. Signaling and Streaming
            await websocket.send_text(json.dumps({
                "type": "PHASE_START", 
                "phase": phase["name"], 
                "duration_h": phase["duration_h"],
                "total_pts": len(cv_df)
            }))
            
            for r in records:
                r["Mission_Phase"]    = phase["name"]
                r["Phase_Index"]      = phase_idx
                r["Phase_Duration_h"] = phase["duration_h"]

            # 7. Phase pause (let splash screen show for PHASE_PAUSE_S)
            #    We send PHASE_START first, wait, then begin streaming
            await asyncio.sleep(PHASE_PAUSE_S)

            total_pts = len(records)
            eta_s     = total_pts * sleep_s
            print(f"[BRIDGE] Streaming {total_pts} pts | {ms_per_row:.0f}ms/row | ETA: {eta_s:.1f}s | phase: {phase['name']}")

            # Performance Optimization: BATCH EMISSION
            # Instead of sending points 1-by-1, we send small chunks to reduce UI re-renders.
            chunk_size = 10
            records = cv_df.to_dict(orient="records")
            
            for i in range(0, len(records), chunk_size):
                chunk = records[i:i + chunk_size]
                
                # Check for socket health
                try:
                    await websocket.send_text(json.dumps({
                        "type": "DATA_BATCH", 
                        "payload": [sanitize_for_json(r) for r in chunk]
                    }))
                except Exception:
                    break
                
                # Sleep proportional to chunk size to maintain sim speed
                await asyncio.sleep(sleep_s * len(chunk))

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

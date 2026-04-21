import asyncio
import json
import os
import sys
import signal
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
    hr_results = []
    map_results = []
    resp_results = []
    spo2_results = []
    for i in range(iterations):
        hr_sens = 0.05 * np.random.uniform(0.8, 1.2)
        map_sens = 0.03 * np.random.uniform(0.8, 1.2)
        resp_sens = 0.08 * np.random.uniform(0.8, 1.2)
        spo2_sens = -0.01 * np.random.uniform(0.8, 1.2)
        
        temp_df = cv_df.copy()
        temp_df = twin.simulate_radiation_event(temp_df, dose_rate=dose_rate)
        temp_df["HR_twin"] = temp_df["HeartRate"] * (1.0 + (temp_df["Absorbed_Dose"] * hr_sens))
        temp_df["MAP_twin"] = temp_df["MAP"] * (1.0 + (temp_df["Absorbed_Dose"] * map_sens))
        temp_df["Resp_twin"] = temp_df["RespirationRate"] * (1.0 + (temp_df["Absorbed_Dose"] * resp_sens))
        temp_df["SpO2_twin"] = temp_df["OxygenSaturation"] + (temp_df["Absorbed_Dose"] * spo2_sens)
        
        hr_results.append(temp_df["HR_twin"].values)
        map_results.append(temp_df["MAP_twin"].values)
        resp_results.append(temp_df["Resp_twin"].values)
        spo2_results.append(temp_df["SpO2_twin"].values)
        
    hr_stack = np.vstack(hr_results)
    map_stack = np.vstack(map_results)
    resp_stack = np.vstack(resp_results)
    spo2_stack = np.vstack(spo2_results)
    
    return {
        "HR_mean": np.mean(hr_stack, axis=0),
        "MAP_mean": np.mean(map_stack, axis=0),
        "Resp_mean": np.mean(resp_stack, axis=0),
        "SpO2_mean": np.mean(spo2_stack, axis=0)
    }

@app.websocket("/ws/data")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    try:
        config_msg = await websocket.receive_text()
        config = json.loads(config_msg)
        mode = config.get("mode", "replay")
        dose_rate = config.get("dose_rate", 0.05)
        use_mc = config.get("monte_carlo", False)
        
        if mode == "live":
            await websocket.send_text(json.dumps({"type": "STATUS", "message": "ENGINE_RUNNING"}))
            current_dir = os.path.dirname(os.path.abspath(__file__))
            biogears_script = os.path.join(current_dir, "run_biogears_simulation.sh")
            # Pipe output to parent stdout so user can see it in terminal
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
        
        MISSION_PHASES = [
                {"file": "mission_results/file_1_leo_heo_results.csv", "name": "PHASE 1: LEO/HEO", "dose_rate": 2.777e-10}, # ~1 µSv/hr
                {"file": "mission_results/file_2_van_allen_transit_results.csv", "name": "PHASE 2: VAN ALLEN TRANSIT", "dose_rate": 0.000138888}, # ~500 mSv/hr (Inner Belt Peak)
                {"file": "mission_results/file_3_lunar_transit_results.csv", "name": "PHASE 3: LUNAR TRANSIT", "dose_rate": 2.777e-10}, # ~1 µSv/hr (Deep Space)
                {"file": "mission_results/file_4_lunar_flyby_results.csv", "name": "PHASE 4: LUNAR FLYBY", "dose_rate": 2.777e-10}, # ~1 µSv/hr
                {"file": "mission_results/file_5_return_transit_results.csv", "name": "PHASE 5: RETURN TRANSIT", "dose_rate": 2.777e-10}, # ~1 µSv/hr
            ]

        
        shield_active = False
        med_effect = 0.0
        cumulative_time = 0.0
        cumulative_dose = 0.0
        
        for phase in phases:
            data_file = os.path.join(current_dir, phase["file"])
            if not os.path.exists(data_file):
                print(f"[BRIDGE] Missing {data_file}, skipping phase.")
                continue
                
            cv_df = twin.load_biogears_data(data_file)
            current_dose_rate = phase["dose_rate"]
            
            if use_mc:
                mc_stats = run_monte_carlo(cv_df, current_dose_rate)
                mc_df = cv_df.copy()
                mc_df["HR_filtered"] = mc_stats["HR_mean"]
                mc_df["MAP_filtered"] = mc_stats["MAP_mean"]
                mc_df["Resp_filtered"] = mc_stats["Resp_mean"]
                mc_df["SpO2_filtered"] = mc_stats["SpO2_mean"]
                
                time_shift = cumulative_time - mc_df["Time"].iloc[0] + (mc_df["Time"].iloc[1] - mc_df["Time"].iloc[0] if len(mc_df) > 1 else 10.02)
                if cumulative_time == 0:
                    time_shift = 0
                mc_df["Time"] = mc_df["Time"] + time_shift
                cumulative_time = mc_df["Time"].iloc[-1]
                
                mc_df["Dose_Rate"] = current_dose_rate
                dt_actual = mc_df["Time"].diff().fillna(mc_df["Time"].iloc[0] if time_shift==0 else (mc_df["Time"].iloc[1]-mc_df["Time"].iloc[0]))
                mc_df["Absorbed_Dose"] = cumulative_dose + (mc_df["Dose_Rate"] * dt_actual).cumsum()
                cumulative_dose = mc_df["Absorbed_Dose"].iloc[-1]
                
                twin.monitor_risks(mc_df)
                
                records = []
                for i in range(len(mc_df)):
                    records.append({
                        "Mission_Phase": phase["name"],
                        "Time": mc_df["Time"].iloc[i],
                        "HeartRate": mc_df["HeartRate"].iloc[i],
                        "MAP": mc_df["MAP"].iloc[i],
                        "Systolic": mc_df["Systolic"].iloc[i] if "Systolic" in mc_df.columns else 120,
                        "Diastolic": mc_df["Diastolic"].iloc[i] if "Diastolic" in mc_df.columns else 80,
                        "BloodVolume": mc_df["BloodVolume"].iloc[i] if "BloodVolume" in mc_df.columns else 5000,
                        "CardiacOutput": mc_df["CardiacOutput"].iloc[i] if "CardiacOutput" in mc_df.columns else 5600,
                        "HR_filtered": mc_df["HR_filtered"].iloc[i],
                        "MAP_filtered": mc_df["MAP_filtered"].iloc[i],
                        "Resp_filtered": mc_df["Resp_filtered"].iloc[i],
                        "SpO2_filtered": mc_df["SpO2_filtered"].iloc[i],
                        "Absorbed_Dose": mc_df["Absorbed_Dose"].iloc[i],
                        "Risk_Level": mc_df["Risk_Level"].iloc[i],
                        "Time_To_Critical_HR": mc_df["Time_To_Critical_HR"].iloc[i] if "Time_To_Critical_HR" in mc_df.columns else np.inf
                    })
            else:
                cv_df = twin.simulate_radiation_event(cv_df, event_start_time=0, event_duration=999999, dose_rate=current_dose_rate)
                cv_df = twin.process_signals(cv_df)
                
                time_shift = cumulative_time - cv_df["Time"].iloc[0] + (cv_df["Time"].iloc[1] - cv_df["Time"].iloc[0] if len(cv_df) > 1 else 10.02)
                if cumulative_time == 0:
                    time_shift = 0
                cv_df["Time"] = cv_df["Time"] + time_shift
                cumulative_time = cv_df["Time"].iloc[-1]
                
                cv_df["Absorbed_Dose"] = cv_df["Absorbed_Dose"] + cumulative_dose
                cumulative_dose = cv_df["Absorbed_Dose"].iloc[-1]
                
                twin.monitor_risks(cv_df)
                ui_cols = ["Time", "HeartRate", "MAP", "Systolic", "Diastolic", "BloodVolume", "CardiacOutput", 
                           "HR_filtered", "MAP_filtered", "Resp_filtered", "SpO2_filtered", "Absorbed_Dose", "Risk_Level", "Time_To_Critical_HR"]
                available_cols = [c for c in ui_cols if c in cv_df.columns]
                
                records = cv_df[available_cols].to_dict(orient="records")
                for r in records:
                    r["Mission_Phase"] = phase["name"]

            for record in records:
                try:
                    raw_cmd = await asyncio.wait_for(websocket.receive_text(), timeout=0.001)
                    cmd = json.loads(raw_cmd)
                    if cmd.get("action") == "SHIELD_ON":
                        shield_active = True
                    elif cmd.get("action") == "SHIELD_OFF":
                        shield_active = False    
                    elif cmd.get("action") == "MEDS_ON":
                        med_effect = 10.0
                    elif cmd.get("action") == "MEDS_OFF":
                        pass
                except (asyncio.TimeoutError, Exception):
                    pass

                processed_record = record.copy()
                if shield_active:
                    processed_record["Absorbed_Dose"] *= 0.8
                
                if med_effect > 0:
                    processed_record["HR_filtered"] -= med_effect
                    processed_record["Resp_filtered"] -= med_effect * 0.2
                    processed_record["SpO2_filtered"] += med_effect * 0.05
                    processed_record["SpO2_filtered"] = min(processed_record["SpO2_filtered"], 100.0)
                    med_effect *= 0.99 

                await websocket.send_text(json.dumps({"type": "DATA", "payload": sanitize_for_json(processed_record)}))
                await asyncio.sleep(0.02)
            
        print("[BRIDGE] Stream complete.")
        while True:
            await asyncio.sleep(5)
            # Send keepalive
            await websocket.send_text(json.dumps({"type": "KEEPALIVE"}))

    except WebSocketDisconnect:
        print("[BRIDGE] Client disconnected")
    except Exception as e:
        print(f"[ERROR] {e}")
        try: await websocket.close()
        except: pass

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

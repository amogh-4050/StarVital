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
        data_file = os.path.join(current_dir, "simulation_results.csv")
        cv_df = twin.load_biogears_data(data_file)
        
        if use_mc:
            mc_stats = run_monte_carlo(cv_df, dose_rate)
            records = []
            for i in range(len(cv_df)):
                records.append({
                    "Time": cv_df["Time"].iloc[i],
                    "HeartRate": cv_df["HeartRate"].iloc[i],
                    "MAP": cv_df["MAP"].iloc[i],
                    "Systolic": cv_df["Systolic"].iloc[i] if "Systolic" in cv_df.columns else 120,
                    "Diastolic": cv_df["Diastolic"].iloc[i] if "Diastolic" in cv_df.columns else 80,
                    "BloodVolume": cv_df["BloodVolume"].iloc[i] if "BloodVolume" in cv_df.columns else 5000,
                    "CardiacOutput": cv_df["CardiacOutput"].iloc[i] if "CardiacOutput" in cv_df.columns else 5600,
                    "HR_filtered": mc_stats["HR_mean"][i],
                    "MAP_filtered": mc_stats["MAP_mean"][i],
                    "Resp_filtered": mc_stats["Resp_mean"][i],
                    "SpO2_filtered": mc_stats["SpO2_mean"][i],
                    "Absorbed_Dose": (cv_df["Time"].iloc[i] - 100) * dose_rate if cv_df["Time"].iloc[i] > 100 else 0,
                    "Risk_Level": "Normal"
                })
        else:
            cv_df = twin.simulate_radiation_event(cv_df, dose_rate=dose_rate)
            cv_df = twin.process_signals(cv_df)
            twin.monitor_risks(cv_df)
            ui_cols = ["Time", "HeartRate", "MAP", "Systolic", "Diastolic", "BloodVolume", "CardiacOutput", 
                       "HR_filtered", "MAP_filtered", "Resp_filtered", "SpO2_filtered", "Absorbed_Dose", "Risk_Level"]
            available_cols = [c for c in ui_cols if c in cv_df.columns]
            records = cv_df[available_cols].to_dict(orient="records")

        shield_active = False
        med_effect = 0.0
        
        for record in records:
            try:
                raw_cmd = await asyncio.wait_for(websocket.receive_text(), timeout=0.001)
                cmd = json.loads(raw_cmd)
                if cmd.get("action") == "SHIELD_ON":
                    shield_active = True
                elif cmd.get("action") == "MEDS_ON":
                    med_effect = 10.0
            except (asyncio.TimeoutError, Exception):
                pass

            processed_record = record.copy()
            if shield_active:
                processed_record["Absorbed_Dose"] = min(processed_record["Absorbed_Dose"], 0.5)
            
            if med_effect > 0:
                processed_record["HR_filtered"] -= med_effect
                processed_record["Resp_filtered"] -= med_effect * 0.2
                processed_record["SpO2_filtered"] += med_effect * 0.05
                processed_record["SpO2_filtered"] = min(processed_record["SpO2_filtered"], 100.0)
                
                # Apply to MC bounds if present
                for key in ["HR", "MAP", "Resp", "SpO2"]:
                    if f"{key}_upper" in processed_record:
                        processed_record[f"{key}_upper"] -= med_effect if key != "SpO2" else -med_effect * 0.05
                        processed_record[f"{key}_lower"] -= med_effect if key != "SpO2" else -med_effect * 0.05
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
cessed_record["SpO2_filtered"], 100.0)
                
                if "HR_upper" in processed_record:
                    processed_record["HR_upper"] -= med_effect
                    processed_record["HR_lower"] -= med_effect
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

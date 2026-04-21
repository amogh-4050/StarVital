import pandas as pd
import matplotlib.pyplot as plt
import numpy as np
import os

# ---------------------------------------------------------
# 1. Data Pipeline - Load and Process BioGears Simulation Data
# ---------------------------------------------------------

def load_biogears_data(file_path):
    print(f"Loading data from: {file_path}")
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"Simulation result file {file_path} not found.")
        
    df = pd.read_csv(file_path)
    
    # Map BioGears variable names to standard names
    column_mapping = {
        "Time(s)": "Time",
        "HeartRate(1/min)": "HeartRate",
        "MeanArterialPressure(mmHg)": "MAP",
        "SystolicArterialPressure(mmHg)": "Systolic",
        "DiastolicArterialPressure(mmHg)": "Diastolic",
        "BloodVolume(mL)": "BloodVolume",
        "CardiacOutput(mL/min)": "CardiacOutput"
    }
    
    # Filter only existing columns
    available_cols = [col for col in column_mapping.keys() if col in df.columns]
    cv_data = df[available_cols].copy()
    cv_data.rename(columns={col: column_mapping[col] for col in available_cols}, inplace=True)
    
    # Simulate missing sensors if not present
    if "RespirationRate" not in cv_data.columns:
        # Baseline ~12-16 breaths per minute
        cv_data["RespirationRate"] = 14 + (cv_data["HeartRate"] - 72) * 0.1 + np.random.normal(0, 0.2, len(cv_data))
    
    if "OxygenSaturation" not in cv_data.columns:
        # Baseline ~98-99%
        cv_data["OxygenSaturation"] = 98.5 + np.random.normal(0, 0.1, len(cv_data))
    
    print(f"Successfully loaded {len(cv_data)} records.")
    return cv_data

# ---------------------------------------------------------
# 2. Radiation Event Simulation - Modeling External Stressor
# ---------------------------------------------------------

def simulate_radiation_event(cv_data, event_start_time=100, event_duration=3600, dose_rate=2.777e-10):
    print(f"Modelling cumulative radiation event (Rate: {dose_rate} Sv/s)...")
    
    # Initialize dose tracking
    cv_data["Dose_Rate"] = 0.0
    window = (cv_data["Time"] >= event_start_time) & (cv_data["Time"] <= event_start_time + event_duration)
    cv_data.loc[window, "Dose_Rate"] = dose_rate
    
    # Calculate Cumulative Absorbed Dose (Integration over time)
    dt = cv_data["Time"].diff().fillna(cv_data["Time"].iloc[0])
    cv_data["Absorbed_Dose"] = (cv_data["Dose_Rate"] * dt).cumsum()
    
    # Physiological response factors (Sensitivity to dose)
    # E.g., 5% HR increase per 1.0 Sv absorbed
    hr_sensitivity = 0.05 
    map_sensitivity = 0.03
    resp_sensitivity = 0.08 # Respiration is very sensitive to stress
    spo2_sensitivity = -0.01 # SpO2 drops slightly with high dose
    
    cv_data["HR_twin"] = cv_data["HeartRate"] * (1.0 + (cv_data["Absorbed_Dose"] * hr_sensitivity))
    cv_data["MAP_twin"] = cv_data["MAP"] * (1.0 + (cv_data["Absorbed_Dose"] * map_sensitivity))
    cv_data["Resp_twin"] = cv_data["RespirationRate"] * (1.0 + (cv_data["Absorbed_Dose"] * resp_sensitivity))
    cv_data["SpO2_twin"] = cv_data["OxygenSaturation"] + (cv_data["Absorbed_Dose"] * spo2_sensitivity)
    
    # Add some physiological noise to the twin signals
    cv_data["HR_twin"] += np.random.normal(0, 0.5, len(cv_data))
    cv_data["MAP_twin"] += np.random.normal(0, 0.3, len(cv_data))
    cv_data["Resp_twin"] += np.random.normal(0, 0.2, len(cv_data))
    cv_data["SpO2_twin"] += np.random.normal(0, 0.05, len(cv_data))
    
    return cv_data

# ---------------------------------------------------------
# 3. Risk Detection & Signal Processing
# ---------------------------------------------------------

def process_signals(cv_data, window_size=5):
    print(f"Applying moving average filter (window={window_size})...")
    cv_data["HR_filtered"] = cv_data["HR_twin"].rolling(window=window_size).mean()
    cv_data["MAP_filtered"] = cv_data["MAP_twin"].rolling(window=window_size).mean()
    cv_data["Resp_filtered"] = cv_data["Resp_twin"].rolling(window=window_size).mean()
    cv_data["SpO2_filtered"] = cv_data["SpO2_twin"].rolling(window=window_size).mean()
    
    # Fill NaNs from rolling window with original values
    for col in ["HR_filtered", "MAP_filtered", "Resp_filtered", "SpO2_filtered"]:
        twin_col = col.replace("_filtered", "_twin")
        cv_data[col] = cv_data[col].fillna(cv_data[twin_col])
        
    return cv_data

def monitor_risks(cv_data, hr_limit=100, map_limit=110):
    print(f"Running risk detection (HR > {hr_limit}, MAP > {map_limit})...")
    
    cv_data["HR_Risk"] = cv_data["HR_filtered"] > hr_limit
    cv_data["MAP_Risk"] = cv_data["MAP_filtered"] > map_limit
    
    # --- Predictive Monitoring (Forecasting) ---
    # How much MORE dose can the astronaut take before crossing the threshold?
    # Dose_Remaining = (Threshold - Current_Value) / (Baseline_Value * Sensitivity)
    hr_sensitivity = 0.05
    hr_dose_rem = (hr_limit - cv_data["HeartRate"]) / (cv_data["HeartRate"] * hr_sensitivity) - cv_data["Absorbed_Dose"]
    
    # If Dose_Rate > 0, we can estimate Time to Critical
    cv_data["Time_To_Critical_HR"] = np.inf
    active_dose = cv_data["Dose_Rate"] > 0
    cv_data.loc[active_dose, "Time_To_Critical_HR"] = hr_dose_rem / cv_data["Dose_Rate"]
    cv_data["Time_To_Critical_HR"] = cv_data["Time_To_Critical_HR"].clip(lower=0)
    
    # Risk Classification
    cv_data["Risk_Level"] = "Normal"
    cv_data.loc[cv_data["HR_Risk"] | cv_data["MAP_Risk"], "Risk_Level"] = "Yellow: Caution"
    
    # Elevate to Red if HR > limit+10 OR if critical threshold will be hit in < 15 seconds
    critical_forecast = (cv_data["Time_To_Critical_HR"] < 15) & (cv_data["Dose_Rate"] > 0)
    cv_data.loc[(cv_data["HR_filtered"] > hr_limit + 10) | critical_forecast, "Risk_Level"] = "Red: Critical"
    
    risk_points = cv_data[cv_data["Risk_Level"] != "Normal"]
    print(f"Detected {len(risk_points)} data points with elevated risk (including predictive alerts).")
    return risk_points

def get_recommendations(risk_level):
    if "Red" in risk_level:
        return "CRITICAL: Immediate medical intervention required. Administer emergency countermeasures."
    elif "Yellow" in risk_level:
        return "CAUTION: Elevated physiological stress. Monitor closely and consider reducing mission intensity."
    return "Status Nominal: Continue standard operations."

# ---------------------------------------------------------
# 4. Visualization - Simulation Plots
# ---------------------------------------------------------

def visualize_results(cv_data, risk_points):
    plt.style.use('ggplot')
    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(12, 10), sharex=True)
    
    # Heart Rate Plot
    ax1.plot(cv_data["Time"], cv_data["HeartRate"], 'b-', alpha=0.4, label="Baseline HR")
    ax1.plot(cv_data["Time"], cv_data["HR_twin"], 'r.', alpha=0.3, label="Raw Twin HR (Noisy)")
    ax1.plot(cv_data["Time"], cv_data["HR_filtered"], 'r-', linewidth=2, label="Filtered Twin HR")
    
    if not risk_points.empty:
        critical = risk_points[risk_points["Risk_Level"].str.contains("Red")]
        caution = risk_points[risk_points["Risk_Level"].str.contains("Yellow")]
        ax1.scatter(caution["Time"], caution["HR_filtered"], color='orange', s=20, label="Caution Alert")
        ax1.scatter(critical["Time"], critical["HR_filtered"], color='darkred', s=30, label="Critical Alert")
    
    ax1.set_ylabel("Heart Rate (bpm)")
    ax1.set_title("Astronaut Cardiovascular Digital Twin: Heart Rate Monitoring")
    ax1.legend()
    ax1.grid(True)
    
    # Blood Pressure Plot
    ax2.plot(cv_data["Time"], cv_data["MAP"], 'g-', alpha=0.4, label="Baseline MAP")
    ax2.plot(cv_data["Time"], cv_data["MAP_twin"], 'm.', alpha=0.3, label="Raw Twin MAP (Noisy)")
    ax2.plot(cv_data["Time"], cv_data["MAP_filtered"], 'm-', linewidth=2, label="Filtered Twin MAP")
    
    if not risk_points.empty:
        critical = risk_points[risk_points["Risk_Level"].str.contains("Red")]
        caution = risk_points[risk_points["Risk_Level"].str.contains("Yellow")]
        ax2.scatter(caution["Time"], caution["MAP_filtered"], color='orange', s=20, label="Caution Alert")
        ax2.scatter(critical["Time"], critical["MAP_filtered"], color='darkred', s=30, label="Critical Alert")
        
    ax2.set_xlabel("Simulation Time (s)")
    ax2.set_ylabel("Mean Arterial Pressure (mmHg)")
    ax2.set_title("Astronaut Cardiovascular Digital Twin: Blood Pressure Monitoring")
    ax2.legend()
    ax2.grid(True)
    
    plt.tight_layout()
    # Use relative path for plot file
    current_dir = os.path.dirname(os.path.abspath(__file__))
    plot_file = os.path.join(current_dir, "cardiovascular_digital_twin_output.png")
    plt.savefig(plot_file)
    print(f"Simulation plot saved to {plot_file}")

# ---------------------------------------------------------
# Main Execution
# ---------------------------------------------------------

if __name__ == "__main__":
    try:
        # Check for simulation data using relative paths
        current_dir = os.path.dirname(os.path.abspath(__file__))
        data_file = os.path.join(current_dir, "simulation_results.csv")
        if not os.path.exists(data_file):
            data_file = os.path.join(current_dir, "CardiovascularValidationResults.csv")
            
        cv_df = load_biogears_data(data_file)
        
        # Process through Digital Twin pipeline
        cv_df = simulate_radiation_event(cv_df, event_start_time=100, event_duration=60)
        cv_df = process_signals(cv_df, window_size=10)
        risk_df = monitor_risks(cv_df, hr_limit=85, map_limit=95)
        
        # Print summary of findings
        if not risk_df.empty:
            max_risk = "Red: Critical" if any(risk_df["Risk_Level"].str.contains("Red")) else "Yellow: Caution"
            print(f"\nSTATUS REPORT: {max_risk}")
            print(f"RECOMMENDATION: {get_recommendations(max_risk)}")
        else:
            print("\nSTATUS REPORT: Nominal")
        
        # Final Outcome: Visualization
        visualize_results(cv_df, risk_df)
        
        # Export for UI using relative path
        ui_json_path = os.path.join(current_dir, "..", "frontend", "src", "assets", "simulation_data.json")
        os.makedirs(os.path.dirname(ui_json_path), exist_ok=True)
        # Select key columns for UI to keep file size small
        ui_cols = ["Time", "HeartRate", "MAP", "Absorbed_Dose", "HR_filtered", "MAP_filtered", 
                   "Resp_filtered", "SpO2_filtered",
                   "Systolic", "Diastolic", "BloodVolume", "CardiacOutput", "Risk_Level"]
        cv_df[ui_cols].to_json(ui_json_path, orient="records")
        print(f"UI data exported to {ui_json_path}")
        
        print("\nDigital Twin Pipeline Execution Complete.")
        
    except Exception as e:
        print(f"Error in Digital Twin Pipeline: {e}")

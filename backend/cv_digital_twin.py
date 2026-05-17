import pandas as pd
import matplotlib.pyplot as plt
import numpy as np
import os
from scipy.interpolate import CubicSpline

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
        "CardiacOutput(mL/min)": "CardiacOutput",
        "RespirationRate(1/min)": "RespirationRate",
        "OxygenSaturation": "OxygenSaturation",
        "Norepinephrine-PlasmaConcentration(ug/L)": "Norepinephrine"
    }
    
    # Filter only existing columns
    available_cols = [col for col in column_mapping.keys() if col in df.columns]
    cv_data = df[available_cols].copy()
    cv_data.rename(columns={col: column_mapping[col] for col in available_cols}, inplace=True)
    
    # Simulate missing sensors if not present
    if "RespirationRate" not in cv_data.columns:
        cv_data["RespirationRate"] = 14 + (cv_data["HeartRate"] - 72) * 0.1 + np.random.normal(0, 0.2, len(cv_data))
    
    if "OxygenSaturation" not in cv_data.columns:
        cv_data["OxygenSaturation"] = 98.5 + np.random.normal(0, 0.1, len(cv_data))
    else:
        if cv_data["OxygenSaturation"].max() <= 1.0:
            cv_data["OxygenSaturation"] = cv_data["OxygenSaturation"] * 100.0

    if "Norepinephrine" not in cv_data.columns:
        # Fallback to zero if column missing (should not happen with new scenarios)
        cv_data["Norepinephrine"] = 0.0
    
    print(f"Successfully loaded {len(cv_data)} records.")
    return cv_data


# ---------------------------------------------------------
# 2. Data Interpolation - Upsample sparse BioGears output
# ---------------------------------------------------------

def interpolate_phase_data(cv_data, target_points=200):
    """
    BioGears only outputs 30 data points per phase.
    Interpolate to target_points using cubic spline for smooth curves.
    """
    if len(cv_data) < 3:
        print(f"  [INTERP] Too few points ({len(cv_data)}), returning as-is.")
        return cv_data

    t_orig = cv_data["Time"].values
    t_new  = np.linspace(t_orig[0], t_orig[-1], target_points)
    
    interp_data = {"Time": t_new}
    
    numeric_cols = cv_data.select_dtypes(include=[np.number]).columns.tolist()
    numeric_cols = [c for c in numeric_cols if c != "Time"]
    
    for col in numeric_cols:
        try:
            cs = CubicSpline(t_orig, cv_data[col].values)
            interp_data[col] = cs(t_new)
        except Exception:
            # Fall back to linear interpolation if cubic spline fails
            interp_data[col] = np.interp(t_new, t_orig, cv_data[col].values)
    
    print(f"  [INTERP] Upsampled {len(cv_data)} → {target_points} points.")
    return pd.DataFrame(interp_data)


# ---------------------------------------------------------
# 3. Phase-Specific Physiology
#    Based on NASA Artemis II reference data and spaceflight medicine
# ---------------------------------------------------------

# Phase modifiers — tuples of (hr_delta, map_delta, resp_delta, spo2_delta)
# These are PEAK deltas; a time-varying envelope is applied within each phase.
#
# Source references:
#   • Launch/Reentry g-forces: HR spikes to 100-130 BPM (Buckey, Space Physiology)
#   • Microgravity fluid shift: MAP drops 8-15 mmHg over first 24h (NASA HRP)
#   • Van Allen: Stress awareness causes HR +5-10 BPM
#   • Deep space coast: Deconditioning HR drops 3-7 BPM (Harridge & Lazarus 2017)
# Updated to match kvsankar/moon-mission Artemis II data — was: 7 phases (LEO/HEO, Van Allen ×2, TLI, Flyby, TEI, Reentry)
# kvsankar defines 5 phases via timelinePhases.items in assets/artemis2/data/config.json5.
# Van Allen belt transits are NOT separate kvsankar phases — they occur within earth-orbit
# (outbound, near TLI) and return-coast (inbound, near CSM sep). Physiology is adjusted
# to reflect these embedded transitions.
PHASE_PHYSIOLOGY = {
    "PHASE 1: LAUNCH & EARTH ORBIT": {
        # kvsankar: missionStart → tli (0s – 90840s, ~25.2h)
        # Launch 3g spike, MECO microgravity onset, Van Allen outbound at phase end.
        "hr_profile":   "launch_decay",
        "hr_peak":      +22,   # BPM spike at launch (3g)
        "hr_end":       +6,    # elevated at TLI — Van Allen transit + anticipatory stress
        "map_peak":     +18,
        "map_end":      +5,
        "resp_peak":    +6,
        "resp_end":     +2,
        "spo2_peak":    -1.2,
        "spo2_end":     -0.4,
        "note":         "Launch g-forces (3g peak), MECO microgravity onset, Van Allen outbound near TLI",
    },
    "PHASE 2: OUTBOUND TRANSLUNAR COAST": {
        # kvsankar: tli → lunarSoiEntry (90840s – 371012s, ~77.8h)
        # Microgravity deconditioning over ~3 days; OTC burns are trivial stressors.
        "hr_profile":   "deconditioning",
        "hr_peak":      +2,    # slightly elevated post-Van Allen
        "hr_end":       -5,
        "map_peak":     -4,
        "map_end":      -12,
        "resp_peak":    -1,
        "resp_end":     -2,
        "spo2_peak":    +0.1,
        "spo2_end":     +0.3,
        "note":         "Deep space coast — microgravity fluid shift and cardiovascular deconditioning",
    },
    "PHASE 3: LUNAR FLYBY": {
        # kvsankar: lunarSoiEntry → lunarSoiExit (371012s – 496080s, ~34.7h)
        # Closest approach at ~61% of the phase; eclipse and psychological stress.
        "hr_profile":   "bump",
        "hr_peak":      +10,   # peak at closest approach (8,282 km)
        "hr_end":       +1,
        "map_peak":     +6,
        "map_end":      +1,
        "resp_peak":    +3,
        "resp_end":     +1,
        "spo2_peak":    -0.2,
        "spo2_end":     0.0,
        "note":         "Lunar SOI coast + closest approach + Earthrise + eclipse + SOI exit",
    },
    "PHASE 4: RETURN COAST": {
        # kvsankar: lunarSoiExit → serviceModuleSeparation (496080s – 781080s, ~79.2h)
        # Heavier deconditioning (cumulative); Van Allen inbound in final hours.
        "hr_profile":   "deconditioning",
        "hr_peak":      -2,    # already deconditioned from outbound
        "hr_end":       +8,    # late rise: inbound Van Allen + pre-reentry suit-up stress
        "map_peak":     -8,
        "map_end":      +5,
        "resp_peak":    -2,
        "resp_end":     +3,
        "spo2_peak":    +0.2,
        "spo2_end":     -0.4,
        "note":         "Deconditioned return + Van Allen inbound + pre-reentry anticipation",
    },
    "PHASE 5: ENTRY & RECOVERY": {
        # kvsankar: serviceModuleSeparation → finalPowerDown (781080s – 784020s, ~49 min)
        # CM sep → 4g reentry → drogue/mains → splashdown → power down.
        "hr_profile":   "reentry",
        "hr_peak":      +40,   # ~110 BPM peak during 4g reentry (Buckey 2006)
        "hr_end":       +4,    # rapid relief post-splashdown
        "map_peak":     +32,
        "map_end":      +4,
        "resp_peak":    +10,
        "resp_end":     +2,
        "spo2_peak":    -2.5,
        "spo2_end":     -0.5,
        "note":         "4g reentry deceleration, plasma blackout, drogue/mains, Pacific splashdown",
    },
}


def apply_phase_physiology(cv_data, phase_name, meds_active=False, g_force_multiplier: float = 1.0):
    """
    Apply phase-specific physiological modifiers to the baseline BioGears data.
    Creates realistic spaceflight vitals by overlaying mission-appropriate stressors.
    
    If meds_active=True, the magnitude of stress-induced spikes is attenuated.
    """
    params = PHASE_PHYSIOLOGY.get(phase_name)
    if params is None:
        print(f"  [PHYSIO] No phase params for '{phase_name}', skipping.")
        return cv_data

    n = len(cv_data)
    t = np.linspace(0, 1, n)  # normalized phase progress 0→1
    profile = params["hr_profile"]

    # Build modifier envelopes based on profile type
    if profile == "launch_decay":
        envelope = np.exp(-3 * t)
    elif profile == "sustained":
        envelope = 0.9 + 0.1 * np.cos(t * np.pi)
    elif profile == "deconditioning":
        envelope = np.linspace(1, 0, n)
    elif profile == "bump":
        envelope = np.exp(-8 * (t - 0.3)**2)
    elif profile == "reentry":
        rise  = np.where(t < 0.6, t / 0.6, 1.0)
        decay = np.where(t >= 0.6, np.exp(-6 * (t - 0.6)), 0.0)
        envelope = rise + 0.4 * decay
        envelope = np.clip(envelope, 0, 1)
    else:
        envelope = np.ones(n)

    # For deconditioning, interpolate linearly between peak and end delta
    if profile == "deconditioning":
        hr_delta   = np.linspace(params["hr_peak"],   params["hr_end"],   n)
        map_delta  = np.linspace(params["map_peak"],  params["map_end"],  n)
        resp_delta = np.linspace(params["resp_peak"], params["resp_end"], n)
        spo2_delta = np.linspace(params["spo2_peak"], params["spo2_end"], n)
    else:
        # Interpolate peak→end using the envelope
        hr_delta   = params["hr_end"]   + (params["hr_peak"]   - params["hr_end"])   * envelope
        map_delta  = params["map_end"]  + (params["map_peak"]  - params["map_end"])  * envelope
        resp_delta = params["resp_end"] + (params["resp_peak"] - params["resp_end"]) * envelope
        spo2_delta = params["spo2_end"] + (params["spo2_peak"] - params["spo2_end"]) * envelope

    # Scale by g-force multiplier from animation sync (default 1.0)
    if g_force_multiplier != 1.0:
        hr_delta   *= g_force_multiplier
        map_delta  *= g_force_multiplier

    # Apply medication attenuation if active
    # Radioprotectants and stress-limiters dampen the cardiovascular response
    if meds_active:
        hr_delta   *= 0.75
        map_delta  *= 0.75
        resp_delta *= 0.85

    # Add mild physiological noise
    hr_noise   = np.random.normal(0, 0.8, n)
    map_noise  = np.random.normal(0, 0.6, n)
    resp_noise = np.random.normal(0, 0.3, n)
    spo2_noise = np.random.normal(0, 0.06, n)

    cv_data = cv_data.copy()
    cv_data["HeartRate"]       = np.clip(cv_data["HeartRate"]       + hr_delta   + hr_noise,   40, 180)
    cv_data["MAP"]             = np.clip(cv_data["MAP"]             + map_delta  + map_noise,  40, 160)
    cv_data["RespirationRate"] = np.clip(cv_data["RespirationRate"] + resp_delta + resp_noise,  6,  40)
    cv_data["OxygenSaturation"]= np.clip(cv_data["OxygenSaturation"]+ spo2_delta + spo2_noise, 85, 100)

    if "Systolic" in cv_data.columns:
        cv_data["Systolic"] = np.clip(cv_data["Systolic"] + map_delta * 1.4 + map_noise, 70, 210)
    if "Diastolic" in cv_data.columns:
        cv_data["Diastolic"] = np.clip(cv_data["Diastolic"] + map_delta * 0.6 + map_noise * 0.5, 40, 130)

    print(f"  [PHYSIO] Applied '{profile}' profile (Meds={'ON' if meds_active else 'OFF'}).")
    return cv_data


# ---------------------------------------------------------
# 4. Radiation Event Simulation - Modeling External Stressor
# ---------------------------------------------------------

# NASA reference dose rates (Sv/s) — from HERA instrument data on Artemis I
# and published literature (Zeitlin et al. 2013, MSL RAD data as proxy)
# Updated to match kvsankar/moon-mission Artemis II data — was: 7 phases
# Dose rates (Sv/s) per kvsankar 5-phase structure.
# Sources: Artemis I HERA data, Zeitlin et al. 2013 (MSL RAD), NASA HRP.
PHASE_DOSE_RATES_SV_PER_S = {
    "PHASE 1: LAUNCH & EARTH ORBIT":      5.787e-8,  # LEO GCR + trapped protons (~208 μSv/hr)
    "PHASE 2: OUTBOUND TRANSLUNAR COAST": 2.0e-7,    # Van Allen outbound + deep space GCR composite
    "PHASE 3: LUNAR FLYBY":               1.736e-7,  # Deep space GCR (~625 μSv/hr)
    "PHASE 4: RETURN COAST":              2.0e-7,    # GCR + Van Allen inbound near end
    "PHASE 5: ENTRY & RECOVERY":          1.389e-8,  # Atmosphere shields — <50 μSv/hr
}

def simulate_radiation_event(cv_data, event_start_time=0, event_duration=999999, dose_rate=2.777e-10, shielding_active=False):
    """
    Modelling radiation event.
    If shielding_active=True, the effective dose rate is reduced by 40%.
    """
    effective_rate = dose_rate * 0.6 if shielding_active else dose_rate
    print(f"  [RAD] Modelling radiation event (Rate: {effective_rate:.3e} Sv/s, Shielding={'ON' if shielding_active else 'OFF'})...")
    
    cv_data = cv_data.copy()
    cv_data["Dose_Rate"] = 0.0
    window = (cv_data["Time"] >= event_start_time) & (cv_data["Time"] <= event_start_time + event_duration)
    cv_data.loc[window, "Dose_Rate"] = effective_rate
    
    dt = cv_data["Time"].diff().fillna(cv_data["Time"].iloc[0] if len(cv_data) > 0 else 10)
    cv_data["Absorbed_Dose"] = (cv_data["Dose_Rate"] * dt).cumsum()
    
    # Radiation sensitivity factors — scaled so meaningful effects appear at mission doses
    # Total mission dose ~25 mSv (0.025 Sv), we want ~1-3 BPM effect from radiation alone
    # so sensitivity needs to be larger than the original 0.05
    hr_sensitivity   = 2.0    # 2 BPM per Sv (acute, sub-clinical range)
    map_sensitivity  = 1.2    # 1.2 mmHg per Sv
    resp_sensitivity = 2.5    # 2.5 breaths/min per Sv
    spo2_sensitivity = -0.3   # -0.3% SpO2 per Sv

    cv_data["HR_twin"]   = cv_data["HeartRate"]        * (1.0 + cv_data["Absorbed_Dose"] * hr_sensitivity)
    cv_data["MAP_twin"]  = cv_data["MAP"]              * (1.0 + cv_data["Absorbed_Dose"] * map_sensitivity)
    cv_data["Resp_twin"] = cv_data["RespirationRate"]  * (1.0 + cv_data["Absorbed_Dose"] * resp_sensitivity)
    cv_data["SpO2_twin"] = cv_data["OxygenSaturation"] +         cv_data["Absorbed_Dose"] * spo2_sensitivity

    # Physiological noise (HRV, breathing variability)
    cv_data["HR_twin"]   += np.random.normal(0, 0.8, len(cv_data))
    cv_data["MAP_twin"]  += np.random.normal(0, 0.6, len(cv_data))
    cv_data["Resp_twin"] += np.random.normal(0, 0.3, len(cv_data))
    cv_data["SpO2_twin"] += np.random.normal(0, 0.06, len(cv_data))
    
    return cv_data


# ---------------------------------------------------------
# 5. Risk Detection & Signal Processing
# ---------------------------------------------------------

def process_signals(cv_data, window_size=5):
    print(f"  [SIGNAL] Applying moving average filter (window={window_size})...")
    cv_data = cv_data.copy()
    cv_data["HR_filtered"]   = cv_data["HR_twin"].rolling(window=window_size, min_periods=1).mean()
    cv_data["MAP_filtered"]  = cv_data["MAP_twin"].rolling(window=window_size, min_periods=1).mean()
    cv_data["Resp_filtered"] = cv_data["Resp_twin"].rolling(window=window_size, min_periods=1).mean()
    cv_data["SpO2_filtered"] = cv_data["SpO2_twin"].rolling(window=window_size, min_periods=1).mean()
    return cv_data


def monitor_risks(cv_data, hr_limit=100, map_limit=110):
    print(f"  [RISK] Running risk detection (HR>{hr_limit}, MAP>{map_limit})...")
    
    cv_data = cv_data.copy()
    cv_data["HR_Risk"]  = cv_data["HR_filtered"]  > hr_limit
    cv_data["MAP_Risk"] = cv_data["MAP_filtered"]  > map_limit
    
    hr_sensitivity = 2.0
    hr_dose_rem = (hr_limit - cv_data["HeartRate"]) / (cv_data["HeartRate"] * hr_sensitivity + 1e-9) - cv_data["Absorbed_Dose"]
    
    cv_data["Time_To_Critical_HR"] = np.inf
    active_dose = cv_data["Dose_Rate"] > 0
    cv_data.loc[active_dose, "Time_To_Critical_HR"] = (hr_dose_rem / cv_data.loc[active_dose, "Dose_Rate"]).clip(lower=0)
    cv_data["Time_To_Critical_HR"] = cv_data["Time_To_Critical_HR"].clip(lower=0)
    
    cv_data["Risk_Level"] = "Normal"
    cv_data.loc[cv_data["HR_Risk"] | cv_data["MAP_Risk"], "Risk_Level"] = "Yellow: Caution"
    
    critical_forecast = (cv_data["Time_To_Critical_HR"] < 15) & (cv_data["Dose_Rate"] > 0)
    cv_data.loc[(cv_data["HR_filtered"] > hr_limit + 10) | critical_forecast, "Risk_Level"] = "Red: Critical"
    
    risk_points = cv_data[cv_data["Risk_Level"] != "Normal"]
    print(f"  [RISK] Detected {len(risk_points)} elevated-risk points.")
    return cv_data


def get_recommendations(risk_level):
    if "Red" in risk_level:
        return "CRITICAL: Immediate medical intervention required. Administer emergency countermeasures."
    elif "Yellow" in risk_level:
        return "CAUTION: Elevated physiological stress. Monitor closely and consider reducing mission intensity."
    return "Status Nominal: Continue standard operations."


# ---------------------------------------------------------
# 6. Visualization - Simulation Plots
# ---------------------------------------------------------

def visualize_results(cv_data, risk_points):
    plt.style.use('ggplot')
    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(12, 10), sharex=True)
    
    ax1.plot(cv_data["Time"], cv_data["HeartRate"], 'b-', alpha=0.4, label="Baseline HR (BioGears)")
    ax1.plot(cv_data["Time"], cv_data["HR_twin"],   'r.', alpha=0.3, label="Raw Twin HR (Noisy)")
    ax1.plot(cv_data["Time"], cv_data["HR_filtered"],'r-', linewidth=2, label="Filtered Twin HR")
    
    if not risk_points.empty:
        critical = risk_points[risk_points["Risk_Level"].str.contains("Red")]
        caution  = risk_points[risk_points["Risk_Level"].str.contains("Yellow")]
        ax1.scatter(caution["Time"],  caution["HR_filtered"],  color='orange',  s=20, label="Caution Alert")
        ax1.scatter(critical["Time"], critical["HR_filtered"], color='darkred', s=30, label="Critical Alert")
    
    ax1.set_ylabel("Heart Rate (bpm)")
    ax1.set_title("Artemis II Astronaut Cardiovascular Digital Twin: Heart Rate")
    ax1.legend()
    ax1.grid(True)
    
    ax2.plot(cv_data["Time"], cv_data["MAP"],        'g-', alpha=0.4, label="Baseline MAP (BioGears)")
    ax2.plot(cv_data["Time"], cv_data["MAP_twin"],   'm.', alpha=0.3, label="Raw Twin MAP (Noisy)")
    ax2.plot(cv_data["Time"], cv_data["MAP_filtered"],'m-', linewidth=2, label="Filtered Twin MAP")
    
    if not risk_points.empty:
        critical = risk_points[risk_points["Risk_Level"].str.contains("Red")]
        caution  = risk_points[risk_points["Risk_Level"].str.contains("Yellow")]
        ax2.scatter(caution["Time"],  caution["MAP_filtered"],  color='orange',  s=20, label="Caution Alert")
        ax2.scatter(critical["Time"], critical["MAP_filtered"], color='darkred', s=30, label="Critical Alert")
    
    ax2.set_xlabel("Simulation Time (s)")
    ax2.set_ylabel("Mean Arterial Pressure (mmHg)")
    ax2.set_title("Artemis II Astronaut Cardiovascular Digital Twin: Blood Pressure")
    ax2.legend()
    ax2.grid(True)
    
    plt.tight_layout()
    current_dir = os.path.dirname(os.path.abspath(__file__))
    plot_file = os.path.join(current_dir, "cardiovascular_digital_twin_output.png")
    plt.savefig(plot_file)
    print(f"Simulation plot saved to {plot_file}")


# ---------------------------------------------------------
# Main Execution (standalone)
# ---------------------------------------------------------

if __name__ == "__main__":
    try:
        current_dir = os.path.dirname(os.path.abspath(__file__))
        data_file = os.path.join(current_dir, "simulation_results.csv")
        if not os.path.exists(data_file):
            data_file = os.path.join(current_dir, "CardiovascularValidationResults.csv")
            
        cv_df = load_biogears_data(data_file)
        cv_df = interpolate_phase_data(cv_df, target_points=200)
        cv_df = apply_phase_physiology(cv_df, "PHASE 7: RE-ENTRY")  # Example
        cv_df = simulate_radiation_event(cv_df, event_start_time=0, event_duration=99999,
                                         dose_rate=PHASE_DOSE_RATES_SV_PER_S["PHASE 7: RE-ENTRY"])
        cv_df = process_signals(cv_df, window_size=10)
        risk_df = monitor_risks(cv_df, hr_limit=100, map_limit=110)
        
        if not risk_df.empty:
            max_risk = "Red: Critical" if any(risk_df["Risk_Level"].str.contains("Red")) else "Yellow: Caution"
            print(f"\nSTATUS REPORT: {max_risk}")
            print(f"RECOMMENDATION: {get_recommendations(max_risk)}")
        else:
            print("\nSTATUS REPORT: Nominal")
        
        visualize_results(cv_df, risk_df)
        print("\nDigital Twin Pipeline Execution Complete.")
        
    except Exception as e:
        import traceback
        print(f"Error in Digital Twin Pipeline: {e}")
        traceback.print_exc()

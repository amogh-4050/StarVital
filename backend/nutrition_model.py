"""
Analytical nutrition overlay for Artemis II digital twin.

Derives caloric expenditure from BioGears TotalMetabolicRate (W),
models a NASA ISS-standard meal schedule, and tracks hydration balance.
No BioGears re-run required — overlay on existing processed DataFrames.

Friend's meal values (ConsumeNutrientsData XML):
  Carbohydrate 300g / Fat 27g / Protein 80g / Sodium 3g / Water 1.33L
  ≈ 1,793 kcal per meal (Carb: 1200 + Fat: 243 + Protein: 320 + fibre~30)
  3 meals/day → ~2,500 kcal/day
"""

import numpy as np
import pandas as pd

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------
KCAL_PER_WATT        = 0.8598          # 1 W = 0.8598 kcal/h
MEAL_KCAL            = 833.0           # kcal per meal (2500 / 3)
MEAL_WATER_ML        = 443.0           # mL water per meal (1.33 L / 3)
MEAL_DURATION_H      = 0.5            # each meal takes 30 min
DAILY_WATER_EXTRA_ML = 500.0          # additional water from beverages

# NASA ISS meal times in UTC hours: breakfast 08:00, lunch 12:30, dinner 18:00
MEAL_TIMES_UTC_H = [8.0, 12.5, 18.0]

# Artemis II launch: Apr 01 22:35 UTC → 22.583 h into UTC day
LAUNCH_UTC_H = 22.583

# Insensible water loss at 80 W resting: ~50 mL/h (sweat + respiration + skin)
# Scales linearly with metabolic rate. Heavy exercise (~400W) → ~250 mL/h.
SWEAT_RATE_AT_80W_ML_H = 40.0   # mL/h at 80W; total ISS loss ~1.5L/day
BEVERAGE_ML_H          = 28.0   # continuous sip water (670 mL/day extra → total 2L/day)

# Astronaut starts well-hydrated pre-launch
INITIAL_HYDRATION_ML = 1500.0


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------
def compute_nutrition_series(
    cv_df: pd.DataFrame,
    phase_name: str,
    phase_start_h: float,
    phase_duration_h: float,
    caloric_balance_offset: float = 0.0,
    hydration_offset: float = 0.0,
) -> pd.DataFrame:
    """
    Compute per-row nutrition metrics from an already-processed BioGears DataFrame.

    Parameters
    ----------
    cv_df           : processed DataFrame (must have TotalMetabolicRate column)
    phase_name      : e.g. "PHASE 1: LEO/HEO"
    phase_start_h   : mission hours elapsed before this phase (real time)
    phase_duration_h: real duration of this phase in hours

    Returns
    -------
    DataFrame with columns:
        Caloric_Expenditure  — kcal/h at each sample
        Caloric_Intake       — kcal/h at each sample (meal pulse)
        Caloric_Balance      — cumulative kcal (intake − expenditure)
        Hydration_mL         — estimated water reserve (mL)
        Hydration_Status     — 'Optimal' | 'Monitor' | 'Dehydrated'
    """
    n = len(cv_df)
    if n == 0:
        return pd.DataFrame(columns=[
            "Caloric_Expenditure", "Caloric_Intake",
            "Caloric_Balance", "Hydration_mL", "Hydration_Status",
        ])

    dt_h = phase_duration_h / n  # hours per sample

    # Real mission time (h) for each sample
    t_mission = np.linspace(phase_start_h, phase_start_h + phase_duration_h, n, endpoint=False)

    # --- Caloric expenditure: HR-derived so it varies with exercise/stress ---
    # Calibrated so spaceflight resting HR (~88 bpm) = 2500 kcal/day (NASA ISS target).
    # At max-effort HR (200 bpm) → ~600 kcal/h.
    # Formula: kcal/h = RESTING_KCAL + (HR - RESTING_HR) × SCALE
    RESTING_HR     = 88.0   # bpm — typical microgravity resting HR
    RESTING_KCAL   = 104.2  # kcal/h  (= 2500 / 24, balances at rest)
    SCALE_KCAL_BPM = 4.43   # kcal/h per bpm above resting → 600 kcal/h at HR 200

    if "HR_filtered" in cv_df.columns:
        hr_arr = cv_df["HR_filtered"].values.astype(float)
    elif "HeartRate" in cv_df.columns:
        hr_arr = cv_df["HeartRate"].values.astype(float)
    else:
        hr_arr = np.full(n, RESTING_HR)

    caloric_exp_h = np.maximum(RESTING_KCAL, RESTING_KCAL + (hr_arr - RESTING_HR) * SCALE_KCAL_BPM)

    # Also use HR-derived metabolic watts for sweat calculation
    metabolic_w = caloric_exp_h / KCAL_PER_WATT

    # --- Meal schedule: intake rate (kcal/h) at each sample ---
    # Convert mission time → UTC hour of day
    utc_h = (t_mission + LAUNCH_UTC_H) % 24.0

    caloric_in_h  = np.zeros(n)
    water_in_ml_h = np.zeros(n)

    for meal_utc in MEAL_TIMES_UTC_H:
        in_meal = (utc_h >= meal_utc) & (utc_h < meal_utc + MEAL_DURATION_H)
        # Distribute meal energy/water uniformly over its duration
        caloric_in_h[in_meal]  += MEAL_KCAL  / MEAL_DURATION_H
        water_in_ml_h[in_meal] += MEAL_WATER_ML / MEAL_DURATION_H

    # --- Cumulative caloric balance (carries forward from previous phase) ---
    caloric_balance = caloric_balance_offset + np.cumsum((caloric_in_h - caloric_exp_h) * dt_h)

    # --- Hydration balance (carries forward from previous phase) ---
    sweat_ml_h  = (metabolic_w / 80.0) * SWEAT_RATE_AT_80W_ML_H
    net_ml_h    = water_in_ml_h + BEVERAGE_ML_H - sweat_ml_h
    hydration   = hydration_offset + np.cumsum(net_ml_h * dt_h)
    hydration   = np.clip(hydration, 0.0, 3000.0)

    status = np.where(
        hydration > 1200, "Optimal",
        np.where(hydration > 600, "Monitor", "Dehydrated"),
    )

    return pd.DataFrame({
        "Caloric_Expenditure": caloric_exp_h,
        "Caloric_Intake":      caloric_in_h,
        "Caloric_Balance":     caloric_balance,
        "Hydration_mL":        hydration,
        "Hydration_Status":    status,
    }, index=cv_df.index)

#!/usr/bin/env python3
"""
Post-processing: add Monte Carlo uncertainty bands to BioGears CSVs.

The BioGears simulation gives a single deterministic trajectory.
This script treats it as the mean and samples uncertainty from three
independent sources:

  1. Radiation dose variability   — ±25% lognormal (solar particle events,
                                    shielding geometry uncertainty)
  2. Inter-individual physiology  — ±8% HR baseline, ±10% MAP baseline
  3. Stress-response gain         — ±15% on AcuteStress→HR/MAP sensitivity

N=500 perturbations → 5th/95th percentile bands written as
HR_upper, HR_lower, MAP_upper, MAP_lower columns in-place.

Run after all 7 phase CSVs exist:
    python3 add_mc_bands.py                        # baseline
    python3 add_mc_bands.py --mission protected    # protected
"""

import argparse
import pathlib
import numpy as np
import pandas as pd
from scipy.ndimage import uniform_filter1d

# ---------------------------------------------------------------------------
# Phase radiation doses (same values as regenerate_scenarios.py)
# Used to scale radiation-dose uncertainty contribution per phase.
# ---------------------------------------------------------------------------
PHASE_DOSES_mGy = {
    "Phase1_LEO":        1.40,
    "Phase2_VanAllenOut":10.00,
    "Phase3_TransLunar": 1.58,
    "Phase4_LunarFlyby": 0.72,
    "Phase5_TransEarth": 1.62,
    "Phase6_VanAllenIn": 10.00,
    "Phase7_Reentry":    0.50,
}

# HR sensitivity to radiation dose: ~0.8 bpm per mGy at peak (empirical from
# BioGears AcuteStress proxies; conservative estimate)
HR_PER_mGy  = 0.8   # bpm / mGy
MAP_PER_mGy = 0.4   # mmHg / mGy


def add_mc_bands(csv_path: pathlib.Path, phase_key: str, n: int = 500, seed: int = 42) -> None:
    rng = np.random.default_rng(seed)

    df = pd.read_csv(csv_path)

    # Column aliases — tolerate both BioGears raw names and pre-processed names
    hr_col  = next((c for c in ["HeartRate(1/min)", "HeartRate", "HR_filtered"] if c in df.columns), None)
    map_col = next((c for c in ["MeanArterialPressure(mmHg)", "MeanArterialPressure", "MAP_filtered"] if c in df.columns), None)

    if hr_col is None or map_col is None:
        print(f"  [SKIP] {csv_path.name}: HR/MAP columns not found")
        return

    hr_mean  = df[hr_col].values.astype(float)
    map_mean = map_col and df[map_col].values.astype(float)

    dose = PHASE_DOSES_mGy.get(phase_key, 1.0)
    n_pts = len(hr_mean)

    hr_samples  = np.empty((n, n_pts))
    map_samples = np.empty((n, n_pts))

    for i in range(n):
        # --- source 1: radiation dose uncertainty (lognormal ±25%) ---
        dose_factor = rng.lognormal(mean=0.0, sigma=0.22)   # sigma≈0.22 → ~25% CV
        rad_hr_delta  = (dose_factor - 1.0) * dose * HR_PER_mGy
        rad_map_delta = (dose_factor - 1.0) * dose * MAP_PER_mGy

        # --- source 2: inter-individual baseline variability ---
        baseline_hr_scale  = rng.normal(1.0, 0.08)   # ±8%
        baseline_map_scale = rng.normal(1.0, 0.10)   # ±10%

        # --- source 3: stress-response gain variability ---
        # Model: stress response is the deviation from resting baseline.
        # We perturb just the dynamic (deviation) component.
        hr_rest   = np.percentile(hr_mean, 10)    # proxy for resting HR
        map_rest  = np.percentile(map_mean, 10)

        hr_dev    = hr_mean  - hr_rest
        map_dev   = map_mean - map_rest

        gain = rng.normal(1.0, 0.15)   # ±15% stress-response gain

        hr_sample  = (hr_rest  * baseline_hr_scale  + hr_dev  * gain  + rad_hr_delta
                      + rng.normal(0, 1.5, n_pts))   # sensor noise ~1.5 bpm
        map_sample = (map_rest * baseline_map_scale + map_dev * gain  + rad_map_delta
                      + rng.normal(0, 1.0, n_pts))   # sensor noise ~1.0 mmHg

        # Smooth each sample to avoid jagged bands (window = 60s at 1 sps)
        hr_samples[i]  = uniform_filter1d(hr_sample,  size=min(60, n_pts))
        map_samples[i] = uniform_filter1d(map_sample, size=min(60, n_pts))

    # 5th / 95th percentile → 90% credible interval
    df["HR_lower"]  = np.percentile(hr_samples,   5, axis=0)
    df["HR_upper"]  = np.percentile(hr_samples,  95, axis=0)
    df["MAP_lower"] = np.percentile(map_samples,  5, axis=0)
    df["MAP_upper"] = np.percentile(map_samples, 95, axis=0)

    df.to_csv(csv_path, index=False)
    band_hr  = (df["HR_upper"]  - df["HR_lower"]).mean()
    band_map = (df["MAP_upper"] - df["MAP_lower"]).mean()
    print(f"  {csv_path.name}: HR band={band_hr:.1f} bpm, MAP band={band_map:.1f} mmHg  [N={n}]")


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--mission", default="baseline", choices=["baseline", "protected"])
    p.add_argument("--n", type=int, default=500, help="MC sample count")
    args = p.parse_args()

    results_dir = pathlib.Path(__file__).parent / "mission_results"
    phases = [
        "Phase1_LEO",
        "Phase2_VanAllenOut",
        "Phase3_TransLunar",
        "Phase4_LunarFlyby",
        "Phase5_TransEarth",
        "Phase6_VanAllenIn",
        "Phase7_Reentry",
    ]

    print(f"Adding MC bands (N={args.n}) to {args.mission} CSVs...")
    for phase in phases:
        csv_path = results_dir / f"{phase}_results.csv"
        if not csv_path.exists():
            print(f"  [MISSING] {csv_path.name}")
            continue
        add_mc_bands(csv_path, phase, n=args.n)

    print("Done.")


if __name__ == "__main__":
    main()

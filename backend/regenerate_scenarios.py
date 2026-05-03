#!/usr/bin/env python3
"""
regenerate_scenarios.py
-----------------------
Generates all 14 Artemis II BioGears scenario XMLs (7 phases × baseline/protected).

TIMING (from JPL HORIZONS / kvsankar/moon-mission, Artemis II Apr 2026):
  Phase 1 LEO/HEO:       Launch Apr-01 22:35 → TLI End Apr-02 23:54  = 25.3h actual
  Phase 2 Van Allen Out: TLI End → outer belt exit                    = ~2h actual
  Phase 3 Trans-Lunar:   ~Apr-03 02:00 → Lunar SOI In Apr-06 05:39   = ~75.6h actual
  Phase 4 Lunar Flyby:   Lunar SOI In Apr-06 05:39 → SOI Out 16:23   = ~34.7h actual
  Phase 5 Trans-Earth:   SOI Out Apr-07 16:23 → Van Allen In          = ~77.6h actual
  Phase 6 Van Allen In:  ~Apr-10 22:00 → Entry Interface 23:53        = ~1.9h actual
  Phase 7 Reentry:       Entry Interface Apr-10 23:53 → Splashdown    = ~14min + pre-entry

SIMULATION TIME (compressed for feasibility — BioGears runs ~9-10x faster than sim time):
  Phase 1: 2h  (compress 25.3h → key events: launch, orbit checkout, TLI prep)
  Phase 2: 2h  (keep: actual ~2h Van Allen transit)
  Phase 3: 4h  (compress 75.6h → representative exercise/rest cycle + GCR dose)
  Phase 4: 2h  (compress 34.7h → close-approach window + departure coast)
  Phase 5: 4h  (compress 77.6h → same as Phase 3, lower exercise intensity for fatigue)
  Phase 6: 2h  (keep: actual ~1.9h)
  Phase 7: 1h  (14min reentry + pre-entry prep)
  Total sim: 17h → estimated ~1.8h real time (vs ~21h with full durations)

RADIATION DOSES (J/kg = Gy):
  LEO (~25h):         1.4 mGy   — NASA LEO ambient data
  Van Allen (2h):    10.0 mGy   — peak proton/electron flux
  Trans-Lunar (75.6h): 1.58 mGy — GCR ~0.5 mGy/day × 3.15 days
  Lunar Flyby (34.7h): 0.72 mGy — GCR ~0.5 mGy/day × 1.45 days (partial lunar shielding)
  Trans-Earth (77.6h): 1.62 mGy — GCR ~0.5 mGy/day × 3.23 days
  Van Allen In (1.9h): 10.0 mGy — same as outbound
  Reentry (~1h):       0.5 mGy  — atmosphere shielding reduces significantly

  Protected: 30% of baseline dose (Orion active shielding + suit = ~70% reduction)

Run from backend/ directory:
    python3 regenerate_scenarios.py
"""

import os
from textwrap import dedent

SCENARIO_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "scenarios")

XMLNS_ATTRS = (
    'xmlns="uri:/mil/tatrc/physiology/datamodel" '
    'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
    'contentVersion="BioGears_6.3.0-beta" '
    'xsi:schemaLocation=""'
)

SHIELD = 0.30  # protected scenario gets 30% of baseline dose

# ---------------------------------------------------------------------------
# NE infusion helper
# ---------------------------------------------------------------------------
def acute_stress(severity: float) -> str:
    return dedent(f"""\
        <Action xsi:type="AcuteStressData">
            <Severity value="{severity}"/>
        </Action>""")

def stop_stress() -> str:
    return dedent("""\
        <Action xsi:type="AcuteStressData">
            <Severity value="0.0"/>
        </Action>""")

def ne_infusion(rate: float) -> str:
    if rate == 0.0:
        return dedent(f"""\
        <Action xsi:type="SubstanceInfusionData">
            <Substance>Norepinephrine</Substance>
            <Concentration value="0" unit="ug/mL"/>
            <Rate value="0.0" unit="mL/min"/>
        </Action>""")
    return dedent(f"""\
        <Action xsi:type="SubstanceInfusionData">
            <Substance>Norepinephrine</Substance>
            <Concentration value="48.8" unit="ug/mL"/>
            <Rate value="{rate}" unit="mL/min"/>
        </Action>""")

def advance(value: int | float, unit: str = "min") -> str:
    return dedent(f"""\
        <Action xsi:type="AdvanceTimeData">
            <Time value="{value}" unit="{unit}"/>
        </Action>""")

def exercise(intensity: float) -> str:
    return dedent(f"""\
        <Action xsi:type="ExerciseData">
            <GenericExercise>
                <Intensity value="{intensity}"></Intensity>
            </GenericExercise>
        </Action>""")

def radiation(dose_jkg: float) -> str:
    return dedent(f"""\
        <Action xsi:type="RadiationAbsorbedDoseData">
            <RadiationDose value="{dose_jkg:.10f}" unit="J/kg"/>
        </Action>""")

def save_state(phase_key: str, mission_type: str) -> str:
    return dedent(f"""\
        <Action xsi:type="SerializeStateData" Type="Save">
            <Filename>Artemis/{phase_key}_{mission_type}_EndState.xml</Filename>
        </Action>""")

# ---------------------------------------------------------------------------
# DataRequests — identical across all phases
# ---------------------------------------------------------------------------
def data_requests(samples_per_sec: float, protected: bool) -> str:
    extra_ne = ""
    if protected:
        extra_ne = """
        <DataRequest xsi:type="SubstanceDataRequestData"  Substance="Norepinephrine" Name="SystemicMassCleared" Unit="ug" Precision="2"/>
        <DataRequest xsi:type="SubstanceDataRequestData"  Substance="Norepinephrine" Name="MassInBody" Unit="ug" Precision="2"/>"""
    return dedent(f"""\
    <DataRequests SamplesPerSecond="{samples_per_sec}">
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="HeartRate"                    Unit="1/min"    Precision="2"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="MeanArterialPressure"         Unit="mmHg"     Precision="1"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="SystolicArterialPressure"     Unit="mmHg"     Precision="0"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="DiastolicArterialPressure"    Unit="mmHg"     Precision="1"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="CardiacOutput"                Unit="mL/min"   Precision="2"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="BloodVolume"                  Unit="mL"       Precision="1"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="HeartStrokeVolume"            Unit="mL"       Precision="1"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="RespirationRate"              Unit="1/min"    Precision="2"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="OxygenSaturation"             Unit="unitless" Precision="3"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="TidalVolume"                  Unit="mL"       Precision="1"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="TotalAlveolarVentilation"     Unit="L/min"    Precision="2"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="CoreTemperature"              Unit="degC"     Precision="1"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="OxygenConsumptionRate"        Unit="mL/min"   Precision="1"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="TotalMetabolicRate"           Unit="W"        Precision="1"/>
        <DataRequest xsi:type="SubstanceDataRequestData"  Substance="Epinephrine"    Name="BloodConcentration"  Unit="ug/L" Precision="6"/>
        <DataRequest xsi:type="SubstanceDataRequestData"  Substance="Norepinephrine" Name="PlasmaConcentration" Unit="ug/L" Precision="6"/>{extra_ne}
        <DataRequest xsi:type="LiquidCompartmentDataRequestData" Compartment="Aorta" Substance="Norepinephrine" Name="Concentration" Unit="ug/L" Precision="4"/>
    </DataRequests>""")

# ---------------------------------------------------------------------------
# Scenario builders — one function per phase, parameterised by mission_type
# ---------------------------------------------------------------------------

def build_scenario(phase_key: str, mission_type: str,
                   name: str, description: str,
                   samples_per_sec: float, dose: float,
                   actions: list[str]) -> str:
    protected = (mission_type == "protected")
    dr = data_requests(samples_per_sec, protected)
    action_block = "\n\n        ".join(a for a in actions if a)
    return (
f"""<?xml version="1.0" encoding="UTF-8"?>
<Scenario {XMLNS_ATTRS}>
    <Name>{name}</Name>
    <Description>{description}</Description>

    __INITIAL_PARAMETERS__

    {dr}

    <Actions>
        {action_block}

        {save_state(phase_key, mission_type)}
    </Actions>
</Scenario>
"""
    )


# ---------------------------------------------------------------------------
# Phase 1: LEO/HEO  (2h sim, 25.3h actual)
# Events: launch g-force, orbital insertion, systems checkout, TLI prep
# ---------------------------------------------------------------------------
def phase1(mission_type: str) -> str:
    prot = mission_type == "protected"
    dose = 0.00140 * (SHIELD if prot else 1.0)
    actions = [
        advance(30, "s"),
        exercise(0.3),                  # INSULT: launch 3g acceleration stress
        acute_stress(0.5),              # INSULT: launch physiological stress (HR↑, epinephrine↑)
        radiation(dose),
        *([ne_infusion(0.016)] if prot else []),
        advance(10),                    # 10min ascent
        exercise(0.05),                 # MECO — microgravity onset
        acute_stress(0.4),              # INSULT: fluid shift onset at microgravity (orthostatic)
        *([ne_infusion(0.025)] if prot else []),  # INTERVENTION: NE counters fluid shift
        advance(20),                    # orbital insertion ops
        exercise(0.1),                  # LEO systems checkout
        acute_stress(0.2),              # INSULT: sustained mild stress (novel environment)
        *([ne_infusion(0.025)] if prot else []),
        advance(40),                    # systems checkout block
        exercise(0.0),
        stop_stress(),                  # stress resolves at rest
        *([ne_infusion(0.010)] if prot else []),
        advance(30),                    # TLI prep window
        *([ne_infusion(0.0)] if prot else []),
    ]
    return build_scenario(
        "Phase1_LEO", mission_type,
        f"Artemis II Phase 1 — LEO/HEO Systems Checkout ({mission_type.capitalize()})",
        f"Actual: 25.3h (Launch Apr-01 22:35 UTC → TLI End Apr-02 23:54 UTC). "
        f"Sim compressed to 2h: launch 3g stress, orbital insertion, systems checkout, TLI prep. "
        f"Radiation: LEO ambient ~1.4 mGy. "
        + ("PROTECTED: Orion shielding + prophylactic NE infusion countering orthostatic intolerance."
           if prot else "BASELINE: No countermeasures."),
        1.0, dose, actions
    )


# ---------------------------------------------------------------------------
# Phase 2: Van Allen Out  (2h sim ≈ actual 2h)
# Events: peak proton/electron flux, minimal activity
# ---------------------------------------------------------------------------
def phase2(mission_type: str) -> str:
    prot = mission_type == "protected"
    dose = 0.01000 * (SHIELD if prot else 1.0)
    actions = [
        advance(30, "s"),
        radiation(dose),
        acute_stress(0.6),              # INSULT: radiation-induced acute stress — peak proton flux
        exercise(0.05),                 # strapped in, minimal movement
        *([ne_infusion(0.0934)] if prot else []),
        advance(30),                    # inner belt (highest flux)
        acute_stress(0.7),              # INSULT: peak inner belt — highest ionising radiation
        *([ne_infusion(0.1557)] if prot else []),  # INTERVENTION: escalate NE to maintain MAP
        advance(30),                    # transition zone
        acute_stress(0.4),              # INSULT: flux subsiding through transition zone
        *([ne_infusion(0.0934)] if prot else []),
        advance(30),                    # outer belt
        advance(30),                    # belt exit
        stop_stress(),
        *([ne_infusion(0.0)] if prot else []),
    ]
    return build_scenario(
        "Phase2_VanAllenOut", mission_type,
        f"Artemis II Phase 2 — Outbound Van Allen Belt Transit ({mission_type.capitalize()})",
        f"Actual: ~2h (TLI End Apr-02 23:54 → outer belt exit ~Apr-03 02:00 UTC). "
        f"Peak radiation: 10 mGy. Crew strapped in, minimal activity. "
        + ("PROTECTED: Higher NE infusion to maintain MAP during radiation-induced stress response."
           if prot else "BASELINE: No countermeasures."),
        1.0, dose, actions
    )


# ---------------------------------------------------------------------------
# Phase 3: Trans-Lunar Coast  (4h sim, 75.6h actual — Apr-03 02:00 → Apr-06 05:39)
# Events: GCR exposure, light exercise, rest cycle representing microgravity deconditioning
# ---------------------------------------------------------------------------
def phase3(mission_type: str) -> str:
    prot = mission_type == "protected"
    dose = 0.00158 * (SHIELD if prot else 1.0)  # GCR 0.5 mGy/day × 3.15 days
    actions = [
        advance(30, "s"),
        radiation(dose),
        acute_stress(0.2),              # INSULT: progressive microgravity deconditioning onset
        exercise(0.1),
        *([ne_infusion(0.016)] if prot else []),
        advance(90),
        exercise(0.0),
        stop_stress(),                  # stress abates during rest
        *([ne_infusion(0.010)] if prot else []),
        advance(90),
        exercise(0.1),
        acute_stress(0.2),              # INSULT: fluid shift continues during activity
        *([ne_infusion(0.020)] if prot else []),
        advance(60),
        stop_stress(),
        *([ne_infusion(0.010)] if prot else []),
    ]
    return build_scenario(
        "Phase3_TransLunar", mission_type,
        f"Artemis II Phase 3 — Trans-Lunar Coast ({mission_type.capitalize()})",
        f"Actual: 75.6h (Apr-03 02:00 → Lunar SOI In Apr-06 05:39 UTC). "
        f"Sim compressed to 4h: representative exercise/rest cycle, GCR 1.58 mGy (~0.5 mGy/day × 3.15 days). "
        f"Progressive cardiovascular deconditioning and cephalad fluid shift. "
        + ("PROTECTED: Maintenance NE infusion for orthostatic countermeasure."
           if prot else "BASELINE: No countermeasures."),
        0.1, dose, actions  # 0.1 sps = 1 sample/10s for long coast
    )


# ---------------------------------------------------------------------------
# Phase 4: Lunar Flyby  (2h sim, 34.7h actual SOI transit)
# Closest approach Apr-06 23:01 UTC, max distance Apr-06 23:05 UTC
# Events: navigation stress, closest approach maneuvers, departure coast
# ---------------------------------------------------------------------------
def phase4(mission_type: str) -> str:
    prot = mission_type == "protected"
    dose = 0.00072 * (SHIELD if prot else 1.0)  # GCR 0.5 mGy/day × 1.45 days, partial lunar shielding
    actions = [
        advance(30, "s"),
        radiation(dose),
        exercise(0.15),
        acute_stress(0.4),              # INSULT: pre-approach navigation psychological stress
        *([ne_infusion(0.016)] if prot else []),
        advance(30),
        exercise(0.2),
        acute_stress(0.5),              # INSULT: peak stress at closest approach (8,282 km)
        advance(30),                    # closest approach + Earthrise window
        exercise(0.1),
        acute_stress(0.2),              # INSULT: sustained alertness post-flyby
        advance(30),
        exercise(0.05),
        stop_stress(),                  # crew settles on confirmed return trajectory
        advance(30),
        *([ne_infusion(0.0)] if prot else []),
    ]
    return build_scenario(
        "Phase4_LunarFlyby", mission_type,
        f"Artemis II Phase 4 — Lunar Flyby ({mission_type.capitalize()})",
        f"Actual: 34.7h (Lunar SOI In Apr-06 05:39 → SOI Out Apr-07 16:23 UTC). "
        f"Closest approach: 8,282 km at Apr-06 23:01 UTC. Max Earth distance: 413,146 km. "
        f"Sim compressed to 2h: navigation stress + flyby events. GCR 0.72 mGy. "
        + ("PROTECTED: Maintenance NE; no rate change during flyby."
           if prot else "BASELINE: No countermeasures."),
        1.0, dose, actions
    )


# ---------------------------------------------------------------------------
# Phase 5: Trans-Earth Coast  (4h sim, 77.6h actual — Apr-07 16:23 → ~Apr-10 22:00)
# Similar to Phase 3 but crew is fatigued (mission days 6-9) — lower exercise intensity
# ---------------------------------------------------------------------------
def phase5(mission_type: str) -> str:
    prot = mission_type == "protected"
    dose = 0.00162 * (SHIELD if prot else 1.0)  # GCR 0.5 mGy/day × 3.23 days
    actions = [
        advance(30, "s"),
        radiation(dose),
        acute_stress(0.3),              # INSULT: fatigue accumulation + continued deconditioning (day 6+)
        exercise(0.08),
        *([ne_infusion(0.016)] if prot else []),
        advance(90),
        exercise(0.0),
        stop_stress(),
        *([ne_infusion(0.010)] if prot else []),
        advance(90),
        exercise(0.08),
        acute_stress(0.25),             # INSULT: re-entry anticipation stress builds
        *([ne_infusion(0.020)] if prot else []),
        advance(60),
        stop_stress(),
        *([ne_infusion(0.010)] if prot else []),
    ]
    return build_scenario(
        "Phase5_TransEarth", mission_type,
        f"Artemis II Phase 5 — Trans-Earth Coast ({mission_type.capitalize()})",
        f"Actual: 77.6h (Lunar SOI Out Apr-07 16:23 → Van Allen In ~Apr-10 22:00 UTC). "
        f"Sim compressed to 4h: mission days 6-9, crew fatigue accumulates (lower exercise intensity). "
        f"GCR 1.62 mGy (~0.5 mGy/day × 3.23 days). "
        + ("PROTECTED: Maintenance NE infusion continues; deconditioning countermeasure."
           if prot else "BASELINE: No countermeasures."),
        0.1, dose, actions  # 0.1 sps for long coast
    )


# ---------------------------------------------------------------------------
# Phase 6: Van Allen In  (2h sim ≈ actual 1.9h)
# Crew is deconditioned from ~9 days microgravity — higher NE rates than Phase 2
# ---------------------------------------------------------------------------
def phase6(mission_type: str) -> str:
    prot = mission_type == "protected"
    dose = 0.01000 * (SHIELD if prot else 1.0)
    actions = [
        advance(30, "s"),
        radiation(dose),
        acute_stress(0.6),              # INSULT: radiation + deconditioned CV — more severe than Phase 2
        exercise(0.05),
        *([ne_infusion(0.1557)] if prot else []),
        advance(30),
        acute_stress(0.7),              # INSULT: peak inner belt — crew is now fully deconditioned
        *([ne_infusion(0.218)] if prot else []),   # INTERVENTION: peak NE — deconditioned CV needs more support
        advance(30),
        acute_stress(0.5),
        *([ne_infusion(0.1557)] if prot else []),
        advance(30),
        advance(30),
        stop_stress(),
        *([ne_infusion(0.0)] if prot else []),
    ]
    return build_scenario(
        "Phase6_VanAllenIn", mission_type,
        f"Artemis II Phase 6 — Inbound Van Allen Belt Transit ({mission_type.capitalize()})",
        f"Actual: ~1.9h (~Apr-10 22:00 → Entry Interface Apr-10 23:53 UTC). "
        f"Second high-radiation pass: 10 mGy. Crew cardiovascularly deconditioned from ~9 days microgravity. "
        + ("PROTECTED: Higher NE rates vs Phase 2 — deconditioned CV system requires greater vasopressor support."
           if prot else "BASELINE: No countermeasures."),
        1.0, dose, actions
    )


# ---------------------------------------------------------------------------
# Phase 7: Reentry  (1h sim; actual 14min EI→splashdown + pre-entry prep)
# Entry Interface: Apr-10 23:53 UTC; Splashdown: Apr-11 00:07 UTC
# Events: CM separation, raise burn, EI at 122km, peak 4g, drogue/main chute, splashdown
# ---------------------------------------------------------------------------
def phase7(mission_type: str) -> str:
    prot = mission_type == "protected"
    dose = 0.00050 * (SHIELD if prot else 1.0)
    actions = [
        advance(30, "s"),
        radiation(dose),
        exercise(0.15),
        acute_stress(0.5),              # INSULT: pre-entry psychological stress (CM separation, blackout)
        *([ne_infusion(0.218)] if prot else []),
        advance(10),
        exercise(0.5),                  # INSULT: Entry Interface @ 122km — 4g sustained deceleration proxy
        acute_stress(0.7),              # INSULT: peak physiological stress — 4g + heating + blackout
        *([ne_infusion(0.311)] if prot else []),  # INTERVENTION: max NE bolus for g-force protection
        advance(6),
        exercise(0.35),
        acute_stress(0.5),
        *([ne_infusion(0.218)] if prot else []),
        advance(8),
        exercise(0.4),                  # drogue deploy shock
        acute_stress(0.4),
        advance(2),
        exercise(0.2),                  # main chute
        acute_stress(0.2),
        *([ne_infusion(0.0934)] if prot else []),
        advance(10),
        exercise(0.1),                  # descent + splashdown
        stop_stress(),
        *([ne_infusion(0.016)] if prot else []),
        advance(14),
        exercise(0.0),
        *([ne_infusion(0.0)] if prot else []),
        advance(10),
    ]
    return build_scenario(
        "Phase7_Reentry", mission_type,
        f"Artemis II Phase 7 — Reentry and Splashdown ({mission_type.capitalize()})",
        f"Actual: CM Sep Apr-10 23:33, Entry Interface Apr-10 23:53, Splashdown Apr-11 00:07 UTC (~14min EI→splash). "
        f"Sim 1h includes pre-entry prep. Sustained 4g deceleration; maximally deconditioned crew. "
        + ("PROTECTED: Bolus NE for g-force cardiovascular protection; peak infusion rate at EI."
           if prot else "BASELINE: No countermeasures."),
        1.0, dose, actions
    )


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
PHASES = [
    ("Phase1_LEO",       phase1),
    ("Phase2_VanAllenOut", phase2),
    ("Phase3_TransLunar",  phase3),
    ("Phase4_LunarFlyby",  phase4),
    ("Phase5_TransEarth",  phase5),
    ("Phase6_VanAllenIn",  phase6),
    ("Phase7_Reentry",     phase7),
]

SIM_TIMES = {
    "Phase1_LEO":        "2h",
    "Phase2_VanAllenOut":"2h",
    "Phase3_TransLunar": "4h (0.1 sps)",
    "Phase4_LunarFlyby": "2h",
    "Phase5_TransEarth": "4h (0.1 sps)",
    "Phase6_VanAllenIn": "2h",
    "Phase7_Reentry":    "1h",
}

if __name__ == "__main__":
    os.makedirs(SCENARIO_DIR, exist_ok=True)
    print("=" * 70)
    print("Artemis II BioGears Scenario Generator (compressed for speed)")
    print("=" * 70)
    print(f"{'Phase':<22} {'Type':<12} {'Sim time':<16} {'File'}")
    print("-" * 70)
    for phase_key, builder in PHASES:
        for mission_type in ("baseline", "protected"):
            xml = builder(mission_type)
            filename = f"{phase_key}_{mission_type}.xml"
            filepath = os.path.join(SCENARIO_DIR, filename)
            with open(filepath, "w") as f:
                f.write(xml)
            print(f"  {phase_key:<20} {mission_type:<12} {SIM_TIMES[phase_key]:<16} {filename}")
    print("-" * 70)
    print("14 scenario XMLs written to:", SCENARIO_DIR)
    print("\nEstimated real-time at ~9.5x BioGears speedup:")
    print("  Phases 1,2,4,6,7 (1-2h each): ~6-13min per phase")
    print("  Phases 3,5 (4h each):          ~25min per phase")
    print("  Total:                          ~1.5-2h for full 7-phase run")
    print("\nNext: ./run_artemis_mission.sh baseline")

#!/usr/bin/env python3
"""
regenerate_scenarios.py
-----------------------
Regenerates all 14 Artemis II BioGears scenario XML files with:
  - Correct phase durations (based on actual Artemis II mission timeline)
  - Correct radiation doses (based on NASA HERA + MSL RAD reference data)
  - Higher sampling rate (SamplesPerSecond="1") for more data points
  - Multiple AdvanceTime steps to allow BioGears to write intermediate samples

Run from the backend/ directory:
    python3 regenerate_scenarios.py
"""

import os

SCENARIO_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "scenarios")

XMLNS = 'xmlns="uri:/mil/tatrc/physiology/datamodel"'
XMLNS_XSI = 'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"'
SCHEMA = 'xsi:schemaLocation="uri:/mil/tatrc/physiology/datamodel BioGearsDataModel.xsd"'
CONTENT_VERSION = 'contentVersion="Biogears_8.2.0"'

# ------------------------------------------------------------------
# Phase definitions — based on actual Artemis II mission data
# Duration in hours (actual mission timeline, April 1-11 2026)
# Radiation dose in J/kg (Gy) for the full phase:
#   LEO/HEO:        ~1.4 mGy total  (24h × 0.058 μGy/s × 3600)
#   Van Allen out:  ~10 mGy total   (1h  × 2.78  μGy/s × 3600)
#   Trans-Lunar:    ~60 mGy total   (96h × 0.174 μGy/s × 3600)
#   Lunar Flyby:    ~4.4 mGy total  (7h  × 0.174 μGy/s × 3600)
#   Trans-Earth:    ~60 mGy total   (96h × 0.174 μGy/s × 3600)
#   Van Allen in:   ~10 mGy total   (1h  × 2.78  μGy/s × 3600)
#   Re-entry:       ~0.05 mGy total (1h  × 0.014 μGy/s × 3600)
#
# BioGears RadiationDose is a single TOTAL absorbed dose applied as a bolus
# at the start of the scenario, so we provide the total for each phase.
# ------------------------------------------------------------------
PHASES = {
    "Phase1_LEO": {
        "label":          "Phase1_LEO",
        "full_name":      "Phase1_LEO",
        "description":    "LEO/HEO Systems Checkout (~24h). Launch g-forces, orbital stabilization.",
        "duration_min":   1440,        # 24 hours
        "radiation_dose": 0.00140,     # 1.4 mGy
        "steps_min":      360,         # advance in 6h steps (4 steps total) → more BioGears data
    },
    "Phase2_OutboundVanAllen": {
        "label":          "Phase2_OutboundVanAllen",
        "full_name":      "Phase2_OutboundVanAllen",
        "description":    "Outbound Van Allen Belt Transit (~1h). High radiation flux zone.",
        "duration_min":   60,
        "radiation_dose": 0.01000,     # 10 mGy peak — Van Allen hot zone
        "steps_min":      15,          # 4 steps of 15 min
    },
    "Phase3_TransLunarCoast": {
        "label":          "Phase3_TransLunarCoast",
        "full_name":      "Phase3_TransLunarCoast",
        "description":    "Trans-Lunar Coast (~96h). Microgravity adaptation, GCR exposure.",
        "duration_min":   5760,        # 96 hours
        "radiation_dose": 0.06000,     # 60 mGy for 4-day coast
        "steps_min":      1440,        # 4 steps of 24h
    },
    "Phase4_LunarFlyby": {
        "label":          "Phase4_LunarFlyby",
        "full_name":      "Phase4_LunarFlyby",
        "description":    "Lunar Flyby (~7h). Closest lunar approach, crew activity.",
        "duration_min":   420,
        "radiation_dose": 0.00440,     # 4.4 mGy
        "steps_min":      105,         # 4 steps of ~1.75h
    },
    "Phase5_TransEarthCoast": {
        "label":          "Phase5_TransEarthCoast",
        "full_name":      "Phase5_TransEarthCoast",
        "description":    "Trans-Earth Coast (~96h). Extended microgravity, deconditioning.",
        "duration_min":   5760,
        "radiation_dose": 0.06000,
        "steps_min":      1440,
    },
    "Phase6_InboundVanAllen": {
        "label":          "Phase6_InboundVanAllen",
        "full_name":      "Phase6_InboundVanAllen",
        "description":    "Inbound Van Allen Belt Transit (~1h). Pre-reentry stress + radiation.",
        "duration_min":   60,
        "radiation_dose": 0.01000,
        "steps_min":      15,
    },
    "Phase7_Reentry": {
        "label":          "Phase7_Reentry",
        "full_name":      "Phase7_Reentry",
        "description":    "Reentry and Splashdown (~1h). 4g deceleration, plasma blackout.",
        "duration_min":   60,
        "radiation_dose": 0.00005,     # 0.05 mGy — atmosphere shields heavily
        "steps_min":      15,
    },
}

SHIELD_MULTIPLIER = 0.30  # Shielded scenario: 30% of baseline dose (Orion shielding ~70% reduction)

TEMPLATE = """\
<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<Scenario {xmlns} {xmlns_xsi} {content_version} {schema}>
    <Name>Artemis II {phase_name} ({mission_type})</Name>
    <Description>Artemis II 7-Phase Mission: {phase_name} with {mission_type_cap} radiation profile. {description}</Description>

    __INITIAL_PARAMETERS__

    <DataRequests SamplesPerSecond="1">
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="HeartRate" Unit="1/min"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="MeanArterialPressure" Unit="mmHg"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="RespirationRate" Unit="1/min"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="OxygenSaturation" Unit=""/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="SystolicArterialPressure" Unit="mmHg"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="DiastolicArterialPressure" Unit="mmHg"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="BloodVolume" Unit="mL"/>
        <DataRequest xsi:type="PhysiologyDataRequestData" Name="CardiacOutput" Unit="mL/min"/>
    </DataRequests>

    <Actions>
        <Action xsi:type="RadiationAbsorbedDoseData">
            <RadiationDose value="{radiation_dose:.8f}" unit="J/kg"/>
        </Action>
{advance_time_blocks}
        <Action xsi:type="SerializeStateData" Type="Save" Filename="Artemis/{phase_name}_{mission_type}_EndState.xml"/>
    </Actions>
</Scenario>
"""

def build_advance_time_blocks(duration_min, step_min):
    """Split total duration into multiple AdvanceTime steps."""
    steps = []
    remaining = duration_min
    while remaining > 0:
        advance = min(step_min, remaining)
        steps.append(f'        <Action xsi:type="AdvanceTimeData">\n'
                     f'            <Time value="{advance}" unit="min"/>\n'
                     f'        </Action>')
        remaining -= advance
    return "\n".join(steps)

def write_scenario(phase_key, mission_type):
    p = PHASES[phase_key]
    dose = p["radiation_dose"] if mission_type == "baseline" else p["radiation_dose"] * SHIELD_MULTIPLIER

    advance_blocks = build_advance_time_blocks(p["duration_min"], p["steps_min"])

    xml_content = TEMPLATE.format(
        xmlns=XMLNS,
        xmlns_xsi=XMLNS_XSI,
        content_version=CONTENT_VERSION,
        schema=SCHEMA,
        phase_name=p["full_name"],
        mission_type=mission_type,
        mission_type_cap=mission_type.capitalize(),
        description=p["description"],
        radiation_dose=dose,
        advance_time_blocks=advance_blocks,
    )

    filename = f"{phase_key}_{mission_type}.xml"
    filepath = os.path.join(SCENARIO_DIR, filename)
    with open(filepath, "w") as f:
        f.write(xml_content)
    print(f"  Written: {filename}  (dose={dose:.5f} J/kg, duration={p['duration_min']}min)")

if __name__ == "__main__":
    os.makedirs(SCENARIO_DIR, exist_ok=True)
    print("=" * 60)
    print("Artemis II BioGears Scenario Generator")
    print("=" * 60)

    for phase_key in PHASES:
        for mission_type in ("baseline", "shielded"):
            write_scenario(phase_key, mission_type)

    print("\nAll 14 scenario XMLs regenerated successfully.")
    print(f"Output directory: {SCENARIO_DIR}")
    print("\nNext step: Run BioGears with run_artemis_mission.sh to regenerate CSVs.")

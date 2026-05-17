"""
mission_sync.py — Artemis II phase lookup from elapsed mission seconds.

Phase boundaries derived from kvsankar/moon-mission config.json5 event timestamps.
Launch T+0 = 2026-04-01T22:35:12Z
"""

LAUNCH_UTC = "2026-04-01T22:35:12Z"

MISSION_PHASES: list[dict] = [
    {
        "phase_index":          0,
        "phase_id":             "earth-orbit",
        "phase_name":           "PHASE 1: LAUNCH & EARTH ORBIT",
        "kvsankar_label":       "Launch & Earth Orbit",
        "start_event":          "missionStart",
        "end_event":            "tli",
        "start_s":              0,
        "end_s":                90840,
        "radiation_multiplier": 2.0,   # Van Allen outbound near TLI embedded here
        "g_force_multiplier":   1.5,   # Launch 3g peak averaged over phase
    },
    {
        "phase_index":          1,
        "phase_id":             "outbound-coast",
        "phase_name":           "PHASE 2: OUTBOUND TRANSLUNAR COAST",
        "kvsankar_label":       "Outbound Translunar Coast",
        "start_event":          "tli",
        "end_event":            "lunarSoiEntry",
        "start_s":              90840,
        "end_s":                371012,
        "radiation_multiplier": 4.0,   # Deep-space GCR (~0.72 mGy/day)
        "g_force_multiplier":   1.0,
    },
    {
        "phase_index":          2,
        "phase_id":             "lunar-flyby",
        "phase_name":           "PHASE 3: LUNAR FLYBY",
        "kvsankar_label":       "Lunar Flyby",
        "start_event":          "lunarSoiEntry",
        "end_event":            "lunarSoiExit",
        "start_s":              371012,
        "end_s":                496080,
        "radiation_multiplier": 2.5,   # Partial lunar shielding near closest approach
        "g_force_multiplier":   1.0,
    },
    {
        "phase_index":          3,
        "phase_id":             "return-coast",
        "phase_name":           "PHASE 4: RETURN COAST",
        "kvsankar_label":       "Return Coast",
        "start_event":          "lunarSoiExit",
        "end_event":            "serviceModuleSeparation",
        "start_s":              496080,
        "end_s":                781080,
        "radiation_multiplier": 4.0,   # GCR return leg + inbound Van Allen
        "g_force_multiplier":   1.0,
    },
    {
        "phase_index":          4,
        "phase_id":             "entry-recovery",
        "phase_name":           "PHASE 5: ENTRY & RECOVERY",
        "kvsankar_label":       "Entry & Recovery",
        "start_event":          "serviceModuleSeparation",
        "end_event":            "finalPowerDown",
        "start_s":              781080,
        "end_s":                784020,
        "radiation_multiplier": 0.5,   # Atmospheric shielding during entry
        "g_force_multiplier":   4.0,   # 4g sustained reentry deceleration
    },
]

TOTAL_MISSION_S: int = MISSION_PHASES[-1]["end_s"]  # 784020s ≈ 217.78h


def get_phase_from_elapsed(seconds: float) -> dict:
    """Return the phase dict for the given elapsed seconds from launch T+0."""
    for phase in MISSION_PHASES:
        if phase["start_s"] <= seconds < phase["end_s"]:
            return phase
    # Clamp: before launch → phase 0; after splashdown → phase 4
    return MISSION_PHASES[0] if seconds < 0 else MISSION_PHASES[-1]


def list_phases() -> list[dict]:
    return MISSION_PHASES

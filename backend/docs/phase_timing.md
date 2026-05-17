# Artemis II Phase Timing Reference

**Launch T+0:** 2026-04-01T22:35:12Z  
**Source of truth:** `artemis2-ui/assets/artemis2/data/config.json5`  
**Runtime lookup:** `backend/mission_sync.py → get_phase_from_elapsed(seconds)`

---

## Phase Table

| # | Phase Name | Start Event | End Event | Start (T+s) | End (T+s) | Duration (h) | Rad ×| g ×|
|---|-----------|-------------|-----------|-------------|-----------|-------------|------|-----|
| 1 | LAUNCH & EARTH ORBIT | missionStart | tli | 0 | 90,840 | 25.23 | 2.0 | 1.5 |
| 2 | OUTBOUND TRANSLUNAR COAST | tli | lunarSoiEntry | 90,840 | 371,012 | 77.83 | 4.0 | 1.0 |
| 3 | LUNAR FLYBY | lunarSoiEntry | lunarSoiExit | 371,012 | 496,080 | 34.74 | 2.5 | 1.0 |
| 4 | RETURN COAST | lunarSoiExit | serviceModuleSeparation | 496,080 | 781,080 | 79.17 | 4.0 | 1.0 |
| 5 | ENTRY & RECOVERY | serviceModuleSeparation | finalPowerDown | 781,080 | 784,020 | 0.82 | 0.5 | 4.0 |

**Total mission: ~217.78h**

---

## Named Events (from config.json5)

| Event Key | UTC Timestamp | T+ (s) | Phase |
|-----------|--------------|--------|-------|
| missionStart | 2026-04-01T22:35:12Z | 0 | Phase 1 start |
| tli | 2026-04-02T23:49:12Z | 90,840 | Phase 1→2 boundary |
| lunarSoiEntry | 2026-04-06T22:28:32Z | 371,012 | Phase 2→3 boundary |
| closestApproach | 2026-04-06T23:01:00Z | ~372,948 | Phase 3 midpoint |
| lunarSoiExit | 2026-04-07T16:22:32Z | 496,080 | Phase 3→4 boundary |
| serviceModuleSeparation | 2026-04-10T23:31:12Z | 781,080 | Phase 4→5 boundary |
| entryInterface | 2026-04-10T23:53:00Z | ~782,388 | Phase 5 (4g onset) |
| splashdown | 2026-04-11T00:07:00Z | ~783,228 | Phase 5 (recovery) |
| finalPowerDown | 2026-04-11T00:22:12Z | 784,020 | Phase 5 end |

---

## Phase Count Change: 7 → 5

### Phases removed

| Old Phase | Reason | Absorbed Into |
|-----------|--------|---------------|
| PHASE 2: OUTBOUND VAN ALLEN (1h) | Van Allen transit is part of earth-orbit departure; kvsankar does not mark it as a separate phase boundary | PHASE 1: LAUNCH & EARTH ORBIT |
| PHASE 6: INBOUND VAN ALLEN (1h) | Van Allen transit on return is embedded in return coast; physiological effects modeled via higher `radiation_multiplier` on Phase 4 | PHASE 4: RETURN COAST |

### Phases renamed

| Old Name | New Name | Note |
|----------|----------|------|
| PHASE 1: LEO/HEO | PHASE 1: LAUNCH & EARTH ORBIT | Matches kvsankar label; duration extended 24h→25.23h to include Van Allen outbound |
| PHASE 3: TRANS-LUNAR COAST | PHASE 2: OUTBOUND TRANSLUNAR COAST | Renumbered; duration 72h→77.83h to include Van Allen outbound exit |
| PHASE 4: LUNAR FLYBY | PHASE 3: LUNAR FLYBY | Renumbered; duration 2h→34.74h to match full lunarSoiEntry–lunarSoiExit window |
| PHASE 5: TRANS-EARTH COAST | PHASE 4: RETURN COAST | Renumbered; duration 72h→79.17h to include inbound Van Allen |
| PHASE 7: REENTRY | PHASE 5: ENTRY & RECOVERY | Renumbered; duration 1h→0.82h from actual CSM-sep to finalPowerDown |

---

## Ambiguities

- **Closest approach** (T+372,948s) is not a phase boundary in kvsankar — it is a `timelinePhases.items` event within Phase 3. The physiological alertness bump is modeled in `PHASE_EVENTS` at `time_frac=0.500`.
- **Van Allen boundaries** are not explicitly timestamped in config.json5. The radiation multipliers (×2 for Phase 1, ×4 for Phase 4) approximate the increased dose during belt transit.
- **serviceModuleSeparation** is used as the Phase 4→5 boundary because it is the last definitively timestamped event before entry interface; entryInterface itself is ~20 min later (T+782,388s).
- **Phase 5 duration** (2940s = 49 min) is unusually short. If BioGears CSV `Phase7_Reentry_results.csv` does not exist, the phase is skipped — this is logged by the backend as a missing-file warning, not an error.

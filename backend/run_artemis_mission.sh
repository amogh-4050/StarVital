#!/bin/bash

# Configuration
MISSION_TYPE=${1:-"baseline"} # 'baseline' or 'protected'
BACKEND_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )"
PROJECT_ROOT="$(dirname "$BACKEND_DIR")"
# Actual project root is one level up from Astronaut-Digital-Twin
TRUE_ROOT="$(dirname "$PROJECT_ROOT")"
BIOGEARS_DIR="$TRUE_ROOT/Biogears-8.2.0-Linux"
OUTPUT_BASE="$BACKEND_DIR/mission_results"
SCENARIO_SRC="$BACKEND_DIR/scenarios"

# Verify BioGears Directory
if [ ! -d "$BIOGEARS_DIR" ]; then
    echo "Error: BioGears directory not found at $BIOGEARS_DIR"
    exit 1
fi

mkdir -p "$OUTPUT_BASE"
mkdir -p "$BIOGEARS_DIR/Scenarios/Artemis"
mkdir -p "$BIOGEARS_DIR/states/Artemis"

# Mission Phases (Order is critical for state handover)
phases=(    
    "Phase1_LEO"
    "Phase2_VanAllenOut"
    "Phase3_TransLunar"
    "Phase4_LunarFlyby"
    "Phase5_TransEarth"
    "Phase6_VanAllenIn"
    "Phase7_Reentry"
)

echo "========================================================="
echo "ARTEMIS II 7-PHASE MISSION RUNNER ($MISSION_TYPE)"
echo "========================================================="

PREVIOUS_STATE=""

for phase in "${phases[@]}"; do
    scenario_file="${phase}_${MISSION_TYPE}.xml"
    src_xml="$SCENARIO_SRC/$scenario_file"
    tmp_xml="$BIOGEARS_DIR/Scenarios/Artemis/$scenario_file"
    
    echo "---------------------------------------------------------"
    echo "Running Phase: $phase"
    echo "---------------------------------------------------------"
    
    if [ ! -f "$src_xml" ]; then
        echo "Error: Scenario file $src_xml not found."
        exit 1
    fi

    # Handle state chaining: Phase 1 starts from a patient file; subsequent phases
    # load the saved engine state. BioGears uses EngineStateFile (root-level element),
    # NOT StateFile inside InitialParameters — that element doesn't exist in the schema.
    if [ -z "$PREVIOUS_STATE" ]; then
        INITIAL_PARAMS="<InitialParameters><PatientFile>StandardMale.xml</PatientFile></InitialParameters>"
    else
        # EngineStateFile path is relative to BioGears working dir; states save under states/ (lowercase)
        INITIAL_PARAMS="<EngineStateFile>states/Artemis/${PREVIOUS_STATE}</EngineStateFile>"
    fi

    # Create temporary XML with the correct initial state element
    sed "s|__INITIAL_PARAMETERS__|$INITIAL_PARAMS|g" "$src_xml" > "$tmp_xml"

    # Run BioGears Scenario (pipefail so tee doesn't mask bg-scenario exit code)
    cd "$BIOGEARS_DIR"
    set -o pipefail
    ./bin/bg-scenario scenario "Artemis/$scenario_file" 2>&1 | tee "$OUTPUT_BASE/${phase}.log"
    bg_exit=${PIPESTATUS[0]}
    set +o pipefail
    if [ $bg_exit -ne 0 ]; then
        echo "Error: bg-scenario exited with code $bg_exit for $phase."
        exit 1
    fi

    # Locate and move result file
    result_name="${phase}_${MISSION_TYPE}Results.csv"
    if [ -f "Scenarios/Artemis/$result_name" ]; then
        mv "Scenarios/Artemis/$result_name" "$OUTPUT_BASE/${phase}_results.csv"
        echo "Phase complete. Results moved."
    else
        echo "Error: Result CSV not found for $phase."
        exit 1
    fi

    PREVIOUS_STATE="${phase}_${MISSION_TYPE}_EndState.xml"

    # Verify the state file was written before chaining to next phase
    if [ "$phase" != "Phase7_Reentry" ] && [ ! -f "states/Artemis/${PREVIOUS_STATE}" ]; then
        echo "Error: State file states/Artemis/${PREVIOUS_STATE} not created. Scenario may not have completed."
        exit 1
    fi
done

echo "========================================================="
echo "7-Phase Mission Simulation Complete."
echo "Results available in $OUTPUT_BASE"
echo "========================================================="

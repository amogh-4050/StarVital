#!/bin/bash

# Configuration
MISSION_TYPE=${1:-"baseline"} # 'baseline' or 'shielded'
BACKEND_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )"
PROJECT_ROOT="$(dirname "$BACKEND_DIR")"
BIOGEARS_DIR="$PROJECT_ROOT/../Biogears-8.2.0-Linux"
OUTPUT_BASE="$BACKEND_DIR/mission_results"
SCENARIO_SRC="$PROJECT_ROOT/Artemis-Lunar-Mission"

# Verify BioGears Directory
if [ ! -d "$BIOGEARS_DIR" ]; then
    echo "Error: BioGears directory not found at $BIOGEARS_DIR"
    exit 1
fi

mkdir -p "$OUTPUT_BASE"
mkdir -p "$BIOGEARS_DIR/Scenarios/Artemis"
mkdir -p "$BIOGEARS_DIR/States/Artemis"

# Mission Phases (Order is critical for state handover)
phases=(
    "Phase1_LEO"
    "Phase2_OutboundVanAllen"
    "Phase3_TransLunarCoast"
    "Phase4_LunarFlyby"
    "Phase5_TransEarthCoast"
    "Phase6_InboundVanAllen"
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

    # Handle InitialParameters (State Handover)
    if [ -z "$PREVIOUS_STATE" ]; then
        # First Phase: Start with standard patient
        INITIAL_PARAMS="<InitialParameters><PatientFile>StandardMale.xml</PatientFile></InitialParameters>"
    else
        # Subsequent Phases: Start from previous state
        # State path must be relative to BioGears root or absolute. 
        # SerializeStateData saves relative to 'States/' if specified as 'Artemis/...'
        INITIAL_PARAMS="<InitialParameters><StateFile>Artemis/${PREVIOUS_STATE}</StateFile></InitialParameters>"
    fi

    # Create temporary XML with the correct InitialParameters
    sed "s|__INITIAL_PARAMETERS__|$INITIAL_PARAMS|g" "$src_xml" > "$tmp_xml"

    # Run BioGears Scenario
    cd "$BIOGEARS_DIR"
    ./bin/bg-scenario scenario "Artemis/$scenario_file" 2>&1 | tee "$OUTPUT_BASE/${phase}.log"
    
    # Locate and move result file
    # BioGears typically saves results as 'Artemis/<ScenarioName>Results.csv' relative to Scenarios/
    result_name="${phase}_${MISSION_TYPE}Results.csv"
    if [ -f "Scenarios/Artemis/$result_name" ]; then
        mv "Scenarios/Artemis/$result_name" "$OUTPUT_BASE/${phase}_results.csv"
        echo "Phase complete. Results moved."
    else
        echo "Error: Result CSV not found for $phase."
        exit 1
    fi

    # Update state for next phase
    PREVIOUS_STATE="${phase}_${MISSION_TYPE}_EndState.xml"
done

echo "========================================================="
echo "7-Phase Mission Simulation Complete."
echo "Results available in $OUTPUT_BASE"
echo "========================================================="

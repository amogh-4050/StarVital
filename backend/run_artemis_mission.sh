#!/bin/bash

# Get the directory where this script is located
BACKEND_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )"
PROJECT_ROOT="$(dirname "$BACKEND_DIR")"
# BioGears is expected to be in the same parent directory as Astronaut-Digital-Twin
BIOGEARS_DIR="$PROJECT_ROOT/../Biogears-8.2.0-Linux"
OUTPUT_BASE="$BACKEND_DIR/mission_results"
SCENARIO_SRC="$PROJECT_ROOT/../Artemis-Lunar-Mission"

mkdir -p "$OUTPUT_BASE"

# Ensure scenarios are in the BioGears Scenarios directory
# BioGears prepends 'Scenarios/' to the scenario argument
mkdir -p "$BIOGEARS_DIR/Scenarios/Artemis"
cp "$SCENARIO_SRC"/*.xml "$BIOGEARS_DIR/Scenarios/Artemis/"

# Navigate to BioGears root directory
if [ -d "$BIOGEARS_DIR" ]; then
    cd "$BIOGEARS_DIR"
else
    echo "Error: BioGears directory not found at $BIOGEARS_DIR"
    exit 1
fi

echo "========================================================="
echo "ARTEMIS II LUNAR MISSION SIMULATION RUNNER"
echo "========================================================="

# Mission Phases (Relative to the 'Scenarios' directory in BioGears root)
phases=("Artemis/file_1_leo_heo" "Artemis/file_2_van_allen_transit" "Artemis/file_3_lunar_transit" "Artemis/file_4_lunar_flyby" "Artemis/file_5_return_transit")

for phase_rel in "${phases[@]}"; do
    phase_name=$(basename "$phase_rel")
    
    echo "---------------------------------------------------------"
    echo "Running Phase: $phase_name"
    echo "---------------------------------------------------------"

    # Run BioGears Scenario
    # Format: ./bin/bg-scenario scenario <PathRelativeToScenariosFolder>
    ./bin/bg-scenario scenario "$phase_rel.xml" 2>&1 | tee "$OUTPUT_BASE/$phase_name.log"
    
    # Locate result file
    # BioGears saves Results.csv in the same folder as the XML
    result_file="Scenarios/$phase_rel""Results.csv"
    
    if [ -f "$result_file" ]; then
        echo "Phase complete. Moving results to backend/mission_results/..."
        mv "$result_file" "$OUTPUT_BASE/${phase_name}_results.csv"
    else
        # Fallback: check current dir
        if [ -f "${phase_name}Results.csv" ]; then
             mv "${phase_name}Results.csv" "$OUTPUT_BASE/${phase_name}_results.csv"
        else
            echo "Error: Result CSV not found for $phase_name."
        fi
    fi
done

echo "========================================================="
echo "Mission Simulation Complete."
echo "Results available in $OUTPUT_BASE"
echo "========================================================="

cd "$BACKEND_DIR"
ls -lh "$OUTPUT_BASE"

#!/bin/bash

# Get the directory where this script is located
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
# BioGears is expected to be in the same parent directory as Astronaut-Digital-Twin
BIOGEARS_DIR="$PROJECT_ROOT/../Biogears-8.2.0-Linux"

# Navigate to BioGears directory
if [ -d "$BIOGEARS_DIR" ]; then
    cd "$BIOGEARS_DIR"
else
    echo "Error: BioGears directory not found at $BIOGEARS_DIR"
    exit 1
fi

echo "---------------------------------------------------------"
echo "1. Running BioGears Physiology Engine Simulation..."
echo "---------------------------------------------------------"

# Running the Cardiovascular-focused how-to (Hemorrhage simulation)
# This simulates a real physiological event (bleeding and recovery)
./bin/howtos/howto-hemorrhage > "$SCRIPT_DIR/biogears_run.log" 2>&1

echo "BioGears Simulation Complete. Results saved to HowToHemorrhage.csv"

# Copy the fresh results for analysis
if [ -f "HowToHemorrhage.csv" ]; then
    cp HowToHemorrhage.csv "$SCRIPT_DIR/simulation_results.csv"
else
    echo "Error: HowToHemorrhage.csv not found in BioGears directory."
    exit 1
fi

echo "---------------------------------------------------------"
echo "2. Running Astronaut Cardiovascular Digital Twin Pipeline..."
echo "---------------------------------------------------------"

# Run the digital twin analysis
# We point it to the fresh simulation data
cd "$SCRIPT_DIR"
python3 cv_digital_twin.py

echo "---------------------------------------------------------"
echo "Pipeline Execution Finished."
echo "Check $SCRIPT_DIR for outputs."
echo "---------------------------------------------------------"

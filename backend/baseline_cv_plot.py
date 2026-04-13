import pandas as pd
import matplotlib.pyplot as plt

# Load BioGears dataset
file_path = "CardiovascularValidationResults.csv"
df = pd.read_csv(file_path)

# Extract cardiovascular signals
cv_data = df[[
    "Time(s)",
    "HeartRate(1/min)",
    "MeanArterialPressure(mmHg)",
    "SystolicArterialPressure(mmHg)",
    "DiastolicArterialPressure(mmHg)"
]].copy()

print("Dataset loaded successfully")
print(cv_data.head())

# ------------------------------
# Baseline Plots
# ------------------------------

plt.figure()
plt.plot(cv_data["Time(s)"], cv_data["HeartRate(1/min)"], label="Baseline HR")
plt.xlabel("Time (s)")
plt.ylabel("Heart Rate (bpm)")
plt.title("Baseline Heart Rate Simulation (BioGears)")
plt.grid(True)
plt.legend()

plt.figure()
plt.plot(cv_data["Time(s)"], cv_data["MeanArterialPressure(mmHg)"], label="Baseline MAP")
plt.xlabel("Time (s)")
plt.ylabel("Mean Arterial Pressure (mmHg)")
plt.title("Baseline Blood Pressure Simulation (BioGears)")
plt.grid(True)
plt.legend()

# ------------------------------
# Synthetic Radiation Event
# ------------------------------

# Copy baseline signals
cv_data["HR_radiation"] = cv_data["HeartRate(1/min)"]
cv_data["MAP_radiation"] = cv_data["MeanArterialPressure(mmHg)"]

# Define radiation event window
event_start = int(len(cv_data) * 0.4)
event_end = int(len(cv_data) * 0.5)

print(f"Radiation event from index {event_start} to {event_end}")

# Apply stress response
cv_data.loc[event_start:event_end, "HR_radiation"] *= 1.15
cv_data.loc[event_start:event_end, "MAP_radiation"] *= 1.10

# ------------------------------
# Comparison Plots
# ------------------------------

plt.figure()
plt.plot(cv_data["Time(s)"], cv_data["HeartRate(1/min)"], label="Baseline")
plt.plot(cv_data["Time(s)"], cv_data["HR_radiation"], label="Radiation Stress")
plt.xlabel("Time (s)")
plt.ylabel("Heart Rate (bpm)")
plt.title("Heart Rate Response to Radiation Event")
plt.legend()
plt.grid(True)

plt.figure()
plt.plot(cv_data["Time(s)"], cv_data["MeanArterialPressure(mmHg)"], label="Baseline")
plt.plot(cv_data["Time(s)"], cv_data["MAP_radiation"], label="Radiation Stress")
plt.xlabel("Time (s)")
plt.ylabel("Mean Arterial Pressure (mmHg)")
plt.title("Blood Pressure Response to Radiation Event")
plt.legend()
plt.grid(True)

plt.show()  
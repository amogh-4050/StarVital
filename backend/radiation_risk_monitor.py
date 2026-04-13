import pandas as pd
import matplotlib.pyplot as plt

# ------------------------------
# Load BioGears dataset
# ------------------------------

file_path = "CardiovascularValidationResults.csv"
df = pd.read_csv(file_path)

cv_data = df[[
    "Time(s)",
    "HeartRate(1/min)",
    "MeanArterialPressure(mmHg)"
]].copy()

print("Dataset loaded")

# ------------------------------
# Create radiation response model
# ------------------------------

cv_data["HR_radiation"] = cv_data["HeartRate(1/min)"]
cv_data["MAP_radiation"] = cv_data["MeanArterialPressure(mmHg)"]

event_start = int(len(cv_data) * 0.4)
event_end = int(len(cv_data) * 0.5)

print(f"Radiation event window: {event_start} → {event_end}")

cv_data.loc[event_start:event_end, "HR_radiation"] *= 1.15
cv_data.loc[event_start:event_end, "MAP_radiation"] *= 1.10

# ------------------------------
# Risk detection
# ------------------------------

HR_THRESHOLD = 100
MAP_THRESHOLD = 120

cv_data["HR_risk"] = cv_data["HR_radiation"] > HR_THRESHOLD
cv_data["MAP_risk"] = cv_data["MAP_radiation"] > MAP_THRESHOLD

risk_events = cv_data[(cv_data["HR_risk"]) | (cv_data["MAP_risk"])]

print("Number of risk events detected:", len(risk_events))

# ------------------------------
# Plot heart rate with alerts
# ------------------------------

plt.figure()

plt.plot(cv_data["Time(s)"], cv_data["HeartRate(1/min)"], label="Baseline")
plt.plot(cv_data["Time(s)"], cv_data["HR_radiation"], label="Radiation Stress")

plt.scatter(
    risk_events["Time(s)"],
    risk_events["HR_radiation"],
    color="red",
    label="Risk Alert",
)

plt.xlabel("Time (s)")
plt.ylabel("Heart Rate (bpm)")
plt.title("Heart Rate Risk Monitoring")
plt.legend()
plt.grid(True)

# ------------------------------
# Plot blood pressure with alerts
# ------------------------------

plt.figure()

plt.plot(cv_data["Time(s)"], cv_data["MeanArterialPressure(mmHg)"], label="Baseline")
plt.plot(cv_data["Time(s)"], cv_data["MAP_radiation"], label="Radiation Stress")

plt.scatter(
    risk_events["Time(s)"],
    risk_events["MAP_radiation"],
    color="red",
    label="Risk Alert",
)

plt.xlabel("Time (s)")
plt.ylabel("Mean Arterial Pressure (mmHg)")
plt.title("Blood Pressure Risk Monitoring")
plt.legend()
plt.grid(True)

plt.show()
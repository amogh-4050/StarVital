export interface SimulationData {
  Time: number;
  HeartRate: number;
  MAP: number;
  Absorbed_Dose: number;
  HR_filtered: number;
  MAP_filtered: number;
  Risk_Level: "Normal" | "Yellow: Caution" | "Red: Critical";
  
  // New Parameters
  Systolic?: number;
  Diastolic?: number;
  BloodVolume?: number;
  CardiacOutput?: number;

  // Monte Carlo bounds (optional)
  HR_upper?: number;
  HR_lower?: number;
  MAP_upper?: number;
  MAP_lower?: number;
}

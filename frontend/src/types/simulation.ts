export interface SimulationData {
  Time: number;
  Mission_Phase?: string;
  Time_To_Critical_HR?: number;
  HeartRate: number;
  MAP: number;
  Systolic?: number;
  Diastolic?: number;
  BloodVolume?: number;
  CardiacOutput?: number;
  Absorbed_Dose: number;
  HR_filtered: number;
  MAP_filtered: number;
  Resp_filtered: number;
  SpO2_filtered: number;
  Risk_Level: string;
  HR_upper?: number;
  HR_lower?: number;
  MAP_upper?: number;
  MAP_lower?: number;
}

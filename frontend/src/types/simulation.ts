export interface SimulationData {
  Time: number;
  Mission_Phase?: string;
  Mission_Time_h?: number;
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
  Norepinephrine?: number;
  Caloric_Expenditure?: number;
  Caloric_Intake?: number;
  Caloric_Balance?: number;
  Hydration_mL?: number;
  Hydration_Status?: string;
}

export type EventCategory = 'action' | 'insult' | 'intervention';

export interface MissionEvent {
  phase: string;
  label: string;
  category: EventCategory;
  detail: string;
  time_frac: number;
  mission_time_h: number;
}

export interface VerificationCriterion {
  label: string;
  value: number;
  threshold: number;
  op: '<' | '>';
  passed: boolean;
}

export interface PhaseVerification {
  phase: string;
  passed: boolean;
  criteria: VerificationCriterion[];
}

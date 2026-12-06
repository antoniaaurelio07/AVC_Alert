export enum AlertStatus {
  GERADO = 'Gerado',
  ENVIADO = 'Enviado',
  RECEBIDO = 'Recebido pelo Hospital',
  EM_ATENDIMENTO = 'Em Atendimento',
  CANCELADO_FALSO_POSITIVO = 'Cancelado por Falso Positivo',
}

export type CameraKind = 'webcam' | 'usb' | 'ip_rtsp' | 'wifi_smart' | 'file';

export interface CameraSource {
  id: string;
  name: string;
  kind: CameraKind;
  locationLabel: string;
  streamUrl?: string;
  deviceId?: string;
  active: boolean;
  edgeFilterEnabled: boolean;
  addedAt: string;
}

export interface EmergencyContact {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  channel: 'SMS' | 'Chamada' | 'App';
}

export interface DetectionConfig {
  facialAsymmetry: boolean;
  armDrop: boolean;
  balanceLoss: boolean;
  fallDetection: boolean;
  fainting: boolean;
  respiratoryDistress: boolean;
}

export interface PatientProfile {
  fullName: string;
  age: number;
  bloodType: string;
  medicalNotes: string;
  address: string;
  latitude: number;
  longitude: number;
  authorizeImageDispatch: boolean;
  preAlertWindowSec: number;
  detectionConfig: DetectionConfig;
  contacts: EmergencyContact[];
}

export interface HospitalUnit {
  id: string;
  name: string;
  address: string;
  phone: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  estimatedMinutes: number;
  avcReady: boolean;
  hasThrombolysis: boolean;
  hasNeurology24h: boolean;
  channelOnline: boolean;
  source: 'osm' | 'registry';
}

export interface SignalFinding {
  detected: boolean;
  confidence: number;
  note: string;
}

export interface AiFrameAnalysis {
  personDetected: boolean;
  triggerReason: string;
  facialAsymmetry: SignalFinding;
  armDrop: SignalFinding;
  balanceLoss: SignalFinding;
  otherEmergency: {
    detected: boolean;
    type: string;
    confidence: number;
    note: string;
  };
  overallSeverity: 'normal' | 'suspected' | 'critical';
  overallConfidence: number;
  clinicalSummary: string;
  analyzedAt: string;
  inferenceTimeMs: number;
}

export interface AlertStatusEntry {
  status: AlertStatus;
  timestamp: string;
  actor: string;
  note?: string;
}

export interface ContactNotificationLog {
  contactName: string;
  phone: string;
  channel: 'SMS' | 'Chamada' | 'App';
  status: 'Enviado' | 'Falha';
  sentAt: string;
}

export interface EmergencyAlert {
  id: string;
  createdAt: string;
  updatedAt: string;
  patientName: string;
  patientAge: number;
  medicalNotes: string;
  latitude: number;
  longitude: number;
  address: string;
  signalType: string;
  confidence: number;
  severity: 'suspected' | 'critical';
  clinicalSummary: string;
  snapshotDataUrl?: string;
  snapshotAuthorized: boolean;
  primaryHospitalId: string;
  primaryHospitalName: string;
  routedHospitalId: string;
  routedHospitalName: string;
  backupHospitals: {
    id: string;
    name: string;
    distanceKm: number;
    estimatedMinutes: number;
  }[];
  failoverTriggered: boolean;
  failoverReason?: string;
  dispatchLatencyMs: number;
  status: AlertStatus;
  statusHistory: AlertStatusEntry[];
  contactNotifications: ContactNotificationLog[];
}

export interface TempCaptureRecord {
  id: string;
  cameraId: string;
  cameraName: string;
  capturedAt: string;
  expiresAt: string;
  reason: string;
  sizeKb: number;
  previewDataUrl?: string;
}

export interface AppServerState {
  profile: PatientProfile;
  cameras: CameraSource[];
  alerts: EmergencyAlert[];
  tempCaptures: TempCaptureRecord[];
  simulatedOfflineHospitalIds: string[];
}

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Camera,
  Video,
  Upload,
  ShieldCheck,
  AlertTriangle,
  Activity,
  PhoneCall,
  MapPin,
  Plus,
  Trash2,
  XCircle,
  CheckCircle2,
  Play,
  Square,
  RefreshCw,
} from 'lucide-react';
import {
  AiFrameAnalysis,
  CameraKind,
  CameraSource,
  EmergencyAlert,
  HospitalUnit,
  PatientProfile,
} from '../types';

interface MonitorViewProps {
  profile: PatientProfile;
  cameras: CameraSource[];
  hospitals: HospitalUnit[];
  latestAlert: EmergencyAlert | null;
  onAddCamera: (cam: {
    name: string;
    kind: CameraKind;
    locationLabel: string;
    streamUrl?: string;
    deviceId?: string;
  }) => Promise<void>;
  onDeleteCamera: (id: string) => Promise<void>;
  onRecordCapture: (payload: {
    cameraId: string;
    cameraName: string;
    reason: string;
    previewDataUrl?: string;
  }) => Promise<void>;
  onDispatchAlert: (payload: {
    signalType: string;
    confidence: number;
    severity: 'suspected' | 'critical';
    clinicalSummary: string;
    snapshotDataUrl?: string;
  }) => Promise<EmergencyAlert>;
  onRefreshHospitals: () => Promise<void>;
  externalSosTrigger: number;
}

interface EdgeTelemetry {
  motionScore: number;
  presenceRatio: number;
  postureDropScore: number;
  personLikelyPresent: boolean;
  triggerActive: boolean;
  edgeModeLabel: string;
}

export const MonitorView: React.FC<MonitorViewProps> = ({
  profile,
  cameras,
  hospitals,
  latestAlert,
  onAddCamera,
  onDeleteCamera,
  onRecordCapture,
  onDispatchAlert,
  onRefreshHospitals,
  externalSosTrigger,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const uploadedImageRef = useRef<HTMLImageElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const edgeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevFrameRef = useRef<Uint8ClampedArray | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [selectedCameraId, setSelectedCameraId] = useState<string>(cameras[0]?.id ?? 'cam-local-default');
  const [localDevices, setLocalDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [sourceMode, setSourceMode] = useState<'webcam' | 'file_video' | 'file_image' | 'rtsp_notice'>('webcam');
  const [uploadedFileUrl, setUploadedFileUrl] = useState<string | null>(null);

  const [monitoringActive, setMonitoringActive] = useState<boolean>(false);
  const [autoAiEnabled, setAutoAiEnabled] = useState<boolean>(true);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [edgeTelemetry, setEdgeTelemetry] = useState<EdgeTelemetry>({
    motionScore: 0,
    presenceRatio: 0,
    postureDropScore: 0,
    personLikelyPresent: false,
    triggerActive: false,
    edgeModeLabel: 'Repouso (Baixo Consumo)',
  });

  const [analyzingAi, setAnalyzingAi] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [lastAnalysis, setLastAnalysis] = useState<AiFrameAnalysis | null>(null);

  // RF05: Temporal Pre-Alert Validation state
  const [preAlertCountdown, setPreAlertCountdown] = useState<number | null>(null);
  const [pendingEmergency, setPendingEmergency] = useState<{
    signalType: string;
    confidence: number;
    severity: 'suspected' | 'critical';
    clinicalSummary: string;
    snapshotDataUrl?: string;
  } | null>(null);
  const [dispatchingAlert, setDispatchingAlert] = useState<boolean>(false);
  const [dispatchFeedback, setDispatchFeedback] = useState<string | null>(null);

  // Add external camera modal/panel
  const [showAddCamera, setShowAddCamera] = useState<boolean>(false);
  const [newCamName, setNewCamName] = useState<string>('');
  const [newCamKind, setNewCamKind] = useState<CameraKind>('ip_rtsp');
  const [newCamLocation, setNewCamLocation] = useState<string>('Quarto');
  const [newCamUrl, setNewCamUrl] = useState<string>('');
  const [addingCamError, setAddingCamError] = useState<string | null>(null);

  const selectedCamera = cameras.find((c) => c.id === selectedCameraId) ?? cameras[0];
  const lastAutoAnalyzeTimeRef = useRef<number>(0);

  // Enumerate connected USB / Webcam / Mobile cameras (RF01)
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      setLocalDevices(videoInputs);
      if (!selectedDeviceId && videoInputs.length > 0) {
        setSelectedDeviceId(videoInputs[0].deviceId);
      }
    } catch {
      // Permissions may not be granted yet
    }
  }, [selectedDeviceId]);

  useEffect(() => {
    refreshDevices();
  }, [refreshDevices]);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current && sourceMode === 'webcam') {
      videoRef.current.srcObject = null;
    }
  }, [sourceMode]);

  const startWebcamMonitoring = async () => {
    setCameraError(null);
    setSourceMode('webcam');
    stopCameraStream();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'O navegador atual não permite acesso direto à câmara. Utilize o carregamento de vídeo ou imagem abaixo.'
      );
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        video: selectedDeviceId
          ? { deviceId: { exact: selectedDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setMonitoringActive(true);
      await refreshDevices();
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Permissão de câmara recusada. Autorize a câmara no navegador ou carregue um vídeo/foto para teste.'
          : 'Não foi possível ligar à câmara selecionada. Pode carregar um vídeo ou fotografia do dispositivo.';
      setCameraError(msg);
      setMonitoringActive(false);
    }
  };

  const stopMonitoring = () => {
    stopCameraStream();
    setMonitoringActive(false);
    setEdgeTelemetry({
      motionScore: 0,
      presenceRatio: 0,
      postureDropScore: 0,
      personLikelyPresent: false,
      triggerActive: false,
      edgeModeLabel: 'Desligado',
    });
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Capture current visual frame (video or uploaded image) as JPEG base64
  const captureCurrentFrameDataUrl = useCallback((): string | null => {
    const canvas = captureCanvasRef.current;
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    if (sourceMode === 'file_image' && uploadedImageRef.current && uploadedImageRef.current.complete) {
      const img = uploadedImageRef.current;
      canvas.width = Math.min(960, img.naturalWidth || 640);
      canvas.height = Math.round((canvas.width / (img.naturalWidth || 640)) * (img.naturalHeight || 480));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.85);
    }

    if (videoRef.current && videoRef.current.readyState >= 2) {
      const vid = videoRef.current;
      canvas.width = Math.min(960, vid.videoWidth || 640);
      canvas.height = Math.round((canvas.width / (vid.videoWidth || 640)) * (vid.videoHeight || 480));
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.85);
    }

    return null;
  }, [sourceMode]);

  // Begin RF05 Temporal Pre-Alert Validation Countdown
  const startPreAlertValidation = useCallback(
    (emergencyData: {
      signalType: string;
      confidence: number;
      severity: 'suspected' | 'critical';
      clinicalSummary: string;
      snapshotDataUrl?: string;
    }) => {
      if (pendingEmergency || dispatchingAlert) return;
      setPendingEmergency(emergencyData);
      setPreAlertCountdown(profile.preAlertWindowSec);
      setDispatchFeedback(null);
    },
    [pendingEmergency, dispatchingAlert, profile.preAlertWindowSec]
  );

  // Handle top-bar SOS button trigger
  useEffect(() => {
    if (externalSosTrigger > 0) {
      const snap = captureCurrentFrameDataUrl() ?? undefined;
      startPreAlertValidation({
        signalType: 'Botão de Emergência Manual (SOS)',
        confidence: 100,
        severity: 'critical',
        clinicalSummary: 'Alerta acionado manualmente pelo utilizador ou cuidador no painel principal.',
        snapshotDataUrl: snap,
      });
    }
  }, [externalSosTrigger, captureCurrentFrameDataUrl, startPreAlertValidation]);

  // Execute Gemini Vision Analysis on a single edge-captured frame (RF03, RF04)
  const analyzeCurrentFrame = useCallback(
    async (triggerReason: string) => {
      if (analyzingAi) return;
      const dataUrl = captureCurrentFrameDataUrl();
      if (!dataUrl) {
        setAiError('Ligue uma câmara ou carregue uma imagem/vídeo antes de analisar.');
        return;
      }

      setAnalyzingAi(true);
      setAiError(null);

      // Register temporary 24h edge capture per RF10
      onRecordCapture({
        cameraId: selectedCamera?.id ?? 'cam-local-default',
        cameraName: selectedCamera?.name ?? 'Câmara Principal',
        reason: triggerReason,
        previewDataUrl: dataUrl,
      }).catch(() => {});

      try {
        const resp = await fetch('/api/ai/analyze-frame', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageDataUrl: dataUrl,
            triggerReason,
            detectionConfig: profile.detectionConfig,
          }),
        });
        const json = await resp.json();
        if (!resp.ok) {
          throw new Error(json.error || 'Erro ao analisar imagem na IA.');
        }

        const analysis = json as AiFrameAnalysis;
        setLastAnalysis(analysis);

        if (analysis.overallSeverity === 'critical' || analysis.overallSeverity === 'suspected') {
          const detectedLabels: string[] = [];
          if (analysis.facialAsymmetry.detected) detectedLabels.push('Assimetria Facial');
          if (analysis.armDrop.detected) detectedLabels.push('Queda de Membro Superior');
          if (analysis.balanceLoss.detected) detectedLabels.push('Perda de Equilíbrio/Postura');
          if (analysis.otherEmergency.detected) {
            detectedLabels.push(analysis.otherEmergency.type || 'Emergência Clínica');
          }

          startPreAlertValidation({
            signalType:
              detectedLabels.length > 0
                ? `Suspeita de AVC / Emergência: ${detectedLabels.join(' · ')}`
                : 'Sinal Neurológico ou Motor Suspeito',
            confidence: analysis.overallConfidence,
            severity: analysis.overallSeverity,
            clinicalSummary: analysis.clinicalSummary,
            snapshotDataUrl: dataUrl,
          });
        }
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Erro na análise clínica.');
      } finally {
        setAnalyzingAi(false);
      }
    },
    [
      analyzingAi,
      captureCurrentFrameDataUrl,
      onRecordCapture,
      selectedCamera,
      profile.detectionConfig,
      startPreAlertValidation,
    ]
  );

  // RF02 + RF03 + RNF03 + RNF04: Lightweight Client-Side Edge Triage Loop (runs locally, 0 video sent)
  useEffect(() => {
    if (!monitoringActive || sourceMode === 'file_image') return;

    const interval = setInterval(() => {
      const video = videoRef.current;
      const edgeCanvas = edgeCanvasRef.current;
      if (!video || !edgeCanvas || video.readyState < 2) return;

      const w = 120;
      const h = 90;
      edgeCanvas.width = w;
      edgeCanvas.height = h;
      const ctx = edgeCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, w, h);
      const frame = ctx.getImageData(0, 0, w, h).data;

      let motionSum = 0;
      let lowerCenterEnergy = 0;
      let presencePixels = 0;

      const prev = prevFrameRef.current;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const r = frame[i];
          const g = frame[i + 1];
          const b = frame[i + 2];

          // Lightweight central silhouette/skin/contrast heuristic
          const inCenter = x > 22 && x < 98 && y > 10 && y < 82;
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          const warmTone = r > 70 && r > g && g > b * 0.85 && r - b > 14;
          if (inCenter && (warmTone || (luma > 35 && luma < 225))) {
            presencePixels++;
          }

          if (prev) {
            const diff =
              Math.abs(r - prev[i]) + Math.abs(g - prev[i + 1]) + Math.abs(b - prev[i + 2]);
            if (diff > 45) {
              motionSum++;
              if (y > h * 0.55) {
                lowerCenterEnergy++;
              }
            }
          }
        }
      }

      prevFrameRef.current = new Uint8ClampedArray(frame);

      const totalPixels = w * h;
      const motionPct = Math.min(100, Math.round((motionSum / totalPixels) * 320));
      const presencePct = Math.min(100, Math.round((presencePixels / (totalPixels * 0.55)) * 100));
      const postureDropPct = Math.min(100, Math.round((lowerCenterEnergy / Math.max(1, motionSum)) * 100));

      const personLikelyPresent = presencePct >= 25;
      const triggerActive =
        personLikelyPresent && (motionPct >= 18 || (postureDropPct >= 62 && motionPct >= 8));

      setEdgeTelemetry({
        motionScore: motionPct,
        presenceRatio: presencePct,
        postureDropScore: postureDropPct,
        personLikelyPresent,
        triggerActive,
        edgeModeLabel: triggerActive
          ? 'Gatilho Ativo — Análise Detalhada Acionada'
          : personLikelyPresent
            ? 'Presença Visível — Vigilância Leve'
            : 'Repouso (Baixo Consumo)',
      });

      // Only invoke server Gemini Vision when Edge Trigger fires AND cooldown elapsed
      const now = Date.now();
      if (
        autoAiEnabled &&
        triggerActive &&
        !analyzingAi &&
        !pendingEmergency &&
        now - lastAutoAnalyzeTimeRef.current > 10_000
      ) {
        lastAutoAnalyzeTimeRef.current = now;
        analyzeCurrentFrame('Gatilho automático de borda (alteração postural ou movimento súbito)');
      }
    }, 500);

    return () => clearInterval(interval);
  }, [monitoringActive, sourceMode, autoAiEnabled, analyzingAi, pendingEmergency, analyzeCurrentFrame]);

  // RF05: Temporal countdown tick & automatic dispatch when persisted
  useEffect(() => {
    if (preAlertCountdown === null || !pendingEmergency) return;

    if (preAlertCountdown <= 0) {
      const payload = pendingEmergency;
      setPreAlertCountdown(null);
      setPendingEmergency(null);
      setDispatchingAlert(true);

      onDispatchAlert(payload)
        .then((created) => {
          setDispatchFeedback(
            `Alerta ${created.id} enviado em ${created.dispatchLatencyMs}ms para ${created.routedHospitalName}.`
          );
        })
        .catch((err) => {
          setAiError(err instanceof Error ? err.message : 'Falha ao enviar alerta para o hospital.');
        })
        .finally(() => {
          setDispatchingAlert(false);
        });
      return;
    }

    const timer = setTimeout(() => {
      setPreAlertCountdown((prev) => (prev !== null ? Math.max(0, Number((prev - 0.1).toFixed(1))) : null));
    }, 100);

    return () => clearTimeout(timer);
  }, [preAlertCountdown, pendingEmergency, onDispatchAlert]);

  const cancelFalsePositive = () => {
    setPreAlertCountdown(null);
    setPendingEmergency(null);
    setDispatchFeedback('Pré-alerta cancelado pelo utilizador (Falso Positivo evitado).');
  };

  const confirmImmediateDispatch = () => {
    setPreAlertCountdown(0);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCameraStream();
    if (uploadedFileUrl) URL.revokeObjectURL(uploadedFileUrl);
    const url = URL.createObjectURL(file);
    setUploadedFileUrl(url);
    setCameraError(null);

    if (file.type.startsWith('image/')) {
      setSourceMode('file_image');
      setMonitoringActive(true);
      setEdgeTelemetry({
        motionScore: 0,
        presenceRatio: 100,
        postureDropScore: 0,
        personLikelyPresent: true,
        triggerActive: false,
        edgeModeLabel: 'Fotografia Carregada — Pronta para Análise IA',
      });
    } else {
      setSourceMode('file_video');
      setMonitoringActive(true);
    }
  };

  const handleCreateCamera = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingCamError(null);
    try {
      await onAddCamera({
        name: newCamName,
        kind: newCamKind,
        locationLabel: newCamLocation,
        streamUrl: newCamUrl.trim() || undefined,
      });
      setNewCamName('');
      setNewCamUrl('');
      setShowAddCamera(false);
    } catch (err) {
      setAddingCamError(err instanceof Error ? err.message : 'Não foi possível adicionar a câmara.');
    }
  };

  const handleSelectSavedCamera = (cam: CameraSource) => {
    setSelectedCameraId(cam.id);
    if (cam.kind === 'ip_rtsp' || cam.kind === 'wifi_smart') {
      if (cam.streamUrl && (cam.streamUrl.startsWith('http://') || cam.streamUrl.startsWith('https://'))) {
        // Play compatible HTTP video stream if direct media, otherwise guide RTSP bridge
        if (cam.streamUrl.match(/\.(mp4|webm|ogg)(\?|$)/i)) {
          stopCameraStream();
          setUploadedFileUrl(cam.streamUrl);
          setSourceMode('file_video');
          setMonitoringActive(true);
          setCameraError(null);
          return;
        }
      }
      setSourceMode('rtsp_notice');
      setMonitoringActive(false);
      setCameraError(null);
    } else {
      setSourceMode('webcam');
    }
  };

  const topThreeHospitals = hospitals.slice(0, 3);

  return (
    <div className="space-y-8">
      {/* RF05: Temporal Pre-Alert Validation Banner (Active when a suspicious signal is caught) */}
      {pendingEmergency && preAlertCountdown !== null && (
        <section
          aria-live="assertive"
          className="rounded-xl border border-amber-300 bg-amber-50 p-6 shadow-sm"
        >
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0" />
                <span>Validação Temporal Pré-Alerta em Curso</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Envio em {preAlertCountdown.toFixed(1)}s
                </span>
              </div>
              <h2 className="text-xl font-bold text-[#112A1D]">
                {pendingEmergency.signalType}
              </h2>
              <p className="text-sm text-amber-950 max-w-2xl">
                {pendingEmergency.clinicalSummary} Se estiver tudo bem e for um falso alarme, toque no botão{' '}
                <strong>Cancelar Falso Positivo</strong> antes da contagem terminar.
              </p>
              <div className="w-full max-w-md h-2.5 bg-amber-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-600 transition-all duration-100"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(0, (preAlertCountdown / profile.preAlertWindowSec) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={cancelFalsePositive}
                className="inline-flex items-center gap-2 rounded-lg bg-white border border-amber-400 px-5 py-3 text-base font-semibold text-[#112A1D] hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 min-h-[48px]"
              >
                <XCircle className="h-5 w-5 text-amber-800" />
                Cancelar Falso Positivo
              </button>
              <button
                type="button"
                onClick={confirmImmediateDispatch}
                className="inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-5 py-3 text-base font-semibold text-white hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 min-h-[48px]"
              >
                <PhoneCall className="h-5 w-5" />
                Enviar Alerta Agora
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Feedback Banner on Dispatch or Cancellation */}
      {dispatchFeedback && !pendingEmergency && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-[#B7E4C7] bg-[#ECFDF5] px-5 py-4 text-sm text-[#14532D]">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-[#15803D] shrink-0" />
            <span className="font-medium">{dispatchFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setDispatchFeedback(null)}
            className="text-xs font-semibold text-[#15803D] hover:underline whitespace-nowrap shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Main Two-Column Monitoring Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Column (7 cols): Live Camera Feed & Edge Triage Controls */}
        <div className="lg:col-span-7 flex flex-col rounded-xl border border-[#CDE8D7] bg-white overflow-hidden">
          {/* Camera Control Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2F2E8] bg-[#F4FBF7] px-5 py-4">
            <div className="flex items-center gap-3">
              <Camera className="h-5 w-5 text-[#15803D] shrink-0" />
              <div>
                <h2 className="text-base font-semibold text-[#112A1D]">
                  Câmara e Triagem na Borda
                </h2>
                <p className="text-xs text-[#3E6350]">
                  {selectedCamera?.name ?? 'Câmara Local'} · {selectedCamera?.locationLabel ?? 'Domicílio'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {localDevices.length > 0 && (
                <select
                  aria-label="Selecionar câmara física"
                  value={selectedDeviceId}
                  onChange={(e) => setSelectedDeviceId(e.target.value)}
                  className="rounded-lg border border-[#C3E3CF] bg-white px-3 py-2 text-xs font-medium text-[#112A1D] max-w-[190px] truncate"
                >
                  {localDevices.map((dev, idx) => (
                    <option key={dev.deviceId || idx} value={dev.deviceId}>
                      {dev.label || `Câmara ${idx + 1}`}
                    </option>
                  ))}
                </select>
              )}

              {!monitoringActive || sourceMode !== 'webcam' ? (
                <button
                  type="button"
                  onClick={startWebcamMonitoring}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <Play className="h-4 w-4" />
                  Ativar Proteção
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopMonitoring}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#C3E3CF] bg-white px-4 py-2 text-sm font-semibold text-[#112A1D] hover:bg-[#ECFDF5] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <Square className="h-4 w-4 text-[#15803D]" />
                  Pausar Câmara
                </button>
              )}
            </div>
          </div>

          {/* Viewport Container */}
          <div className="relative bg-[#0F2419] aspect-video w-full flex items-center justify-center overflow-hidden">
            {sourceMode === 'file_image' && uploadedFileUrl ? (
              <img
                ref={uploadedImageRef}
                src={uploadedFileUrl}
                alt="Fotografia carregada para análise clínica"
                className="h-full w-full object-contain"
              />
            ) : (
              <video
                ref={videoRef}
                src={sourceMode === 'file_video' ? uploadedFileUrl ?? undefined : undefined}
                controls={sourceMode === 'file_video'}
                loop={sourceMode === 'file_video'}
                playsInline
                muted
                className={`h-full w-full object-cover ${monitoringActive ? 'block' : 'hidden'}`}
              />
            )}

            {/* Idle / Setup Guide when camera is paused or RTSP notice */}
            {(!monitoringActive || sourceMode === 'rtsp_notice') && sourceMode !== 'file_image' && (
              <div className="p-8 text-center max-w-md space-y-4">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
                  <Video className="h-7 w-7" />
                </div>
                {sourceMode === 'rtsp_notice' ? (
                  <>
                    <h3 className="text-lg font-semibold text-white">
                      Câmara Externa Registada ({selectedCamera?.kind.toUpperCase()})
                    </h3>
                    <p className="text-sm text-[#CBEAD6]">
                      Endereço configurado: <span className="font-mono">{selectedCamera?.streamUrl || 'Rede local'}</span>.
                      Os navegadores web requerem gateway WebRTC/HLS para fluxos RTSP diretos. Pode também testar agora
                      com a câmara do seu dispositivo ou carregando um vídeo/imagem abaixo.
                    </p>
                  </>
                ) : (
                  <>
                    <h3 className="text-lg font-semibold text-white">
                      Pronto para Iniciar a Proteção Contínua
                    </h3>
                    <p className="text-sm text-[#CBEAD6]">
                      Passo 1: Carregue em <strong>Ativar Proteção</strong> para ligar a câmara do dispositivo. O vídeo é
                      processado localmente na borda — nada é transmitido continuamente.
                    </p>
                  </>
                )}

                {cameraError && (
                  <p className="rounded-lg bg-amber-950/80 border border-amber-500/50 px-4 py-2.5 text-xs text-amber-100">
                    {cameraError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={startWebcamMonitoring}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#22C55E] px-4 py-2.5 text-sm font-semibold text-[#062814] hover:bg-[#4ADE80] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Camera className="h-4 w-4" />
                    Ligar Câmara Local
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#4D8B67] bg-[#163625] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1E4731] transition-colors whitespace-nowrap shrink-0">
                    <Upload className="h-4 w-4" />
                    Carregar Vídeo ou Foto
                    <input
                      type="file"
                      accept="image/*,video/*"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Measured contrast scrim overlay for active live telemetry */}
            {monitoringActive && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-5 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-white">
                <div className="flex items-center gap-2">
                  <span className="inline-block h-2 w-2 rounded-full bg-[#4ADE80]" />
                  <span className="font-medium">{edgeTelemetry.edgeModeLabel}</span>
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums text-[#DCFCE7]">
                  <span>Presença: {edgeTelemetry.presenceRatio}%</span>
                  <span aria-hidden="true">·</span>
                  <span>Movimento: {edgeTelemetry.motionScore}%</span>
                </div>
              </div>
            )}
          </div>

          {/* Hidden processing canvases */}
          <canvas ref={captureCanvasRef} className="hidden" />
          <canvas ref={edgeCanvasRef} className="hidden" />

          {/* Bottom Edge Controls & Upload Shortcut */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E2F2E8] bg-white px-5 py-4">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2.5 text-sm text-[#112A1D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoAiEnabled}
                  onChange={(e) => setAutoAiEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-[#86EFAC] text-[#15803D] accent-[#15803D]"
                />
                <span>Gatilho automático de IA ao detetar sinais suspeitos</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#CDE8D7] bg-[#F7FCF9] px-3.5 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#ECFDF5] transition-colors whitespace-nowrap shrink-0">
                <Upload className="h-3.5 w-3.5" />
                Testar Foto/Vídeo
                <input
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                disabled={analyzingAi || (!monitoringActive && sourceMode !== 'file_image')}
                onClick={() => analyzeCurrentFrame('Análise manual solicitada pelo utilizador')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
              >
                <Activity className="h-3.5 w-3.5" />
                {analyzingAi ? 'A analisar quadro...' : 'Analisar Quadro com IA'}
              </button>
            </div>
          </div>
        </div>

        {/* Right Column (5 cols): AI Clinical Findings & Registered Cameras */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* AI Analysis Card */}
          <div className="flex-1 rounded-xl border border-[#CDE8D7] bg-white p-5 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-[#E2F2E8] pb-3">
                <div>
                  <h2 className="text-base font-semibold text-[#112A1D]">
                    Análise Clínica de Sinais (IA)
                  </h2>
                  <p className="text-xs text-[#3E6350]">
                    Assimetria facial, queda de braço, postura e quedas súbitas
                  </p>
                </div>
                {lastAnalysis && (
                  <span className="font-mono text-xs tabular-nums text-[#3E6350]">
                    {lastAnalysis.inferenceTimeMs} ms
                  </span>
                )}
              </div>

              {aiError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
                  {aiError}
                </div>
              )}

              {!lastAnalysis ? (
                <div className="rounded-lg border border-dashed border-[#CBE6D5] bg-[#F7FCF9] p-6 text-center space-y-2">
                  <ShieldCheck className="mx-auto h-7 w-7 text-[#15803D]" />
                  <p className="text-sm font-medium text-[#112A1D]">
                    A aguardar primeira triagem detalhada
                  </p>
                  <p className="text-xs text-[#4A6B58]">
                    Quando o filtro local na borda identificar presença com indícios suspeitos — ou quando carregar em{' '}
                    <strong>Analisar Quadro com IA</strong> — os indicadores clínicos aparecem aqui.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div
                    className={`rounded-lg border px-4 py-3 ${
                      lastAnalysis.overallSeverity === 'critical'
                        ? 'border-red-300 bg-red-50 text-red-950'
                        : lastAnalysis.overallSeverity === 'suspected'
                          ? 'border-amber-300 bg-amber-50 text-amber-950'
                          : 'border-[#B7E4C7] bg-[#ECFDF5] text-[#14532D]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>
                        {lastAnalysis.overallSeverity === 'critical'
                          ? 'Sinal Crítico Compatível com Emergência'
                          : lastAnalysis.overallSeverity === 'suspected'
                            ? 'Sinal Suspeito — Validação Ativada'
                            : 'Sem Sinais de Alerta Detetados'}
                      </span>
                      <span className="font-mono tabular-nums">
                        Confiança: {lastAnalysis.overallConfidence}%
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed">
                      {lastAnalysis.clinicalSummary}
                    </p>
                  </div>

                  {/* Structured checklist of RF04 indicators */}
                  <div className="divide-y divide-[#EBF6EF] border border-[#E2F2E8] rounded-lg">
                    {[
                      { label: 'Assimetria Facial Súbita', data: lastAnalysis.facialAsymmetry },
                      { label: 'Queda Unilateral de Braço', data: lastAnalysis.armDrop },
                      { label: 'Perda de Equilíbrio / Postura', data: lastAnalysis.balanceLoss },
                      {
                        label: lastAnalysis.otherEmergency.detected
                          ? `Outro Alerta (${lastAnalysis.otherEmergency.type})`
                          : 'Outras Emergências (Queda / Desmaio)',
                        data: lastAnalysis.otherEmergency,
                      },
                    ].map((row) => (
                      <div key={row.label} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                        <div className="min-w-0">
                          <p className="font-medium text-[#112A1D]">{row.label}</p>
                          <p className="text-[#4A6B58] truncate">{row.data.note}</p>
                        </div>
                        <span
                          className={`font-mono tabular-nums font-semibold shrink-0 ${
                            row.data.detected ? 'text-red-700' : 'text-[#15803D]'
                          }`}
                        >
                          {row.data.detected ? `Sim (${Math.round(row.data.confidence)}%)` : 'Normal'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#EBF6EF] text-xs text-[#4A6B58]">
              <span>Janela pré-alerta: <strong className="font-mono tabular-nums text-[#112A1D]">{profile.preAlertWindowSec}s</strong></span>
              <span>
                Envio de imagem:{' '}
                <strong className="text-[#112A1D]">
                  {profile.authorizeImageDispatch ? 'Autorizado' : 'Desativado'}
                </strong>
              </span>
            </div>
          </div>

          {/* RF01: Connected Cameras Manager */}
          <div className="rounded-xl border border-[#CDE8D7] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#112A1D]">
                  Câmaras Sincronizadas ({cameras.length})
                </h3>
                <p className="text-xs text-[#4A6B58]">
                  IP/RTSP, USB, Wi-Fi ou Câmara do dispositivo
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddCamera((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B7E4C7] bg-[#ECFDF5] px-3 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-[#DCFCE7] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar Câmara
              </button>
            </div>

            {showAddCamera && (
              <form onSubmit={handleCreateCamera} className="rounded-lg border border-[#CDE8D7] bg-[#F7FCF9] p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Nome (ex: Câmara Sala)"
                    value={newCamName}
                    onChange={(e) => setNewCamName(e.target.value)}
                    className="rounded-md border border-[#C3E3CF] bg-white px-3 py-1.5 text-xs text-[#112A1D]"
                  />
                  <select
                    value={newCamKind}
                    onChange={(e) => setNewCamKind(e.target.value as CameraKind)}
                    className="rounded-md border border-[#C3E3CF] bg-white px-3 py-1.5 text-xs text-[#112A1D]"
                  >
                    <option value="ip_rtsp">Câmara IP / RTSP</option>
                    <option value="wifi_smart">Câmara Inteligente Wi-Fi</option>
                    <option value="usb">Câmara USB Externa</option>
                    <option value="webcam">Câmara do Dispositivo</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Divisão (ex: Quarto)"
                    value={newCamLocation}
                    onChange={(e) => setNewCamLocation(e.target.value)}
                    className="rounded-md border border-[#C3E3CF] bg-white px-3 py-1.5 text-xs text-[#112A1D]"
                  />
                  <input
                    type="text"
                    placeholder="URL rtsp:// ou https:// (opcional)"
                    value={newCamUrl}
                    onChange={(e) => setNewCamUrl(e.target.value)}
                    className="rounded-md border border-[#C3E3CF] bg-white px-3 py-1.5 text-xs font-mono text-[#112A1D]"
                  />
                </div>
                {addingCamError && <p className="text-xs text-red-700">{addingCamError}</p>}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddCamera(false)}
                    className="rounded-md px-3 py-1.5 text-xs font-medium text-[#4A6B58] hover:text-[#112A1D]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded-md bg-[#15803D] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                  >
                    Guardar Câmara
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-[#EBF6EF] max-h-44 overflow-y-auto">
              {cameras.map((cam) => {
                const isSelected = cam.id === selectedCamera?.id;
                return (
                  <div
                    key={cam.id}
                    className={`flex items-center justify-between gap-2 py-2.5 px-2 rounded-md transition-colors ${
                      isSelected ? 'bg-[#ECFDF5]' : 'hover:bg-[#F7FCF9]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectSavedCamera(cam)}
                      className="text-left min-w-0 flex-1"
                    >
                      <p className="text-xs font-semibold text-[#112A1D] truncate">{cam.name}</p>
                      <p className="text-[11px] text-[#4A6B58] truncate">
                        {cam.locationLabel} · {cam.kind.toUpperCase()}
                      </p>
                    </button>
                    {cameras.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remover ${cam.name}`}
                        onClick={() => onDeleteCamera(cam.id)}
                        className="p-1.5 text-[#5D7C6B] hover:text-red-700 transition-colors shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Full-Width Row Below Split: RF07 Top 3 Nearest Stroke-Ready Hospitals + Latest Alert Lifecycle */}
      <section className="rounded-xl border border-[#CDE8D7] bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2F2E8] pb-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-[#112A1D]">
              3 Unidades Hospitalares Aptas para AVC Mais Próximas
            </h2>
            <p className="text-xs text-[#3E6350]">
              Base filtrada para Via Verde AVC / Trombólise · Coordenadas atuais:{' '}
              <span className="font-mono tabular-nums">
                {profile.latitude.toFixed(4)}, {profile.longitude.toFixed(4)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshHospitals}
            className="inline-flex items-center gap-2 rounded-lg border border-[#CDE8D7] bg-[#F7FCF9] px-3.5 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#ECFDF5] transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Atualizar Hospitais Próximos
          </button>
        </div>

        {topThreeHospitals.length === 0 ? (
          <p className="text-sm text-[#4A6B58]">A localizar unidades de saúde aptas para AVC na sua área...</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {topThreeHospitals.map((hospital, index) => (
              <div
                key={hospital.id}
                className={`rounded-lg border p-4 space-y-2.5 ${
                  index === 0
                    ? 'border-[#86EFAC] bg-[#F4FBF7]'
                    : 'border-[#E2F2E8] bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#15803D]">
                    {index === 0 ? '1.ª Unidade Principal' : `${index + 1}.ª Unidade Reserva`}
                  </span>
                  <span
                    className={`font-medium ${
                      hospital.channelOnline ? 'text-[#15803D]' : 'text-red-700'
                    }`}
                  >
                    {hospital.channelOnline ? 'Canal Online' : 'Canal Indisponível'}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-[#112A1D] leading-snug">
                  {hospital.name}
                </h3>
                <p className="text-xs text-[#4A6B58] flex items-start gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#15803D]" />
                  <span>{hospital.address}</span>
                </p>
                <div className="flex items-center justify-between pt-2 border-t border-[#E6F4EC] text-xs font-mono tabular-nums text-[#112A1D]">
                  <span>{hospital.distanceKm} km</span>
                  <span>~{hospital.estimatedMinutes} min deslocação</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {latestAlert && (
          <div className="rounded-lg border border-[#CDE8D7] bg-[#F7FCF9] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-[#112A1D]">
              <span className="font-semibold">Último Alerta ({latestAlert.id}):</span>
              <span>{latestAlert.signalType}</span>
              <span aria-hidden="true">·</span>
              <span>Destino: <strong>{latestAlert.routedHospitalName}</strong></span>
            </div>
            <span className="font-semibold text-[#15803D]">
              Estado: {latestAlert.status}
            </span>
          </div>
        )}
      </section>
    </div>
  );
};

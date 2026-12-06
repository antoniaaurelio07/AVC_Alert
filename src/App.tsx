import React, { useEffect, useState, useCallback, useRef } from 'react';
import { PhoneCall, ShieldAlert } from 'lucide-react';
import {
  AlertStatus,
  AppServerState,
  CameraKind,
  EmergencyAlert,
  HospitalUnit,
  PatientProfile,
} from './types';
import { MonitorView } from './components/MonitorView';
import { HospitalPanelView } from './components/HospitalPanelView';
import { PrivacyRetentionView } from './components/PrivacyRetentionView';
import { ProfileSettingsView } from './components/ProfileSettingsView';

type ActiveTab = 'monitor' | 'hospital' | 'privacy' | 'profile';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('monitor');
  const [state, setState] = useState<AppServerState | null>(null);
  const [hospitals, setHospitals] = useState<HospitalUnit[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sosTriggerCount, setSosTriggerCount] = useState<number>(0);

  const wsRef = useRef<WebSocket | null>(null);

  const fetchHospitals = useCallback(async (lat?: number, lng?: number) => {
    try {
      const params =
        typeof lat === 'number' && typeof lng === 'number' ? `?lat=${lat}&lng=${lng}` : '';
      const res = await fetch(`/api/hospitals/nearby${params}`);
      if (res.ok) {
        const json = (await res.json()) as { all: HospitalUnit[] };
        setHospitals(json.all);
      }
    } catch {
      // Keep current list on transient error
    }
  }, []);

  const fetchInitialState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error('Falha ao carregar os dados iniciais do sistema.');
      const data = (await res.json()) as AppServerState;
      setState(data);
      await fetchHospitals(data.profile.latitude, data.profile.longitude);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro de ligação ao servidor.');
    } finally {
      setLoading(false);
    }
  }, [fetchHospitals]);

  // Real-time WebSocket connection for instant Hospital Panel & Alert Lifecycle updates (RF08, RF09)
  useEffect(() => {
    fetchInitialState();

    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let unmounted = false;

    const connectWs = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as { event: string; payload: unknown };
          if (msg.event === 'init') {
            const initState = msg.payload as AppServerState;
            setState(initState);
            fetchHospitals(initState.profile.latitude, initState.profile.longitude);
          } else if (msg.event === 'profile:updated') {
            const updatedProfile = msg.payload as PatientProfile;
            setState((prev) => (prev ? { ...prev, profile: updatedProfile } : prev));
            fetchHospitals(updatedProfile.latitude, updatedProfile.longitude);
          } else if (msg.event === 'cameras:updated') {
            setState((prev) =>
              prev ? { ...prev, cameras: msg.payload as AppServerState['cameras'] } : prev
            );
          } else if (msg.event === 'captures:updated') {
            setState((prev) =>
              prev ? { ...prev, tempCaptures: msg.payload as AppServerState['tempCaptures'] } : prev
            );
          } else if (msg.event === 'captures:purged') {
            const data = msg.payload as { tempCaptures: AppServerState['tempCaptures'] };
            setState((prev) => (prev ? { ...prev, tempCaptures: data.tempCaptures } : prev));
          } else if (msg.event === 'hospitals:availability') {
            const offlineIds = msg.payload as string[];
            setState((prev) =>
              prev ? { ...prev, simulatedOfflineHospitalIds: offlineIds } : prev
            );
            setHospitals((prevHosp) =>
              prevHosp.map((h) => ({ ...h, channelOnline: !offlineIds.includes(h.id) }))
            );
          } else if (msg.event === 'alert:created') {
            const created = msg.payload as EmergencyAlert;
            setState((prev) => {
              if (!prev) return prev;
              // Idempotency check
              if (prev.alerts.some((a) => a.id === created.id)) return prev;
              return { ...prev, alerts: [created, ...prev.alerts] };
            });
          } else if (msg.event === 'alert:updated') {
            const updated = msg.payload as EmergencyAlert;
            setState((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                alerts: prev.alerts.map((a) => (a.id === updated.id ? updated : a)),
              };
            });
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };

      ws.onclose = () => {
        if (!unmounted) {
          reconnectTimer = setTimeout(connectWs, 2500);
        }
      };
    };

    connectWs();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [fetchInitialState, fetchHospitals]);

  const handleAddCamera = async (cam: {
    name: string;
    kind: CameraKind;
    locationLabel: string;
    streamUrl?: string;
    deviceId?: string;
  }) => {
    const res = await fetch('/api/cameras', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cam),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Erro ao adicionar câmara.');
  };

  const handleDeleteCamera = async (id: string) => {
    const res = await fetch(`/api/cameras/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const json = await res.json();
      throw new Error(json.error || 'Erro ao remover câmara.');
    }
  };

  const handleRecordCapture = async (payload: {
    cameraId: string;
    cameraName: string;
    reason: string;
    previewDataUrl?: string;
  }) => {
    await fetch('/api/captures', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  };

  const handlePurgeAllCaptures = async () => {
    await fetch('/api/captures/purge-all', { method: 'DELETE' });
  };

  const handleDispatchAlert = async (payload: {
    signalType: string;
    confidence: number;
    severity: 'suspected' | 'critical';
    clinicalSummary: string;
    snapshotDataUrl?: string;
  }): Promise<EmergencyAlert> => {
    const res = await fetch('/api/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        latitude: state?.profile.latitude,
        longitude: state?.profile.longitude,
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Erro ao enviar alerta.');
    return json as EmergencyAlert;
  };

  const handleUpdateAlertStatus = async (id: string, status: AlertStatus, note?: string) => {
    const res = await fetch(`/api/alerts/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, actor: 'Unidade Hospitalar Via Verde AVC', note }),
    });
    if (!res.ok) {
      const json = await res.json();
      throw new Error(json.error || 'Erro ao atualizar estado do alerta.');
    }
  };

  const handleToggleHospitalAvailability = async (hospitalId: string) => {
    await fetch(`/api/hospitals/${hospitalId}/toggle-availability`, { method: 'POST' });
  };

  const handleSaveProfile = async (updated: PatientProfile) => {
    const res = await fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Erro ao guardar perfil.');
  };

  const triggerManualSos = () => {
    setActiveTab('monitor');
    setSosTriggerCount((c) => c + 1);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FCF9] text-[#112A1D]">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-[#CDE8D7] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#monitor"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('monitor');
            }}
            className="text-xl font-bold tracking-tight text-[#14532D] whitespace-nowrap shrink-0"
          >
            <span className="text-[#1D4ED8]">AVC</span>ALert
          </a>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#3E6350]">
            {[
              { id: 'monitor', label: 'Monitorização' },
              { id: 'hospital', label: 'Painel Hospitalar' },
              { id: 'privacy', label: 'Privacidade 24h' },
              { id: 'profile', label: 'Perfil e Contactos' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id as ActiveTab)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  activeTab === item.id
                    ? 'border-[#15803D] text-[#112A1D] font-semibold'
                    : 'border-transparent hover:text-[#112A1D] hover:border-[#B7E4C7]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Emergency Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={triggerManualSos}
              className="inline-flex items-center gap-2 rounded-lg bg-[#15803D] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <PhoneCall className="h-4 w-4" />
              Emergência SOS
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav className="flex md:hidden items-center justify-around border-t border-[#EBF6EF] bg-white px-2 py-2 text-xs font-medium text-[#3E6350] overflow-x-auto">
          {[
            { id: 'monitor', label: 'Monitorização' },
            { id: 'hospital', label: 'Hospital' },
            { id: 'privacy', label: 'Privacidade' },
            { id: 'profile', label: 'Perfil' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id as ActiveTab)}
              className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 ${
                activeTab === item.id ? 'bg-[#ECFDF5] text-[#14532D] font-semibold' : ''
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-6 py-8 space-y-6">
        {/* RNF09: Mandatory Ethical & Clinical Compliance Notice */}
        <div className="flex items-start gap-3 rounded-xl border border-[#CDE8D7] bg-[#ECFDF5] px-5 py-3.5 text-xs text-[#14532D]">
          <ShieldAlert className="h-4 w-4 text-[#15803D] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Aviso Clínico e Ético:</strong> O Sentinela AVC atua exclusivamente como ferramenta de deteção
            precoce e alerta de apoio. Não constitui diagnóstico médico definitivo nem substitui o contacto direto com
            os serviços de emergência médica (<strong>112</strong> / <strong>SAMU 192</strong>).
          </p>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 h-96 rounded-xl bg-[#E8F6EE] animate-pulse" />
            <div className="lg:col-span-5 h-96 rounded-xl bg-[#E8F6EE] animate-pulse" />
          </div>
        ) : loadError || !state ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
            {loadError ?? 'Não foi possível carregar o estado do servidor.'}
          </div>
        ) : (
          <>
            {activeTab === 'monitor' && (
              <MonitorView
                profile={state.profile}
                cameras={state.cameras}
                hospitals={hospitals}
                latestAlert={state.alerts[0] ?? null}
                onAddCamera={handleAddCamera}
                onDeleteCamera={handleDeleteCamera}
                onRecordCapture={handleRecordCapture}
                onDispatchAlert={handleDispatchAlert}
                onRefreshHospitals={() =>
                  fetchHospitals(state.profile.latitude, state.profile.longitude)
                }
                externalSosTrigger={sosTriggerCount}
              />
            )}

            {activeTab === 'hospital' && (
              <HospitalPanelView
                alerts={state.alerts}
                hospitals={hospitals}
                onUpdateAlertStatus={handleUpdateAlertStatus}
                onToggleHospitalAvailability={handleToggleHospitalAvailability}
              />
            )}

            {activeTab === 'privacy' && (
              <PrivacyRetentionView
                tempCaptures={state.tempCaptures}
                alerts={state.alerts}
                onPurgeAllCaptures={handlePurgeAllCaptures}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileSettingsView
                profile={state.profile}
                onSaveProfile={handleSaveProfile}
              />
            )}
          </>
        )}
      </main>

      <footer className="border-t border-[#D9EFE1] bg-white px-6 py-4 text-center text-xs text-[#4A6B58]">
        Sentinela AVC · Apoio à Deteção Precoce de AVC e Encaminhamento Hospitalar
      </footer>
    </div>
  );
}

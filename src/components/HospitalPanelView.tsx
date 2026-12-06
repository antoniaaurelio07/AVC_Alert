import React, { useState } from 'react';
import {
  Building2,
  Clock,
  CheckCircle2,
  Stethoscope,
  XCircle,
  AlertTriangle,
  WifiOff,
  Wifi,
  Phone,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import { AlertStatus, EmergencyAlert, HospitalUnit } from '../types';

interface HospitalPanelViewProps {
  alerts: EmergencyAlert[];
  hospitals: HospitalUnit[];
  onUpdateAlertStatus: (id: string, status: AlertStatus, note?: string) => Promise<void>;
  onToggleHospitalAvailability: (hospitalId: string) => Promise<void>;
}

export const HospitalPanelView: React.FC<HospitalPanelViewProps> = ({
  alerts,
  hospitals,
  onUpdateAlertStatus,
  onToggleHospitalAvailability,
}) => {
  const [filterStatus, setFilterStatus] = useState<'all' | AlertStatus>('all');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const filteredAlerts =
    filterStatus === 'all' ? alerts : alerts.filter((a) => a.status === filterStatus);

  const handleStatusChange = async (id: string, status: AlertStatus, note?: string) => {
    setUpdatingId(id);
    try {
      await onUpdateAlertStatus(id, status, note);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header & Failover Readiness Strip (RNF06 + RNF01) */}
      <section className="rounded-xl border border-[#CDE8D7] bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2F2E8] pb-4">
          <div>
            <h2 className="text-lg font-semibold text-[#112A1D]">
              Painel de Receção Hospitalar em Tempo Real (Via Verde AVC)
            </h2>
            <p className="text-xs text-[#3E6350]">
              Receção direta de alertas estruturados, rastreio do ciclo de vida e redundância automática entre unidades.
            </p>
          </div>
          <div className="text-xs text-[#14532D] font-mono tabular-nums">
            Total de Alertas: <strong>{alerts.length}</strong>
          </div>
        </div>

        {/* RNF06: Redundancy & Automatic Failover Verification */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#112A1D]">
              Estado dos Canais das 3 Unidades Mais Próximas (Teste de Redundância)
            </h3>
            <span className="text-xs text-[#4A6B58]">
              Se o canal principal falhar, o sistema redireciona automaticamente para a 2.ª unidade apta.
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {hospitals.slice(0, 3).map((hosp, idx) => (
              <div
                key={hosp.id}
                className={`rounded-lg border p-4 flex flex-col justify-between gap-3 ${
                  hosp.channelOnline
                    ? 'border-[#CDE8D7] bg-[#F7FCF9]'
                    : 'border-red-300 bg-red-50'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#14532D]">Prioridade {idx + 1}</span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        hosp.channelOnline ? 'text-[#15803D]' : 'text-red-700'
                      }`}
                    >
                      {hosp.channelOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
                      {hosp.channelOnline ? 'Online' : 'Offline'}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#112A1D]">{hosp.name}</p>
                  <p className="text-xs font-mono tabular-nums text-[#4A6B58]">
                    {hosp.distanceKm} km · ~{hosp.estimatedMinutes} min
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleHospitalAvailability(hosp.id)}
                  className={`w-full rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    hosp.channelOnline
                      ? 'border-[#CDE8D7] bg-white text-[#112A1D] hover:bg-[#ECFDF5]'
                      : 'border-red-300 bg-white text-red-800 hover:bg-red-100'
                  }`}
                >
                  {hosp.channelOnline ? 'Simular Falha no Canal' : 'Restaurar Canal Hospitalar'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Alerts Filter Tabs & Lifecycle Queue (RF09) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h3 className="text-base font-semibold text-[#112A1D]">
            Registo de Alertas de Emergência
          </h3>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E7F5ED] rounded-lg">
            {[
              { key: 'all', label: 'Todos' },
              { key: AlertStatus.ENVIADO, label: 'Enviados' },
              { key: AlertStatus.RECEBIDO, label: 'Recebidos' },
              { key: AlertStatus.EM_ATENDIMENTO, label: 'Em Atendimento' },
              { key: AlertStatus.CANCELADO_FALSO_POSITIVO, label: 'Falso Positivo' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterStatus(tab.key as 'all' | AlertStatus)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filterStatus === tab.key
                    ? 'bg-white text-[#112A1D] shadow-sm'
                    : 'text-[#3E6350] hover:text-[#112A1D]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredAlerts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBE6D5] bg-white p-10 text-center space-y-2">
            <Building2 className="mx-auto h-8 w-8 text-[#15803D]" />
            <p className="text-sm font-semibold text-[#112A1D]">
              Sem alertas de emergência neste filtro
            </p>
            <p className="text-xs text-[#4A6B58] max-w-md mx-auto">
              Quando um evento crítico for confirmado na vista de Monitorização (ou através do Botão SOS Imediato), o
              alerta aparece aqui instantaneamente em tempo real.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {filteredAlerts.map((alert) => (
              <article
                key={alert.id}
                className="rounded-xl border border-[#CDE8D7] bg-white p-6 space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EBF6EF] pb-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#3E6350]">
                      <span className="font-mono font-semibold text-[#112A1D]">{alert.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {new Date(alert.createdAt).toLocaleString('pt-PT')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Latência de envio: {alert.dispatchLatencyMs} ms (Meta &lt; 5000 ms)
                      </span>
                    </div>
                    <h4 className="text-lg font-bold text-[#112A1D] flex items-center gap-2">
                      <ShieldAlert className="h-5 w-5 text-red-600 shrink-0" />
                      <span>{alert.signalType}</span>
                    </h4>
                  </div>

                  <div className="text-right">
                    <span
                      className={`inline-block text-xs font-bold ${
                        alert.status === AlertStatus.CANCELADO_FALSO_POSITIVO
                          ? 'text-[#4A6B58]'
                          : alert.status === AlertStatus.EM_ATENDIMENTO
                            ? 'text-[#15803D]'
                            : 'text-red-700'
                      }`}
                    >
                      Estado Atual: {alert.status}
                    </span>
                    <p className="text-xs font-mono tabular-nums text-[#4A6B58] mt-0.5">
                      Confiança IA: {alert.confidence}%
                    </p>
                  </div>
                </div>

                {alert.failoverTriggered && alert.failoverReason && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex items-center gap-2.5">
                    <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                    <span>
                      <strong>Redirecionamento Automático (RNF06):</strong> {alert.failoverReason}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Patient & Clinical Info */}
                  <div className="lg:col-span-5 space-y-3 text-xs">
                    <div>
                      <span className="text-[#4A6B58]">Utente:</span>{' '}
                      <strong className="text-[#112A1D] text-sm">
                        {alert.patientName} ({alert.patientAge} anos)
                      </strong>
                    </div>
                    <p className="text-[#112A1D] bg-[#F7FCF9] border border-[#E2F2E8] rounded-lg p-3 leading-relaxed">
                      <strong>Observação Clínica:</strong> {alert.clinicalSummary}
                      {alert.medicalNotes && (
                        <>
                          <br />
                          <span className="text-[#3E6350]">Notas médicas: {alert.medicalNotes}</span>
                        </>
                      )}
                    </p>
                    <div className="flex items-start gap-1.5 text-[#3E6350]">
                      <MapPin className="h-4 w-4 text-[#15803D] shrink-0 mt-0.5" />
                      <span>
                        {alert.address} (
                        <span className="font-mono tabular-nums">
                          {alert.latitude.toFixed(4)}, {alert.longitude.toFixed(4)}
                        </span>
                        )
                      </span>
                    </div>
                    <div className="text-[#14532D]">
                      <strong>Hospital Recetor:</strong> {alert.routedHospitalName}
                    </div>
                  </div>

                  {/* Authorized Event Snapshot (RF06 / RF11) */}
                  <div className="lg:col-span-3">
                    {alert.snapshotAuthorized && alert.snapshotDataUrl ? (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[#112A1D]">
                          Recorte do Evento (Autorizado)
                        </p>
                        <img
                          src={alert.snapshotDataUrl}
                          alt={`Registo visual do evento ${alert.id}`}
                          className="w-full aspect-video object-cover rounded-lg border border-[#CDE8D7]"
                        />
                      </div>
                    ) : (
                      <div className="h-full min-h-[110px] rounded-lg border border-dashed border-[#CBE6D5] bg-[#F7FCF9] p-4 flex items-center justify-center text-center text-xs text-[#4A6B58]">
                        Recorte de imagem omitido (sem autorização ou alerta manual sem câmara).
                      </div>
                    )}
                  </div>

                  {/* Lifecycle History & Emergency Contacts (RF08 + RF09) */}
                  <div className="lg:col-span-4 space-y-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#112A1D] mb-1.5">
                        Ciclo de Vida do Alerta
                      </p>
                      <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                        {alert.statusHistory.map((entry, idx) => (
                          <div key={idx} className="flex items-start justify-between gap-2 text-[11px]">
                            <span className="font-medium text-[#112A1D]">
                              {entry.status} · <span className="text-[#4A6B58] font-normal">{entry.actor}</span>
                            </span>
                            <span className="font-mono tabular-nums text-[#4A6B58] shrink-0">
                              {new Date(entry.timestamp).toLocaleTimeString('pt-PT')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {alert.contactNotifications.length > 0 && (
                      <div className="pt-2 border-t border-[#EBF6EF]">
                        <p className="font-semibold text-[#112A1D] mb-1">
                          Contactos Notificados
                        </p>
                        <div className="space-y-1">
                          {alert.contactNotifications.map((cn, idx) => (
                            <div key={idx} className="flex items-center justify-between text-[11px] text-[#3E6350]">
                              <span className="flex items-center gap-1">
                                <Phone className="h-3 w-3 text-[#15803D]" />
                                {cn.contactName} ({cn.channel})
                              </span>
                              <span className="font-medium text-[#15803D]">{cn.status}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Hospital Staff Action Controls */}
                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#EBF6EF] pt-4">
                  <button
                    type="button"
                    disabled={updatingId === alert.id || alert.status === AlertStatus.RECEBIDO}
                    onClick={() =>
                      handleStatusChange(alert.id, AlertStatus.RECEBIDO, 'Equipa de Triagem Via Verde AVC')
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#B7E4C7] bg-[#ECFDF5] px-3.5 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#DCFCE7] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                    Confirmar Receção Hospitalar
                  </button>
                  <button
                    type="button"
                    disabled={updatingId === alert.id || alert.status === AlertStatus.EM_ATENDIMENTO}
                    onClick={() =>
                      handleStatusChange(
                        alert.id,
                        AlertStatus.EM_ATENDIMENTO,
                        'Equipa de Neurologia / Ambulância em deslocação'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Stethoscope className="h-4 w-4" />
                    Iniciar Atendimento AVC
                  </button>
                  <button
                    type="button"
                    disabled={
                      updatingId === alert.id || alert.status === AlertStatus.CANCELADO_FALSO_POSITIVO
                    }
                    onClick={() =>
                      handleStatusChange(
                        alert.id,
                        AlertStatus.CANCELADO_FALSO_POSITIVO,
                        'Encerrado após contacto de verificação com o utente'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DDD8] bg-white px-3.5 py-2 text-xs font-semibold text-[#3E6350] hover:bg-[#F7FCF9] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <XCircle className="h-4 w-4" />
                    Marcar Falso Positivo
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

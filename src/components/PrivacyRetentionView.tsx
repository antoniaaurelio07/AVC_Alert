import React, { useState } from 'react';
import { Trash2, Shield, Lock, Cpu, Clock } from 'lucide-react';
import { EmergencyAlert, TempCaptureRecord } from '../types';

interface PrivacyRetentionViewProps {
  tempCaptures: TempCaptureRecord[];
  alerts: EmergencyAlert[];
  onPurgeAllCaptures: () => Promise<void>;
}

export const PrivacyRetentionView: React.FC<PrivacyRetentionViewProps> = ({
  tempCaptures,
  alerts,
  onPurgeAllCaptures,
}) => {
  const [purging, setPurging] = useState(false);

  const handlePurge = async () => {
    setPurging(true);
    try {
      await onPurgeAllCaptures();
    } finally {
      setPurging(false);
    }
  };

  const formatRemaining24h = (expiresAtIso: string) => {
    const diffMs = Date.parse(expiresAtIso) - Date.now();
    if (diffMs <= 0) return 'Expirado (remoção iminente)';
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${mins}m restantes`;
  };

  return (
    <div className="space-y-8">
      {/* Architecture & Privacy-by-Design Guarantees (RNF02, RNF04, RNF05) */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-xl border border-[#CDE8D7] bg-white p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#14532D]">
            <Shield className="h-4 w-4 text-[#15803D]" />
            <span>Privacidade na Borda (RNF04)</span>
          </div>
          <p className="text-xs text-[#3E6350] leading-relaxed">
            A triagem inicial de presença e movimento ocorre localmente no dispositivo. Nenhum fluxo contínuo de vídeo
            bruto é transmitido para servidores externos.
          </p>
        </div>

        <div className="rounded-xl border border-[#CDE8D7] bg-white p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#14532D]">
            <Lock className="h-4 w-4 text-[#15803D]" />
            <span>Comunicação Protegida (RNF05)</span>
          </div>
          <p className="text-xs text-[#3E6350] leading-relaxed">
            Alertas estruturados, coordenadas GPS e recortes autorizados trafegam exclusivamente por canais
            criptografados (HTTPS / WSS) com controlo estrito de acesso.
          </p>
        </div>

        <div className="rounded-xl border border-[#CDE8D7] bg-white p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#14532D]">
            <Cpu className="h-4 w-4 text-[#15803D]" />
            <span>Portabilidade Edge (RNF02)</span>
          </div>
          <p className="text-xs text-[#3E6350] leading-relaxed">
            Compatível com PC, tablet e telemóvel via navegador, com pipeline de triagem leve compatível com modelos
            exportáveis (ONNX / TFLite) em câmaras inteligentes.
          </p>
        </div>
      </section>

      {/* RF10: 24-hour Automatic Deletion Table */}
      <section className="rounded-xl border border-[#CDE8D7] bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2F2E8] pb-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-[#112A1D]">
              Exclusão Automática de Imagens Temporárias em 24h
            </h2>
            <p className="text-xs text-[#3E6350]">
              Todas as capturas temporárias de triagem são apagadas automaticamente após 24 horas. Apenas os eventos de
              emergência autorizados permanecem no histórico hospitalar ({alerts.length} registos).
            </p>
          </div>

          <button
            type="button"
            disabled={purging || tempCaptures.length === 0}
            onClick={handlePurge}
            className="inline-flex items-center gap-2 rounded-lg border border-[#CDE8D7] bg-[#F7FCF9] px-4 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#ECFDF5] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-4 w-4 text-[#15803D]" />
            {purging ? 'A apagar...' : 'Limpar Buffer Temporário Agora'}
          </button>
        </div>

        {tempCaptures.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#CBE6D5] bg-[#F7FCF9] p-8 text-center space-y-2">
            <Clock className="mx-auto h-7 w-7 text-[#15803D]" />
            <p className="text-sm font-medium text-[#112A1D]">
              Nenhuma gravação ou captura temporária em armazenamento
            </p>
            <p className="text-xs text-[#4A6B58]">
              Quando uma triagem na borda registar um quadro de verificação, o respetivo prazo de exclusão automática de
              24 horas será listado aqui.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2F2E8] text-[#3E6350]">
                  <th className="py-2.5 pr-4 font-semibold">Câmara</th>
                  <th className="py-2.5 pr-4 font-semibold">Motivo do Gatilho</th>
                  <th className="py-2.5 pr-4 font-semibold">Data / Hora</th>
                  <th className="py-2.5 pr-4 font-semibold">Tamanho</th>
                  <th className="py-2.5 font-semibold text-right">Exclusão Automática</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBF6EF]">
                {tempCaptures.map((cap) => (
                  <tr key={cap.id} className="hover:bg-[#F7FCF9]">
                    <td className="py-3 pr-4 font-medium text-[#112A1D]">{cap.cameraName}</td>
                    <td className="py-3 pr-4 text-[#3E6350]">{cap.reason}</td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-[#4A6B58]">
                      {new Date(cap.capturedAt).toLocaleString('pt-PT')}
                    </td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-[#4A6B58]">{cap.sizeKb} KB</td>
                    <td className="py-3 text-right font-mono tabular-nums font-semibold text-[#15803D]">
                      {formatRemaining24h(cap.expiresAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

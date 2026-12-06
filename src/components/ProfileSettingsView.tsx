import React, { useState } from 'react';
import { MapPin, Plus, Trash2, Save, CheckCircle2, UserCheck } from 'lucide-react';
import { EmergencyContact, PatientProfile } from '../types';

interface ProfileSettingsViewProps {
  profile: PatientProfile;
  onSaveProfile: (updated: PatientProfile) => Promise<void>;
}

export const ProfileSettingsView: React.FC<ProfileSettingsViewProps> = ({
  profile,
  onSaveProfile,
}) => {
  const [form, setForm] = useState<PatientProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const [newContactName, setNewContactName] = useState('');
  const [newContactRel, setNewContactRel] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactChannel, setNewContactChannel] = useState<EmergencyContact['channel']>('Chamada');

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      setErrorMsg('O seu dispositivo não suporta geolocalização automática no navegador.');
      return;
    }
    setLocating(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          latitude: Number(pos.coords.latitude.toFixed(5)),
          longitude: Number(pos.coords.longitude.toFixed(5)),
        }));
        setLocating(false);
        setSavedMsg('Coordenadas GPS atualizadas. Carregue em Guardar Alterações para confirmar.');
      },
      () => {
        setLocating(false);
        setErrorMsg('Não foi possível obter a localização GPS. Verifique as permissões ou insira manualmente.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleAddContact = () => {
    if (!newContactName.trim() || !newContactPhone.trim()) return;
    const added: EmergencyContact = {
      id: `contact-${Date.now()}`,
      name: newContactName.trim(),
      relationship: newContactRel.trim() || 'Familiar / Cuidador',
      phone: newContactPhone.trim(),
      channel: newContactChannel,
    };
    setForm((prev) => ({
      ...prev,
      contacts: [...prev.contacts, added],
    }));
    setNewContactName('');
    setNewContactRel('');
    setNewContactPhone('');
  };

  const handleRemoveContact = (id: string) => {
    setForm((prev) => ({
      ...prev,
      contacts: prev.contacts.filter((c) => c.id !== id),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      await onSaveProfile(form);
      setSavedMsg('Perfil clínico, contactos e permissões guardados com sucesso.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao guardar o perfil.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {savedMsg && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#B7E4C7] bg-[#ECFDF5] px-5 py-3.5 text-sm text-[#14532D]">
          <CheckCircle2 className="h-5 w-5 text-[#15803D] shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-3.5 text-sm text-red-900">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Basic Emergency Profile & Location (RF11) */}
        <section className="lg:col-span-7 rounded-xl border border-[#CDE8D7] bg-white p-6 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-[#E2F2E8] pb-3">
            <UserCheck className="h-5 w-5 text-[#15803D]" />
            <div>
              <h2 className="text-base font-semibold text-[#112A1D]">
                Perfil do Utente e Localização de Emergência
              </h2>
              <p className="text-xs text-[#3E6350]">
                Estes dados são enviados para a equipa hospitalar em caso de alerta confirmado.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-xs font-semibold text-[#112A1D]">Nome Completo</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-lg border border-[#C3E3CF] bg-[#F7FCF9] px-3.5 py-2.5 text-sm text-[#112A1D]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#112A1D]">Idade</label>
              <input
                type="number"
                min={1}
                max={120}
                value={form.age}
                onChange={(e) => setForm({ ...form, age: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#C3E3CF] bg-[#F7FCF9] px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#112A1D]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#112A1D]">Grupo Sanguíneo</label>
              <input
                type="text"
                value={form.bloodType}
                onChange={(e) => setForm({ ...form, bloodType: e.target.value })}
                className="w-full rounded-lg border border-[#C3E3CF] bg-[#F7FCF9] px-3.5 py-2.5 text-sm text-[#112A1D]"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-xs font-semibold text-[#112A1D]">Morada Completa</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-lg border border-[#C3E3CF] bg-[#F7FCF9] px-3.5 py-2.5 text-sm text-[#112A1D]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#112A1D]">
              Notas Clínicas Relevantes (Medicação, Anticoagulantes, Alergias)
            </label>
            <textarea
              rows={2}
              value={form.medicalNotes}
              onChange={(e) => setForm({ ...form, medicalNotes: e.target.value })}
              className="w-full rounded-lg border border-[#C3E3CF] bg-[#F7FCF9] px-3.5 py-2.5 text-sm text-[#112A1D]"
            />
          </div>

          <div className="rounded-lg border border-[#E2F2E8] bg-[#F7FCF9] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#112A1D]">
                Coordenadas GPS para Seleção Hospitalar (RF07)
              </span>
              <button
                type="button"
                disabled={locating}
                onClick={handleUseCurrentGps}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B7E4C7] bg-white px-3 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-[#ECFDF5] transition-colors whitespace-nowrap shrink-0"
              >
                <MapPin className="h-3.5 w-3.5 text-[#15803D]" />
                {locating ? 'A obter GPS...' : 'Usar Localização Atual'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#4A6B58] mb-1">Latitude</label>
                <input
                  type="number"
                  step="0.00001"
                  value={form.latitude}
                  onChange={(e) => setForm({ ...form, latitude: Number(e.target.value) })}
                  className="w-full rounded-md border border-[#C3E3CF] bg-white px-3 py-1.5 text-xs font-mono tabular-nums text-[#112A1D]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#4A6B58] mb-1">Longitude</label>
                <input
                  type="number"
                  step="0.00001"
                  value={form.longitude}
                  onChange={(e) => setForm({ ...form, longitude: Number(e.target.value) })}
                  className="w-full rounded-md border border-[#C3E3CF] bg-white px-3 py-1.5 text-xs font-mono tabular-nums text-[#112A1D]"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Right: Permissions, Temporal Window & AI Signals (RF04, RF05, RF11) */}
        <section className="lg:col-span-5 rounded-xl border border-[#CDE8D7] bg-white p-6 space-y-5">
          <h2 className="text-base font-semibold text-[#112A1D] border-b border-[#E2F2E8] pb-3">
            Permissões, Janela Pré-Alerta e Sinais da IA
          </h2>

          <div className="space-y-3">
            <label className="flex items-start gap-3 rounded-lg border border-[#CDE8D7] bg-[#F7FCF9] p-4 cursor-pointer">
              <input
                type="checkbox"
                checked={form.authorizeImageDispatch}
                onChange={(e) => setForm({ ...form, authorizeImageDispatch: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-[#15803D]"
              />
              <div className="text-xs space-y-1">
                <p className="font-semibold text-[#112A1D]">
                  Autorizar envio de recorte de imagem ao hospital em caso de alerta (RF06 / RF11)
                </p>
                <p className="text-[#4A6B58]">
                  Apenas o fotograma exato do momento da emergência é anexado ao alerta hospitalar.
                </p>
              </div>
            </label>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-semibold text-[#112A1D]">
                  Janela de Validação Temporal Pré-Alerta (RF05)
                </label>
                <span className="font-mono tabular-nums font-bold text-[#15803D]">
                  {form.preAlertWindowSec} segundos
                </span>
              </div>
              <input
                type="range"
                min={3}
                max={10}
                step={1}
                value={form.preAlertWindowSec}
                onChange={(e) => setForm({ ...form, preAlertWindowSec: Number(e.target.value) })}
                className="w-full accent-[#15803D]"
              />
              <p className="text-[11px] text-[#4A6B58]">
                Tempo de confirmação antes de notificar o hospital, permitindo cancelar falsos alarmes.
              </p>
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#EBF6EF]">
            <p className="text-xs font-semibold text-[#112A1D]">
              Sinais Visuais Monitorizados pela IA (RF04)
            </p>
            <div className="grid grid-cols-1 gap-2 text-xs">
              {[
                { key: 'facialAsymmetry', label: 'Assimetria facial súbita' },
                { key: 'armDrop', label: 'Queda unilateral de membro superior' },
                { key: 'balanceLoss', label: 'Perda súbita de equilíbrio / postura' },
                { key: 'fallDetection', label: 'Queda súbita no chão' },
                { key: 'fainting', label: 'Desmaio ou prostração prolongada' },
                { key: 'respiratoryDistress', label: 'Desconforto respiratório ou agitação motora' },
              ].map((item) => {
                const k = item.key as keyof PatientProfile['detectionConfig'];
                return (
                  <label key={k} className="flex items-center gap-2.5 text-[#112A1D] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.detectionConfig[k]}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          detectionConfig: { ...form.detectionConfig, [k]: e.target.checked },
                        })
                      }
                      className="h-4 w-4 accent-[#15803D]"
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Emergency Contacts (RF08 + RF11) */}
      <section className="rounded-xl border border-[#CDE8D7] bg-white p-6 space-y-5">
        <div className="border-b border-[#E2F2E8] pb-3">
          <h2 className="text-base font-semibold text-[#112A1D]">
            Contactos de Emergência Familiares e Cuidadores (RF08)
          </h2>
          <p className="text-xs text-[#3E6350]">
            Notificados automaticamente em simultâneo com o envio do alerta ao hospital selecionado.
          </p>
        </div>

        <div className="divide-y divide-[#EBF6EF]">
          {form.contacts.map((contact) => (
            <div key={contact.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div>
                <p className="font-semibold text-[#112A1D]">
                  {contact.name}{' '}
                  <span className="text-xs font-normal text-[#4A6B58]">· {contact.relationship}</span>
                </p>
                <p className="text-xs font-mono tabular-nums text-[#3E6350]">
                  {contact.phone} · Canal: {contact.channel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleRemoveContact(contact.id)}
                className="inline-flex items-center gap-1 rounded-md border border-[#E2F2E8] px-2.5 py-1.5 text-xs font-medium text-[#4A6B58] hover:text-red-700 hover:border-red-200 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remover
              </button>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 pt-2 border-t border-[#EBF6EF]">
          <input
            type="text"
            placeholder="Nome do contacto"
            value={newContactName}
            onChange={(e) => setNewContactName(e.target.value)}
            className="rounded-lg border border-[#C3E3CF] bg-[#F7FCF9] px-3 py-2 text-xs text-[#112A1D]"
          />
          <input
            type="text"
            placeholder="Parentesco (ex: Filho)"
            value={newContactRel}
            onChange={(e) => setNewContactRel(e.target.value)}
            className="rounded-lg border border-[#C3E3CF] bg-[#F7FCF9] px-3 py-2 text-xs text-[#112A1D]"
          />
          <input
            type="tel"
            placeholder="Telefone (+351 ...)"
            value={newContactPhone}
            onChange={(e) => setNewContactPhone(e.target.value)}
            className="rounded-lg border border-[#C3E3CF] bg-[#F7FCF9] px-3 py-2 text-xs font-mono text-[#112A1D]"
          />
          <select
            value={newContactChannel}
            onChange={(e) => setNewContactChannel(e.target.value as EmergencyContact['channel'])}
            className="rounded-lg border border-[#C3E3CF] bg-[#F7FCF9] px-3 py-2 text-xs text-[#112A1D]"
          >
            <option value="Chamada">Chamada Direta</option>
            <option value="SMS">SMS Prioritário</option>
            <option value="App">Notificação App</option>
          </select>
          <button
            type="button"
            onClick={handleAddContact}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#B7E4C7] bg-[#ECFDF5] px-4 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#DCFCE7] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Adicionar
          </button>
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-[#15803D] px-6 py-3 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
        >
          <Save className="h-4 w-4" />
          {saving ? 'A guardar...' : 'Guardar Alterações do Perfil'}
        </button>
      </div>
    </form>
  );
};

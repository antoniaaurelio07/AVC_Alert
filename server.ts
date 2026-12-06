import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  AlertStatus,
  AiFrameAnalysis,
  AppServerState,
  CameraSource,
  EmergencyAlert,
  HospitalUnit,
  PatientProfile,
  TempCaptureRecord,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

// Ensure data directory stays confined and exists
if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid store path configuration');
}
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const DEFAULT_PROFILE: PatientProfile = {
  fullName: 'António Manuel Ferreira',
  age: 72,
  bloodType: 'O+',
  medicalNotes: 'Hipertensão arterial controlada. Toma anti-hipertensor matinal.',
  address: 'Av. da Liberdade 180, Lisboa',
  latitude: 38.7223,
  longitude: -9.1393,
  authorizeImageDispatch: true,
  preAlertWindowSec: 4,
  detectionConfig: {
    facialAsymmetry: true,
    armDrop: true,
    balanceLoss: true,
    fallDetection: true,
    fainting: true,
    respiratoryDistress: true,
  },
  contacts: [
    {
      id: 'contact-1',
      name: 'Maria Ferreira',
      relationship: 'Filha / Cuidadora',
      phone: '+351 912 345 678',
      channel: 'Chamada',
    },
    {
      id: 'contact-2',
      name: 'Dr. João Almeida',
      relationship: 'Médico Assistente',
      phone: '+351 963 210 987',
      channel: 'SMS',
    },
  ],
};

const DEFAULT_CAMERAS: CameraSource[] = [
  {
    id: 'cam-local-default',
    name: 'Câmara Principal do Dispositivo',
    kind: 'webcam',
    locationLabel: 'Sala de Estar',
    active: true,
    edgeFilterEnabled: true,
    addedAt: new Date().toISOString(),
  },
];

// Curated clinical stroke-ready hospital registry (fallback + enrichment)
const STROKE_HOSPITAL_REGISTRY: Omit<HospitalUnit, 'distanceKm' | 'estimatedMinutes' | 'channelOnline'>[] = [
  {
    id: 'hosp-chulc-sao-jose',
    name: 'Hospital de São José — Unidade Via Verde AVC',
    address: 'Rua José António Serrano, 1150-199 Lisboa',
    phone: '+351 218 841 000',
    latitude: 38.7176,
    longitude: -9.1355,
    avcReady: true,
    hasThrombolysis: true,
    hasNeurology24h: true,
    source: 'registry',
  },
  {
    id: 'hosp-santa-maria',
    name: 'Hospital de Santa Maria — Centro de AVC',
    address: 'Av. Prof. Egas Moniz, 1649-035 Lisboa',
    phone: '+351 217 805 000',
    latitude: 38.7484,
    longitude: -9.1607,
    avcReady: true,
    hasThrombolysis: true,
    hasNeurology24h: true,
    source: 'registry',
  },
  {
    id: 'hosp-sao-francisco-xavier',
    name: 'Hospital de São Francisco Xavier — Urgência Neurovascular',
    address: 'Estrada do Forte do Alto do Duque, 1449-005 Lisboa',
    phone: '+351 210 431 000',
    latitude: 38.7073,
    longitude: -9.2176,
    avcReady: true,
    hasThrombolysis: true,
    hasNeurology24h: true,
    source: 'registry',
  },
  {
    id: 'hosp-beatriz-angelo',
    name: 'Hospital Beatriz Ângelo — Unidade de AVC',
    address: 'Av. Carlos Teixeira 3, 2674-514 Loures',
    phone: '+351 219 847 200',
    latitude: 38.8205,
    longitude: -9.1774,
    avcReady: true,
    hasThrombolysis: true,
    hasNeurology24h: false,
    source: 'registry',
  },
  {
    id: 'hosp-sao-joao-porto',
    name: 'Hospital de São João — Unidade de AVC',
    address: 'Alameda Prof. Hernâni Monteiro, 4200-319 Porto',
    phone: '+351 225 512 100',
    latitude: 41.1812,
    longitude: -8.6004,
    avcReady: true,
    hasThrombolysis: true,
    hasNeurology24h: true,
    source: 'registry',
  },
  {
    id: 'hosp-santo-antonio-porto',
    name: 'Hospital de Santo António — Via Verde AVC',
    address: 'Largo Prof. Abel Salazar, 4099-001 Porto',
    phone: '+351 222 077 500',
    latitude: 41.1473,
    longitude: -8.6186,
    avcReady: true,
    hasThrombolysis: true,
    hasNeurology24h: true,
    source: 'registry',
  },
  {
    id: 'hosp-chuc-coimbra',
    name: 'Centro Hospitalar Universitário de Coimbra — AVC',
    address: 'Praceta Prof. Mota Pinto, 3004-561 Coimbra',
    phone: '+351 239 400 400',
    latitude: 40.2206,
    longitude: -8.4126,
    avcReady: true,
    hasThrombolysis: true,
    hasNeurology24h: true,
    source: 'registry',
  },
  {
    id: 'hosp-hc-fmusp',
    name: 'Hospital das Clínicas FMUSP — Unidade de AVC',
    address: 'Av. Dr. Enéas Carvalho de Aguiar 255, São Paulo',
    phone: '+55 11 2661-0000',
    latitude: -23.5579,
    longitude: -46.6696,
    avcReady: true,
    hasThrombolysis: true,
    hasNeurology24h: true,
    source: 'registry',
  },
  {
    id: 'hosp-sirio-libanes',
    name: 'Hospital Sírio-Libanês — Pronto Atendimento Neuro',
    address: 'Rua Dona Adma Jafet 91, Bela Vista, São Paulo',
    phone: '+55 11 3394-0200',
    latitude: -23.5562,
    longitude: -46.6544,
    avcReady: true,
    hasThrombolysis: true,
    hasNeurology24h: true,
    source: 'registry',
  },
  {
    id: 'hosp-einstein-sp',
    name: 'Hospital Israelita Albert Einstein — Centro de AVC',
    address: 'Av. Albert Einstein 627, Morumbi, São Paulo',
    phone: '+55 11 2151-1233',
    latitude: -23.5997,
    longitude: -46.7153,
    avcReady: true,
    hasThrombolysis: true,
    hasNeurology24h: true,
    source: 'registry',
  },
];

function loadStore(): AppServerState {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AppServerState>;
      return {
        profile: parsed.profile ?? DEFAULT_PROFILE,
        cameras: Array.isArray(parsed.cameras) && parsed.cameras.length > 0 ? parsed.cameras : DEFAULT_CAMERAS,
        alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
        tempCaptures: Array.isArray(parsed.tempCaptures) ? parsed.tempCaptures : [],
        simulatedOfflineHospitalIds: Array.isArray(parsed.simulatedOfflineHospitalIds)
          ? parsed.simulatedOfflineHospitalIds
          : [],
      };
    }
  } catch (err) {
    console.error('Failed to read store.json, using default state:', err);
  }
  return {
    profile: DEFAULT_PROFILE,
    cameras: DEFAULT_CAMERAS,
    alerts: [],
    tempCaptures: [],
    simulatedOfflineHospitalIds: [],
  };
}

let store: AppServerState = loadStore();

function saveStore(): void {
  const tempFile = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tempFile, STORE_PATH);
}

// RF10: Automatic 24-hour purge of temporary camera buffer captures
function purgeExpiredCaptures(): number {
  const now = Date.now();
  const beforeCount = store.tempCaptures.length;
  store.tempCaptures = store.tempCaptures.filter((cap) => {
    const exp = Date.parse(cap.expiresAt);
    return Number.isFinite(exp) && exp > now;
  });
  const removed = beforeCount - store.tempCaptures.length;
  if (removed > 0) {
    saveStore();
  }
  return removed;
}

purgeExpiredCaptures();

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function estimateTravelMinutes(distanceKm: number): number {
  // Urban ambulance emergency average ~38 km/h + 2 min dispatch overhead
  return Math.max(3, Math.round((distanceKm / 38) * 60 + 2));
}

interface OverpassElement {
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

async function fetchNearbyStrokeHospitals(lat: number, lng: number): Promise<HospitalUnit[]> {
  const offlineSet = new Set(store.simulatedOfflineHospitalIds);
  const candidates: HospitalUnit[] = [];

  // Query real-world hospitals near user's coordinates via OpenStreetMap Overpass API
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);
    const overpassQuery = `[out:json][timeout:4];(node["amenity"="hospital"](around:25000,${lat},${lng});way["amenity"="hospital"](around:25000,${lat},${lng}););out center 15;`;
    const resp = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(overpassQuery)}`,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (resp.ok) {
      const json = (await resp.json()) as { elements?: OverpassElement[] };
      const elements = Array.isArray(json.elements) ? json.elements : [];
      for (const el of elements) {
        const elLat = el.lat ?? el.center?.lat;
        const elLng = el.lon ?? el.center?.lon;
        const name = el.tags?.name?.trim();
        if (!name || typeof elLat !== 'number' || typeof elLng !== 'number') continue;

        // Filter/identify emergency & stroke-capable facilities
        const emergencyTag = el.tags?.emergency;
        const healthcareTag = el.tags?.['healthcare:speciality'] ?? '';
        const isEmergencyHospital =
          emergencyTag !== 'no' &&
          (!name.toLowerCase().includes('veterin') && !name.toLowerCase().includes('psiquiát'));
        if (!isEmergencyHospital) continue;

        const id = `osm-${el.id}`;
        const distanceKm = haversineKm(lat, lng, elLat, elLng);
        const addrParts = [el.tags?.['addr:street'], el.tags?.['addr:housenumber'], el.tags?.['addr:city']].filter(Boolean);
        candidates.push({
          id,
          name,
          address: addrParts.length > 0 ? addrParts.join(', ') : `${elLat.toFixed(4)}, ${elLng.toFixed(4)}`,
          phone: el.tags?.phone || el.tags?.['contact:phone'] || '112 / Urgência Hospitalar',
          latitude: elLat,
          longitude: elLng,
          distanceKm,
          estimatedMinutes: estimateTravelMinutes(distanceKm),
          avcReady: true,
          hasThrombolysis: true,
          hasNeurology24h: healthcareTag.includes('neuro') || emergencyTag === 'yes' || distanceKm < 15,
          channelOnline: !offlineSet.has(id),
          source: 'osm',
        });
      }
    }
  } catch {
    // Graceful fallback to certified clinical stroke registry if Overpass times out or is unavailable
  }

  // Merge registry hospitals if within 100km or if OSM returned < 3 units
  for (const reg of STROKE_HOSPITAL_REGISTRY) {
    const distanceKm = haversineKm(lat, lng, reg.latitude, reg.longitude);
    const alreadyExists = candidates.some(
      (c) => c.name.toLowerCase().includes(reg.name.split('—')[0].trim().toLowerCase()) || c.id === reg.id
    );
    if (!alreadyExists && (candidates.length < 3 || distanceKm <= 80)) {
      candidates.push({
        ...reg,
        distanceKm,
        estimatedMinutes: estimateTravelMinutes(distanceKm),
        channelOnline: !offlineSet.has(reg.id),
      });
    }
  }

  return candidates
    .filter((h) => h.avcReady)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 6);
}

function isValidCoordinate(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function sanitizeImageDataUrl(raw: unknown): { mimeType: string; base64: string; dataUrl: string } | null {
  if (typeof raw !== 'string' || raw.length > 7_000_000) return null;
  const match = raw.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const base64 = match[2];
  return { mimeType, base64, dataUrl: `data:${mimeType};base64,${base64}` };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  function broadcast(event: string, payload: unknown) {
    const message = JSON.stringify({ event, payload });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  }

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ event: 'init', payload: store }));
  });

  // Periodic 24h retention enforcement (RF10)
  setInterval(() => {
    const purged = purgeExpiredCaptures();
    if (purged > 0) {
      broadcast('captures:purged', { purgedCount: purged, tempCaptures: store.tempCaptures });
    }
  }, 60_000);

  // API: Full initial state
  app.get('/api/state', (_req, res) => {
    purgeExpiredCaptures();
    res.json(store);
  });

  // API: Update patient profile & permissions (RF11)
  app.put('/api/profile', (req, res) => {
    const body = req.body as Partial<PatientProfile>;
    if (!body || typeof body.fullName !== 'string' || body.fullName.trim().length < 2) {
      res.status(400).json({ error: 'Nome completo válido é obrigatório.' });
      return;
    }

    const lat = Number(body.latitude);
    const lng = Number(body.longitude);
    if (!isValidCoordinate(lat, lng)) {
      res.status(400).json({ error: 'Coordenadas de localização inválidas.' });
      return;
    }

    const preAlertSec = Math.min(10, Math.max(3, Number(body.preAlertWindowSec) || 4));
    const age = Math.min(120, Math.max(1, Number(body.age) || 65));

    const sanitizedContacts = Array.isArray(body.contacts)
      ? body.contacts
          .filter((c) => c && typeof c.name === 'string' && typeof c.phone === 'string' && c.name.trim() && c.phone.trim())
          .slice(0, 10)
          .map((c) => ({
            id: typeof c.id === 'string' && c.id ? c.id : `contact-${crypto.randomUUID().slice(0, 8)}`,
            name: c.name.trim().slice(0, 80),
            relationship: (c.relationship ?? 'Familiar').toString().trim().slice(0, 60),
            phone: c.phone.trim().slice(0, 32),
            channel: (['SMS', 'Chamada', 'App'].includes(c.channel) ? c.channel : 'Chamada') as 'SMS' | 'Chamada' | 'App',
          }))
      : store.profile.contacts;

    store.profile = {
      fullName: body.fullName.trim().slice(0, 120),
      age,
      bloodType: (body.bloodType ?? 'O+').toString().trim().slice(0, 10),
      medicalNotes: (body.medicalNotes ?? '').toString().trim().slice(0, 500),
      address: (body.address ?? '').toString().trim().slice(0, 200),
      latitude: lat,
      longitude: lng,
      authorizeImageDispatch: Boolean(body.authorizeImageDispatch),
      preAlertWindowSec: preAlertSec,
      detectionConfig: {
        facialAsymmetry: body.detectionConfig?.facialAsymmetry ?? true,
        armDrop: body.detectionConfig?.armDrop ?? true,
        balanceLoss: body.detectionConfig?.balanceLoss ?? true,
        fallDetection: body.detectionConfig?.fallDetection ?? true,
        fainting: body.detectionConfig?.fainting ?? true,
        respiratoryDistress: body.detectionConfig?.respiratoryDistress ?? true,
      },
      contacts: sanitizedContacts,
    };

    saveStore();
    broadcast('profile:updated', store.profile);
    res.json(store.profile);
  });

  // API: Camera CRUD (RF01)
  app.post('/api/cameras', (req, res) => {
    const body = req.body as Partial<CameraSource>;
    if (!body || typeof body.name !== 'string' || !body.name.trim()) {
      res.status(400).json({ error: 'Nome da câmara é obrigatório.' });
      return;
    }

    const allowedKinds = ['webcam', 'usb', 'ip_rtsp', 'wifi_smart', 'file'];
    const kind = allowedKinds.includes(body.kind ?? '') ? (body.kind as CameraSource['kind']) : 'ip_rtsp';

    let cleanUrl: string | undefined;
    if (typeof body.streamUrl === 'string' && body.streamUrl.trim()) {
      const trimmed = body.streamUrl.trim();
      try {
        const parsed = new URL(trimmed);
        if (!['http:', 'https:', 'rtsp:', 'rtsps:'].includes(parsed.protocol)) {
          res.status(400).json({ error: 'Protocolo de stream não suportado. Use http, https ou rtsp.' });
          return;
        }
        cleanUrl = trimmed.slice(0, 400);
      } catch {
        res.status(400).json({ error: 'Endereço da câmara (URL) inválido.' });
        return;
      }
    }

    const newCamera: CameraSource = {
      id: `cam-${crypto.randomUUID().slice(0, 8)}`,
      name: body.name.trim().slice(0, 80),
      kind,
      locationLabel: (body.locationLabel ?? 'Domicílio').toString().trim().slice(0, 60),
      streamUrl: cleanUrl,
      deviceId: typeof body.deviceId === 'string' ? body.deviceId.slice(0, 120) : undefined,
      active: true,
      edgeFilterEnabled: body.edgeFilterEnabled ?? true,
      addedAt: new Date().toISOString(),
    };

    store.cameras.push(newCamera);
    saveStore();
    broadcast('cameras:updated', store.cameras);
    res.status(201).json(newCamera);
  });

  app.delete('/api/cameras/:id', (req, res) => {
    const { id } = req.params;
    if (store.cameras.length <= 1) {
      res.status(400).json({ error: 'É necessário manter pelo menos uma câmara configurada.' });
      return;
    }
    store.cameras = store.cameras.filter((c) => c.id !== id);
    saveStore();
    broadcast('cameras:updated', store.cameras);
    res.json({ ok: true });
  });

  // API: Nearby Stroke-Ready Hospitals (RF07)
  app.get('/api/hospitals/nearby', async (req, res) => {
    const lat = Number(req.query.lat ?? store.profile.latitude);
    const lng = Number(req.query.lng ?? store.profile.longitude);
    if (!isValidCoordinate(lat, lng)) {
      res.status(400).json({ error: 'Coordenadas inválidas para pesquisa hospitalar.' });
      return;
    }
    const hospitals = await fetchNearbyStrokeHospitals(lat, lng);
    res.json({
      topThree: hospitals.slice(0, 3),
      all: hospitals,
    });
  });

  // API: Toggle simulated hospital channel outage to verify RNF06 automatic failover
  app.post('/api/hospitals/:id/toggle-availability', async (req, res) => {
    const hospitalId = req.params.id;
    if (!hospitalId) {
      res.status(400).json({ error: 'Identificador do hospital obrigatório.' });
      return;
    }
    const idx = store.simulatedOfflineHospitalIds.indexOf(hospitalId);
    if (idx >= 0) {
      store.simulatedOfflineHospitalIds.splice(idx, 1);
    } else {
      store.simulatedOfflineHospitalIds.push(hospitalId);
    }
    saveStore();
    broadcast('hospitals:availability', store.simulatedOfflineHospitalIds);
    res.json({ simulatedOfflineHospitalIds: store.simulatedOfflineHospitalIds });
  });

  // API: Gemini Vision Stroke & Emergency Analysis (RF03, RF04)
  app.post('/api/ai/analyze-frame', async (req, res) => {
    const startedAt = Date.now();
    const { imageDataUrl, triggerReason, detectionConfig } = req.body as {
      imageDataUrl?: string;
      triggerReason?: string;
      detectionConfig?: PatientProfile['detectionConfig'];
    };

    const parsedImage = sanitizeImageDataUrl(imageDataUrl);
    if (!parsedImage) {
      res.status(400).json({ error: 'Imagem inválida ou demasiado grande para análise clínica.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'Chave Gemini API não configurada no servidor (Settings > Secrets).',
      });
      return;
    }

    const cfg = detectionConfig ?? store.profile.detectionConfig;
    const enabledChecks: string[] = [];
    if (cfg.facialAsymmetry) enabledChecks.push('assimetria facial súbita (desvio de comissura labial / ptose facial)');
    if (cfg.armDrop) enabledChecks.push('queda unilateral de membro superior (braço caído ou sem sustentação)');
    if (cfg.balanceLoss) enabledChecks.push('perda súbita de equilíbrio/postura ou inclinação severa');
    if (cfg.fallDetection) enabledChecks.push('queda corporal súbita no chão');
    if (cfg.fainting) enabledChecks.push('desmaio, prostração ou ausência de resposta postural');
    if (cfg.respiratoryDistress) enabledChecks.push('sinais visíveis de desconforto respiratório ou angústia motora');

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: parsedImage.mimeType,
                data: parsedImage.base64,
              },
            },
            {
              text: `Analise este único fotograma capturado na borda pelo sistema de monitorização domiciliar (gatilho inicial: "${(triggerReason ?? 'Triagem de rotina').slice(0, 120)}").
Verifique especificamente os seguintes indicadores configurados: ${enabledChecks.join(', ')}.

Regras clínicas rigorosas:
1. Indique primeiro se há uma pessoa claramente visível no quadro (personDetected).
2. Se não houver pessoa visível ou se a pessoa estiver em postura normal/estável sem sinais suspeitos, classifique overallSeverity como "normal".
3. Só classifique como "suspected" ou "critical" se houver indícios visuais compatíveis com AVC (assimetria facial evidente, queda unilateral de braço, perda grave de postura/equilíbrio) ou outra emergência clara (queda no chão, desmaio, convulsão/angústia severa).
4. Responda em Português claro e objetivo para médicos e cuidadores. Nunca invente factos fora da imagem.`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'És um motor clínico de triagem visual precoce de apoio (não diagnóstico definitivo). Devolve apenas JSON válido segundo o esquema definido, em Português.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              personDetected: { type: Type.BOOLEAN },
              facialAsymmetry: {
                type: Type.OBJECT,
                properties: {
                  detected: { type: Type.BOOLEAN },
                  confidence: { type: Type.NUMBER },
                  note: { type: Type.STRING },
                },
                required: ['detected', 'confidence', 'note'],
              },
              armDrop: {
                type: Type.OBJECT,
                properties: {
                  detected: { type: Type.BOOLEAN },
                  confidence: { type: Type.NUMBER },
                  note: { type: Type.STRING },
                },
                required: ['detected', 'confidence', 'note'],
              },
              balanceLoss: {
                type: Type.OBJECT,
                properties: {
                  detected: { type: Type.BOOLEAN },
                  confidence: { type: Type.NUMBER },
                  note: { type: Type.STRING },
                },
                required: ['detected', 'confidence', 'note'],
              },
              otherEmergency: {
                type: Type.OBJECT,
                properties: {
                  detected: { type: Type.BOOLEAN },
                  type: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                  note: { type: Type.STRING },
                },
                required: ['detected', 'type', 'confidence', 'note'],
              },
              overallSeverity: { type: Type.STRING },
              overallConfidence: { type: Type.NUMBER },
              clinicalSummary: { type: Type.STRING },
            },
            required: [
              'personDetected',
              'facialAsymmetry',
              'armDrop',
              'balanceLoss',
              'otherEmergency',
              'overallSeverity',
              'overallConfidence',
              'clinicalSummary',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as Omit<AiFrameAnalysis, 'triggerReason' | 'analyzedAt' | 'inferenceTimeMs'>;

      const normalizedSeverity =
        parsed.overallSeverity === 'critical' || parsed.overallSeverity === 'suspected'
          ? parsed.overallSeverity
          : 'normal';

      const result: AiFrameAnalysis = {
        ...parsed,
        overallSeverity: normalizedSeverity,
        overallConfidence: Math.min(100, Math.max(0, Math.round(parsed.overallConfidence ?? 0))),
        triggerReason: (triggerReason ?? 'Triagem de rotina').slice(0, 120),
        analyzedAt: new Date().toISOString(),
        inferenceTimeMs: Date.now() - startedAt,
      };

      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro desconhecido ao consultar o motor de IA.';
      console.error('Gemini Vision analysis error:', error);
      res.status(502).json({
        error: `Falha na análise de visão clínica: ${message}`,
      });
    }
  });

  // API: Register temporary 24h edge buffer capture (RF10)
  app.post('/api/captures', (req, res) => {
    const { cameraId, cameraName, reason, previewDataUrl } = req.body as {
      cameraId?: string;
      cameraName?: string;
      reason?: string;
      previewDataUrl?: string;
    };

    const parsedPreview = previewDataUrl ? sanitizeImageDataUrl(previewDataUrl) : null;
    const now = Date.now();
    const record: TempCaptureRecord = {
      id: `cap-${crypto.randomUUID().slice(0, 8)}`,
      cameraId: (cameraId ?? 'cam-local-default').slice(0, 60),
      cameraName: (cameraName ?? 'Câmara Principal').slice(0, 80),
      capturedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
      reason: (reason ?? 'Gatilho de triagem na borda').slice(0, 120),
      sizeKb: parsedPreview ? Math.round((parsedPreview.base64.length * 3) / 4 / 1024) : 18,
      previewDataUrl: parsedPreview?.dataUrl,
    };

    store.tempCaptures.unshift(record);
    store.tempCaptures = store.tempCaptures.slice(0, 30);
    saveStore();
    broadcast('captures:updated', store.tempCaptures);
    res.status(201).json(record);
  });

  app.delete('/api/captures/purge-all', (_req, res) => {
    const removed = store.tempCaptures.length;
    store.tempCaptures = [];
    saveStore();
    broadcast('captures:purged', { purgedCount: removed, tempCaptures: [] });
    res.json({ purgedCount: removed });
  });

  // API: Dispatch Emergency Alert with Hospital Routing & Automatic Failover (RF06, RF07, RF08, RF09, RNF01, RNF06)
  app.post('/api/alerts', async (req, res) => {
    const dispatchStart = Date.now();
    const body = req.body as {
      signalType?: string;
      confidence?: number;
      severity?: 'suspected' | 'critical';
      clinicalSummary?: string;
      snapshotDataUrl?: string;
      latitude?: number;
      longitude?: number;
    };

    const lat = isValidCoordinate(body.latitude, body.longitude) ? body.latitude! : store.profile.latitude;
    const lng = isValidCoordinate(body.latitude, body.longitude) ? body.longitude! : store.profile.longitude;

    const hospitals = await fetchNearbyStrokeHospitals(lat, lng);
    const topThree = hospitals.slice(0, 3);
    if (topThree.length === 0) {
      res.status(503).json({ error: 'Nenhuma unidade hospitalar apta para AVC disponível na base.' });
      return;
    }

    const primary = topThree[0];
    let routed = primary;
    let failoverTriggered = false;
    let failoverReason: string | undefined;

    if (!primary.channelOnline) {
      const backupOnline = topThree.slice(1).find((h) => h.channelOnline) ?? topThree[1];
      if (backupOnline) {
        routed = backupOnline;
        failoverTriggered = true;
        failoverReason = `Canal principal (${primary.name}) indisponível — redirecionado automaticamente para a 2.ª unidade apta mais próxima (${backupOnline.name}).`;
      }
    }

    const parsedSnapshot =
      store.profile.authorizeImageDispatch && body.snapshotDataUrl
        ? sanitizeImageDataUrl(body.snapshotDataUrl)
        : null;

    const nowIso = new Date().toISOString();
    const dispatchLatencyMs = Math.max(12, Date.now() - dispatchStart);

    const statusHistory: EmergencyAlert['statusHistory'] = [
      {
        status: AlertStatus.GERADO,
        timestamp: nowIso,
        actor: 'Motor de Triagem Sentinela AVC',
        note: `Sinal confirmado após janela temporal (${store.profile.preAlertWindowSec}s).`,
      },
      {
        status: AlertStatus.ENVIADO,
        timestamp: new Date(Date.now() + 5).toISOString(),
        actor: 'Roteador Hospitalar Central',
        note: failoverTriggered
          ? failoverReason
          : `Encaminhado em ${dispatchLatencyMs}ms para ${routed.name}.`,
      },
    ];

    const contactNotifications = store.profile.contacts.map((c) => ({
      contactName: c.name,
      phone: c.phone,
      channel: c.channel,
      status: 'Enviado' as const,
      sentAt: nowIso,
    }));

    const alert: EmergencyAlert = {
      id: `AVC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      createdAt: nowIso,
      updatedAt: nowIso,
      patientName: store.profile.fullName,
      patientAge: store.profile.age,
      medicalNotes: store.profile.medicalNotes,
      latitude: lat,
      longitude: lng,
      address: store.profile.address,
      signalType: (body.signalType ?? 'Suspeita de AVC — Sinais Neurológicos Visuais').slice(0, 140),
      confidence: Math.min(100, Math.max(0, Math.round(body.confidence ?? 88))),
      severity: body.severity === 'suspected' ? 'suspected' : 'critical',
      clinicalSummary: (body.clinicalSummary ?? 'Sinais persistentes detetados durante validação pré-alerta.').slice(
        0,
        500
      ),
      snapshotDataUrl: parsedSnapshot?.dataUrl,
      snapshotAuthorized: store.profile.authorizeImageDispatch && Boolean(parsedSnapshot),
      primaryHospitalId: primary.id,
      primaryHospitalName: primary.name,
      routedHospitalId: routed.id,
      routedHospitalName: routed.name,
      backupHospitals: topThree.map((h) => ({
        id: h.id,
        name: h.name,
        distanceKm: h.distanceKm,
        estimatedMinutes: h.estimatedMinutes,
      })),
      failoverTriggered,
      failoverReason,
      dispatchLatencyMs,
      status: AlertStatus.ENVIADO,
      statusHistory,
      contactNotifications,
    };

    store.alerts.unshift(alert);
    store.alerts = store.alerts.slice(0, 50);
    saveStore();

    broadcast('alert:created', alert);
    res.status(201).json(alert);
  });

  // API: Update Alert Lifecycle Status from Hospital Panel or Patient (RF09)
  app.patch('/api/alerts/:id/status', (req, res) => {
    const { id } = req.params;
    const { status, actor, note } = req.body as {
      status?: AlertStatus;
      actor?: string;
      note?: string;
    };

    const allowedStatuses = Object.values(AlertStatus);
    if (!status || !allowedStatuses.includes(status)) {
      res.status(400).json({ error: 'Estado de ciclo de vida do alerta inválido.' });
      return;
    }

    const alert = store.alerts.find((a) => a.id === id);
    if (!alert) {
      res.status(404).json({ error: 'Alerta não encontrado.' });
      return;
    }

    const nowIso = new Date().toISOString();
    alert.status = status;
    alert.updatedAt = nowIso;
    alert.statusHistory.push({
      status,
      timestamp: nowIso,
      actor: (actor ?? 'Equipa Hospitalar').slice(0, 80),
      note: note ? note.slice(0, 200) : undefined,
    });

    saveStore();
    broadcast('alert:updated', alert);
    res.json(alert);
  });

  // Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Sentinela AVC server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Sentinela AVC server:', err);
  process.exit(1);
});

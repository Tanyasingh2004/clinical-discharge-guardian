/**
 * CareGuardian SLM API Client (src/lib/slmApi.ts)
 * Handles live FastAPI PyTorch/HuggingFace SLM backend discovery (VITE_SLM_API_URL /
 * NEXT_PUBLIC_SLM_API_URL -> http://localhost:8000 fallback), health polling, and clean
 * graceful fallback to pre-computed real model outputs for the 4 preset cases on Vercel.
 */

export type TargetLanguage = 'Hindi' | 'Bengali';

export interface SlmHealthStatus {
  connected: boolean;
  slmUrl: string;
  pillText: string;
  modelId: string;
  device: string;
  quantizationMode: string;
  latencyMs: number | null;
}

export interface AnalyzePayload {
  text: string;
  target_language: TargetLanguage;
  confidence_threshold?: number;
  preset_id?: string | null;
  patient?: Record<string, unknown>;
}

export function resolveSlmApiBaseUrl(): string {
  // 1. Check query/localStorage runtime override (for ngrok / cloudflare GPU tunnels)
  if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search);
      const qUrl = params.get('slm_url');
      if (qUrl) {
        window.localStorage.setItem('CAREGUARDIAN_SLM_URL', qUrl.replace(/\/+$/, ''));
      }
      const stored = window.localStorage.getItem('CAREGUARDIAN_SLM_URL');
      if (stored) return stored.replace(/\/+$/, '');
    } catch {
      // Ignore storage access errors
    }
  }

  // 2. Vite / Next.js environment variables
  const viteEnv =
    typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, string> }).env
      ? (import.meta as unknown as { env: Record<string, string> }).env.VITE_SLM_API_URL
      : undefined;
  const nextEnv =
    typeof process !== 'undefined' && process.env
      ? process.env.NEXT_PUBLIC_SLM_API_URL || process.env.VITE_SLM_API_URL
      : undefined;

  return (viteEnv || nextEnv || 'http://localhost:8000').replace(/\/+$/, '');
}

export async function checkSlmBackendHealth(baseUrl?: string): Promise<SlmHealthStatus> {
  const slmUrl = (baseUrl || resolveSlmApiBaseUrl()).replace(/\/+$/, '');
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), 2500) : null;

  try {
    const res = await fetch(`${slmUrl}/api/health`, {
      method: 'GET',
      signal: controller ? controller.signal : undefined,
    });
    if (timeout) clearTimeout(timeout);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    const device = String(data.device || 'cpu').toUpperCase();
    const modelFull = String((data.models && data.models.slm_bilingual_rewriter) || 'Qwen/Qwen2.5-3B-Instruct');
    const modelShort = modelFull.includes('Qwen2.5-3B') ? 'Qwen2.5-3B' : modelFull.split('/').pop() || 'SLM';
    const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();

    return {
      connected: true,
      slmUrl,
      pillText: `SLM Backend: Connected [${modelShort} • ${device}]`,
      modelId: modelFull,
      device,
      quantizationMode: String(data.quantization_mode || '4-bit NF4 / BFloat16'),
      latencyMs: Math.round(ended - started),
    };
  } catch {
    if (timeout) clearTimeout(timeout);
    return {
      connected: false,
      slmUrl,
      pillText: 'Offline / Demo Mode',
      modelId: 'Qwen/Qwen2.5-3B-Instruct (Pre-computed / Fallback)',
      device: 'SERVERLESS_FALLBACK',
      quantizationMode: 'Pre-computed 4-preset snapshot',
      latencyMs: null,
    };
  }
}

export const PRESET_IDS = new Set([
  'CASE-01',
  'DEMO-MEDAL-EDGE',
  'DEMO-NEGATIONS',
  'DEMO-CORRUPTED',
]);

export async function analyzeWithSlmFallback(
  payload: AnalyzePayload,
  preferredSlmUrl?: string
): Promise<Record<string, unknown>> {
  const slmUrl = (preferredSlmUrl || resolveSlmApiBaseUrl()).replace(/\/+$/, '');

  // Attempt live Python PyTorch / Hugging Face SLM Backend first
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeout = controller ? setTimeout(() => controller.abort(), 6000) : null;
    const liveRes = await fetch(`${slmUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller ? controller.signal : undefined,
      body: JSON.stringify({
        discharge_text: payload.text,
        target_language: payload.target_language,
        confidence_threshold: payload.confidence_threshold ?? 0.80,
      }),
    });
    if (timeout) clearTimeout(timeout);
    if (liveRes.ok) {
      const liveData = await liveRes.json();
      return {
        ...liveData,
        slm_connection: {
          mode: 'LIVE_PYTHON_SLM',
          slm_url: slmUrl,
          requires_live_python_backend: false,
        },
      };
    }
  } catch {
    // Fall through cleanly to serverless/precomputed fallback
  }

  // Fallback on public Vercel / offline demo mode
  const isPreset = Boolean(payload.preset_id && PRESET_IDS.has(payload.preset_id));
  const fallbackRes = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: payload.text,
      target_language: payload.target_language,
      confidence_threshold: payload.confidence_threshold ?? 0.80,
      preset_id: payload.preset_id || null,
      patient: payload.patient || {},
    }),
  });

  const fallbackData = await fallbackRes.json();
  return {
    ...fallbackData,
    slm_connection: {
      mode: isPreset ? 'PRECOMPUTED_PRESET_FALLBACK' : 'OFFLINE_CUSTOM_FALLBACK',
      slm_url: slmUrl,
      is_preset: isPreset,
      requires_live_python_backend: !isPreset,
      notice: isPreset
        ? 'Python SLM GPU backend offline — showing pre-computed Qwen2.5-3B reference snapshot.'
        : 'Arbitrary custom text detected while Python SLM backend is offline. Connect local/tunnel FastAPI backend for live PyTorch Qwen2.5-3B weights inference.',
    },
  };
}

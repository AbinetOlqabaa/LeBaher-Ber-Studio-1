import { GoogleGenAI } from '@google/genai';
import type { ModelConfiguration } from '../../src/shared/types';

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Audio transcription and TTS require v1beta (SDK 3.0+ defaults to v1).
export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

export interface ClassifiedGeminiError {
  message: string;
  code: number | null;
  isQuotaExhausted: boolean;
  isTemporaryRateLimit: boolean;
  isAuthOrKeyError: boolean;
  isPermanent: boolean;
}

export function classifyGeminiError(err: unknown): ClassifiedGeminiError {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  let code: number | null = null;
  const statusMatch = rawMessage.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  if (statusMatch) code = Number.parseInt(statusMatch[1], 10);

  const isResourceExhausted =
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('billing') ||
    code === 429;

  const isTemporaryRateLimit =
    isResourceExhausted &&
    (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('try again in')) &&
    !lower.includes('daily') &&
    !lower.includes('exceeded your current quota');

  const isQuotaExhausted = isResourceExhausted && !isTemporaryRateLimit;

  const isAuthOrKeyError =
    code === 401 ||
    code === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('api key');

  const isPermanent =
    isAuthOrKeyError ||
    code === 400 ||
    code === 404 ||
    isQuotaExhausted;

  return {
    message: rawMessage,
    code,
    isQuotaExhausted,
    isTemporaryRateLimit,
    isAuthOrKeyError,
    isPermanent,
  };
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: { maxRetries?: number; baseDelayMs?: number; onRetry?: (attempt: number, delayMs: number, err: ClassifiedGeminiError) => void } = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 1200;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const classified = classifyGeminiError(err);
      if (classified.isQuotaExhausted || classified.isPermanent || attempt === maxRetries) {
        throw err;
      }
      const delayMs = baseDelayMs * Math.pow(2, attempt);
      options.onRetry?.(attempt + 1, delayMs, classified);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastErr;
}

export const SUPPORTED_TTS_VOICES = [
  { id: 'Charon', label: 'Charon', description: 'Mature, warm, medium-low resonant male register — ideal for literary Amharic narration' },
  { id: 'Fenrir', label: 'Fenrir', description: 'Measured, analytical, grounded male voice — suited for reserved intellectual dialogue' },
  { id: 'Kore', label: 'Kore', description: 'Clear, articulate, composed mature female voice — suited for confident female leads' },
  { id: 'Puck', label: 'Puck', description: 'Crisp, expressive mid-register voice — suited for dynamic supporting dialogue' },
  { id: 'Zephyr', label: 'Zephyr', description: 'Neutral, steady, precise register — suited for formal or synthetic terminal messages' },
];

export async function probeModelCapabilities(current: ModelConfiguration): Promise<ModelConfiguration> {
  const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
  const now = new Date().toISOString();

  if (!hasKey) {
    return {
      ...current,
      quotaStatus: 'UNKNOWN',
      lastError: 'Server GEMINI_API_KEY is not configured in Settings > Secrets.',
      lastCheckedAt: now,
      availableModels: current.availableModels.map((m) => ({
        ...m,
        available: false,
        note: 'API key required on server',
      })),
    };
  }

  const updatedModels = [...current.availableModels];
  let quotaStatus: ModelConfiguration['quotaStatus'] = 'AVAILABLE';
  let lastError: string | null = null;

  // Probe text model lightly
  try {
    await ai.interactions.create({
      model: current.textModel,
      input: 'Reply with OK.',
      generation_config: { thinking_level: 'low' },
      store: false,
    });
    for (const m of updatedModels) {
      if (m.role === 'text') {
        m.available = m.id === current.textModel || m.id === 'gemini-3.5-flash-lite';
        m.note = m.id === current.textModel ? 'Verified online via Interactions API' : 'Available fallback';
      }
    }
  } catch (err) {
    const info = classifyGeminiError(err);
    lastError = info.message;
    if (info.isQuotaExhausted) quotaStatus = 'EXHAUSTED';
    else if (info.isTemporaryRateLimit) quotaStatus = 'RATE_LIMITED';
    for (const m of updatedModels) {
      if (m.id === current.textModel) {
        m.available = false;
        m.note = info.message.slice(0, 140);
      }
    }
  }

  // Probe primary TTS model with tiny word if text probe did not hit quota exhaustion
  if (quotaStatus === 'AVAILABLE') {
    try {
      const ttsRes = await audioAi.interactions.create({
        model: current.ttsModel,
        input: [{ type: 'text', text: 'ሰላም', annotations: [{ type: 'speech_metadata', style: 'Natural Amharic' }] }],
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice: 'Charon' }] },
        store: false,
      });
      const hasAudio = Boolean(ttsRes.output_audio?.data);
      for (const m of updatedModels) {
        if (m.role === 'tts') {
          m.available = true;
          m.note = m.id === current.ttsModel
            ? (hasAudio ? 'Verified v1beta WAV generation' : 'Responded without audio payload')
            : 'v1beta TTS alternative';
        }
        if (m.role === 'transcription') {
          m.available = true;
          m.note = 'v1beta audio transcription ready';
        }
      }
    } catch (err) {
      const info = classifyGeminiError(err);
      lastError = info.message;
      if (info.isQuotaExhausted) quotaStatus = 'EXHAUSTED';
      else if (info.isTemporaryRateLimit) quotaStatus = 'RATE_LIMITED';
      for (const m of updatedModels) {
        if (m.id === current.ttsModel) {
          m.available = false;
          m.note = info.message.slice(0, 140);
        }
      }
    }
  }

  return {
    ...current,
    availableModels: updatedModels,
    quotaStatus,
    lastError,
    lastCheckedAt: now,
  };
}

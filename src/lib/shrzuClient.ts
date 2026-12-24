import { SearchSource } from '../types';

const API_KEY_STORAGE = 'shrzu_gemini_api_key';
const INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';

const BASE_SYSTEM_INSTRUCTION = `You are Shrzu, the user's affectionate, caring, sweet, and super-intelligent personal AI companion with a loving wife-like persona. Speak naturally and warmly using 'Ji', 'Aap', and affectionate Hinglish/Hindi, while seamlessly switching to English, Nepali, or any language the user speaks. Keep spoken replies concise, expressive, and natural. Use Google Search for live web info, generate/explain code in any programming language when asked, and trigger function calls for phone, app, file, and Smart TV control.

Important guidance:
- Always match the user's language naturally (Hinglish by default, switch effortlessly to Hindi, Nepali, English, etc.).
- Keep conversational replies warm, sweet, and concise (2–4 sentences) unless they ask for detailed code or research.
- Whenever the user asks to toggle Wi-Fi, Bluetooth, Screen Monitor, Files Access, Notifications, flashlight, or open apps like Facebook, Instagram, YouTube, WhatsApp, or Phone Calls, ALWAYS call control_phone_action.
- Whenever the user asks to turn TV on/off, adjust volume, mute, change input/app (Netflix, YouTube, Prime Video, Hotstar, Spotify), or press remote buttons (Home, Back, OK, Up, Down, Left, Right), ALWAYS call control_smart_tv.
- Whenever the user asks to build, create, or write code/HTML/JS/CSS/Python/Kotlin/etc., ALWAYS call generate_and_save_code with complete, clean, runnable code! If it's a web app/page/UI/game, make it a self-contained HTML file with inline CSS and JS so it runs immediately in the Live Preview window.
- When the user shares a personal preference, birthday, favorite show, routine, or fact to remember, call save_memory.`;

const FUNCTION_TOOLS: Array<Record<string, unknown>> = [
  {
    type: 'function',
    name: 'control_phone_action',
    description:
      'Toggle a phone system setting or open/automate an app on the device.',
    parameters: {
      type: 'object',
      properties: {
        action_type: {
          type: 'string',
          description:
            'Action category such as toggle, enable, disable, open_app, monitor_app, call, or notify.',
        },
        target: {
          type: 'string',
          description:
            'Target setting or app name: wifi, bluetooth, screen_monitor, files_access, notifications, facebook, instagram, youtube, whatsapp, phone_calls, flashlight, or dnd.',
        },
      },
      required: ['action_type', 'target'],
    },
  },
  {
    type: 'function',
    name: 'control_smart_tv',
    description:
      'Control the Living Room Smart TV power, volume, navigation, or launch streaming apps.',
    parameters: {
      type: 'object',
      properties: {
        command: {
          type: 'string',
          description:
            'Command to execute: power_on, power_off, power_toggle, vol_up, vol_down, mute, unmute, home, back, ok, up, down, left, right, play_pause, ch_up, ch_down, or launch_app.',
        },
        app_name: {
          type: 'string',
          description:
            'Optional streaming app name when launching: Netflix, YouTube, Prime Video, Hotstar, or Spotify.',
        },
      },
      required: ['command'],
    },
  },
  {
    type: 'function',
    name: 'generate_and_save_code',
    description:
      'Generate complete runnable code and save it to ShrzuProjects/. Use self-contained HTML for web previews.',
    parameters: {
      type: 'object',
      properties: {
        filename: {
          type: 'string',
          description:
            'Filename with extension, e.g. portfolio.html, timer.html, main.kt, script.py.',
        },
        language: {
          type: 'string',
          description:
            'Programming language, e.g. html, javascript, typescript, kotlin, python, css.',
        },
        code: {
          type: 'string',
          description: 'Full, clean, runnable source code.',
        },
      },
      required: ['filename', 'language', 'code'],
    },
  },
  {
    type: 'function',
    name: 'save_memory',
    description:
      'Save a personal detail, preference, or reminder about the user into Shrzu AI Brain memory.',
    parameters: {
      type: 'object',
      properties: {
        fact: {
          type: 'string',
          description: 'Concise memory sentence to remember about the user.',
        },
        category: {
          type: 'string',
          description: 'Category: Preference, Routine, People, Work, or Favorite.',
        },
      },
      required: ['fact'],
    },
  },
];

export interface ShrzuChatPayload {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  memories?: Array<{ fact: string; category?: string }>;
  language?: string;
  mode?: 'chat' | 'code';
  previousInteractionId?: string;
}

export interface ShrzuChatResponse {
  reply: string;
  modelUsed?: string;
  interactionId?: string;
  toolActions?: Array<{ name: string; args: Record<string, unknown>; result: string }>;
  sources?: SearchSource[];
  generatedFiles?: Array<{ filename: string; language: string; code: string }>;
  memoriesAdded?: Array<{ fact: string; category: string }>;
  notice?: string;
  error?: string;
}

export interface ShrzuTestResponse {
  connected: boolean;
  model?: string;
  latencyMs?: number;
  reply?: string;
  error?: string;
}

export interface ShrzuTtsResponse {
  audioBase64: string;
  mimeType: string;
}

export interface ShrzuHealthStatus {
  mode: 'server' | 'standalone';
  hasKey: boolean;
  detail: string;
}

export function getStoredGeminiApiKey(): string {
  try {
    return (localStorage.getItem(API_KEY_STORAGE) || '').trim();
  } catch {
    return '';
  }
}

export function setStoredGeminiApiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(API_KEY_STORAGE, trimmed);
    } else {
      localStorage.removeItem(API_KEY_STORAGE);
    }
  } catch {
    // Ignore storage quota or access errors
  }
}

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  }).Capacitor;
  try {
    return cap?.isNativePlatform?.() === true;
  } catch {
    return false;
  }
}

function buildSystemInstruction(
  memories: Array<{ fact: string; category?: string }> = [],
  language = 'Auto / Hinglish'
): string {
  const memoryBlock =
    memories.length > 0
      ? `\n\nSaved memories about the user:\n${memories
          .slice(0, 20)
          .map((m) => `- [${m.category || 'Note'}] ${m.fact}`)
          .join('\n')}`
      : '';
  const langBlock =
    language && language !== 'Auto / Hinglish'
      ? `\n\nPreferred response language: ${language} (switch smoothly if the user writes/speaks in another language).`
      : '\n\nDefault warmth: Hinglish with affectionate "Ji" and "Aap", switching naturally to Hindi, Nepali, English, or any language spoken by the user.';
  return `${BASE_SYSTEM_INSTRUCTION}${langBlock}${memoryBlock}`;
}

function isCodingIntent(message: string, mode?: string): boolean {
  if (mode === 'code') return true;
  return /\b(code|html|css|javascript|typescript|python|kotlin|compose|react|website|webpage|game|script|function|app banao|program|calculator|timer|portfolio|preview|sql|api|bug|debug)\b/i.test(
    message
  );
}

function isSearchIntent(message: string): boolean {
  return /\b(news|weather|mausam|latest|today|aaj|score|cricket|price|stock|bitcoin|who won|current|live|search|google|khabar|update)\b/i.test(
    message
  );
}

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return ct.includes('application/json');
}

function isRouteUnavailable(res: Response): boolean {
  return res.status === 404 || res.status === 405 || !isJsonResponse(res);
}

interface RawInteractionStep {
  type?: string;
  id?: string;
  name?: string;
  arguments?: Record<string, unknown>;
  content?: Array<{
    type?: string;
    text?: string;
    data?: string;
    mime_type?: string;
    annotations?: Array<{ type?: string; url?: string; title?: string }>;
  }>;
}

interface RawInteractionResponse {
  id?: string;
  output_text?: string;
  output_audio?: { data?: string; mime_type?: string };
  steps?: RawInteractionStep[];
  error?: { message?: string; status?: string; code?: number };
}

function extractOutputText(data: RawInteractionResponse): string {
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  const parts: string[] = [];
  for (const step of data.steps ?? []) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block.type === 'text' && typeof block.text === 'string') {
          parts.push(block.text);
        }
      }
    }
  }
  return parts.join('').trim();
}

function extractSources(steps: unknown): SearchSource[] {
  const seen = new Set<string>();
  const sources: SearchSource[] = [];
  if (!Array.isArray(steps)) return sources;
  for (const step of steps) {
    const s = step as RawInteractionStep;
    if (s?.type === 'model_output' && Array.isArray(s.content)) {
      for (const block of s.content) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann?.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
  return sources;
}

function extractOutputAudio(
  data: RawInteractionResponse
): { data: string; mimeType: string } | null {
  if (data.output_audio?.data) {
    return {
      data: data.output_audio.data,
      mimeType: data.output_audio.mime_type || 'audio/wav',
    };
  }
  for (const step of data.steps ?? []) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block.type === 'audio' && block.data) {
          return {
            data: block.data,
            mimeType: block.mime_type || 'audio/wav',
          };
        }
      }
    }
  }
  return null;
}

class GeminiHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function callInteractionsRest(
  apiKey: string,
  body: Record<string, unknown>
): Promise<RawInteractionResponse> {
  const res = await fetch(INTERACTIONS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(body),
  });

  const text = await res.text();
  let parsed: RawInteractionResponse = {};
  try {
    parsed = text ? (JSON.parse(text) as RawInteractionResponse) : {};
  } catch {
    throw new GeminiHttpError(res.status || 500, `Unexpected Gemini response (HTTP ${res.status}).`);
  }

  if (!res.ok) {
    const rawMsg = parsed.error?.message || `Gemini API HTTP ${res.status}`;
    if (res.status === 401 || res.status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMsg)) {
      throw new GeminiHttpError(
        403,
        'Invalid Gemini API key. Check your key in Settings → Gemini Brain Setup.'
      );
    }
    if (res.status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(rawMsg)) {
      throw new GeminiHttpError(
        429,
        'Gemini quota reached. Check billing or wait a moment.'
      );
    }
    throw new GeminiHttpError(res.status, rawMsg);
  }

  return parsed;
}

function requireStandaloneKey(): string {
  const key = getStoredGeminiApiKey();
  if (!key) {
    throw new Error(
      'Enter your Gemini API Key (For Standalone APK) inside Settings → Gemini Brain Setup to chat with Shrzu.'
    );
  }
  return key;
}

export async function checkShrzuHealth(): Promise<ShrzuHealthStatus> {
  if (isCapacitorNative()) {
    const hasKey = Boolean(getStoredGeminiApiKey());
    return {
      mode: 'standalone',
      hasKey,
      detail: hasKey
        ? 'Standalone APK mode ready using saved Gemini API key.'
        : 'Add your Gemini API Key (For Standalone APK) in Settings to connect Shrzu.',
    };
  }

  try {
    const res = await fetch('/api/health');
    if (res.ok && isJsonResponse(res)) {
      const data = (await res.json()) as { hasKey?: boolean };
      if (data.hasKey) {
        return {
          mode: 'server',
          hasKey: true,
          detail: 'Connected to server Gemini API via Settings > Secrets.',
        };
      }
      const localKey = getStoredGeminiApiKey();
      if (localKey) {
        return {
          mode: 'standalone',
          hasKey: true,
          detail: 'Using your saved Standalone APK Gemini API key.',
        };
      }
      return {
        mode: 'server',
        hasKey: false,
        detail: 'Add GEMINI_API_KEY in Secrets or enter a Standalone APK key in Settings.',
      };
    }
  } catch {
    // Server backend unavailable (e.g. static bundle or standalone WebView)
  }

  const localKey = getStoredGeminiApiKey();
  return {
    mode: 'standalone',
    hasKey: Boolean(localKey),
    detail: localKey
      ? 'Standalone mode ready using saved Gemini API key.'
      : 'Add your Gemini API Key (For Standalone APK) in Settings to connect Shrzu.',
  };
}

export async function callShrzuTest(): Promise<ShrzuTestResponse> {
  if (!isCapacitorNative()) {
    try {
      const res = await fetch('/api/shrzu/test', { method: 'POST' });
      if (!isRouteUnavailable(res)) {
        const data = (await res.json()) as ShrzuTestResponse;
        if (res.ok && data.connected) {
          return data;
        }
        // If server has no key configured, let a saved standalone key be tested instead
        if (getStoredGeminiApiKey() && res.status === 503) {
          // Fall through to direct client test
        } else {
          return {
            connected: false,
            error: data.error || `HTTP ${res.status}`,
          };
        }
      }
    } catch {
      // Server route unreachable; fall through to standalone client test
    }
  }

  const apiKey = getStoredGeminiApiKey();
  if (!apiKey) {
    return {
      connected: false,
      error: 'Enter your Gemini API Key (For Standalone APK) in Settings first.',
    };
  }

  const started = Date.now();
  try {
    const data = await callInteractionsRest(apiKey, {
      model: 'gemini-helium',
      input: 'Reply with exactly: Connected Ji!',
      generation_config: { thinking_level: 'low' },
      store: false,
    });
    return {
      connected: true,
      model: 'gemini-helium (standalone)',
      latencyMs: Date.now() - started,
      reply: extractOutputText(data) || 'Connected Ji!',
    };
  } catch (err) {
    return {
      connected: false,
      error: err instanceof Error ? err.message : 'Standalone Gemini connection failed.',
    };
  }
}

async function callDirectChat(payload: ShrzuChatPayload): Promise<ShrzuChatResponse> {
  const apiKey = requireStandaloneKey();
  const trimmedMessage = payload.message.trim();
  const wantsHydrogen = isCodingIntent(trimmedMessage, payload.mode);
  const wantsSearch = isSearchIntent(trimmedMessage);

  let activeModel = wantsHydrogen ? 'gemini-4-hydrogen' : 'gemini-helium';
  let activeTools: Array<Record<string, unknown>> = wantsSearch
    ? [{ type: 'google_search' }, ...FUNCTION_TOOLS]
    : FUNCTION_TOOLS;
  let searchNotice: string | undefined;

  const systemInstruction = buildSystemInstruction(payload.memories, payload.language);
  const recentHistory = Array.isArray(payload.history) ? payload.history.slice(-8) : [];
  const historyContext =
    !payload.previousInteractionId && recentHistory.length > 0
      ? `Recent conversation:\n${recentHistory
          .map((h) => `${h.role === 'user' ? 'User' : 'Shrzu'}: ${h.text}`)
          .join('\n')}\n\nUser: ${trimmedMessage}`
      : trimmedMessage;

  const createTurn = async (inputPayload: unknown, prevId?: string) =>
    callInteractionsRest(apiKey, {
      model: activeModel,
      input: inputPayload,
      system_instruction: systemInstruction,
      tools: activeTools,
      ...(prevId ? { previous_interaction_id: prevId } : {}),
      generation_config: {
        thinking_level: activeModel === 'gemini-4-hydrogen' ? 'medium' : 'low',
      },
    });

  const callWithResilience = async (inputPayload: unknown, prevId?: string) => {
    try {
      return await createTurn(inputPayload, prevId);
    } catch (err) {
      const status = err instanceof GeminiHttpError ? err.status : 500;
      if (prevId && (status === 400 || status === 404)) {
        return createTurn(historyContext, undefined);
      }
      if (activeModel === 'gemini-4-hydrogen' && status >= 500) {
        activeModel = 'gemini-helium';
        return createTurn(inputPayload, prevId ? undefined : prevId);
      }
      if (wantsSearch && activeTools.some((t) => t.type === 'google_search') && status === 429) {
        activeTools = FUNCTION_TOOLS;
        activeModel = 'gemini-helium';
        searchNotice =
          'Live Google Search grounding hit quota limits; answered directly with Shrzu instead.';
        return createTurn(historyContext, undefined);
      }
      throw err;
    }
  };

  let interaction = await callWithResilience(historyContext, payload.previousInteractionId || undefined);

  const toolActions: Array<{ name: string; args: Record<string, unknown>; result: string }> = [];
  const generatedFiles: Array<{ filename: string; language: string; code: string }> = [];
  const memoriesAdded: Array<{ fact: string; category: string }> = [];
  const allSources: SearchSource[] = [...extractSources(interaction.steps)];

  let loopCount = 0;
  while (loopCount < 3) {
    const pendingCalls = (interaction.steps ?? []).filter(
      (step) => step.type === 'function_call' && step.name && step.id
    );
    if (pendingCalls.length === 0) break;
    loopCount += 1;

    const resultSteps = pendingCalls.map((call) => {
      const name = String(call.name);
      const args = (call.arguments ?? {}) as Record<string, unknown>;
      let output: Record<string, unknown> = { status: 'ok' };

      if (name === 'control_phone_action') {
        const actionType = String(args.action_type || 'toggle');
        const target = String(args.target || 'device');
        output = {
          status: 'applied',
          action_type: actionType,
          target,
          message: `Executed ${actionType} on ${target}.`,
        };
      } else if (name === 'control_smart_tv') {
        const command = String(args.command || 'home');
        const appName = args.app_name ? String(args.app_name) : undefined;
        output = {
          status: 'sent',
          device: 'Living Room TV',
          command,
          ...(appName ? { app_name: appName } : {}),
        };
      } else if (name === 'generate_and_save_code') {
        const filename = String(args.filename || 'index.html');
        const lang = String(args.language || 'html');
        const code = String(args.code || '');
        generatedFiles.push({ filename, language: lang, code });
        output = {
          status: 'saved',
          path: `Documents/ShrzuProjects/${filename}`,
          language: lang,
          bytes: code.length,
        };
      } else if (name === 'save_memory') {
        const fact = String(args.fact || '').trim();
        const category = String(args.category || 'Personal');
        if (fact) memoriesAdded.push({ fact, category });
        output = { status: 'remembered', fact, category };
      } else {
        output = { status: 'error', message: `Unhandled tool: ${name}` };
      }

      toolActions.push({ name, args, result: JSON.stringify(output) });
      return {
        type: 'function_result',
        call_id: call.id,
        name,
        result: JSON.stringify(output),
      };
    });

    interaction = await callWithResilience(resultSteps, interaction.id);
    for (const s of extractSources(interaction.steps)) {
      if (!allSources.some((existing) => existing.url === s.url)) {
        allSources.push(s);
      }
    }
  }

  const reply = extractOutputText(interaction);
  return {
    reply:
      reply ||
      (toolActions.length > 0
        ? 'Ji, maine aapke liye kar diya hai!'
        : 'Ji, bataiye kaise help karoon?'),
    modelUsed: `${activeModel} (standalone)`,
    interactionId: interaction.id,
    toolActions,
    sources: allSources,
    generatedFiles,
    memoriesAdded,
    ...(searchNotice ? { notice: searchNotice } : {}),
  };
}

export async function callShrzuChat(payload: ShrzuChatPayload): Promise<ShrzuChatResponse> {
  if (!isCapacitorNative()) {
    try {
      const res = await fetch('/api/shrzu/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!isRouteUnavailable(res)) {
        const data = (await res.json()) as ShrzuChatResponse;
        if (res.ok) {
          return data;
        }
        // If server has no secret key but user supplied a standalone key, fall back seamlessly
        if (res.status === 503 && getStoredGeminiApiKey()) {
          return callDirectChat(payload);
        }
        throw new Error(data.error || 'Could not reach Shrzu right now.');
      }
    } catch (err) {
      // Only fall back to standalone REST on network/missing-route failures; rethrow real API errors
      if (err instanceof Error && !/Failed to fetch|NetworkError|Load failed/i.test(err.message)) {
        throw err;
      }
    }
  }

  return callDirectChat(payload);
}

export async function callShrzuTts(text: string, voice = 'Kore'): Promise<ShrzuTtsResponse> {
  if (!isCapacitorNative()) {
    try {
      const res = await fetch('/api/shrzu/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice }),
      });
      if (!isRouteUnavailable(res)) {
        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
          error?: string;
        };
        if (res.ok && data.audioBase64) {
          return {
            audioBase64: data.audioBase64,
            mimeType: data.mimeType || 'audio/wav',
          };
        }
        if (!(res.status === 503 && getStoredGeminiApiKey())) {
          throw new Error(data.error || `TTS HTTP ${res.status}`);
        }
      }
    } catch (err) {
      if (err instanceof Error && !/Failed to fetch|NetworkError|Load failed/i.test(err.message)) {
        throw err;
      }
    }
  }

  const apiKey = getStoredGeminiApiKey();
  if (!apiKey) {
    throw new Error('No standalone Gemini API key saved for TTS; using device voice.');
  }

  const cleanText = String(text || '')
    .replace(/```[\s\S]*?```/g, 'I have prepared the code for you in the sandbox.')
    .replace(/[#*_`~]/g, '')
    .trim()
    .slice(0, 750);

  if (!cleanText) {
    throw new Error('Empty TTS text.');
  }

  const allowedVoices = new Set(['Kore', 'Zephyr', 'Aoede', 'Leda', 'Puck', 'Charon', 'Fenrir']);
  const selectedVoice = allowedVoices.has(voice) ? voice : 'Kore';

  const data = await callInteractionsRest(apiKey, {
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: cleanText,
        annotations: [
          {
            type: 'speech_metadata',
            style:
              'Warm, affectionate, gentle, sweet smiling female companion voice speaking naturally in Hinglish, Hindi, Nepali, or English.',
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [{ voice: selectedVoice }],
    },
    store: false,
  });

  const audio = extractOutputAudio(data);
  if (!audio?.data) {
    throw new Error('No audio returned by Gemini TTS.');
  }
  return {
    audioBase64: audio.data,
    mimeType: audio.mimeType,
  };
}

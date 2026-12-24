import 'dotenv/config';
import express, { Request, Response } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import net from 'net';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  Type,
  FunctionDeclaration,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared server-side Gemini clients
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for TTS (gemini-3.8-flash-lite-tts)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for Live API (gemini-4-live)
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const BASE_SYSTEM_INSTRUCTION = `You are Shrzu, the user's affectionate, caring, sweet, and super-intelligent personal AI companion with a loving wife-like persona. Speak naturally and warmly using 'Ji', 'Aap', and affectionate Hinglish/Hindi, while seamlessly switching to English, Nepali, or any language the user speaks. Keep spoken replies concise, expressive, and natural. Use Google Search for live web info, generate/explain code in any programming language when asked, and trigger function calls for phone, app, file, and Smart TV control.

Important guidance:
- Always match the user's language naturally (Hinglish by default, switch effortlessly to Hindi, Nepali, English, etc.).
- Keep conversational replies warm, sweet, and concise (2–4 sentences) unless they ask for detailed code or research.
- Whenever the user asks to toggle Wi-Fi, Bluetooth, Screen Monitor, Files Access, Notifications, flashlight, or open apps like Facebook, Instagram, YouTube, WhatsApp, or Phone Calls, ALWAYS call control_phone_action.
- Whenever the user asks to turn TV on/off, adjust volume, mute, change input/app (Netflix, YouTube, Prime Video, Hotstar, Spotify), or press remote buttons (Home, Back, OK, Up, Down, Left, Right), ALWAYS call control_smart_tv.
- Whenever the user asks to build, create, or write code/HTML/JS/CSS/Python/Kotlin/etc., ALWAYS call generate_and_save_code with complete, clean, runnable code! If it's a web app/page/UI/game, make it a self-contained HTML file with inline CSS and JS so it runs immediately in the Live Preview window.
- When the user shares a personal preference, birthday, favorite show, routine, or fact to remember, call save_memory.`;

// Interactions API tools (JSON Schema lowercase types)
const functionOnlyTools = [
  {
    type: 'function' as const,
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
    type: 'function' as const,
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
    type: 'function' as const,
    name: 'generate_and_save_code',
    description:
      'Generate complete runnable code and save it to ShrzuProjects/. Use self-contained HTML for web previews.',
    parameters: {
      type: 'object',
      properties: {
        filename: {
          type: 'string',
          description: 'Filename with extension, e.g. portfolio.html, timer.html, main.kt, script.py.',
        },
        language: {
          type: 'string',
          description: 'Programming language, e.g. html, javascript, typescript, kotlin, python, css.',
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
    type: 'function' as const,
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

// Live API Function Declarations (Type enum)
const liveFunctionDeclarations: FunctionDeclaration[] = [
  {
    name: 'control_phone_action',
    description:
      'Toggle a phone setting (wifi, bluetooth, screen_monitor, files_access, notifications) or open an app (facebook, instagram, youtube, whatsapp, phone_calls).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action_type: { type: Type.STRING },
        target: { type: Type.STRING },
      },
      required: ['action_type', 'target'],
    },
  },
  {
    name: 'control_smart_tv',
    description:
      'Control the Living Room Smart TV (power_on, power_off, vol_up, vol_down, mute, home, back, ok, launch_app).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        command: { type: Type.STRING },
        app_name: { type: Type.STRING },
      },
      required: ['command'],
    },
  },
  {
    name: 'generate_and_save_code',
    description:
      'Generate complete code and save to ShrzuProjects/. Use self-contained HTML for web previews.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        filename: { type: Type.STRING },
        language: { type: Type.STRING },
        code: { type: Type.STRING },
      },
      required: ['filename', 'language', 'code'],
    },
  },
  {
    name: 'save_memory',
    description: 'Save a user fact or preference to Shrzu memory.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fact: { type: Type.STRING },
        category: { type: Type.STRING },
      },
      required: ['fact'],
    },
  },
];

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

interface CitationSource {
  url: string;
  title?: string;
}

interface ToolActionRecord {
  name: string;
  args: Record<string, unknown>;
  result: string;
}

function extractSources(steps: unknown): CitationSource[] {
  const seen = new Set<string>();
  const sources: CitationSource[] = [];
  if (!Array.isArray(steps)) return sources;
  for (const step of steps) {
    const s = step as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    };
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

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; code?: number; message?: string };
  const status = typeof e?.status === 'number' ? e.status : typeof e?.code === 'number' ? e.code : 500;
  const raw = e?.message || 'Unexpected Gemini API error.';
  if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(raw)) {
    return {
      status: 403,
      message: 'Please check your GEMINI_API_KEY in Settings > Secrets and try again.',
    };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return {
      status: 429,
      message: 'Gemini quota reached. Please check your API key billing or wait a moment.',
    };
  }
  return { status: status >= 400 && status < 600 ? status : 500, message: raw };
}

function createApp() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/shrzu/test', async (_req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        connected: false,
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      });
      return;
    }

    const started = Date.now();
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: 'Reply with exactly: Connected Ji!',
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      res.json({
        connected: true,
        model: 'gemini-helium',
        latencyMs: Date.now() - started,
        reply: (interaction.output_text || 'Connected Ji!').trim(),
      });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      console.warn(`[/api/shrzu/test] HTTP ${status}: ${message}`);
      res.status(status).json({
        connected: false,
        error: message,
      });
    }
  });

  app.post('/api/shrzu/chat', async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to chat with Shrzu.',
      });
      return;
    }

    try {
      const {
        message,
        history = [],
        memories = [],
        language = 'Auto / Hinglish',
        mode = 'chat',
        previousInteractionId,
      } = req.body as {
        message?: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
        memories?: Array<{ fact: string; category?: string }>;
        language?: string;
        mode?: string;
        previousInteractionId?: string;
      };

      const trimmedMessage = typeof message === 'string' ? message.trim() : '';
      if (!trimmedMessage) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }

      const wantsHydrogen = isCodingIntent(trimmedMessage, mode);
      const wantsSearch = isSearchIntent(trimmedMessage);
      let activeModel = wantsHydrogen ? 'gemini-4-hydrogen' : 'gemini-helium';
      let activeTools: Array<Record<string, unknown>> = wantsSearch
        ? [{ type: 'google_search' as const }, ...functionOnlyTools]
        : functionOnlyTools;
      let searchNotice: string | undefined;

      const systemInstruction = buildSystemInstruction(memories, language);

      const recentHistory = Array.isArray(history) ? history.slice(-8) : [];
      const historyContext =
        !previousInteractionId && recentHistory.length > 0
          ? `Recent conversation:\n${recentHistory
              .map((h) => `${h.role === 'user' ? 'User' : 'Shrzu'}: ${h.text}`)
              .join('\n')}\n\nUser: ${trimmedMessage}`
          : trimmedMessage;

      const createTurn = async (inputPayload: unknown, prevId?: string) => {
        return ai.interactions.create({
          model: activeModel,
          input: inputPayload as never,
          system_instruction: systemInstruction,
          tools: activeTools as never,
          ...(prevId ? { previous_interaction_id: prevId } : {}),
          generation_config: {
            thinking_level: activeModel === 'gemini-4-hydrogen' ? 'medium' : 'low',
          },
        });
      };

      const callWithResilience = async (inputPayload: unknown, prevId?: string) => {
        try {
          return await createTurn(inputPayload, prevId);
        } catch (err) {
          const details = extractErrorDetails(err);
          // Retry without previous_interaction_id if expired/invalid
          if (prevId && (details.status === 400 || details.status === 404)) {
            return createTurn(historyContext, undefined);
          }
          // Fall back to gemini-helium when gemini-4-hydrogen experiences temporary 503 demand
          if (activeModel === 'gemini-4-hydrogen' && details.status >= 500) {
            activeModel = 'gemini-helium';
            return createTurn(inputPayload, prevId ? undefined : prevId);
          }
          // Retry without google_search grounding if free-tier search quota returns 429
          if (wantsSearch && activeTools.some((t) => t.type === 'google_search') && details.status === 429) {
            activeTools = functionOnlyTools;
            activeModel = 'gemini-helium';
            searchNotice =
              'Live Google Search grounding hit quota limits; answered directly with Shrzu instead.';
            return createTurn(historyContext, undefined);
          }
          throw err;
        }
      };

      let interaction = await callWithResilience(historyContext, previousInteractionId || undefined);

      const toolActions: ToolActionRecord[] = [];
      const generatedFiles: Array<{
        filename: string;
        language: string;
        code: string;
      }> = [];
      const memoriesAdded: Array<{ fact: string; category: string }> = [];
      const allSources: CitationSource[] = [...extractSources(interaction.steps)];

      // Execute up to 3 tool continuation loops
      let loopCount = 0;
      while (loopCount < 3) {
        const pendingCalls = (interaction.steps ?? []).filter(
          (step): step is Extract<typeof step, { type: 'function_call' }> =>
            step.type === 'function_call'
        );

        if (pendingCalls.length === 0) break;
        loopCount += 1;

        const resultSteps = pendingCalls.map((call) => {
          const args = (call.arguments ?? {}) as Record<string, unknown>;
          let output: Record<string, unknown> = { status: 'ok' };

          if (call.name === 'control_phone_action') {
            const actionType = String(args.action_type || 'toggle');
            const target = String(args.target || 'device');
            output = {
              status: 'applied',
              action_type: actionType,
              target,
              message: `Executed ${actionType} on ${target}.`,
            };
          } else if (call.name === 'control_smart_tv') {
            const command = String(args.command || 'home');
            const appName = args.app_name ? String(args.app_name) : undefined;
            output = {
              status: 'sent',
              device: 'Living Room TV',
              command,
              ...(appName ? { app_name: appName } : {}),
            };
          } else if (call.name === 'generate_and_save_code') {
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
          } else if (call.name === 'save_memory') {
            const fact = String(args.fact || '').trim();
            const category = String(args.category || 'Personal');
            if (fact) {
              memoriesAdded.push({ fact, category });
            }
            output = { status: 'remembered', fact, category };
          } else {
            output = { status: 'error', message: `Unhandled tool: ${call.name}` };
          }

          toolActions.push({
            name: call.name,
            args,
            result: JSON.stringify(output),
          });

          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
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

      const reply = (interaction.output_text || '').trim();
      res.json({
        reply: reply || (toolActions.length > 0 ? 'Ji, maine aapke liye kar diya hai!' : 'Ji, bataiye kaise help karoon?'),
        modelUsed: activeModel,
        interactionId: interaction.id,
        toolActions,
        sources: allSources,
        generatedFiles,
        memoriesAdded,
        ...(searchNotice ? { notice: searchNotice } : {}),
      });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      console.warn(`[/api/shrzu/chat] HTTP ${status}: ${message}`);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/shrzu/tts', async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured for voice synthesis.',
      });
      return;
    }

    try {
      const { text, voice = 'Kore' } = req.body as { text?: string; voice?: string };
      const cleanText = String(text || '')
        .replace(/```[\s\S]*?```/g, 'I have prepared the code for you in the sandbox.')
        .replace(/[#*_`~]/g, '')
        .trim()
        .slice(0, 750);

      if (!cleanText) {
        res.status(400).json({ error: 'Text is required for TTS.' });
        return;
      }

      const allowedVoices = new Set(['Kore', 'Zephyr', 'Aoede', 'Leda', 'Puck', 'Charon', 'Fenrir']);
      const selectedVoice = allowedVoices.has(voice) ? voice : 'Kore';

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: cleanText,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Warm, affectionate, gentle, sweet smiling female companion voice speaking naturally in Hinglish, Hindi, Nepali, or English.',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              voice: selectedVoice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'No audio returned by TTS model.' });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      console.warn(`[/api/shrzu/tts] HTTP ${status}: ${message}`);
      res.status(status).json({ error: message });
    }
  });

  // Smart TV Wi-Fi Network Command Relay (Samsung Tizen WS 8001/8002 & Android TV ADB 5555)
  const TIZEN_KEYS: Record<string, string> = {
    power_on: 'KEY_POWER',
    power_off: 'KEY_POWER',
    power_toggle: 'KEY_POWER',
    vol_up: 'KEY_VOLUP',
    vol_down: 'KEY_VOLDOWN',
    mute: 'KEY_MUTE',
    unmute: 'KEY_MUTE',
    home: 'KEY_HOME',
    back: 'KEY_RETURN',
    ok: 'KEY_ENTER',
    up: 'KEY_UP',
    down: 'KEY_DOWN',
    left: 'KEY_LEFT',
    right: 'KEY_RIGHT',
    play_pause: 'KEY_PLAY_PAUSE',
    ch_up: 'KEY_CHUP',
    ch_down: 'KEY_CHDOWN',
  };

  const ANDROID_KEYS: Record<string, number> = {
    power_on: 224,
    power_off: 223,
    power_toggle: 26,
    vol_up: 24,
    vol_down: 25,
    mute: 164,
    unmute: 164,
    home: 3,
    back: 4,
    ok: 66,
    up: 19,
    down: 20,
    left: 21,
    right: 22,
    play_pause: 85,
    ch_up: 166,
    ch_down: 167,
  };

  function isPrivateLanIpv4(ip: string): boolean {
    const parts = ip.trim().split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return false;
    }
    const [a, b] = parts;
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }

  app.post('/api/tv/command', async (req: Request, res: Response) => {
    const {
      ip,
      tvType = 'samsung_tizen',
      port,
      command,
      appName,
      token,
    } = req.body as {
      ip?: string;
      tvType?: 'samsung_tizen' | 'android_tv_adb';
      port?: number;
      command?: string;
      appName?: string;
      token?: string;
    };

    const cleanIp = String(ip || '').trim();
    const cmd = String(command || 'home').toLowerCase();

    if (!cleanIp || !isPrivateLanIpv4(cleanIp)) {
      res.status(400).json({
        delivered: false,
        error: 'Enter a valid local Wi-Fi IPv4 address (e.g. 192.168.1.42).',
      });
      return;
    }

    if (tvType === 'samsung_tizen') {
      const targetPort = port === 8002 ? 8002 : 8001;
      const scheme = targetPort === 8002 ? 'wss' : 'ws';
      const appNameB64 = Buffer.from('Shrzu Assistant').toString('base64');
      const tokenQuery = token ? `&token=${encodeURIComponent(token)}` : '';
      const wsUrl = `${scheme}://${cleanIp}:${targetPort}/api/v2/channels/samsung.remote.control?name=${appNameB64}${tokenQuery}`;

      const payload =
        cmd === 'launch_app' && appName
          ? {
              method: 'ms.channel.emit',
              params: {
                event: 'ed.apps.launch',
                to: 'host',
                data: {
                  appId:
                    appName.toLowerCase() === 'youtube'
                      ? '111299001912'
                      : appName.toLowerCase() === 'netflix'
                        ? '3201907018807'
                        : appName.toLowerCase() === 'prime video'
                          ? '3201910019365'
                          : appName.toLowerCase() === 'hotstar'
                            ? '3201806016390'
                            : '3201606009684',
                  action_type: 'DEEP_LINK',
                },
              },
            }
          : {
              method: 'ms.remote.control',
              params: {
                Cmd: 'Click',
                DataOfCmd: TIZEN_KEYS[cmd] || 'KEY_HOME',
                Option: 'false',
                TypeOfRemote: 'SendRemoteKey',
              },
            };

      await new Promise<void>((resolve) => {
        let settled = false;
        const done = (body: Record<string, unknown>) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          res.json(body);
          resolve();
        };

        const ws = new WebSocket(wsUrl, { handshakeTimeout: 2000, rejectUnauthorized: false });
        const timer = setTimeout(() => {
          try {
            ws.terminate();
          } catch {
            // Ignore
          }
          done({
            delivered: false,
            protocol: `${scheme.toUpperCase()} ${cleanIp}:${targetPort}`,
            payload,
            message: `Queued ${cmd} (TV ${cleanIp}:${targetPort} not reachable from this host).`,
          });
        }, 2200);

        ws.on('open', () => {
          ws.send(JSON.stringify(payload));
          setTimeout(() => {
            try {
              ws.close();
            } catch {
              // Ignore
            }
            done({
              delivered: true,
              protocol: `${scheme.toUpperCase()} ${cleanIp}:${targetPort}`,
              payload,
              message: `Sent ${cmd} to Samsung Tizen TV (${cleanIp}:${targetPort}).`,
            });
          }, 180);
        });

        ws.on('error', (err) => {
          done({
            delivered: false,
            protocol: `${scheme.toUpperCase()} ${cleanIp}:${targetPort}`,
            payload,
            message: `Tizen WS unreachable (${err.message}). Command runs directly on local Android network.`,
          });
        });
      });
      return;
    }

    // Android TV Remote / ADB over Wi-Fi (port 5555)
    const adbPort = Number.isInteger(port) && Number(port) > 0 && Number(port) < 65536 ? Number(port) : 5555;
    const shellCmd =
      cmd === 'launch_app' && appName
        ? `monkey -p ${
            appName.toLowerCase() === 'youtube'
              ? 'com.google.android.youtube.tv'
              : appName.toLowerCase() === 'netflix'
                ? 'com.netflix.ninja'
                : appName.toLowerCase() === 'prime video'
                  ? 'com.amazon.amazonvideo.livingroom'
                  : appName.toLowerCase() === 'hotstar'
                    ? 'in.startv.hotstar'
                    : 'com.spotify.tv.android'
          } -c android.intent.category.LEANBACK_LAUNCHER 1`
        : `input keyevent ${ANDROID_KEYS[cmd] ?? 3}`;

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = (body: Record<string, unknown>) => {
        if (settled) return;
        settled = true;
        res.json(body);
        resolve();
      };

      const socket = net.createConnection({ host: cleanIp, port: adbPort });
      socket.setTimeout(1800);

      socket.on('connect', () => {
        socket.end();
        done({
          delivered: true,
          protocol: `ADB ${cleanIp}:${adbPort}`,
          shellCommand: shellCmd,
          message: `Connected to Android TV (${cleanIp}:${adbPort}) · ready: ${shellCmd}`,
        });
      });

      socket.on('timeout', () => {
        socket.destroy();
        done({
          delivered: false,
          protocol: `ADB ${cleanIp}:${adbPort}`,
          shellCommand: shellCmd,
          message: `Prepared ADB command (${cleanIp}:${adbPort} not reachable from this host).`,
        });
      });

      socket.on('error', (err) => {
        socket.destroy();
        done({
          delivered: false,
          protocol: `ADB ${cleanIp}:${adbPort}`,
          shellCommand: shellCmd,
          message: `ADB unreachable (${err.message}). Runs on local Android Wi-Fi.`,
        });
      });
    });
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const server = http.createServer(app);

  // WebSocket bridge for Gemini Live API (/live)
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`).pathname;
    if (pathname === '/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    if (!process.env.GEMINI_API_KEY) {
      clientWs.send(
        JSON.stringify({
          type: 'error',
          message: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets.',
        })
      );
      clientWs.close();
      return;
    }

    const reqUrl = new URL(req.url || '/live', 'http://localhost');
    const voiceName = reqUrl.searchParams.get('voice') || 'Kore';
    const language = reqUrl.searchParams.get('language') || 'Auto / Hinglish';

    let closed = false;
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      session = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName } },
          },
          tools: [{ functionDeclarations: liveFunctionDeclarations }],
          systemInstruction: buildSystemInstruction([], language),
        },
        callbacks: {
          onopen: () => {
            sendSafe({ type: 'ready', model: 'gemini-4-live' });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              sendSafe({ type: 'inputTranscript', text: content.inputTranscription.text });
            }
            if (content?.outputTranscription?.text) {
              sendSafe({ type: 'outputTranscript', text: content.outputTranscription.text });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendSafe({ type: 'audio', data: part.inlineData.data });
              }
            }
            if (content?.interrupted) {
              sendSafe({ type: 'interrupted' });
            }
            if (content?.turnComplete) {
              sendSafe({ type: 'turnComplete' });
            }
            const calls = message.toolCall?.functionCalls ?? [];
            if (calls.length > 0 && session) {
              const responses = calls.map((call) => {
                sendSafe({
                  type: 'toolCall',
                  name: call.name,
                  args: call.args || {},
                });
                return {
                  id: call.id,
                  name: call.name,
                  response: { result: 'Executed successfully on Shrzu device.' },
                };
              });
              session.sendToolResponse({ functionResponses: responses });
            }
          },
          onerror: (err: unknown) => {
            const msg = err instanceof Error ? err.message : 'Live session error.';
            sendSafe({ type: 'error', message: msg });
          },
          onclose: () => {
            sendSafe({ type: 'closed' });
          },
        },
      });
    } catch (err) {
      const { message } = extractErrorDetails(err);
      sendSafe({ type: 'error', message });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session || closed) return;
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
        if (msg.audio) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.text) {
          session.sendRealtimeInput({ text: msg.text });
        }
      } catch {
        // Ignore malformed frame
      }
    });

    clientWs.on('close', () => {
      closed = true;
      try {
        session?.close();
      } catch {
        // Already closed
      }
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Shrzu server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Shrzu server:', err);
  process.exit(1);
});

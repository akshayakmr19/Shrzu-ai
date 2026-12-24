import {
  AppMonitorItem,
  DeviceControlsState,
  MemoryItem,
  ProjectFile,
  ShrzuSettings,
  SmartTvState,
} from '../types';

export const DEFAULT_TV_STATE: SmartTvState = {
  name: 'Living Room TV',
  power: true,
  volume: 32,
  muted: false,
  activeApp: 'YouTube',
  channel: 104,
  lastCommand: 'Ready on Wi-Fi',
  ip: '',
  tvType: 'samsung_tizen',
  port: 8001,
  tizenToken: '',
  connectionStatus: 'unconfigured',
};

export const DEFAULT_DEVICE_STATE: DeviceControlsState = {
  wifi: true,
  bluetooth: true,
  screenMonitor: false,
  filesAccess: true,
  notifications: true,
};

export const DEFAULT_APPS: AppMonitorItem[] = [
  {
    id: 'facebook',
    name: 'Facebook',
    monitored: true,
    lastEvent: 'Notifications synced',
    accent: '#60A5FA',
    rule: 'Summarize important alerts',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    monitored: true,
    lastEvent: 'DMs on silent watch',
    accent: '#F472B6',
    rule: 'Read priority DMs softly',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    monitored: true,
    lastEvent: 'Ready to cast to TV',
    accent: '#FB7185',
    rule: 'Auto-pause during calls',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    monitored: true,
    lastEvent: 'Voice reply ready',
    accent: '#34D399',
    rule: 'Announce family messages',
  },
  {
    id: 'phone_calls',
    name: 'Phone Calls',
    monitored: true,
    lastEvent: 'Owner voice filter on',
    accent: '#22D3EE',
    rule: 'Announce caller name',
  },
];

export const DEFAULT_SETTINGS: ShrzuSettings = {
  voice: 'Kore',
  language: 'Auto / Hinglish',
  autoSpeak: true,
  liveMode: false,
  ownerLock: true,
  wakeWordEnabled: true,
  wallpaperActive: false,
  voiceprintEnrolled: false,
  voiceprintEnrolledAt: null,
  voiceprintThreshold: 0.72,
  picovoiceAccessKey: '',
  picovoiceKeyword: 'Hey Shrzu',
  extendUnlockEnabled: false,
  foregroundMicEnabled: true,
  lockScreenWakeEnabled: true,
};

export const DEFAULT_MEMORIES: MemoryItem[] = [
  {
    id: 'mem-1',
    fact: 'Prefers warm Hinglish replies with respectful "Ji" and "Aap".',
    category: 'Preference',
    createdAt: 'Initial',
  },
  {
    id: 'mem-2',
    fact: 'Primary TV is Living Room TV for YouTube, Netflix, and evening music.',
    category: 'Routine',
    createdAt: 'Initial',
  },
];

export const SAMPLE_PROJECT_FILE: ProjectFile = {
  id: 'proj-welcome-orb',
  filename: 'shrzu_ambient_orb.html',
  language: 'html',
  updatedAt: 'Starter',
  code: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Shrzu Ambient Glow</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: radial-gradient(circle at 50% 45%, #2a1842 0%, #0b0813 72%);
      font-family: system-ui, sans-serif;
      color: #f8f5ff;
      overflow: hidden;
    }
    .wrap { text-align: center; }
    .orb {
      width: 148px; height: 148px; margin: 0 auto 24px;
      border-radius: 999px;
      background: radial-gradient(circle at 35% 30%, #fbcfe8, #ec4899 48%, #22d3ee 100%);
      box-shadow: 0 0 60px rgba(236,72,153,0.45), 0 0 110px rgba(34,211,238,0.22);
      animation: breathe 3.8s ease-in-out infinite;
      cursor: pointer;
    }
    h1 { font-size: 1.5rem; font-weight: 600; letter-spacing: 0.02em; }
    p { margin-top: 8px; font-size: 0.9rem; color: rgba(248,245,255,0.68); }
    @keyframes breathe {
      0%, 100% { transform: scale(0.95); }
      50% { transform: scale(1.06); }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="orb" id="orb"></div>
    <h1 id="msg">Namaste Ji</h1>
    <p>Tap the glowing orb for a warm greeting from Shrzu</p>
  </div>
  <script>
    const lines = [
      'Namaste Ji',
      'Aapka din khubsurat ho',
      'Main hamesha aapke saath hoon',
      'Boliye, kya madad karoon?'
    ];
    let i = 0;
    document.getElementById('orb').addEventListener('click', () => {
      i = (i + 1) % lines.length;
      document.getElementById('msg').textContent = lines[i];
    });
  </script>
</body>
</html>`,
};

export const KOTLIN_BLUEPRINT_CODE = `// ShrzuAssistant.kt — Native Jetpack Compose & Gemini Live Blueprint
@Composable
fun ShrzuHomeScreen(viewModel: ShrzuViewModel = viewModel()) {
    val uiState by viewModel.uiState.collectAsState()
    val bgBrush = Brush.verticalGradient(
        listOf(Color(0xFF151124), Color(0xFF0B0813))
    )

    Box(modifier = Modifier.fillMaxSize().background(bgBrush)) {
        Column(
            modifier = Modifier.fillMaxSize().padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            ShrzuTopBar(isLive = uiState.isListening)
            Spacer(Modifier.height(10.dp))
            VoiceprintSecurityPill(verified = uiState.ownerVerified)
            Spacer(Modifier.height(16.dp))
            ShrzuAnimatedPortrait(amplitude = uiState.audioAmplitude)
            Spacer(Modifier.height(12.dp))
            LiveSubtitleCard(text = uiState.subtitle)
            Spacer(Modifier.height(16.dp))
            DashboardGrid(
                tvState = uiState.tvState,
                deviceState = uiState.deviceState,
                onControlTv = viewModel::controlSmartTv,
                onToggleDevice = viewModel::togglePhoneSetting
            )
        }
        ShrzuBottomDock(
            modifier = Modifier.align(Alignment.BottomCenter),
            onMicClick = viewModel::toggleGeminiLiveSession,
            onOpenRemote = viewModel::openRemote,
            onOpenMemory = viewModel::openMemory
        )
    }
}

// Tool declarations for Gemini Live (gemini-4-live) & gemini-4-hydrogen:
// 1. control_phone_action(action_type, target)
// 2. control_smart_tv(command, app_name)
// 3. generate_and_save_code(filename, language, code)
//    -> saves to Documents/ShrzuProjects/ and opens in WebView Live Preview`;

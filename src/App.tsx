import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Cpu,
  Layers,
  Plus,
  Radio,
  Rotate3d,
  Sliders,
  Volume2,
  VolumeX,
  Workflow,
  Zap,
} from 'lucide-react';
import { CARD_FINISHES, INITIAL_CARDS, INITIAL_LOGS, WORKFLOW_META } from './data/presets';
import { noidAudio } from './lib/audio';
import {
  decodeSharedTapHash,
  formatBytes,
  getNdefRecordInfo,
  triggerDownload,
} from './lib/nfcPayload';
import type {
  AppTab,
  ReceiverExecutionState,
  TapLogEntry,
  VirtualNfcCard,
  WorkflowType,
} from './types/nfc';
import {
  NoidWordmark,
  ReticleFrame,
  SectionEyebrow,
  SignalWaveform,
  StatusBadge,
} from './components/HudPrimitives';
import { AmbientOrbitBackground } from './components/three/AmbientOrbitBackground';
import { NoidVirtualCard3D } from './components/three/NoidVirtualCard3D';
import { ReceiverPhone } from './components/ReceiverPhone';
import { WorkflowBuilderView } from './components/views/WorkflowBuilderView';
import { NfcBridgeView } from './components/views/NfcBridgeView';
import { CardStudioView } from './components/views/CardStudioView';
import { TapLogsView } from './components/views/TapLogsView';
import { SharedTapModal } from './components/SharedTapModal';

const STORAGE_CARDS_KEY = 'noid_nfc_lab_cards_v1';
const STORAGE_LOGS_KEY = 'noid_nfc_lab_logs_v1';

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: typeof Radio }> = [
  { id: 'tap-lab', label: 'Tap Lab', icon: Radio },
  { id: 'workflows', label: 'Workflows', icon: Workflow },
  { id: 'nfc-bridge', label: 'NFC Bridge', icon: Cpu },
  { id: 'studio', label: '3D Studio', icon: Sliders },
  { id: 'logs', label: 'Tap Log', icon: Activity },
];

function loadSavedCards(): VirtualNfcCard[] {
  try {
    const raw = localStorage.getItem(STORAGE_CARDS_KEY);
    if (!raw) return INITIAL_CARDS;
    const parsed = JSON.parse(raw) as VirtualNfcCard[];
    return Array.isArray(parsed) && parsed.length ? parsed : INITIAL_CARDS;
  } catch {
    return INITIAL_CARDS;
  }
}

function loadSavedLogs(): TapLogEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_LOGS_KEY);
    if (!raw) return INITIAL_LOGS;
    const parsed = JSON.parse(raw) as TapLogEntry[];
    return Array.isArray(parsed) ? parsed : INITIAL_LOGS;
  } catch {
    return INITIAL_LOGS;
  }
}

const IDLE_EXECUTION: ReceiverExecutionState = {
  active: false,
  phase: 'idle',
  progress: 0,
  source: '3D-TAP',
  stepStatuses: [],
};

export function App() {
  const [tab, setTab] = useState<AppTab>('tap-lab');
  const [cards, setCards] = useState<VirtualNfcCard[]>(loadSavedCards);
  const [activeCardId, setActiveCardId] = useState<string>(() => loadSavedCards()[0]?.id ?? INITIAL_CARDS[0].id);
  const [logs, setLogs] = useState<TapLogEntry[]>(loadSavedLogs);
  const [soundOn, setSoundOn] = useState(true);
  const [flipSignal, setFlipSignal] = useState(0);
  const [tapSignal, setTapSignal] = useState(0);
  const [bgPulse, setBgPulse] = useState(0);
  const [isBack, setIsBack] = useState(false);
  const [execution, setExecution] = useState<ReceiverExecutionState>(IDLE_EXECUTION);
  const [toast, setToast] = useState<string | null>(null);
  const [sharedPayload, setSharedPayload] = useState<Record<string, unknown> | null>(() => decodeSharedTapHash());

  const timersRef = useRef<number[]>([]);
  const activeCard = cards.find((c) => c.id === activeCardId) ?? cards[0];

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist cards (stripping ephemeral objectUrl)
  useEffect(() => {
    try {
      const serializable = cards.map((c) => ({
        ...c,
        filePayload: {
          ...c.filePayload,
          files: c.filePayload.files.map(({ objectUrl: _drop, ...rest }) => rest),
        },
      }));
      localStorage.setItem(STORAGE_CARDS_KEY, JSON.stringify(serializable));
    } catch {
      // ignore quota errors for large base64 files
    }
  }, [cards]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LOGS_KEY, JSON.stringify(logs.slice(0, 80)));
    } catch {
      // ignore
    }
  }, [logs]);

  useEffect(() => {
    noidAudio.enabled = soundOn;
  }, [soundOn]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const updateActiveCard = useCallback(
    (patch: Partial<VirtualNfcCard>) => {
      setCards((prev) =>
        prev.map((c) => (c.id === activeCard.id ? { ...c, ...patch } : c))
      );
    },
    [activeCard.id]
  );

  const createNewCard = () => {
    noidAudio.playClick();
    const num = String(1000 + cards.length * 137 + Math.floor(Math.random() * 90)).slice(-4);
    const created: VirtualNfcCard = {
      ...activeCard,
      id: `card-${Date.now()}`,
      label: `Custom NOID · ${num}`,
      serial: `NOID-02-${num}`,
      editionLabel: 'PROTO',
      finish: (['obsidian', 'crimson', 'titanium', 'chrome'] as const)[cards.length % 4],
      totalTaps: 0,
      lastTappedAt: undefined,
    };
    setCards((prev) => [...prev, created]);
    setActiveCardId(created.id);
    setExecution(IDLE_EXECUTION);
    notify(`Created virtual card ${created.serial}`);
  };

  const executeTap = useCallback(
    (source: TapLogEntry['source'] = '3D-TAP') => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];

      const cardSnapshot = activeCard;
      const startTime = performance.now();
      noidAudio.playNfcTap();
      setTapSignal((n) => n + 1);
      setBgPulse((n) => n + 1);

      if (tab !== 'tap-lab') {
        setTab('tap-lab');
      }

      setExecution({
        active: true,
        phase: 'approaching',
        progress: 18,
        source,
        stepStatuses: [],
      });

      const t1 = window.setTimeout(() => {
        noidAudio.playTransferPulse();
        setExecution((prev) => ({ ...prev, phase: 'handshake', progress: 48 }));
      }, 280);

      const t2 = window.setTimeout(() => {
        noidAudio.playTransferPulse();
        setExecution((prev) => ({ ...prev, phase: 'transferring', progress: 82 }));
      }, 620);

      const t3 = window.setTimeout(async () => {
        const ndef = getNdefRecordInfo(cardSnapshot);
        const latencyMs = Math.round(performance.now() - startTime - 740 + 88);
        let status: TapLogEntry['status'] = 'OK';
        let summary = `Triggered ${WORKFLOW_META[cardSnapshot.workflowType].label}`;
        const details: string[] = [];
        let payloadBytes = ndef.totalBytes;
        const stepStatuses: ReceiverExecutionState['stepStatuses'] = [];

        if (cardSnapshot.workflowType === 'file') {
          const totalSize = cardSnapshot.filePayload.files.reduce((a, f) => a + f.size, 0);
          payloadBytes = totalSize || ndef.totalBytes;
          summary = `Beamed ${cardSnapshot.filePayload.files.length} file(s) · ${cardSnapshot.filePayload.dropTitle}`;
          details.push(`Files: ${cardSnapshot.filePayload.files.map((f) => f.name).join(', ') || 'None'}`);
          details.push(`Total size: ${formatBytes(totalSize)} (pointer NDEF ${ndef.totalBytes} B)`);
        } else if (cardSnapshot.workflowType === 'vcard') {
          summary = `Delivered vCard for ${cardSnapshot.vcardPayload.fullName}`;
          details.push(`Email: ${cardSnapshot.vcardPayload.email}`);
          details.push(`Valid VCARD 3.0 (${ndef.payloadBytes} B) ready to save`);
        } else if (cardSnapshot.workflowType === 'link') {
          summary = `Opened Orbit hub (${cardSnapshot.linkPayload.links.length} links)`;
          details.push(`Primary: ${cardSnapshot.linkPayload.primaryUrl}`);
        } else if (cardSnapshot.workflowType === 'wifi') {
          summary = `Broadcast Wi-Fi credentials for ${cardSnapshot.wifiPayload.ssid}`;
          details.push(`Security: ${cardSnapshot.wifiPayload.encryption}`);
          details.push(`Scannable QR matrix generated`);
        } else if (cardSnapshot.workflowType === 'note') {
          summary = `Delivered note "${cardSnapshot.notePayload.title}"`;
          if (cardSnapshot.notePayload.copyOnTap) {
            navigator.clipboard?.writeText(cardSnapshot.notePayload.body).catch(() => {});
            details.push('Auto-copied note body to clipboard');
          }
        } else if (cardSnapshot.workflowType === 'workflow') {
          summary = `Executed workflow "${cardSnapshot.automationPayload.workflowName}"`;
          status = cardSnapshot.automationPayload.dryRun ? 'DRY-RUN' : 'OK';
          for (const st of cardSnapshot.automationPayload.steps) {
            if (!st.enabled) {
              stepStatuses.push({ title: st.title, status: 'skipped', detail: 'Disabled' });
              continue;
            }
            if (st.kind === 'clipboard') {
              navigator.clipboard?.writeText(st.value).catch(() => {});
              stepStatuses.push({ title: st.title, status: 'done', detail: 'Copied to clipboard' });
              details.push(`Clipboard: ${st.value.slice(0, 60)}`);
            } else if (st.kind === 'webhook') {
              if (cardSnapshot.automationPayload.dryRun || !st.value) {
                stepStatuses.push({ title: st.title, status: 'done', detail: 'Dry-run POST simulated (200 OK)' });
                details.push(`Webhook dry-run -> ${cardSnapshot.automationPayload.webhookUrl}`);
              } else {
                try {
                  const res = await fetch(cardSnapshot.automationPayload.webhookUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: st.value,
                  });
                  stepStatuses.push({
                    title: st.title,
                    status: res.ok ? 'done' : 'error',
                    detail: `HTTP ${res.status}`,
                  });
                  details.push(`Webhook live -> HTTP ${res.status}`);
                } catch {
                  status = 'PARTIAL';
                  stepStatuses.push({ title: st.title, status: 'error', detail: 'CORS / Network blocked' });
                  details.push('Webhook blocked by CORS or offline');
                }
              }
            } else if (st.kind === 'download_brief') {
              triggerDownload(
                st.value || 'noid-tap-receipt.json',
                JSON.stringify(
                  {
                    event: 'noid_nfc_workflow_executed',
                    serial: cardSnapshot.serial,
                    workflow: cardSnapshot.automationPayload.workflowName,
                    timestamp: new Date().toISOString(),
                  },
                  null,
                  2
                ),
                'application/json'
              );
              stepStatuses.push({ title: st.title, status: 'done', detail: `Downloaded ${st.value}` });
              details.push(`Exported receipt ${st.value}`);
            } else {
              stepStatuses.push({ title: st.title, status: 'done', detail: st.value });
              details.push(`${st.title}: ${st.value}`);
            }
          }
        }

        noidAudio.playComplete();

        setExecution({
          active: true,
          phase: 'executed',
          progress: 100,
          source,
          latencyMs,
          executedAt: new Date().toLocaleTimeString(),
          stepStatuses,
        });

        setCards((prev) =>
          prev.map((c) =>
            c.id === cardSnapshot.id
              ? { ...c, totalTaps: c.totalTaps + 1, lastTappedAt: 'Just now' }
              : c
          )
        );

        const logEntry: TapLogEntry = {
          id: `log-${Date.now()}`,
          timestamp: new Date().toISOString(),
          cardId: cardSnapshot.id,
          cardLabel: cardSnapshot.label,
          serial: cardSnapshot.serial,
          workflowType: cardSnapshot.workflowType,
          source,
          status,
          payloadBytes,
          latencyMs,
          summary,
          details: [
            `Chip: ${cardSnapshot.chipType} · ${cardSnapshot.secureMirror ? 'SUN CMAC Enabled' : 'Standard NDEF'}`,
            ...details,
          ],
        };
        setLogs((prev) => [logEntry, ...prev]);
        notify(`${WORKFLOW_META[cardSnapshot.workflowType].short} executed (${latencyMs}ms)`);
      }, 940);

      timersRef.current.push(t1, t2, t3);
    },
    [activeCard, notify, tab]
  );

  // Global Space key tap shortcut when not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' && tab === 'tap-lab' && !sharedPayload) {
        e.preventDefault();
        executeTap('KEYBOARD');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [executeTap, sharedPayload, tab]);

  const handleRealNfcLog = (summary: string, details: string[]) => {
    const ndef = getNdefRecordInfo(activeCard);
    setLogs((prev) => [
      {
        id: `nfc-${Date.now()}`,
        timestamp: new Date().toISOString(),
        cardId: activeCard.id,
        cardLabel: activeCard.label,
        serial: activeCard.serial,
        workflowType: activeCard.workflowType,
        source: 'WEB-NFC',
        status: 'OK',
        payloadBytes: ndef.totalBytes,
        latencyMs: 64,
        summary,
        details,
      },
      ...prev,
    ]);
  };

  return (
    <div className="relative min-h-screen w-full bg-[#050507] text-[#F4F4F6] overflow-x-hidden">
      {/* Three.js Ambient Nebula + Constellation + Shooting Meteors */}
      <AmbientOrbitBackground pulseSignal={bgPulse} />

      {/* Atmospheric NOID overlays */}
      <div className="pointer-events-none fixed inset-0 z-0 noid-ambient-aura" aria-hidden="true" />
      <div className="pointer-events-none fixed inset-0 z-10 crt-scanlines opacity-65" aria-hidden="true" />
      <ReticleFrame />

      {/* Shared URL Incoming Tap Overlay */}
      {sharedPayload && (
        <SharedTapModal
          payload={sharedPayload}
          onClose={() => {
            setSharedPayload(null);
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          }}
          onNotify={notify}
        />
      )}

      {/* Top Tactical Navigation HUD */}
      <header className="sticky top-0 z-40 border-b border-white/8 bg-[#050507]/82 backdrop-blur-xl noid-top-stripe">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <button
            type="button"
            onClick={() => {
              noidAudio.playSwitchView();
              setTab('tap-lab');
            }}
            className="flex items-center gap-3 text-left cursor-pointer"
          >
            <div>
              <div className="flex items-center gap-2">
                <NoidWordmark size="md" />
                <span className="hidden sm:inline-block rounded border border-[#ff1e2d]/45 bg-[#ff1e2d]/12 px-1.5 py-0.5 font-mono text-[9.5px] tracking-[0.16em] text-[#ff5a66]">
                  NFC LAB
                </span>
              </div>
              <p className="hidden md:block font-mono text-[9px] tracking-[0.2em] uppercase text-[#7a7e8d]">
                VIRTUAL 3D TAP &amp; WORKFLOW SIMULATOR
              </p>
            </div>
          </button>

          {/* Primary Nav */}
          <nav className="hidden lg:flex items-center gap-1 rounded-xl border border-white/8 bg-white/[0.03] p-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    noidAudio.playSwitchView();
                    setTab(id);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] transition cursor-pointer ${
                    active
                      ? 'bg-[#ff1e2d]/18 text-white border border-[#ff1e2d]/55 shadow-[0_0_18px_rgba(255,30,45,0.2)]'
                      : 'text-[#9296a6] border border-transparent hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#ff3b49]' : ''}`} />
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5">
              <SignalWaveform />
              <span className="font-mono text-[10px] tracking-[0.14em] text-[#c7c9d1]">
                {activeCard.serial}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-[#c7c9d1] hover:border-[#ff1e2d]/60 hover:text-white transition cursor-pointer"
              title={soundOn ? 'Mute NOID audio cues' : 'Enable NOID audio cues'}
            >
              {soundOn ? <Volume2 className="h-4 w-4 text-[#ff4958]" /> : <VolumeX className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Strip */}
        <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto border-t border-white/6 px-3 py-2">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  noidAudio.playSwitchView();
                  setTab(id);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] transition cursor-pointer ${
                  active
                    ? 'bg-[#ff1e2d]/20 text-white border border-[#ff1e2d]/55'
                    : 'text-[#8d91a0] border border-white/8 bg-white/[0.02]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 pb-20">
        {/* Card Switcher Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#7a7e8d] mr-1">
              <Layers className="h-3.5 w-3.5 text-[#ff3b49]" />
              Virtual Deck:
            </span>
            {cards.map((c) => {
              const selected = c.id === activeCard.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    noidAudio.playClick();
                    setActiveCardId(c.id);
                    setExecution(IDLE_EXECUTION);
                  }}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 font-mono text-[10.5px] transition cursor-pointer ${
                    selected
                      ? 'border-[#ff1e2d]/70 bg-[#ff1e2d]/16 text-white shadow-[0_0_16px_rgba(255,30,45,0.2)]'
                      : 'border-white/10 bg-white/[0.03] text-[#9a9eae] hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-white/30"
                    style={{ background: CARD_FINISHES[c.finish].swatch }}
                  />
                  <span>{c.label}</span>
                  <span className="text-[9.5px] opacity-65">({c.totalTaps})</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={createNewCard}
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-white/20 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#a6aab8] hover:border-[#ff1e2d]/60 hover:text-white transition cursor-pointer"
            >
              <Plus className="h-3 w-3" /> New Card
            </button>
          </div>
          <StatusBadge label={`${WORKFLOW_META[activeCard.workflowType].short} · ${activeCard.chipType}`} tone="crimson" />
        </div>

        {/* TAB 1: TAP LAB (Hero 3D Card + Receiver Dock) */}
        {tab === 'tap-lab' && (
          <div className="space-y-6 animate-fade-up">
            {/* Hero Heading Row */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <SectionEyebrow>ORBIT // INTERACTIVE NFC TEST STAGE</SectionEyebrow>
                <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                  Tap the Card. <span className="text-[#ff3b49] text-crimson-glow">Execute Work.</span>
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm text-[#9498a8]">
                  A virtual 3D NOID Orbit card powered by real workflows. Attach files, build vCards, share Wi-Fi, fire automations, or flash physical NTAG tags directly from your browser.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    noidAudio.playFlip();
                    setFlipSignal((n) => n + 1);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-white hover:border-[#ff1e2d]/60 transition cursor-pointer"
                >
                  <Rotate3d className="h-4 w-4 text-[#ff3b49]" />
                  {isBack ? 'Front Face' : 'Flip QR Back'}
                </button>
                <button
                  type="button"
                  onClick={() => executeTap('3D-TAP')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#ff1e2d] px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white shadow-[0_0_28px_rgba(255,30,45,0.48)] hover:bg-[#ff3b49] active:scale-[0.98] transition cursor-pointer"
                >
                  <Zap className="h-4 w-4" />
                  Simulate NFC Tap
                </button>
              </div>
            </div>

            {/* Center Split: 3D Virtual Card Stage + Receiver Phone */}
            <div className="grid lg:grid-cols-[1.35fr_0.85fr] gap-6 items-center">
              {/* 3D Card Stage */}
              <div className="hud-panel noid-top-stripe rounded-3xl p-4 sm:p-5 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge label={CARD_FINISHES[activeCard.finish].name} tone="silver" />
                    {activeCard.secureMirror && (
                      <StatusBadge label="AES-128 SUN" tone="emerald" />
                    )}
                  </div>
                  <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#7a7e8d]">
                    Drag to rotate · Click card to tap · Dbl-click to flip
                  </span>
                </div>

                <div className="relative h-[300px] sm:h-[365px] w-full">
                  <NoidVirtualCard3D
                    card={activeCard}
                    flipSignal={flipSignal}
                    tapSignal={tapSignal}
                    isTapping={execution.phase !== 'idle' && execution.phase !== 'executed'}
                    onFlipChange={setIsBack}
                    onCardClickTap={() => executeTap('3D-TAP')}
                  />
                </div>

                {/* Quick Workflow Switcher Strip */}
                <div className="mt-2 border-t border-white/8 pt-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(Object.keys(WORKFLOW_META) as WorkflowType[]).map((wt) => {
                      const active = activeCard.workflowType === wt;
                      return (
                        <button
                          key={wt}
                          type="button"
                          onClick={() => {
                            noidAudio.playClick();
                            updateActiveCard({ workflowType: wt });
                            setExecution(IDLE_EXECUTION);
                          }}
                          className={`rounded-md border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] transition cursor-pointer ${
                            active
                              ? 'border-[#ff1e2d] bg-[#ff1e2d]/20 text-white'
                              : 'border-white/10 bg-white/[0.03] text-[#8d91a0] hover:text-white'
                          }`}
                        >
                          {WORKFLOW_META[wt].short}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      noidAudio.playSwitchView();
                      setTab('workflows');
                    }}
                    className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#ff5a66] hover:text-white transition cursor-pointer"
                  >
                    Edit Payload →
                  </button>
                </div>
              </div>

              {/* Animated Receiver Phone Preview */}
              <ReceiverPhone
                card={activeCard}
                execution={execution}
                onTriggerTap={() => executeTap('3D-TAP')}
                onNotify={notify}
              />
            </div>

            {/* Bottom Quick Strip */}
            <div className="grid sm:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => {
                  noidAudio.playSwitchView();
                  setTab('workflows');
                }}
                className="hud-panel hud-panel-interactive rounded-2xl p-4 text-left cursor-pointer"
              >
                <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#ff3b49]">01 // SETUP</p>
                <p className="mt-1 text-sm font-semibold text-white">Attach Files &amp; Build Actions</p>
                <p className="mt-1 text-xs text-[#858998]">
                  Drag local files, edit vCard, configure Wi-Fi, or chain webhook steps.
                </p>
              </button>
              <button
                type="button"
                onClick={() => {
                  noidAudio.playSwitchView();
                  setTab('nfc-bridge');
                }}
                className="hud-panel hud-panel-interactive rounded-2xl p-4 text-left cursor-pointer"
              >
                <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#ff3b49]">02 // BRIDGE</p>
                <p className="mt-1 text-sm font-semibold text-white">Flash Real NTAG / Test QR</p>
                <p className="mt-1 text-xs text-[#858998]">
                  Inspect exact NDEF byte budget, scan via Android Chrome Web NFC, or share QR.
                </p>
              </button>
              <button
                type="button"
                onClick={() => {
                  noidAudio.playSwitchView();
                  setTab('studio');
                }}
                className="hud-panel hud-panel-interactive rounded-2xl p-4 text-left cursor-pointer"
              >
                <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#ff3b49]">03 // CUSTOMIZE</p>
                <p className="mt-1 text-sm font-semibold text-white">Style Your 3D Metal Card</p>
                <p className="mt-1 text-xs text-[#858998]">
                  Switch Obsidian, Crimson, Titanium or Chrome finishes and export a PNG snapshot.
                </p>
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: WORKFLOWS */}
        {tab === 'workflows' && (
          <WorkflowBuilderView
            card={activeCard}
            onUpdate={updateActiveCard}
            onTestTap={() => executeTap('3D-TAP')}
            onNotify={notify}
          />
        )}

        {/* TAB 3: NFC BRIDGE */}
        {tab === 'nfc-bridge' && (
          <NfcBridgeView
            card={activeCard}
            onUpdate={updateActiveCard}
            onRealNfcTap={handleRealNfcLog}
            onNotify={notify}
          />
        )}

        {/* TAB 4: 3D STUDIO */}
        {tab === 'studio' && (
          <CardStudioView
            card={activeCard}
            onUpdate={updateActiveCard}
            onTriggerTap={() => {
              noidAudio.playNfcTap();
              setBgPulse((n) => n + 1);
            }}
            onNotify={notify}
          />
        )}

        {/* TAB 5: TAP LOGS */}
        {tab === 'logs' && (
          <TapLogsView
            logs={logs}
            onClear={() => {
              setLogs([]);
              notify('Cleared tap log');
            }}
            onNotify={notify}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/8 bg-[#050507]/70 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <NoidWordmark size="sm" />
            <span className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#767a87]">
              YOU ARE NOT YOUR JOB TITLE · ORBIT NFC TEST LAB
            </span>
          </div>
          <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#6e727f]">
            PRESS SPACE TO TAP · WAVE 01 READY
          </span>
        </div>
      </footer>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 left-5 z-50 animate-fade-up">
          <div className="flex items-center gap-2.5 rounded-xl border border-[#ff1e2d]/55 bg-[#0c0c12]/95 px-4 py-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.75),0_0_24px_rgba(255,30,45,0.22)] backdrop-blur-xl">
            <span className="h-2 w-2 rounded-full bg-[#ff1e2d] animate-beacon" />
            <span className="font-mono text-[11px] text-white">{toast}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;

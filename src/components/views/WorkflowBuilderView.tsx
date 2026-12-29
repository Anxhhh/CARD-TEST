import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  ClipboardCopy,
  FilePlus2,
  FileText,
  Globe,
  Link2,
  Plus,
  StickyNote,
  Trash2,
  Upload,
  UserSquare2,
  Wifi,
  Workflow,
  Zap,
} from 'lucide-react';
import { WORKFLOW_META } from '../../data/presets';
import { formatBytes, sha256Short } from '../../lib/nfcPayload';
import { noidAudio } from '../../lib/audio';
import type { AttachedFileItem, VirtualNfcCard, WorkflowStep, WorkflowType } from '../../types/nfc';
import { SectionEyebrow, StatusBadge } from '../HudPrimitives';

interface WorkflowBuilderViewProps {
  card: VirtualNfcCard;
  onUpdate: (patch: Partial<VirtualNfcCard>) => void;
  onTestTap: () => void;
  onNotify: (msg: string) => void;
}

const WF_ICONS: Record<WorkflowType, typeof FileText> = {
  file: Upload,
  vcard: UserSquare2,
  link: Link2,
  workflow: Workflow,
  wifi: Wifi,
  note: StickyNote,
};

export function WorkflowBuilderView({ card, onUpdate, onTestTap, onNotify }: WorkflowBuilderViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || !fileList.length) return;
    const added: AttachedFileItem[] = [];
    for (const file of Array.from(fileList)) {
      const buf = await file.arrayBuffer();
      const sha = await sha256Short(buf);
      const objectUrl = URL.createObjectURL(file);
      let dataUrl: string | undefined;
      if (file.size <= 350 * 1024 && (file.type.startsWith('text/') || file.type.includes('json') || file.type.startsWith('image/'))) {
        dataUrl = await new Promise<string | undefined>((resolve) => {
          const fr = new FileReader();
          fr.onload = () => resolve(typeof fr.result === 'string' ? fr.result : undefined);
          fr.onerror = () => resolve(undefined);
          fr.readAsDataURL(file);
        });
      }
      added.push({
        id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        sha256: sha,
        objectUrl,
        dataUrl,
        addedAt: 'Just now',
      });
    }
    onUpdate({
      filePayload: {
        ...card.filePayload,
        files: [...card.filePayload.files, ...added],
      },
    });
    noidAudio.playComplete();
    onNotify(`Attached ${added.length} file${added.length > 1 ? 's' : ''} to NFC drop`);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    void handleFiles(e.dataTransfer.files);
  };

  const onFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFiles(e.target.files);
    e.target.value = '';
  };

  const removeFile = (id: string) => {
    noidAudio.playClick();
    onUpdate({
      filePayload: {
        ...card.filePayload,
        files: card.filePayload.files.filter((f) => f.id !== id),
      },
    });
  };

  const addLink = () => {
    noidAudio.playClick();
    onUpdate({
      linkPayload: {
        ...card.linkPayload,
        links: [
          ...card.linkPayload.links,
          { id: `lnk-${Date.now()}`, label: 'New Orbit Link', url: 'https://wearenoid.com', category: 'other' },
        ],
      },
    });
  };

  const addStep = (kind: WorkflowStep['kind']) => {
    noidAudio.playClick();
    const defaults: Record<WorkflowStep['kind'], { title: string; value: string }> = {
      log: { title: 'Log Tap Event', value: 'mode=CUSTOM_LOG' },
      clipboard: { title: 'Copy Text to Clipboard', value: 'Copied from NOID virtual card!' },
      webhook: { title: 'Dispatch HTTP Webhook', value: '{"event":"noid_tap"}' },
      download_brief: { title: 'Export Tap Receipt (.json)', value: 'noid-receipt.json' },
      open_url: { title: 'Open Target URL', value: 'https://orbit.wearenoid.com' },
      sound_alert: { title: 'Play NFC Chime', value: 'triple-harmonic' },
    };
    const d = defaults[kind];
    onUpdate({
      automationPayload: {
        ...card.automationPayload,
        steps: [
          ...card.automationPayload.steps,
          { id: `st-${Date.now()}`, kind, title: d.title, value: d.value, enabled: true },
        ],
      },
    });
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <SectionEyebrow>WORKFLOW ARCHITECT</SectionEyebrow>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Configure What This Tap Does
          </h1>
          <p className="mt-1 text-sm text-[#8d91a0]">
            Choose an action payload for <span className="text-white font-medium">{card.label}</span> ({card.serial}). Changes sync live to the 3D card, QR matrix &amp; NFC bridge.
          </p>
        </div>
        <button
          type="button"
          onClick={onTestTap}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#ff1e2d] px-5 py-2.5 font-mono text-xs font-medium tracking-[0.14em] uppercase text-white shadow-[0_0_24px_rgba(255,30,45,0.4)] hover:bg-[#ff3b49] transition cursor-pointer"
        >
          <Zap className="h-4 w-4" />
          Test Tap in 3D Stage
        </button>
      </div>

      {/* Action Type Selector Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {(Object.keys(WORKFLOW_META) as WorkflowType[]).map((wt) => {
          const Icon = WF_ICONS[wt];
          const meta = WORKFLOW_META[wt];
          const active = card.workflowType === wt;
          return (
            <button
              key={wt}
              type="button"
              onClick={() => {
                noidAudio.playSwitchView();
                onUpdate({ workflowType: wt });
              }}
              className={`group rounded-xl border p-3.5 text-left transition cursor-pointer ${
                active
                  ? 'hud-panel-crimson noid-top-stripe border-[#ff1e2d]/70'
                  : 'hud-panel border-white/8 hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                    active
                      ? 'border-[#ff1e2d] bg-[#ff1e2d]/20 text-[#ff4958]'
                      : 'border-white/10 bg-white/5 text-[#a1a5b5] group-hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                {active && <span className="h-2 w-2 rounded-full bg-[#ff1e2d] animate-beacon" />}
              </div>
              <p className="mt-3 font-mono text-[10.5px] font-medium tracking-[0.12em] uppercase text-white">
                {meta.short}
              </p>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#858998]">
                {meta.badge}
              </p>
            </button>
          );
        })}
      </div>

      {/* Dynamic Payload Editor */}
      <div className="hud-panel noid-top-stripe rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-4 mb-5">
          <div>
            <p className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#ff3b49]">
              ACTIVE PAYLOAD // {WORKFLOW_META[card.workflowType].badge}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-white">
              {WORKFLOW_META[card.workflowType].label}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase text-[#8d91a0]">Trigger:</span>
            {(['instant', 'confirm', 'sequence'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  noidAudio.playClick();
                  onUpdate({ triggerMode: m });
                }}
                className={`rounded-md border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition cursor-pointer ${
                  card.triggerMode === m
                    ? 'border-[#ff1e2d]/65 bg-[#ff1e2d]/18 text-white'
                    : 'border-white/10 bg-white/4 text-[#8d91a0] hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* FILE DROP EDITOR */}
        {card.workflowType === 'file' && (
          <div className="space-y-5">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                  Drop Title
                </label>
                <input
                  className="noid-input"
                  value={card.filePayload.dropTitle}
                  onChange={(e) => onUpdate({ filePayload: { ...card.filePayload, dropTitle: e.target.value } })}
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                  Receiver Message
                </label>
                <input
                  className="noid-input"
                  value={card.filePayload.message}
                  onChange={(e) => onUpdate({ filePayload: { ...card.filePayload, message: e.target.value } })}
                />
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={onDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`rounded-xl border-2 border-dashed p-7 text-center transition cursor-pointer ${
                dragActive
                  ? 'border-[#ff1e2d] bg-[#ff1e2d]/12'
                  : 'border-white/15 bg-black/40 hover:border-[#ff1e2d]/55'
              }`}
            >
              <input ref={fileInputRef} type="file" multiple className="hidden" onChange={onFilePick} />
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#ff1e2d]/45 bg-[#ff1e2d]/12 text-[#ff4958]">
                <FilePlus2 className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-medium text-white">
                Drop real files here or click to attach
              </p>
              <p className="mt-1 font-mono text-[10.5px] text-[#7a7e8d]">
                PDFs, images, audio clips, zip packs, JSON — beamed on tap with SHA-256 fingerprint
              </p>
            </div>

            <div className="space-y-2">
              {card.filePayload.files.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-[#ff4958]" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">{f.name}</p>
                      <p className="font-mono text-[10px] text-[#7a7e8d]">
                        {formatBytes(f.size)} · {f.type} · SHA-256 {f.sha256}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {f.isDemo && <StatusBadge label="PRESET" tone="silver" />}
                    <button
                      type="button"
                      onClick={() => removeFile(f.id)}
                      className="rounded-md border border-white/10 p-1.5 text-[#8d91a0] hover:border-red-500/50 hover:text-red-400 transition cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* VCARD EDITOR */}
        {card.workflowType === 'vcard' && (
          <div className="grid sm:grid-cols-2 gap-4">
            {(
              [
                ['fullName', 'Full Name'],
                ['role', 'Role / Title'],
                ['company', 'Company / Studio'],
                ['phone', 'Phone'],
                ['email', 'Email'],
                ['website', 'Website URL'],
                ['location', 'Location'],
                ['instagram', 'Social Handle'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                  {label}
                </label>
                <input
                  className="noid-input"
                  value={card.vcardPayload[key]}
                  onChange={(e) =>
                    onUpdate({ vcardPayload: { ...card.vcardPayload, [key]: e.target.value } })
                  }
                />
              </div>
            ))}
            <div className="sm:col-span-2">
              <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                Card Note
              </label>
              <textarea
                rows={2}
                className="noid-input resize-none"
                value={card.vcardPayload.note}
                onChange={(e) =>
                  onUpdate({ vcardPayload: { ...card.vcardPayload, note: e.target.value } })
                }
              />
            </div>
          </div>
        )}

        {/* LINK HUB EDITOR */}
        {card.workflowType === 'link' && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                  Primary Redirect URL
                </label>
                <input
                  className="noid-input font-mono"
                  value={card.linkPayload.primaryUrl}
                  onChange={(e) =>
                    onUpdate({ linkPayload: { ...card.linkPayload, primaryUrl: e.target.value } })
                  }
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                  Hub Headline
                </label>
                <input
                  className="noid-input"
                  value={card.linkPayload.headline}
                  onChange={(e) =>
                    onUpdate({ linkPayload: { ...card.linkPayload, headline: e.target.value } })
                  }
                />
              </div>
            </div>

            <div className="space-y-2.5">
              {card.linkPayload.links.map((lk, idx) => (
                <div key={lk.id} className="grid sm:grid-cols-[1fr_1.4fr_auto] gap-2.5 items-center rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <input
                    className="noid-input"
                    value={lk.label}
                    onChange={(e) => {
                      const next = [...card.linkPayload.links];
                      next[idx] = { ...lk, label: e.target.value };
                      onUpdate({ linkPayload: { ...card.linkPayload, links: next } });
                    }}
                  />
                  <input
                    className="noid-input font-mono"
                    value={lk.url}
                    onChange={(e) => {
                      const next = [...card.linkPayload.links];
                      next[idx] = { ...lk, url: e.target.value };
                      onUpdate({ linkPayload: { ...card.linkPayload, links: next } });
                    }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        linkPayload: {
                          ...card.linkPayload,
                          links: card.linkPayload.links.filter((x) => x.id !== lk.id),
                        },
                      })
                    }
                    className="rounded-lg border border-white/10 p-2 text-[#8d91a0] hover:border-red-500/50 hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={addLink}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-white hover:border-[#ff1e2d]/55 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-[#ff3b49]" />
              Add Link
            </button>
          </div>
        )}

        {/* AUTOMATION WORKFLOW EDITOR */}
        {card.workflowType === 'workflow' && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                  Workflow Name
                </label>
                <input
                  className="noid-input"
                  value={card.automationPayload.workflowName}
                  onChange={(e) =>
                    onUpdate({
                      automationPayload: { ...card.automationPayload, workflowName: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                  Webhook Endpoint (optional)
                </label>
                <input
                  className="noid-input font-mono"
                  value={card.automationPayload.webhookUrl}
                  onChange={(e) =>
                    onUpdate({
                      automationPayload: { ...card.automationPayload, webhookUrl: e.target.value },
                    })
                  }
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={card.automationPayload.dryRun}
                onChange={(e) =>
                  onUpdate({
                    automationPayload: { ...card.automationPayload, dryRun: e.target.checked },
                  })
                }
                className="accent-[#ff1e2d] h-4 w-4"
              />
              <span className="font-mono text-xs text-[#c7c9d1]">
                Safe Dry-Run mode for webhooks (simulate POST without hitting external servers)
              </span>
            </label>

            <div className="space-y-2.5">
              {card.automationPayload.steps.map((st, idx) => (
                <div
                  key={st.id}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 grid sm:grid-cols-[auto_1fr_1.4fr_auto] gap-3 items-center"
                >
                  <input
                    type="checkbox"
                    checked={st.enabled}
                    onChange={(e) => {
                      const next = [...card.automationPayload.steps];
                      next[idx] = { ...st, enabled: e.target.checked };
                      onUpdate({ automationPayload: { ...card.automationPayload, steps: next } });
                    }}
                    className="accent-[#ff1e2d] h-4 w-4"
                  />
                  <input
                    className="noid-input"
                    value={st.title}
                    onChange={(e) => {
                      const next = [...card.automationPayload.steps];
                      next[idx] = { ...st, title: e.target.value };
                      onUpdate({ automationPayload: { ...card.automationPayload, steps: next } });
                    }}
                  />
                  <input
                    className="noid-input font-mono text-xs"
                    value={st.value}
                    onChange={(e) => {
                      const next = [...card.automationPayload.steps];
                      next[idx] = { ...st, value: e.target.value };
                      onUpdate({ automationPayload: { ...card.automationPayload, steps: next } });
                    }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        automationPayload: {
                          ...card.automationPayload,
                          steps: card.automationPayload.steps.filter((x) => x.id !== st.id),
                        },
                      })
                    }
                    className="rounded-lg border border-white/10 p-2 text-[#8d91a0] hover:border-red-500/50 hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => addStep('clipboard')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 font-mono text-[10.5px] uppercase text-white hover:border-[#ff1e2d]/50 cursor-pointer"
              >
                <ClipboardCopy className="h-3.5 w-3.5 text-[#ff3b49]" /> + Clipboard
              </button>
              <button
                type="button"
                onClick={() => addStep('webhook')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 font-mono text-[10.5px] uppercase text-white hover:border-[#ff1e2d]/50 cursor-pointer"
              >
                <Globe className="h-3.5 w-3.5 text-[#ff3b49]" /> + Webhook
              </button>
              <button
                type="button"
                onClick={() => addStep('download_brief')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 font-mono text-[10.5px] uppercase text-white hover:border-[#ff1e2d]/50 cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5 text-[#ff3b49]" /> + Receipt JSON
              </button>
            </div>
          </div>
        )}

        {/* WI-FI EDITOR */}
        {card.workflowType === 'wifi' && (
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                Network SSID
              </label>
              <input
                className="noid-input font-mono"
                value={card.wifiPayload.ssid}
                onChange={(e) => onUpdate({ wifiPayload: { ...card.wifiPayload, ssid: e.target.value } })}
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                Password
              </label>
              <input
                className="noid-input font-mono"
                value={card.wifiPayload.password}
                onChange={(e) => onUpdate({ wifiPayload: { ...card.wifiPayload, password: e.target.value } })}
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                Security
              </label>
              <select
                className="noid-input font-mono"
                value={card.wifiPayload.encryption}
                onChange={(e) =>
                  onUpdate({
                    wifiPayload: {
                      ...card.wifiPayload,
                      encryption: e.target.value as 'WPA' | 'WEP' | 'nopass',
                    },
                  })
                }
              >
                <option value="WPA">WPA / WPA2 / WPA3</option>
                <option value="WEP">WEP</option>
                <option value="nopass">Open (No Password)</option>
              </select>
            </div>
          </div>
        )}

        {/* NOTE EDITOR */}
        {card.workflowType === 'note' && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-[1fr_auto] gap-4 items-end">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                  Brief / Note Title
                </label>
                <input
                  className="noid-input"
                  value={card.notePayload.title}
                  onChange={(e) => onUpdate({ notePayload: { ...card.notePayload, title: e.target.value } })}
                />
              </div>
              <div className="flex gap-2">
                {(['txt', 'md'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => onUpdate({ notePayload: { ...card.notePayload, downloadFormat: fmt } })}
                    className={`rounded-lg border px-3 py-2 font-mono text-xs uppercase cursor-pointer ${
                      card.notePayload.downloadFormat === fmt
                        ? 'border-[#ff1e2d]/70 bg-[#ff1e2d]/20 text-white'
                        : 'border-white/10 bg-white/5 text-[#8d91a0]'
                    }`}
                  >
                    .{fmt}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                Message Content
              </label>
              <textarea
                rows={5}
                className="noid-input font-mono text-xs leading-relaxed"
                value={card.notePayload.body}
                onChange={(e) => onUpdate({ notePayload: { ...card.notePayload, body: e.target.value } })}
              />
            </div>
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={card.notePayload.copyOnTap}
                onChange={(e) =>
                  onUpdate({ notePayload: { ...card.notePayload, copyOnTap: e.target.checked } })
                }
                className="accent-[#ff1e2d] h-4 w-4"
              />
              <span className="font-mono text-xs text-[#c7c9d1]">
                Automatically copy note body to clipboard on tap
              </span>
            </label>
          </div>
        )}
      </div>
    </div>
  );
}

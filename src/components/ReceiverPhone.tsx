import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Radio,
  Share2,
  ShieldCheck,
  Smartphone,
  Wifi,
  Zap,
} from 'lucide-react';
import { WORKFLOW_META } from '../data/presets';
import {
  buildVCardString,
  buildWifiString,
  formatBytes,
  triggerDownload,
} from '../lib/nfcPayload';
import { noidAudio } from '../lib/audio';
import type { AttachedFileItem, ReceiverExecutionState, VirtualNfcCard } from '../types/nfc';
import { StatusBadge } from './HudPrimitives';

interface ReceiverPhoneProps {
  card: VirtualNfcCard;
  execution: ReceiverExecutionState;
  onTriggerTap: () => void;
  onNotify: (msg: string) => void;
}

export function ReceiverPhone({ card, execution, onTriggerTap, onNotify }: ReceiverPhoneProps) {
  const [wifiQr, setWifiQr] = useState<string>('');
  const [showPass, setShowPass] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (card.workflowType !== 'wifi') return;
    QRCode.toDataURL(buildWifiString(card), {
      width: 220,
      margin: 1,
      color: { dark: '#09090d', light: '#f4f4f6' },
    })
      .then(setWifiQr)
      .catch(() => {});
  }, [card.workflowType, card.wifiPayload]);

  const copyText = (id: string, value: string, label: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    noidAudio.playClick();
    setCopiedId(id);
    onNotify(`Copied ${label}`);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const downloadFile = (f: AttachedFileItem) => {
    noidAudio.playClick();
    if (f.objectUrl) {
      const a = document.createElement('a');
      a.href = f.objectUrl;
      a.download = f.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onNotify(`Downloaded ${f.name}`);
      return;
    }
    if (f.dataUrl) {
      const a = document.createElement('a');
      a.href = f.dataUrl;
      a.download = f.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onNotify(`Downloaded ${f.name}`);
      return;
    }
    triggerDownload(
      f.name,
      `NOID NFC Transfer Placeholder for ${f.name}\nSHA-256: ${f.sha256}\nSize: ${formatBytes(f.size)}\n`
    );
    onNotify(`Downloaded ${f.name}`);
  };

  const downloadVCard = () => {
    noidAudio.playClick();
    const safeName = (card.vcardPayload.fullName || card.ownerName).toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerDownload(`${safeName}.vcf`, buildVCardString(card), 'text/vcard;charset=utf-8');
    onNotify(`Saved ${safeName}.vcf`);
  };

  const downloadNote = () => {
    noidAudio.playClick();
    const ext = card.notePayload.downloadFormat || 'txt';
    const content =
      ext === 'md'
        ? `# ${card.notePayload.title}\n\n${card.notePayload.body}\n\n---\n_Delivered via NOID. ${card.serial}_\n`
        : `${card.notePayload.title}\n${'='.repeat(Math.max(12, card.notePayload.title.length))}\n\n${card.notePayload.body}\n\n-- Delivered via NOID. ${card.serial}\n`;
    triggerDownload(`noid-note.${ext}`, content, 'text/plain;charset=utf-8');
    onNotify(`Saved noid-note.${ext}`);
  };

  const wf = WORKFLOW_META[card.workflowType];
  const isBusy =
    execution.phase === 'approaching' ||
    execution.phase === 'handshake' ||
    execution.phase === 'transferring';
  const isDone = execution.phase === 'executed';

  return (
    <div className="relative mx-auto w-full max-w-[356px]">
      {/* Subtle outer crimson field aura when active */}
      <div
        className={`pointer-events-none absolute -inset-3 rounded-[44px] transition-opacity duration-500 ${
          isBusy || isDone ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(65% 55% at 50% 18%, rgba(255,30,45,0.28) 0%, rgba(255,30,45,0.06) 55%, transparent 80%)',
        }}
      />

      {/* Device Frame */}
      <div
        className={`relative overflow-hidden rounded-[36px] border bg-[#09090e]/95 p-3 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl transition-all duration-300 ${
          isBusy
            ? 'border-[#ff1e2d]/75 shadow-[0_0_40px_rgba(255,30,45,0.28)]'
            : isDone
              ? 'border-emerald-400/45 shadow-[0_0_32px_rgba(16,185,129,0.16)]'
              : 'border-white/12'
        }`}
      >
        {/* Top Notch / NFC Sensor Zone */}
        <div className="relative mx-auto mb-2.5 flex w-40 items-center justify-center gap-2 rounded-full border border-white/10 bg-black/90 px-3 py-1.5">
          <span
            className={`h-2 w-2 rounded-full transition-colors ${
              isBusy ? 'bg-[#ff1e2d] animate-ping' : isDone ? 'bg-emerald-400' : 'bg-[#ff1e2d]/55'
            }`}
          />
          <span className="font-mono text-[9.5px] tracking-[0.18em] uppercase text-[#c7c9d1]">
            {isBusy ? 'NFC LOCK' : isDone ? 'VERIFIED' : 'NFC READER'}
          </span>
        </div>

        {/* Screen */}
        <div className="relative min-h-[420px] overflow-hidden rounded-[26px] border border-white/8 bg-[#050508] dot-matrix-bg p-4 flex flex-col">
          {/* Header status strip */}
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/8">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#ff1e2d]/45 bg-[#ff1e2d]/14 text-[#ff4958]">
                <Smartphone className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] tracking-[0.14em] uppercase text-white">
                  RECEIVER PREVIEW
                </p>
                <p className="truncate font-mono text-[9.5px] text-[#7a7e8d]">
                  {card.serial} · {card.chipType}
                </p>
              </div>
            </div>
            <StatusBadge
              label={isBusy ? `${Math.round(execution.progress)}%` : isDone ? 'LIVE' : 'STANDBY'}
              tone={isBusy ? 'crimson' : isDone ? 'emerald' : 'muted'}
            />
          </div>

          {/* Idle State */}
          {execution.phase === 'idle' && (
            <div className="flex flex-1 flex-col items-center justify-center text-center py-8">
              <div className="relative mb-5 flex h-24 w-24 items-center justify-center">
                <span className="absolute inset-0 rounded-full border border-[#ff1e2d]/25 animate-nfc-ripple" />
                <span
                  className="absolute inset-2 rounded-full border border-[#ff1e2d]/35 animate-nfc-ripple"
                  style={{ animationDelay: '0.55s' }}
                />
                <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-[#ff1e2d]/55 bg-[#ff1e2d]/12 text-[#ff3b49] shadow-[0_0_24px_rgba(255,30,45,0.25)]">
                  <Radio className="h-6 w-6" />
                </div>
              </div>
              <p className="font-mono text-[11px] tracking-[0.18em] uppercase text-white">
                READY FOR TAP
              </p>
              <p className="mt-1.5 max-w-[230px] text-xs leading-relaxed text-[#8d91a0]">
                Click the 3D card, press <kbd className="rounded border border-white/15 bg-white/8 px-1.5 py-0.5 font-mono text-[10px] text-white">Space</kbd>, or tap below to execute <span className="text-[#ff5a66] font-medium">{wf.short}</span>.
              </p>
              <button
                type="button"
                onClick={onTriggerTap}
                className="mt-5 inline-flex items-center gap-2 rounded-lg border border-[#ff1e2d]/60 bg-[#ff1e2d]/18 px-4 py-2 font-mono text-[11px] font-medium tracking-[0.14em] uppercase text-white hover:bg-[#ff1e2d]/30 transition cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5 text-[#ff3b49]" />
                Tap Card Here
              </button>
            </div>
          )}

          {/* Approaching / Handshake / Transferring State */}
          {isBusy && (
            <div className="flex flex-1 flex-col items-center justify-center text-center py-6 animate-fade-up">
              <div className="relative mb-5 flex h-20 w-20 items-center justify-center">
                <span className="absolute inset-0 rounded-full border-2 border-[#ff1e2d]/60 animate-ping" />
                <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#ff1e2d] bg-[#ff1e2d]/20 text-white shadow-[0_0_32px_rgba(255,30,45,0.45)]">
                  <Loader2 className="h-7 w-7 animate-spin text-[#ff4958]" />
                </div>
              </div>
              <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-[#ff4958]">
                {execution.phase === 'approaching'
                  ? 'CARD DETECTED'
                  : execution.phase === 'handshake'
                    ? 'SUN CMAC HANDSHAKE'
                    : 'BEAMING PAYLOAD'}
              </p>
              <p className="mt-1 text-xs text-[#a1a5b5]">
                {wf.label} · {card.chipType}
              </p>
              <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-white/8 border border-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#ff1e2d] to-[#ff6b78] transition-all duration-150 shadow-[0_0_12px_rgba(255,30,45,0.8)]"
                  style={{ width: `${Math.min(100, execution.progress)}%` }}
                />
              </div>
              {/* Data packet bar */}
              <div className="relative mt-3 h-4 w-full overflow-hidden">
                <div className="h-1 w-10 rounded-full bg-[#ff3b49] shadow-[0_0_10px_#ff1e2d] animate-packet" />
              </div>
            </div>
          )}

          {/* Executed Result State */}
          {isDone && (
            <div className="flex flex-1 flex-col pt-3 animate-fade-up gap-3">
              {/* Verification strip */}
              <div className="flex items-center justify-between rounded-lg border border-emerald-400/25 bg-emerald-500/8 px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                  <div className="min-w-0">
                    <p className="truncate font-mono text-[10px] tracking-[0.12em] uppercase text-emerald-300">
                      {wf.short} DELIVERED
                    </p>
                    <p className="truncate font-mono text-[9px] text-emerald-200/65">
                      {execution.latencyMs ?? 112}ms · {execution.source}
                    </p>
                  </div>
                </div>
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              </div>

              {/* Action-specific Interactive Payload */}
              {card.workflowType === 'file' && (
                <div className="flex flex-1 flex-col gap-2.5">
                  <div>
                    <p className="text-sm font-semibold text-white">{card.filePayload.dropTitle}</p>
                    <p className="mt-0.5 text-xs text-[#9296a6]">{card.filePayload.message}</p>
                  </div>
                  <div className="flex-1 space-y-2 overflow-y-auto max-h-[210px] pr-1">
                    {card.filePayload.files.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-white/15 p-4 text-center text-xs text-[#7a7e8d]">
                        No files attached yet. Add files in Workflows.
                      </div>
                    ) : (
                      card.filePayload.files.map((f) => (
                        <div
                          key={f.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.04] p-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {f.type.startsWith('image/') && (f.objectUrl || f.dataUrl) ? (
                              <img
                                src={f.objectUrl || f.dataUrl}
                                alt={f.name}
                                className="h-9 w-9 shrink-0 rounded-md object-cover border border-white/10"
                              />
                            ) : (
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#ff1e2d]/35 bg-[#ff1e2d]/10 text-[#ff4958]">
                                <FileText className="h-4 w-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-white">{f.name}</p>
                              <p className="font-mono text-[9.5px] text-[#7a7e8d]">
                                {formatBytes(f.size)} · {f.sha256}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => downloadFile(f)}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/15 bg-white/6 text-white hover:border-[#ff1e2d] hover:bg-[#ff1e2d]/20 transition cursor-pointer"
                            title="Download file"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                  {card.filePayload.files.length > 1 && (
                    <button
                      type="button"
                      onClick={() => card.filePayload.files.forEach((f) => downloadFile(f))}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#ff1e2d] px-3 py-2 font-mono text-[11px] font-medium tracking-[0.12em] uppercase text-white hover:bg-[#ff3b49] transition cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download All ({card.filePayload.files.length})
                    </button>
                  )}
                </div>
              )}

              {card.workflowType === 'vcard' && (
                <div className="flex flex-1 flex-col justify-between gap-3">
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#ff1e2d]/60 bg-[#ff1e2d]/16 font-display text-sm font-bold text-white">
                        {card.vcardPayload.fullName
                          .split(/\s+/)
                          .map((p) => p[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase() || 'NO'}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-white">{card.vcardPayload.fullName}</p>
                        <p className="truncate text-xs text-[#ff5a66]">{card.vcardPayload.role}</p>
                        <p className="truncate font-mono text-[10px] text-[#8d91a0]">{card.vcardPayload.company}</p>
                      </div>
                    </div>
                    <div className="mt-3 space-y-1.5 border-t border-white/8 pt-2.5 text-xs text-[#c7c9d1]">
                      {card.vcardPayload.phone && <p className="font-mono text-[11px]">{card.vcardPayload.phone}</p>}
                      {card.vcardPayload.email && <p className="font-mono text-[11px] truncate">{card.vcardPayload.email}</p>}
                      {card.vcardPayload.location && <p className="text-[11px] text-[#8d91a0]">{card.vcardPayload.location}</p>}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={downloadVCard}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#ff1e2d] px-3 py-2 font-mono text-[10.5px] font-medium tracking-[0.1em] uppercase text-white hover:bg-[#ff3b49] transition cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Save .VCF
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText('vcf-email', card.vcardPayload.email, 'email')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/6 px-3 py-2 font-mono text-[10.5px] tracking-[0.1em] uppercase text-white hover:border-[#ff1e2d]/60 transition cursor-pointer"
                    >
                      {copiedId === 'vcf-email' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      Email
                    </button>
                  </div>
                </div>
              )}

              {card.workflowType === 'link' && (
                <div className="flex flex-1 flex-col gap-2.5">
                  <p className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#ff5a66]">
                    {card.linkPayload.headline}
                  </p>
                  <div className="space-y-1.5 flex-1 overflow-y-auto max-h-[210px]">
                    {card.linkPayload.links.map((lk) => (
                      <a
                        key={lk.id}
                        href={lk.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-white hover:border-[#ff1e2d]/55 hover:bg-[#ff1e2d]/10 transition"
                      >
                        <span className="truncate">{lk.label}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#ff4958]" />
                      </a>
                    ))}
                  </div>
                  <a
                    href={card.linkPayload.primaryUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#ff1e2d] px-3 py-2 font-mono text-[11px] font-medium tracking-[0.12em] uppercase text-white hover:bg-[#ff3b49] transition"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Primary URL
                  </a>
                </div>
              )}

              {card.workflowType === 'workflow' && (
                <div className="flex flex-1 flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-white">
                      {card.automationPayload.workflowName}
                    </p>
                    <StatusBadge label={card.automationPayload.dryRun ? 'DRY RUN' : 'LIVE'} tone="amber" />
                  </div>
                  <div className="space-y-1.5 flex-1 overflow-y-auto max-h-[220px]">
                    {execution.stepStatuses.map((st, idx) => (
                      <div
                        key={idx}
                        className="flex items-start justify-between gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-white">{st.title}</p>
                          {st.detail && (
                            <p className="truncate font-mono text-[9.5px] text-[#8d91a0]">{st.detail}</p>
                          )}
                        </div>
                        <span
                          className={`shrink-0 font-mono text-[9.5px] uppercase ${
                            st.status === 'done'
                              ? 'text-emerald-400'
                              : st.status === 'error'
                                ? 'text-red-400'
                                : 'text-[#7a7e8d]'
                          }`}
                        >
                          {st.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {card.workflowType === 'wifi' && (
                <div className="flex flex-1 flex-col items-center justify-between gap-2.5 text-center">
                  <div className="flex items-center gap-2 text-[#ff5a66]">
                    <Wifi className="h-4 w-4" />
                    <span className="font-mono text-xs font-semibold uppercase">{card.wifiPayload.ssid}</span>
                  </div>
                  {wifiQr && (
                    <div className="rounded-xl border-2 border-[#ff1e2d] bg-[#f4f4f6] p-2">
                      <img src={wifiQr} alt="Wi-Fi QR Code" className="h-32 w-32" />
                    </div>
                  )}
                  <div className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-white truncate">
                      {showPass ? card.wifiPayload.password : '••••••••••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="font-mono text-[10px] uppercase text-[#ff5a66] hover:text-white cursor-pointer"
                    >
                      {showPass ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText('wifi-pw', card.wifiPayload.password, 'Wi-Fi password')}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#ff1e2d] px-3 py-2 font-mono text-[11px] font-medium tracking-[0.12em] uppercase text-white hover:bg-[#ff3b49] transition cursor-pointer"
                  >
                    {copiedId === 'wifi-pw' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy Password
                  </button>
                </div>
              )}

              {card.workflowType === 'note' && (
                <div className="flex flex-1 flex-col justify-between gap-3">
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                    <p className="text-sm font-semibold text-white">{card.notePayload.title}</p>
                    <pre className="mt-2 max-h-[160px] overflow-y-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-[#c7c9d1]">
                      {card.notePayload.body}
                    </pre>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => copyText('note-body', card.notePayload.body, 'note')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#ff1e2d] px-3 py-2 font-mono text-[10.5px] font-medium tracking-[0.1em] uppercase text-white hover:bg-[#ff3b49] transition cursor-pointer"
                    >
                      {copiedId === 'note-body' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      Copy Note
                    </button>
                    <button
                      type="button"
                      onClick={downloadNote}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/6 px-3 py-2 font-mono text-[10.5px] tracking-[0.1em] uppercase text-white hover:border-[#ff1e2d]/60 transition cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Save .{card.notePayload.downloadFormat}
                    </button>
                  </div>
                </div>
              )}

              {/* Footer Re-Tap */}
              <button
                type="button"
                onClick={onTriggerTap}
                className="mt-auto w-full rounded-lg border border-white/10 bg-white/[0.04] py-1.5 font-mono text-[10px] tracking-[0.16em] uppercase text-[#a6aab8] hover:border-[#ff1e2d]/50 hover:text-white transition cursor-pointer"
              >
                Tap Again to Re-Test
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

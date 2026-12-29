import { Copy, Download, ExternalLink, FileText, ShieldCheck, X } from 'lucide-react';
import { formatBytes, triggerDownload } from '../lib/nfcPayload';
import { noidAudio } from '../lib/audio';
import { StatusBadge } from './HudPrimitives';

interface SharedTapModalProps {
  payload: Record<string, unknown>;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function SharedTapModal({ payload, onClose, onNotify }: SharedTapModalProps) {
  const serial = String(payload.s ?? 'NOID-CARD');
  const label = String(payload.l ?? 'Shared NOID Card');
  const owner = String(payload.o ?? 'NOID User');
  const handle = String(payload.h ?? '@noid');
  const type = String(payload.t ?? 'link');
  const data = (payload.d ?? {}) as Record<string, unknown>;

  const copy = (txt: string, name: string) => {
    navigator.clipboard?.writeText(txt).catch(() => {});
    noidAudio.playClick();
    onNotify(`Copied ${name}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md animate-fade-up">
      <div className="hud-panel-crimson noid-top-stripe relative w-full max-w-md rounded-2xl p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg border border-white/10 bg-white/5 p-1.5 text-[#a6aab8] hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] uppercase text-emerald-300">
          <ShieldCheck className="h-4 w-4" />
          INCOMING SHARED TAP
        </div>
        <h2 className="mt-1.5 font-display text-2xl font-bold text-white">{label}</h2>
        <p className="mt-0.5 font-mono text-xs text-[#ff5a66]">
          {owner} · {handle} · {serial}
        </p>

        <div className="mt-4">
          <StatusBadge label={type.toUpperCase()} tone="crimson" />
        </div>

        <div className="mt-4 space-y-3 rounded-xl border border-white/10 bg-black/45 p-4 text-sm text-[#e4e6ed]">
          {type === 'vcard' && (
            <>
              <p className="font-semibold text-white">{String(data.fullName ?? owner)}</p>
              <p className="text-xs text-[#ff5a66]">{String(data.role ?? '')}</p>
              <p className="font-mono text-xs text-[#c7c9d1]">{String(data.phone ?? '')}</p>
              <p className="font-mono text-xs text-[#c7c9d1]">{String(data.email ?? '')}</p>
              <button
                type="button"
                onClick={() => {
                  const vcf = `BEGIN:VCARD\r\nVERSION:3.0\r\nFN:${String(data.fullName ?? owner)}\r\nTITLE:${String(data.role ?? '')}\r\nORG:${String(data.company ?? '')}\r\nTEL:${String(data.phone ?? '')}\r\nEMAIL:${String(data.email ?? '')}\r\nURL:${String(data.website ?? '')}\r\nEND:VCARD`;
                  triggerDownload(`${serial.toLowerCase()}.vcf`, vcf, 'text/vcard');
                  onNotify('Downloaded shared vCard');
                }}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#ff1e2d] px-3 py-2 font-mono text-xs uppercase text-white cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Save Contact (.vcf)
              </button>
            </>
          )}

          {type === 'wifi' && (
            <>
              <p className="font-mono text-xs text-[#8d91a0]">NETWORK SSID</p>
              <p className="font-mono text-base font-semibold text-white">{String(data.ssid ?? '')}</p>
              <p className="font-mono text-xs text-[#8d91a0]">PASSWORD</p>
              <p className="font-mono text-sm text-[#ff5a66]">{String(data.password ?? '')}</p>
              <button
                type="button"
                onClick={() => copy(String(data.password ?? ''), 'Wi-Fi password')}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#ff1e2d] px-3 py-2 font-mono text-xs uppercase text-white cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" /> Copy Password
              </button>
            </>
          )}

          {type === 'note' && (
            <>
              <p className="font-semibold text-white">{String(data.title ?? 'Note')}</p>
              <pre className="max-h-40 overflow-auto whitespace-pre-wrap font-mono text-xs text-[#c7c9d1]">
                {String(data.body ?? '')}
              </pre>
              <button
                type="button"
                onClick={() => copy(String(data.body ?? ''), 'note')}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#ff1e2d] px-3 py-2 font-mono text-xs uppercase text-white cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" /> Copy Note
              </button>
            </>
          )}

          {type === 'link' && (
            <div className="space-y-2">
              <p className="font-mono text-xs text-[#ff5a66]">{String(data.headline ?? 'LINK HUB')}</p>
              {Array.isArray(data.links) &&
                data.links.map((lk, i) => {
                  const item = lk as { label?: string; url?: string };
                  return (
                    <a
                      key={i}
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs hover:border-[#ff1e2d]/60"
                    >
                      <span>{item.label}</span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#ff4958]" />
                    </a>
                  );
                })}
            </div>
          )}

          {type === 'file' && (
            <div className="space-y-2">
              <p className="font-semibold text-white">{String(data.dropTitle ?? 'File Drop')}</p>
              <p className="text-xs text-[#9296a6]">{String(data.message ?? '')}</p>
              {Array.isArray(data.files) &&
                data.files.map((f, i) => {
                  const item = f as { name?: string; size?: number; sha256?: string };
                  return (
                    <div key={i} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 p-2 text-xs">
                      <FileText className="h-4 w-4 text-[#ff4958]" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-white">{item.name}</p>
                        <p className="font-mono text-[10px] text-[#7a7e8d]">
                          {formatBytes(Number(item.size ?? 0))} · {item.sha256}
                        </p>
                      </div>
                    </div>
                  );
                })}
              <p className="text-[11px] text-amber-300/90">
                Note: Actual file bytes live on the sender&apos;s session browser unless hosted on a cloud bucket.
              </p>
            </div>
          )}

          {type === 'workflow' && (
            <div className="space-y-1.5">
              <p className="font-semibold text-white">{String(data.workflowName ?? 'Automation')}</p>
              {Array.isArray(data.steps) &&
                data.steps.map((st, i) => {
                  const item = st as { t?: string; v?: string };
                  return (
                    <div key={i} className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs">
                      <p className="text-white">{item.t}</p>
                      <p className="font-mono text-[10px] text-[#8d91a0] truncate">{item.v}</p>
                    </div>
                  );
                })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-xl border border-white/15 bg-white/6 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-white hover:border-[#ff1e2d] cursor-pointer"
        >
          Open NOID NFC Lab
        </button>
      </div>
    </div>
  );
}

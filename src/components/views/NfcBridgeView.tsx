import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  QrCode,
  Radio,
  ShieldCheck,
  SmartphoneNfc,
  AlertTriangle,
} from 'lucide-react';
import { CHIP_SPECS } from '../../data/presets';
import {
  buildShareUrl,
  buildWifiString,
  getNdefRecordInfo,
  triggerDownload,
} from '../../lib/nfcPayload';
import { noidAudio } from '../../lib/audio';
import type { VirtualNfcCard } from '../../types/nfc';
import { SectionEyebrow, StatusBadge } from '../HudPrimitives';

interface NfcBridgeViewProps {
  card: VirtualNfcCard;
  onUpdate: (patch: Partial<VirtualNfcCard>) => void;
  onRealNfcTap: (summary: string, details: string[]) => void;
  onNotify: (msg: string) => void;
}

interface WebNdefReader {
  scan: () => Promise<void>;
  write: (message: { records: Array<{ recordType: string; data?: string; mediaType?: string }> }) => Promise<void>;
  onreading: ((event: { serialNumber: string; message: { records: Array<{ recordType: string }> } }) => void) | null;
  onreadingerror: (() => void) | null;
}

export function NfcBridgeView({ card, onUpdate, onRealNfcTap, onNotify }: NfcBridgeViewProps) {
  const [qrUrl, setQrUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [nfcBusy, setNfcBusy] = useState<'idle' | 'scanning' | 'writing'>('idle');
  const [nfcMessage, setNfcMessage] = useState<string>('');

  const webNfcSupported = typeof window !== 'undefined' && 'NDEFReader' in window;
  const ndef = getNdefRecordInfo(card);
  const shareUrl = buildShareUrl(card);
  const qrData = card.workflowType === 'wifi' ? buildWifiString(card) : shareUrl;

  useEffect(() => {
    QRCode.toDataURL(qrData, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#050507', light: '#f4f4f6' },
    })
      .then(setQrUrl)
      .catch(() => {});
  }, [qrData]);

  const handleCopyShare = () => {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    noidAudio.playClick();
    setCopied(true);
    onNotify('Shareable tap URL copied');
    setTimeout(() => setCopied(false), 1800);
  };

  const handleExportJson = () => {
    noidAudio.playClick();
    triggerDownload(
      `${card.serial.toLowerCase()}.ndef.json`,
      JSON.stringify({ card: card.serial, chip: card.chipType, secureMirror: card.secureMirror, ndef, shareUrl }, null, 2),
      'application/json'
    );
    onNotify(`Exported ${card.serial}.ndef.json`);
  };

  const handleRealScan = async () => {
    if (!webNfcSupported) return;
    try {
      setNfcBusy('scanning');
      setNfcMessage('Hold a physical NOID / NTAG card near your device NFC antenna...');
      const Ctor = (window as unknown as { NDEFReader: new () => WebNdefReader }).NDEFReader;
      const reader = new Ctor();
      await reader.scan();
      reader.onreading = (ev) => {
        noidAudio.playNfcTap();
        setNfcBusy('idle');
        const msg = `Scanned real tag UID: ${ev.serialNumber || 'Unknown'} (${ev.message.records.length} NDEF record(s))`;
        setNfcMessage(msg);
        onRealNfcTap(msg, [`UID: ${ev.serialNumber}`, `Records: ${ev.message.records.map((r) => r.recordType).join(', ')}`]);
        onNotify('Physical NFC tag read!');
      };
      reader.onreadingerror = () => {
        setNfcBusy('idle');
        setNfcMessage('Could not read NFC tag. Hold steady and try again.');
      };
    } catch (err) {
      setNfcBusy('idle');
      setNfcMessage(`Web NFC scan cancelled or denied: ${err instanceof Error ? err.message : 'Error'}`);
    }
  };

  const handleRealWrite = async () => {
    if (!webNfcSupported) return;
    try {
      setNfcBusy('writing');
      setNfcMessage('Hold a writable NTAG card against the back of your phone to flash this payload...');
      const Ctor = (window as unknown as { NDEFReader: new () => WebNdefReader }).NDEFReader;
      const writer = new Ctor();
      const record =
        card.workflowType === 'note'
          ? { recordType: 'text', data: ndef.contentPreview }
          : { recordType: 'url', data: ndef.contentPreview.split('\n')[0] };
      await writer.write({ records: [record] });
      noidAudio.playComplete();
      setNfcBusy('idle');
      const msg = `Flashed ${ndef.totalBytes} bytes onto physical ${card.chipType} card!`;
      setNfcMessage(msg);
      onRealNfcTap(msg, [`Target: ${record.recordType}`, `Payload: ${record.data}`]);
      onNotify('Physical NFC card written!');
    } catch (err) {
      setNfcBusy('idle');
      setNfcMessage(`Write failed or cancelled: ${err instanceof Error ? err.message : 'Error'}`);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <SectionEyebrow>HARDWARE &amp; NDEF BRIDGE</SectionEyebrow>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Web NFC Flasher &amp; Byte Inspector
          </h1>
          <p className="mt-1 text-sm text-[#8d91a0]">
            Test real physical NTAG cards in Android Chrome, inspect exact NDEF hex frames, or scan the live QR fallback on iPhone/desktop.
          </p>
        </div>
        <StatusBadge
          label={webNfcSupported ? 'WEB NFC READY' : 'SIMULATOR + QR MODE'}
          tone={webNfcSupported ? 'emerald' : 'amber'}
        />
      </div>

      {/* Real Web NFC Hardware Bridge */}
      <div className="hud-panel-crimson noid-top-stripe rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#ff1e2d]/60 bg-[#ff1e2d]/16 text-[#ff4958]">
              <SmartphoneNfc className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Physical Card Read / Write (NDEFReader API)</h2>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-[#a8acb9]">
                {webNfcSupported
                  ? 'This browser supports hardware Web NFC! Tap "Write to Card" to flash your configured workflow directly onto a physical NTAG 213/215/216/424 card.'
                  : 'Your current browser does not expose hardware Web NFC (supported on Chrome for Android over HTTPS). Use the 3D Virtual Tap Lab, QR Code fallback, or Share Link below to test on any phone immediately.'}
              </p>
              {nfcMessage && (
                <p className="mt-2 font-mono text-[11px] text-[#ff8694]">{nfcMessage}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              disabled={!webNfcSupported || nfcBusy !== 'idle'}
              onClick={handleRealScan}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/6 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-white hover:border-[#ff1e2d]/60 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Radio className="h-3.5 w-3.5 text-[#ff3b49]" />
              {nfcBusy === 'scanning' ? 'Scanning...' : 'Scan Physical Card'}
            </button>
            <button
              type="button"
              disabled={!webNfcSupported || nfcBusy !== 'idle'}
              onClick={handleRealWrite}
              className="inline-flex items-center gap-2 rounded-lg bg-[#ff1e2d] px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-white hover:bg-[#ff3b49] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Cpu className="h-3.5 w-3.5" />
              {nfcBusy === 'writing' ? 'Hold Card...' : 'Write to Card'}
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: NDEF Inspector + QR Cross-Device Tester */}
      <div className="grid lg:grid-cols-[1.35fr_0.9fr] gap-6">
        {/* NDEF Inspector */}
        <div className="hud-panel rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#ff3b49]">NDEF FRAME BREAKDOWN</p>
              <h3 className="mt-0.5 text-lg font-semibold text-white">{ndef.recordType}</h3>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={card.secureMirror}
                onChange={(e) => onUpdate({ secureMirror: e.target.checked })}
                className="accent-[#ff1e2d] h-4 w-4"
              />
              <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#c7c9d1] flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                SUN CMAC Mirror
              </span>
            </label>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-white/8 bg-black/45 p-3">
              <p className="font-mono text-[9.5px] uppercase text-[#7a7e8d]">TNF Type</p>
              <p className="mt-1 font-mono text-[11px] leading-snug text-white break-words">{ndef.tnf}</p>
            </div>
            <div className="rounded-xl border border-white/8 bg-black/45 p-3">
              <p className="font-mono text-[9.5px] uppercase text-[#7a7e8d]">Prefix / MIME</p>
              <p className="mt-1 font-mono text-[11px] leading-snug text-white break-words">{ndef.mimeOrPrefix}</p>
            </div>
            <div className="rounded-xl border border-white/8 bg-black/45 p-3">
              <p className="font-mono text-[9.5px] uppercase text-[#7a7e8d]">Total Frame Size</p>
              <p className="mt-1 font-display text-lg font-semibold text-[#ff4958]">{ndef.totalBytes} B</p>
            </div>
          </div>

          {/* Chip Capacity Bars */}
          <div className="space-y-3">
            <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#8d91a0]">
              Tag Chip Capacity Comparison
            </p>
            {CHIP_SPECS.map((chip) => {
              const pct = Math.min(100, Math.round((ndef.totalBytes / chip.usableBytes) * 100));
              const overflows = ndef.totalBytes > chip.usableBytes;
              const selected = card.chipType === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    noidAudio.playClick();
                    onUpdate({ chipType: chip.id });
                  }}
                  className={`w-full rounded-xl border p-3 text-left transition cursor-pointer ${
                    selected
                      ? 'border-[#ff1e2d]/60 bg-[#ff1e2d]/8'
                      : 'border-white/8 bg-white/[0.02] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-medium text-white">
                      {chip.name} <span className="text-[#7a7e8d]">· {chip.feature}</span>
                    </span>
                    <span className={`font-mono text-[10.5px] flex items-center gap-1 ${overflows ? 'text-red-400' : 'text-emerald-300'}`}>
                      {overflows && <AlertTriangle className="h-3 w-3" />}
                      {ndef.totalBytes} / {chip.usableBytes} B
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full transition-all ${
                        overflows ? 'bg-red-500' : pct > 75 ? 'bg-amber-400' : 'bg-[#ff1e2d]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Hex & Content Dump */}
          <div className="space-y-3">
            <div>
              <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#8d91a0] mb-1.5">
                Raw NDEF Hex Preview
              </p>
              <pre className="overflow-x-auto rounded-xl border border-white/10 bg-[#050507] p-3 font-mono text-[11px] text-[#ff6b78]">
                {ndef.hexPreview}
              </pre>
            </div>
            <div>
              <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#8d91a0] mb-1.5">
                Decoded Payload Preview
              </p>
              <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-all rounded-xl border border-white/10 bg-[#050507] p-3 font-mono text-[11px] text-[#c7c9d1]">
                {ndef.contentPreview}
              </pre>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-white hover:border-[#ff1e2d]/55 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#ff3b49]" />
            Export .ndef.json
          </button>
        </div>

        {/* Cross-Device QR Test Card */}
        <div className="hud-panel noid-top-stripe rounded-2xl p-5 sm:p-6 flex flex-col items-center text-center">
          <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.18em] uppercase text-[#ff3b49]">
            <QrCode className="h-3.5 w-3.5" />
            CROSS-DEVICE QR TESTER
          </div>
          <h3 className="mt-1.5 text-lg font-semibold text-white">Scan on Your Real Phone</h3>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#8d91a0]">
            Opens this exact NOID card payload on iOS or Android with zero setup — identical to tapping the card&apos;s backup QR.
          </p>

          <div className="mt-5 rounded-2xl border-2 border-[#ff1e2d] bg-[#f4f4f6] p-3.5 shadow-[0_0_32px_rgba(255,30,45,0.22)]">
            {qrUrl ? (
              <img src={qrUrl} alt="NOID Card QR Fallback" className="h-52 w-52" />
            ) : (
              <div className="h-52 w-52 flex items-center justify-center text-xs text-black/60">Generating...</div>
            )}
          </div>

          <p className="mt-3 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#c7c9d1]">
            {card.serial} · {card.workflowType.toUpperCase()}
          </p>

          <div className="mt-5 grid w-full grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleCopyShare}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#ff1e2d] px-3 py-2.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-white hover:bg-[#ff3b49] cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!qrUrl) return;
                const a = document.createElement('a');
                a.href = qrUrl;
                a.download = `${card.serial.toLowerCase()}-qr.png`;
                a.click();
                onNotify('Downloaded QR PNG');
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/6 px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.1em] text-white hover:border-[#ff1e2d]/55 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Save QR
            </button>
          </div>

          <a
            href={shareUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 font-mono text-[10.5px] text-[#ff606b] hover:text-white transition"
          >
            <ExternalLink className="h-3 w-3" />
            Preview Incoming Shared Tap
          </a>
        </div>
      </div>
    </div>
  );
}

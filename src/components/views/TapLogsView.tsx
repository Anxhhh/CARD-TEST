import { useState } from 'react';
import { ChevronDown, ChevronUp, Download, Trash2 } from 'lucide-react';
import { formatBytes, triggerDownload } from '../../lib/nfcPayload';
import { noidAudio } from '../../lib/audio';
import type { TapLogEntry, WorkflowType } from '../../types/nfc';
import { KpiCard, SectionEyebrow, StatusBadge } from '../HudPrimitives';

interface TapLogsViewProps {
  logs: TapLogEntry[];
  onClear: () => void;
  onNotify: (msg: string) => void;
}

export function TapLogsView({ logs, onClear, onNotify }: TapLogsViewProps) {
  const [filter, setFilter] = useState<'all' | WorkflowType>('all');
  const [expandedId, setExpandedId] = useState<string | null>(logs[0]?.id ?? null);

  const visible = filter === 'all' ? logs : logs.filter((l) => l.workflowType === filter);
  const totalBytes = logs.reduce((acc, l) => acc + l.payloadBytes, 0);
  const avgLatency = logs.length
    ? Math.round(logs.reduce((acc, l) => acc + l.latencyMs, 0) / logs.length)
    : 0;
  const fileDrops = logs.filter((l) => l.workflowType === 'file').length;

  const handleExport = () => {
    noidAudio.playClick();
    triggerDownload('noid-nfc-tap-log.json', JSON.stringify(logs, null, 2), 'application/json');
    onNotify('Exported tap telemetry JSON');
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <SectionEyebrow>TELEMETRY &amp; EXECUTION HISTORY</SectionEyebrow>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            NFC Tap Log &amp; Diagnostics
          </h1>
          <p className="mt-1 text-sm text-[#8d91a0]">
            Inspect every simulated 3D tap, real Web NFC scan/write, clipboard copy, webhook ping, and file drop receipt.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/6 px-3.5 py-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-white hover:border-[#ff1e2d]/55 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#ff3b49]" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => {
              noidAudio.playClick();
              onClear();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#8d91a0] hover:border-red-500/50 hover:text-red-400 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Total Taps"
          value={String(logs.length)}
          sublabel="Session + Seeded"
          badge="LIVE"
          sparkline={[2, 4, 3, 6, 5, Math.max(4, logs.length)]}
        />
        <KpiCard
          label="File Drops"
          value={String(fileDrops)}
          sublabel="RF Package Transfers"
          sparkline={[1, 1, 2, 2, 3, Math.max(1, fileDrops)]}
          accent="#e4e6ed"
        />
        <KpiCard
          label="Bytes Beamed"
          value={formatBytes(totalBytes)}
          sublabel="Cumulative Payload"
          sparkline={[180, 320, 460, 620, 840, Math.max(200, totalBytes)]}
        />
        <KpiCard
          label="Avg Handshake"
          value={`${avgLatency} ms`}
          sublabel="NTAG Sim Latency"
          sparkline={[148, 132, 118, 126, 108, avgLatency || 112]}
          accent="#10b981"
        />
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(['all', 'file', 'vcard', 'link', 'workflow', 'wifi', 'note'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => {
              noidAudio.playClick();
              setFilter(f);
            }}
            className={`rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] transition cursor-pointer ${
              filter === f
                ? 'border-[#ff1e2d]/70 bg-[#ff1e2d]/18 text-white'
                : 'border-white/10 bg-white/[0.03] text-[#8d91a0] hover:text-white'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Log List */}
      <div className="hud-panel noid-top-stripe rounded-2xl overflow-hidden divide-y divide-white/8">
        {visible.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#7a7e8d]">
            No tap events match this filter yet. Trigger a tap in the Tap Lab!
          </div>
        ) : (
          visible.map((entry) => {
            const open = expandedId === entry.id;
            return (
              <div key={entry.id} className="transition hover:bg-white/[0.02]">
                <button
                  type="button"
                  onClick={() => setExpandedId(open ? null : entry.id)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        entry.status === 'OK'
                          ? 'bg-emerald-400'
                          : entry.status === 'DRY-RUN'
                            ? 'bg-amber-400'
                            : 'bg-red-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">{entry.summary}</p>
                      <p className="font-mono text-[10px] text-[#7a7e8d]">
                        {entry.serial} · {entry.source} · {new Date(entry.timestamp).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge label={entry.workflowType} tone="silver" />
                    <StatusBadge
                      label={entry.status}
                      tone={entry.status === 'OK' ? 'emerald' : entry.status === 'DRY-RUN' ? 'amber' : 'crimson'}
                    />
                    <span className="hidden sm:inline font-mono text-[10.5px] text-[#9296a6]">
                      {entry.latencyMs}ms · {formatBytes(entry.payloadBytes)}
                    </span>
                    {open ? (
                      <ChevronUp className="h-4 w-4 text-[#7a7e8d]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#7a7e8d]" />
                    )}
                  </div>
                </button>
                {open && (
                  <div className="border-t border-white/6 bg-black/35 px-4 py-3 space-y-1">
                    {entry.details.map((d, i) => (
                      <p key={i} className="font-mono text-[11px] text-[#b4b8c5]">
                        › {d}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

import { useRef, useState } from 'react';
import { Camera, Rotate3d, Sparkles, Zap } from 'lucide-react';
import { CARD_FINISHES } from '../../data/presets';
import { noidAudio } from '../../lib/audio';
import type { CardFinishId, VirtualNfcCard } from '../../types/nfc';
import { SectionEyebrow, StatusBadge } from '../HudPrimitives';
import { NoidVirtualCard3D, type NoidVirtualCard3DHandle } from '../three/NoidVirtualCard3D';

interface CardStudioViewProps {
  card: VirtualNfcCard;
  onUpdate: (patch: Partial<VirtualNfcCard>) => void;
  onTriggerTap: () => void;
  onNotify: (msg: string) => void;
}

export function CardStudioView({ card, onUpdate, onTriggerTap, onNotify }: CardStudioViewProps) {
  const card3dRef = useRef<NoidVirtualCard3DHandle>(null);
  const [flipSignal, setFlipSignal] = useState(0);
  const [tapSignal, setTapSignal] = useState(0);
  const [isBack, setIsBack] = useState(false);

  const handleSnapshot = () => {
    const data = card3dRef.current?.exportSnapshot();
    if (!data) {
      onNotify('Snapshot unavailable in fallback mode');
      return;
    }
    const a = document.createElement('a');
    a.href = data;
    a.download = `noid-${card.serial.toLowerCase()}-${card.finish}.png`;
    a.click();
    noidAudio.playComplete();
    onNotify('Saved 3D card snapshot PNG');
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <SectionEyebrow>3D CARD STUDIO</SectionEyebrow>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Sculpt Your Virtual NOID Metal Card
          </h1>
          <p className="mt-1 text-sm text-[#8d91a0]">
            Real-time PBR stainless steel &amp; anodized aluminum shader with embossed Base 1 topographic ridges and live scannable QR reverse.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSnapshot}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/6 px-4 py-2.5 font-mono text-xs uppercase tracking-[0.12em] text-white hover:border-[#ff1e2d]/60 transition cursor-pointer"
        >
          <Camera className="h-4 w-4 text-[#ff3b49]" />
          Export PNG
        </button>
      </div>

      <div className="grid lg:grid-cols-[1.25fr_0.95fr] gap-6 items-start">
        {/* Live 3D Stage */}
        <div className="hud-panel noid-top-stripe rounded-2xl p-4 sm:p-5 overflow-hidden">
          <div className="flex items-center justify-between gap-2 pb-2">
            <StatusBadge label={CARD_FINISHES[card.finish].tag} tone="crimson" />
            <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#7a7e8d]">
              {isBack ? 'REVERSE // ORBIT MAP + QR' : 'FRONT // BASE 1 METAL'}
            </span>
          </div>

          <div className="relative h-[340px] sm:h-[420px] w-full">
            <NoidVirtualCard3D
              ref={card3dRef}
              card={card}
              flipSignal={flipSignal}
              tapSignal={tapSignal}
              onFlipChange={setIsBack}
              onCardClickTap={() => {
                setTapSignal((n) => n + 1);
                onTriggerTap();
              }}
            />
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                noidAudio.playFlip();
                setFlipSignal((n) => n + 1);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-4 py-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-white hover:border-[#ff1e2d] transition cursor-pointer"
            >
              <Rotate3d className="h-3.5 w-3.5 text-[#ff3b49]" />
              {isBack ? 'View Front' : 'Flip to Back QR'}
            </button>
            <button
              type="button"
              onClick={() => {
                setTapSignal((n) => n + 1);
                onTriggerTap();
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#ff1e2d] px-4 py-2 font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-white hover:bg-[#ff3b49] transition cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5" />
              Test RF Pulse
            </button>
          </div>
        </div>

        {/* Customization Controls */}
        <div className="hud-panel rounded-2xl p-5 sm:p-6 space-y-5">
          <div>
            <p className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#ff3b49] mb-3">
              MATERIAL FINISH
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {(Object.keys(CARD_FINISHES) as CardFinishId[]).map((fid) => {
                const fin = CARD_FINISHES[fid];
                const active = card.finish === fid;
                return (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => {
                      noidAudio.playClick();
                      onUpdate({ finish: fid });
                    }}
                    className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                      active
                        ? 'border-[#ff1e2d] bg-[#ff1e2d]/12 shadow-[0_0_20px_rgba(255,30,45,0.18)]'
                        : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                    }`}
                  >
                    <div
                      className="h-8 w-full rounded-lg border border-white/15 mb-2.5"
                      style={{ background: fin.swatch }}
                    />
                    <p className="font-mono text-[10.5px] font-medium tracking-[0.1em] uppercase text-white">
                      {fin.name}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[#7a7e8d]">{fin.tag}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                Custom Engraving
              </label>
              <input
                className="noid-input uppercase"
                maxLength={24}
                value={card.engraving}
                onChange={(e) => onUpdate({ engraving: e.target.value })}
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                Edition Label
              </label>
              <input
                className="noid-input uppercase font-mono"
                maxLength={12}
                value={card.editionLabel}
                onChange={(e) => onUpdate({ editionLabel: e.target.value })}
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                Serial UID
              </label>
              <input
                className="noid-input uppercase font-mono"
                maxLength={16}
                value={card.serial}
                onChange={(e) => onUpdate({ serial: e.target.value })}
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] mb-1.5">
                Card Profile Name
              </label>
              <input
                className="noid-input"
                value={card.label}
                onChange={(e) => onUpdate({ label: e.target.value })}
              />
            </div>
          </div>

          {/* Emboss Slider */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#9296a6] flex items-center gap-1.5">
                <Sparkles className="h-3 w-3 text-[#ff3b49]" />
                Topographic Emboss Depth
              </label>
              <span className="font-mono text-[10.5px] text-white">
                {Math.round(card.embossIntensity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={card.embossIntensity}
              onChange={(e) => onUpdate({ embossIntensity: parseFloat(e.target.value) })}
              className="w-full accent-[#ff1e2d]"
            />
          </div>

          {/* Toggles */}
          <div className="space-y-2.5 pt-2 border-t border-white/8">
            {(
              [
                ['edgeGlow', 'Laser Crimson Edge Glow'],
                ['showQrBack', 'Embed Live Scannable QR on Back'],
                ['showSerialFront', 'Show Serial & Chipset on Front'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-3 cursor-pointer py-1">
                <span className="text-xs text-[#c7c9d1]">{label}</span>
                <input
                  type="checkbox"
                  checked={card[key]}
                  onChange={(e) => {
                    noidAudio.playClick();
                    onUpdate({ [key]: e.target.checked });
                  }}
                  className="accent-[#ff1e2d] h-4 w-4"
                />
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

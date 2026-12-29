import { useRef, type PointerEvent, type ReactNode } from 'react';

export function ReticleFrame() {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 hidden sm:block" aria-hidden="true">
      <div className="hud-reticle absolute left-4 top-20">+</div>
      <div className="hud-reticle absolute right-4 top-20">+</div>
      <div className="hud-reticle absolute left-4 top-1/2 -translate-y-1/2 opacity-60">+</div>
      <div className="hud-reticle absolute right-4 top-1/2 -translate-y-1/2 opacity-60">+</div>
      <div className="hud-reticle absolute bottom-4 left-4">+</div>
      <div className="hud-reticle absolute bottom-4 right-4">+</div>
    </div>
  );
}

export function NoidWordmark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const cls =
    size === 'lg' ? 'text-3xl sm:text-4xl' : size === 'sm' ? 'text-lg' : 'text-xl';
  return (
    <span className={`inline-flex items-baseline font-sans leading-none select-none ${cls}`}>
      <span className="noid-wordmark">NOID</span>
      <span className="noid-dot ml-[1px] font-bold">.</span>
    </span>
  );
}

export function SectionEyebrow({
  children,
  dot = true,
  className = '',
}: {
  children: ReactNode;
  dot?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`inline-flex items-center gap-2 font-mono text-[10px] font-medium tracking-[0.2em] uppercase text-[#ff3b49] ${className}`}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-[1px] bg-[#ff1e2d] animate-beacon" />}
      <span>{children}</span>
    </div>
  );
}

export function StatusBadge({
  label,
  tone = 'crimson',
}: {
  label: string;
  tone?: 'crimson' | 'silver' | 'emerald' | 'amber' | 'muted';
}) {
  const styles: Record<typeof tone, string> = {
    crimson: 'border-[#ff1e2d]/45 bg-[#ff1e2d]/12 text-[#ff606b]',
    silver: 'border-white/20 bg-white/8 text-[#e4e6ed]',
    emerald: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300',
    amber: 'border-amber-400/35 bg-amber-500/12 text-amber-300',
    muted: 'border-white/10 bg-white/5 text-[#8c909e]',
  };
  return (
    <span
      className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-[4px] border px-2 py-0.5 font-mono text-[10px] tracking-[0.14em] uppercase ${styles[tone]}`}
    >
      {label}
    </span>
  );
}

export function SignalWaveform({ className = '' }: { className?: string }) {
  return (
    <div className={`inline-flex h-4 items-end gap-[2.5px] ${className}`} aria-hidden="true">
      <span className="w-[2.5px] h-full origin-bottom rounded-full bg-[#ff1e2d] animate-eq-1" />
      <span className="w-[2.5px] h-full origin-bottom rounded-full bg-[#ff3b49] animate-eq-2" />
      <span className="w-[2.5px] h-full origin-bottom rounded-full bg-[#ff1e2d] animate-eq-3" />
      <span className="w-[2.5px] h-full origin-bottom rounded-full bg-[#e4e6ed] animate-eq-4" />
      <span className="w-[2.5px] h-full origin-bottom rounded-full bg-[#ff1e2d] animate-eq-5" />
    </div>
  );
}

export function SpatialCard({
  children,
  className = '',
  intensity = 4.5,
  crimsonGlare = false,
}: {
  children: ReactNode;
  className?: string;
  intensity?: number;
  crimsonGlare?: boolean;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const glareRef = useRef<HTMLDivElement>(null);

  const handleMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * intensity;
    const ry = (px - 0.5) * intensity;
    el.style.transform = `perspective(950px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateZ(3px)`;
    if (glareRef.current) {
      const gx = (px * 100).toFixed(1);
      const gy = (py * 100).toFixed(1);
      glareRef.current.style.background = crimsonGlare
        ? `radial-gradient(280px circle at ${gx}% ${gy}%, rgba(255,30,45,0.2), transparent 62%)`
        : `radial-gradient(260px circle at ${gx}% ${gy}%, rgba(255,255,255,0.08), transparent 60%)`;
    }
  };

  const handleLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.transform = 'perspective(950px) rotateX(0deg) rotateY(0deg) translateZ(0px)';
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`spatial-card relative ${className}`}
    >
      <div ref={glareRef} className="spatial-glare" />
      {children}
    </div>
  );
}

export function MiniSparkline({
  points,
  accent = '#ff1e2d',
}: {
  points: number[];
  accent?: string;
}) {
  if (!points.length) return null;
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const range = Math.max(max - min, 1);
  const w = 120;
  const h = 28;
  const path = points
    .map((v, i) => {
      const x = points.length === 1 ? w : (i / (points.length - 1)) * w;
      const y = h - 3 - ((v - min) / range) * (h - 6);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const fillPath = `${path} L${w},${h} L0,${h} Z`;
  const gid = `sp-${accent.replace(/[^a-z0-9]/gi, '')}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-7 w-full overflow-visible" preserveAspectRatio="none">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={accent} stopOpacity="0.32" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={fillPath} fill={`url(#${gid})`} />
      <path d={path} fill="none" stroke={accent} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function KpiCard({
  label,
  value,
  sublabel,
  badge,
  sparkline,
  accent = '#ff1e2d',
}: {
  label: string;
  value: string;
  sublabel?: string;
  badge?: string;
  sparkline?: number[];
  accent?: string;
}) {
  return (
    <SpatialCard crimsonGlare className="hud-panel noid-top-stripe rounded-xl p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#8f93a3]">{label}</span>
        {badge && <StatusBadge label={badge} tone="crimson" />}
      </div>
      <div className="mt-2 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
        {value}
      </div>
      {sparkline && sparkline.length > 1 && (
        <div className="mt-2">
          <MiniSparkline points={sparkline} accent={accent} />
        </div>
      )}
      {sublabel && (
        <p className="mt-1.5 font-mono text-[10px] tracking-[0.1em] uppercase text-[#6e727f]">
          {sublabel}
        </p>
      )}
    </SpatialCard>
  );
}

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import QRCode from 'qrcode';
import { CARD_FINISHES, WORKFLOW_META } from '../../data/presets';
import { buildShareUrl, buildWifiString } from '../../lib/nfcPayload';
import type { VirtualNfcCard } from '../../types/nfc';

export interface NoidVirtualCard3DHandle {
  exportSnapshot: () => string | null;
}

interface NoidVirtualCard3DProps {
  card: VirtualNfcCard;
  flipSignal: number;
  tapSignal: number;
  isTapping?: boolean;
  className?: string;
  onCardClickTap?: () => void;
  onFlipChange?: (isBack: boolean) => void;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawEmbossedNoise(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseHex: string,
  grainHex: string,
  isBump = false,
  intensity = 0.8
) {
  ctx.fillStyle = isBump ? '#505050' : baseHex;
  ctx.fillRect(0, 0, w, h);

  if (intensity <= 0.02) return;
  ctx.save();
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Topographic pebble ridges matching real NOID Orbit Base 1 metal card
  const loops = Math.round(520 * (0.4 + intensity * 0.6));
  for (let i = 0; i < loops; i++) {
    const cx = rand() * w;
    const cy = rand() * h;
    const r = 10 + rand() * 38;
    const start = rand() * Math.PI * 2;
    const end = start + 0.8 + rand() * 2.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * (0.45 + rand() * 0.55), rand() * Math.PI, start, end);
    ctx.strokeStyle = isBump
      ? rand() > 0.45
        ? 'rgba(215,215,215,0.24)'
        : 'rgba(18,18,18,0.36)'
      : grainHex;
    ctx.globalAlpha = (isBump ? 0.68 : 0.22 + rand() * 0.22) * intensity;
    ctx.lineWidth = 1.2 + rand() * 1.8;
    ctx.stroke();
  }

  // Brushed horizontal metal micro-lines
  ctx.globalAlpha = (isBump ? 0.16 : 0.045) * intensity;
  ctx.strokeStyle = isBump ? '#999999' : '#ffffff';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Micro speckle
  ctx.globalAlpha = (isBump ? 0.36 : 0.08) * intensity;
  for (let i = 0; i < 1800; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const s = 1 + rand() * 1.8;
    ctx.fillStyle = isBump ? (rand() > 0.5 ? '#c8c8c8' : '#222') : rand() > 0.5 ? '#ffffff' : '#000000';
    ctx.fillRect(x, y, s, s);
  }
  ctx.restore();
}

function drawFrontCanvas(
  canvas: HTMLCanvasElement,
  card: VirtualNfcCard,
  logoImg: HTMLImageElement | null
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const fin = CARD_FINISHES[card.finish];
  const isChrome = card.finish === 'chrome';

  drawEmbossedNoise(ctx, w, h, fin.baseHex, fin.grainHex, false, card.embossIntensity);

  // Directional metallic lighting sheen
  const sheen = ctx.createLinearGradient(0, 0, w, h);
  if (card.finish === 'obsidian') {
    sheen.addColorStop(0, 'rgba(255,255,255,0.06)');
    sheen.addColorStop(0.5, 'rgba(0,0,0,0)');
    sheen.addColorStop(1, 'rgba(229,25,55,0.16)');
  } else if (card.finish === 'crimson') {
    sheen.addColorStop(0, 'rgba(255,60,80,0.28)');
    sheen.addColorStop(0.5, 'rgba(0,0,0,0.1)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.45)');
  } else if (card.finish === 'titanium') {
    sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
    sheen.addColorStop(0.5, 'rgba(0,0,0,0.06)');
    sheen.addColorStop(1, 'rgba(229,25,55,0.15)');
  } else {
    sheen.addColorStop(0, 'rgba(255,255,255,0.42)');
    sheen.addColorStop(0.52, 'rgba(130,136,152,0.15)');
    sheen.addColorStop(1, 'rgba(30,32,42,0.42)');
  }
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Subtle crimson corner dot-matrix accent from DASHBOARD
  ctx.fillStyle = isChrome ? 'rgba(255,30,45,0.48)' : 'rgba(255,30,45,0.34)';
  for (let gx = 0; gx < 8; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      ctx.beginPath();
      ctx.arc(w - 178 + gx * 16, 152 + gy * 16, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Hairline orbital arc
  ctx.save();
  ctx.strokeStyle = isChrome ? 'rgba(229,25,55,0.48)' : 'rgba(229,25,55,0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w * 0.9, h * 0.9, 320, Math.PI, Math.PI * 1.66);
  ctx.stroke();
  ctx.restore();

  // Inner bezel border
  ctx.strokeStyle = isChrome ? 'rgba(12,12,18,0.26)' : 'rgba(229,25,55,0.36)';
  ctx.lineWidth = 3;
  roundRectPath(ctx, 16, 16, w - 32, h - 32, 30);
  ctx.stroke();

  // Top labels: ORBIT & edition
  ctx.fillStyle = fin.accentHex;
  ctx.font = '700 26px "DM Mono", monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('ORBIT', 54, 46);

  ctx.textAlign = 'right';
  ctx.fillText(card.editionLabel.toUpperCase() || 'BASE 1', w - 54, 46);

  // Contactless NFC wave glyph next to chip
  const chipX = 56;
  const chipY = 148;
  ctx.save();
  roundRectPath(ctx, chipX, chipY, 88, 66, 11);
  ctx.fillStyle = isChrome ? '#1c1d24' : 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.strokeStyle = '#ff1e2d';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = isChrome ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(chipX + 28, chipY);
  ctx.lineTo(chipX + 28, chipY + 66);
  ctx.moveTo(chipX + 60, chipY);
  ctx.lineTo(chipX + 60, chipY + 66);
  ctx.moveTo(chipX, chipY + 22);
  ctx.lineTo(chipX + 28, chipY + 22);
  ctx.moveTo(chipX + 60, chipY + 44);
  ctx.lineTo(chipX + 88, chipY + 44);
  ctx.stroke();
  ctx.restore();

  // NFC radio arcs
  ctx.save();
  ctx.translate(chipX + 114, chipY + 33);
  ctx.strokeStyle = isChrome ? '#111116' : 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  [10, 19, 28].forEach((r, idx) => {
    ctx.strokeStyle = idx === 2 ? '#ff1e2d' : isChrome ? '#111116' : 'rgba(255,255,255,0.78)';
    ctx.beginPath();
    ctx.arc(0, 0, r, -0.72, 0.72);
    ctx.stroke();
  });
  ctx.restore();

  // Active workflow pill on card face
  const wf = WORKFLOW_META[card.workflowType];
  ctx.save();
  const badgeText = `TAP -> ${wf.short}`;
  ctx.font = '600 18px "DM Mono", monospace';
  const tw = ctx.measureText(badgeText).width;
  roundRectPath(ctx, 54, 240, tw + 34, 34, 6);
  ctx.fillStyle = isChrome ? 'rgba(12,12,18,0.88)' : 'rgba(255,30,45,0.16)';
  ctx.fill();
  ctx.strokeStyle = '#ff1e2d';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#ff5a66';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(badgeText, 71, 258);
  ctx.restore();

  // Custom engraving + serial
  if (card.engraving.trim()) {
    ctx.save();
    ctx.fillStyle = isChrome ? 'rgba(12,12,18,0.88)' : 'rgba(255,255,255,0.9)';
    ctx.font = '700 28px "Space Grotesk", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(card.engraving.trim().toUpperCase().slice(0, 24), 56, 326);
    ctx.restore();
  }

  if (card.showSerialFront) {
    ctx.save();
    ctx.fillStyle = isChrome ? 'rgba(15,15,22,0.68)' : 'rgba(255,255,255,0.52)';
    ctx.font = '500 17px "DM Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${card.serial} · ${card.chipType}`, w - 54, 326);
    ctx.restore();
  }

  // Huge metallic silver NOID. wordmark across lower third (using real logo asset when available!)
  const drawFallback = () => {
    const grad = ctx.createLinearGradient(0, h * 0.58, w, h * 0.94);
    if (isChrome) {
      grad.addColorStop(0, '#09090d');
      grad.addColorStop(0.5, '#2b2e3a');
      grad.addColorStop(1, '#09090d');
    } else {
      grad.addColorStop(0, '#e4e4e7');
      grad.addColorStop(0.3, '#ffffff');
      grad.addColorStop(0.58, '#bfc5d0');
      grad.addColorStop(0.84, '#ffffff');
      grad.addColorStop(1, '#d4d4d8');
    }
    ctx.save();
    ctx.shadowColor = isChrome ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = grad;
    ctx.font = '900 176px "Unbounded", "Space Grotesk", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('NOID', 52, h - 42);
    const nw = ctx.measureText('NOID').width;
    ctx.fillStyle = '#ff1e2d';
    ctx.fillText('.', 54 + nw, h - 42);
    ctx.restore();
  };

  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0 && !isChrome) {
    const targetW = w * 0.84;
    const aspect = logoImg.naturalHeight / logoImg.naturalWidth;
    const targetH = Math.min(targetW * aspect, 210);
    const finalW = targetH / aspect;
    const x = (w - finalW) / 2;
    const y = h - targetH - 36;
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(finalW));
    off.height = Math.max(1, Math.round(targetH));
    const octx = off.getContext('2d');
    if (octx) {
      try {
        octx.drawImage(logoImg, 0, 0, off.width, off.height);
        const imgData = octx.getImageData(0, 0, off.width, off.height);
        const d = imgData.data;
        let bright = 0;
        for (let i = 0; i < d.length; i += 4) {
          const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
          if (d[i + 3] < 20 || lum < 52) {
            d[i + 3] = 0;
          } else {
            d[i + 3] = Math.min(255, Math.round(((lum - 45) / 200) * 255));
            bright++;
          }
        }
        if (bright > 600) {
          octx.putImageData(imgData, 0, 0);
          octx.globalCompositeOperation = 'source-in';
          const silver = octx.createLinearGradient(0, 0, off.width, off.height);
          silver.addColorStop(0, '#d4d4d8');
          silver.addColorStop(0.26, '#ffffff');
          silver.addColorStop(0.54, '#b8bec9');
          silver.addColorStop(0.76, '#ffffff');
          silver.addColorStop(1, '#d1d5db');
          octx.fillStyle = silver;
          octx.fillRect(0, 0, off.width, off.height);
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.8)';
          ctx.shadowBlur = 16;
          ctx.shadowOffsetY = 5;
          ctx.drawImage(off, x, y);
          ctx.restore();
          return;
        }
      } catch {
        // fallback below
      }
    }
  }
  drawFallback();
}

function drawQrMatrix(
  ctx: CanvasRenderingContext2D,
  qrData: string,
  x: number,
  y: number,
  size: number
) {
  try {
    const qr = QRCode.create(qrData, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const quiet = 2;
    const cell = size / (count + quiet * 2);
    ctx.fillStyle = '#07070b';
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        if (qr.modules.get(row, col)) {
          const rx = x + (col + quiet) * cell;
          const ry = y + (row + quiet) * cell;
          ctx.fillRect(rx, ry, Math.ceil(cell), Math.ceil(cell));
        }
      }
    }
  } catch {
    ctx.fillStyle = '#ff1e2d';
    ctx.font = '600 18px "DM Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('QR TOO LARGE', x + size / 2, y + size / 2);
  }
}

function drawBackCanvas(canvas: HTMLCanvasElement, card: VirtualNfcCard, qrData: string) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const fin = CARD_FINISHES[card.finish];
  const isChrome = card.finish === 'chrome';

  drawEmbossedNoise(ctx, w, h, fin.baseHex, fin.grainHex, false, card.embossIntensity);

  // Inner bezel
  ctx.strokeStyle = 'rgba(229,25,55,0.38)';
  ctx.lineWidth = 3;
  roundRectPath(ctx, 16, 16, w - 32, h - 32, 30);
  ctx.stroke();

  // Concentric orbital & comet trajectories matching the real NOID Base 1 card back
  const cx = card.showQrBack ? w * 0.34 : w * 0.5;
  const cy = h * 0.5;
  const red = '#ff223f';

  ctx.save();
  ctx.strokeStyle = red;
  ctx.shadowColor = 'rgba(229,25,55,0.72)';
  ctx.shadowBlur = 9;
  const orbits = [
    { rx: 52, ry: 40, rot: -0.2, lw: 2, dash: [] },
    { rx: 94, ry: 72, rot: 0.32, lw: 1.8, dash: [] },
    { rx: 140, ry: 100, rot: -0.4, lw: 1.6, dash: [8, 6] },
    { rx: 205, ry: 142, rot: 0.14, lw: 1.5, dash: [] },
    { rx: 270, ry: 185, rot: -0.18, lw: 1.4, dash: [4, 7] },
  ];
  orbits.forEach((o) => {
    ctx.beginPath();
    ctx.setLineDash(o.dash);
    ctx.lineWidth = o.lw;
    ctx.ellipse(cx, cy, o.rx, o.ry, o.rot, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Comet arc
  ctx.setLineDash([]);
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(46, h * 0.24);
  ctx.quadraticCurveTo(w * 0.5, h * 0.06, w - 60, h * 0.11);
  ctx.stroke();

  // Central starburst
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 48);
  glow.addColorStop(0, '#ff8694');
  glow.addColorStop(0.28, red);
  glow.addColorStop(1, 'rgba(229,25,55,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#ff3853';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const len = i % 2 === 0 ? 32 : 18;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6);
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();

  // Top-left Orbit telemetry
  ctx.font = '600 18px "DM Mono", monospace';
  ctx.fillStyle = isChrome ? '#0b0b10' : 'rgba(255,255,255,0.88)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('NOID. ORBIT // FALLBACK QR', 52, 46);

  ctx.font = '500 16px "DM Mono", monospace';
  ctx.fillStyle = '#ff3b49';
  ctx.fillText(card.handle, 52, 78);

  // Bottom left serial & specs
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = isChrome ? 'rgba(10,10,16,0.72)' : 'rgba(255,255,255,0.58)';
  ctx.font = '500 16px "DM Mono", monospace';
  ctx.fillText(`${card.serial}  ·  ${card.chipType}  ·  ${WORKFLOW_META[card.workflowType].short}`, 52, h - 46);

  // Scannable QR frame on right side
  if (card.showQrBack) {
    const box = 248;
    const qx = w - box - 62;
    const qy = (h - box) / 2;
    ctx.save();
    roundRectPath(ctx, qx - 16, qy - 16, box + 32, box + 32, 20);
    ctx.fillStyle = '#f8f9fc';
    ctx.fill();
    ctx.strokeStyle = '#ff1e2d';
    ctx.lineWidth = 4;
    ctx.stroke();
    if (qrData) {
      drawQrMatrix(ctx, qrData, qx, qy, box);
    }
    ctx.restore();

    ctx.font = '600 15px "DM Mono", monospace';
    ctx.fillStyle = isChrome ? '#0b0b10' : 'rgba(255,255,255,0.75)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(card.workflowType === 'wifi' ? 'SCAN TO JOIN WI-FI' : 'SCAN TO TEST PAYLOAD', qx + box / 2, qy + box + 24);
  }
}

function createRoundedCardShape(width: number, height: number, radius: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  s.moveTo(x + radius, y);
  s.lineTo(x + width - radius, y);
  s.quadraticCurveTo(x + width, y, x + width, y + radius);
  s.lineTo(x + width, y + height - radius);
  s.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  s.lineTo(x + radius, y + height);
  s.quadraticCurveTo(x, y + height, x, y + height - radius);
  s.lineTo(x, y + radius);
  s.quadraticCurveTo(x, y, x + radius, y);
  return s;
}

export const NoidVirtualCard3D = forwardRef<NoidVirtualCard3DHandle, NoidVirtualCard3DProps>(
  function NoidVirtualCard3D(
    { card, flipSignal, tapSignal, isTapping = false, className = '', onCardClickTap, onFlipChange },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement>(null);
    const [webglErr, setWebglErr] = useState(false);

    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const canvasRefs = useRef<{
      front: HTMLCanvasElement;
      back: HTMLCanvasElement;
      bump: HTMLCanvasElement;
      frontTex: THREE.CanvasTexture;
      backTex: THREE.CanvasTexture;
      bumpTex: THREE.CanvasTexture;
      logoImg: HTMLImageElement | null;
      bodyMat: THREE.MeshPhysicalMaterial;
      frontMat: THREE.MeshPhysicalMaterial;
      backMat: THREE.MeshPhysicalMaterial;
    } | null>(null);

    const stateRef = useRef({
      dragging: false,
      movedPx: 0,
      lastX: 0,
      lastY: 0,
      rotX: 0.08,
      rotY: -0.22,
      targetRotX: 0.08,
      targetRotY: -0.22,
      isBack: false,
      tapProgress: 2.0, // >1.4 means idle
      ringProgress: 2.0,
      edgeGlow: card.edgeGlow,
      baseEdgeEmissive: CARD_FINISHES[card.finish].edgeEmissive,
      tappingActive: isTapping,
    });

    const cardPropRef = useRef(card);
    cardPropRef.current = card;
    const onCardClickTapRef = useRef(onCardClickTap);
    onCardClickTapRef.current = onCardClickTap;

    useImperativeHandle(ref, () => ({
      exportSnapshot: () => {
        const r = rendererRef.current;
        if (!r) return null;
        try {
          return r.domElement.toDataURL('image/png');
        } catch {
          return null;
        }
      },
    }));

    // Handle external flip trigger
    const lastFlipRef = useRef(flipSignal);
    useEffect(() => {
      if (flipSignal !== lastFlipRef.current) {
        lastFlipRef.current = flipSignal;
        const nextBack = !stateRef.current.isBack;
        stateRef.current.isBack = nextBack;
        stateRef.current.targetRotY += Math.PI;
        onFlipChange?.(nextBack);
      }
    }, [flipSignal, onFlipChange]);

    // Handle external tap physics trigger
    const lastTapRef = useRef(tapSignal);
    useEffect(() => {
      if (tapSignal !== lastTapRef.current) {
        lastTapRef.current = tapSignal;
        stateRef.current.tapProgress = 0;
        stateRef.current.ringProgress = 0;
        // Snap forward facing front for tap feel
        if (stateRef.current.isBack) {
          stateRef.current.isBack = false;
          stateRef.current.targetRotY += Math.PI;
          onFlipChange?.(false);
        }
      }
    }, [tapSignal, onFlipChange]);

    useEffect(() => {
      stateRef.current.tappingActive = isTapping;
    }, [isTapping]);

    // Refresh textures + QR when card config changes
    const redrawAll = useRef(() => {});
    redrawAll.current = () => {
      const refs = canvasRefs.current;
      if (!refs) return;
      const c = cardPropRef.current;
      const fin = CARD_FINISHES[c.finish];

      stateRef.current.edgeGlow = c.edgeGlow;
      stateRef.current.baseEdgeEmissive = fin.edgeEmissive;

      const bumpCtx = refs.bump.getContext('2d');
      if (bumpCtx) {
        drawEmbossedNoise(bumpCtx, refs.bump.width, refs.bump.height, '#505050', '#999999', true, c.embossIntensity);
        refs.bumpTex.needsUpdate = true;
      }

      drawFrontCanvas(refs.front, c, refs.logoImg);
      refs.frontTex.needsUpdate = true;

      const qrData =
        c.workflowType === 'wifi'
          ? buildWifiString(c)
          : buildShareUrl(c);
      drawBackCanvas(refs.back, c, qrData);
      refs.backTex.needsUpdate = true;

      refs.bodyMat.color.setHex(fin.edgeColor);
      refs.bodyMat.emissive.setHex(c.edgeGlow ? fin.edgeEmissive : 0x000000);
      refs.bodyMat.emissiveIntensity = c.edgeGlow ? 0.55 : 0.05;
      refs.frontMat.metalness = fin.metalness;
      refs.frontMat.roughness = fin.roughness;
      refs.frontMat.clearcoat = fin.clearcoat;
      refs.frontMat.bumpScale = 0.018 * c.embossIntensity;
      refs.backMat.metalness = fin.metalness;
      refs.backMat.roughness = fin.roughness;
      refs.backMat.clearcoat = fin.clearcoat;
      refs.backMat.bumpScale = 0.018 * c.embossIntensity;
    };

    // Trigger redraw on visual card or payload changes (QR draws synchronously via QRCode.create)
    useEffect(() => {
      redrawAll.current();
    }, [
      card.finish,
      card.engraving,
      card.editionLabel,
      card.serial,
      card.chipType,
      card.showQrBack,
      card.showSerialFront,
      card.embossIntensity,
      card.edgeGlow,
      card.workflowType,
      card.handle,
      card.ownerName,
      card.label,
      card.vcardPayload,
      card.linkPayload,
      card.wifiPayload,
      card.notePayload,
      card.automationPayload,
      card.filePayload.dropTitle,
      card.filePayload.files.length,
    ]);

    // Setup Three.js scene once
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const width = container.clientWidth || 640;
      const height = container.clientHeight || 420;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglErr(true);
        return;
      }
      rendererRef.current = renderer;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, width / Math.max(1, height), 0.1, 60);
      camera.position.set(0, 0.15, 7.2);

      // Synthetic studio environment reflection map
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x0b0b12);
      const keyPanel = new THREE.Mesh(
        new THREE.PlaneGeometry(16, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
      );
      keyPanel.position.set(4, 7, 6);
      keyPanel.lookAt(0, 0, 0);
      envScene.add(keyPanel);
      const redStrip = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 3),
        new THREE.MeshBasicMaterial({ color: 0xff1e2d, side: THREE.DoubleSide })
      );
      redStrip.position.set(-6, -1, 4);
      redStrip.lookAt(0, 0, 0);
      envScene.add(redStrip);
      const rimPanel = new THREE.Mesh(
        new THREE.PlaneGeometry(10, 10),
        new THREE.MeshBasicMaterial({ color: 0xd0d7ff, side: THREE.DoubleSide })
      );
      rimPanel.position.set(6, -3, -6);
      rimPanel.lookAt(0, 0, 0);
      envScene.add(rimPanel);
      const envTex = pmrem.fromScene(envScene).texture;
      scene.environment = envTex;
      pmrem.dispose();

      // Lighting
      scene.add(new THREE.AmbientLight(0xffffff, 0.48));
      const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
      keyLight.position.set(4, 5, 6);
      scene.add(keyLight);
      const rimCrimson = new THREE.PointLight(0xff1e2d, 5.2, 18);
      rimCrimson.position.set(-3.8, 0.4, 3.2);
      scene.add(rimCrimson);
      const rimCool = new THREE.PointLight(0xdfe6ff, 2.2, 16);
      rimCool.position.set(4.2, -1.6, 2.5);
      scene.add(rimCool);

      // Card geometry (exact ISO/IEC 7810 ID-1 aspect ratio 85.6 × 54mm)
      const cw = 4.28;
      const ch = 2.7;
      const depth = 0.085;
      const shape = createRoundedCardShape(cw, ch, 0.24);
      const bodyGeo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.018,
        bevelSize: 0.018,
        bevelSegments: 4,
      });
      bodyGeo.translate(0, 0, -depth / 2);

      // Planar face geometry normalized to [0..1] UVs
      const faceGeo = new THREE.ShapeGeometry(shape, 28);
      const posAttr = faceGeo.attributes.position as THREE.BufferAttribute;
      const uvs = new Float32Array(posAttr.count * 2);
      for (let i = 0; i < posAttr.count; i++) {
        uvs[i * 2] = (posAttr.getX(i) + cw / 2) / cw;
        uvs[i * 2 + 1] = (posAttr.getY(i) + ch / 2) / ch;
      }
      faceGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

      const frontCanvas = document.createElement('canvas');
      frontCanvas.width = 1024;
      frontCanvas.height = 646;
      const backCanvas = document.createElement('canvas');
      backCanvas.width = 1024;
      backCanvas.height = 646;
      const bumpCanvas = document.createElement('canvas');
      bumpCanvas.width = 512;
      bumpCanvas.height = 323;

      const frontTex = new THREE.CanvasTexture(frontCanvas);
      frontTex.colorSpace = THREE.SRGBColorSpace;
      frontTex.anisotropy = 8;
      const backTex = new THREE.CanvasTexture(backCanvas);
      backTex.colorSpace = THREE.SRGBColorSpace;
      backTex.anisotropy = 8;
      const bumpTex = new THREE.CanvasTexture(bumpCanvas);

      const fin = CARD_FINISHES[cardPropRef.current.finish];
      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: fin.edgeColor,
        emissive: cardPropRef.current.edgeGlow ? fin.edgeEmissive : 0x000000,
        emissiveIntensity: cardPropRef.current.edgeGlow ? 0.55 : 0.05,
        metalness: 0.72,
        roughness: 0.25,
        clearcoat: 0.6,
      });
      const frontMat = new THREE.MeshPhysicalMaterial({
        map: frontTex,
        bumpMap: bumpTex,
        bumpScale: 0.015,
        metalness: fin.metalness,
        roughness: fin.roughness,
        clearcoat: fin.clearcoat,
        clearcoatRoughness: 0.2,
      });
      const backMat = new THREE.MeshPhysicalMaterial({
        map: backTex,
        bumpMap: bumpTex,
        bumpScale: 0.015,
        metalness: fin.metalness,
        roughness: fin.roughness,
        clearcoat: fin.clearcoat,
        clearcoatRoughness: 0.2,
      });

      canvasRefs.current = {
        front: frontCanvas,
        back: backCanvas,
        bump: bumpCanvas,
        frontTex,
        backTex,
        bumpTex,
        logoImg: null,
        bodyMat,
        frontMat,
        backMat,
      };

      // Load real NOID wordmark PNG for crisp metallic foil on front
      const logoImg = new Image();
      logoImg.crossOrigin = 'anonymous';
      logoImg.onload = () => {
        if (canvasRefs.current) {
          canvasRefs.current.logoImg = logoImg;
          redrawAll.current();
        }
      };
      logoImg.src = './assets/noid-logo-tight.png';

      // Initial draw
      redrawAll.current();

      const cardGroup = new THREE.Group();
      scene.add(cardGroup);

      const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
      const frontMesh = new THREE.Mesh(faceGeo, frontMat);
      frontMesh.position.z = depth / 2 + 0.02;
      const backMesh = new THREE.Mesh(faceGeo, backMat);
      backMesh.rotation.y = Math.PI;
      backMesh.position.z = -(depth / 2 + 0.02);
      cardGroup.add(bodyMesh, frontMesh, backMesh);

      // 3D expanding NFC RF shockwave rings mounted to card chip
      const ringGeo = new THREE.RingGeometry(0.42, 0.48, 64);
      const rings: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const rMat = new THREE.MeshBasicMaterial({
          color: i === 3 ? 0xffffff : 0xff1e2d,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(ringGeo, rMat);
        ring.position.set(-1.35, 0.4, 0.09);
        cardGroup.add(ring);
        rings.push(ring);
      }

      // Orbit platform pedestal rings below card
      const pRingGeo = new THREE.TorusGeometry(2.65, 0.012, 8, 96);
      const pRingMat = new THREE.MeshBasicMaterial({ color: 0xff1e2d, transparent: true, opacity: 0.28 });
      const pRing = new THREE.Mesh(pRingGeo, pRingMat);
      pRing.rotation.x = Math.PI / 2;
      pRing.position.y = -1.78;
      scene.add(pRing);

      const pRing2Geo = new THREE.TorusGeometry(3.2, 0.008, 8, 96);
      const pRing2Mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12 });
      const pRing2 = new THREE.Mesh(pRing2Geo, pRing2Mat);
      pRing2.rotation.x = Math.PI / 2;
      pRing2.position.y = -1.82;
      scene.add(pRing2);

      // Pointer drag & click-to-tap interactions
      const el = renderer.domElement;
      const onDown = (e: PointerEvent) => {
        stateRef.current.dragging = true;
        stateRef.current.movedPx = 0;
        stateRef.current.lastX = e.clientX;
        stateRef.current.lastY = e.clientY;
      };
      const onMove = (e: PointerEvent) => {
        if (!stateRef.current.dragging) return;
        const dx = e.clientX - stateRef.current.lastX;
        const dy = e.clientY - stateRef.current.lastY;
        stateRef.current.movedPx += Math.hypot(dx, dy);
        stateRef.current.lastX = e.clientX;
        stateRef.current.lastY = e.clientY;
        stateRef.current.targetRotY += dx * 0.009;
        stateRef.current.targetRotX = THREE.MathUtils.clamp(
          stateRef.current.targetRotX + dy * 0.007,
          -0.75,
          0.75
        );
      };
      const onUp = () => {
        if (stateRef.current.dragging && stateRef.current.movedPx < 6) {
          onCardClickTapRef.current?.();
        }
        stateRef.current.dragging = false;
      };
      const onDblClick = () => {
        const nextBack = !stateRef.current.isBack;
        stateRef.current.isBack = nextBack;
        stateRef.current.targetRotY += Math.PI;
        onFlipChange?.(nextBack);
      };

      el.addEventListener('pointerdown', onDown);
      el.addEventListener('dblclick', onDblClick);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);

      const onResize = () => {
        const w = container.clientWidth || 640;
        const h = container.clientHeight || 420;
        const aspect = Math.max(0.55, w / Math.max(1, h));
        camera.aspect = aspect;
        camera.position.z = aspect < 1.25 ? 7.1 * (1.28 / aspect) : 7.0;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      onResize();
      const ro = new ResizeObserver(onResize);
      ro.observe(container);

      let raf = 0;
      const clock = new THREE.Clock();

      const animate = () => {
        raf = requestAnimationFrame(animate);
        const dt = Math.min(clock.getDelta(), 0.05);
        const t = clock.elapsedTime;
        const s = stateRef.current;

        if (!s.dragging) {
          s.targetRotY += Math.sin(t * 0.55) * 0.00075;
        }
        s.rotY += (s.targetRotY - s.rotY) * 0.09;
        s.rotX += (s.targetRotX - s.rotX) * 0.09;

        // Physical NFC Tap lunge + tilt impulse
        let tapZ = 0;
        let tapY = 0;
        let tapTilt = 0;
        if (s.tapProgress < 1.0) {
          s.tapProgress = Math.min(1.0, s.tapProgress + dt * 1.45);
          const p = s.tapProgress;
          const lunge = Math.sin(p * Math.PI);
          tapZ = lunge * 1.25;
          tapY = Math.sin(p * Math.PI) * 0.18;
          tapTilt = -lunge * 0.28;
          bodyMat.emissive.setHex(0xff1e2d);
          bodyMat.emissiveIntensity = 0.55 + lunge * 2.2;
          pRingMat.opacity = 0.28 + lunge * 0.55;
        } else {
          bodyMat.emissive.setHex(s.edgeGlow ? s.baseEdgeEmissive : 0x000000);
          bodyMat.emissiveIntensity = s.edgeGlow ? 0.55 + Math.sin(t * 2.2) * 0.12 : 0.05;
          pRingMat.opacity = 0.24 + (s.tappingActive ? 0.25 : 0);
        }

        cardGroup.rotation.y = s.rotY;
        cardGroup.rotation.x = s.rotX + tapTilt + Math.sin(t * 1.05) * 0.025;
        cardGroup.position.y = Math.sin(t * 1.35) * 0.08 + tapY;
        cardGroup.position.z = tapZ;

        pRing.rotation.z = t * 0.22;
        pRing2.rotation.z = -t * 0.14;

        // Subtle orbiting crimson specular light
        rimCrimson.position.x = -3.6 + Math.sin(t * 0.85) * 1.3;
        rimCrimson.position.y = Math.cos(t * 0.7) * 1.1;

        // RF Shockwave rings
        if (s.ringProgress < 1.65) {
          s.ringProgress += dt * 1.05;
          rings.forEach((ring, idx) => {
            const p = Math.max(0, s.ringProgress - idx * 0.16);
            const mat = ring.material as THREE.MeshBasicMaterial;
            if (p > 0 && p < 1) {
              const sc = 1 + p * 8.2;
              ring.scale.set(sc, sc, 1);
              ring.position.z = 0.1 + p * 0.75;
              mat.opacity = (1 - p) * (idx === 3 ? 0.5 : 0.85);
            } else {
              mat.opacity = 0;
            }
          });
        }

        renderer.render(scene, camera);
      };
      animate();

      return () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        el.removeEventListener('pointerdown', onDown);
        el.removeEventListener('dblclick', onDblClick);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        renderer.dispose();
        envTex.dispose();
        bodyGeo.dispose();
        faceGeo.dispose();
        ringGeo.dispose();
        pRingGeo.dispose();
        pRing2Geo.dispose();
        bodyMat.dispose();
        frontMat.dispose();
        backMat.dispose();
        frontTex.dispose();
        backTex.dispose();
        bumpTex.dispose();
        pRingMat.dispose();
        pRing2Mat.dispose();
        if (container.contains(el)) container.removeChild(el);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    if (webglErr) {
      return (
        <div className={`flex items-center justify-center rounded-2xl border border-white/10 bg-black/70 overflow-hidden ${className}`}>
          <img src="./images/noid-orbit-base1-real.jpg" alt="NOID Orbit Base 1 Card" className="h-full w-full object-cover" />
        </div>
      );
    }

    return (
      <div
        ref={mountRef}
        className={`h-full w-full cursor-grab active:cursor-grabbing select-none touch-none ${className}`}
        aria-label="Interactive 3D NOID Virtual NFC Card — drag to rotate, click to tap"
      />
    );
  }
);

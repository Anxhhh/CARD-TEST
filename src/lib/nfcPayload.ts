import type { NdefRecordInfo, VirtualNfcCard } from '../types/nfc';

const encoder = new TextEncoder();

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildVCardString(card: VirtualNfcCard): string {
  const v = card.vcardPayload;
  const parts = v.fullName.trim().split(/\s+/);
  const first = parts[0] || '';
  const last = parts.slice(1).join(' ');
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${last};${first};;;`,
    `FN:${v.fullName || card.ownerName}`,
    v.company ? `ORG:${v.company}` : '',
    v.role ? `TITLE:${v.role}` : '',
    v.phone ? `TEL;TYPE=CELL,VOICE:${v.phone}` : '',
    v.email ? `EMAIL;TYPE=INTERNET:${v.email}` : '',
    v.website ? `URL:${v.website}` : '',
    v.location ? `ADR;TYPE=WORK:;;${v.location};;;;` : '',
    v.note ? `NOTE:${v.note.replace(/\n/g, '\\n')}` : '',
    'END:VCARD',
  ].filter(Boolean);
  return lines.join('\r\n');
}

export function buildWifiString(card: VirtualNfcCard): string {
  const w = card.wifiPayload;
  const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
  return `WIFI:T:${w.encryption};S:${esc(w.ssid)};P:${w.encryption === 'nopass' ? '' : esc(w.password)};H:${w.hidden ? 'true' : 'false'};;`;
}

export function buildShareUrl(card: VirtualNfcCard): string {
  const origin = typeof window !== 'undefined' ? window.location.origin + window.location.pathname : 'https://orbit.wearenoid.com/';
  const compact = {
    s: card.serial,
    l: card.label,
    o: card.ownerName,
    h: card.handle,
    f: card.finish,
    t: card.workflowType,
    d:
      card.workflowType === 'vcard'
        ? card.vcardPayload
        : card.workflowType === 'link'
          ? card.linkPayload
          : card.workflowType === 'wifi'
            ? card.wifiPayload
            : card.workflowType === 'note'
              ? card.notePayload
              : card.workflowType === 'workflow'
                ? { workflowName: card.automationPayload.workflowName, steps: card.automationPayload.steps.map((st) => ({ k: st.kind, t: st.title, v: st.value, e: st.enabled })) }
                : {
                    dropTitle: card.filePayload.dropTitle,
                    message: card.filePayload.message,
                    files: card.filePayload.files.map((f) => ({ name: f.name, size: f.size, type: f.type, sha256: f.sha256 })),
                  },
  };
  const json = JSON.stringify(compact);
  const bytes = encoder.encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${origin}#tap=${b64}`;
}

export function decodeSharedTapHash(): Record<string, unknown> | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  const match = hash.match(/#tap=([A-Za-z0-9\-_]+)/);
  if (!match) return null;
  try {
    const b64 = match[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function toHexPreview(str: string, maxBytes = 48): string {
  const bytes = encoder.encode(str).slice(0, maxBytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
}

export function getNdefRecordInfo(card: VirtualNfcCard): NdefRecordInfo {
  const mirrorSuffix = card.secureMirror ? `?uid=04A2${card.serial.slice(-4)}&ctr=0002A9&cmac=8F1E` : '';

  if (card.workflowType === 'link') {
    const url = (card.linkPayload.primaryUrl || 'https://orbit.wearenoid.com') + mirrorSuffix;
    const stripped = url.replace(/^https:\/\//, '');
    const payloadBytes = 1 + encoder.encode(stripped).length;
    const headerBytes = 4;
    return {
      tnf: '0x01 (NFC Forum Well-Known)',
      recordType: 'U (URI)',
      mimeOrPrefix: '0x04 (https://)',
      contentPreview: url,
      headerBytes,
      payloadBytes,
      totalBytes: headerBytes + payloadBytes,
      hexPreview: 'D1 01 ' + payloadBytes.toString(16).padStart(2, '0').toUpperCase() + ' 55 04 ' + toHexPreview(stripped, 36),
    };
  }

  if (card.workflowType === 'vcard') {
    const vcf = buildVCardString(card);
    const mime = 'text/vcard';
    const payloadBytes = encoder.encode(vcf).length;
    const headerBytes = 3 + mime.length;
    return {
      tnf: '0x02 (MIME Media-Type)',
      recordType: mime,
      mimeOrPrefix: mime,
      contentPreview: vcf,
      headerBytes,
      payloadBytes,
      totalBytes: headerBytes + payloadBytes,
      hexPreview: 'D2 0A ' + payloadBytes.toString(16).padStart(2, '0').toUpperCase() + ' ' + toHexPreview(mime, 12) + ' ' + toHexPreview(vcf, 24),
    };
  }

  if (card.workflowType === 'wifi') {
    const wifi = buildWifiString(card);
    const payloadBytes = encoder.encode(wifi).length;
    const headerBytes = 4 + 23;
    return {
      tnf: '0x02 (MIME Media-Type)',
      recordType: 'application/vnd.wfa.wsc',
      mimeOrPrefix: 'Wi-Fi Simple Config (QR + NDEF)',
      contentPreview: wifi,
      headerBytes,
      payloadBytes,
      totalBytes: headerBytes + payloadBytes,
      hexPreview: 'D2 17 ' + payloadBytes.toString(16).padStart(2, '0').toUpperCase() + ' ' + toHexPreview(wifi, 36),
    };
  }

  if (card.workflowType === 'note') {
    const text = `${card.notePayload.title}\n\n${card.notePayload.body}`;
    const payloadBytes = 3 + encoder.encode(text).length;
    const headerBytes = 4;
    return {
      tnf: '0x01 (NFC Forum Well-Known)',
      recordType: 'T (UTF-8 Text)',
      mimeOrPrefix: 'lang: en',
      contentPreview: text,
      headerBytes,
      payloadBytes,
      totalBytes: headerBytes + payloadBytes,
      hexPreview: 'D1 01 ' + Math.min(payloadBytes, 255).toString(16).padStart(2, '0').toUpperCase() + ' 54 02 65 6E ' + toHexPreview(text, 30),
    };
  }

  if (card.workflowType === 'file') {
    const fileUrl = `https://orbit.wearenoid.com/drop/${card.serial.toLowerCase()}${mirrorSuffix}`;
    const stripped = fileUrl.replace(/^https:\/\//, '');
    const payloadBytes = 1 + encoder.encode(stripped).length;
    const headerBytes = 4;
    return {
      tnf: '0x01 (URI Pointer -> Cloud Drop)',
      recordType: 'U (URI + Manifest)',
      mimeOrPrefix: `Pointer for ${card.filePayload.files.length} file(s)`,
      contentPreview: `${fileUrl}\nFiles: ${card.filePayload.files.map((f) => `${f.name} (${formatBytes(f.size)})`).join(', ') || 'None'}`,
      headerBytes,
      payloadBytes,
      totalBytes: headerBytes + payloadBytes,
      hexPreview: 'D1 01 ' + payloadBytes.toString(16).padStart(2, '0').toUpperCase() + ' 55 04 ' + toHexPreview(stripped, 34),
    };
  }

  // workflow automation
  const url = `https://orbit.wearenoid.com/run/${card.serial.toLowerCase()}${mirrorSuffix}`;
  const stripped = url.replace(/^https:\/\//, '');
  const payloadBytes = 1 + encoder.encode(stripped).length;
  const headerBytes = 4;
  return {
    tnf: '0x01 (URI Trigger -> Orbit Runner)',
    recordType: 'U (Workflow Trigger)',
    mimeOrPrefix: `${card.automationPayload.steps.filter((s) => s.enabled).length} active step(s)`,
    contentPreview: `${url}\nWorkflow: ${card.automationPayload.workflowName}`,
    headerBytes,
    payloadBytes,
    totalBytes: headerBytes + payloadBytes,
    hexPreview: 'D1 01 ' + payloadBytes.toString(16).padStart(2, '0').toUpperCase() + ' 55 04 ' + toHexPreview(stripped, 34),
  };
}

export async function sha256Short(input: ArrayBuffer | string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return 'A1F4·9C2E';
  }
  const buf = typeof input === 'string' ? encoder.encode(input) : input;
  const hash = await crypto.subtle.digest('SHA-256', buf);
  const hex = Array.from(new Uint8Array(hash))
    .slice(0, 6)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('');
  return `${hex.slice(0, 4)}·${hex.slice(4, 8)}·${hex.slice(8, 12)}`;
}

export function triggerDownload(filename: string, content: string | Blob, mime = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

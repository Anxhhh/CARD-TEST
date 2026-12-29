export type CardFinishId = 'obsidian' | 'crimson' | 'titanium' | 'chrome';

export type WorkflowType = 'file' | 'vcard' | 'link' | 'workflow' | 'wifi' | 'note';

export type TriggerMode = 'instant' | 'confirm' | 'sequence';

export type AppTab = 'tap-lab' | 'workflows' | 'nfc-bridge' | 'studio' | 'logs';

export interface CardFinishSpec {
  id: CardFinishId;
  name: string;
  tag: string;
  baseHex: string;
  grainHex: string;
  edgeColor: number;
  edgeEmissive: number;
  accentHex: string;
  textColor: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  swatch: string;
  description: string;
}

export interface AttachedFileItem {
  id: string;
  name: string;
  size: number;
  type: string;
  sha256: string;
  dataUrl?: string; // Stored for small files (images/text/etc.) or session blob URL
  objectUrl?: string;
  addedAt: string;
  isDemo?: boolean;
}

export interface VCardPayload {
  fullName: string;
  role: string;
  company: string;
  phone: string;
  email: string;
  website: string;
  location: string;
  instagram: string;
  note: string;
}

export interface LinkItem {
  id: string;
  label: string;
  url: string;
  category: 'portfolio' | 'social' | 'drop' | 'audio' | 'booking' | 'other';
}

export interface LinkPayload {
  primaryUrl: string;
  autoOpen: boolean;
  headline: string;
  links: LinkItem[];
}

export interface WorkflowStep {
  id: string;
  kind: 'log' | 'clipboard' | 'webhook' | 'download_brief' | 'open_url' | 'sound_alert';
  title: string;
  value: string;
  enabled: boolean;
}

export interface AutomationPayload {
  workflowName: string;
  webhookUrl: string;
  dryRun: boolean;
  steps: WorkflowStep[];
}

export interface WifiPayload {
  ssid: string;
  password: string;
  encryption: 'WPA' | 'WEP' | 'nopass';
  hidden: boolean;
}

export interface NotePayload {
  title: string;
  body: string;
  copyOnTap: boolean;
  downloadFormat: 'txt' | 'md';
}

export interface VirtualNfcCard {
  id: string;
  label: string;
  ownerName: string;
  handle: string;
  engraving: string;
  editionLabel: string;
  serial: string;
  finish: CardFinishId;
  showQrBack: boolean;
  showSerialFront: boolean;
  embossIntensity: number; // 0..1
  edgeGlow: boolean;
  workflowType: WorkflowType;
  triggerMode: TriggerMode;
  chipType: 'NTAG213' | 'NTAG215' | 'NTAG216' | 'NTAG424';
  secureMirror: boolean;
  filePayload: {
    dropTitle: string;
    message: string;
    files: AttachedFileItem[];
  };
  vcardPayload: VCardPayload;
  linkPayload: LinkPayload;
  automationPayload: AutomationPayload;
  wifiPayload: WifiPayload;
  notePayload: NotePayload;
  totalTaps: number;
  lastTappedAt?: string;
}

export interface TapLogEntry {
  id: string;
  timestamp: string;
  cardId: string;
  cardLabel: string;
  serial: string;
  workflowType: WorkflowType;
  source: '3D-TAP' | 'WEB-NFC' | 'QR-SCAN' | 'KEYBOARD' | 'SHARED-URL';
  status: 'OK' | 'DRY-RUN' | 'PARTIAL' | 'ERROR';
  payloadBytes: number;
  latencyMs: number;
  summary: string;
  details: string[];
}

export interface NdefRecordInfo {
  tnf: string;
  recordType: string;
  mimeOrPrefix: string;
  contentPreview: string;
  headerBytes: number;
  payloadBytes: number;
  totalBytes: number;
  hexPreview: string;
}

export interface ChipSpec {
  id: 'NTAG213' | 'NTAG215' | 'NTAG216' | 'NTAG424';
  name: string;
  usableBytes: number;
  feature: string;
  priceTier: string;
}

export interface ReceiverExecutionState {
  active: boolean;
  phase: 'idle' | 'approaching' | 'handshake' | 'transferring' | 'executed';
  progress: number; // 0..100
  source: TapLogEntry['source'];
  stepStatuses: Array<{ title: string; status: 'pending' | 'running' | 'done' | 'skipped' | 'error'; detail?: string }>;
  executedAt?: string;
  latencyMs?: number;
  actionFeedback?: string;
  errorMsg?: string;
}

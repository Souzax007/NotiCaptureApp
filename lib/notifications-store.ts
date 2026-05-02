import AsyncStorage from '@react-native-async-storage/async-storage';

export type NotificationItem = {
  id: string;
  app: string;
  title: string;
  body: string;
  time: string;
  rawPayload: string;
};

export type HeadlessDebugEvent = {
  id: string;
  time: string;
  type: 'received' | 'stored' | 'error';
  message: string;
};

type RawNotificationPayload = {
  app?: string;
  title?: string;
  titleBig?: string;
  text?: string;
  bigText?: string;
  subText?: string;
  summaryText?: string;
  extraInfoText?: string;
  groupedMessages?: Array<{
    title?: string;
    text?: string;
  }>;
  time?: string;
};

const STORAGE_KEY = 'noticapture:notifications';
const HEADLESS_DEBUG_KEY = 'noticapture:headless-debug-events';
const MAX_ITEMS = 200;
const MAX_DEBUG_EVENTS = 80;

function nextId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function buildNotificationBody(raw: RawNotificationPayload): string {
  const candidates = [
    normalizeText(raw.bigText),
    normalizeText(raw.text),
    normalizeText(raw.subText),
    normalizeText(raw.summaryText),
    normalizeText(raw.extraInfoText),
  ];

  if (Array.isArray(raw.groupedMessages)) {
    for (const message of raw.groupedMessages) {
      const msgTitle = normalizeText(message?.title);
      const msgText = normalizeText(message?.text);
      const line = [msgTitle, msgText].filter(Boolean).join(': ');
      if (line) candidates.push(line);
    }
  }

  const unique = Array.from(new Set(candidates.filter(Boolean)));
  if (unique.length === 0) return '(No body)';

  return unique.join('\n');
}

function toNotificationItem(raw: RawNotificationPayload): NotificationItem {
  const now = new Date().toISOString();
  const body = buildNotificationBody(raw);
  const rawPayload = JSON.stringify(raw);

  return {
    id: nextId(),
    app: raw.app || 'Unknown app',
    title: raw.titleBig || raw.title || '(No title)',
    body,
    time: raw.time || now,
    rawPayload,
  };
}

async function appendHeadlessDebugEvent(type: HeadlessDebugEvent['type'], message: string): Promise<void> {
  try {
    const current = await getHeadlessDebugEvents();
    const next: HeadlessDebugEvent = {
      id: nextId(),
      time: new Date().toISOString(),
      type,
      message,
    };
    const merged = [next, ...current].slice(0, MAX_DEBUG_EVENTS);
    await AsyncStorage.setItem(HEADLESS_DEBUG_KEY, JSON.stringify(merged));
  } catch {
    // Keep headless task resilient.
  }
}

export async function getStoredNotifications(): Promise<NotificationItem[]> {
  try {
    const value = await AsyncStorage.getItem(STORAGE_KEY);
    if (!value) return [];

    const parsed = JSON.parse(value) as NotificationItem[];
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export async function clearStoredNotifications(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}

export async function getHeadlessDebugEvents(): Promise<HeadlessDebugEvent[]> {
  try {
    const value = await AsyncStorage.getItem(HEADLESS_DEBUG_KEY);
    if (!value) return [];

    const parsed = JSON.parse(value) as HeadlessDebugEvent[];
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export async function clearHeadlessDebugEvents(): Promise<void> {
  await AsyncStorage.removeItem(HEADLESS_DEBUG_KEY);
}

export async function saveNotificationFromHeadlessPayload(notification: unknown): Promise<void> {
  if (!notification) return;

  try {
    await appendHeadlessDebugEvent('received', `Payload recebido do listener (${typeof notification})`);

    const parsedRaw =
      typeof notification === 'string'
        ? (JSON.parse(notification) as RawNotificationPayload)
        : (notification as RawNotificationPayload);

    const nextItem = toNotificationItem(parsedRaw);
    const current = await getStoredNotifications();
    const merged = [nextItem, ...current].slice(0, MAX_ITEMS);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    await appendHeadlessDebugEvent('stored', `Notificacao salva: ${nextItem.app} | ${nextItem.title}`);
  } catch {
    await appendHeadlessDebugEvent('error', 'Falha ao processar payload da notificacao');
    // Ignore malformed notifications so the headless task never crashes.
  }
}

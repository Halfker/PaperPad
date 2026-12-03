import {
  AppearanceSettings,
  DEFAULT_APPEARANCE,
  DEFAULT_NOTE_DOCUMENT,
  NoteDocument,
  NoteSnapshot,
} from './types';

export const STORAGE_KEYS = {
  NOTE: 'paperpad_document',
  APPEARANCE: 'paperpad_appearance',
  SNAPSHOTS: 'paperpad_snapshots',
} as const;

export const MAX_SNAPSHOTS = 30;
export const AUTO_SNAPSHOT_INTERVAL_MS = 3 * 60 * 1000; // 3 minutes
export const LARGE_DELETE_THRESHOLD_CHARS = 200;

export interface StorageBackend {
  get(keys: string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  onChanged?(callback: (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>) => void): () => void;
}

export function createBrowserStorageBackend(): StorageBackend {
  if (typeof browser !== 'undefined' && browser?.storage?.local) {
    return {
      get: (keys) => browser.storage.local.get(keys),
      set: (items) => browser.storage.local.set(items),
      onChanged: (callback) => {
        const listener = (
          changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
          areaName: string
        ) => {
          if (areaName === 'local') {
            callback(changes);
          }
        };
        browser.storage.onChanged.addListener(listener);
        return () => browser.storage.onChanged.removeListener(listener);
      },
    };
  }

  // Fallback for local browser preview / non-extension contexts
  return {
    async get(keys) {
      const result: Record<string, unknown> = {};
      for (const key of keys) {
        const raw = globalThis.localStorage?.getItem(key);
        if (raw !== null && raw !== undefined) {
          try {
            result[key] = JSON.parse(raw);
          } catch {
            result[key] = raw;
          }
        }
      }
      return result;
    },
    async set(items) {
      for (const [key, value] of Object.entries(items)) {
        globalThis.localStorage?.setItem(key, JSON.stringify(value));
      }
    },
  };
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function createSnapshotRecord(html: string, label: string, now = Date.now()): NoteSnapshot {
  const plain = stripHtmlToText(html);
  const previewText = plain.slice(0, 120).replace(/\s+/g, ' ').trim() || '(Empty note)';
  return {
    id: `snap_${now}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: now,
    label,
    html,
    previewText,
    wordCount: countWords(plain),
  };
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function sanitizeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

function formatLinkParagraph(prefix: string, url: string, text?: string): string {
  const safeUrl = sanitizeUrl(url);
  const label = escapeHtml(text?.trim() || url);
  return safeUrl
    ? `<p>${prefix} <a href="${escapeHtml(safeUrl)}">${label}</a></p>`
    : `<p>${prefix} ${label}</p>`;
}

export function formatCapturedSnippetHtml(params: {
  selectionText?: string;
  linkUrl?: string;
  linkText?: string;
  pageUrl?: string;
  pageTitle?: string;
}): string {
  const { selectionText, linkUrl, linkText, pageUrl, pageTitle } = params;
  const parts: string[] = [];

  if (selectionText && selectionText.trim()) {
    const cleanSelection = escapeHtml(selectionText.trim()).replace(/\n/g, '<br>');
    parts.push(`<blockquote><p>${cleanSelection}</p></blockquote>`);
    const safePageUrl = sanitizeUrl(pageUrl);
    if (safePageUrl) {
      const label = escapeHtml(pageTitle?.trim() || safePageUrl);
      parts.push(`<p>Source: <a href="${escapeHtml(safePageUrl)}">${label}</a></p>`);
    } else if (pageTitle?.trim()) {
      parts.push(`<p>Source: ${escapeHtml(pageTitle.trim())}</p>`);
    }
  } else if (linkUrl) {
    parts.push(formatLinkParagraph('🔗', linkUrl, linkText));
  } else if (pageUrl) {
    parts.push(formatLinkParagraph('📌', pageUrl, pageTitle));
  }

  return parts.join('');
}

export class NoteStore {
  private backend: StorageBackend;
  private currentDoc: NoteDocument = { ...DEFAULT_NOTE_DOCUMENT };
  private lastKnownPlainLength = 0;

  constructor(backend: StorageBackend = createBrowserStorageBackend()) {
    this.backend = backend;
  }

  async loadNote(): Promise<NoteDocument> {
    const data = await this.backend.get([STORAGE_KEYS.NOTE]);
    const stored = data[STORAGE_KEYS.NOTE] as Partial<NoteDocument> | undefined;
    if (stored && typeof stored.html === 'string') {
      this.currentDoc = {
        html: stored.html,
        updatedAt: typeof stored.updatedAt === 'number' ? stored.updatedAt : Date.now(),
        revision: typeof stored.revision === 'number' ? stored.revision : 0,
        version: typeof stored.version === 'number' ? stored.version : 1,
      };
    } else {
      this.currentDoc = { ...DEFAULT_NOTE_DOCUMENT };
    }
    this.lastKnownPlainLength = stripHtmlToText(this.currentDoc.html).length;
    return this.currentDoc;
  }

  async saveNote(html: string, now = Date.now()): Promise<NoteDocument> {
    const previousHtml = this.currentDoc.html;
    const newPlainLength = stripHtmlToText(html).length;

    // Accidental large deletion protection: snapshot previous state before overwriting
    if (
      previousHtml &&
      this.lastKnownPlainLength - newPlainLength >= LARGE_DELETE_THRESHOLD_CHARS
    ) {
      await this.addSnapshot(previousHtml, 'Before large delete', now);
    }

    const nextDoc: NoteDocument = {
      html,
      updatedAt: now,
      revision: this.currentDoc.revision + 1,
      version: 1,
    };

    this.currentDoc = nextDoc;
    this.lastKnownPlainLength = newPlainLength;
    await this.backend.set({ [STORAGE_KEYS.NOTE]: nextDoc });

    // Opportunistic periodic auto-snapshot
    await this.maybeAutoSnapshot(html, now);

    return nextDoc;
  }

  async appendHtml(snippetHtml: string, now = Date.now()): Promise<NoteDocument> {
    if (!snippetHtml.trim()) {
      return this.loadNote();
    }
    const existing = await this.loadNote();
    const combinedHtml = existing.html.trim()
      ? `${existing.html}<hr>${snippetHtml}<p></p>`
      : `${snippetHtml}<p></p>`;
    return this.saveNote(combinedHtml, now);
  }

  async loadAppearance(): Promise<AppearanceSettings> {
    const data = await this.backend.get([STORAGE_KEYS.APPEARANCE]);
    const stored = data[STORAGE_KEYS.APPEARANCE] as Partial<AppearanceSettings> | undefined;
    return {
      ...DEFAULT_APPEARANCE,
      ...(stored ?? {}),
    };
  }

  async saveAppearance(settings: AppearanceSettings): Promise<void> {
    await this.backend.set({ [STORAGE_KEYS.APPEARANCE]: settings });
  }

  async loadSnapshots(): Promise<NoteSnapshot[]> {
    const data = await this.backend.get([STORAGE_KEYS.SNAPSHOTS]);
    const list = data[STORAGE_KEYS.SNAPSHOTS];
    return Array.isArray(list) ? (list as NoteSnapshot[]) : [];
  }

  async addSnapshot(html: string, label = 'Manual snapshot', now = Date.now()): Promise<NoteSnapshot | null> {
    const plain = stripHtmlToText(html);
    if (!plain) return null;

    const snapshots = await this.loadSnapshots();
    // Deduplicate against most recent snapshot
    if (snapshots.length > 0 && snapshots[0].html === html) {
      return null;
    }

    const record = createSnapshotRecord(html, label, now);
    const updated = [record, ...snapshots].slice(0, MAX_SNAPSHOTS);
    await this.backend.set({ [STORAGE_KEYS.SNAPSHOTS]: updated });
    return record;
  }

  async maybeAutoSnapshot(html: string, now = Date.now()): Promise<NoteSnapshot | null> {
    const plain = stripHtmlToText(html);
    if (!plain) return null;

    const snapshots = await this.loadSnapshots();
    if (snapshots.length > 0) {
      const latest = snapshots[0];
      if (latest.html === html) return null;
      if (now - latest.createdAt < AUTO_SNAPSHOT_INTERVAL_MS) return null;
    }

    return this.addSnapshot(html, 'Auto snapshot', now);
  }

  async deleteSnapshot(id: string): Promise<NoteSnapshot[]> {
    const snapshots = await this.loadSnapshots();
    const filtered = snapshots.filter((s) => s.id !== id);
    await this.backend.set({ [STORAGE_KEYS.SNAPSHOTS]: filtered });
    return filtered;
  }

  async restoreSnapshot(id: string, now = Date.now()): Promise<NoteDocument | null> {
    const snapshots = await this.loadSnapshots();
    const target = snapshots.find((s) => s.id === id);
    if (!target) return null;

    // Save current note first so restore is never destructive
    const current = await this.loadNote();
    if (stripHtmlToText(current.html) && current.html !== target.html) {
      await this.addSnapshot(current.html, 'Before restore', now);
    }

    const nextDoc: NoteDocument = {
      html: target.html,
      updatedAt: now,
      revision: current.revision + 1,
      version: 1,
    };
    this.currentDoc = nextDoc;
    this.lastKnownPlainLength = stripHtmlToText(target.html).length;
    await this.backend.set({ [STORAGE_KEYS.NOTE]: nextDoc });
    return nextDoc;
  }

  subscribeExternalChanges(callbacks: {
    onNoteChanged?: (doc: NoteDocument) => void;
    onAppearanceChanged?: (settings: AppearanceSettings) => void;
  }): () => void {
    if (!this.backend.onChanged) return () => {};

    return this.backend.onChanged((changes) => {
      const noteChange = changes[STORAGE_KEYS.NOTE];
      if (noteChange?.newValue && callbacks.onNoteChanged) {
        const next = noteChange.newValue as NoteDocument;
        if (next.revision !== this.currentDoc.revision) {
          this.currentDoc = next;
          this.lastKnownPlainLength = stripHtmlToText(next.html).length;
          callbacks.onNoteChanged(next);
        }
      }

      const appChange = changes[STORAGE_KEYS.APPEARANCE];
      if (appChange?.newValue && callbacks.onAppearanceChanged) {
        callbacks.onAppearanceChanged({
          ...DEFAULT_APPEARANCE,
          ...(appChange.newValue as Partial<AppearanceSettings>),
        });
      }
    });
  }
}

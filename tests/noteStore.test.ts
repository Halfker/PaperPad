import { describe, expect, it } from 'vitest';
import {
  AUTO_SNAPSHOT_INTERVAL_MS,
  formatCapturedSnippetHtml,
  MAX_SNAPSHOTS,
  NoteStore,
  StorageBackend,
} from '../src/storage/noteStore';
import { DEFAULT_APPEARANCE } from '../src/storage/types';

function createMemoryBackend(): StorageBackend & {
  emitChange: (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>) => void;
} {
  const data: Record<string, unknown> = {};
  const listeners = new Set<
    (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>) => void
  >();

  return {
    async get(keys) {
      const out: Record<string, unknown> = {};
      for (const k of keys) {
        if (k in data) out[k] = structuredClone(data[k]);
      }
      return out;
    },
    async set(items) {
      for (const [k, v] of Object.entries(items)) {
        data[k] = structuredClone(v);
      }
    },
    onChanged(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    emitChange(changes) {
      for (const cb of listeners) cb(changes);
    },
  };
}

describe('NoteStore', () => {
  it('saves and reloads note content and appearance across restarts', async () => {
    const backend = createMemoryBackend();
    const store1 = new NoteStore(backend);

    await store1.saveNote('<p>Hello <strong>Firefox</strong></p>', 1000);
    await store1.saveAppearance({
      ...DEFAULT_APPEARANCE,
      backgroundPreset: 'obsidian-dark',
      linedPaper: false,
      fontSize: 18,
    });

    // Simulate closing and reopening browser with a fresh NoteStore instance
    const store2 = new NoteStore(backend);
    const loadedDoc = await store2.loadNote();
    const loadedAppearance = await store2.loadAppearance();

    expect(loadedDoc.html).toBe('<p>Hello <strong>Firefox</strong></p>');
    expect(loadedDoc.revision).toBe(1);
    expect(loadedAppearance.backgroundPreset).toBe('obsidian-dark');
    expect(loadedAppearance.linedPaper).toBe(false);
    expect(loadedAppearance.fontSize).toBe(18);
  });

  it('deduplicates snapshots and enforces MAX_SNAPSHOTS cap', async () => {
    const backend = createMemoryBackend();
    const store = new NoteStore(backend);

    const first = await store.addSnapshot('<p>Same content</p>', 'Manual', 1000);
    const dup = await store.addSnapshot('<p>Same content</p>', 'Manual', 2000);
    expect(first).not.toBeNull();
    expect(dup).toBeNull();

    for (let i = 0; i < MAX_SNAPSHOTS + 5; i++) {
      await store.addSnapshot(`<p>Version ${i}</p>`, 'Manual', 3000 + i * 1000);
    }

    const snapshots = await store.loadSnapshots();
    expect(snapshots.length).toBe(MAX_SNAPSHOTS);
    expect(snapshots[0].html).toBe(`<p>Version ${MAX_SNAPSHOTS + 4}</p>`);
  });

  it('auto-snapshots before an accidental large deletion and restores safely', async () => {
    const backend = createMemoryBackend();
    const store = new NoteStore(backend);

    // Initial save triggers first auto-snapshot
    await store.saveNote('<p>Initial short note</p>', 1000);

    // User writes lots of new content before the next periodic auto-snapshot window
    const longText = `<p>${'Important research notes '.repeat(25)}</p>`;
    await store.saveNote(longText, 1500);

    // Delete almost everything accidentally
    await store.saveNote('<p>oops</p>', 2000);

    const snapshots = await store.loadSnapshots();
    expect(snapshots.some((s) => s.label === 'Before large delete' && s.html === longText)).toBe(true);

    const target = snapshots.find((s) => s.label === 'Before large delete')!;
    const restored = await store.restoreSnapshot(target.id, 3000);
    expect(restored?.html).toBe(longText);

    // Restoring should also preserve the pre-restore state in snapshots
    const afterRestoreSnapshots = await store.loadSnapshots();
    expect(afterRestoreSnapshots[0].label).toBe('Before restore');
    expect(afterRestoreSnapshots[0].html).toBe('<p>oops</p>');
  });

  it('creates periodic auto-snapshots only after interval elapses', async () => {
    const backend = createMemoryBackend();
    const store = new NoteStore(backend);

    await store.saveNote('<p>First draft</p>', 10_000);
    expect((await store.loadSnapshots()).length).toBe(1);

    // Too soon
    await store.saveNote('<p>Second draft</p>', 10_000 + 30_000);
    expect((await store.loadSnapshots()).length).toBe(1);

    // After interval
    await store.saveNote('<p>Third draft</p>', 10_000 + AUTO_SNAPSHOT_INTERVAL_MS + 1);
    expect((await store.loadSnapshots()).length).toBe(2);
  });

  it('formats and appends context-menu captures cleanly', async () => {
    const backend = createMemoryBackend();
    const store = new NoteStore(backend);

    await store.saveNote('<p>Existing note</p>', 1000);
    const snippet = formatCapturedSnippetHtml({
      selectionText: 'Selected <quote> text',
      pageUrl: 'https://example.com/article',
      pageTitle: 'Example Article',
    });

    const updated = await store.appendHtml(snippet, 2000);
    expect(updated.html).toContain('<p>Existing note</p><hr><blockquote><p>Selected &lt;quote&gt; text</p></blockquote>');
    expect(updated.html).toContain('<a href="https://example.com/article">Example Article</a>');
  });

  it('rejects unsafe URL schemes in context-menu captures', () => {
    const snippet = formatCapturedSnippetHtml({
      linkUrl: 'javascript:alert(1)',
      linkText: 'Click me',
    });

    expect(snippet).not.toContain('href=');
    expect(snippet).toContain('Click me');
  });
});

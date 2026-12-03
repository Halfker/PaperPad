import './styles/notepad.css';
import { Editor } from '@tiptap/core';
import { createNoteEditor } from './editor/createEditor';
import { countWords, NoteStore, stripHtmlToText } from './storage/noteStore';
import {
  AppearanceSettings,
  BACKGROUND_PRESETS,
  DEFAULT_APPEARANCE,
  FontFamilyOption,
} from './storage/types';
import {
  buildStandaloneHtmlDocument,
  formatExportFilename,
  htmlToMarkdown,
  markdownToHtml,
  sanitizeImportedHtml,
  triggerFileDownload,
} from './utils/exportImport';

const TEXT_COLOR_SWATCHES = [
  '#1E293B', '#0F172A', '#64748B', '#DC2626', '#EA580C', '#D97706',
  '#16A34A', '#0D9488', '#2563EB', '#7C3AED', '#DB2777', '#F8FAFC',
];

const HIGHLIGHT_SWATCHES = [
  '#FEF08A', '#FED7AA', '#FECACA', '#BBF7D0', '#BFDBFE', '#E9D5FF',
];

const FONT_FAMILIES: Record<FontFamilyOption, string> = {
  sans: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", Cambria, serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  handwriting: '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive',
};

function isColorDark(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.5;
}

function darkenHex(hex: string, amount = 14): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const clamp = (n: number) => Math.max(0, Math.min(255, n));
  const r = clamp(parseInt(clean.slice(0, 2), 16) - amount);
  const g = clamp(parseInt(clean.slice(2, 4), 16) - amount);
  const b = clamp(parseInt(clean.slice(4, 6), 16) - amount);
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

function formatTimestamp(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function bootstrap(): Promise<void> {
  const store = new NoteStore();
  let appearance: AppearanceSettings = await store.loadAppearance();
  const initialDoc = await store.loadNote();

  // DOM Elements
  const editorContainer = document.getElementById('editor-container')!;
  const notepadSheet = document.getElementById('notepad-sheet')!;
  const saveStatusEl = document.getElementById('save-status')!;
  const wordCountEl = document.getElementById('word-count')!;
  const fontWeightSelect = document.getElementById('font-weight-select') as HTMLSelectElement;
  const textColorBar = document.getElementById('text-color-bar')!;
  const textColorPicker = document.getElementById('text-color-picker') as HTMLInputElement;
  const customBgPicker = document.getElementById('custom-bg-picker') as HTMLInputElement;
  const toggleLined = document.getElementById('toggle-lined-paper') as HTMLInputElement;
  const toggleMargin = document.getElementById('toggle-margin-line') as HTMLInputElement;
  const quickLinedBtn = document.getElementById('quick-lined-btn')!;
  const fontFamilySelect = document.getElementById('font-family-select') as HTMLSelectElement;
  const fontSizeRange = document.getElementById('font-size-range') as HTMLInputElement;
  const fontSizeValue = document.getElementById('font-size-value')!;
  const defaultWeightSelect = document.getElementById('default-weight-select') as HTMLSelectElement;
  const importFileInput = document.getElementById('import-file-input') as HTMLInputElement;
  const historyDrawer = document.getElementById('history-drawer')!;
  const drawerBackdrop = document.getElementById('drawer-backdrop')!;
  const snapshotListEl = document.getElementById('snapshot-list')!;
  const toastEl = document.getElementById('toast')!;

  const cmdButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-cmd]'));
  const validFontWeights = new Set(Array.from(fontWeightSelect.options, (o) => o.value));

  let editor: Editor;
  let saveTimer: number | null = null;
  let appearanceSaveTimer: number | null = null;
  let pendingHtml: string | null = null;
  let isApplyingExternalUpdate = false;
  let importMode: 'append' | 'replace' = 'append';
  let toastTimer: number | null = null;

  function showToast(message: string): void {
    toastEl.textContent = message;
    toastEl.classList.remove('hidden');
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.add('hidden');
    }, 2200);
  }

  function updateWordCount(html: string): void {
    const words = countWords(stripHtmlToText(html));
    wordCountEl.textContent = `${words} ${words === 1 ? 'word' : 'words'}`;
  }

  async function flushSave(): Promise<void> {
    if (saveTimer !== null) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (pendingHtml === null) return;
    const htmlToSave = pendingHtml;
    pendingHtml = null;
    try {
      await store.saveNote(htmlToSave);
      saveStatusEl.textContent = 'Saved ✓';
    } catch (err) {
      console.error('Failed to save note:', err);
      saveStatusEl.textContent = 'Save error';
    }
  }

  function scheduleSave(html: string): void {
    pendingHtml = html;
    saveStatusEl.textContent = 'Saving…';
    if (saveTimer !== null) {
      window.clearTimeout(saveTimer);
    }
    saveTimer = window.setTimeout(() => {
      void flushSave();
    }, 250);
  }

  function applyAppearance(next: AppearanceSettings): void {
    appearance = next;
    const root = document.documentElement;
    const preset = next.backgroundPreset !== 'custom'
      ? BACKGROUND_PRESETS.find((p) => p.id === next.backgroundPreset)
      : undefined;

    const palette = preset ?? (() => {
      const dark = isColorDark(next.customBgColor);
      const outerBg = darkenHex(next.customBgColor, dark ? 10 : 12);
      return {
        bg: outerBg,
        paperBg: next.customBgColor,
        text: dark ? '#F1F5F9' : '#1E293B',
        mutedText: dark ? '#94A3B8' : '#64748B',
        lineColor: dark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(15, 23, 42, 0.12)',
        marginColor: dark ? 'rgba(248, 113, 113, 0.30)' : 'rgba(239, 68, 68, 0.32)',
        toolbarBg: outerBg,
        toolbarBorder: dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.12)',
        isDark: dark,
      };
    })();

    root.style.setProperty('--app-bg', palette.bg);
    root.style.setProperty('--paper-bg', palette.paperBg);
    root.style.setProperty('--text-color', palette.text);
    root.style.setProperty('--muted-text', palette.mutedText);
    root.style.setProperty('--line-color', palette.lineColor);
    root.style.setProperty('--margin-color', palette.marginColor);
    root.style.setProperty('--toolbar-bg', palette.toolbarBg);
    root.style.setProperty('--toolbar-border', palette.toolbarBorder);
    document.body.classList.toggle('theme-dark', palette.isDark);
    customBgPicker.value = palette.paperBg;

    const lineHeightPx = Math.round(next.fontSize * 1.85);
    root.style.setProperty('--font-family', FONT_FAMILIES[next.fontFamily] ?? FONT_FAMILIES.sans);
    root.style.setProperty('--font-size', `${next.fontSize}px`);
    root.style.setProperty('--line-height', `${lineHeightPx}px`);
    root.style.setProperty('--default-weight', String(next.defaultWeight));

    notepadSheet.classList.toggle('lined-paper', next.linedPaper);
    notepadSheet.classList.toggle('with-margin', next.linedPaper && next.marginLine);
    quickLinedBtn.classList.toggle('is-active', next.linedPaper);

    toggleLined.checked = next.linedPaper;
    toggleMargin.checked = next.marginLine;
    toggleMargin.disabled = !next.linedPaper;
    fontFamilySelect.value = next.fontFamily;
    fontSizeRange.value = String(next.fontSize);
    fontSizeValue.textContent = `${next.fontSize}px`;
    defaultWeightSelect.value = String(next.defaultWeight);

    presetButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.presetId === next.backgroundPreset);
    });
  }

  function updateAppearance(patch: Partial<AppearanceSettings>, debounce = false): void {
    const next = { ...appearance, ...patch };
    applyAppearance(next);
    if (appearanceSaveTimer !== null) {
      window.clearTimeout(appearanceSaveTimer);
      appearanceSaveTimer = null;
    }
    if (debounce) {
      appearanceSaveTimer = window.setTimeout(() => {
        appearanceSaveTimer = null;
        void store.saveAppearance(appearance);
      }, 150);
    } else {
      void store.saveAppearance(next);
    }
  }

  function syncToolbarState(): void {
    if (!editor) return;

    for (const btn of cmdButtons) {
      const cmd = btn.dataset.cmd;
      let active = false;
      if (cmd === 'bold') active = editor.isActive('bold');
      else if (cmd === 'italic') active = editor.isActive('italic');
      else if (cmd === 'underline') active = editor.isActive('underline');
      else if (cmd === 'h1') active = editor.isActive('heading', { level: 1 });
      else if (cmd === 'h2') active = editor.isActive('heading', { level: 2 });
      else if (cmd === 'bulletList') active = editor.isActive('bulletList');
      else if (cmd === 'taskList') active = editor.isActive('taskList');
      btn.classList.toggle('is-active', active);
    }

    const textStyleAttrs = editor.getAttributes('textStyle');
    const activeWeight = textStyleAttrs.fontWeight
      ? String(textStyleAttrs.fontWeight)
      : editor.isActive('bold')
        ? '700'
        : String(appearance.defaultWeight);
    if (validFontWeights.has(activeWeight)) {
      fontWeightSelect.value = activeWeight;
    }

    const activeColor = textStyleAttrs.color as string | undefined;
    textColorBar.style.background = activeColor || 'var(--text-color)';
    if (activeColor && activeColor.startsWith('#') && activeColor.length === 7) {
      textColorPicker.value = activeColor;
    }
  }

  // Initialize Editor
  editor = createNoteEditor({
    element: editorContainer,
    initialContent: initialDoc.html,
    onUpdate(html) {
      if (isApplyingExternalUpdate) return;
      updateWordCount(html);
      scheduleSave(html);
    },
    onSelectionUpdate() {
      syncToolbarState();
    },
  });

  // Popover Management
  const popovers: { trigger: HTMLElement; panel: HTMLElement }[] = [
    {
      trigger: document.getElementById('text-color-btn')!,
      panel: document.getElementById('text-color-popover')!,
    },
    {
      trigger: document.getElementById('highlight-btn')!,
      panel: document.getElementById('highlight-popover')!,
    },
    {
      trigger: document.getElementById('paper-style-btn')!,
      panel: document.getElementById('paper-style-popover')!,
    },
    {
      trigger: document.getElementById('export-menu-btn')!,
      panel: document.getElementById('export-menu-popover')!,
    },
  ];

  function closeAllPopovers(except?: HTMLElement): void {
    for (const { panel } of popovers) {
      if (panel !== except) panel.classList.add('hidden');
    }
  }

  for (const { trigger, panel } of popovers) {
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = panel.classList.contains('hidden');
      closeAllPopovers(willOpen ? panel : undefined);
      panel.classList.toggle('hidden', !willOpen);
    });
    panel.addEventListener('click', (e) => e.stopPropagation());
  }

  document.addEventListener('click', () => closeAllPopovers());

  // Populate Swatches & Background Presets
  const textSwatchContainer = document.getElementById('text-color-swatches')!;
  for (const color of TEXT_COLOR_SWATCHES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch-btn';
    btn.style.background = color;
    btn.title = color;
    btn.addEventListener('click', () => {
      editor.chain().focus().setColor(color).run();
      closeAllPopovers();
    });
    textSwatchContainer.appendChild(btn);
  }

  const highlightSwatchContainer = document.getElementById('highlight-swatches')!;
  for (const color of HIGHLIGHT_SWATCHES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch-btn';
    btn.style.background = color;
    btn.title = color;
    btn.addEventListener('click', () => {
      editor.chain().focus().setHighlight({ color }).run();
      closeAllPopovers();
    });
    highlightSwatchContainer.appendChild(btn);
  }

  const presetGrid = document.getElementById('bg-preset-grid')!;
  const presetButtons: HTMLButtonElement[] = [];
  for (const preset of BACKGROUND_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';
    btn.dataset.presetId = preset.id;

    const dot = document.createElement('span');
    dot.className = 'preset-dot';
    dot.style.background = preset.paperBg;

    const label = document.createElement('span');
    label.textContent = preset.name;

    btn.append(dot, label);
    btn.addEventListener('click', () => {
      updateAppearance({ backgroundPreset: preset.id, customBgColor: preset.paperBg });
    });
    presetButtons.push(btn);
    presetGrid.appendChild(btn);
  }

  // Formatting Commands
  for (const btn of cmdButtons) {
    btn.addEventListener('click', () => {
      const cmd = btn.dataset.cmd;
      const chain = editor.chain().focus();
      if (cmd === 'bold') chain.toggleBold().run();
      else if (cmd === 'italic') chain.toggleItalic().run();
      else if (cmd === 'underline') chain.toggleUnderline().run();
      else if (cmd === 'h1') chain.toggleHeading({ level: 1 }).run();
      else if (cmd === 'h2') chain.toggleHeading({ level: 2 }).run();
      else if (cmd === 'bulletList') chain.toggleBulletList().run();
      else if (cmd === 'taskList') chain.toggleTaskList().run();
    });
  }

  fontWeightSelect.addEventListener('change', () => {
    const weight = fontWeightSelect.value;
    if (weight === String(appearance.defaultWeight)) {
      editor.chain().focus().unsetBold().unsetFontWeight().run();
    } else {
      editor.chain().focus().unsetBold().setFontWeight(weight).run();
    }
  });

  textColorPicker.addEventListener('input', () => {
    editor.chain().focus().setColor(textColorPicker.value).run();
  });

  document.getElementById('text-color-reset')!.addEventListener('click', () => {
    editor.chain().focus().unsetColor().run();
    closeAllPopovers();
  });

  document.getElementById('highlight-reset')!.addEventListener('click', () => {
    editor.chain().focus().unsetHighlight().run();
    closeAllPopovers();
  });

  // Appearance Controls
  customBgPicker.addEventListener('input', () => {
    updateAppearance({ backgroundPreset: 'custom', customBgColor: customBgPicker.value }, true);
  });

  toggleLined.addEventListener('change', () => {
    updateAppearance({ linedPaper: toggleLined.checked });
  });

  toggleMargin.addEventListener('change', () => {
    updateAppearance({ marginLine: toggleMargin.checked });
  });

  quickLinedBtn.addEventListener('click', () => {
    updateAppearance({ linedPaper: !appearance.linedPaper });
  });

  fontFamilySelect.addEventListener('change', () => {
    updateAppearance({ fontFamily: fontFamilySelect.value as FontFamilyOption });
  });

  fontSizeRange.addEventListener('input', () => {
    updateAppearance({ fontSize: Number(fontSizeRange.value) }, true);
  });

  defaultWeightSelect.addEventListener('change', () => {
    updateAppearance({ defaultWeight: Number(defaultWeightSelect.value) });
  });

  // Copy All
  async function copyAllNotes(): Promise<void> {
    const md = htmlToMarkdown(editor.getHTML());
    try {
      await navigator.clipboard.writeText(md);
      showToast('Copied note to clipboard');
    } catch {
      showToast('Could not access clipboard');
    }
  }

  document.getElementById('copy-all-btn')!.addEventListener('click', () => {
    void copyAllNotes();
  });

  // Export & Import
  document.getElementById('export-md-btn')!.addEventListener('click', () => {
    const md = htmlToMarkdown(editor.getHTML());
    triggerFileDownload(md, formatExportFilename('md'), 'text/markdown;charset=utf-8');
    closeAllPopovers();
    showToast('Exported Markdown (.md)');
  });

  document.getElementById('export-html-btn')!.addEventListener('click', () => {
    const styles = getComputedStyle(document.documentElement);
    const fullHtml = buildStandaloneHtmlDocument(
      editor.getHTML(),
      styles.getPropertyValue('--paper-bg').trim() || '#FFFBE0',
      styles.getPropertyValue('--text-color').trim() || '#1E293B'
    );
    triggerFileDownload(fullHtml, formatExportFilename('html'), 'text/html;charset=utf-8');
    closeAllPopovers();
    showToast('Exported Styled HTML (.html)');
  });

  document.getElementById('import-append-btn')!.addEventListener('click', () => {
    importMode = 'append';
    closeAllPopovers();
    importFileInput.click();
  });

  document.getElementById('import-replace-btn')!.addEventListener('click', () => {
    importMode = 'replace';
    closeAllPopovers();
    importFileInput.click();
  });

  importFileInput.addEventListener('change', async () => {
    const file = importFileInput.files?.[0];
    importFileInput.value = '';
    if (!file) return;

    try {
      const rawText = await file.text();
      const isHtml = /\.html?$/i.test(file.name);
      const importedHtml = isHtml
        ? sanitizeImportedHtml(rawText.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? rawText)
        : markdownToHtml(rawText);

      await flushSave();
      await store.addSnapshot(editor.getHTML(), `Before import (${file.name})`);

      if (importMode === 'append') {
        const current = editor.getHTML();
        const combined = stripHtmlToText(current)
          ? `${current}<hr>${importedHtml}`
          : importedHtml;
        editor.commands.setContent(combined, true);
      } else {
        editor.commands.setContent(importedHtml, true);
      }
      await flushSave();
      showToast(`Imported ${file.name}`);
    } catch (err) {
      console.error('Failed to import file:', err);
      showToast('Could not import file');
    }
  });

  // Snapshot History Drawer
  async function renderSnapshots(): Promise<void> {
    const snapshots = await store.loadSnapshots();
    snapshotListEl.replaceChildren();

    if (snapshots.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-snapshots';
      empty.textContent =
        'No snapshots yet. Snapshots are created automatically as you write, or click above to save one now.';
      snapshotListEl.appendChild(empty);
      return;
    }

    for (const snap of snapshots) {
      const card = document.createElement('div');
      card.className = 'snapshot-card';

      const meta = document.createElement('div');
      meta.className = 'snapshot-meta';

      const labelSpan = document.createElement('span');
      labelSpan.textContent = snap.label;

      const infoSpan = document.createElement('span');
      infoSpan.textContent = `${formatTimestamp(snap.createdAt)} · ${snap.wordCount}w`;

      meta.append(labelSpan, infoSpan);

      const preview = document.createElement('div');
      preview.className = 'snapshot-preview';
      preview.textContent = snap.previewText;

      const actions = document.createElement('div');
      actions.className = 'snapshot-actions';

      const restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.className = 'mini-btn';
      restoreBtn.textContent = 'Restore';
      restoreBtn.addEventListener('click', async () => {
        await flushSave();
        const restored = await store.restoreSnapshot(snap.id);
        if (restored) {
          isApplyingExternalUpdate = true;
          editor.commands.setContent(restored.html, false);
          isApplyingExternalUpdate = false;
          updateWordCount(restored.html);
          saveStatusEl.textContent = 'Restored ✓';
          showToast('Snapshot restored');
          await renderSnapshots();
        }
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'mini-btn';
      deleteBtn.textContent = 'Delete';
      deleteBtn.addEventListener('click', async () => {
        await store.deleteSnapshot(snap.id);
        await renderSnapshots();
      });

      actions.append(restoreBtn, deleteBtn);
      card.append(meta, preview, actions);
      snapshotListEl.appendChild(card);
    }
  }

  function openHistoryDrawer(): void {
    historyDrawer.classList.remove('hidden');
    drawerBackdrop.classList.remove('hidden');
    void renderSnapshots();
  }

  function closeHistoryDrawer(): void {
    historyDrawer.classList.add('hidden');
    drawerBackdrop.classList.add('hidden');
  }

  document.getElementById('history-btn')!.addEventListener('click', openHistoryDrawer);
  document.getElementById('close-history-btn')!.addEventListener('click', closeHistoryDrawer);
  drawerBackdrop.addEventListener('click', closeHistoryDrawer);

  document.getElementById('save-snapshot-now-btn')!.addEventListener('click', async () => {
    await flushSave();
    const created = await store.addSnapshot(editor.getHTML(), 'Manual snapshot');
    if (created) {
      showToast('Snapshot saved');
    } else {
      showToast('No new changes since last snapshot');
    }
    await renderSnapshots();
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void flushSave().then(async () => {
        const created = await store.addSnapshot(editor.getHTML(), 'Manual snapshot');
        showToast(created ? 'Saved & snapshot created' : 'Saved');
      });
    } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      void copyAllNotes();
    } else if (e.key === 'Escape') {
      closeAllPopovers();
      closeHistoryDrawer();
    }
  });

  // Zero-data-loss lifecycle hooks
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      void flushSave();
    }
  });
  window.addEventListener('pagehide', () => {
    void flushSave();
  });
  window.addEventListener('beforeunload', () => {
    void flushSave();
  });

  // Live sync from context-menu captures or other tabs
  store.subscribeExternalChanges({
    onNoteChanged(doc) {
      if (doc.html === editor.getHTML()) return;
      if (saveTimer !== null) {
        window.clearTimeout(saveTimer);
        saveTimer = null;
      }
      pendingHtml = null;
      isApplyingExternalUpdate = true;
      editor.commands.setContent(doc.html, false);
      isApplyingExternalUpdate = false;
      updateWordCount(doc.html);
      saveStatusEl.textContent = 'Synced ✓';
      showToast('Note updated from Firefox');
    },
    onAppearanceChanged(nextAppearance) {
      applyAppearance({ ...DEFAULT_APPEARANCE, ...nextAppearance });
    },
  });

  // Initial UI hydration
  applyAppearance(appearance);
  updateWordCount(initialDoc.html);
  syncToolbarState();
}

void bootstrap();

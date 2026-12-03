import { formatCapturedSnippetHtml, NoteStore } from './storage/noteStore';

const CONTEXT_MENU_ID = 'paperpad-send-selection';
const store = new NoteStore();
let contextMenuSetupPromise: Promise<void> | null = null;

async function openOrFocusNotesTab(): Promise<void> {
  if (typeof browser === 'undefined') return;

  const notesUrl = browser.runtime.getURL('notes.html');
  const allTabs = await browser.tabs.query({});
  const targetTab = allTabs.find(
    (tab) => tab.url === notesUrl || tab.url?.startsWith(`${notesUrl}#`) || tab.url?.startsWith(`${notesUrl}?`)
  );

  if (targetTab && targetTab.id !== undefined) {
    await browser.tabs.update(targetTab.id, { active: true });
    if (targetTab.windowId !== undefined && browser.windows?.update) {
      await browser.windows.update(targetTab.windowId, { focused: true });
    }
    return;
  }

  await browser.tabs.create({ url: notesUrl, active: true });
}

function registerContextMenu(): Promise<void> {
  if (typeof browser === 'undefined' || !browser.contextMenus) {
    return Promise.resolve();
  }

  if (contextMenuSetupPromise) {
    return contextMenuSetupPromise;
  }

  contextMenuSetupPromise = browser.contextMenus
    .removeAll()
    .then(() => {
      browser.contextMenus.create({
        id: CONTEXT_MENU_ID,
        title: 'Send to PaperPad',
        contexts: ['selection', 'link', 'page'],
      });
    })
    .catch((err) => {
      console.error('Failed to register PaperPad context menu:', err);
    })
    .finally(() => {
      contextMenuSetupPromise = null;
    });

  return contextMenuSetupPromise;
}

if (typeof browser !== 'undefined') {
  browser.runtime.onInstalled.addListener(() => {
    void registerContextMenu();
  });

  browser.runtime.onStartup?.addListener(() => {
    void registerContextMenu();
  });

  browser.action.onClicked.addListener(() => {
    openOrFocusNotesTab().catch((err) => {
      console.error('Failed to open PaperPad tab:', err);
    });
  });

  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId !== CONTEXT_MENU_ID) return;

    try {
      const snippetHtml = formatCapturedSnippetHtml({
        selectionText: info.selectionText,
        linkUrl: info.linkUrl,
        linkText: info.linkText,
        pageUrl: info.pageUrl ?? tab?.url,
        pageTitle: tab?.title,
      });

      if (snippetHtml) {
        await store.appendHtml(snippetHtml);
      }
    } catch (err) {
      console.error('Failed to append captured snippet:', err);
    }
  });
}

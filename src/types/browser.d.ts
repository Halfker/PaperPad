// Minimal Firefox WebExtension API declarations for PaperPad
interface BrowserStorageChange {
  oldValue?: unknown;
  newValue?: unknown;
}

interface BrowserStorageArea {
  get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

interface BrowserTab {
  id?: number;
  windowId?: number;
  url?: string;
  title?: string;
}

interface BrowserContextMenusOnClickData {
  menuItemId: string | number;
  selectionText?: string;
  linkUrl?: string;
  linkText?: string;
  pageUrl?: string;
}

interface BrowserAPI {
  storage: {
    local: BrowserStorageArea;
    onChanged: {
      addListener(
        callback: (changes: Record<string, BrowserStorageChange>, areaName: string) => void
      ): void;
      removeListener(
        callback: (changes: Record<string, BrowserStorageChange>, areaName: string) => void
      ): void;
    };
  };
  tabs: {
    query(queryInfo: { url?: string | string[] }): Promise<BrowserTab[]>;
    create(createProperties: { url: string; active?: boolean }): Promise<BrowserTab>;
    update(tabId: number, updateProperties: { active?: boolean }): Promise<BrowserTab>;
  };
  windows?: {
    update(windowId: number, updateInfo: { focused?: boolean }): Promise<unknown>;
  };
  action: {
    onClicked: {
      addListener(callback: (tab: BrowserTab) => void): void;
    };
  };
  contextMenus: {
    create(createProperties: {
      id: string;
      title: string;
      contexts: string[];
    }): void;
    removeAll(): Promise<void>;
    onClicked: {
      addListener(callback: (info: BrowserContextMenusOnClickData, tab?: BrowserTab) => void): void;
    };
  };
  runtime: {
    getURL(path: string): string;
    onInstalled: {
      addListener(callback: (details: { reason: string }) => void): void;
    };
    onStartup?: {
      addListener(callback: () => void): void;
    };
  };
}

declare const browser: BrowserAPI | undefined;

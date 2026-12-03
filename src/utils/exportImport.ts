import TurndownService from 'turndown';
import { marked } from 'marked';
import { sanitizeUrl } from '../storage/noteStore';

let cachedTurndown: TurndownService | null = null;

function getTurndown(): TurndownService {
  if (cachedTurndown) return cachedTurndown;

  const td = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
  });

  // Preserve TipTap TaskList / TaskItem checkboxes as GitHub/Obsidian Markdown
  td.addRule('taskListItem', {
    filter(node) {
      return (
        node.nodeName === 'LI' &&
        node.getAttribute('data-type') === 'taskItem'
      );
    },
    replacement(content, node) {
      const checked = (node as HTMLElement).getAttribute('data-checked') === 'true';
      const clean = content
        .replace(/^\n+/, '')
        .replace(/\n+$/, '')
        .replace(/\n/gm, '\n  ');
      return `- [${checked ? 'x' : ' '}] ${clean}\n`;
    },
  });

  cachedTurndown = td;
  return td;
}

export function htmlToMarkdown(html: string): string {
  if (!html || !html.trim()) return '';
  return getTurndown().turndown(html).trim();
}

const SAFE_COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*[\d.]+\s*\))$/;

function sanitizeCssColor(color: string, fallback: string): string {
  const trimmed = color.trim();
  return SAFE_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

export function sanitizeImportedHtml(html: string): string {
  if (!html || !html.trim()) return '';

  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    const blockedSelector = 'script, style, iframe, object, embed, form, input:not([type="checkbox"]), button, textarea, select, meta, link, base, svg, math, template';
    doc.body.querySelectorAll(blockedSelector).forEach((el) => el.remove());

    doc.body.querySelectorAll('*').forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction') {
          el.removeAttribute(attr.name);
        } else if (name === 'href' || name === 'src' || name === 'xlink:href') {
          if (!sanitizeUrl(attr.value)) {
            el.removeAttribute(attr.name);
          }
        }
      }
    });

    return doc.body.innerHTML;
  }

  // Fallback for non-DOM environments (e.g., Node unit tests)
  return html
    .replace(/<(script|style|iframe|object|embed|form|meta|link|base|svg|math|template)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|meta|link|base)\b[^>]*\/?>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(href|src)\s*=\s*(?:"\s*(?:javascript|data|vbscript):[^"]*"|'\s*(?:javascript|data|vbscript):[^']*')/gi, '');
}

export function markdownToHtml(markdown: string): string {
  if (!markdown || !markdown.trim()) return '';
  const rawHtml = marked.parse(markdown, { async: false, gfm: true }) as string;

  // Convert standard GFM task list HTML into TipTap taskList/taskItem markup
  const withTasks = rawHtml
    .replace(
      /<ul>\s*(<li>\s*<input[^>]*type="checkbox"[^>]*>)/gi,
      '<ul data-type="taskList">$1'
    )
    .replace(
      /<li>\s*<input([^>]*type="checkbox"[^>]*)>\s*/gi,
      (_match, attrs: string) => {
        const isChecked = /checked/i.test(attrs);
        return `<li data-type="taskItem" data-checked="${isChecked ? 'true' : 'false'}">`;
      }
    );

  return sanitizeImportedHtml(withTasks);
}

export function buildStandaloneHtmlDocument(bodyHtml: string, bgColor: string, textColor: string): string {
  const safeBg = sanitizeCssColor(bgColor, '#FFFBE0');
  const safeText = sanitizeCssColor(textColor, '#1E293B');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>PaperPad Export</title>
  <style>
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      max-width: 820px;
      margin: 2rem auto;
      padding: 2rem;
      line-height: 1.75;
      background: ${safeBg};
      color: ${safeText};
    }
    blockquote {
      border-left: 3px solid currentColor;
      opacity: 0.85;
      margin-left: 0;
      padding-left: 1rem;
    }
    ul[data-type="taskList"] {
      list-style: none;
      padding-left: 0;
    }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatExportFilename(ext: 'md' | 'html', now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`;
  return `paperpad-${stamp}.${ext}`;
}

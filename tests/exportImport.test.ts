import { describe, expect, it } from 'vitest';
import {
  buildStandaloneHtmlDocument,
  formatExportFilename,
  htmlToMarkdown,
  markdownToHtml,
  sanitizeImportedHtml,
} from '../src/utils/exportImport';

describe('exportImport utilities', () => {
  it('converts rich HTML including headings, bold, and checkboxes to Markdown', () => {
    const html = `
      <h1>Daily Scratchpad</h1>
      <p>Hello <strong>world</strong> and <em>italic</em></p>
      <ul data-type="taskList">
        <li data-type="taskItem" data-checked="false"><label><input type="checkbox"></label><div><p>Buy milk</p></div></li>
        <li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked="checked"></label><div><p>Ship extension</p></div></li>
      </ul>
    `;

    const md = htmlToMarkdown(html);
    expect(md).toContain('# Daily Scratchpad');
    expect(md).toContain('Hello **world** and _italic_');
    expect(md).toContain('- [ ] Buy milk');
    expect(md).toContain('- [x] Ship extension');
  });

  it('converts Markdown including task lists back into TipTap-compatible HTML', () => {
    const md = `# Ideas\n\n- [ ] First task\n- [x] Done task`;
    const html = markdownToHtml(md);

    expect(html).toContain('<h1>Ideas</h1>');
    expect(html).toContain('data-type="taskList"');
    expect(html).toContain('data-type="taskItem" data-checked="false"');
    expect(html).toContain('data-type="taskItem" data-checked="true"');
  });

  it('builds a standalone styled HTML document and formats timestamped filenames', () => {
    const doc = buildStandaloneHtmlDocument('<p>Hi</p>', '#FFFBE0', '#292524');
    expect(doc).toContain('background: #FFFBE0;');
    expect(doc).toContain('color: #292524;');
    expect(doc).toContain('<p>Hi</p>');

    const filename = formatExportFilename('md', new Date(2026, 10, 28, 9, 5));
    expect(filename).toBe('paperpad-2026-11-28_09-05.md');
  });

  it('sanitizes dangerous HTML tags, event handlers, and unsafe URLs on import', () => {
    const dirty = '<p onclick="alert(1)">Hello</p><script>evil()</script><a href="javascript:alert(2)">Bad</a><a href="https://example.com">Good</a>';
    const clean = sanitizeImportedHtml(dirty);

    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('<p>Hello</p>');
    expect(clean).toContain('href="https://example.com"');
  });

  it('falls back to safe default colors when building standalone HTML with invalid CSS colors', () => {
    const doc = buildStandaloneHtmlDocument('<p>Safe</p>', 'red; }</style><script>x()</script>', 'blue');
    expect(doc).not.toContain('<script>');
    expect(doc).toContain('background: #FFFBE0;');
    expect(doc).toContain('color: #1E293B;');
  });
});

import { Mark, mergeAttributes } from '@tiptap/core';
import { sanitizeUrl } from '../storage/noteStore';

export const SafeLink = Mark.create({
  name: 'link',
  priority: 1000,
  inclusive: false,

  addAttributes() {
    return {
      href: {
        default: null,
        parseHTML: (element) => sanitizeUrl(element.getAttribute('href')),
        renderHTML: (attributes) => {
          const safeHref = sanitizeUrl(attributes.href as string | null);
          if (!safeHref) {
            return {};
          }
          return {
            href: safeHref,
            target: '_blank',
            rel: 'noopener noreferrer',
          };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'a[href]',
        getAttrs: (node) => (sanitizeUrl((node as HTMLElement).getAttribute('href')) ? {} : false),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    if (!HTMLAttributes.href) {
      return ['span', 0];
    }
    return ['a', mergeAttributes(HTMLAttributes), 0];
  },
});

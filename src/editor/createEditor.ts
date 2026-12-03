import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import Underline from '@tiptap/extension-underline';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import { FontWeight } from './fontWeightExtension';
import { SafeLink } from './linkExtension';

export interface CreateEditorOptions {
  element: HTMLElement;
  initialContent: string;
  onUpdate: (html: string) => void;
  onSelectionUpdate: () => void;
}

export function createNoteEditor(options: CreateEditorOptions): Editor {
  return new Editor({
    element: options.element,
    content: options.initialContent,
    autofocus: 'end',
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      TextStyle,
      Color,
      FontWeight,
      Highlight.configure({
        multicolor: true,
      }),
      Underline,
      SafeLink,
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      Placeholder.configure({
        placeholder: 'Start writing… everything saves locally automatically.',
      }),
    ],
    editorProps: {
      attributes: {
        class: 'paperpad-prose',
        spellcheck: 'true',
      },
    },
    onUpdate({ editor }) {
      options.onUpdate(editor.getHTML());
    },
    onTransaction() {
      options.onSelectionUpdate();
    },
  });
}

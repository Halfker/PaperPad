export interface NoteDocument {
  html: string;
  updatedAt: number;
  revision: number;
  version: number;
}

export type FontFamilyOption = 'sans' | 'serif' | 'mono' | 'handwriting';

export interface AppearanceSettings {
  backgroundPreset: string;
  customBgColor: string;
  linedPaper: boolean;
  marginLine: boolean;
  fontFamily: FontFamilyOption;
  fontSize: number;
  defaultWeight: number;
}

export interface NoteSnapshot {
  id: string;
  createdAt: number;
  label: string;
  html: string;
  previewText: string;
  wordCount: number;
}

export interface BackgroundPreset {
  id: string;
  name: string;
  bg: string;
  paperBg: string;
  text: string;
  mutedText: string;
  lineColor: string;
  marginColor: string;
  toolbarBg: string;
  toolbarBorder: string;
  isDark: boolean;
}

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: 'legal-pad',
    name: 'Yellow Notepad',
    bg: '#F3E8B8',
    paperBg: '#FFFBE0',
    text: '#292524',
    mutedText: '#78716C',
    lineColor: 'rgba(59, 130, 246, 0.22)',
    marginColor: 'rgba(239, 68, 68, 0.35)',
    toolbarBg: '#FAF3CC',
    toolbarBorder: '#E5D89B',
    isDark: false,
  },
  {
    id: 'crisp-paper',
    name: 'Crisp Paper',
    bg: '#F1F5F9',
    paperBg: '#FFFFFF',
    text: '#1E293B',
    mutedText: '#64748B',
    lineColor: 'rgba(148, 163, 184, 0.28)',
    marginColor: 'rgba(239, 68, 68, 0.32)',
    toolbarBg: '#FFFFFF',
    toolbarBorder: '#E2E8F0',
    isDark: false,
  },
  {
    id: 'warm-cream',
    name: 'Warm Cream',
    bg: '#EFECE6',
    paperBg: '#FBF9F5',
    text: '#2C2825',
    mutedText: '#7A7269',
    lineColor: 'rgba(168, 162, 158, 0.28)',
    marginColor: 'rgba(220, 38, 38, 0.28)',
    toolbarBg: '#F6F3EC',
    toolbarBorder: '#E4DFD5',
    isDark: false,
  },
  {
    id: 'soft-sage',
    name: 'Soft Sage',
    bg: '#E2EFE8',
    paperBg: '#F2F9F5',
    text: '#1C2E26',
    mutedText: '#5A7368',
    lineColor: 'rgba(16, 185, 129, 0.20)',
    marginColor: 'rgba(239, 68, 68, 0.28)',
    toolbarBg: '#EBF5EF',
    toolbarBorder: '#CBE3D6',
    isDark: false,
  },
  {
    id: 'sky-tint',
    name: 'Sky Tint',
    bg: '#E0EEF8',
    paperBg: '#F2F8FD',
    text: '#172554',
    mutedText: '#5B7094',
    lineColor: 'rgba(59, 130, 246, 0.20)',
    marginColor: 'rgba(239, 68, 68, 0.28)',
    toolbarBg: '#EBF4FC',
    toolbarBorder: '#C7DFF3',
    isDark: false,
  },
  {
    id: 'obsidian-dark',
    name: 'Obsidian Dark',
    bg: '#16161A',
    paperBg: '#1E1E24',
    text: '#E4E4E7',
    mutedText: '#A1A1AA',
    lineColor: 'rgba(255, 255, 255, 0.08)',
    marginColor: 'rgba(248, 113, 113, 0.28)',
    toolbarBg: '#18181D',
    toolbarBorder: '#2E2E38',
    isDark: true,
  },
  {
    id: 'midnight-slate',
    name: 'Midnight Slate',
    bg: '#0F172A',
    paperBg: '#1E293B',
    text: '#F1F5F9',
    mutedText: '#94A3B8',
    lineColor: 'rgba(148, 163, 184, 0.14)',
    marginColor: 'rgba(248, 113, 113, 0.28)',
    toolbarBg: '#131C31',
    toolbarBorder: '#334155',
    isDark: true,
  },
];

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  backgroundPreset: 'legal-pad',
  customBgColor: '#FFFBE0',
  linedPaper: true,
  marginLine: true,
  fontFamily: 'sans',
  fontSize: 16,
  defaultWeight: 400,
};

export const DEFAULT_NOTE_DOCUMENT: NoteDocument = {
  html: '',
  updatedAt: 0,
  revision: 0,
  version: 1,
};

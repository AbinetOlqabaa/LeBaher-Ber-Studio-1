import type { LanguageMode } from '../shared/types';

export type StudioSectionId =
  | 'dashboard'
  | 'manuscripts'
  | 'chapters'
  | 'analysis'
  | 'characters'
  | 'voices'
  | 'script'
  | 'production'
  | 'sound'
  | 'mixing'
  | 'qa'
  | 'player'
  | 'backup'
  | 'settings';

export interface NavItemDef {
  id: StudioSectionId;
  group: 'Workspace' | 'Literary & Voices' | 'Audio & Mastering' | 'Delivery & System';
  en: string;
  am: string;
}

export const STUDIO_NAV_ITEMS: NavItemDef[] = [
  { id: 'dashboard', group: 'Workspace', en: 'Dashboard', am: 'ዋና መቆጣጠሪያ' },
  { id: 'manuscripts', group: 'Workspace', en: 'Manuscript Library', am: 'የጽሑፍ ማኅደር' },
  { id: 'chapters', group: 'Workspace', en: 'Chapter Manager', am: 'የምዕራፍ አስተዳዳሪ' },
  { id: 'analysis', group: 'Literary & Voices', en: 'Literary Analysis', am: 'ሥነ-ጽሑፋዊ ትንተና' },
  { id: 'characters', group: 'Literary & Voices', en: 'Character Bible', am: 'የገጸ-ባሕርያት መዝገብ' },
  { id: 'voices', group: 'Literary & Voices', en: 'Voice Studio', am: 'የድምፅ ሙከራ' },
  { id: 'script', group: 'Literary & Voices', en: 'Narration Script Editor', am: 'የትረካ ጽሑፍ አርታኢ' },
  { id: 'production', group: 'Audio & Mastering', en: 'Audio Production', am: 'የድምፅ ምርት' },
  { id: 'sound', group: 'Audio & Mastering', en: 'Sound Design', am: 'የድምፅ ድባብ' },
  { id: 'mixing', group: 'Audio & Mastering', en: 'Mixing & Mastering', am: 'ቅንብርና ማስተሪንግ' },
  { id: 'qa', group: 'Delivery & System', en: 'Quality Assurance', am: 'የጥራት ማረጋገጫ' },
  { id: 'player', group: 'Delivery & System', en: 'Completed Audiobook', am: 'የተጠናቀቀ መጽሐፍ' },
  { id: 'backup', group: 'Delivery & System', en: 'Project Backup', am: 'የፕሮጀክት ምትኬ' },
  { id: 'settings', group: 'Delivery & System', en: 'Settings', am: 'ቅንብሮች' },
];

export function formatLabel(mode: LanguageMode, en: string, am: string): string {
  if (mode === 'en') return en;
  if (mode === 'am') return am;
  return `${en} · ${am}`;
}

export function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '00:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

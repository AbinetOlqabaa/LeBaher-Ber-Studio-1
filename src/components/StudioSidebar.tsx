import React from 'react';
import {
  AudioLines,
  BookOpen,
  CheckCircle2,
  FileText,
  FolderArchive,
  Headphones,
  LayoutDashboard,
  ListOrdered,
  Mic,
  Settings,
  Sliders,
  Sparkles,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type { LanguageMode } from '../shared/types';
import { STUDIO_NAV_ITEMS, type StudioSectionId } from '../lib/i18n';

const ICON_MAP: Record<StudioSectionId, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  manuscripts: BookOpen,
  chapters: ListOrdered,
  analysis: Sparkles,
  characters: Users,
  voices: Mic,
  script: FileText,
  production: AudioLines,
  sound: Volume2,
  mixing: Sliders,
  qa: CheckCircle2,
  player: Headphones,
  backup: FolderArchive,
  settings: Settings,
};

interface Props {
  activeSection: StudioSectionId;
  languageMode: LanguageMode;
  mobileOpen: boolean;
  onSelect: (id: StudioSectionId) => void;
  onCloseMobile: () => void;
}

export function StudioSidebar({
  activeSection,
  languageMode,
  mobileOpen,
  onSelect,
  onCloseMobile,
}: Props) {
  const groups: Array<'Workspace' | 'Literary & Voices' | 'Audio & Mastering' | 'Delivery & System'> = [
    'Workspace',
    'Literary & Voices',
    'Audio & Mastering',
    'Delivery & System',
  ];

  const renderNav = () => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-72 shrink-0">
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 shrink-0">
        <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
          ለባሕር በር Studio
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 text-slate-500 hover:text-slate-900 rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Studio sections">
        {groups.map((group) => {
          const items = STUDIO_NAV_ITEMS.filter((item) => item.group === group);
          return (
            <div key={group} className="space-y-1">
              <div className="px-3 pb-1 text-xs font-medium text-slate-400">
                {group}
              </div>
              {items.map((item) => {
                const Icon = ICON_MAP[item.id];
                const isActive = activeSection === item.id;
                const primaryLabel = languageMode === 'am' ? item.am : item.en;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-[13px] transition-colors ${
                      isActive
                        ? 'bg-slate-900 text-white font-medium'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="min-w-0 flex-1 flex items-baseline justify-between gap-2">
                      <span className="whitespace-nowrap">{primaryLabel}</span>
                      {languageMode === 'bilingual' && (
                        <span className={`text-[11px] truncate ${isActive ? 'text-slate-300' : 'text-slate-400'}`}>
                          {item.am}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{renderNav()}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{renderNav()}</div>
        </div>
      )}
    </>
  );
}

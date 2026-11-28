export interface Hymn {
  chapter: number;
  title: string;
  hasSheet?: boolean;
  topic?: string;
  topics?: string[];
}

export interface TopicCategory {
  id: string;
  name: string;
  count?: number;
  chapters?: number[];
  description?: string;
}

export type ActiveScreen = 'home' | 'chapter' | 'topic' | 'register';

export interface SharedSelection {
  title: string;
  chapters: number[];
  updatedAt: string;
  updatedBy?: string;
  notice?: string;
  isActive: boolean;
}

export interface DatabaseIntegrityReport {
  timestamp: string;
  totalHymnsChecked: number;
  repairedHymnsCount: number;
  corruptedEntriesRemoved: number;
  serverSheetCount: number;
  localSheetCount: number;
  totalAvailableSheets: number;
  missingSheetChapters: number[];
  isHealthy: boolean;
  details: string[];
}

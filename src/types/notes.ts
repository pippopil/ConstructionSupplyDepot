export type NoteCategory = 'general' | 'measure' | 'purchase' | 'inspection' | 'idea';

export interface FieldNote {
  id: string;
  title: string;
  content: string;
  category: NoteCategory;
  siteId?: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

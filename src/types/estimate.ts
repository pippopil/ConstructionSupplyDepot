import type { EstimateLineItem } from '../utils/calculators';

export interface SavedEstimateBlock {
  id: string;
  title: string;
  objectTypeLabel: string;
  dimensionsSummary: string;
  createdAt: string;
  lines: EstimateLineItem[];
}

export type SiteStage =
  | 'Планирование'
  | 'Фундамент'
  | 'Коробка и кровля'
  | 'Отделка'
  | 'Завершён';

export interface ConstructionSite {
  id: string;
  name: string;
  address: string;
  coordinates?: string;
  stage: SiteStage;
  notes: string;
  estimates: SavedEstimateBlock[];
  updatedAt: string;
}

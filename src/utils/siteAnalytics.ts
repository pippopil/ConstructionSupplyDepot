import type { ConstructionSite, SiteStage } from '../types/estimate';

export type SiteChartGrouping = 'by_site' | 'by_stage';
export type SiteChartMetric = 'materials_qty' | 'positions_count';

export interface SiteDistributionSlice {
  key: string;
  name: string;
  value: number;
  percent: number;
  blocksCount: number;
  positionsCount: number;
  materialsQty: number;
  sitesCount: number;
  color: string;
}

const CHART_PALETTE = [
  '#C2410C', // Terracotta Safety Orange
  '#0F172A', // Deep Slate
  '#1D4ED8', // Blueprint Cobalt
  '#047857', // Emerald
  '#D97706', // Amber
  '#475569', // Slate 600
  '#7C2D12', // Brick Brown
];

export function buildSiteDistributionData(
  sites: ConstructionSite[],
  grouping: SiteChartGrouping,
  metric: SiteChartMetric
): SiteDistributionSlice[] {
  const buckets = new Map<
    string,
    {
      name: string;
      blocksCount: number;
      positionsCount: number;
      materialsQty: number;
      sitesCount: number;
    }
  >();

  for (const site of sites) {
    const key = grouping === 'by_site' ? site.id : site.stage;
    const name = grouping === 'by_site' ? site.name : (site.stage as SiteStage);
    const existing = buckets.get(key) ?? {
      name,
      blocksCount: 0,
      positionsCount: 0,
      materialsQty: 0,
      sitesCount: 0,
    };

    existing.sitesCount += 1;
    existing.blocksCount += site.estimates.length;
    for (const block of site.estimates) {
      existing.positionsCount += block.lines.length;
      for (const line of block.lines) {
        existing.materialsQty += Number.isFinite(line.quantity) ? line.quantity : 0;
      }
    }

    buckets.set(key, existing);
  }

  const rawItems = Array.from(buckets.entries())
    .map(([key, data]) => {
      const value =
        metric === 'materials_qty'
          ? Math.round(data.materialsQty * 100) / 100
          : data.positionsCount;
      return {
        key,
        ...data,
        value,
      };
    })
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value);

  const total = rawItems.reduce((sum, item) => sum + item.value, 0);
  if (total <= 0) return [];

  return rawItems.map((item, idx) => ({
    ...item,
    percent: Math.round((item.value / total) * 1000) / 10,
    color: CHART_PALETTE[idx % CHART_PALETTE.length],
  }));
}

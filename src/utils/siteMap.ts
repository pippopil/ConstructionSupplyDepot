import type { ConstructionSite, SiteStage } from '../types/estimate';
import { parseCoordinates } from './weatherRules';

export interface SiteMapPoint {
  site: ConstructionSite;
  lat: number;
  lon: number;
  x: number;
  y: number;
  isActiveStage: boolean;
  color: string;
  distanceFromSelectedKm: number | null;
}

export interface SiteMapBounds {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
  centerLat: number;
  centerLon: number;
  cosLat: number;
  viewWidthKm: number;
  scaleBarKm: number;
  scaleBarPx: number;
}

export interface SiteMapProjection {
  points: SiteMapPoint[];
  unmappedSites: ConstructionSite[];
  activeSitesCount: number;
  bounds: SiteMapBounds | null;
}

const STAGE_PIN_COLORS: Record<SiteStage, string> = {
  Планирование: '#475569',
  Фундамент: '#1D4ED8',
  'Коробка и кровля': '#C2410C',
  Отделка: '#D97706',
  Завершён: '#047857',
};

export function getStagePinColor(stage: SiteStage): string {
  return STAGE_PIN_COLORS[stage] ?? '#0F172A';
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

function chooseNiceScaleKm(targetKm: number): number {
  const steps = [0.2, 0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500];
  for (const s of steps) {
    if (s >= targetKm * 0.7) return s;
  }
  return 2500;
}

export function projectSitesToMap(
  sites: ConstructionSite[],
  options: {
    selectedSiteId?: string | null;
    includeCompleted?: boolean;
    width?: number;
    height?: number;
    padding?: number;
  } = {}
): SiteMapProjection {
  const width = options.width ?? 680;
  const height = options.height ?? 290;
  const padding = options.padding ?? 48;
  const includeCompleted = options.includeCompleted ?? false;

  const eligibleSites = includeCompleted
    ? sites
    : sites.filter((s) => s.stage !== 'Завершён' || s.id === options.selectedSiteId);

  const parsedEntries: Array<{ site: ConstructionSite; lat: number; lon: number }> = [];
  const unmappedSites: ConstructionSite[] = [];

  for (const site of eligibleSites) {
    const coords = parseCoordinates(site.coordinates);
    if (coords) {
      parsedEntries.push({ site, lat: coords.lat, lon: coords.lon });
    } else {
      unmappedSites.push(site);
    }
  }

  const activeSitesCount = sites.filter((s) => s.stage !== 'Завершён').length;

  if (parsedEntries.length === 0) {
    return {
      points: [],
      unmappedSites,
      activeSitesCount,
      bounds: null,
    };
  }

  const lats = parsedEntries.map((e) => e.lat);
  const lons = parsedEntries.map((e) => e.lon);
  const rawMinLat = Math.min(...lats);
  const rawMaxLat = Math.max(...lats);
  const rawMinLon = Math.min(...lons);
  const rawMaxLon = Math.max(...lons);

  const centerLat = (rawMinLat + rawMaxLat) / 2;
  const centerLon = (rawMinLon + rawMaxLon) / 2;
  const cosLat = Math.max(0.2, Math.cos((centerLat * Math.PI) / 180));

  const innerW = Math.max(60, width - padding * 2);
  const innerH = Math.max(60, height - padding * 2);

  // Enforce a sensible minimum span (~4-5 km) when there is a single site or overlapping points
  const minDegSpan = 0.04;
  const latSpan = Math.max(minDegSpan, rawMaxLat - rawMinLat);
  const lonSpanDeg = Math.max(minDegSpan / cosLat, rawMaxLon - rawMinLon);
  const lonSpanProjected = lonSpanDeg * cosLat;

  const scale = Math.min(innerW / lonSpanProjected, innerH / latSpan);
  const kmPerDegLat = 111.32;
  const viewWidthKm = Math.round(((width / scale) * kmPerDegLat) * 10) / 10;

  const targetScaleBarKm = viewWidthKm * 0.22;
  const scaleBarKm = chooseNiceScaleKm(targetScaleBarKm);
  const scaleBarPx = Math.max(36, Math.min(140, Math.round((scaleBarKm / kmPerDegLat) * scale)));

  const selectedEntry = parsedEntries.find((e) => e.site.id === options.selectedSiteId) ?? null;

  const points: SiteMapPoint[] = parsedEntries.map((entry) => {
    const dx = (entry.lon - centerLon) * cosLat * scale;
    const dy = (centerLat - entry.lat) * scale;
    const x = Math.round((width / 2 + dx) * 10) / 10;
    const y = Math.round((height / 2 + dy) * 10) / 10;

    const distanceFromSelectedKm =
      selectedEntry && selectedEntry.site.id !== entry.site.id
        ? haversineDistanceKm(selectedEntry.lat, selectedEntry.lon, entry.lat, entry.lon)
        : null;

    return {
      site: entry.site,
      lat: entry.lat,
      lon: entry.lon,
      x,
      y,
      isActiveStage: entry.site.stage !== 'Завершён',
      color: getStagePinColor(entry.site.stage),
      distanceFromSelectedKm,
    };
  });

  return {
    points,
    unmappedSites,
    activeSitesCount,
    bounds: {
      minLat: rawMinLat,
      maxLat: rawMaxLat,
      minLon: rawMinLon,
      maxLon: rawMaxLon,
      centerLat,
      centerLon,
      cosLat,
      viewWidthKm,
      scaleBarKm,
      scaleBarPx,
    },
  };
}

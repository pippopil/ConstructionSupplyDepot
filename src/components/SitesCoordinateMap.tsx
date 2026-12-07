import React, { useMemo, useState } from 'react';
import { Compass, MapPin, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import type { ConstructionSite, SiteStage } from '../types/estimate';
import { getStagePinColor, projectSitesToMap } from '../utils/siteMap';

interface SitesCoordinateMapProps {
  sites: ConstructionSite[];
  selectedSiteId: string | null;
  onSelectSite: (siteId: string) => void;
}

const SVG_WIDTH = 680;
const SVG_HEIGHT = 290;

const LEGEND_STAGES: SiteStage[] = [
  'Планирование',
  'Фундамент',
  'Коробка и кровля',
  'Отделка',
  'Завершён',
];

export const SitesCoordinateMap: React.FC<SitesCoordinateMapProps> = ({
  sites,
  selectedSiteId,
  onSelectSite,
}) => {
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [hoveredSiteId, setHoveredSiteId] = useState<string | null>(null);

  const hasCompletedSites = useMemo(
    () => sites.some((s) => s.stage === 'Завершён'),
    [sites]
  );

  const projection = useMemo(
    () =>
      projectSitesToMap(sites, {
        selectedSiteId,
        includeCompleted,
        width: SVG_WIDTH,
        height: SVG_HEIGHT,
        padding: 50,
      }),
    [sites, selectedSiteId, includeCompleted]
  );

  const focusedPoint = useMemo(() => {
    if (hoveredSiteId) {
      return projection.points.find((p) => p.site.id === hoveredSiteId) ?? null;
    }
    if (selectedSiteId) {
      return projection.points.find((p) => p.site.id === selectedSiteId) ?? null;
    }
    return projection.points[0] ?? null;
  }, [hoveredSiteId, selectedSiteId, projection.points]);

  const selectedPoint = useMemo(
    () => projection.points.find((p) => p.site.id === selectedSiteId) ?? null,
    [projection.points, selectedSiteId]
  );

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[data-map-pin="true"]')) return;
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragStart) return;
    setPan({
      x: Math.max(-220, Math.min(220, e.clientX - dragStart.x)),
      y: Math.max(-140, Math.min(140, e.clientY - dragStart.y)),
    });
  };

  const handlePointerUp = () => {
    setDragStart(null);
  };

  return (
    <section
      data-testid="sites-coordinate-map"
      aria-label="Упрощённая координатная карта объектов"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      {/* Top Toolbar */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-md bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900">
              Карта активных объектов
            </h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              На карте: {projection.points.length} · Активных: {projection.activeSitesCount}
              {projection.unmappedSites.length > 0 ? ` · Без GPS: ${projection.unmappedSites.length}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasCompletedSites && (
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none px-2 py-1 rounded-md border border-slate-200 bg-white">
              <input
                type="checkbox"
                checked={includeCompleted}
                onChange={(e) => setIncludeCompleted(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
              />
              Завершённые
            </label>
          )}

          <div className="inline-flex items-center border border-slate-200 bg-white rounded-md overflow-hidden">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.35) * 100) / 100))}
              aria-label="Уменьшить масштаб карты"
              className="p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-[11px] font-mono tabular-nums text-slate-700 border-x border-slate-200">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3.5, Math.round((z + 0.35) * 100) / 100))}
              aria-label="Увеличить масштаб карты"
              className="p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={resetView}
              aria-label="Сбросить вид карты"
              className="p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 border-l border-slate-200 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Map Canvas */}
      {projection.points.length === 0 ? (
        <div className="px-6 py-10 text-center bg-[#F8FAFC] space-y-2">
          <MapPin className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-800">
            Нет активных объектов с GPS-координатами
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Укажите координаты в формате «широта, долгота» (например, 55.83420, 36.91250) или нажмите кнопку «GPS» в карточке объекта, чтобы отобразить участок на карте.
          </p>
        </div>
      ) : (
        <>
          <div className="relative bg-[#F8FAFC] bg-[linear-gradient(to_right,#E2E8F0_1px,transparent_1px),linear-gradient(to_bottom,#E2E8F0_1px,transparent_1px)] bg-[size:32px_32px] border-b border-slate-100 select-none overflow-hidden">
          <svg
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            overflow="visible"
            className={`w-full h-[210px] sm:h-[290px] block ${dragStart ? 'cursor-grabbing' : 'cursor-grab'}`}
            role="img"
            aria-label="Схематическая карта координат строительных объектов"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
          >
            {/* Zoom + Pan viewport transform around center */}
            <g
              transform={`translate(${SVG_WIDTH / 2 + pan.x}, ${SVG_HEIGHT / 2 + pan.y}) scale(${zoom}) translate(${-SVG_WIDTH / 2}, ${-SVG_HEIGHT / 2})`}
            >
              {/* Distance vectors from selected point to other mapped sites */}
              {selectedPoint &&
                projection.points
                  .filter((p) => p.site.id !== selectedPoint.site.id)
                  .map((pt) => {
                    const midX = (selectedPoint.x + pt.x) / 2;
                    const midY = (selectedPoint.y + pt.y) / 2;
                    return (
                      <g key={`link-${pt.site.id}`}>
                        <line
                          x1={selectedPoint.x}
                          y1={selectedPoint.y}
                          x2={pt.x}
                          y2={pt.y}
                          stroke="#94A3B8"
                          strokeWidth={1.2 / zoom}
                          strokeDasharray={`${4 / zoom} ${3 / zoom}`}
                        />
                        {pt.distanceFromSelectedKm !== null && (
                          <g transform={`translate(${midX}, ${midY}) scale(${1 / zoom})`}>
                            <rect
                              x="-26"
                              y="-9"
                              width="52"
                              height="16"
                              rx="4"
                              fill="#FFFFFF"
                              fillOpacity="0.94"
                              stroke="#CBD5E1"
                              strokeWidth="0.8"
                            />
                            <text
                              x="0"
                              y="2"
                              textAnchor="middle"
                              className="fill-slate-700 text-[9px] font-mono font-semibold"
                            >
                              {pt.distanceFromSelectedKm} км
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}

              {/* Site Pins */}
              {projection.points.map((pt) => {
                const isSelected = pt.site.id === selectedSiteId;
                const isHovered = pt.site.id === hoveredSiteId;
                const shortName =
                  pt.site.name.length > 24 ? `${pt.site.name.slice(0, 22)}…` : pt.site.name;
                const invScale = 1 / zoom;

                return (
                  <g
                    key={pt.site.id}
                    data-map-pin="true"
                    role="button"
                    tabIndex={0}
                    aria-label={`Выбрать объект ${pt.site.name} (${pt.lat.toFixed(4)}, ${pt.lon.toFixed(4)})`}
                    transform={`translate(${pt.x}, ${pt.y}) scale(${invScale})`}
                    onClick={() => onSelectSite(pt.site.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectSite(pt.site.id);
                      }
                    }}
                    onMouseEnter={() => setHoveredSiteId(pt.site.id)}
                    onMouseLeave={() => setHoveredSiteId(null)}
                    className="cursor-pointer focus:outline-none"
                  >
                    {/* Unified hit area covering both pin circle and label pill */}
                    <rect x="-54" y="-34" width="108" height="48" fill="transparent" />
                    {isSelected && (
                      <circle
                        cx="0"
                        cy="0"
                        r="16"
                        fill={pt.color}
                        fillOpacity="0.16"
                        stroke={pt.color}
                        strokeWidth="1.2"
                      />
                    )}
                    <circle
                      cx="0"
                      cy="0"
                      r={isSelected || isHovered ? 9 : 7}
                      fill={pt.color}
                      stroke="#FFFFFF"
                      strokeWidth="2.2"
                    />
                    <circle cx="0" cy="0" r="2.2" fill="#FFFFFF" />

                    {/* Label pill */}
                    <g transform="translate(0, -24)">
                      <rect
                        x={-Math.max(54, shortName.length * 3.6 + 14)}
                        y="-10"
                        width={Math.max(108, shortName.length * 7.2 + 28)}
                        height="20"
                        rx="4"
                        fill={isSelected ? '#0F172A' : '#FFFFFF'}
                        stroke={isSelected ? '#0F172A' : '#CBD5E1'}
                        strokeWidth="1"
                      />
                      <text
                        x="0"
                        y="3"
                        textAnchor="middle"
                        className={`text-[10px] font-semibold ${
                          isSelected ? 'fill-white' : 'fill-slate-800'
                        }`}
                      >
                        {shortName}
                      </text>
                    </g>
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Corner HUD Overlay: North Compass (Top-Right) */}
          <div className="pointer-events-none absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white/90 border border-slate-300 flex flex-col items-center justify-center shadow-xs">
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <polygon points="5,1 8,9 5,7 2,9" fill="#C2410C" />
            </svg>
            <span className="text-[8px] font-mono font-bold text-slate-700 leading-none">С</span>
          </div>

          {/* Corner HUD Overlay: Scale Bar & Center Coords */}
          {projection.bounds && (
            <>
              <div className="pointer-events-none absolute bottom-2.5 left-2.5 px-2 py-1 rounded bg-white/90 border border-slate-200 flex items-center gap-1.5">
                <svg
                  width={Math.max(28, Math.round(projection.bounds.scaleBarPx / zoom)) + 4}
                  height="8"
                  aria-hidden="true"
                >
                  <line
                    x1="2"
                    y1="4"
                    x2={Math.max(26, Math.round(projection.bounds.scaleBarPx / zoom))}
                    y2="4"
                    stroke="#0F172A"
                    strokeWidth="2"
                  />
                  <line x1="2" y1="1" x2="2" y2="7" stroke="#0F172A" strokeWidth="1.5" />
                  <line
                    x1={Math.max(26, Math.round(projection.bounds.scaleBarPx / zoom))}
                    y1="1"
                    x2={Math.max(26, Math.round(projection.bounds.scaleBarPx / zoom))}
                    y2="7"
                    stroke="#0F172A"
                    strokeWidth="1.5"
                  />
                </svg>
                <span className="text-[10px] font-mono tabular-nums text-slate-700">
                  {projection.bounds.scaleBarKm >= 1
                    ? `${projection.bounds.scaleBarKm} км`
                    : `${Math.round(projection.bounds.scaleBarKm * 1000)} м`}
                </span>
              </div>

              <div className="hidden sm:block pointer-events-none absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-white/85 border border-slate-200/80 text-[10px] font-mono tabular-nums text-slate-500">
                Центр: {projection.bounds.centerLat.toFixed(4)}, {projection.bounds.centerLon.toFixed(4)}
              </div>
            </>
          )}
          </div>

          {/* Active/Hovered site quick readout strip */}
          {focusedPoint && (
            <div className="px-4 py-2 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: focusedPoint.color }}
                />
                <span className="font-semibold text-slate-900 truncate">{focusedPoint.site.name}</span>
                <span className="text-slate-500 hidden sm:inline">·</span>
                <span className="text-slate-600 truncate hidden sm:inline">
                  {focusedPoint.site.stage}
                </span>
              </div>
              <div className="font-mono tabular-nums text-slate-600 flex items-center gap-3 shrink-0">
                <span>
                  {focusedPoint.lat.toFixed(5)}, {focusedPoint.lon.toFixed(5)}
                </span>
                {focusedPoint.distanceFromSelectedKm !== null && (
                  <span className="text-[#C2410C] font-semibold">
                    {focusedPoint.distanceFromSelectedKm} км от выбранного
                  </span>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Stage Legend & Unmapped Sites chips */}
      <div className="px-4 py-2.5 bg-white flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {LEGEND_STAGES.filter((st) => includeCompleted || st !== 'Завершён').map((st) => (
            <span key={st} className="inline-flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: getStagePinColor(st) }}
              />
              <span>{st}</span>
            </span>
          ))}
        </div>

        {projection.unmappedSites.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-500">Без GPS:</span>
            {projection.unmappedSites.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSite(s.id)}
                className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors truncate max-w-[160px]"
              >
                {s.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

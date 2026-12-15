import React from 'react';

export type CalculatorTabId =
  | 'masonry'
  | 'foundation'
  | 'screed'
  | 'concrete'
  | 'roofing'
  | 'drywall'
  | 'finishing'
  | 'tile'
  | 'timber'
  | 'lighting';

interface BlueprintDiagramProps {
  mode: CalculatorTabId;
  primaryLabel: string;
  secondaryLabel: string;
  tertiaryLabel?: string;
  metaText: string;
  lightingGrid?: { rows: number; cols: number; count: number };
  foundationType?: 'strip' | 'slab';
  roofGeometry?: 'gable' | 'single_slope';
}

export const BlueprintDiagram: React.FC<BlueprintDiagramProps> = ({
  mode,
  primaryLabel,
  secondaryLabel,
  tertiaryLabel,
  metaText,
  lightingGrid,
  foundationType = 'strip',
  roofGeometry = 'gable',
}) => {
  return (
    <div
      data-testid="blueprint-diagram"
      className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
        <span className="font-medium text-slate-700">Схема объекта и габариты</span>
        <span className="font-mono tabular-nums">{metaText}</span>
      </div>

      <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-md p-3 flex items-center justify-center">
        <svg
          viewBox="0 0 360 150"
          className="w-full max-w-[360px] h-[136px]"
          role="img"
          aria-label={`Схема: ${metaText}`}
        >
          <defs>
            <pattern id="grid20" width="20" height="20" patternUnits="userSpaceOnUse">
              <path
                d="M 20 0 L 0 0 0 20"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="0.7"
              />
            </pattern>
            <pattern id="hatch" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
              <line x1="0" y1="0" x2="0" y2="8" stroke="#CBD5E1" strokeWidth="1.2" />
            </pattern>
          </defs>

          <rect width="360" height="150" fill="url(#grid20)" />

          {mode === 'masonry' && (
            <g>
              {/* Wall outline */}
              <rect x="48" y="24" width="244" height="92" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
              {/* Masonry courses */}
              {[42, 60, 78, 96].map((y) => (
                <line key={y} x1="48" y1={y} x2="292" y2={y} stroke="#CBD5E1" strokeWidth="1" />
              ))}
              {[96, 144, 192, 240].map((x) => (
                <line key={x} x1={x} y1="24" x2={x} y2="116" stroke="#E2E8F0" strokeWidth="1" />
              ))}
              {/* Opening */}
              <rect x="142" y="42" width="56" height="48" fill="#F1F5F9" stroke="#64748B" strokeWidth="1.2" strokeDasharray="3 2" />
              <text x="170" y="70" textAnchor="middle" className="fill-slate-500 text-[9px] font-mono">
                Проём
              </text>
              {/* Dimension lines */}
              <line x1="48" y1="132" x2="292" y2="132" stroke="#1D4ED8" strokeWidth="1.2" />
              <line x1="48" y1="126" x2="48" y2="138" stroke="#1D4ED8" strokeWidth="1.2" />
              <line x1="292" y1="126" x2="292" y2="138" stroke="#1D4ED8" strokeWidth="1.2" />
              <text x="170" y="144" textAnchor="middle" className="fill-[#1D4ED8] text-[10px] font-mono font-medium">
                {primaryLabel}
              </text>
              <line x1="312" y1="24" x2="312" y2="116" stroke="#1D4ED8" strokeWidth="1.2" />
              <line x1="306" y1="24" x2="318" y2="24" stroke="#1D4ED8" strokeWidth="1.2" />
              <line x1="306" y1="116" x2="318" y2="116" stroke="#1D4ED8" strokeWidth="1.2" />
              <text x="336" y="73" textAnchor="middle" className="fill-[#1D4ED8] text-[10px] font-mono font-medium">
                {secondaryLabel}
              </text>
            </g>
          )}

          {mode === 'foundation' && (
            <g>
              {foundationType === 'strip' ? (
                <>
                  {/* Strip foundation plan (left) + cross-section (right) */}
                  <rect x="34" y="20" width="166" height="94" fill="none" stroke="#1E293B" strokeWidth="1.6" />
                  <rect x="46" y="32" width="142" height="70" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.2" />
                  <rect x="34" y="20" width="166" height="12" fill="url(#hatch)" />
                  <rect x="34" y="102" width="166" height="12" fill="url(#hatch)" />
                  <rect x="34" y="32" width="12" height="70" fill="url(#hatch)" />
                  <rect x="188" y="32" width="12" height="70" fill="url(#hatch)" />
                  {/* Inner load-bearing strip */}
                  <rect x="112" y="32" width="10" height="70" fill="url(#hatch)" stroke="#1E293B" strokeWidth="1" />
                  {/* Cross section callout on right */}
                  <rect x="242" y="26" width="44" height="84" fill="url(#hatch)" stroke="#1E293B" strokeWidth="1.5" />
                  <circle cx="250" cy="36" r="2.3" fill="#C2410C" />
                  <circle cx="278" cy="36" r="2.3" fill="#C2410C" />
                  <circle cx="250" cy="100" r="2.3" fill="#C2410C" />
                  <circle cx="278" cy="100" r="2.3" fill="#C2410C" />
                  <line x1="250" y1="36" x2="250" y2="100" stroke="#C2410C" strokeWidth="1" strokeDasharray="3 2" />
                  <line x1="278" y1="36" x2="278" y2="100" stroke="#C2410C" strokeWidth="1" strokeDasharray="3 2" />
                  <text x="117" y="132" textAnchor="middle" className="fill-[#1D4ED8] text-[10px] font-mono font-medium">
                    {primaryLabel}
                  </text>
                  <text x="264" y="132" textAnchor="middle" className="fill-[#1D4ED8] text-[10px] font-mono font-medium">
                    {secondaryLabel}
                  </text>
                  {tertiaryLabel && (
                    <text x="322" y="70" textAnchor="middle" className="fill-slate-700 text-[9px] font-mono">
                      {tertiaryLabel}
                    </text>
                  )}
                </>
              ) : (
                <>
                  {/* Monolithic slab isometric + stiffening ribs */}
                  <polygon points="48,50 264,50 302,28 86,28" fill="#F1F5F9" stroke="#1E293B" strokeWidth="1.4" />
                  <rect x="48" y="50" width="216" height="36" fill="url(#hatch)" stroke="#1E293B" strokeWidth="1.5" />
                  <polygon points="264,50 302,28 302,64 264,86" fill="#E2E8F0" stroke="#1E293B" strokeWidth="1.4" />
                  {/* Rib hints */}
                  <rect x="48" y="86" width="26" height="14" fill="url(#hatch)" stroke="#1E293B" strokeWidth="1.2" />
                  <rect x="238" y="86" width="26" height="14" fill="url(#hatch)" stroke="#1E293B" strokeWidth="1.2" />
                  {/* Double rebar mesh */}
                  <line x1="56" y1="60" x2="256" y2="60" stroke="#C2410C" strokeWidth="1.1" strokeDasharray="4 2" />
                  <line x1="56" y1="76" x2="256" y2="76" stroke="#C2410C" strokeWidth="1.1" strokeDasharray="4 2" />
                  <text x="175" y="124" textAnchor="middle" className="fill-[#1D4ED8] text-[10px] font-mono font-medium">
                    {primaryLabel} · {secondaryLabel}{tertiaryLabel ? ` (${tertiaryLabel})` : ''}
                  </text>
                </>
              )}
            </g>
          )}

          {mode === 'concrete' && (
            <g>
              {/* Concrete slab / strip cross-section */}
              <polygon points="55,54 275,54 305,34 85,34" fill="#F1F5F9" stroke="#1E293B" strokeWidth="1.4" />
              <rect x="55" y="54" width="220" height="46" fill="url(#hatch)" stroke="#1E293B" strokeWidth="1.5" />
              <polygon points="275,54 305,34 305,80 275,100" fill="#E2E8F0" stroke="#1E293B" strokeWidth="1.4" />
              {/* Rebar dots */}
              {[75, 125, 175, 225, 258].map((x) => (
                <circle key={x} cx={x} cy="72" r="2.2" fill="#C2410C" />
              ))}
              <line x1="65" y1="72" x2="265" y2="72" stroke="#C2410C" strokeWidth="1" strokeDasharray="4 2" />
              {/* Labels */}
              <text x="165" y="120" textAnchor="middle" className="fill-[#1D4ED8] text-[10px] font-mono font-medium">
                {primaryLabel} · {secondaryLabel}
              </text>
              {tertiaryLabel && (
                <text x="328" y="64" textAnchor="middle" className="fill-slate-700 text-[10px] font-mono">
                  {tertiaryLabel}
                </text>
              )}
            </g>
          )}

          {mode === 'drywall' && (
            <g>
              {/* Frame studs */}
              <rect x="50" y="24" width="240" height="92" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
              {[90, 130, 170, 210, 250].map((x) => (
                <rect key={x} x={x} y="24" width="4" height="92" fill="#94A3B8" />
              ))}
              {/* Mineral wool pattern */}
              <rect x="54" y="28" width="36" height="84" fill="#FEF3C7" opacity="0.65" />
              <rect x="94" y="28" width="36" height="84" fill="#FEF3C7" opacity="0.65" />
              {/* Front GKL sheet */}
              <rect x="134" y="28" width="116" height="84" fill="#E2E8F0" opacity="0.85" stroke="#475569" strokeWidth="1" />
              <text x="192" y="72" textAnchor="middle" className="fill-slate-700 text-[9px] font-mono">
                Лист ГКЛ 1200 мм
              </text>
              <text x="170" y="136" textAnchor="middle" className="fill-[#1D4ED8] text-[10px] font-mono font-medium">
                {primaryLabel} · {secondaryLabel}
              </text>
            </g>
          )}

          {mode === 'finishing' && (
            <g>
              {/* Room perspective box */}
              <rect x="70" y="26" width="220" height="86" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
              <line x1="70" y1="26" x2="105" y2="48" stroke="#94A3B8" strokeWidth="1" />
              <line x1="290" y1="26" x2="255" y2="48" stroke="#94A3B8" strokeWidth="1" />
              <line x1="70" y1="112" x2="105" y2="92" stroke="#94A3B8" strokeWidth="1" />
              <line x1="290" y1="112" x2="255" y2="92" stroke="#94A3B8" strokeWidth="1" />
              <rect x="105" y="48" width="150" height="44" fill="#F8FAFC" stroke="#64748B" strokeWidth="1" />
              {/* Beacons */}
              {[135, 180, 225].map((x) => (
                <line key={x} x1={x} y1="48" x2={x} y2="92" stroke="#EA580C" strokeWidth="1.2" strokeDasharray="2 2" />
              ))}
              <text x="180" y="134" textAnchor="middle" className="fill-[#1D4ED8] text-[10px] font-mono font-medium">
                {primaryLabel} · {secondaryLabel}
              </text>
            </g>
          )}

          {mode === 'tile' && (
            <g>
              <rect x="76" y="20" width="208" height="96" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
              {[44, 68, 92].map((y) => (
                <line key={y} x1="76" y1={y} x2="284" y2={y} stroke="#CBD5E1" strokeWidth="1.2" />
              ))}
              {[110, 145, 180, 215, 250].map((x) => (
                <line key={x} x1={x} y1="20" x2={x} y2="116" stroke="#CBD5E1" strokeWidth="1.2" />
              ))}
              <rect x="110" y="44" width="35" height="24" fill="#EA580C" fillOpacity="0.12" stroke="#EA580C" strokeWidth="1.2" />
              <text x="180" y="136" textAnchor="middle" className="fill-[#1D4ED8] text-[10px] font-mono font-medium">
                {primaryLabel} · Плитка {secondaryLabel}
              </text>
            </g>
          )}

          {mode === 'timber' && (
            <g>
              {/* Joists / rafters array */}
              <rect x="52" y="34" width="256" height="72" fill="#FEFCE8" fillOpacity="0.4" stroke="#94A3B8" strokeWidth="1" strokeDasharray="3 3" />
              {[66, 108, 150, 192, 234, 276].map((x) => (
                <rect key={x} x={x} y="26" width="12" height="88" fill="#FDE68A" stroke="#92400E" strokeWidth="1.2" />
              ))}
              {/* Spacing indicator */}
              <line x1="78" y1="68" x2="108" y2="68" stroke="#1D4ED8" strokeWidth="1.3" />
              <text x="180" y="136" textAnchor="middle" className="fill-[#1D4ED8] text-[10px] font-mono font-medium">
                {primaryLabel} · {secondaryLabel}
              </text>
            </g>
          )}

          {mode === 'lighting' && (() => {
            const cols = Math.min(8, Math.max(1, lightingGrid?.cols ?? 3));
            const rows = Math.min(6, Math.max(1, lightingGrid?.rows ?? 2));
            const totalTarget = lightingGrid?.count ?? cols * rows;
            const roomX = 64;
            const roomY = 20;
            const roomW = 232;
            const roomH = 96;
            const points: Array<{ cx: number; cy: number; idx: number }> = [];
            let idx = 0;
            for (let r = 0; r < rows; r++) {
              for (let c = 0; c < cols; c++) {
                idx++;
                if (idx <= totalTarget) {
                  points.push({
                    cx: roomX + ((c + 0.5) / cols) * roomW,
                    cy: roomY + ((r + 0.5) / rows) * roomH,
                    idx,
                  });
                }
              }
            }

            return (
              <g>
                <rect
                  x={roomX}
                  y={roomY}
                  width={roomW}
                  height={roomH}
                  fill="#FFFFFF"
                  stroke="#1E293B"
                  strokeWidth="1.5"
                />
                {/* Wiring bus lines across rows */}
                {Array.from({ length: rows }).map((_, r) => {
                  const y = roomY + ((r + 0.5) / rows) * roomH;
                  return (
                    <line
                      key={`bus-${r}`}
                      x1={roomX + 12}
                      y1={y}
                      x2={roomX + roomW - 12}
                      y2={y}
                      stroke="#CBD5E1"
                      strokeWidth="1"
                      strokeDasharray="3 2"
                    />
                  );
                })}
                {/* Luminaires */}
                {points.map((pt) => (
                  <g key={`lamp-${pt.idx}`}>
                    <circle cx={pt.cx} cy={pt.cy} r="10" fill="#FEF3C7" opacity="0.85" />
                    <circle
                      cx={pt.cx}
                      cy={pt.cy}
                      r="4.5"
                      fill="#EA580C"
                      stroke="#FFFFFF"
                      strokeWidth="1.2"
                    />
                  </g>
                ))}
                <text x="180" y="136" textAnchor="middle" className="fill-[#1D4ED8] text-[10px] font-mono font-medium">
                  {primaryLabel} · {secondaryLabel}
                </text>
              </g>
            );
          })()}

          {mode === 'roofing' && (
            <g>
              {roofGeometry === 'gable' ? (
                <>
                  {/* Gable roof profile + sheet overlap callout */}
                  <polygon points="48,96 180,28 312,96" fill="url(#hatch)" stroke="#1E293B" strokeWidth="1.6" />
                  <line x1="36" y1="102" x2="180" y2="28" stroke="#C2410C" strokeWidth="2.2" />
                  <line x1="180" y1="28" x2="324" y2="102" stroke="#C2410C" strokeWidth="2.2" />
                  {/* Ridge & eaves baseline */}
                  <line x1="48" y1="96" x2="312" y2="96" stroke="#64748B" strokeWidth="1.2" strokeDasharray="4 2" />
                  <line x1="180" y1="28" x2="180" y2="96" stroke="#94A3B8" strokeWidth="1" strokeDasharray="3 2" />
                  {/* Angle arc */}
                  <path d="M 88 96 A 40 40 0 0 0 82 78" fill="none" stroke="#1D4ED8" strokeWidth="1.3" />
                  <text x="180" y="128" textAnchor="middle" className="fill-[#1D4ED8] text-[10px] font-mono font-medium">
                    {primaryLabel} · {secondaryLabel}
                  </text>
                  {tertiaryLabel && (
                    <text x="180" y="142" textAnchor="middle" className="fill-slate-600 text-[9px] font-mono">
                      {tertiaryLabel}
                    </text>
                  )}
                </>
              ) : (
                <>
                  {/* Single-slope roof profile */}
                  <polygon points="54,96 54,68 306,32 306,96" fill="url(#hatch)" stroke="#1E293B" strokeWidth="1.5" />
                  <line x1="38" y1="70" x2="322" y2="30" stroke="#C2410C" strokeWidth="2.2" />
                  <line x1="54" y1="68" x2="306" y2="68" stroke="#94A3B8" strokeWidth="1" strokeDasharray="3 2" />
                  <path d="M 105 68 A 48 48 0 0 0 102 60" fill="none" stroke="#1D4ED8" strokeWidth="1.3" />
                  <text x="180" y="124" textAnchor="middle" className="fill-[#1D4ED8] text-[10px] font-mono font-medium">
                    {primaryLabel} · {secondaryLabel}
                  </text>
                  {tertiaryLabel && (
                    <text x="180" y="139" textAnchor="middle" className="fill-slate-600 text-[9px] font-mono">
                      {tertiaryLabel}
                    </text>
                  )}
                </>
              )}
            </g>
          )}

          {mode === 'screed' && (
            <g>
              {/* Side walls & floor slab substrate */}
              <rect x="34" y="26" width="16" height="84" fill="#CBD5E1" stroke="#475569" strokeWidth="1.2" />
              <rect x="310" y="26" width="16" height="84" fill="#CBD5E1" stroke="#475569" strokeWidth="1.2" />
              <rect x="34" y="96" width="292" height="14" fill="#94A3B8" stroke="#475569" strokeWidth="1.2" />
              {/* Damper tape along left and right wall perimeter */}
              <rect x="50" y="42" width="7" height="54" fill="#FDE68A" stroke="#D97706" strokeWidth="1" />
              <rect x="303" y="42" width="7" height="54" fill="#FDE68A" stroke="#D97706" strokeWidth="1" />
              {/* Screed mortar layer */}
              <rect x="57" y="54" width="246" height="42" fill="url(#hatch)" stroke="#1E293B" strokeWidth="1.5" />
              {/* Underlayment line */}
              <line x1="57" y1="94" x2="303" y2="94" stroke="#1D4ED8" strokeWidth="1.5" />
              {/* Welded reinforcing mesh inside screed */}
              <line x1="65" y1="74" x2="295" y2="74" stroke="#C2410C" strokeWidth="1.3" strokeDasharray="5 2" />
              {[82, 122, 162, 202, 242, 282].map((x) => (
                <circle key={x} cx={x} cy="74" r="2.2" fill="#C2410C" />
              ))}
              {/* Callouts */}
              <text x="86" y="42" textAnchor="start" className="fill-amber-700 text-[8.5px] font-mono">
                Демпферная лента
              </text>
              <text x="180" y="66" textAnchor="middle" className="fill-slate-800 text-[8.5px] font-mono">
                Пескобетон + сетка
              </text>
              <text x="180" y="128" textAnchor="middle" className="fill-[#1D4ED8] text-[10px] font-mono font-medium">
                {primaryLabel} · {secondaryLabel}{tertiaryLabel ? ` · ${tertiaryLabel}` : ''}
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};

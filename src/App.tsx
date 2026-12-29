import React, { useState, useEffect, Suspense, lazy } from 'react';
import { CalculatorView } from './components/CalculatorView';
import { EstimateDrawer } from './components/EstimateDrawer';

const HouseProjectView = lazy(() =>
  import('./components/HouseProjectView').then((m) => ({ default: m.HouseProjectView }))
);
const GuidesView = lazy(() =>
  import('./components/GuidesView').then((m) => ({ default: m.GuidesView }))
);
const LifehacksView = lazy(() =>
  import('./components/LifehacksView').then((m) => ({ default: m.LifehacksView }))
);
const MaterialsReferenceView = lazy(() =>
  import('./components/MaterialsReferenceView').then((m) => ({ default: m.MaterialsReferenceView }))
);
const SitesView = lazy(() =>
  import('./components/SitesView').then((m) => ({ default: m.SitesView }))
);
const NotesView = lazy(() =>
  import('./components/NotesView').then((m) => ({ default: m.NotesView }))
);
import { EstimatePrintSheet } from './components/EstimatePrintSheet';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ErrorBoundary } from './components/ErrorBoundary';
import type { CalculatorTabId } from './components/BlueprintDiagram';
import type { ConstructionSite, SavedEstimateBlock } from './types/estimate';
import type { FieldNote } from './types/notes';
import type { ConstructionGuide } from './data/guidesData';
import type { AnalyzedHouseProject, HouseProjectParams } from './utils/houseProjectPricing';
import { buildWorkspaceBackupJson, parseWorkspaceBackupJson } from './utils/backupExport';
import { downloadTextFile } from './utils/estimateExport';
import { DEFAULT_FIELD_NOTES, sanitizeNotesList } from './utils/notesStorage';

type MainSection = 'calculator' | 'house' | 'guides' | 'lifehacks' | 'reference' | 'sites' | 'notes';

const ESTIMATE_STORAGE_KEY = 'stroybaza_estimate_v1';
const SAVED_GUIDES_STORAGE_KEY = 'stroybaza_saved_guides_v1';
const COMPLETED_STEPS_STORAGE_KEY = 'stroybaza_completed_steps_v1';
const SITES_STORAGE_KEY = 'stroybaza_sites_v1';
const HOUSE_PROJECT_STORAGE_KEY = 'stroybaza_house_project_v1';
const NOTES_STORAGE_KEY = 'stroybaza_notes_v1';

const DEFAULT_HOUSE_PARAMS: HouseProjectParams = {
  projectName: 'Жилой дом 10×12 м',
  areaM2: 120,
  floors: '1',
  wallMaterial: 'gasblock',
  foundationType: 'slab',
  roofType: 'metal_tile',
  finishLevel: 'whitebox',
  regionTier: 'regional',
  executionMode: 'self_build',
};

const DEFAULT_SITES: ConstructionSite[] = [
  {
    id: 'site-demo-1',
    name: 'Загородный дом — участок №12',
    address: 'Московская обл., д. Покровское, ул. Лесная, уч. 12',
    coordinates: '55.83420, 36.91250',
    stage: 'Коробка и кровля',
    notes: 'Заезд для грузового транспорта со стороны сосновой просеки (ширина ворот 3.8 м). Доставка материалов по будням с 09:00 до 17:00.',
    estimates: [
      {
        id: 'est-seed-1',
        title: 'Несущие стены 1-го этажа (газобетон D400)',
        objectTypeLabel: 'Кирпич и блоки',
        dimensionsSummary: '32×3.0 м, толщина 300 мм',
        createdAt: '2026-12-01T09:00:00.000Z',
        lines: [
          {
            name: 'Газоблок несущий (600×300×250 мм)',
            quantity: 580,
            unit: 'шт.',
            note: '15 подд., запас 5%',
          },
          {
            name: 'Клей для газобетона',
            quantity: 28,
            unit: 'меш. (25 кг)',
            note: 'всего 690 кг',
          },
          {
            name: 'Арматура Ø8 мм (штроба)',
            quantity: 256,
            unit: 'пог. м',
            note: 'армирование каждый 3-й ряд',
          },
        ],
      },
    ],
    updatedAt: '2026-12-01T09:00:00.000Z',
  },
];

const NAV_ITEMS: Array<{ id: MainSection; label: string }> = [
  { id: 'calculator', label: 'Калькулятор' },
  { id: 'house', label: 'Проект дома' },
  { id: 'guides', label: 'Инструкции' },
  { id: 'lifehacks', label: 'Лайфхаки' },
  { id: 'reference', label: 'Справочник' },
  { id: 'sites', label: 'Объекты' },
  { id: 'notes', label: 'Заметки' },
];

export default function App() {
  const [section, setSection] = useState<MainSection>('calculator');
  const [calcTab, setCalcTab] = useState<CalculatorTabId>('masonry');
  const [isEstimateOpen, setIsEstimateOpen] = useState(false);

  const [estimateItems, setEstimateItems] = useState<SavedEstimateBlock[]>(() => {
    try {
      const raw = localStorage.getItem(ESTIMATE_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedEstimateBlock[]) : [];
    } catch {
      return [];
    }
  });

  const [sites, setSites] = useState<ConstructionSite[]>(() => {
    try {
      const raw = localStorage.getItem(SITES_STORAGE_KEY);
      return raw !== null ? (JSON.parse(raw) as ConstructionSite[]) : DEFAULT_SITES;
    } catch {
      return DEFAULT_SITES;
    }
  });

  const [savedGuides, setSavedGuides] = useState<ConstructionGuide[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_GUIDES_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as ConstructionGuide[]) : [];
    } catch {
      return [];
    }
  });

  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(COMPLETED_STEPS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const [notes, setNotes] = useState<FieldNote[]>(() => {
    try {
      const raw = localStorage.getItem(NOTES_STORAGE_KEY);
      if (raw !== null) {
        return sanitizeNotesList(JSON.parse(raw));
      }
      return DEFAULT_FIELD_NOTES;
    } catch {
      return DEFAULT_FIELD_NOTES;
    }
  });

  const [houseState, setHouseState] = useState<{
    params: HouseProjectParams;
    analysis: AnalyzedHouseProject | null;
    completedStepMap: Record<string, boolean>;
    actualStepCosts: Record<string, number>;
  }>(() => {
    try {
      const raw = localStorage.getItem(HOUSE_PROJECT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          params?: HouseProjectParams;
          analysis?: AnalyzedHouseProject | null;
          completedStepMap?: Record<string, boolean>;
          actualStepCosts?: Record<string, number>;
        };
        return {
          params: parsed.params ?? DEFAULT_HOUSE_PARAMS,
          analysis: parsed.analysis ?? null,
          completedStepMap: parsed.completedStepMap ?? {},
          actualStepCosts: parsed.actualStepCosts ?? {},
        };
      }
    } catch {
      // Ignore parse errors
    }
    return {
      params: DEFAULT_HOUSE_PARAMS,
      analysis: null,
      completedStepMap: {},
      actualStepCosts: {},
    };
  });

  const [printPayload, setPrintPayload] = useState<{
    items: SavedEstimateBlock[];
    siteName?: string;
    address?: string;
    notes?: string;
  }>({ items: [] });

  useEffect(() => {
    try {
      localStorage.setItem(ESTIMATE_STORAGE_KEY, JSON.stringify(estimateItems));
    } catch {
      // Ignore quota errors
    }
  }, [estimateItems]);

  useEffect(() => {
    try {
      localStorage.setItem(SITES_STORAGE_KEY, JSON.stringify(sites));
    } catch {
      // Ignore quota errors
    }
  }, [sites]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_GUIDES_STORAGE_KEY, JSON.stringify(savedGuides));
    } catch {
      // Ignore quota errors
    }
  }, [savedGuides]);

  useEffect(() => {
    try {
      localStorage.setItem(COMPLETED_STEPS_STORAGE_KEY, JSON.stringify(completedSteps));
    } catch {
      // Ignore quota errors
    }
  }, [completedSteps]);

  useEffect(() => {
    try {
      localStorage.setItem(HOUSE_PROJECT_STORAGE_KEY, JSON.stringify(houseState));
    } catch {
      // Ignore quota errors
    }
  }, [houseState]);

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
    } catch {
      // Ignore quota errors
    }
  }, [notes]);

  useEffect(() => {
    const handleStorageSync = (e: StorageEvent) => {
      if (!e.key || e.newValue === null) return;
      try {
        if (e.key === ESTIMATE_STORAGE_KEY) {
          setEstimateItems(JSON.parse(e.newValue) as SavedEstimateBlock[]);
        } else if (e.key === SITES_STORAGE_KEY) {
          setSites(JSON.parse(e.newValue) as ConstructionSite[]);
        } else if (e.key === SAVED_GUIDES_STORAGE_KEY) {
          setSavedGuides(JSON.parse(e.newValue) as ConstructionGuide[]);
        } else if (e.key === COMPLETED_STEPS_STORAGE_KEY) {
          setCompletedSteps(JSON.parse(e.newValue) as Record<string, boolean>);
        } else if (e.key === NOTES_STORAGE_KEY) {
          setNotes(sanitizeNotesList(JSON.parse(e.newValue)));
        } else if (e.key === HOUSE_PROJECT_STORAGE_KEY) {
          const parsed = JSON.parse(e.newValue) as {
            params?: HouseProjectParams;
            analysis?: AnalyzedHouseProject | null;
            completedStepMap?: Record<string, boolean>;
            actualStepCosts?: Record<string, number>;
          };
          setHouseState({
            params: parsed.params ?? DEFAULT_HOUSE_PARAMS,
            analysis: parsed.analysis ?? null,
            completedStepMap: parsed.completedStepMap ?? {},
            actualStepCosts: parsed.actualStepCosts ?? {},
          });
        }
      } catch {
        // Ignore malformed external tab payloads
      }
    };
    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, []);

  const handleExportBackup = () => {
    const json = buildWorkspaceBackupJson({
      estimateItems,
      sites,
      savedGuides,
      completedSteps,
      houseState,
      notes,
    });
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`stroybaza-backup-${dateStamp}.json`, json, 'application/json;charset=utf-8');
  };

  const handleImportBackup = (rawText: string): { ok: true } | { ok: false; error: string } => {
    const result = parseWorkspaceBackupJson(rawText, DEFAULT_HOUSE_PARAMS);
    if (!result.ok) return result;
    setEstimateItems(result.data.estimateItems);
    setSites(result.data.sites);
    setSavedGuides(result.data.savedGuides);
    setCompletedSteps(result.data.completedSteps);
    setHouseState({
      params: result.data.houseState.params,
      analysis: result.data.houseState.analysis,
      completedStepMap: result.data.houseState.completedStepMap,
      actualStepCosts: result.data.houseState.actualStepCosts ?? {},
    });
    if (result.data.notes !== undefined) {
      setNotes(result.data.notes);
    }
    return { ok: true };
  };

  const handleAddToEstimate = (block: Omit<SavedEstimateBlock, 'id' | 'createdAt'>) => {
    const newItem: SavedEstimateBlock = {
      ...block,
      id: `est-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    setEstimateItems((prev) => [newItem, ...prev]);
  };

  const handleRemoveEstimateItem = (id: string) => {
    setEstimateItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearEstimate = () => {
    setEstimateItems([]);
  };

  const handleCreateSite = (siteData: Omit<ConstructionSite, 'id' | 'updatedAt'>): string => {
    const id = `site-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newSite: ConstructionSite = {
      ...siteData,
      id,
      updatedAt: new Date().toISOString(),
    };
    setSites((prev) => [newSite, ...prev]);
    return id;
  };

  const handleUpdateSite = (
    id: string,
    patch: Partial<Omit<ConstructionSite, 'id'>>
  ) => {
    setSites((prev) =>
      prev.map((site) =>
        site.id === id ? { ...site, ...patch, updatedAt: new Date().toISOString() } : site
      )
    );
  };

  const handleDeleteSite = (id: string) => {
    setSites((prev) => prev.filter((site) => site.id !== id));
  };

  const handleAddNote = (note: FieldNote) => {
    setNotes((prev) => [note, ...prev]);
  };

  const handleUpdateNote = (id: string, patch: Partial<Omit<FieldNote, 'id' | 'createdAt'>>) => {
    setNotes((prev) =>
      prev.map((note) =>
        note.id === id ? { ...note, ...patch, updatedAt: patch.updatedAt ?? new Date().toISOString() } : note
      )
    );
  };

  const handleDeleteNote = (id: string) => {
    setNotes((prev) => prev.filter((note) => note.id !== id));
  };

  const handleAttachActiveEstimateToSite = (siteId: string) => {
    if (estimateItems.length === 0) return;
    setSites((prev) =>
      prev.map((site) => {
        if (site.id !== siteId) return site;
        const clonedBlocks = estimateItems.map((b) => ({
          ...b,
          id: `est-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        }));
        return {
          ...site,
          estimates: [...clonedBlocks, ...site.estimates],
          updatedAt: new Date().toISOString(),
        };
      })
    );
  };

  const handleLoadSiteEstimateToActive = (items: SavedEstimateBlock[]) => {
    const cloned = items.map((b) => ({
      ...b,
      id: `est-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    }));
    setEstimateItems(cloned);
  };

  const triggerPrint = (payload: {
    items: SavedEstimateBlock[];
    siteName?: string;
    address?: string;
    notes?: string;
  }) => {
    setPrintPayload(payload);
    setTimeout(() => {
      window.print();
    }, 60);
  };

  const handleSaveGuide = (guide: ConstructionGuide) => {
    setSavedGuides((prev) => {
      if (prev.some((g) => g.id === guide.id)) return prev;
      return [guide, ...prev];
    });
  };

  const handleRemoveSavedGuide = (id: string) => {
    setSavedGuides((prev) => prev.filter((g) => g.id !== id));
  };

  const handleToggleStep = (guideId: string, stepIndex: number) => {
    const key = `${guideId}:${stepIndex}`;
    setCompletedSteps((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleOpenCalculatorFromRef = (tab: CalculatorTabId) => {
    setCalcTab(tab);
    setSection('calculator');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <div className="min-h-screen flex flex-col bg-[#F6F7F8] text-[#111827] print:hidden">
        {/* Strict 3-zone Top Bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 pt-[max(env(safe-area-inset-top),var(--safe-area-inset-top,0px))] no-print">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
            {/* Zone 1: Single-line brand mark & wordmark */}
            <a
              href="#calculator"
              onClick={(e) => {
                e.preventDefault();
                setSection('calculator');
              }}
              className="flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              <img
                src="/icon.svg"
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-md shrink-0"
              />
              <span>СтройБаза</span>
            </a>

            {/* Zone 2: clean single-line navigation links */}
            <nav aria-label="Основные разделы" className="hidden md:flex items-center gap-5">
              {NAV_ITEMS.map((item) => {
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`text-sm font-medium py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[#C2410C] text-slate-900'
                        : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Install & primary estimate action */}
            <div className="shrink-0 flex items-center gap-2">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => setIsEstimateOpen(true)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 font-mono tabular-nums"
              >
                Моя смета ({estimateItems.length})
              </button>
            </div>
          </div>

          {/* Mobile navigation flex grid (wraps cleanly across 390px without clipping or orphan cells) */}
          <nav
            aria-label="Мобильная навигация"
            className="md:hidden border-t border-slate-100 px-2 py-1.5 flex flex-wrap gap-1"
          >
            {NAV_ITEMS.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex-1 min-w-[23%] px-2 py-1.5 rounded-md text-[11px] font-medium text-center whitespace-nowrap transition-colors ${
                    active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900 bg-slate-50/70'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <ErrorBoundary resetKey={section}>
            <Suspense
              fallback={
                <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
                  Загрузка раздела…
                </div>
              }
            >
              {section === 'calculator' && (
                <CalculatorView initialTab={calcTab} onAddToEstimate={handleAddToEstimate} />
              )}
              {section === 'house' && (
                <HouseProjectView
                  params={houseState.params}
                  analysis={houseState.analysis}
                  completedStepMap={houseState.completedStepMap}
                  actualStepCosts={houseState.actualStepCosts}
                  onChangeParams={(nextParams) =>
                    setHouseState((prev) => ({ ...prev, params: nextParams }))
                  }
                  onSetAnalysis={(nextAnalysis) =>
                    setHouseState((prev) => ({ ...prev, analysis: nextAnalysis }))
                  }
                  onToggleStepDone={(stepKey) =>
                    setHouseState((prev) => ({
                      ...prev,
                      completedStepMap: {
                        ...prev.completedStepMap,
                        [stepKey]: !prev.completedStepMap[stepKey],
                      },
                    }))
                  }
                  onChangeActualStepCost={(stepKey, amountRub) =>
                    setHouseState((prev) => ({
                      ...prev,
                      actualStepCosts: {
                        ...prev.actualStepCosts,
                        [stepKey]: Math.max(0, Math.round(amountRub)),
                      },
                    }))
                  }
                  onAddToEstimate={handleAddToEstimate}
                  onCreateSiteFromProject={(siteData) => {
                    handleCreateSite(siteData);
                  }}
                />
              )}
              {section === 'guides' && (
                <GuidesView
                  savedGuides={savedGuides}
                  completedSteps={completedSteps}
                  onSaveGuide={handleSaveGuide}
                  onRemoveSavedGuide={handleRemoveSavedGuide}
                  onToggleStep={handleToggleStep}
                />
              )}
              {section === 'lifehacks' && <LifehacksView />}
              {section === 'reference' && (
                <MaterialsReferenceView onOpenCalculator={handleOpenCalculatorFromRef} />
              )}
              {section === 'sites' && (
                <SitesView
                  sites={sites}
                  activeEstimateItems={estimateItems}
                  onCreateSite={handleCreateSite}
                  onUpdateSite={handleUpdateSite}
                  onDeleteSite={handleDeleteSite}
                  onAttachActiveEstimate={handleAttachActiveEstimateToSite}
                  onLoadSiteEstimateToActive={handleLoadSiteEstimateToActive}
                  onPrintSiteEstimate={(site) =>
                    triggerPrint({
                      items: site.estimates,
                      siteName: site.name,
                      address: site.address || site.coordinates,
                      notes: site.notes,
                    })
                  }
                  onGoToCalculator={() => setSection('calculator')}
                  onExportBackup={handleExportBackup}
                  onImportBackup={handleImportBackup}
                />
              )}
              {section === 'notes' && (
                <NotesView
                  notes={notes}
                  sites={sites}
                  onAddNote={handleAddNote}
                  onUpdateNote={handleUpdateNote}
                  onDeleteNote={handleDeleteNote}
                />
              )}
            </Suspense>
          </ErrorBoundary>
        </main>

        {/* Clean Quiet Footer */}
        <footer className="border-t border-slate-200 bg-white mt-auto pb-[max(env(safe-area-inset-bottom),var(--safe-area-inset-bottom,0px))] no-print">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <span>СтройБаза · Расчёт материалов, справочник ГОСТ и технологии ремонта</span>
            <span>Расчёты носят справочный характер · Всегда проверяйте несущие узлы проектом</span>
          </div>
        </footer>

        <EstimateDrawer
          isOpen={isEstimateOpen}
          onClose={() => setIsEstimateOpen(false)}
          items={estimateItems}
          sites={sites}
          onRemoveItem={handleRemoveEstimateItem}
          onClearAll={handleClearEstimate}
          onGoToCalculator={() => setSection('calculator')}
          onPrintEstimate={() => triggerPrint({ items: estimateItems })}
          onAttachToSite={handleAttachActiveEstimateToSite}
          onGoToSites={() => setSection('sites')}
        />
        <OfflineIndicator />
      </div>

      {/* Dedicated clean A4 print/PDF sheet */}
      <EstimatePrintSheet
        items={printPayload.items}
        siteName={printPayload.siteName}
        address={printPayload.address}
        notes={printPayload.notes}
      />
    </>
  );
}

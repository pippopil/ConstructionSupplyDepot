# СтройБаза — инженерный помощник по строительству и ремонту

**СтройБаза** — полнофункциональное веб- и мобильное (PWA + Android APK через Capacitor) приложение для расчёта строительных материалов, проектирования и оценки бюджета строительства дома с нуля, хранения объектов с привязанными сметами, оценки погодных условий для наружных работ и работы с технологическими инструкциями и справочником ГОСТ/ТУ.

> **Правило сопровождения документации:** данный файл служит одновременно **единственным источником для полного восстановления проекта с нуля** и **журналом всех изменений**. После любого изменения кода, конфигурации, зависимостей или инфраструктуры соответствующее описание обязательно добавляется в разделы ниже и в «Хронологию изменений».

---

## 1. Технологический стек и требования к окружению

### Системные требования
- **Веб / сервер разработки и сборки:** Node.js `>= 22` (в GitHub Actions для Capacitor CLI v9 используется Node.js `24`) и/или **Bun** (`bun.lock`).
- **Сборка Android APK (Capacitor):** JDK `21` (Temurin), Android SDK `platforms;android-37`, `build-tools;37.0.0`, `platform-tools`.
- **Ключи и внешние сервисы:**
  - `GEMINI_API_KEY` — серверный ключ `@google/genai` (для веб-поиска инструкций, советов, редких материалов и мультимодального разбора проектов домов).
  - Метеоданные и геокодинг работают без API-ключа через публичные эндпоинты **Open-Meteo** (`geocoding-api.open-meteo.com`, `api.open-meteo.com`) на стороне сервера.

### Зависимости и скрипты (`package.json`)
```json
{
  "name": "react-example",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "tsx server.ts",
    "start": "node server.ts",
    "build": "vite build",
    "build:android": "npm run build && (test -d android || npx cap add android) && npx cap sync android",
    "preview": "vite preview",
    "clean": "rm -rf dist server.js",
    "lint": "tsc --noEmit"
  },
  "dependencies": {
    "@capacitor/android": "^9.1.0",
    "@capacitor/cli": "^9.1.0",
    "@capacitor/core": "^9.1.0",
    "@google/genai": "^3.7.0",
    "@tailwindcss/vite": "^4.3.3",
    "@vitejs/plugin-react": "^6.1.1",
    "dotenv": "^17.2.3",
    "express": "^4.21.2",
    "html2canvas": "^1.4.1",
    "jspdf": "^4.2.1",
    "lucide-react": "^0.546.0",
    "motion": "^12.23.24",
    "react": "^19.0.1",
    "react-dom": "^19.0.1",
    "recharts": "^3.11.3",
    "vite": "^8.3.0",
    "vite-plugin-pwa": "^2.0.0"
  },
  "devDependencies": {
    "@types/node": "^22.14.0",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "autoprefixer": "^10.4.21",
    "esbuild": "^0.25.0",
    "tailwindcss": "^4.3.3",
    "tsx": "^4.21.0",
    "typescript": "^7.0.2",
    "@types/express": "^4.17.21"
  }
}
```

### Конфигурационные файлы проекта
- **`.env.example`** — шаблон переменных окружения:
  - `GEMINI_API_KEY` — серверный ключ Gemini API (добавляется в Secrets)
  - `APP_URL` — публичный origin веб-приложения (добавляется в CORS allowlist на сервере)
  - `VITE_API_BASE_URL` — опциональный внешний origin API (встраивается в клиентский бандл при сборке автономного Android APK; для веб/PWA оставляется пустым).
- **`tsconfig.json`** — `target: "ES2022"`, `module: "ESNext"`, `moduleResolution: "bundler"`, `jsx: "react-jsx"`, `types: ["vite/client", "vite-plugin-pwa/client"]`, `allowImportingTsExtensions: true`, `noEmit: true`, alias `@/* -> ./*`, `exclude: ["dist"]`.
- **`metadata.json`** — метаданные AI Studio: имя `"СтройБаза — помощник по стройке и ремонту"`, `majorCapabilities: ["MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API"]`.
- **`capacitor.config.json`** — `appId: "ru.stroybaza.app"`, `appName: "СтройБаза"`, `webDir: "dist"`, `server.androidScheme: "https"`, `android.allowMixedContent: false`, `android.backgroundColor: "#F6F7F8"`, `plugins.SystemBars` (`insetsHandling: "css"`, `style: "LIGHT"`, `hidden: false` для корректной передачи `--safe-area-inset-*` в Android WebView).
- **`.gitignore`** — стандартные исключения + `android/`, `release-artifacts/` (нативная папка `android` генерируется на этапе CI или локальной сборки `build:android`).

---

## 2. Полная структура каталогов и файлов

```text
/
├── .env.example                                 # Шаблон переменных окружения (GEMINI_API_KEY, APP_URL, VITE_API_BASE_URL)
├── .gitignore                                   # Исключения Git (node_modules, dist, android/, release-artifacts/)
├── .github/
│   └── workflows/
│       └── android-release.yml                  # CI/CD сборки Debug/Release APK и публикации GitHub Releases
├── ANDROID_GITHUB.md                            # Краткая памятка пользователю по установке PWA и сборке APK в GitHub
├── README.md                                    # Данная полная документация и хронология изменений
├── bun.lock                                     # Lockfile зависимостей Bun
├── capacitor.config.json                        # Конфигурация нативной обёртки Android (ru.stroybaza.app)
├── index.html                                   # HTML-точка входа: шрифты Google Fonts, PWA/iOS meta, OpenGraph
├── metadata.json                                # Манифест возможностей приложения
├── package.json                                 # Манифест пакетов и npm-скриптов
├── server.ts                                    # Express-сервер (порт 3000): API, Gemini, Open-Meteo, CORS, Vite middleware
├── tsconfig.json                                # Конфигурация TypeScript
├── vite.config.ts                               # Vite 8 + React + Tailwind v4 + VitePWA + копирование src/assets
├── public/                                      # Статические иконки PWA и Android launcher
│   ├── apple-touch-icon.png
│   ├── icon.svg
│   ├── icon-maskable.svg
│   ├── pwa-192x192.png
│   ├── pwa-512x512.png
│   └── pwa-maskable-512x512.png
└── src/
    ├── main.tsx                                 # Точка входа React + регистрация Service Worker (virtual:pwa-register)
    ├── index.css                                # Глобальные стили Tailwind v4 (@import "tailwindcss"), переменные шрифтов, @media print
    ├── App.tsx                                  # Главный каркас: шапка, 6 разделов, localStorage-персистентность, корзина и печать
    ├── assets/
    │   └── images/                              # Локальные растровые иллюстрации разделов «Инструкции» и «Справочник»
    │       ├── hero_construction_desk_1796395681227.jpg
    │       ├── materials_fasteners_kit_1796395682524.jpg
    │       ├── materials_mixes_paint_1796395682086.jpg
    │       └── materials_timber_masonry_1796395681922.jpg
    ├── types/
    │   └── estimate.ts                          # Интерфейсы SavedEstimateBlock, SiteStage, ConstructionSite
    ├── hooks/
    │   └── usePWAInstall.ts                     # Хуки usePWAInstall (beforeinstallprompt, iOS detection) и useOnlineStatus
    ├── data/
    │   ├── guidesData.ts                        # База из 6 пошаговых инструкций (CURATED_GUIDES)
    │   ├── lifehacksData.ts                     # 6 категорий и 10 сравнительных карточек (CONSTRUCTION_LIFEHACKS)
    │   └── materialsCatalog.ts                  # 7 категорий и 15 карточек ГОСТ/ТУ (MATERIAL_CATEGORIES, MATERIALS_CATALOG)
    ├── utils/
    │   ├── apiUrl.ts                            # Резолвер базового URL API для Web/PWA и определение автономного Capacitor APK
    │   ├── apiUrl.test.ts                       # Юнит-тесты apiUrl (3 теста)
    │   ├── calculators.ts                       # Инженерные формулы для 10 типов расчётов (включая фундамент, кровлю и стяжку пола)
    │   ├── calculators.test.ts                  # Юнит-тесты калькуляторов (14 тестов)
    │   ├── estimateExport.ts                    # Агрегация позиций, форматирование .txt, генерация имени файла и скачивание
    │   ├── estimateExport.test.ts               # Юнит-тесты экспорта сметы (3 теста)
    │   ├── estimatePdf.ts                       # Общий рендерер многостраничного A4 PDF (html2canvas + jsPDF в изолированном iframe) и шаблон сметы
    │   ├── estimatePdf.test.ts                  # Юнит-тесты HTML-шаблона PDF и экранирования (2 теста)
    │   ├── guideChecklistPdf.ts                 # Генерация печатного A4 PDF чек-листа приёмки работ по инструкции
    │   ├── guideChecklistPdf.test.ts            # Юнит-тесты HTML-шаблона чек-листа инструкции (1 тест)
    │   ├── houseProjectPricing.ts               # Калькулятор стоимости дома с нуля, дорожная карта и типы AI-разбора
    │   ├── houseProjectPricing.test.ts          # Юнит-тесты расчёта дома (3 теста)
    │   ├── projectFile.ts                       # Определение MIME мобильных файлов и локальный парсер текстовых ТЗ
    │   ├── projectFile.test.ts                  # Юнит-тесты определения MIME и локального разбора проектов (2 теста)
    │   ├── siteAnalytics.ts                     # Агрегация данных для круговой диаграммы Recharts в SitesView
    │   ├── siteAnalytics.test.ts                # Юнит-тесты аналитики объектов (2 теста)
    │   ├── siteMap.ts                           # Проекция GPS-координат активных объектов, масштаб и расстояния (Haversine)
    │   ├── siteMap.test.ts                      # Юнит-тесты проекции координатной карты объектов (3 теста)
    │   ├── unitConverter.ts                     # Конвертер строительных единиц (длина, площадь, объём/смеси, масса)
    │   ├── unitConverter.test.ts                # Юнит-тесты конвертера (3 теста)
    │   ├── weatherRules.ts                      # Парсер координат/адреса, коды WMO и правила бетонирования/наружных работ
    │   └── weatherRules.test.ts                 # Юнит-тесты метеоправил (4 теста)
    └── components/
        ├── BlueprintDiagram.tsx                 # SVG-схемы конструкций, фундамента, стяжки, кровли и раскладки светильников
        ├── CalculatorView.tsx                   # 10-вкладочный калькулятор материалов, фундамента, стяжки, кровли и освещения + конвертер
        ├── EstimateDrawer.tsx                   # Выдвижная панель «Моя смета» с привязкой к объектам, .txt, прямым скачиванием .pdf и печатью
        ├── EstimatePrintSheet.tsx               # Печатная A4-форма сметы (hidden print:block)
        ├── GuidesView.tsx                       # Раздел «Инструкции» с поиском, чеклистами, экспортом PDF чек-листа и генерацией через Gemini
        ├── HouseProjectView.tsx                 # Раздел «Проект дома»: загрузка чертежей/PDF, AI-разбор, цена и этапы
        ├── LifehacksView.tsx                    # Раздел «Лайфхаки»: карточки сравнений и «Спросить прораба»
        ├── MaterialsReferenceView.tsx           # Раздел «Справочник» ГОСТ/ТУ с фильтром, фото и переходом в калькулятор
        ├── PWAInstallButton.tsx                 # Кнопка «Установить» (Android/Desktop/iOS) и плашка OfflineIndicator
        ├── SitesCoordinateMap.tsx               # Интерактивная упрощённая SVG-карта активных объектов с зумом и расстояниями
        ├── SitesView.tsx                        # Раздел «Объекты»: карта координат, CRUD локаций, Recharts-диаграмма, погода Open-Meteo, сметы
        └── UnitConverterPanel.tsx               # Интерактивный конвертер строительных величин
```

---

## 3. Визуальная система и общие принципы интерфейса

### Палитра и типографика
- **Фон холста:** `#F6F7F8`, **поверхности карточек:** `#FFFFFF`, **основной текст:** `#111827`.
- **Акцент бренда (Terracotta Safety Orange):** `#C2410C` (hover `#9A3412`), **тёмный структурный сланец:** `#0F172A` (`bg-slate-900`), **инженерные выноски на чертежах:** `#1D4ED8`.
- **Шрифты (`index.html` + `src/index.css`):**
  - Заголовки (`.font-display`): `Manrope` (500–800)
  - Основной текст (`--font-sans`): `IBM Plex Sans` (400–600)
  - Числа, таблицы, сметы, координаты (`.font-mono`, `.tabular-nums`): `JetBrains Mono` (400–600)

### Адаптивная навигация и печать (`src/App.tsx`, `src/index.css`)
- **Десктопная шапка (`h-14`):** 3 зоны — логотип-эмблема `/icon.svg` + название «СтройБаза», горизонтальная навигация из 6 разделов (`Калькулятор`, `Проект дома`, `Инструкции`, `Лайфхаки`, `Справочник`, `Объекты`), правая группа (`PWAInstallButton` + кнопка `Моя смета (N)`).
- **Мобильная навигация (`< md`):** вынесена в отдельную нижнюю полосу шапки в виде **сетки `grid-cols-3 gap-1`** (2 строки по 3 кнопки), чтобы все 6 вкладок полностью помещались на ширине экрана `390px` без горизонтальной прокрутки и обрезки текста.
- **Системные отступы Android/iOS (`env(safe-area-inset-*)` + `--safe-area-inset-*`):** шапка, футер и `EstimateDrawer` используют `max(env(safe-area-inset-*), var(--safe-area-inset-*, 0px))` совместно с настройкой Capacitor `SystemBars.insetsHandling = "css"`, что полностью исключает наложение системного статус-бара на всех версиях Android WebView.
- **Печатная форма:** основной контейнер имеет `print:hidden` и классы `.no-print`, тогда как `EstimatePrintSheet` скрыт на экране (`hidden print:block`) и рендерит чистую A4-ведомость при вызове `window.print()`.

---

## 4. Подробная спецификация функциональных модулей

### 4.1. Инженерный калькулятор и конвертер (`CalculatorView.tsx`, `calculators.ts`, `BlueprintDiagram.tsx`, `UnitConverterPanel.tsx`)

Калькулятор содержит **10 вкладок (`CalculatorTabId`)**, переключение которых синхронизирует ввод, SVG-чертеж `BlueprintDiagram`, сводку расчёта и добавление блока в смету (`handleAddToEstimate`):

1. **`masonry` — Кирпич и блоки (`calculateMasonry`)**
   - Каталог `MASONRY_UNITS` (9 типоразмеров):
     - Кирпич `1NF` (250×120×65 мм, шов 10 мм, 420 шт./поддон, раствор 410 кг/м³)
     - Кирпич `1.4NF` (250×120×88 мм, 320 шт./поддон, 360 кг/м³)
     - Кирпич `2.1NF` (250×120×138 мм, 240 шт./поддон, 290 кг/м³)
     - Газобетон: 600×100×250 (120 шт./подд.), 600×200×250 (60 шт./подд.), 600×300×250 (40 шт./подд.), 600×400×250 (30 шт./подд.) — шов 2 мм, клей 25 кг/м³
     - Керамзитоблок 390×190×188 (60 шт./подд., шов 10 мм, раствор 210 кг/м³)
     - ПГП 667×80×500 (30 шт./подд., шов 2 мм, гипсовый клей 19 кг/м³)
   - Для кирпича выбирается толщина кладки (`0.5` = 120 мм / 1 слой, `1` = 250 мм / 2 слоя, `1.5` = 380 мм / 3 слоя, `2` = 510 мм / 4 слоя).
   - Вычисляет: чистую площадь за вычетом проёмов, объём кладки, количество штук с запасом, поддоны, мешки клея/раствора (25 кг), погонные метры армирования (каждый 3-й ряд для блоков или каждый 4-й для кирпича; 2 нитки при толщине ≥ 200 мм).

2. **`foundation` — Бетон фундамента (`calculateFoundationConcrete`)**
   - Отдельный специализированный модуль для расчёта бетона ленточных фундаментов и монолитных плит по габаритам и коэффициенту запаса **5–10%**:
   - **Ленточный фундамент (`strip`):** ввод габаритов внешнего контура (`Д × Ш`), суммарной длины внутренних несущих перемычек (`internalWallsLengthM`), ширины и высоты ленты (`см`). Автоматически вычисляет периметр `2 × (Д + Ш)`, общую погонную длину ленты и чистый объём бетона.
   - **Монолитная плита (`slab`):** ввод габаритов плиты (`Д × Ш × толщина`) и опциональных рёбер жёсткости (длина, ширина, выступ вниз).
   - **Коэффициент запаса (`reservePercent`, жёстко ограничен диапазоном `5–10%`):** быстрые пресеты `5%` (ровная опалубка), `7%` (стандарт), `10%` (заливка в грунт/потери) и ползунок с шагом `0.5%`.
   - **Марки бетона `М200 / М250 / М300 / М350`:** вычисляет объём с запасом, рекомендованный заказ кратно `0.5 м³`, число миксеров по `7 м³`, справочный состав для самомеса (ПЦ500 в мешках по 50 кг, песок, щебень, вода), арматуру А500С Ø12 мм и хомуты Ø8 мм, доску опалубки `25×150 мм` и техническую плёнку 200 мкм.

3. **`screed` — Стяжка пола (`calculateFloorScreed`, `SCREED_MIX_SPECS`, `SCREED_MESH_SPECS`)**
   - Специализированный модуль расчёта цементно-песчаной стяжки пола с учётом площади помещения, толщины слоя (`15–200 мм`, быстрые пресеты `30 / 50 / 70 мм`), армирующей сетки и демпферной ленты:
   - **Режимы ввода геометрии (`areaMode`):** прямой ввод площади `S (м²)` с настраиваемым периметром (`by_area`, по умолчанию `4 × √S`) или точный ввод длины и ширины комнаты `Д × Ш` (`by_dimensions`).
   - **Сухие смеси (`SCREED_MIX_SPECS`):** Пескобетон М300 (`1950 кг/м³`, вода `0.15 л/кг`), ЦПС М200 (`1850 кг/м³`), ЦПС М150 (`1800 кг/м³`), выбор фасовки (`25 / 40 / 50 кг`) и запаса (`0–15%`).
   - **Армирующая сетка (`SCREED_MESH_SPECS`):** карты `1×2 м` (`100×100 Ø3 мм`, `50×50 Ø3 мм`, `100×100 Ø4 мм` с нахлёстом `+12%` и фиксаторами-стульчиками `4 шт./м²`) или режим без сетки (фиброволокно).
   - **Демпферная лента и подготовка основания (`baseType`):** демпферная лента по периметру с запасом `+5%` (в пог. м и рулонах по `25 м`), а также разделительная плёнка ПЭ 150–200 мкм (`+15%` на перехлёст для плавающей стяжки `floating_film`) либо грунтовка глубокого проникновения (`0.25 л/м²` для контактной стяжки `bonded_primer`).

4. **`concrete` — Бетон и раствор (`calculateConcreteOrScreed`)**
   - Режимы: `slab` (монолитная плита), `strip_foundation` (ленточный фундамент), `screed` (стяжка пола).
   - Марки и рецептура `CONCRETE_RECIPES_PER_M3` (кг и л на 1 м³):
     - `M150`: цемент 220, песок 820, щебень 1180, вода 175
     - `M200`: 270 / 780 / 1160 / 180
     - `M250`: 325 / 740 / 1130 / 185
     - `M300`: 375 / 700 / 1100 / 190
   - Для стяжки считает сухую смесь ЦПС (~1900 кг/м³) в мешках по `25 | 40 | 50` кг и демпферную ленту по периметру (`+5%`).
   - Для плиты считает 2-слойную сетку арматуры с шагом 200×200 мм (`+5%`); для ленты — 4 продольных прута Ø12 мм (`+8%`) + поперечные хомуты с шагом 400 мм.

5. **`drywall` — Перегородки ГКЛ (`calculateDrywall`)**
   - Режимы: `partition_single` (2 слоя суммарно — по 1 с каждой стороны), `partition_double` (4 слоя), `lining` (облицовка 1 слой, без минваты).
   - Высота листа `2.5 | 3.0` м (ширина 1.2 м), шаг стоек `400 | 600` мм.
   - Вычисляет: листы ГКЛ, профили ПН 3 м и ПС 3 м, акустическую минвату (упаковки по 5.76 м²), саморезы ГКЛ (`28 шт./м²·слой`), «клопы», дюбель-гвозди, серпянку и шпаклёвку швов.

6. **`finishing` — Отделка, штукатурка и покраска (`calculatePlasterAndPaint`)**
   - Ввод размеров комнаты (`Д × Ш × В`), проёмы, флаг включения потолка, тип штукатурки (`gypsum` — 8.5 кг/м² на 10 мм; `cement` — 16 кг/м² на 10 мм), толщина слоя, число слоёв и укрывистость краски.
   - Считает: мешки штукатурки (30 кг), 3-метровые маяки (шаг ~1.4 м), финишную шпаклёвку (1.2 кг/м²), грунтовку (0.15 л/м²) и краску в литрах.

7. **`tile` — Плитка и клей (`calculateTile`)**
   - Раскладка `straight` или `diagonal` (автоматически добавляет `+5%` к запасу).
   - Клей ~4.5 кг/м² (`+5%`) в мешках по 25 кг, затирка по формуле `((L+W)/(L*W)) × 8 × joint × 1.6` (`+10%`), зажимы СВП/крестики (`4 шт.` на плитку).

8. **`timber` — Доска и брус (`calculateTimber`)**
   - Два режима: `volume_convert` (перевод м³ ↔ шт. и обратно для любого сечения) и `joists_or_rafters` (расчёт лаг/стропил с шагом `spacingMm` и опциональной обрешёткой 25×100 мм с шагом 300 мм).
   - Дополнительно считает площадь обработки, антисептик (0.25 л/м² на 2 слоя) и крепёж.

9. **`roofing` — Кровля и скаты (`calculateRoofing`, `ROOFING_PROFILES`)**
   - 5 профилей покрытий двух типов (`metal_tile` и `corrugated`): металлочерепица «Монтеррей» (1180/1100 мм), «Квинта / Каскад» (1150/1080 мм), профнастил С-20 (1150/1100 мм), С-21 (1051/1000 мм), НС-35 (1060/1000 мм).
   - Два режима ввода геометрии: **«По габаритам дома» (`by_footprint`)** (длина, ширина, карнизные свесы `см`, угол ската `5–65°`, двускатная `gable` или односкатная `single_slope` кровля) и **«По площади скатов» (`by_slope_area`)** (готовая площадь скатов + угол для подбора длины стропил и высоты конька).
   - Учитывает геометрический коэффициент ската `1 / cos(α)` и задаваемый процент продольного/подрезочного нахлёста (`overlapPercent`, быстрые пресеты 8%/12%/18%) на пару с рабочей vs полной шириной листа.
   - Вычисляет: площадь скатов, количество листов выбранной длины (`1.2–8 м`), общую площадь закупки, рулоны гидро-ветрозащитной мембраны (по 75 м² с перехлёстом 15%), кровельные саморезы 4.8×35 мм с EPDM-шайбой (`8 шт./м² + 10%`), 2-метровые коньковые, карнизные и ветровые планки, а также объём доски обрешётки 25×100 мм (шаг 350 мм) + контробрешётки 50×50 мм.

10. **`lighting` — Расчёт освещения помещения (`calculateLighting`, `ROOM_LIGHTING_PRESETS`)**
    - 8 пресетов помещений по СП 52.13330: Гостиная (150 лк), Спальня (150 лк), Кухня (200 лк), Детская (200 лк), Ванная IP44+ (150 лк), Кабинет (300 лк), Коридор (75 лк), Мастерская/гараж (300 лк).
    - Учитывает высоту потолка (`designHeight = max(0.8, H - 0.8)`), индекс помещения `i = S / (h × (L + W))`, отражение стен (`light` / `medium` / `dark`) для вычисления коэффициента использования `utilizationFactor`, коэффициент запаса `1.2`, световой поток (лм) и мощность (Вт) лампы.
    - Автоматически подбирает сбалансированную прямоугольную сетку светильников (`gridCols × gridRows`) и визуализирует её на чертеже `BlueprintDiagram`, а в смету добавляет светильники, кабель `ВВГнг-LS 3×1.5 мм²` и клеммы WAGO 221.

**Конвертер строительных единиц (`UnitConverterPanel.tsx`, `unitConverter.ts`)** расположен в нижней части раздела «Калькулятор» и поддерживает 4 категории:
- `length`: м, см, мм, ft (0.3048 м), in (0.0254 м), yd (0.9144 м).
- `area`: м², см², сотка (100 м²), sq ft (0.09290304 м²).
- `volume_mix`: м³, л (0.001 м³), ведро 10 л (0.01 м³), ЦПС сухая (~1650 кг/м³), бетон тяжёлый (~2400 кг/м³), цемент ПЦ (~1300 кг/м³), песок (~1550 кг/м³), щебень (~1450 кг/м³), пиломатериал сосна (~520 кг/м³).
- `mass`: кг, г, т, мешок 25 кг, мешок 50 кг, lb (0.45359237 кг).

---

### 4.2. Проект строительства дома с нуля (`HouseProjectView.tsx`, `houseProjectPricing.ts`)

Модуль объединяет **мультимодальный разбор загруженного проекта** и **параметрический калькулятор дома с пошаговой дорожной картой**:
- **Загрузка и разбор (`POST /api/project/analyze` + `projectFile.ts`):**
  - Принимает файлы до **8 МБ** в форматах `PNG, JPG, WEBP, PDF, TXT, MD, JSON, CSV` и/или текстовое описание пожеланий (от 10 символов). На клиенте (`inferProjectFileMimeType`) нормализуются мобильные MIME (`image/jpg`, пустой MIME с Android-галереи), крупные фото (> 900 КБ / > 1600 px) автоматически сжимаются через `<canvas>` в JPEG, а не-JSON ответы HTTP и таймауты обрабатываются с точной диагностикой.
  - В автономной Android-сборке APK без заданного `VITE_API_BASE_URL` (`isStandaloneNativeWithoutApi()`) текстовые спецификации и описания разбираются детерминированно локальным парсером (`parseHouseBriefLocally`), а при загрузке фото/PDF предлагается расчёт по параметрам на устройстве в один клик. Есть 2 быстрых шаблона (`Газобетон 120 м² (1 эт.)`, `Каркасник 140 м² с мансардой`).
  - После ответа сервера (или локального разбора) извлечённые конструктивные параметры (`areaM2`, `floors`, `wallMaterial`, `foundationType`, `roofType`, `finishLevel`) автоматически синхронизируются с параметрической формой, отображаются экспликация помещений, конструктивные решения, риски и индивидуальная дорожная карта.
- **Параметрическая оценка (`calculateHouseCostEstimate`):**
  - Площадь `25–800 м²`, этажность `'1' | '1.5' | '2'` (коэффициенты пятна застройки `1.0 / 0.62 / 0.52`).
  - Базовые ставки:
    - Стены (`WALL_BASE_PER_M2`): каркас `32 000`, брус `39 000`, газобетон `42 000`, кирпич `51 000` ₽/м².
    - Фундамент (`FOUNDATION_RATE_ON_FOOTPRINT`): свайно-ростверковый `10 500`, лента `13 500`, плита `17 500` ₽/м² пятна (+ `180 000` ₽ базовые земляные/подготовительные работы).
    - Кровля (`ROOF_RATE_ON_FOOTPRINT`): металлочерепица `8 200`, гибкая черепица `10 400`, фальц `11 800` ₽/м² кровли (`footprint × 1.32`).
    - Комплектация (`FINISH_EXTRA_PER_M2`): `box` (0 / 0), `whitebox` (инженерка 12 500 + отделка 11 000 ₽/м²), `turnkey` (14 500 + 27 000 ₽/м²).
    - Региональные индексы (`REGION_MULTIPLIER`): `regional` (`×1.00`), `south_siberia` (`×1.08`), `moscow_spb` (`×1.28`).
    - Способ строительства: `self_build` (`×1.00`, доля работ 36%) vs `contractor` (`×1.16`, доля работ 44%).
  - Диапазон бюджета: `min = 0.9 × expected`, `max = 1.15 × expected`. Разбивка на 4–6 этапов (материалы/работы/недели) и базовые объёмы материалов (бетон, стеновой комплект, кровля, утеплитель, арматура).
- **Дорожная карта (`buildBaselineHouseRoadmap`) и действия:**
  - Чеклист этапов с отметкой выполнения (`completedStepMap` сохраняется в `localStorage`).
  - Кнопка **«Материалы в смету»** добавляет укрупнённую потребность в активную корзину сметы.
  - Кнопка **«Создать объект»** создаёт карточку в разделе «Объекты», подставляя геокодируемый город по умолчанию (`moscow_spb -> Москва`, `regional -> Казань`, `south_siberia -> Краснодар`) для корректной работы погодного виджета.

---

### 4.3. Инструкции, Лайфхаки и Справочник ГОСТ

- **Инструкции (`GuidesView.tsx`, `guidesData.ts`, `guideChecklistPdf.ts`):**
  - 6 встроенных технологических карт (`CURATED_GUIDES`): стяжка пола по маякам, кладка газобетона, перегородка ГКЛ со звукоизоляцией, плитка в ванной, покраска стен Q4, фундамент МЗЛФ.
  - Для каждой карты: сложность, срок, инструменты, материалы, пошаговые этапы с нормативами (`criticalNorm`) и чекбоксами прогресса, типичные ошибки.
  - **Экспорт PDF чек-листа контроля работ (`exportGuideChecklistToPdf`, `buildGuideChecklistPdfHtml`):** кнопка **«PDF чек-лист»** в шапке инструкции формирует печатную A4-форму с полями «Объект / помещение» и «Ответственный / прораб», списками инструментов и материалов, таблицей всех шагов с отметками выполнения (`✓` / пустой квадрат), жёсткими нормами допуска, графой приёмки «Дата / подпись» и блоком критических ошибок для печати на объекте.
  - Веб-генерация новой инструкции по любому запросу через `POST /api/guides/generate` (Gemini + Google Search grounding) с возможностью сохранить в локальную базу (`savedGuides`).
- **Лайфхаки (`LifehacksView.tsx`, `lifehacksData.ts`):**
  - 10 сравнительных карточек «Лучше применять» vs «Ошибки и риски» по 6 строительным категориям.
  - Блок «Спросить прораба» (`POST /api/advice`) — возвращает структурированный ответ (`recommendation`, `comparison`, `howToDoBetter` и веб-источники).
- **Справочник материалов (`MaterialsReferenceView.tsx`, `materialsCatalog.ts`):**
  - 7 категорий (`Доска и брус`, `Блоки`, `Кирпич`, `Смеси и клеи`, `Краски и грунты`, `ГКЛ и изоляция`, `Крепёж и гвозди`) и 15 спецификаций ГОСТ/ТУ.
  - Иллюстрации категорий (с fallback при ошибке загрузки через `ResilientImage`), быстрый переход **«Рассчитать»** в нужную вкладку калькулятора (`calculatorTarget`), а также кнопка **«Найти в сети»** (`POST /api/materials/lookup`) для поиска редких материалов.

---

### 4.4. Объекты и локации, карта, погода и аналитика (`SitesView.tsx`, `SitesCoordinateMap.tsx`, `siteMap.ts`, `weatherRules.ts`, `siteAnalytics.ts`)

- **Упрощённая координатная карта активных объектов (`SitesCoordinateMap`, `projectSitesToMap`, `haversineDistanceKm`):**
  - Работает 100% автономно без внешних ключей API и картографических тайлов (доступна оффлайн и в Android APK).
  - Визуализирует все активные объекты (`stage !== 'Завершён'`, с опциональным переключателем «Завершённые») по `ConstructionSite.coordinates` на SVG-сетке (`680×290`) с косинусной поправкой широты (`cosLat`), динамической шкалой масштаба в км/м, розой ветров («С»), зумом (`0.75x–3.5x`) и перетаскиванием панорамы.
  - Окрашивает пины по этапам стройки (`Планирование`, `Фундамент`, `Коробка и кровля`, `Отделка`, `Завершён`), выделяет активный объект пульсирующим контуром, рисует векторы и расстояния по дуге большого круга (`км`) от выбранного объекта к остальным, позволяет переключать выбранный объект кликом по пину или чипам объектов без координат.
- **Управление объектами (`ConstructionSite`):** создание/удаление объекта, смена этапа (`Планирование`, `Фундамент`, `Коробка и кровля`, `Отделка`, `Завершён`), редактирование адреса и GPS-координат (кнопка `GPS` через `navigator.geolocation`), автосохраняемые полевые заметки, прикрепление сметы из корзины, загрузка сметы обратно в корзину, печать/PDF и экспорт `.txt`.
- **Круговая диаграмма распределения (`Recharts` `PieChart` + `buildSiteDistributionData`):**
  - Группировка: **«По объектам»** (`by_site`) или **«По этапам»** (`by_stage`).
  - Метрика: **«Объём материалов»** (`materials_qty`) или **«Число позиций»** (`positions_count`).
  - Цветовая палитра `CHART_PALETTE` согласована с дизайн-системой (`#C2410C`, `#0F172A`, `#1D4ED8`, `#047857`, `#D97706`, `#475569`, `#7C2D12`).
- **Виджет погоды для наружных работ (`GET /api/weather` + `weatherRules.ts`):**
  - Определяет локацию по GPS-координатам (`parseCoordinates`) либо извлекает город/регион из адреса (`extractRegionCandidates`, отфильтровывая улицы, переулки, дома и участки); позволяет вручную ввести город/регион.
  - Загружает текущие показатели и 4-дневный прогноз (min/max °C, осадки мм, ветер м/с) и оценивает пригодность работ (`evaluateConstructionWeather`):
    - `tempMinC < 0` → **Неблагоприятно (мороз)**: бетонирование только с электропрогревом/тепляком/ПМД; мокрый фасад и кладка без добавок запрещены.
    - `precipMm >= 10 || windMs >= 15` → **Неблагоприятно (осадки/ветер)**: перенос заливки/укрытие; запрет высотных кровельных работ и наружной покраски.
    - `tempMinC < 5`, `precipMm >= 3 || windMs >= 11`, `tempMaxC > 30` → **С ограничениями** (соответствующие технологические рекомендации).
    - В остальных случаях → **Оптимально для работ**.

---

### 4.5. Корзина сметы, экспорт и `localStorage` (`EstimateDrawer.tsx`, `EstimatePrintSheet.tsx`, `estimateExport.ts`, `estimatePdf.ts`, `App.tsx`)

- **Сводная ведомость (`aggregateEstimateLines`):** суммирует одноимённые материалы с одинаковой единицей измерения across всех участков сметы.
- **Экспорт:**
  - Копирование форматированного текста сметы в буфер обмена.
  - Скачивание файла `.txt` (`formatEstimateAsText` + `buildEstimateFilename` + `downloadTextFile`).
  - **Прямое скачивание файла `.pdf` (`exportEstimateToPdf` в `estimatePdf.ts`):** формирует чистый HTML-документ заявки для поставщика (`buildEstimatePdfHtml` со сводной ведомостью и детализацией по участкам, на явных hex-цветах без CSS-переменных `oklch` Tailwind v4), рендерит его внутри изолированного скрытого `<iframe>` через `html2canvas` (`scale: 2`, корректная кириллица) и разбивает на многостраничные A4-листы через `jsPDF` (загружаются динамически), сразу сохраняя `.pdf`.
  - Печать через `window.print()` и специализированный A4-шаблон `EstimatePrintSheet`.
  - Привязка текущей сметы к выбранному объекту из списка `SitesView`.
- **Ключи `localStorage` (автосохранение и офлайн-работа):**
  1. `stroybaza_estimate_v1` — активная корзина расчётов (`SavedEstimateBlock[]`)
  2. `stroybaza_sites_v1` — список строительных объектов (`ConstructionSite[]`, при отсутствии ключа инициализируется демо-объектом `DEFAULT_SITES`)
  3. `stroybaza_saved_guides_v1` — сохранённые веб-инструкции (`ConstructionGuide[]`)
  4. `stroybaza_completed_steps_v1` — прогресс шагов по инструкциям (`Record<string, boolean>`)
  5. `stroybaza_house_project_v1` — параметры дома с нуля, последний AI-разбор и прогресс этапов (`{ params, analysis, completedStepMap }`)

---

## 5. Серверная часть и контракты API (`server.ts`)

Сервер запускается на порту **`3000`** (`0.0.0.0:3000`).

### CORS, лимиты и безопасность
- **CORS allowlist:** разрешает запросы с `https://localhost`, `http://localhost`, `capacitor://localhost`, `http://localhost:3000` и `process.env.APP_URL` — это обеспечивает работу встроенного веб-интерфейса из нативного Android APK.
- **Лимит тела JSON:** стандартный `1mb` для обычных маршрутов и `12mb` только для `/api/project/analyze` (для base64-чертежей и PDF до 8 МБ).
- **Gemini клиент (`getAiClient`):** использует `GEMINI_API_KEY`, модель `gemini-4-hydrogen`, `ThinkingLevel.LOW` и `generateWithRetry` (повтор до 2 попыток с паузой при транзиентных 503 `UNAVAILABLE` / `high demand`).

### Эндпоинты REST API
| Метод и путь | Назначение | Параметры / тело запроса | Ответ |
|---|---|---|---|
| `GET /api/health` | Проверка живости сервера | — | `{ ok: true }` |
| `GET /api/weather` | Погода и геокодинг Open-Meteo | `?lat=..&lon=..` или `?region=..` (адрес разбирается по сегментам, до 5 кандидатов) | `{ locationName, latitude, longitude, current, daily[4] }` |
| `POST /api/guides/generate` | Генерация инструкции с веб-поиском | `{ query: string }` (3–240 символов) | `{ guide: ConstructionGuide }` |
| `POST /api/advice` | Совет прораба с веб-поиском | `{ question: string }` (4–400 символов) | `{ advice: { recommendation, comparison, howToDoBetter }, sources }` |
| `POST /api/materials/lookup` | Поиск характеристик материала | `{ query: string }` (2–160 символов) | `{ material: MaterialSpecItem, sources }` |
| `POST /api/project/analyze` | Мультимодальный разбор проекта дома | `{ description?, regionLabel?, file?: { name, mimeType, dataBase64 } }` (`PNG/JPG/WEBP/PDF` через `inlineData`, `TXT/MD/JSON/CSV` декодируются в UTF-8; строгое `responseSchema`) | `{ analysis: AnalyzedHouseProject }` |

### Режим разработки (Vite middleware) и продакшн
- В **`NODE_ENV === 'production'`** раздаётся статика из `dist/` со fallback на `dist/index.html`.
- В **dev-режиме** используется `createViteServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'spa' })`.
- **Патч `/@vite/client` (защита от WebSocket-ошибок в iframe/облаке):** поскольку в контейнерной среде WebSocket-порт HMR отключён, маршрут `app.get('/@vite/client', ...)` перехватывает запрос перед `vite.middlewares` и заменяет вызов `createWebSocketModuleRunnerTransport({...})` на no-op транспорт `({ connect: async () => {}, disconnect: async () => {}, send: () => {} })`. Это полностью устраняет ошибки `[vite] Error: WebSocket closed without opened.` и `SendBeforeConnectError`, сохраняя при этом поддержку `vite-plugin-pwa` (`registerDevSW`).

---

## 6. PWA и сборка Android APK (Capacitor + GitHub Actions)

### PWA (`vite.config.ts`, `src/main.tsx`, `usePWAInstall.ts`, `PWAInstallButton.tsx`)
- `VitePWA` настроен с `registerType: 'autoUpdate'`, `display: 'standalone'`, `theme_color: '#0F172A'`, `background_color: '#F6F7F8'`, `lang: 'ru'`.
- Кэшируются все статические ассеты (`js, css, html, ico, png, svg, woff, woff2`) и Google Fonts (`CacheFirst` на 365 дней); запросы `/api/*` исключены из `navigateFallback`.
- Кастомный плагин `copy-unbundled-src-assets` копирует `src/assets` в `dist/src/assets` при `vite build`, чтобы относительные пути к изображениям корректно работали и в веб-сборке, и внутри APK.
- `OfflineIndicator` уведомляет пользователя при потере сети (`navigator.onLine === false`), что калькулятор, справочник, проекты и сметы доступны автономно.

### Android APK и GitHub Actions (`.github/workflows/android-release.yml`)
Workflow **«Build & Release Android APK»** автоматически запускается при любом push (в любую ветку `**` при синхронизации из AI Studio или пуше тегов `v*`), а также вручную (`workflow_dispatch`), с группой `concurrency` для отмены устаревших сборок:
1. Ставит **Node.js 24** (`actions/checkout@v6`, `actions/setup-node@v6` с `package-manager-cache: false`) и **Bun** (`oven-sh/setup-bun@v2`).
2. Устанавливает зависимости с приоритетом `package-lock.json` → `bun.lock` (`bun install --frozen-lockfile || bun install`) → `npm install --legacy-peer-deps`.
3. Собирает веб-бандл `npm run build` с опциональной переменной окружения `vars.VITE_API_BASE_URL` (для подключения онлайн-функций ИИ и погоды из standalone-APK к развёрнутому бэкенду).
4. Настраивает **Java 21** (`actions/setup-java@v5`), **Android SDK** (`android-actions/setup-android@v4`), принимает лицензии и ставит `platforms;android-37` + `build-tools;37.0.0`.
5. Генерирует и синхронизирует нативный проект (`npx cap add android` + `npx cap sync android`) с `CI: 'true'`, копирует `public/pwa-192x192.png` и `public/pwa-maskable-512x512.png` в `mipmap-*` каталоги Android и задаёт фон адаптивной иконки `#0F172A`.
6. Собирает `app-debug.apk` (`./gradlew assembleDebug`), а в шаге `Build Signed Release APK` проверяет внутри bash-скрипта наличие всех 4 секретов (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) и при их наличии подписывает release APK (`./gradlew assembleRelease`), иначе корректно пропускает шаг (без использования `secrets.*` в `if:`, запрещённого синтаксисом GitHub Actions).
7. Загружает артефакт `stroybaza-android-apk` (`actions/upload-artifact@v6`) и автоматически публикует **GitHub Release** (`softprops/action-gh-release@v3`, `target_commitish: github.sha`, `make_latest: true`, `fail_on_unmatched_files: true`).

---

## 7. Порядок разработки и восстановления проекта с нуля

Если проект нужно воссоздать с пустого каталога, используя только этот `README.md`, придерживайтесь следующей последовательности:

1. **Инициализация каркаса и зависимостей**
   - Создать `package.json` (с версиями из раздела 1), `tsconfig.json`, `.gitignore`, `.env.example`, `metadata.json`.
   - Выполнить `bun install` (или `npm install --legacy-peer-deps`).
2. **Точка входа, стили и графика**
   - Подготовить иконки `public/icon.svg`, `public/icon-maskable.svg`, `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/pwa-maskable-512x512.png`, `public/apple-touch-icon.png` и локальные изображения в `src/assets/images/`.
   - Настроить `index.html` (теги PWA/iOS, OpenGraph, Google Fonts: Manrope, IBM Plex Sans, JetBrains Mono) и `src/index.css` (`@import "tailwindcss";`, переменные шрифтов, `@media print`).
   - Настроить `vite.config.ts` (`react`, `tailwindcss`, `VitePWA`, `copy-unbundled-src-assets`).
3. **Типы и изолированная чистая бизнес-логика (`src/types/`, `src/utils/`)**
   - Создать `src/types/estimate.ts`.
   - Реализовать чистые модули (без зависимостей от DOM/React) и сразу покрыть их юнит-тестами на `node:test`:
     - `apiUrl.ts` (+ `apiUrl.test.ts`)
     - `calculators.ts` (+ `calculators.test.ts`)
     - `unitConverter.ts` (+ `unitConverter.test.ts`)
     - `estimateExport.ts` (+ `estimateExport.test.ts`)
     - `estimatePdf.ts` (+ `estimatePdf.test.ts`)
     - `guideChecklistPdf.ts` (+ `guideChecklistPdf.test.ts`)
     - `houseProjectPricing.ts` (+ `houseProjectPricing.test.ts`)
     - `projectFile.ts` (+ `projectFile.test.ts`)
     - `siteAnalytics.ts` (+ `siteAnalytics.test.ts`)
     - `siteMap.ts` (+ `siteMap.test.ts`)
     - `weatherRules.ts` (+ `weatherRules.test.ts`)
4. **Статические базы знаний (`src/data/`)**
   - Заполнить `guidesData.ts` (6 базовых инструкций), `lifehacksData.ts` (10 карточек), `materialsCatalog.ts` (7 категорий и 15 спецификаций ГОСТ/ТУ).
5. **Серверная часть (`server.ts`)**
   - Реализовать Express-сервер на порту `3000`: CORS для веб/Capacitor, лимиты `1mb`/`12mb`, `/api/health`, `/api/weather` (Open-Meteo), `/api/guides/generate`, `/api/advice`, `/api/materials/lookup`, `/api/project/analyze` (`responseSchema` + `generateWithRetry`), раздачу `dist/` в production и Vite middleware (`hmr: false, ws: false` + патч `/@vite/client`) в dev.
6. **Пользовательский интерфейс (`src/hooks/`, `src/components/`, `src/App.tsx`, `src/main.tsx`)**
   - Создать `usePWAInstall.ts` и `PWAInstallButton.tsx`.
   - Реализовать компоненты: `BlueprintDiagram.tsx`, `UnitConverterPanel.tsx`, `CalculatorView.tsx`, `HouseProjectView.tsx`, `GuidesView.tsx`, `LifehacksView.tsx`, `MaterialsReferenceView.tsx`, `SitesCoordinateMap.tsx`, `SitesView.tsx`, `EstimateDrawer.tsx`, `EstimatePrintSheet.tsx`.
   - Собрать состояние, 5 ключей `localStorage`, 3-зонную шапку, мобильную навигацию `grid-cols-3` и печать в `src/App.tsx`; подключить `registerSW` в `src/main.tsx`.
7. **Мобильная упаковка Android и CI/CD**
   - Создать `capacitor.config.json`, `ANDROID_GITHUB.md` и `.github/workflows/android-release.yml`.
8. **Команды проверки и запуска**
   ```bash
   # Проверка типов TypeScript
   npm run lint

   # Прогон всех 40 юнит-тестов
   npx tsx --test src/utils/*.test.ts

   # Продакшн-сборка фронтенда + генерация Service Worker
   npm run build

   # Запуск сервера разработки (http://localhost:3000)
   npm run dev

   # Запуск в production-режиме (после npm run build)
   NODE_ENV=production npm start
   ```

---

## 8. Хронология изменений (Changelog)

Ниже фиксируется полная история создания и всех доработок приложения (список автоматически дополняется после каждого изменения):

1. **Базовая платформа «СтройБаза»:** реализованы инженерный калькулятор стройматериалов (6 базовых вкладок, SVG-схемы `BlueprintDiagram`), справочник материалов ГОСТ/ТУ, база пошаговых инструкций с чекбоксами и генерацией через Gemini + Google Search, раздел лайфхаков с сервисом «Спросить прораба», выдвижная смета и персистентность в `localStorage`.
2. **Экспорт сметы и раздел «Объекты и локации» (`SitesView`, `EstimateDrawer`, `EstimatePrintSheet`):**
   - Добавлен экспорт сметы в текстовый файл `.txt` (с разбивкой по участкам и сводной ведомостью к закупке) и в PDF через выделенную A4-форму печати (`EstimatePrintSheet`).
   - Создана вкладка «Объекты» с хранением адресов, GPS-координат, этапов строительства, полевых заметок и привязкой смет.
3. **Погодный виджет для наружных работ и калькулятор освещения:**
   - В `SitesView` добавлен серверный маршрут `GET /api/weather` (Open-Meteo геокодинг + прогноз на 4 дня) и клиентский анализатор `weatherRules.ts` для оценки допустимости заливки бетона, фасадных и кровельных работ.
   - В `CalculatorView` и `BlueprintDiagram` добавлена 7-я вкладка **«Освещение»** (`calculateLighting`, 8 пресетов комнат по СП 52.13330, учёт отражения стен, подбор сетки светильников, расчёт кабеля и клемм).
4. **Аналитика объектов на Recharts и конвертер строительных единиц:**
   - В `SitesView` добавлена интерактивная круговая диаграмма на базе `recharts` (`PieChart`) с переключением группировки (`По объектам` / `По этапам`) и метрик (`Объём материалов` / `Число позиций`).
   - В `CalculatorView` встроен компонент `UnitConverterPanel` (`unitConverter.ts`) для перевода длины, площади, объёма/массы смесей (`м³ ↔ л ↔ вёдра ↔ кг` с учётом плотностей) и фасовки.
5. **Раздел «Проект дома с нуля» (`HouseProjectView`, `houseProjectPricing.ts`, `/api/project/analyze`):**
   - Реализована загрузка проектов домов (изображения планировок, PDF, TXT/MD/JSON/CSV до 8 МБ) и мультимодальный разбор через Gemini с автозаполнением параметров, экспликацией помещений и индивидуальной сметой/дорожной картой.
   - Добавлен автономный параметрический калькулятор стоимости дома по этапам, расчёт материалов, чеклист шагов, отправка в смету и создание карточки объекта с геокодируемым городом региона (`Москва`/`Казань`/`Краснодар`).
   - Повышена надёжность `/api/project/analyze` за счёт обязательных полей в `responseSchema`, `systemInstruction` и повторов `generateWithRetry` при ошибках `503 UNAVAILABLE`.
6. **Мобильная адаптация, PWA и сборка Android APK в GitHub:**
   - Мобильная навигация в `src/App.tsx` переведена на 3-колоночную сетку `grid-cols-3`, чтобы 6 разделов отображались без обрезки на узких экранах (`390px`).
   - Внедрён полноценный PWA (`vite-plugin-pwa`, иконки `public/pwa-*.png`, `usePWAInstall`, `PWAInstallButton`, `OfflineIndicator`).
   - Настроен Capacitor (`capacitor.config.json`, `apiUrl.ts`, CORS allowlist в `server.ts`) и workflow `.github/workflows/android-release.yml` для сборки Android APK и публикации в GitHub Releases.
7. **Исправление CI/CD сборки в GitHub Actions:**
   - Зависимости в workflow переключены на `bun.lock` (`oven-sh/setup-bun@v2`) с безопасным fallback на `--legacy-peer-deps` из-за конфликта peer-зависимостей `esbuild` и `vite@8.x` и отсутствия `package-lock.json`.
   - `capacitor.config.ts` переведён в `capacitor.config.json` (не требует `ts-node` внутри `cap sync`), настроен Android SDK 37, добавлена автоматическая публикация GitHub Releases на ветках `main`/`master`.
8. **Устранение ошибки WebSocket в dev-режиме Vite (`server.ts`):**
   - В dev-конфигурации Vite отключены HMR/WS (`hmr: false, ws: false`) и добавлен перехватчик `/@vite/client`, заменяющий `createWebSocketModuleRunnerTransport` на безопасный no-op транспорт — полностью устранены ошибки браузера `WebSocket closed without opened.` и `SendBeforeConnectError` при сохранении работоспособности `registerDevSW`.
9. **Полная документация проекта и правило автообновления (`/README.md`):**
   - Создан подробный файл `README.md` со стеком, полной структурой файлов, формулами всех модулей, схемой API, настройкой PWA/Android и пошаговым порядком восстановления проекта с нуля.
   - Установлено правило обязательного автоматического дополнения «Хронологии изменений» и описаний после каждого последующего изменения проекта.
10. **Исправление валидации GitHub Actions workflow (`.github/workflows/android-release.yml`):**
    - Удалено выражение `if: ${{ secrets.ANDROID_KEYSTORE_BASE64 != '' }}` на уровне шага (GitHub Actions запрещает контекст `secrets` в `steps[*].if` с ошибкой `Unrecognized named-value: 'secrets'`).
    - Проверка наличия всех 4 секретов подписи (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) перенесена внутрь `run:` через передачу переменных в `env:` шага.
11. **Исправление YAML-парсинга выражения релиза (`.github/workflows/android-release.yml`):**
    - Устранена ошибка `The expression is not closed` в шаге `Publish GitHub Release`: символ ` #` внутри неэкранированной строки `сборка #{0}` воспринимался YAML-парсером как начало комментария, обрезая закрывающую скобку `}}`. Значения `tag_name` и `name` заключены в двойные кавычки, а `#{0}` заменён на `№{0}`.
12. **Оригинальная иконка приложения «СтройБаза» (`public/icon*.svg`, `public/*.png`, `src/App.tsx`):**
    - Разработана фирменная геометрическая эмблема приложения на тёмном чертёжном фоне (`#0F172A`): двускатная кровля с фаской в терракотово-оранжевом градиенте (`#FB923C → #C2410C`), инженерный угольник-фундамент с миллиметровой линейкой, перевязка кладочных блоков и чертёжная ось/прицел (`#3B82F6`).
    - Обновлены `public/icon.svg`, адаптивная иконка `public/icon-maskable.svg` (безопасная зона 68% для Android), а также все растровые иконки (`pwa-512x512.png`, `pwa-192x192.png`, `pwa-maskable-512x512.png`, `apple-touch-icon.png`).
    - Иконка `/icon.svg` встроена рядом с логотипом в верхней шапке приложения (`src/App.tsx`).
13. **Миграция GitHub Actions на нативный Node.js 24 (`.github/workflows/android-release.yml`):**
    - Устранены предупреждения раннера об устаревании Node.js 20 и `actions/setup-java@v4`: экшены обновлены до нативных версий под Node.js 24 — `actions/checkout@v6`, `actions/setup-node@v6` (с `package-manager-cache: false`), `actions/setup-java@v5`, `android-actions/setup-android@v4`, `actions/upload-artifact@v6` и `softprops/action-gh-release@v3`.
14. **Исправление загрузки проектов на Android и серверной обработки (`HouseProjectView.tsx`, `projectFile.ts`, `apiUrl.ts`, `server.ts`, `App.tsx`):**
    - Добавлена нормализация мобильных MIME-типов (`image/jpg`, пустой MIME по расширению файла) и клиентское сжатие крупных фото через `<canvas>` перед отправкой, а также компактная схема ответа `/api/project/analyze` на сервере для ускорения разбора и предотвращения таймаутов.
    - Внедрено определение автономной APK-сборки без `VITE_API_BASE_URL` (`isStandaloneNativeWithoutApi`) с локальным парсингом текстовых ТЗ (`parseHouseBriefLocally`) и безопасной обработкой HTTP-кодов/не-JSON ответов вместо общей ошибки сети.
    - В `App.tsx` и `EstimateDrawer.tsx` добавлены системные отступы `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)`, устранившие наложение системного статус-бара Android на шапку приложения.
15. **Автозапуск сборки APK и публикации релиза при любой синхронизации GitHub (`.github/workflows/android-release.yml`):**
    - Триггер `on.push.branches` расширен на любую ветку (`'**'`), а публикация `Publish GitHub Release` запускается при каждом push (`github.event_name == 'push'`) с привязкой к коммиту (`target_commitish: github.sha`), флагом `make_latest: true` и `fail_on_unmatched_files: true`.
    - Добавлена секция `concurrency` (отмена устаревших прогонов на той же ветке) и синхронизирован цвет фона адаптивной иконки Android (`#0F172A`).
16. **Прямой экспорт сметы в PDF и калькулятор бетона фундамента (`EstimateDrawer.tsx`, `estimatePdf.ts`, `CalculatorView.tsx`, `calculators.ts`, `BlueprintDiagram.tsx`):**
    - Установлены `jspdf` и `html2canvas`; в `EstimateDrawer` добавлена кнопка **«Скачать PDF»**, генерирующая многостраничную A4-заявку для поставщика напрямую в файл `.pdf` через изолированный скрытый `<iframe>` (без конфликтов `oklch` Tailwind v4 и с полным рендерингом кириллицы).
    - В `CalculatorView` и `BlueprintDiagram` добавлена 8-я вкладка **«Бетон фундамента»** (`calculateFoundationConcrete`) для расчёта объёма бетона, арматуры, опалубки и миксеров по габаритам ленточных фундаментов (включая внутренние стены) и монолитных плит (с опциональными рёбрами жёсткости), а также с учётом коэффициента запаса **5–10%**.
17. **Упрощённая карта объектов и кровельный калькулятор (`SitesCoordinateMap.tsx`, `siteMap.ts`, `SitesView.tsx`, `CalculatorView.tsx`, `calculators.ts`, `BlueprintDiagram.tsx`):**
    - В `SitesView` встроен автономный компонент `SitesCoordinateMap` (`projectSitesToMap`, `haversineDistanceKm`): визуализация всех активных объектов по GPS-координатам `ConstructionSite.coordinates` на SVG-сетке с косинусной поправкой широты, цветовой кодировкой этапов, векторами расстояний (`км`) от выбранного объекта, зумом/панорамированием, масштабной линейкой и фильтром завершённых объектов.
    - В `CalculatorView` и `BlueprintDiagram` добавлена 9-я вкладка **«Кровля и скаты»** (`calculateRoofing`, `ROOFING_PROFILES`): расчёт металлочерепицы («Монтеррей», «Квинта/Каскад») и профнастила (С-20, С-21, НС-35) по габаритам дома или прямой площади скатов с учётом угла наклона (`1 / cos α`), задаваемого процента нахлёста, длины листов, гидро-ветрозащитной мембраны, саморезов с EPDM-шайбой, доборных планок и пиломатериала обрешётки.
18. **PDF чек-лист инструкций и калькулятор стяжки пола (`GuidesView.tsx`, `guideChecklistPdf.ts`, `estimatePdf.ts`, `CalculatorView.tsx`, `calculators.ts`, `BlueprintDiagram.tsx`):**
    - В `estimatePdf.ts` выделен переиспользуемый A4-рендерер `exportHtmlToA4Pdf`; добавлен модуль `guideChecklistPdf.ts` (`buildGuideChecklistPdfHtml`, `exportGuideChecklistToPdf`) и кнопка **«PDF чек-лист»** в `GuidesView.tsx` для генерации печатного контрольного чек-листа работ с прогрессом шагов, нормами допуска, списком инструментов/материалов и графами приёмки на объекте.
    - В `CalculatorView.tsx` и `BlueprintDiagram.tsx` добавлена 10-я вкладка **«Стяжка пола»** (`calculateFloorScreed`, `SCREED_MIX_SPECS`, `SCREED_MESH_SPECS`): расчёт сухой смеси (пескобетон М300, ЦПС М200/М150 в мешках 25/40/50 кг), воды затворения, армирующей сетки (карты 1×2 м с +12% нахлёстом и стульчиками), демпферной ленты (+5% и рулоны по 25 м), а также разделительной плёнки или грунтовки по площади помещения (`S`) или размерам `Д × Ш` и толщине слоя (`15–200 мм`).
19. **Устранение наложения статус-бара Android и единый офлайн-фолбэк при разборе проекта (`capacitor.config.json`, `App.tsx`, `EstimateDrawer.tsx`, `apiUrl.ts`, `HouseProjectView.tsx`):**
    - В `capacitor.config.json` добавлена конфигурация `plugins.SystemBars` (`insetsHandling: "css"`, `style: "LIGHT"`), а в `App.tsx` и `EstimateDrawer.tsx` отступы переведены на `max(env(safe-area-inset-*), var(--safe-area-inset-*, 0px))` — это устраняет наложение системного статус-бара Android поверх логотипа на старых и новых версиях Android WebView.
    - В `apiUrl.ts` усилено определение автономного Capacitor WebView (`https://localhost` без порта); в `HouseProjectView.tsx` при отсутствии сети (`navigator.onLine === false`), работе в автономном APK без `VITE_API_BASE_URL` или любых ошибках сервера (`502/503/504/404`) всегда отображается понятное уведомление с кнопкой расчёта сметы и этапов на устройстве в один клик.

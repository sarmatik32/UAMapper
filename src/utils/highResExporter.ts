import { CustomMarker, DrawnLine, TileLayerConfig, WatermarkType, AirAlert, Language, MapLegendConfig, MapLegendItem, MapFontFamily, DeepStateOccupiedConfig, DeepStatePatternType, DeepStateStrokeStyle, UkraineBoundaryConfig, BoundaryStyleConfig } from '../types';
import { Settlement, getSettlementCategory, SettlementCategory, SETTLEMENTS } from '../data/settlements';
import { smoothPolylinePoints } from './smoothing';
import { getIconSvgContent } from '../components/IconLibrary';
import { matchAlertToFeature, getAlertVisuals, normalizeLocationName } from './alertsService';
import { getMapFontFamilyCss } from './mapFonts';

export type ExportResolutionPreset = 'native' | '2k' | '4k' | '8k' | '16k';

export function getResolutionPixels(preset: ExportResolutionPreset, screenWidth = 1920): number {
  switch (preset) {
    case '2k':
      return 2048;
    case '4k':
      return 4096;
    case '8k':
      return 8192;
    case '16k':
      return 16384;
    case 'native':
    default:
      return Math.max(1920, Math.round(screenWidth * (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)));
  }
}

export interface ExportProgress {
  phase: 'init' | 'tiles' | 'vector_base' | 'settlements' | 'overlays' | 'encode';
  percent: number;
  message: string;
}

export interface HighResExportOptions {
  map: any; // Leaflet Map instance
  mapContainer: HTMLElement;
  activeTileLayer: TileLayerConfig;
  targetWidth: number; // e.g. 4096 for 4K, 8192 for 8K, 16384 for 16K
  theme: 'dark' | 'light';
  visicomKey?: string;
  blurMapOnExport?: boolean;
  
  // Layers & Overlays
  markers: CustomMarker[];
  drawnLines: DrawnLine[];
  searchedAreas: Array<{
    id: string;
    name: string;
    lat: string;
    lon: string;
    geojson: any;
    color?: string;
    borderColor?: string;
  }>;
  kryvyiRihRaionGeojson?: any;
  kryvyiRihCityGeojson?: any;
  hromadasGeojsonList?: Array<{ id: string; name: string; geojson: any }>;
  showDistrictBoundary?: boolean;
  districtBoundaryConfig?: BoundaryStyleConfig;
  showCityBoundary?: boolean;
  cityBoundaryConfig?: BoundaryStyleConfig;
  showUkraineBoundary?: boolean;
  ukraineBoundaryConfig?: UkraineBoundaryConfig;
  ukraineBoundaryGeojson?: any;
  showHromadaBoundaries?: boolean;
  hromadaBoundariesConfig?: BoundaryStyleConfig;
  deepStateOccupiedConfig?: DeepStateOccupiedConfig;
  deepStateGeoJson?: any;

  // Settlements
  showSettlementLabels?: boolean;
  settlementLabelMode?: string;
  customSettlements?: Settlement[];
  disabledSettlementCategories?: SettlementCategory[];

  // Watermark & Legend
  watermarkType?: WatermarkType;
  watermarkText?: string;
  watermarkImageUrl?: string;
  watermarkSize?: number;
  watermarkOpacity?: number;
  watermarkRotation?: number;
  showLegendOverlay?: boolean;
  legendOverlayText?: string;
  legendTextColor?: string;
  legendTextFont?: MapFontFamily;
  legendTextSize?: number;
  legendTextBackground?: string;
  legendTextBackgroundOpacity?: number;
  legendTextBorderColor?: string;
  legendTextBorderOpacity?: number;
  legendTextRadius?: number;
  legendTextPadding?: number;
  legendTextWeight?: string;
  legendTextAlign?: string;
  mapLogoTitle?: string;
  mapLogoSubtitle?: string;
  mapLogoTitleColor?: string;
  mapLogoSubtitleColor?: string;
  mapLogoFont?: MapFontFamily;
  mapLogoTitleSize?: number;
  mapLogoSubtitleSize?: number;
  mapLogoBackground?: string;
  mapLogoBackgroundOpacity?: number;
  mapLogoBorderColor?: string;
  mapLogoBorderOpacity?: number;
  mapLogoRadius?: number;
  mapLogoPadding?: number;
  mapLogoShowTelegram?: boolean;
  targetCountTextColor?: string;
  targetCountBackground?: string;
  targetCountBackgroundOpacity?: number;
  targetCountBorderColor?: string;
  targetCountBorderOpacity?: number;
  targetCountRadius?: number;
  targetCountPadding?: number;
  showRadarOverlay?: boolean;
  mapFont?: MapFontFamily;
  language?: Language;
  mapLegendConfig?: MapLegendConfig;

  // Air Alerts
  activeAlerts?: AirAlert[];
  showAlerts?: boolean;
  showAlertPolygons?: boolean;

  onProgress?: (progress: ExportProgress) => void;
}

/**
 * Converts geographic coordinate [lat, lng] to canvas pixel [x, y] in Web Mercator projection (EPSG:3857).
 */
export function projectLatLngToCanvas(
  lat: number,
  lng: number,
  nw: { lat: number; lng: number },
  se: { lat: number; lng: number },
  width: number,
  height: number
): { x: number; y: number } {
  // Normalize longitude to [0, 1]
  const nwX = (nw.lng + 180) / 360;
  const seX = (se.lng + 180) / 360;
  const curX = (lng + 180) / 360;

  let dx = seX - nwX;
  if (dx <= 0) dx += 1;

  const x = ((curX - nwX) / dx) * width;

  // Latitude to Mercator projection
  const toMercY = (latitude: number) => {
    // Clamp to valid Web Mercator latitude range (-85.0511 to 85.0511)
    const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, latitude));
    const rad = (clampedLat * Math.PI) / 180;
    return Math.log(Math.tan(Math.PI / 4 + rad / 2));
  };

  const nwY = toMercY(nw.lat);
  const seY = toMercY(se.lat);
  const curY = toMercY(lat);

  let dy = nwY - seY;
  if (Math.abs(dy) < 1e-7) dy = 1e-7;

  const y = ((nwY - curY) / dy) * height;

  return { x, y };
}

/**
 * Builds tile URL for a given XYZ tile coordinate.
 */
export function buildTileUrl(
  layer: TileLayerConfig,
  z: number,
  x: number,
  y: number,
  visicomKey?: string,
  language?: Language,
  theme?: 'dark' | 'light'
): string {
  let url = layer.url;

  if (layer.id === 'deepstatemap') {
    const langSuffix = language === 'en' ? 'En' : 'Uk';
    const themeSuffix = theme === 'dark' ? 'Dark' : '';
    url = `https://st1.deepstatemap.live/styles/DSUkraine${langSuffix}${themeSuffix}/{z}/{x}/{y}{r}.webp`;
  }

  // Subdomain selection
  if (layer.subdomains && layer.subdomains.length > 0) {
    const subIdx = Math.abs(x + y) % layer.subdomains.length;
    url = url.replace('{s}', layer.subdomains[subIdx]);
  } else {
    url = url.replace('{s}.', '').replace('{s}', '');
  }

  // TMS inverted Y
  const effectiveY = layer.tms ? Math.pow(2, z) - 1 - y : y;

  url = url
    .replace('{z}', z.toString())
    .replace('{x}', x.toString())
    .replace('{y}', effectiveY.toString())
    .replace('{r}', ''); // Retina suffix removed for standard 256px tile endpoints

  if (url.includes('{key}')) {
    url = url.replace('{key}', encodeURIComponent(visicomKey || ''));
  }

  return url;
}

/**
 * Loads an image from URL with CORS enabled.
 */
function loadTileImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load tile: ${url}`));
    img.src = url;
  });
}

/**
 * Executes async tasks with a concurrency limit.
 */
async function asyncPool<T, R>(
  poolLimit: number,
  array: T[],
  iteratorFn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const ret: Promise<R>[] = [];
  const executing: Promise<any>[] = [];

  for (let i = 0; i < array.length; i++) {
    const p = Promise.resolve().then(() => iteratorFn(array[i], i));
    ret.push(p);

    if (poolLimit <= array.length) {
      const e: Promise<any> = p.then(() => executing.splice(executing.indexOf(e), 1));
      executing.push(e);
      if (executing.length >= poolLimit) {
        await Promise.race(executing);
      }
    }
  }

  return Promise.all(ret);
}

/**
 * Draws rounded rectangle path in 2D context.
 */
function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

/**
 * Loads SVG string or URL into an HTMLImageElement for canvas drawing.
 */
function loadSvgImage(svgString: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}

/**
 * Loads a bitmap or remote/data-URL image for canvas drawing.
 */
function loadBitmapImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = url;
  });
}

const loadImage = loadBitmapImage;

/**
 * Converts 6-digit hex color to rgba string.
 */
function hexToRgba(hex: string, alpha: number): string {
  if (!hex) return `rgba(239, 68, 68, ${alpha})`;
  const clean = hex.replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return hex;
}

let cachedOblastsGeojson: any = null;
let cachedRaionsGeojson: any = null;

async function getAlertGeojsonBoundaries() {
  if (!cachedOblastsGeojson || !cachedRaionsGeojson) {
    try {
      const [oRes, rRes] = await Promise.all([
        fetch('/data/ukraine_oblasts.geojson'),
        fetch('/data/ukraine_raions.geojson'),
      ]);
      if (oRes.ok) cachedOblastsGeojson = await oRes.json();
      if (rRes.ok) cachedRaionsGeojson = await rRes.json();
    } catch (e) {
      console.warn('Failed to load alert boundaries for export', e);
    }
  }
  return { oblasts: cachedOblastsGeojson, raions: cachedRaionsGeojson };
}

/**
 * Main High-Resolution Direct Tile Map Renderer.
 * 
 * Instead of taking a screenshot of low-resolution 256px screen tiles, this renderer:
 * 1. Computes the exact geographic bounding box of the user's viewport.
 * 2. Directly fetches base map tiles at an elevated zoom level matching target pixel resolution (e.g. 4K, 8K, 16K).
 * 3. Renders native thin roads, highway networks, borders, and water bodies at pristine vector clarity.
 * 4. Natively renders settlement labels afresh onto the canvas at scale with crisp typography and badges.
 * 5. Accurately overlays red danger zones, hromadas, tactical markers, drawn lines, and watermarks.
 */
export async function renderHighResMapToBlob(options: HighResExportOptions): Promise<Blob> {
  const {
    map,
    mapContainer,
    activeTileLayer,
    targetWidth,
    theme,
    visicomKey,
    blurMapOnExport,
    markers,
    drawnLines,
    searchedAreas,
    kryvyiRihRaionGeojson,
    kryvyiRihCityGeojson,
    hromadasGeojsonList,
    showDistrictBoundary = true,
    districtBoundaryConfig,
    showCityBoundary = true,
    cityBoundaryConfig,
    showUkraineBoundary = true,
    ukraineBoundaryConfig,
    ukraineBoundaryGeojson,
    showHromadaBoundaries = true,
    hromadaBoundariesConfig,
    deepStateOccupiedConfig,
    deepStateGeoJson,
    showSettlementLabels = true,
    settlementLabelMode = 'all',
    customSettlements = [],
    disabledSettlementCategories = [],
    watermarkType = 'text',
    watermarkText = 'UA Mapper',
    watermarkImageUrl = '',
    watermarkSize = 14,
    watermarkOpacity = 0.10,
    watermarkRotation = -25,
    showLegendOverlay = true,
    legendOverlayText = '',
    legendTextColor = '#f8fafc',
    legendTextFont,
    legendTextSize = 9,
    legendTextBackground = '#111827',
    legendTextBackgroundOpacity = 50,
    legendTextBorderColor = '#ffffff',
    legendTextBorderOpacity = 25,
    legendTextRadius = 24,
    legendTextPadding = 12,
    legendTextWeight = '700',
    legendTextAlign = 'center',
    mapLogoTitle = 'UA Mapper',
    mapLogoSubtitle = 'BY @KRRIG_ALERTS',
    mapLogoTitleColor = '#e1ff00',
    mapLogoSubtitleColor = '#ffffff',
    mapLogoFont,
    mapLogoTitleSize = 16,
    mapLogoSubtitleSize = 9,
    mapLogoBackground = '#111827',
    mapLogoBackgroundOpacity = 50,
    mapLogoBorderColor = '#ffffff',
    mapLogoBorderOpacity = 25,
    mapLogoRadius = 24,
    mapLogoPadding = 12,
    mapLogoShowTelegram = true,
    targetCountTextColor = '#e1ff00',
    targetCountBackground = '#111827',
    targetCountBackgroundOpacity = 50,
    targetCountBorderColor = '#ffffff',
    targetCountBorderOpacity = 25,
    targetCountRadius = 24,
    targetCountPadding = 12,
    showRadarOverlay = true,
    mapFont = 'inter',
    language = 'uk',
    mapLegendConfig,
    activeAlerts = [],
    showAlerts = false,
    showAlertPolygons = true,
    onProgress,
  } = options;

  onProgress?.({ phase: 'init', percent: 5, message: 'Ініціалізація високої роздільності...' });

  // 1. Calculate Viewport & Canvas Dimensions
  const fontCssFamily = getMapFontFamilyCss(mapFont);
  const canvasFontFamily = `"${fontCssFamily.split(',')[0].replace(/["']/g, '')}", Arial, sans-serif`;
  const legendFontCssFamily = getMapFontFamilyCss(legendTextFont || mapFont);
  const legendCanvasFontFamily = `"${legendFontCssFamily.split(',')[0].replace(/["']/g, '')}", Arial, sans-serif`;
  const logoFontCssFamily = getMapFontFamilyCss(mapLogoFont || mapFont);
  const logoCanvasFontFamily = `"${logoFontCssFamily.split(',')[0].replace(/["']/g, '')}", Arial, sans-serif`;
  const screenWidth = Math.max(mapContainer.clientWidth, 320);
  const screenHeight = Math.max(mapContainer.clientHeight, 240);
  const aspect = screenHeight / screenWidth;
  const targetHeight = Math.round(targetWidth * aspect);

  // Geographic bounds
  const bounds = map.getBounds();
  const nw = bounds.getNorthWest();
  const se = bounds.getSouthEast();
  const screenZoom = map.getZoom();

  // Create canvas
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Failed to create high-resolution 2D canvas context');

  // Fill default background
  ctx.fillStyle = theme === 'light' ? '#f8fafc' : '#020617';
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  // Global scale factor relative to a baseline ~1920px screen
  const scale = targetWidth / Math.max(screenWidth, 1);
  const visualScale = Math.max(1, targetWidth / 1920);

  // 2. Determine Tile Zoom Level for High Resolution
  // Moderate zoom boost: max +1 level so road networks are sharp, but raster labels for towns & cities remain large and easy to read!
  const zoomBoost = scale >= 3.0 ? 1 : 0;
  const targetTileZoom = Math.min(activeTileLayer.maxZoom, screenZoom + zoomBoost);

  onProgress?.({
    phase: 'tiles',
    percent: 15,
    message: `Розрахунок тайлів базової карти (Zoom ${targetTileZoom}, ${targetWidth}px)...`,
  });

  // Helper projection
  const proj = (lat: number, lng: number) =>
    projectLatLngToCanvas(lat, lng, nw, se, targetWidth, targetHeight);

  // 3. Tile Calculation & Fetching
  const n = Math.pow(2, targetTileZoom);
  const toTileX = (lng: number) => Math.floor(((lng + 180) / 360) * n);
  const toTileY = (lat: number) => {
    const rad = (lat * Math.PI) / 180;
    return Math.floor(((1 - Math.log(Math.tan(Math.PI / 4 + rad / 2)) / Math.PI) / 2) * n);
  };

  const minTileX = Math.max(0, toTileX(nw.lng));
  const maxTileX = Math.min(n - 1, toTileX(se.lng));
  const minTileY = Math.max(0, toTileY(nw.lat));
  const maxTileY = Math.min(n - 1, toTileY(se.lat));

  interface TileJob {
    tx: number;
    ty: number;
    url: string;
    rect: { x: number; y: number; w: number; h: number };
  }

  const tileJobs: TileJob[] = [];

  for (let ty = minTileY; ty <= maxTileY; ty++) {
    for (let tx = minTileX; tx <= maxTileX; tx++) {
      const tileLngLeft = (tx / n) * 360 - 180;
      const tileLngRight = ((tx + 1) / n) * 360 - 180;

      const tileLatTop =
        (180 / Math.PI) * (2 * Math.atan(Math.exp(Math.PI * (1 - (2 * ty) / n))) - Math.PI / 2);
      const tileLatBottom =
        (180 / Math.PI) *
        (2 * Math.atan(Math.exp(Math.PI * (1 - (2 * (ty + 1)) / n))) - Math.PI / 2);

      const pTopLeft = proj(tileLatTop, tileLngLeft);
      const pBottomRight = proj(tileLatBottom, tileLngRight);

      const rect = {
        x: pTopLeft.x,
        y: pTopLeft.y,
        w: pBottomRight.x - pTopLeft.x,
        h: pBottomRight.y - pTopLeft.y,
      };

      const url = buildTileUrl(activeTileLayer, targetTileZoom, tx, ty, visicomKey, language, theme);
      tileJobs.push({ tx, ty, url, rect });
    }
  }

  // Fetch and draw tiles with concurrency limit
  let loadedTiles = 0;
  const totalTiles = tileJobs.length;

  // Filter if theme is dark but tile layer is light
  const needsDarkInversion = theme === 'dark' && !activeTileLayer.isDark && activeTileLayer.id !== 'deepstatemap';

  ctx.save();
  if (needsDarkInversion) {
    ctx.filter = 'invert(100%) hue-rotate(180deg) brightness(95%) contrast(90%)';
  }

  await asyncPool(12, tileJobs, async (job) => {
    try {
      const tileImg = await loadTileImage(job.url);
      // Slight 0.5px subpixel overlap prevents seam artifacts between adjacent tiles
      ctx.drawImage(
        tileImg,
        Math.floor(job.rect.x),
        Math.floor(job.rect.y),
        Math.ceil(job.rect.w) + 0.5,
        Math.ceil(job.rect.h) + 0.5
      );
    } catch {
      // Gracefully ignore missing tiles (tile 404s/network drops)
    } finally {
      loadedTiles++;
      const pct = Math.round(15 + (loadedTiles / Math.max(1, totalTiles)) * 45);
      onProgress?.({
        phase: 'tiles',
        percent: pct,
        message: `Завантаження тайлів базової карти (${loadedTiles}/${totalTiles})...`,
      });
    }
  });

  ctx.restore();

  // If activeTileLayer has an overlayUrl (e.g. Ukrainian settlement names and roads overlay), render overlay tiles on top
  if (activeTileLayer.overlayUrl) {
    const overlayConfig: TileLayerConfig = {
      ...activeTileLayer,
      url: activeTileLayer.overlayUrl,
      tms: false,
    };
    const overlayJobs: TileJob[] = tileJobs.map((job) => ({
      ...job,
      url: buildTileUrl(overlayConfig, targetTileZoom, job.tx, job.ty, visicomKey, language, theme),
    }));

    await asyncPool(12, overlayJobs, async (job) => {
      try {
        const overlayImg = await loadTileImage(job.url);
        ctx.drawImage(
          overlayImg,
          Math.floor(job.rect.x),
          Math.floor(job.rect.y),
          Math.ceil(job.rect.w) + 0.5,
          Math.ceil(job.rect.h) + 0.5
        );
      } catch {
        // Silently skip missing overlay tiles
      }
    });
  }

  // If blur on export is enabled
  if (blurMapOnExport) {
    ctx.save();
    ctx.filter = 'blur(3px) brightness(0.95)';
    ctx.drawImage(canvas, 0, 0);
    ctx.restore();
  }

  onProgress?.({
    phase: 'vector_base',
    percent: 65,
    message: 'Рендеринг зон безпеки, меж районів та громад...',
  });

  // Helper to create repeating pattern on export canvas
  const createExportPattern = (
    patternType: DeepStatePatternType,
    color: string,
    opacity: number,
    density = 10,
    strokeWidth = 1.5
  ): CanvasPattern | null => {
    if (patternType === 'solid') return null;

    const s = Math.max(6, Math.round(density * visualScale));
    const sw = Math.max(1, Math.round(strokeWidth * visualScale));
    const pCanvas = document.createElement('canvas');
    pCanvas.width = s;
    pCanvas.height = s;
    const pCtx = pCanvas.getContext('2d');
    if (!pCtx) return null;

    pCtx.strokeStyle = hexToRgba(color, opacity);
    pCtx.fillStyle = hexToRgba(color, opacity);
    pCtx.lineWidth = sw;
    pCtx.lineCap = 'square';

    if (patternType === 'diagonal-right') {
      pCtx.beginPath();
      pCtx.moveTo(-s, 0); pCtx.lineTo(0, s);
      pCtx.moveTo(0, 0); pCtx.lineTo(s, s);
      pCtx.moveTo(0, -s); pCtx.lineTo(s, 0);
      pCtx.moveTo(s, 0); pCtx.lineTo(2 * s, s);
      pCtx.stroke();
    } else if (patternType === 'diagonal-left') {
      pCtx.beginPath();
      pCtx.moveTo(0, 0); pCtx.lineTo(s, -s);
      pCtx.moveTo(0, s); pCtx.lineTo(s, 0);
      pCtx.moveTo(0, 2 * s); pCtx.lineTo(s, s);
      pCtx.moveTo(-s, s); pCtx.lineTo(0, 0);
      pCtx.stroke();
    } else if (patternType === 'cross-hatch') {
      pCtx.beginPath();
      pCtx.moveTo(0, s / 2); pCtx.lineTo(s, s / 2);
      pCtx.moveTo(s / 2, 0); pCtx.lineTo(s / 2, s);
      pCtx.stroke();
    } else if (patternType === 'dots') {
      const r = Math.max(1.2, sw * 0.9);
      pCtx.beginPath();
      pCtx.arc(s / 2, s / 2, r, 0, Math.PI * 2);
      pCtx.fill();
    } else if (patternType === 'horizontal') {
      pCtx.beginPath();
      pCtx.moveTo(0, s / 2); pCtx.lineTo(s, s / 2);
      pCtx.stroke();
    } else if (patternType === 'vertical') {
      pCtx.beginPath();
      pCtx.moveTo(s / 2, 0); pCtx.lineTo(s / 2, s);
      pCtx.stroke();
    }

    return ctx.createPattern(pCanvas, 'repeat');
  };

  // 4. Render GeoJSON Boundaries & Danger Zones
  const drawGeoJsonGeometry = (
    geometry: any,
    fillColor?: string | CanvasPattern,
    strokeColor?: string,
    lineWidth = 2,
    dashArray?: number[],
    baseFillColor?: string,
    outerRingOnly = false
  ) => {
    if (!geometry) return;

    ctx.save();
    if (strokeColor && lineWidth > 0) {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      if (dashArray) ctx.setLineDash(dashArray);
      else ctx.setLineDash([]);
    }

    const drawRing = (coordinates: [number, number][]) => {
      ctx.beginPath();
      coordinates.forEach((coord, idx) => {
        const pt = proj(coord[1], coord[0]);
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      if (baseFillColor) {
        ctx.fillStyle = baseFillColor;
        ctx.fill('evenodd');
      }
      if (fillColor) {
        ctx.fillStyle = fillColor;
        ctx.fill('evenodd');
      }
      if (strokeColor && lineWidth > 0) ctx.stroke();
    };

    if (geometry.type === 'Polygon') {
      if (outerRingOnly && geometry.coordinates && geometry.coordinates.length > 0) {
        drawRing(geometry.coordinates[0]);
      } else {
        geometry.coordinates.forEach((ring: [number, number][]) => drawRing(ring));
      }
    } else if (geometry.type === 'MultiPolygon') {
      geometry.coordinates.forEach((poly: [number, number][][]) => {
        if (outerRingOnly && poly && poly.length > 0) {
          drawRing(poly[0]);
        } else {
          poly.forEach((ring: [number, number][]) => drawRing(ring));
        }
      });
    }

    ctx.restore();
  };

  // 4a. Hromada Boundaries (Межі громад та н/п)
  const isHromadaBoundariesEnabled = showHromadaBoundaries && (hromadaBoundariesConfig?.enabled ?? true);
  if (isHromadaBoundariesEnabled && hromadasGeojsonList) {
    const strokeColor = hromadaBoundariesConfig?.color || '#475569';
    const strokeWidth = (hromadaBoundariesConfig?.weight ?? 1.4) * visualScale;
    const strokeStyle = hromadaBoundariesConfig?.strokeStyle || 'dashed';
    const strokeOpacity = hromadaBoundariesConfig?.opacity ?? 0.85;

    let dashArray: number[] | undefined = undefined;
    if (strokeStyle === 'dashed') dashArray = [4 * visualScale, 4 * visualScale];
    else if (strokeStyle === 'dotted') dashArray = [3 * visualScale, 4 * visualScale];
    else if (strokeStyle === 'dash-dot') dashArray = [8 * visualScale, 4 * visualScale, 2 * visualScale, 4 * visualScale];

    const finalStroke = hexToRgba(strokeColor, strokeOpacity);

    hromadasGeojsonList.forEach((hromada) => {
      if (hromada.geojson) {
        drawGeoJsonGeometry(
          hromada.geojson.geometry || hromada.geojson,
          undefined,
          finalStroke,
          Math.max(1.2, strokeWidth),
          dashArray
        );
      }
    });
  }

  // 4a-2. Ukraine State Border (Державний кордон України 1991 - виключно зовнішній контур)
  const isUkraineBoundaryEnabled = showUkraineBoundary && (ukraineBoundaryConfig?.enabled ?? true);
  if (isUkraineBoundaryEnabled && ukraineBoundaryGeojson) {
    const strokeColor = ukraineBoundaryConfig?.color || '#f59e0b';
    const strokeWidth = (ukraineBoundaryConfig?.weight ?? 2.8) * visualScale;
    const strokeStyle = ukraineBoundaryConfig?.strokeStyle || 'solid';
    const strokeOpacity = ukraineBoundaryConfig?.opacity ?? 0.95;

    let dashArray: number[] | undefined = undefined;
    if (strokeStyle === 'dashed') dashArray = [8 * visualScale, 5 * visualScale];
    else if (strokeStyle === 'dotted') dashArray = [3 * visualScale, 4 * visualScale];
    else if (strokeStyle === 'dash-dot') dashArray = [10 * visualScale, 4 * visualScale, 2 * visualScale, 4 * visualScale];

    const finalStroke = hexToRgba(strokeColor, strokeOpacity);

    const geom = ukraineBoundaryGeojson.features ? ukraineBoundaryGeojson.features[0]?.geometry : (ukraineBoundaryGeojson.geometry || ukraineBoundaryGeojson);
    if (geom) {
      drawGeoJsonGeometry(
        geom,
        undefined,
        finalStroke,
        Math.max(2.0, strokeWidth),
        dashArray,
        undefined,
        true // outerRingOnly: strictly no internal lines or holes
      );
    }
  }

  // 4b. Kryvyi Rih Raion Boundary (Обводка району)
  const isDistrictBoundaryEnabled = showDistrictBoundary && (districtBoundaryConfig?.enabled ?? true);
  if (isDistrictBoundaryEnabled && kryvyiRihRaionGeojson) {
    const strokeColor = districtBoundaryConfig?.color || '#10b981';
    const strokeWidth = (districtBoundaryConfig?.weight ?? 2.2) * visualScale;
    const strokeStyle = districtBoundaryConfig?.strokeStyle || 'solid';
    const strokeOpacity = districtBoundaryConfig?.opacity ?? 0.95;

    let dashArray: number[] | undefined = undefined;
    if (strokeStyle === 'dashed') dashArray = [6 * visualScale, 5 * visualScale];
    else if (strokeStyle === 'dotted') dashArray = [3 * visualScale, 4 * visualScale];
    else if (strokeStyle === 'dash-dot') dashArray = [8 * visualScale, 4 * visualScale, 2 * visualScale, 4 * visualScale];

    const finalStroke = hexToRgba(strokeColor, strokeOpacity);

    drawGeoJsonGeometry(
      kryvyiRihRaionGeojson.geometry || kryvyiRihRaionGeojson,
      undefined,
      finalStroke,
      Math.max(1.8, strokeWidth),
      dashArray
    );
  }

  // 4c. Kryvyi Rih City Boundary (Обводка міста)
  const isCityBoundaryEnabled = showCityBoundary && (cityBoundaryConfig?.enabled ?? true);
  if (isCityBoundaryEnabled && kryvyiRihCityGeojson) {
    const strokeColor = cityBoundaryConfig?.color || '#38bdf8';
    const strokeWidth = (cityBoundaryConfig?.weight ?? 2.0) * visualScale;
    const strokeStyle = cityBoundaryConfig?.strokeStyle || 'dashed';
    const strokeOpacity = cityBoundaryConfig?.opacity ?? 0.95;

    let dashArray: number[] | undefined = undefined;
    if (strokeStyle === 'dashed') dashArray = [4 * visualScale, 4 * visualScale];
    else if (strokeStyle === 'dotted') dashArray = [3 * visualScale, 4 * visualScale];
    else if (strokeStyle === 'dash-dot') dashArray = [8 * visualScale, 4 * visualScale, 2 * visualScale, 4 * visualScale];

    const finalStroke = hexToRgba(strokeColor, strokeOpacity);
    const finalFill = hexToRgba(strokeColor, 0.05);

    drawGeoJsonGeometry(
      kryvyiRihCityGeojson.geometry || kryvyiRihCityGeojson,
      finalFill,
      finalStroke,
      Math.max(1.5, strokeWidth),
      dashArray
    );
  }

  // 4d. Highlighted Red Danger Zones / Searched Areas
  searchedAreas.forEach((area) => {
    if (area.geojson) {
      drawGeoJsonGeometry(
        area.geojson.geometry || area.geojson,
        area.color || 'rgba(239, 68, 68, 0.25)',
        area.borderColor || 'rgba(239, 68, 68, 0.90)',
        Math.max(2.0, 2.2 * visualScale)
      );
    }
  });

  // 4d-2. DeepStateMap Occupied Territories and Gray Zones
  if (deepStateOccupiedConfig?.enabled && deepStateGeoJson?.features?.length) {
    const occPatternType = deepStateOccupiedConfig.fillPattern || 'solid';
    const occPattern = occPatternType !== 'solid'
      ? createExportPattern(
          occPatternType,
          deepStateOccupiedConfig.fillColor || '#b91c1c',
          deepStateOccupiedConfig.fillOpacity ?? 0.35,
          deepStateOccupiedConfig.patternDensity || 10,
          deepStateOccupiedConfig.patternStrokeWidth || 1.5
        )
      : null;

    const grayPatternType = deepStateOccupiedConfig.grayZonePattern || 'diagonal-right';
    const grayPattern = grayPatternType !== 'solid'
      ? createExportPattern(
          grayPatternType,
          deepStateOccupiedConfig.grayZoneFillColor || '#6b7280',
          deepStateOccupiedConfig.grayZoneOpacity ?? 0.25,
          10,
          1.2
        )
      : null;

    deepStateGeoJson.features.forEach((feature: any) => {
      const isGray = feature?.properties?.zoneType === 'gray';
      if (isGray && !deepStateOccupiedConfig.includeGrayZone) return;

      if (isGray) {
        const fill = grayPattern || hexToRgba(deepStateOccupiedConfig.grayZoneFillColor || '#6b7280', deepStateOccupiedConfig.grayZoneOpacity ?? 0.25);
        const baseFill = grayPattern ? hexToRgba(deepStateOccupiedConfig.grayZoneFillColor || '#6b7280', 0.08) : undefined;
        const strokeColor = deepStateOccupiedConfig.grayZoneStrokeColor || '#4b5563';
        const strokeWidth = Math.max(1, (deepStateOccupiedConfig.grayZoneStrokeWidth ?? 1.2) * visualScale);
        const style = deepStateOccupiedConfig.grayZoneStrokeStyle || 'dashed';
        let dash: number[] | undefined = undefined;
        if (style === 'dashed') dash = [4 * visualScale, 4 * visualScale];
        else if (style === 'dotted') dash = [2 * visualScale, 3 * visualScale];
        else if (style === 'dash-dot') dash = [7 * visualScale, 3 * visualScale, 2 * visualScale, 3 * visualScale];

        drawGeoJsonGeometry(feature.geometry, fill, strokeColor, strokeWidth, dash, baseFill);
      } else {
        const fill = occPattern || hexToRgba(deepStateOccupiedConfig.fillColor || '#b91c1c', deepStateOccupiedConfig.fillOpacity ?? 0.35);
        const baseFill = occPattern && (deepStateOccupiedConfig.patternBgOpacity ?? 0.1) > 0
          ? hexToRgba(deepStateOccupiedConfig.fillColor || '#b91c1c', deepStateOccupiedConfig.patternBgOpacity ?? 0.1)
          : undefined;

        let strokeColor: string | undefined = deepStateOccupiedConfig.strokeColor || '#7f1d1d';
        let strokeWidth = Math.max(0.5, (deepStateOccupiedConfig.strokeWidth ?? 1.5) * visualScale);
        let dash: number[] | undefined = undefined;

        if (deepStateOccupiedConfig.showStroke === false || deepStateOccupiedConfig.strokeWidth <= 0) {
          strokeColor = undefined;
          strokeWidth = 0;
        } else {
          const style = deepStateOccupiedConfig.strokeStyle || 'solid';
          if (style === 'dashed') dash = [6 * visualScale, 4 * visualScale];
          else if (style === 'dotted') dash = [2 * visualScale, 3 * visualScale];
          else if (style === 'dash-dot') dash = [8 * visualScale, 3 * visualScale, 2 * visualScale, 3 * visualScale];

          if (deepStateOccupiedConfig.strokeOpacity !== undefined && deepStateOccupiedConfig.strokeOpacity < 1) {
            strokeColor = hexToRgba(strokeColor, deepStateOccupiedConfig.strokeOpacity);
          }
        }

        drawGeoJsonGeometry(feature.geometry, fill, strokeColor, strokeWidth, dash, baseFill);
      }
    });
  }

  // 4e. Air Alerts Polygons & Sirens ("3. шар тривог")
  if (showAlerts && showAlertPolygons && activeAlerts.length > 0) {
    try {
      const { oblasts, raions } = await getAlertGeojsonBoundaries();
      for (const alert of activeAlerts) {
        const visuals = getAlertVisuals(alert, language || 'uk');
        const fillColor = visuals.fillColor.startsWith('#')
          ? hexToRgba(visuals.fillColor, 0.28)
          : visuals.fillColor;
        const strokeColor = visuals.color || '#ef4444';

        // Draw oblast polygon
        if (alert.location_type === 'oblast' && oblasts?.features) {
          for (const feature of oblasts.features) {
            if (matchAlertToFeature(alert, feature.properties)) {
              drawGeoJsonGeometry(
                feature.geometry,
                fillColor,
                strokeColor,
                Math.max(2, 2.5 * visualScale),
                [6 * visualScale, 6 * visualScale]
              );
            }
          }
        } else if (raions?.features) {
          // Draw raion polygon
          for (const feature of raions.features) {
            if (matchAlertToFeature(alert, feature.properties)) {
              drawGeoJsonGeometry(
                feature.geometry,
                fillColor,
                strokeColor,
                Math.max(1.8, 2.2 * visualScale),
                [4 * visualScale, 4 * visualScale]
              );
            }
          }
        }

        // City alert sirens/markers removed per user requirement to keep city names clean
      }
    } catch (alertErr) {
      console.warn('Failed to render air alerts on high-res export', alertErr);
    }
  }

  // 5. Marker Threat Zones (Circular Range Radii)
  markers.forEach((m) => {
    if (m.hasZone) {
      const center = proj(m.lat, m.lng);
      const radiusKm = m.zoneRadiusKm || 15;
      // Calculate pixel radius on canvas
      const pEdge = proj(m.lat, m.lng + (radiusKm / (111.32 * Math.cos((m.lat * Math.PI) / 180))));
      const radiusPx = Math.abs(pEdge.x - center.x);

      ctx.save();
      ctx.beginPath();
      ctx.arc(center.x, center.y, radiusPx, 0, 2 * Math.PI);
      ctx.fillStyle = m.zoneColor ? `${m.zoneColor}22` : 'rgba(239, 68, 68, 0.18)';
      ctx.fill();
      ctx.strokeStyle = m.zoneColor || '#ef4444';
      ctx.lineWidth = Math.max(1.8, 2.0 * visualScale);
      ctx.setLineDash([8 * visualScale, 6 * visualScale]);
      ctx.stroke();
      ctx.restore();
    }
  });

  // 6. Drawn Lines (Polylines, Vectors, Arrows, Dashed Paths, Custom Endpoints)
  for (const line of drawnLines) {
    if (!line.points || line.points.length < 2) continue;

    const displayPoints = line.smoothed ? smoothPolylinePoints(line.points, 4) : line.points;
    const canvasPoints = displayPoints.map((pt) => proj(pt[0], pt[1]));

    ctx.save();
    ctx.strokeStyle = line.color || '#ef4444';
    ctx.lineWidth = Math.max(2, (line.weight || 5) * visualScale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (line.dashStyle === 'dashed') {
      ctx.setLineDash([12 * visualScale, 8 * visualScale]);
    } else if (line.dashStyle === 'dotted') {
      ctx.setLineDash([3 * visualScale, 6 * visualScale]);
    }

    ctx.beginPath();
    canvasPoints.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
    ctx.restore();

    // Line Start Endpoint
    if (canvasPoints.length >= 2 && line.startPointStyle && line.startPointStyle !== 'none') {
      const first = canvasPoints[0];
      const second = canvasPoints[1];
      const angle = Math.atan2(first.y - second.y, first.x - second.x);
      const startSize = Math.max(16, (line.startIconSize || 32)) * visualScale;

      ctx.save();
      if (line.startPointStyle === 'arrow') {
        const arrowLen = Math.max(14, (line.startIconSize || 22) * visualScale);
        ctx.fillStyle = line.color || '#ef4444';
        ctx.translate(first.x, first.y);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-arrowLen, -arrowLen * 0.45);
        ctx.lineTo(-arrowLen * 0.75, 0);
        ctx.lineTo(-arrowLen, arrowLen * 0.45);
        ctx.closePath();
        ctx.fill();
      } else if (line.startPointStyle === 'dot') {
        const dotRadius = Math.max(4, (line.startIconSize || 16) * visualScale * 0.4);
        ctx.fillStyle = line.color || '#ef4444';
        ctx.beginPath();
        ctx.arc(first.x, first.y, dotRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, 1.5 * visualScale);
        ctx.stroke();
      } else if (line.startPointStyle === 'explosion') {
        ctx.font = `${Math.round(startSize * 0.85)}px ${canvasFontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('💥', first.x, first.y);
      } else if (line.startPointStyle === 'custom_icon' && line.startCustomIconUrl) {
        try {
          const img = await loadImage(line.startCustomIconUrl);
          ctx.translate(first.x, first.y);
          const iconRot = line.startIconRotation !== undefined ? (line.startIconRotation * Math.PI) / 180 : angle;
          ctx.rotate(iconRot);
          ctx.drawImage(img, -startSize / 2, -startSize / 2, startSize, startSize);
        } catch (e) {
          console.warn('Failed to render line start icon', e);
        }
      }
      ctx.restore();
    }

    // Line End Endpoint
    if (canvasPoints.length >= 2 && line.endPointStyle && line.endPointStyle !== 'none') {
      const last = canvasPoints[canvasPoints.length - 1];
      const prev = canvasPoints[canvasPoints.length - 2];
      const angle = Math.atan2(last.y - prev.y, last.x - prev.x);
      const endSize = Math.max(16, (line.endIconSize || 32)) * visualScale;

      ctx.save();
      if (line.endPointStyle === 'arrow') {
        const arrowLen = Math.max(14, (line.endIconSize || 22) * visualScale);
        ctx.fillStyle = line.color || '#ef4444';
        ctx.translate(last.x, last.y);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-arrowLen, -arrowLen * 0.45);
        ctx.lineTo(-arrowLen * 0.75, 0);
        ctx.lineTo(-arrowLen, arrowLen * 0.45);
        ctx.closePath();
        ctx.fill();
      } else if (line.endPointStyle === 'dot') {
        const dotRadius = Math.max(4, (line.endIconSize || 16) * visualScale * 0.4);
        ctx.fillStyle = line.color || '#ef4444';
        ctx.beginPath();
        ctx.arc(last.x, last.y, dotRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, 1.5 * visualScale);
        ctx.stroke();
      } else if (line.endPointStyle === 'explosion') {
        ctx.font = `${Math.round(endSize * 0.85)}px ${canvasFontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('💥', last.x, last.y);
      } else if (line.endPointStyle === 'custom_icon' && line.endCustomIconUrl) {
        try {
          const img = await loadImage(line.endCustomIconUrl);
          ctx.translate(last.x, last.y);
          const iconRot = line.endIconRotation !== undefined ? (line.endIconRotation * Math.PI) / 180 : angle;
          ctx.rotate(iconRot);
          ctx.drawImage(img, -endSize / 2, -endSize / 2, endSize, endSize);
        } catch (e) {
          console.warn('Failed to render line end icon', e);
        }
      }
      ctx.restore();
    }

    // Line Label if specified
    if (line.label && canvasPoints.length >= 2) {
      ctx.save();
      const midIdx = Math.floor(canvasPoints.length / 2);
      const midPoint = canvasPoints[midIdx];
      const lSize = Math.round(Math.max(10, (line.labelSize || 11)) * visualScale);
      ctx.font = `bold ${lSize}px ${canvasFontFamily}`;
      const metrics = ctx.measureText(line.label);
      const pad = Math.round(5 * visualScale);
      const bw = metrics.width + pad * 2;
      const bh = lSize + pad * 1.5;

      drawRoundRect(ctx, midPoint.x - bw / 2, midPoint.y - bh / 2, bw, bh, Math.round(4 * visualScale));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fill();
      ctx.strokeStyle = line.color || '#ef4444';
      ctx.lineWidth = Math.max(1, 1.2 * visualScale);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(line.label, midPoint.x, midPoint.y);
      ctx.restore();
    }
  }

  // 7. Marker Direction Lines & Handles
  markers.forEach((m) => {
    const hasEndPoint = m.endPointStyle && m.endPointStyle !== 'none';
    if (hasEndPoint) {
      let finalEndLat = m.endLat;
      let finalEndLng = m.endLng;
      if (finalEndLat === undefined || finalEndLng === undefined) {
        const angleRad = ((m.rotation || 0) * Math.PI) / 180;
        finalEndLat = m.lat + Math.cos(angleRad) * 0.003;
        finalEndLng = m.lng + Math.sin(angleRad) * 0.005;
      }

      const pStart = proj(m.lat, m.lng);
      const pEnd = proj(finalEndLat, finalEndLng);

      ctx.save();
      ctx.strokeStyle = m.color && m.color !== 'none' ? m.color : '#ef4444';
      ctx.lineWidth = Math.max(1.8, (m.lineWidth || 3) * visualScale);
      ctx.setLineDash([10 * visualScale, 5 * visualScale, 2 * visualScale, 5 * visualScale]); // Dash-dotted
      ctx.beginPath();
      ctx.moveTo(pStart.x, pStart.y);
      ctx.lineTo(pEnd.x, pEnd.y);
      ctx.stroke();

      if (m.endPointStyle === 'explosion') {
        ctx.font = `${Math.round(24 * visualScale)}px ${canvasFontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('💥', pEnd.x, pEnd.y);
      }

      ctx.restore();
    }
  });

  onProgress?.({
    phase: 'settlements',
    percent: 78,
    message: 'Рендеринг назв населених пунктів (векторні підписи без розмиття)...',
  });

  // 8. Settlement Labels ("5. назви міст та н.п.")
  if (showSettlementLabels) {
    const userCustom = (customSettlements || []).filter((s) => !(s as any).isDeleted);
    const allSettlements = [
      ...SETTLEMENTS,
      ...userCustom.filter((cs) => !SETTLEMENTS.some((s) => s.id === cs.id)),
    ];

    allSettlements.forEach((item) => {
      const category = getSettlementCategory(item);
      if (disabledSettlementCategories.includes(category)) return;

      const isUserCustomPoint = item.id.startsWith('custom_');
      if (!isUserCustomPoint) {
        if (settlementLabelMode === 'districts_only' && item.type !== 'district') return;
        if (settlementLabelMode === 'districts_cities' && item.type !== 'district' && item.type !== 'city') return;
      }

      let minZoom = 0;
      if (item.type === 'district') minZoom = 0;
      else if (item.priority === 1) minZoom = 0;
      else if (item.priority === 2) minZoom = 3.0;
      else if (item.priority === 3) minZoom = 5.0;
      else if (item.priority === 4) minZoom = 6.0;
      else minZoom = 7.0;

      if (screenZoom < minZoom) return;

      const pos = proj(item.lat, item.lng);

      // Only draw if within reasonable canvas margin
      if (pos.x < -100 || pos.x > targetWidth + 100 || pos.y < -100 || pos.y > targetHeight + 100) return;

      let dotColor = '#94a3b8';
      let dotRingColor = '#64748b';
      let dotRadius = 3.5 * visualScale;
      let textColor = '#ffffff';
      let borderColor = '#334155';
      let fontSize = Math.round(11 * visualScale);
      let isBold = true;
      let isDistrict = item.type === 'district';

      if (isDistrict) {
        dotColor = '#fbbf24';
        dotRingColor = '#d97706';
        dotRadius = 6 * visualScale;
        textColor = '#fde68a';
        borderColor = 'rgba(245, 158, 11, 0.95)';
        fontSize = Math.round(15 * visualScale);
      } else if (item.priority === 1) {
        dotColor = '#22d3ee';
        dotRingColor = '#0284c7';
        dotRadius = 5.5 * visualScale;
        textColor = '#a5f3fc';
        borderColor = 'rgba(34, 211, 238, 0.95)';
        fontSize = Math.round(14.5 * visualScale);
      } else if (item.priority === 2) {
        dotColor = '#34d399';
        dotRingColor = '#059669';
        dotRadius = 4.8 * visualScale;
        textColor = '#a7f3d0';
        borderColor = 'rgba(52, 211, 153, 0.90)';
        fontSize = Math.round(13.5 * visualScale);
      } else if (item.priority === 3) {
        dotColor = '#38bdf8';
        dotRingColor = '#0284c7';
        dotRadius = 4 * visualScale;
        textColor = '#bae6fd';
        borderColor = 'rgba(56, 189, 248, 0.85)';
        fontSize = Math.round(12 * visualScale);
      } else {
        dotColor = '#e2e8f0';
        dotRingColor = '#94a3b8';
        dotRadius = 3.2 * visualScale;
        textColor = '#f1f5f9';
        borderColor = 'rgba(100, 116, 139, 0.85)';
        fontSize = Math.round(11 * visualScale);
        isBold = false;
      }

      ctx.save();

      // Dot Indicator with glow shadow
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 4 * visualScale;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, dotRadius, 0, 2 * Math.PI);
      ctx.fillStyle = dotColor;
      ctx.fill();
      ctx.strokeStyle = dotRingColor;
      ctx.lineWidth = Math.max(1, 1.8 * visualScale);
      ctx.stroke();

      // Text Badge
      ctx.font = `${isBold ? 'bold ' : ''}${fontSize}px ${canvasFontFamily}`;
      const text = isDistrict ? item.name.toUpperCase() : item.name;
      const textMetrics = ctx.measureText(text);
      const padX = Math.round(7 * visualScale);
      const padY = Math.round(3.5 * visualScale);
      const badgeW = textMetrics.width + padX * 2;
      const badgeH = fontSize + padY * 2;
      const badgeX = pos.x + dotRadius + Math.round(6 * visualScale);
      const badgeY = pos.y - badgeH / 2;

      // Badge background pill with shadow
      drawRoundRect(ctx, badgeX, badgeY, badgeW, badgeH, Math.round(6 * visualScale));
      ctx.fillStyle = 'rgba(2, 6, 23, 0.94)';
      ctx.fill();
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = Math.max(1, 1.4 * visualScale);
      ctx.stroke();

      // Text label
      ctx.shadowBlur = 0;
      ctx.fillStyle = textColor;
      ctx.textBaseline = 'middle';
      ctx.fillText(text, badgeX + padX, badgeY + badgeH / 2);

      ctx.restore();
    });
  }

  onProgress?.({
    phase: 'overlays',
    percent: 88,
    message: 'Накладення тактичних маркерів, символів та водяних знаків...',
  });

  // 9. Tactical Markers & Icons ("4. лого іконк")
  for (const m of markers) {
    const pos = proj(m.lat, m.lng);
    const mSize = Math.max(20, (m.size || 28) * visualScale);

    ctx.save();
    ctx.translate(pos.x, pos.y);
    if (m.rotation) {
      ctx.rotate((m.rotation * Math.PI) / 180);
    }

    try {
      let iconImg: HTMLImageElement | null = null;
      let isCustomBitmap = false;

      if (m.customIconUrl) {
        // User custom logo / icon
        iconImg = await loadBitmapImage(m.customIconUrl);
        isCustomBitmap = true;
      } else if (m.iconType === 'standard-aircraft') {
        iconImg = await loadBitmapImage('/img/aircraft.png');
        isCustomBitmap = true;
      } else if (m.iconType === 'standard-symbol-2') {
        iconImg = await loadBitmapImage('/img/icon2.png');
        isCustomBitmap = true;
      }

      if (iconImg) {
        if (m.color && m.color !== 'transparent' && m.color !== 'none' && m.color !== '#ffffff') {
          // Tint bitmap icon using offscreen buffer
          const offCanvas = document.createElement('canvas');
          offCanvas.width = Math.round(mSize);
          offCanvas.height = Math.round(mSize);
          const offCtx = offCanvas.getContext('2d');
          if (offCtx) {
            offCtx.drawImage(iconImg, 0, 0, mSize, mSize);
            offCtx.globalCompositeOperation = 'source-in';
            offCtx.fillStyle = m.color;
            offCtx.fillRect(0, 0, mSize, mSize);
            ctx.drawImage(offCanvas, -mSize / 2, -mSize / 2, mSize, mSize);
          } else {
            ctx.drawImage(iconImg, -mSize / 2, -mSize / 2, mSize, mSize);
          }
        } else {
          ctx.drawImage(iconImg, -mSize / 2, -mSize / 2, mSize, mSize);
        }
      } else {
        // Standard SVG content
        const svg = getIconSvgContent(m.iconType, m.color || '#ef4444', m.borderColor || '#ffffff');
        const svgImg = await loadSvgImage(svg);
        ctx.drawImage(svgImg, -mSize / 2, -mSize / 2, mSize, mSize);
      }
    } catch {
      // Fallback simple circle marker
      ctx.beginPath();
      ctx.arc(0, 0, mSize / 2, 0, 2 * Math.PI);
      ctx.fillStyle = m.color || '#ef4444';
      ctx.fill();
      ctx.strokeStyle = m.borderColor || '#ffffff';
      ctx.lineWidth = Math.max(2, 2.5 * visualScale);
      ctx.stroke();
    }

    ctx.restore();

    // Marker title badge if visible
    if (m.labelVisible && m.title) {
      ctx.save();
      const rawSize = m.labelFontSize && m.labelFontSize > 0 ? m.labelFontSize : 11.5;
      const labelFontSize = Math.round(rawSize * visualScale);
      ctx.font = `bold ${labelFontSize}px ${canvasFontFamily}`;
      const labelMetrics = ctx.measureText(m.title);
      const lPadX = Math.round(Math.max(4, rawSize * 0.55) * visualScale);
      const lPadY = Math.round(Math.max(2, rawSize * 0.25) * visualScale);
      const lWidth = labelMetrics.width + lPadX * 2;
      const lHeight = labelFontSize + lPadY * 2;
      const lX = pos.x - lWidth / 2;
      const lY = pos.y + mSize / 2 + Math.round(5 * visualScale);

      // Shadow & rounded pill for max legibility
      ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
      ctx.shadowBlur = 4 * visualScale;
      ctx.shadowOffsetY = 2 * visualScale;
      drawRoundRect(ctx, lX, lY, lWidth, lHeight, Math.round(4 * visualScale));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
      ctx.fill();
      ctx.strokeStyle = m.borderColor || m.color || '#38bdf8';
      ctx.lineWidth = Math.max(1, 1.4 * visualScale);
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText(m.title, pos.x, lY + lHeight / 2);
      ctx.restore();
    }
  }

  // 10. Watermark (Text or Image Tiled)
  if (watermarkType === 'image' && watermarkImageUrl) {
    try {
      const logoImg = await loadBitmapImage(watermarkImageUrl);
      const imgSize = Math.max(24, Math.round((watermarkSize || 48) * visualScale));
      const bgTileW = Math.round(Math.max(60 * visualScale, imgSize * 2.2));
      const bgTileH = Math.round(Math.max(50 * visualScale, imgSize * 1.8));
      const rotRad = ((watermarkRotation !== undefined ? watermarkRotation : -25) * Math.PI) / 180;
      const op = Math.max(0.04, Math.min(1.0, watermarkOpacity !== undefined ? watermarkOpacity : 0.20));

      ctx.save();
      ctx.globalAlpha = op;
      for (let y = -bgTileH; y < targetHeight + bgTileH * 2; y += bgTileH) {
        for (let x = -bgTileW; x < targetWidth + bgTileW * 2; x += bgTileW) {
          ctx.save();
          ctx.translate(x + bgTileW / 2, y + bgTileH / 2);
          ctx.rotate(rotRad);
          ctx.drawImage(logoImg, -imgSize / 2, -imgSize / 2, imgSize, imgSize);
          ctx.restore();
        }
      }
      ctx.restore();
    } catch (wmImgErr) {
      console.warn('Failed to render image watermark', wmImgErr);
    }
  } else if (watermarkType === 'text' && watermarkText) {
    ctx.save();
    const wmFontSize = Math.round((watermarkSize || 14) * visualScale * 1.3);
    ctx.font = `bold ${wmFontSize}px ${canvasFontFamily}`;
    ctx.fillStyle = theme === 'light' ? '#000000' : '#ffffff';
    ctx.globalAlpha = Math.max(0.04, Math.min(0.8, watermarkOpacity || 0.10));

    const stepX = Math.round(240 * visualScale);
    const stepY = Math.round(160 * visualScale);
    const rot = watermarkRotation !== undefined ? watermarkRotation : -22;

    ctx.rotate((rot * Math.PI) / 180);
    for (let x = -targetWidth; x < targetWidth * 2; x += stepX) {
      for (let y = -targetHeight; y < targetHeight * 2; y += stepY) {
        ctx.fillText(watermarkText, x, y);
      }
    }
    ctx.restore();
  }

  // 11. Top Tactical Logo Capsule ("1. лого")
  try {
    ctx.save();
    const logoTitle = mapLogoTitle;
    const logoAuthor = mapLogoSubtitle;
    const logoTitleColor = mapLogoTitleColor;
    const logoAuthorColor = mapLogoSubtitleColor;

    const titleFontSize = Math.round(mapLogoTitleSize * visualScale);
    const authorFontSize = Math.round(mapLogoSubtitleSize * visualScale);
    const tgIconSize = Math.round(16 * visualScale);

    ctx.font = `bold ${titleFontSize}px ${logoCanvasFontFamily}`;
    const titleWidth = ctx.measureText(logoTitle).width;

    ctx.font = `bold ${authorFontSize}px ${logoCanvasFontFamily}`;
    const authorWidth = ctx.measureText(logoAuthor).width;

    const padX = Math.round(16 * visualScale);
    const padY = Math.round(8 * visualScale);
    const gap = Math.round(8 * visualScale);
    const dividerW = Math.round(1 * visualScale);
    const totalContentW = titleWidth
      + gap
      + (logoAuthor ? dividerW + gap : 0)
      + (logoAuthor ? authorWidth + gap : 0)
      + (mapLogoShowTelegram ? tgIconSize : 0);
    const capsuleW = totalContentW + padX * 2;
    const capsuleH = Math.max(titleFontSize, tgIconSize) + padY * 2;
    const capsuleX = (targetWidth - capsuleW) / 2;
    const capsuleY = Math.round(16 * visualScale);

    // Draw capsule background with smooth shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 10 * visualScale;
    ctx.shadowOffsetY = 3 * visualScale;
    drawRoundRect(ctx, capsuleX, capsuleY, capsuleW, capsuleH, Math.round(mapLogoRadius * visualScale));
    ctx.fillStyle = hexToRgba(mapLogoBackground, mapLogoBackgroundOpacity / 100);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(mapLogoBorderColor, mapLogoBorderOpacity / 100);
    ctx.lineWidth = Math.max(1, 1.2 * visualScale);
    ctx.stroke();

    ctx.shadowBlur = 0;

    // Draw Title
    let curX = capsuleX + padX;
    const midY = capsuleY + capsuleH / 2;
    ctx.font = `bold ${titleFontSize}px ${logoCanvasFontFamily}`;
    ctx.fillStyle = logoTitleColor;
    ctx.textBaseline = 'middle';
    ctx.fillText(logoTitle, curX, midY);
    curX += titleWidth + gap;

    if (logoAuthor) {
      ctx.fillStyle = hexToRgba(mapLogoSubtitleColor, 0.30);
      ctx.fillRect(curX, midY - Math.round(7 * visualScale), dividerW, Math.round(14 * visualScale));
      curX += dividerW + gap;

      ctx.font = `bold ${authorFontSize}px ${logoCanvasFontFamily}`;
      ctx.fillStyle = logoAuthorColor;
      ctx.fillText(logoAuthor, curX, midY);
      curX += authorWidth + gap;
    }

    if (mapLogoShowTelegram) {
      const tgSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="${tgIconSize}" height="${tgIconSize}"><defs><linearGradient id="tg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#2AABEE"/><stop offset="100%" stop-color="#229ED9"/></linearGradient></defs><circle cx="14" cy="14" r="13" fill="url(#tg)"/><path d="M10.8 14.9L10.5 19.1C10.9 19.1 11.1 18.9 11.3 18.7L13.2 16.9L17.2 19.8C17.9 20.2 18.4 20.0 18.6 19.2L21.2 6.9C21.4 6.0 20.8 5.6 20.2 5.9L4.8 11.8C3.9 12.2 3.9 12.7 4.7 13.0L8.6 14.2L17.6 8.5C18.0 8.2 18.4 8.4 18.1 8.7L10.8 14.9Z" fill="white"/></svg>`;
      const tgImg = await loadSvgImage(tgSvg);
      ctx.drawImage(tgImg, curX, midY - tgIconSize / 2, tgIconSize, tgIconSize);
    }

    ctx.restore();
  } catch (logoErr) {
    console.warn('Failed to render top logo capsule', logoErr);
  }

  // 12. Tactical Legend Disclaimer Banner ("2. легенда")
  if (showLegendOverlay) {
    ctx.save();
    const defaultLegend =
      language === 'en'
        ? 'This map is for informational purposes only and is not an official source. The data displayed on the map is formed solely on the basis of information from the @krrig_alerts channel'
        : 'Ця карта має інформаційний характер, не є офіційним джерелом. Дані які відображені на карті сформовані виключно на основі інформації з каналу @krrig_alerts';
    const textToDisplay = legendOverlayText && legendOverlayText.trim().length > 0 ? legendOverlayText.trim() : defaultLegend;

    const legFontSize = Math.max(6, Math.round(legendTextSize * visualScale));
    ctx.font = `${legendTextWeight} ${legFontSize}px ${legendCanvasFontFamily}`;

    const padX = Math.round(legendTextPadding * visualScale);
    const padY = Math.round(Math.max(4, legendTextPadding * 0.67) * visualScale);
    const maxLegendW = Math.min(targetWidth * 0.88, Math.round(1100 * visualScale));

    // Word wrap lines cleanly so no text is truncated
    const words = textToDisplay.split(' ');
    const lines: string[] = [];
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const testWidth = ctx.measureText(testLine).width;
      if (testWidth > maxLegendW - padX * 2 && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);

    const lineHeight = Math.round(legFontSize * 1.45);
    const contentH = lines.length * lineHeight;
    const bannerH = contentH + padY * 2;

    let longestLineWidth = 0;
    for (const line of lines) {
      const w = ctx.measureText(line).width;
      if (w > longestLineWidth) longestLineWidth = w;
    }
    const bannerW = Math.min(maxLegendW, longestLineWidth + padX * 2);
    const bannerX = (targetWidth - bannerW) / 2;
    const bannerY = targetHeight - bannerH - Math.round(20 * visualScale);

    // Draw sleek rounded pill banner
    ctx.shadowColor = 'rgba(0, 0, 0, 0.40)';
    ctx.shadowBlur = 8 * visualScale;
    ctx.shadowOffsetY = 2 * visualScale;
    drawRoundRect(ctx, bannerX, bannerY, bannerW, bannerH, Math.round(legendTextRadius * visualScale));
    ctx.fillStyle = hexToRgba(legendTextBackground, legendTextBackgroundOpacity / 100);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(legendTextBorderColor, legendTextBorderOpacity / 100);
    ctx.lineWidth = Math.max(1, 1.2 * visualScale);
    ctx.stroke();

    ctx.shadowBlur = 0;

    // Text lines
    ctx.fillStyle = legendTextColor;
    ctx.textAlign = legendTextAlign as CanvasTextAlign;
    ctx.textBaseline = 'middle';
    const legendTextX = legendTextAlign === 'left'
      ? bannerX + padX
      : legendTextAlign === 'right'
        ? bannerX + bannerW - padX
        : targetWidth / 2;
    let textY = bannerY + padY + lineHeight / 2;
    for (const line of lines) {
      ctx.fillText(line, legendTextX, textY);
      textY += lineHeight;
    }

    ctx.restore();
  }

  // 13. Tactical Conventional Signs Legend ("УМОВНІ ПОЗНАЧЕННЯ:")
  if (mapLegendConfig && mapLegendConfig.enabled && mapLegendConfig.items && mapLegendConfig.items.length > 0) {
    const visibleItems = mapLegendConfig.items.filter((it) => it.visible !== false);
    if (visibleItems.length > 0) {
      try {
        ctx.save();
        const legendTitle = (mapLegendConfig.title && mapLegendConfig.title.trim()) || (language === 'en' ? 'CONVENTIONAL SIGNS:' : 'УМОВНІ ПОЗНАЧЕННЯ:');
        
        const titleFontSize = Math.max(12, Math.round(13.5 * visualScale));
        const textFontSize = Math.max(10, Math.round(11.5 * visualScale));
        const iconBoxSize = Math.max(18, Math.round(22 * visualScale));
        const rowPadY = Math.max(4, Math.round(5 * visualScale));
        const rowHeight = Math.max(iconBoxSize, textFontSize) + rowPadY * 2;
        const padX = Math.round(18 * visualScale);
        const padY = Math.round(14 * visualScale);
        const headerH = titleFontSize + Math.round(16 * visualScale);

        // Measure max widths for items
        ctx.font = `bold ${textFontSize}px ${fontCssFamily}`;
        let maxItemWidth = 0;
        for (const item of visibleItems) {
          const nameW = ctx.measureText(item.name || '').width;
          const countW = ctx.measureText(item.countText || '1 шт').width;
          const totalW = iconBoxSize + (12 * visualScale) + nameW + (20 * visualScale) + countW;
          if (totalW > maxItemWidth) maxItemWidth = totalW;
        }

        ctx.font = `900 ${titleFontSize}px ${fontCssFamily}`;
        const titleW = ctx.measureText(legendTitle).width;
        const minBoxW = Math.max(titleW + padX * 2, maxItemWidth + padX * 2, Math.round(270 * visualScale));
        const boxW = Math.min(targetWidth * 0.45, minBoxW);
        const boxH = padY * 2 + headerH + visibleItems.length * rowHeight;

        // Position on canvas
        let boxX = Math.round(24 * visualScale);
        let boxY = targetHeight - boxH - (showLegendOverlay ? Math.round(85 * visualScale) : Math.round(24 * visualScale));
        if (mapLegendConfig.position === 'top-left') {
          boxX = Math.round(24 * visualScale);
          boxY = Math.round(85 * visualScale);
        } else if (mapLegendConfig.position === 'top-right') {
          boxX = targetWidth - boxW - Math.round(24 * visualScale);
          boxY = Math.round(85 * visualScale);
        } else if (mapLegendConfig.position === 'bottom-right') {
          boxX = targetWidth - boxW - Math.round(24 * visualScale);
          boxY = targetHeight - boxH - (showLegendOverlay ? Math.round(85 * visualScale) : Math.round(24 * visualScale));
        }

        // Draw Apple Frosted Glass Container
        ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
        ctx.shadowBlur = Math.round(18 * visualScale);
        ctx.shadowOffsetY = Math.round(6 * visualScale);

        const glassRadius = Math.round(legendTextRadius * visualScale);
        drawRoundRect(ctx, boxX, boxY, boxW, boxH, glassRadius);

        const isLight = theme === 'light';

        ctx.fillStyle = hexToRgba(legendTextBackground, legendTextBackgroundOpacity / 100);
        ctx.fill();

        ctx.strokeStyle = hexToRgba(legendTextBorderColor, legendTextBorderOpacity / 100);
        ctx.lineWidth = Math.max(1, 1.2 * visualScale);
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;

        // Top Rim Specular Reflection line
        const rimGrad = ctx.createLinearGradient(boxX + padX, boxY + 1, boxX + boxW - padX, boxY + 1);
        rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        rimGrad.addColorStop(0.5, isLight ? 'rgba(255, 255, 255, 0.90)' : 'rgba(255, 255, 255, 0.50)');
        rimGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.strokeStyle = rimGrad;
        ctx.lineWidth = Math.max(1, 1.2 * visualScale);
        ctx.beginPath();
        ctx.moveTo(boxX + padX * 1.5, boxY + 1);
        ctx.lineTo(boxX + boxW - padX * 1.5, boxY + 1);
        ctx.stroke();

        // Draw title
        ctx.fillStyle = legendTextColor;
        ctx.font = `900 ${titleFontSize}px ${fontCssFamily}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(legendTitle, boxX + padX, boxY + padY);

        // Apple style subtle glass divider
        const dividerY = boxY + padY + titleFontSize + Math.round(8 * visualScale);
        ctx.strokeStyle = isLight ? 'rgba(203, 213, 225, 0.80)' : 'rgba(255, 255, 255, 0.15)';
        ctx.lineWidth = 1 * visualScale;
        ctx.beginPath();
        ctx.moveTo(boxX + padX, dividerY);
        ctx.lineTo(boxX + boxW - padX, dividerY);
        ctx.stroke();

        // Render items
        let curItemY = dividerY + Math.round(8 * visualScale);
        for (const item of visibleItems) {
          const itemMidY = curItemY + rowHeight / 2;
          const iconCenterX = boxX + padX + iconBoxSize / 2;

          // Apple row background capsule
          const rowInnerPad = Math.round(4 * visualScale);
          const rowBoxY = curItemY + rowInnerPad;
          const rowBoxH = rowHeight - rowInnerPad * 2;
          const rowBoxW = boxW - padX * 2;
          const rowRadius = Math.round(legendTextRadius * visualScale);
          drawRoundRect(ctx, boxX + padX, rowBoxY, rowBoxW, rowBoxH, rowRadius);
          ctx.fillStyle = hexToRgba(legendTextBackground, legendTextBackgroundOpacity / 100);
          ctx.fill();
          ctx.strokeStyle = hexToRgba(legendTextBorderColor, legendTextBorderOpacity / 100);
          ctx.lineWidth = 1 * visualScale;
          ctx.stroke();

          // Apple Glass Icon Box
          const iconBgRadius = Math.round(8 * visualScale);
          const iconBoxX = boxX + padX + Math.round(4 * visualScale);
          const iconBoxY = itemMidY - iconBoxSize / 2;
          drawRoundRect(ctx, iconBoxX, iconBoxY, iconBoxSize, iconBoxSize, iconBgRadius);
          ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.95)' : 'rgba(15, 23, 42, 0.90)';
          ctx.fill();
          ctx.strokeStyle = isLight ? 'rgba(203, 213, 225, 0.90)' : 'rgba(255, 255, 255, 0.20)';
          ctx.lineWidth = 1 * visualScale;
          ctx.stroke();

          const renderIconCenterX = iconBoxX + iconBoxSize / 2;

          // Render item icon
          ctx.save();
          if (item.customIconUrl) {
            try {
              const img = await loadImage(item.customIconUrl);
              ctx.drawImage(img, renderIconCenterX - iconBoxSize * 0.38, itemMidY - iconBoxSize * 0.38, iconBoxSize * 0.76, iconBoxSize * 0.76);
            } catch {
              ctx.fillStyle = item.color || '#ef4444';
              ctx.beginPath();
              ctx.arc(renderIconCenterX, itemMidY, iconBoxSize / 3, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (item.iconType === 'explosion') {
            ctx.font = `${Math.round(iconBoxSize * 0.85)}px ${canvasFontFamily}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('💥', renderIconCenterX, itemMidY);
          } else if (item.iconType === 'arrow') {
            ctx.font = `bold ${Math.round(iconBoxSize * 0.85)}px ${canvasFontFamily}`;
            ctx.fillStyle = item.color || '#ef4444';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('➔', renderIconCenterX, itemMidY);
          } else if (item.iconType === 'dot') {
            ctx.fillStyle = item.color || '#ef4444';
            ctx.beginPath();
            ctx.arc(renderIconCenterX, itemMidY, iconBoxSize / 3.5, 0, Math.PI * 2);
            ctx.fill();
          } else {
            try {
              const svg = getIconSvgContent(item.iconType || 'plane', item.color || '#ef4444', isLight ? '#0f172a' : '#ffffff');
              const svgImg = await loadSvgImage(svg);
              ctx.drawImage(svgImg, renderIconCenterX - iconBoxSize * 0.38, itemMidY - iconBoxSize * 0.38, iconBoxSize * 0.76, iconBoxSize * 0.76);
            } catch {
              ctx.fillStyle = item.color || '#ef4444';
              ctx.beginPath();
              ctx.arc(renderIconCenterX, itemMidY, iconBoxSize / 3, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();

          // Render Name
          ctx.fillStyle = legendTextColor;
          ctx.font = `bold ${textFontSize}px ${fontCssFamily}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          const nameX = iconBoxX + iconBoxSize + Math.round(10 * visualScale);
          ctx.fillText(item.name || (language === 'en' ? 'Object' : 'Обʼєкт'), nameX, itemMidY);

          // Render Count (Apple Pill Capsule)
          const countStr = item.countText || item.count || '1 шт';
          ctx.font = `900 ${textFontSize}px ${fontCssFamily}`;
          const countW = ctx.measureText(countStr).width;
          const countBadgePadX = Math.round(targetCountPadding * visualScale);
          const countBadgeH = Math.round(textFontSize * 1.6);
          const countBadgeW = countW + countBadgePadX * 2;
          const countBadgeX = boxX + boxW - padX - Math.round(8 * visualScale) - countBadgeW;

          const pillRadius = Math.round(targetCountRadius * visualScale);
          drawRoundRect(ctx, countBadgeX, itemMidY - countBadgeH / 2, countBadgeW, countBadgeH, pillRadius);
          ctx.fillStyle = hexToRgba(targetCountBackground, targetCountBackgroundOpacity / 100);
          ctx.fill();
          ctx.strokeStyle = hexToRgba(targetCountBorderColor, targetCountBorderOpacity / 100);
          ctx.lineWidth = 1 * visualScale;
          ctx.stroke();

          ctx.fillStyle = targetCountTextColor;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(countStr, countBadgeX + countBadgeW / 2, itemMidY);

          curItemY += rowHeight;
        }

        ctx.restore();
      } catch (legendErr) {
        console.warn('Failed to render conventional signs legend', legendErr);
      }
    }
  }

  onProgress?.({
    phase: 'encode',
    percent: 96,
    message: `Кодування PNG високої роздільності (${targetWidth}×${targetHeight} px)...`,
  });

  // 12. Convert Canvas to PNG Blob
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size === 0) {
          reject(new Error('Canvas PNG encoding failed or produced empty file'));
          return;
        }
        onProgress?.({
          phase: 'encode',
          percent: 100,
          message: 'Готово!',
        });
        resolve(blob);
      },
      'image/png',
      1.0
    );
  });
}

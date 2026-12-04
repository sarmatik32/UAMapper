import React, { useState } from 'react';
import { MapLegendConfig, MapLegendItem } from '../types';
import { getIconSvgContent, MONITORWAR_ICON_ASSETS } from './IconLibrary';
import { Layers, ChevronDown, ChevronUp, Edit2, Check, Plus, Trash2, X } from 'lucide-react';

interface MapLegendWidgetProps {
  config: MapLegendConfig;
  onUpdateConfig: (config: MapLegendConfig) => void;
  language: 'uk' | 'en';
  theme: 'light' | 'dark';
  fontFamily?: string;
}

export const MapLegendWidget: React.FC<MapLegendWidgetProps> = ({
  config,
  onUpdateConfig,
  language,
  theme,
  fontFamily,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCount, setEditingCount] = useState('');

  if (!config || !config.enabled) return null;

  const isUa = language === 'uk';
  const visibleItems = config.items?.filter((it) => it.visible !== false) || [];

  const handleStartEditCount = (item: MapLegendItem) => {
    setEditingId(item.id);
    setEditingCount(item.countText || '');
  };

  const handleSaveEditCount = (id: string) => {
    const updated = (config.items || []).map((it) =>
      it.id === id ? { ...it, countText: editingCount.trim() } : it
    );
    onUpdateConfig({ ...config, items: updated });
    setEditingId(null);
  };

  const handleToggleItemVisibility = (id: string) => {
    const updated = (config.items || []).map((it) =>
      it.id === id ? { ...it, visible: !it.visible } : it
    );
    onUpdateConfig({ ...config, items: updated });
  };

  const handleRemoveItem = (id: string) => {
    const updated = (config.items || []).filter((it) => it.id !== id);
    onUpdateConfig({ ...config, items: updated });
  };

  // Position classes
  let positionClasses = 'bottom-16 left-4';
  if (config.position === 'bottom-right') positionClasses = 'bottom-16 right-4';
  else if (config.position === 'top-left') positionClasses = 'top-16 left-4';
  else if (config.position === 'top-right') positionClasses = 'top-16 right-4';

  const renderIconBadge = (item: MapLegendItem) => {
    const color = item.color || '#ef4444';
    const isLightTheme = theme === 'light';
    const iconContainerClass = isLightTheme
      ? 'w-8 h-8 rounded-xl flex items-center justify-center p-1 bg-white/25 border border-white/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_2px_8px_rgba(15,23,42,0.08)] shrink-0 backdrop-blur-xl'
      : 'w-8 h-8 rounded-xl flex items-center justify-center p-1 bg-slate-950/30 border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] shrink-0 backdrop-blur-xl';

    const standardIconAsset = item.iconType === 'standard-aircraft'
      ? '/img/aircraft.png'
      : item.iconType === 'standard-symbol-2'
        ? '/img/icon2.png'
        : '';
    const recolorableAsset = item.customIconUrl || MONITORWAR_ICON_ASSETS[item.iconType || ''] || standardIconAsset;

    // Use the exact same silhouette-mask coloring as map markers. MonitorWar and
    // raster preset icons are image assets, so passing them through the SVG helper
    // leaves their original white artwork unchanged.
    if (recolorableAsset) {
      return (
        <div className={iconContainerClass} title={item.name}>
          <div
            className="w-6 h-6 drop-shadow-[0_1px_2px_rgba(15,23,42,0.28)]"
            style={{
              backgroundColor: color,
              WebkitMaskImage: `url("${recolorableAsset}")`,
              maskImage: `url("${recolorableAsset}")`,
              WebkitMaskSize: 'contain',
              maskSize: 'contain',
              WebkitMaskRepeat: 'no-repeat',
              maskRepeat: 'no-repeat',
              WebkitMaskPosition: 'center',
              maskPosition: 'center',
            }}
          />
        </div>
      );
    }

    if (item.iconType === 'explosion') {
      return (
        <div className={iconContainerClass} title={item.name}>
          <span className="text-[21px] leading-none drop-shadow-sm">💥</span>
        </div>
      );
    }

    if (item.iconType === 'arrow') {
      return (
        <div className={iconContainerClass} title={item.name}>
          <span className="text-[21px] leading-none font-black drop-shadow-sm" style={{ color }}>➔</span>
        </div>
      );
    }

    if (item.iconType === 'dot') {
      return (
        <div className={iconContainerClass} title={item.name}>
          <div className="w-4 h-4 rounded-full shadow-[0_1px_4px_rgba(15,23,42,0.28)]" style={{ backgroundColor: color }} />
        </div>
      );
    }

    // Match the map marker's actual fill color; keep the glass tile neutral.
    const svgString = getIconSvgContent(item.iconType || 'plane', color, isLightTheme ? '#ffffff' : '#0f172a');
    return (
      <div className={iconContainerClass} title={item.name}>
        <div
          className="w-6 h-6 flex items-center justify-center drop-shadow-[0_1px_2px_rgba(15,23,42,0.28)] [&>svg]:w-full [&>svg]:h-full"
          dangerouslySetInnerHTML={{ __html: svgString }}
        />
      </div>
    );
  };

  const isLight = theme === 'light';

  return (
    <div
      id="map-legend-widget-container"
      className={`fixed md:absolute z-[990] ${positionClasses} max-md:!top-auto max-md:!left-3 max-md:!right-3 max-md:!bottom-[calc(7rem+env(safe-area-inset-bottom))] select-none transition-all duration-300 pointer-events-auto w-[calc(100vw-24px)] max-w-[440px] md:w-auto md:max-w-[340px]`}
      style={{ fontFamily: fontFamily || 'inherit' }}
    >
      {/* Apple Frosted Glass Container with Specular Highlights */}
      <div
        className={`relative rounded-[20px] overflow-hidden transition-all duration-300 backdrop-blur-[28px] backdrop-saturate-[190%] border ${
          isLight
            ? 'bg-white/45 border-white/65 shadow-[0_18px_48px_rgba(15,23,42,0.20),0_3px_12px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] text-slate-900'
            : 'bg-slate-950/62 border-white/20 shadow-[0_20px_50px_rgba(0,0,0,0.48),inset_0_1px_1px_rgba(255,255,255,0.22)] text-white'
        }`}
        style={{ fontFamily: fontFamily || 'inherit' }}
      >
        {/* Apple-style glass reflections and soft top-to-bottom tint */}
        <div className={`absolute inset-0 pointer-events-none ${isLight ? 'bg-gradient-to-br from-white/55 via-white/12 to-slate-200/20' : 'bg-gradient-to-br from-white/15 via-white/[0.03] to-black/20'}`} />
        <div className={`absolute -top-12 -left-8 w-40 h-20 rounded-full blur-3xl pointer-events-none ${isLight ? 'bg-white/70' : 'bg-white/10'}`} />

        {/* Top Rim Specular Highlight */}
        <div
          className={`absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r ${
            isLight
              ? 'from-transparent via-white to-transparent'
              : 'from-transparent via-white/50 to-transparent'
          } pointer-events-none`}
        />

        {/* Header */}
        <div
          className={`relative z-[1] px-3.5 py-3 max-md:px-3 max-md:py-3.5 flex items-center justify-between gap-2 border-b cursor-pointer transition-colors backdrop-blur-xl ${
            isLight
              ? 'border-white/45 bg-white/22 hover:bg-white/38 text-slate-900'
              : 'border-white/12 bg-white/[0.045] hover:bg-white/[0.09] text-white'
          }`}
          onClick={() => setIsCollapsed(!isCollapsed)}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center border shadow-sm backdrop-blur-md ${
                isLight
                  ? 'bg-blue-600/10 border-blue-600/30 text-blue-600'
                  : 'bg-amber-400/20 border-amber-400/30 text-amber-400'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
            </div>
            <span
              className={`text-[11.5px] max-md:text-[11px] font-black tracking-[0.08em] uppercase min-w-0 ${
                isLight
                  ? 'text-slate-900'
                  : 'text-amber-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]'
              }`}
              style={{ fontFamily: fontFamily || 'inherit' }}
            >
              <span className="max-md:hidden">{config.title || (isUa ? 'УМОВНІ ПОЗНАЧЕННЯ:' : 'CONVENTIONAL SIGNS:')}</span>
              <span className="hidden max-md:inline text-[11px] font-black tracking-[0.055em] whitespace-nowrap">{isUa ? 'УМОВНІ ПОЗНАЧЕННЯ' : 'LEGEND'}</span>
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className={`text-[10.5px] max-md:text-[11px] font-black px-2.5 py-1 rounded-full border shadow-sm backdrop-blur-md shrink-0 ${
                isLight
                  ? 'bg-slate-200 border-slate-300/80 text-slate-800'
                  : 'bg-white/15 border-white/20 text-white'
              }`}
              style={{ fontFamily: fontFamily || 'inherit' }}
            >
              {visibleItems.length}
            </span>
            <button
              type="button"
              className={`w-7 h-7 rounded-full flex items-center justify-center border transition-all shrink-0 ${
                isLight
                  ? 'bg-slate-200/80 hover:bg-slate-300 border-slate-300/80 text-slate-700'
                  : 'bg-white/10 hover:bg-white/20 border border-white/20 text-white/90'
              }`}
              title={isCollapsed ? (isUa ? 'Розгорнути' : 'Expand') : (isUa ? 'Згорнути' : 'Collapse')}
            >
              {isCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Content Body */}
        {!isCollapsed && (
          <div className="relative z-[1] flex flex-row flex-nowrap items-stretch gap-2 p-2.5 overflow-x-auto overflow-y-hidden overscroll-x-contain custom-scrollbar max-w-full">
            {visibleItems.length === 0 ? (
              <div
                className={`py-3 px-2 text-center text-[11px] italic ${
                  isLight ? 'text-slate-500' : 'text-slate-300'
                }`}
              >
                {isUa
                  ? 'Немає умовних позначень. Налаштуйте їх у бічній панелі або натисніть "Автозаповнити".'
                  : 'No legend items. Configure them in the sidebar.'}
              </div>
            ) : (
              visibleItems.map((item) => {
                const isEditing = editingId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`flex flex-row items-center justify-between gap-2 px-2.5 py-2 min-w-[164px] max-w-[230px] shrink-0 rounded-xl border shadow-[0_2px_10px_rgba(15,23,42,0.05)] backdrop-blur-xl transition-all duration-200 text-xs ${
                      isLight
                        ? 'bg-white/24 hover:bg-white/42 border-white/48 shadow-[inset_0_1px_0_rgba(255,255,255,0.72),0_3px_10px_rgba(15,23,42,0.045)] text-slate-900'
                        : 'bg-white/[0.055] hover:bg-white/[0.10] border-white/12 text-white'
                    }`}
                  >
                    {/* Left: Icon + Name */}
                    <div className="flex items-center gap-2.5 min-w-0 pr-1">
                      {renderIconBadge(item)}
                      <span
                        className={`font-bold truncate text-[12.5px] tracking-tight ${
                          isLight
                            ? 'text-slate-900 font-extrabold'
                            : 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]'
                        }`}
                        style={{ fontFamily: fontFamily || 'inherit' }}
                        title={item.name}
                      >
                        {item.name || (isUa ? 'Без назви' : 'Unnamed')}
                      </span>
                    </div>

                    {/* Right: Quantity in Apple Pill Capsule (Editable) */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isEditing ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={editingCount}
                            onChange={(e) => setEditingCount(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveEditCount(item.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            autoFocus
                            placeholder="3 шт"
                            style={{ fontFamily: fontFamily || 'inherit' }}
                            className={`w-16 px-2 py-0.5 text-[11px] font-black rounded-full border focus:outline-none shadow-inner ${
                              isLight
                                ? 'bg-white border-blue-600 text-slate-900'
                                : 'bg-slate-900 border-amber-400 text-amber-300'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveEditCount(item.id)}
                            className={`w-5 h-5 rounded-full flex items-center justify-center shadow-sm font-bold ${
                              isLight
                                ? 'bg-blue-600 hover:bg-blue-700 text-white'
                                : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                            }`}
                            title={isUa ? 'Зберегти' : 'Save'}
                          >
                            <Check className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div
                          onClick={() => handleStartEditCount(item)}
                          className={`group/cnt cursor-pointer flex items-center gap-1.5 px-2.5 py-1 rounded-full border shadow-sm backdrop-blur-lg transition-all active:scale-95 ${
                            isLight
                              ? 'bg-blue-600/10 hover:bg-blue-600/20 border-blue-600/30 hover:border-blue-600/50 text-blue-700'
                              : 'bg-amber-400/20 hover:bg-amber-400/30 border-amber-400/40 hover:border-amber-400/70 text-amber-300'
                          }`}
                          title={isUa ? 'Натисніть щоб змінити кількість' : 'Click to edit count'}
                        >
                          <span
                            className={`font-black text-[11.5px] tracking-wide ${
                              isLight
                                ? 'text-blue-700'
                                : 'text-amber-300 drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)]'
                            }`}
                            style={{ fontFamily: fontFamily || 'inherit' }}
                          >
                            {item.countText || item.count || '1 шт'}
                          </span>
                          <Edit2
                            className={`w-2.5 h-2.5 opacity-0 group-hover/cnt:opacity-100 transition-opacity ${
                              isLight ? 'text-blue-600' : 'text-amber-400/70 group-hover/cnt:text-amber-300'
                            }`}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};

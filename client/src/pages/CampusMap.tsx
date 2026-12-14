import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Bike,
  Clock,
  Dumbbell,
  Footprints,
  MapPin,
  Navigation,
  ShoppingBag,
  Sparkles,
  Stamp,
  TrainFront,
  UtensilsCrossed,
  WifiOff,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { BackHeader, Card, Tag } from '../components/ui';
import { Live2DHaiBao } from '../components/Live2DHaiBao';
import { useApp } from '../store/AppProvider';
import {
  CATEGORY_LABEL,
  CAMPUS_GEO,
  amapNavUrl,
  bikeMinutes,
  formatKm,
  haversineKm,
  walkMinutes,
} from '../shared/campusGeoConfig';
import type { CampusGeo, Landmark, LandmarkCategory } from '../shared/campusGeoConfig';
import { CAMPUS_NAME, cn } from '../shared/utils';
import { lightStamp, listStamps, setHaiBaoSkin } from '../services/dataService';
import { nearbyPoiDistances } from '../services/aiClient';
import { getBikeCounts, getBusRoutes, getLibrarySeats } from '../shared/liveData';

const AMAP_TILE = 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}';
const OSM_TILE = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

type TileMode = 'amap' | 'osm' | 'fallback';
type MapLayer = 'main' | 'bikes' | 'poi' | 'stamps';

const LAYER_OPTIONS: { key: MapLayer; label: string }[] = [
  { key: 'main', label: '教学与食堂' },
  { key: 'bikes', label: '单车 / 电单车' },
  { key: 'poi', label: '周边生活圈' },
  { key: 'stamps', label: '文化印章' },
];

function bikeMarker(count: number): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div style="display:flex;align-items:center;gap:3px;padding:3px 7px;border-radius:999px;background:#E8F6FB;border:1.5px solid #0A6CA8;color:#004B97;font:700 10px/1.2 system-ui;box-shadow:0 4px 10px -4px rgba(0,75,151,.45)">🚲 ${count}</div>`,
    iconSize: [52, 24],
    iconAnchor: [26, 12],
  });
}

function poiMarker(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:9px;background:#FFF7E3;border:1.5px solid #C8A24A;color:#92600A;font:700 10px/1 system-ui;box-shadow:0 4px 10px -4px rgba(146,96,10,.5)">店</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

const CATEGORY_STYLE: Record<LandmarkCategory, { bg: string; fg: string; label: string }> = {
  canteen: { bg: '#FFF1E6', fg: '#B45309', label: '食' },
  teaching: { bg: '#EAF3FB', fg: '#004B97', label: '教' },
  library: { bg: '#E8F6FB', fg: '#0A6CA8', label: '书' },
  dorm: { bg: '#F1F5F9', fg: '#51677D', label: '宿' },
  sport: { bg: '#ECFDF5', fg: '#0E9F6E', label: '体' },
  gate: { bg: '#E0F2FE', fg: '#0369A1', label: '门' },
  culture: { bg: '#F5F3FF', fg: '#5B21B6', label: '文' },
  transit: { bg: '#FEF3C7', fg: '#B45309', label: '车' },
  food: { bg: '#FFF7ED', fg: '#C2410C', label: '味' },
  shop: { bg: '#FDF2F8', fg: '#9D174D', label: '店' },
};

const POI_ICON: Record<string, LucideIcon> = {
  mcd: UtensilsCrossed,
  kfc: UtensilsCrossed,
  gym: Dumbbell,
  metro: TrainFront,
  station: TrainFront,
  mall: ShoppingBag,
};

const TILE_FALLBACK_NOTICE = '地图服务暂不可用，已切换校园示意地图，地标与印章功能不受影响。';

function escapeHtml(raw: string): string {
  return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** 全部地标使用 L.divIcon 纯 HTML 标记，禁用默认 PNG 图标 */
function markerHtml(landmark: Landmark, lit: boolean): string {
  const meta = CATEGORY_STYLE[landmark.category];
  const ring = landmark.stampId
    ? lit
      ? 'border:2px solid #C8A24A;box-shadow:0 0 0 3px rgba(200,162,74,0.3),0 4px 10px -4px rgba(0,75,151,0.5);'
      : 'border:2px dashed #93C5E8;box-shadow:0 4px 10px -4px rgba(0,75,151,0.45);'
    : 'border:1.5px solid rgba(255,255,255,0.95);box-shadow:0 4px 10px -4px rgba(0,75,151,0.45);';
  return `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:11px;background:${meta.bg};color:${meta.fg};font-size:11px;font-weight:700;font-family:inherit;${ring}">${meta.label}</div>`;
}

function markerIcon(landmark: Landmark, lit: boolean): L.DivIcon {
  return L.divIcon({
    className: 'szz-div-icon',
    html: markerHtml(landmark, lit),
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -16],
  });
}

/** 独立子组件：挂载后统一 invalidateSize，避免容器尺寸未就绪导致灰底 */
function MapSizeKeeper({ map }: { map: L.Map }) {
  useEffect(() => {
    const timer = window.setTimeout(() => map.invalidateSize(), 60);
    return () => window.clearTimeout(timer);
  }, [map]);
  return null;
}

/** 瓦片三级兜底：纯 CSS / SVG 按经纬度线性投影渲染本地地标图 */
function FallbackMap({
  campus,
  stamps,
  onPick,
}: {
  campus: CampusGeo;
  stamps: { id: string; lit: boolean }[];
  onPick: (landmark: Landmark) => void;
}) {
  const bounds = useMemo(() => {
    const lats = campus.landmarks.map((l) => l.lat);
    const lngs = campus.landmarks.map((l) => l.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const padLat = Math.max(0.0009, (maxLat - minLat) * 0.2);
    const padLng = Math.max(0.0009, (maxLng - minLng) * 0.2);
    return {
      minLat: minLat - padLat,
      maxLat: maxLat + padLat,
      minLng: minLng - padLng,
      maxLng: maxLng + padLng,
    };
  }, [campus]);

  const project = (lat: number, lng: number) => ({
    x: ((lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * 100,
    y: ((bounds.maxLat - lat) / (bounds.maxLat - bounds.minLat)) * 100,
  });

  return (
    <div className="relative z-0 h-full w-full overflow-hidden bg-[#EAF4FB]">
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(rgba(0,75,151,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(0,75,151,0.07) 1px, transparent 1px)',
          backgroundSize: '34px 34px',
        }}
      />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <path
          d="M -10 82 C 14 70, 28 88, 46 72 S 76 50, 110 62"
          fill="none"
          stroke="#9FD3EC"
          strokeWidth={6}
          strokeLinecap="round"
          opacity={0.85}
          vectorEffect="non-scaling-stroke"
        />
        <path
          d="M -10 82 C 14 70, 28 88, 46 72 S 76 50, 110 62"
          fill="none"
          stroke="#7FC3E3"
          strokeWidth={1}
          strokeDasharray="4 4"
          opacity={0.7}
          vectorEffect="non-scaling-stroke"
        />
        <path
          d="M 22 -6 C 30 16, 20 34, 34 52 S 40 80, 32 106"
          fill="none"
          stroke="#BFE2F3"
          strokeWidth={3}
          strokeLinecap="round"
          opacity={0.9}
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      {campus.landmarks.map((landmark) => {
        const meta = CATEGORY_STYLE[landmark.category];
        const lit = !!stamps.find((s) => s.id === landmark.stampId)?.lit;
        const point = project(landmark.lat, landmark.lng);
        return (
          <button
            key={landmark.id}
            onClick={() => onPick(landmark)}
            className="absolute flex h-[26px] w-[26px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[9px] text-[10px] font-bold shadow-soft active:scale-95"
            style={{
              left: `${point.x}%`,
              top: `${point.y}%`,
              background: meta.bg,
              color: meta.fg,
              border: landmark.stampId
                ? lit
                  ? '2px solid #C8A24A'
                  : '2px dashed #93C5E8'
                : '1.5px solid #fff',
            }}
            aria-label={landmark.name}
          >
            {meta.label}
          </button>
        );
      })}

      <div className="pointer-events-none absolute inset-x-0 top-[54px] flex justify-center">
        <span className="rounded-full bg-white/85 px-2 py-[3px] text-[9px] font-medium text-ink-500 shadow-sm backdrop-blur">
          {CAMPUS_NAME[campus.id]} · 校园示意地图
        </span>
      </div>
    </div>
  );
}

export function CampusMap() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { campusId, rev, user, bump, toast, switchCampus, showAchievement } = useApp();

  const campus = CAMPUS_GEO[campusId];
  const [tileMode, setTileMode] = useState<TileMode>('amap');
  const [hostEl, setHostEl] = useState<HTMLDivElement | null>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [selected, setSelected] = useState<Landmark | null>(null);
  const layerParam = searchParams.get('layer');
  const [layer, setLayer] = useState<MapLayer>(
    layerParam === 'bikes' || layerParam === 'poi' || layerParam === 'stamps' ? layerParam : 'main',
  );
  const chooseLayer = (next: MapLayer) => {
    setLayer(next);
    setSearchParams(next === 'main' ? {} : { layer: next }, { replace: true });
  };

  const stamps = useMemo(() => listStamps(), [rev]);
  const poiList = useMemo(() => nearbyPoiDistances(campusId), [campusId]);
  const gate = useMemo(() => campus.landmarks.find((l) => l.category === 'gate'), [campus]);
  const litCount = stamps.filter((s) => s.lit).length;

  /* 海宝点击播报的当前校区实况 */
  const broadcastLines = useMemo(() => {
    const bikes = getBikeCounts(campusId);
    const seats = getLibrarySeats(campusId);
    const buses = getBusRoutes(campusId);
    const lit = stamps.filter((s) => s.lit).length;
    return [
      `${CAMPUS_NAME[campusId]}实况：共享单车 / 电单车约 ${bikes.total} 辆可用`,
      `图书馆余座约 ${seats[0]?.available ?? 0} 个，${seats[0]?.aiTip ?? 'AI 正在实时统计'}`,
      `下一班 ${buses[0]?.name ?? '校巴'} 约 ${buses[0]?.nextMinutes ?? 0} 分钟后发车`,
      `三校区文化印章已点亮 ${lit}/4，还差 ${4 - lit} 枚`,
    ];
  }, [campusId, stamps]);

  const handlePick = useCallback(
    (landmark: Landmark) => {
      setSelected(landmark);
      if (!landmark.stampId) return;
      const already = listStamps().find((s) => s.id === landmark.stampId)?.lit;
      if (already) {
        toast('这枚文化印章已经点亮，可在顶部查看收集进度', 'info');
        return;
      }
      const result = lightStamp(landmark.stampId);
      toast(result.message, result.ok ? 'success' : 'error');
      if (result.ok) {
        bump();
        if (result.achievement) showAchievement(result.achievement);
      }
    },
    [bump, showAchievement, toast],
  );

  /* 地图实例：仅在容器挂载时创建 */
  useEffect(() => {
    if (!hostEl) return;
    const instance = L.map(hostEl, {
      center: L.latLng(campus.center.lat, campus.center.lng),
      zoom: campus.zoom - 1,
      zoomControl: false,
      attributionControl: true,
    });
    L.control.zoom({ position: 'bottomright' }).addTo(instance);
    setMap(instance);
    return () => {
      instance.remove();
      setMap(null);
    };
  }, [hostEl]);

  /* 校区分段切换后 flyTo 重新定位并校正尺寸 */
  const firstFly = useRef(true);
  useEffect(() => {
    if (!map) return;
    const target = L.latLng(campus.center.lat, campus.center.lng);
    if (firstFly.current) {
      firstFly.current = false;
      map.setView(target, campus.zoom - 1, { animate: false });
    } else {
      map.flyTo(target, campus.zoom - 1, { duration: 0.9 });
    }
    const timer = window.setTimeout(() => map.invalidateSize(), 120);
    return () => window.clearTimeout(timer);
  }, [map, campusId, campus]);

  /* 瓦片三级兜底 */
  useEffect(() => {
    if (!map || tileMode === 'fallback') return;
    const layer =
      tileMode === 'amap'
        ? L.tileLayer(AMAP_TILE, {
            subdomains: '1234',
            minZoom: 3,
            maxZoom: 19,
            detectRetina: true,
            attribution: '© 高德地图',
          })
        : L.tileLayer(OSM_TILE, {
            minZoom: 3,
            maxZoom: 19,
            attribution: '© OpenStreetMap',
          });

    let switched = false;
    let loaded = false;
    const onLoad = () => {
      loaded = true;
    };
    layer.on('load', onLoad);
    layer.on('tileerror', () => {
      if (switched) return;
      switched = true;
      setTileMode(tileMode === 'amap' ? 'osm' : 'fallback');
    });
    const timer = window.setTimeout(() => {
      if (!loaded && !switched) {
        switched = true;
        setTileMode(tileMode === 'amap' ? 'osm' : 'fallback');
      }
    }, tileMode === 'amap' ? 6000 : 7000);
    layer.addTo(map);

    return () => {
      window.clearTimeout(timer);
      layer.off('load', onLoad);
      layer.remove();
    };
  }, [map, tileMode]);

  /* 地标 marker 全部走 L.divIcon，按图层切换 */
  useEffect(() => {
    if (!map) return;
    const group = L.layerGroup();

    if (layer === 'bikes') {
      getBikeCounts(campusId).areas.forEach((area) => {
        const landmark = campus.landmarks.find((l) => l.name === area.name);
        if (!landmark) return;
        const marker = L.marker(L.latLng(landmark.lat, landmark.lng), {
          icon: bikeMarker(area.count),
          title: `${area.name} · ${area.count} 辆`,
        });
        marker.bindPopup(
          `<div style="font-weight:700;font-size:12px;color:#0B1B2B">${escapeHtml(area.name)}</div><div style="margin-top:3px;font-size:10px;color:#51677D">电单车 / 单车约 ${area.count} 辆</div>`,
        );
        group.addLayer(marker);
      });
    } else if (layer === 'poi') {
      campus.externals.forEach((poi) => {
        const marker = L.marker(L.latLng(poi.lat, poi.lng), { icon: poiMarker(), title: poi.name });
        marker.bindPopup(
          `<div style="font-weight:700;font-size:12px;color:#0B1B2B">${escapeHtml(poi.name)}</div><div style="margin-top:3px;font-size:10px;color:#51677D">${escapeHtml(poi.address)}</div>`,
        );
        marker.on('click', () => window.open(amapNavUrl(poi.name, poi), '_blank', 'noopener,noreferrer'));
        group.addLayer(marker);
      });
    } else {
      campus.landmarks
        .filter((landmark) => (layer === 'stamps' ? Boolean(landmark.stampId) : true))
        .forEach((landmark) => {
          const lit = !!stamps.find((s) => s.id === landmark.stampId)?.lit;
          const marker = L.marker(L.latLng(landmark.lat, landmark.lng), {
            icon: markerIcon(landmark, lit),
            title: landmark.name,
          });
          marker.bindPopup(
            `<div style="min-width:136px"><div style="font-weight:700;font-size:12px;color:#0B1B2B">${escapeHtml(
              landmark.name,
            )}</div><div style="margin-top:3px;font-size:10px;line-height:1.5;color:#51677D">${escapeHtml(
              landmark.desc,
            )}</div></div>`,
          );
          marker.on('click', () => handlePick(landmark));
          group.addLayer(marker);
        });
    }

    group.addTo(map);
    return () => {
      group.remove();
    };
  }, [map, campusId, stamps, handlePick, layer]);

  const selectedKm = selected && gate ? haversineKm(selected, gate) : 0;
  const selectedStamp = selected?.stampId ? stamps.find((s) => s.id === selected.stampId) : undefined;

  const openNav = (name: string, point: { lat: number; lng: number }) => {
    window.open(amapNavUrl(name, point), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="pb-6">
      <BackHeader
        title="互动地图"
        subtitle={`${CAMPUS_NAME[campusId]} · 三校区文化印章`}
        onBack={() => navigate(-1)}
        right={<Tag color="#92600A" bg="#FFF7E3" dot="#C8A24A">印章 {litCount}/4</Tag>}
      />

      <div className="px-3 pt-2">
        <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {LAYER_OPTIONS.map((option) => (
            <button
              key={option.key}
              onClick={() => chooseLayer(option.key)}
              className={cn(
                'shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold transition',
                layer === option.key ? 'bg-hohai-700 text-white shadow-sm' : 'bg-white text-ink-500 shadow-sm',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="relative z-0 isolate h-[380px] w-full overflow-hidden rounded-2xl border border-white shadow-soft">
          {tileMode === 'fallback' ? (
            <FallbackMap campus={campus} stamps={stamps} onPick={handlePick} />
          ) : (
            <div ref={setHostEl} className="relative z-0 h-full w-full" style={{ height: '100%' }} />
          )}

          {/* 悬浮层：三校区文化印章收集进度 */}
          <div className="absolute inset-x-2 top-2 z-[500] rounded-xl bg-white/95 px-1.5 py-1.5 shadow-soft backdrop-blur">
            <div className="flex items-center gap-1">
              {stamps.map((stamp) => (
                <button
                  key={stamp.id}
                  onClick={() => {
                    if (stamp.campusId === campusId) {
                      toast(`当前已在${CAMPUS_NAME[campusId]}，点击地图地标即可点亮`, 'info');
                      return;
                    }
                    switchCampus(stamp.campusId);
                    setSelected(null);
                    toast(`已切换到${CAMPUS_NAME[stamp.campusId]}，寻找「${stamp.name}」`, 'success');
                  }}
                  className={cn(
                    'flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-lg px-1 py-1 transition',
                    stamp.lit ? 'bg-[#FFF7E3]' : 'bg-hohai-50',
                    stamp.campusId === campusId && 'ring-1 ring-hohai-200',
                  )}
                >
                  <Stamp size={13} className={stamp.lit ? 'text-[#C8A24A]' : 'text-ink-300'} />
                  <span
                    className={cn(
                      'w-full truncate text-center text-[8.5px] leading-none',
                      stamp.lit ? 'font-semibold text-[#92600A]' : 'text-ink-300',
                    )}
                  >
                    {stamp.name}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* 悬浮层：地图控件由 Leaflet 命令式创建 */}
          {map && <MapSizeKeeper map={map} />}
        </div>

        {tileMode === 'fallback' && (
          <div className="mt-2 flex items-start gap-1.5 rounded-xl bg-[#FFF7E6] px-3 py-2">
            <WifiOff size={12} className="mt-[1px] shrink-0 text-[#B45309]" />
            <p className="text-[9.5px] leading-snug text-[#92600A]">{TILE_FALLBACK_NOTICE}</p>
          </div>
        )}

        <div className="mb-2 mt-3.5 flex items-end justify-between px-1">
          <h3 className="text-[15px] font-bold leading-tight text-ink-900">周边真实距离</h3>
          <span className="text-[10px] text-ink-400">点击唤起高德导航</span>
        </div>

        <div className="space-y-2">
          {poiList.map((poi) => {
            const Icon = POI_ICON[poi.category] ?? MapPin;
            return (
              <Card key={poi.id} className="flex items-center gap-2.5 px-3 py-2.5" onClick={() => openNav(poi.name, poi)}>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-hohai-50 text-hohai-600">
                  <Icon size={14} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-medium text-ink-800">{poi.name}</div>
                  <div className="mt-0.5 truncate text-[9.5px] text-ink-400">{poi.address}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[11.5px] font-bold text-hohai-700">{poi.text}</div>
                  <div className="mt-0.5 flex items-center justify-end gap-1 text-[9px] text-ink-400">
                    <Footprints size={9} />
                    {poi.walk} 分钟
                    <Bike size={9} className="ml-0.5" />
                    {bikeMinutes(poi.km)} 分钟
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        <div className="mb-2 mt-3.5 flex items-end justify-between px-1">
          <h3 className="text-[15px] font-bold leading-tight text-ink-900">三校区文化印章</h3>
          <span className="text-[10px] text-ink-400">集齐 4 枚解锁成就</span>
        </div>

        <div className="space-y-1.5">
          {stamps.map((stamp) => (
            <Card
              key={stamp.id}
              className="flex items-center gap-2.5 px-3 py-2.5"
              onClick={() => {
                if (stamp.campusId !== campusId) {
                  switchCampus(stamp.campusId);
                  setSelected(null);
                  toast(`已切换到${CAMPUS_NAME[stamp.campusId]}`, 'success');
                }
              }}
            >
              <div
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl',
                  stamp.lit ? 'bg-[#FFF7E3] text-[#C8A24A]' : 'bg-hohai-50 text-ink-300',
                )}
              >
                <Stamp size={15} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <span className={cn('truncate text-[12px] font-semibold', stamp.lit ? 'text-[#92600A]' : 'text-ink-700')}>
                    {stamp.name}
                  </span>
                  <Tag color={stamp.lit ? '#92600A' : '#7B8FA3'} bg={stamp.lit ? '#FFF7E3' : '#F1F5F9'}>
                    {stamp.lit ? '已点亮' : '未点亮'}
                  </Tag>
                </div>
                <div className="mt-0.5 truncate text-[9.5px] text-ink-400">{stamp.motto}</div>
              </div>
              <span className="shrink-0 text-[9px] text-ink-300">{CAMPUS_NAME[stamp.campusId]}</span>
            </Card>
          ))}
        </div>
      </div>

      {/* 地标详情卡（吸底） */}
      {selected && (
        <div className="fixed inset-x-0 bottom-[66px] z-[500] mx-auto w-full max-w-[420px] px-3">
          <Card className="relative p-3">
            <button
              onClick={() => setSelected(null)}
              className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-hohai-50 text-ink-400 active:scale-95"
              aria-label="关闭"
            >
              <X size={13} />
            </button>
            <div className="flex items-center gap-2 pr-7">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold"
                style={{
                  background: CATEGORY_STYLE[selected.category].bg,
                  color: CATEGORY_STYLE[selected.category].fg,
                }}
              >
                {CATEGORY_STYLE[selected.category].label}
              </span>
              <div className="min-w-0">
                <div className="truncate text-[13.5px] font-bold text-ink-900">{selected.name}</div>
                <div className="mt-0.5 text-[9.5px] text-ink-400">
                  {CATEGORY_LABEL[selected.category]} · {CAMPUS_NAME[selected.campusId]}
                </div>
              </div>
            </div>

            <p className="mt-1.5 text-[10.5px] leading-relaxed text-ink-500">{selected.desc}</p>

            <div className="mt-2 flex items-center gap-3 rounded-lg bg-hohai-50 px-2.5 py-1.5 text-[10px] text-ink-600">
              <span className="flex items-center gap-1">
                <Footprints size={11} className="text-hohai-500" />
                到主校门 {formatKm(selectedKm)}
              </span>
              <span className="flex items-center gap-1">
                <Clock size={11} className="text-hohai-500" />
                步行 {walkMinutes(selectedKm)} 分钟
              </span>
            </div>

            <div className="mt-2 flex items-center gap-2">
              <button
                onClick={() => openNav(selected.name, selected)}
                className="flex flex-1 items-center justify-center gap-1 rounded-xl py-2 text-[12px] font-semibold text-white hohai-gradient shadow-soft active:scale-[0.99]"
              >
                <Navigation size={13} />
                高德导航
              </button>
              {selected.stampId && (
                <span
                  className={cn(
                    'flex items-center gap-1 rounded-lg px-2 py-1.5 text-[9.5px] font-medium',
                    selectedStamp?.lit ? 'bg-[#FFF7E3] text-[#92600A]' : 'bg-hohai-50 text-hohai-600',
                  )}
                >
                  <Sparkles size={10} />
                  {selectedStamp?.lit ? '印章已点亮' : '点击即点亮印章'}
                </span>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* 右下角海宝（Live2D） */}
      <div
        className="pointer-events-none fixed left-1/2 z-[500] w-full max-w-[420px] -translate-x-1/2 px-2 transition-all duration-300"
        style={{ bottom: selected ? 258 : 72 }}
      >
        <div className="pointer-events-auto flex justify-end">
          <Live2DHaiBao
            size={116}
            skin={user.avatarSkin}
            lines={broadcastLines}
            showSkinPicker
            onSkinChange={(skin) => {
              setHaiBaoSkin(skin);
              bump();
              toast('海宝皮肤已保存', 'success');
            }}
          />
        </div>
      </div>
    </div>
  );
}

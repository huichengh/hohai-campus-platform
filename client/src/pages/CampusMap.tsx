import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPinned, Navigation, Sparkles, Stamp, WifiOff } from 'lucide-react';
import { BackHeader, Card, ProgressBar, Segmented, Tag } from '../components/ui';
import { Live2DHaiBao } from '../components/Live2DHaiBao';
import { useApp } from '../store/AppProvider';
import { CAMPUS_GEO, amapSearchUrl, gcj02ToWgs84 } from '../shared/campusGeoConfig';
import type { CampusId } from '../shared/types';
import { CAMPUS_TABS, HAIBAO_SKINS } from '../shared/constants';
import { CAMPUS_NAME, cn } from '../shared/utils';
import { getBikeCounts, getBusRoutes, getLibrarySeats } from '../shared/liveData';
import { lightStamp, listSkins, listStamps, setHaiBaoSkin } from '../services/dataService';

const AMAP_TILE = 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}';
const OSM_TILE = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

type TileMode = 'amap' | 'osm' | 'fallback';
type StampScope = 'campus' | 'all';

/** 地图：三校区干净官方底图 + 9 大标志性地标打卡奖励 */
export function CampusMap() {
  const navigate = useNavigate();
  const { campusId, rev, user, bump, toast, switchCampus, showAchievement } = useApp();
  const campus = CAMPUS_GEO[campusId];
  const [tileMode, setTileMode] = useState<TileMode>('amap');
  const [hostEl, setHostEl] = useState<HTMLDivElement | null>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [scope, setScope] = useState<StampScope>('campus');
  const [cheer, setCheer] = useState<{ key: number; text: string }>({ key: 0, text: '' });

  const stamps = useMemo(() => listStamps(), [rev]);
  const litCount = stamps.filter((s) => s.lit).length;
  const earned = stamps.filter((s) => s.lit).reduce((sum, s) => sum + s.points, 0);
  const visible = scope === 'campus' ? stamps.filter((s) => s.campusId === campusId) : stamps;

  /* 海宝点击播报的当前校区实况 */
  const broadcastLines = useMemo(() => {
    const bikes = getBikeCounts(campusId);
    const seats = getLibrarySeats(campusId);
    const buses = getBusRoutes(campusId);
    const remain = stamps.length - litCount;
    return [
      `${CAMPUS_NAME[campusId]}实况：共享单车 / 电单车约 ${bikes.total} 辆可用`,
      `图书馆余座约 ${seats[0]?.available ?? 0} 个，${seats[0]?.aiTip ?? 'AI 正在实时统计'}`,
      `下一班 ${buses[0]?.name ?? '校巴'} 约 ${buses[0]?.nextMinutes ?? 0} 分钟后发车`,
      remain > 0
        ? `三校区标志性地标印章已点亮 ${litCount}/9，还差 ${remain} 枚解锁「三校区行走者」`
        : '三校区 9 枚地标印章已全部点亮，「三校区行走者」成就已解锁！',
    ];
  }, [campusId, stamps, litCount]);

  /* 地图实例：仅在容器挂载时创建，底图不叠加任何自定义标点 */
  useEffect(() => {
    if (!hostEl) return;
    const instance = L.map(hostEl, {
      center: L.latLng(campus.center.lat, campus.center.lng),
      zoom: campus.zoom,
      zoomControl: false,
      attributionControl: true,
    });
    L.control.zoom({ position: 'bottomright' }).addTo(instance);
    setMap(instance);
    const timer = window.setTimeout(() => instance.invalidateSize(), 80);
    return () => {
      window.clearTimeout(timer);
      instance.remove();
      setMap(null);
    };
  }, [hostEl]);

  /* 三校区切换 / 底图切换：平滑飞往对应校区视野 */
  const firstFly = useRef(true);
  useEffect(() => {
    if (!map) return;
    const container = map.getContainer();
    if (!container || !container.isConnected) return;
    map.stop();
    const center = tileMode === 'osm' ? gcj02ToWgs84(campus.center) : campus.center;
    const target = L.latLng(center.lat, center.lng);
    if (firstFly.current) {
      firstFly.current = false;
      map.setView(target, campus.zoom, { animate: false });
    } else {
      map.flyTo(target, campus.zoom, { duration: 0.9 });
    }
    const timer = window.setTimeout(() => {
      if (map.getContainer()?.isConnected) map.invalidateSize();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [map, campusId, campus, tileMode]);

  /* 瓦片三级兜底：高德 → OSM → 纯文字提示 */
  useEffect(() => {
    if (!map || tileMode === 'fallback') return;
    if (!map.getContainer()?.isConnected) return;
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

  const light = (stamp: { id: string; name: string; points: number }) => {
    const result = lightStamp(stamp.id);
    toast(result.message, result.ok ? 'success' : 'error');
    if (result.ok) {
      setCheer({ key: Date.now(), text: `太棒啦！点亮「${stamp.name}」，浪花 +${stamp.points}！` });
      bump();
      if (result.achievement) showAchievement(result.achievement);
    }
  };

  return (
    <div className="pb-44">
      <BackHeader
        title="互动地图"
        subtitle={`${CAMPUS_NAME[campusId]} · 标志性地标打卡`}
        onBack={() => navigate(-1)}
        right={<Tag color="#92600A" bg="#FFF7E3" dot="#C8A24A">印章 {litCount}/9</Tag>}
      />

      <div className="px-3 pt-2">
        <Segmented<CampusId>
          value={campusId}
          onChange={switchCampus}
          options={CAMPUS_TABS.map((t) => ({ value: t.id, label: t.label }))}
        />

        {/* 干净官方底图：不叠加任何自定义门 / 楼 / 单车图钉 */}
        <div className="relative z-0 isolate mt-2.5 h-[300px] w-full overflow-hidden rounded-2xl border border-white shadow-soft">
          <div ref={setHostEl} className="relative z-0 h-full w-full" />

          {tileMode === 'fallback' && (
            <div className="absolute inset-0 z-[400] flex items-center justify-center bg-hohai-50/95 px-6">
              <div className="flex flex-col items-center text-center">
                <WifiOff size={20} className="text-[#B45309]" />
                <p className="mt-2 text-[11.5px] font-semibold text-ink-600">地图底图暂时无法加载</p>
                <p className="mt-1 text-[9.5px] leading-relaxed text-ink-400">
                  下方三校区 9 大地标印章仍可正常打卡，恢复网络后自动显示高德底图。
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 总收集进度 */}
        <Card className="mt-2.5 p-3">
          <div className="flex items-end justify-between">
            <div>
              <div className="flex items-center gap-1 text-[10px] font-medium text-ink-400">
                <MapPinned size={11} className="text-hohai-500" />
                三校区标志性地标奖励
              </div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-[21px] font-black leading-none text-hohai-700">{litCount}</span>
                <span className="text-[11px] font-medium text-ink-400">/ 9 枚已点亮</span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-ink-400">已获地标浪花</div>
              <div className="mt-0.5 text-[16px] font-bold leading-none text-[#92600A]">+{earned}</div>
            </div>
          </div>
          <ProgressBar value={(litCount / stamps.length) * 100} color="#C8A24A" className="mt-2.5" />
          <Segmented<StampScope>
            size="sm"
            className="mt-2.5"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'campus', label: `当前校区 (${stamps.filter((s) => s.campusId === campusId).length})` },
              { value: 'all', label: '全部三校区 (9)' },
            ]}
          />
          <p className="mt-2 flex items-center gap-1 text-[9.5px] leading-snug text-ink-400">
            <Sparkles size={10} className="shrink-0 text-[#C8A24A]" />
            集齐 9 枚额外解锁「三校区行走者」成就，再得 +30 浪花
          </p>
        </Card>

        {/* 地标奖励卡 */}
        <div className="mt-2 space-y-2">
          {visible.map((stamp) => (
            <Card key={stamp.id} className="p-3">
              <div className="flex items-start gap-2.5">
                <div
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                    stamp.lit ? 'bg-[#FFF7E3] text-[#C8A24A]' : 'bg-hohai-50 text-hohai-500',
                  )}
                >
                  <Stamp size={16} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[13px] font-bold text-ink-900">{stamp.name}</span>
                    <Tag color={stamp.lit ? '#92600A' : '#0A6CA8'} bg={stamp.lit ? '#FFF7E3' : '#E8F6FB'}>
                      {stamp.lit ? '已点亮 ✓' : `+${stamp.points} 浪花`}
                    </Tag>
                  </div>
                  <div className="mt-0.5 truncate text-[10px] text-ink-500">
                    {stamp.buildingName} · {CAMPUS_NAME[stamp.campusId]}
                  </div>
                  <p className="mt-1 text-[9.5px] leading-relaxed text-hohai-600">{stamp.motto}</p>
                  <p className="mt-0.5 text-[9px] leading-relaxed text-ink-400">{stamp.desc}</p>

                  <div className="mt-2 flex items-center gap-2">
                    {stamp.lit ? (
                      <span className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#FFF7E3] py-1.5 text-[11px] font-semibold text-[#92600A]">
                        <Stamp size={11} />
                        已点亮 ✓
                      </span>
                    ) : (
                      <button
                        onClick={() => light(stamp)}
                        className="flex-1 rounded-lg py-1.5 text-[11.5px] font-semibold text-white hohai-gradient shadow-soft active:scale-[0.99]"
                      >
                        打卡点亮 +{stamp.points} 浪花
                      </button>
                    )}
                    <button
                      onClick={() => window.open(amapSearchUrl(stamp.amapQuery), '_blank', 'noopener,noreferrer')}
                      className="flex shrink-0 items-center gap-1 rounded-lg bg-hohai-50 px-2.5 py-1.5 text-[10px] font-medium text-hohai-600 active:scale-95"
                    >
                      <Navigation size={11} />
                      高德查看
                    </button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* 右下角海宝伴游：实况播报 + 一键换装 + 点亮欢呼 */}
      <div
        className="pointer-events-none fixed inset-x-0 z-[500] w-full pl-3 pr-6"
        style={{ bottom: 'calc(74px + env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="pointer-events-auto flex justify-end">
          <Live2DHaiBao
            size={104}
            skin={user.avatarSkin}
            lines={broadcastLines}
            showSkinPicker
            bubbleAlign="right"
            externalTip={cheer.text}
            celebrateKey={cheer.key}
            onSkinChange={(skin) => {
              if (!listSkins().includes(skin)) {
                const name = HAIBAO_SKINS.find((s) => s.id === skin)?.name ?? '该皮肤';
                toast(`「${name}」尚未解锁，到福利商城用浪花兑换后即可换装`, 'info');
                return;
              }
              const res = setHaiBaoSkin(skin);
              if (!res.ok) {
                toast(res.message, 'error');
                return;
              }
              bump();
              toast(res.message, 'success');
            }}
          />
        </div>
      </div>
    </div>
  );
}

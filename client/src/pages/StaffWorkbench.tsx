import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Building2,
  Camera,
  ChefHat,
  CheckCircle2,
  Flame,
  Megaphone,
  ShieldAlert,
  ShieldCheck,
  UtensilsCrossed,
  Wrench,
} from 'lucide-react';
import {
  BackHeader,
  Card,
  EmptyState,
  Field,
  PrimaryButton,
  SectionHeader,
  Segmented,
  Tag,
  inputClass,
} from '../components/ui';
import { useApp } from '../store/AppProvider';
import { GatePassApproval } from '../components/GatePassModule';
import { AolanApprovalList } from '../components/AolanApproval';
import { CAMPUS_NAME, cn, formatRelative } from '../shared/utils';
import { CAMPUS_TABS, DEVICE_META, DISH_STATUS_META, DORM_NOTICE_META } from '../shared/constants';
import { getDormBuildings } from '../shared/campusGeoConfig';
import {
  advanceRepair,
  listCampusRepairs,
  listCanteens,
  listDevices,
  listDishes,
  listDormNotices,
  listPendingRoomRequests,
  publishDormNotice,
  pushDish,
  reviewRoomRequest,
  setDeviceStatus,
  setDishOnShelf,
  staffStats,
} from '../services/dataService';
import type { CampusId, DormNoticeType, ProposalStatus } from '../shared/types';

type StaffTab = 'canteen' | 'dorm' | 'repair';

const REPAIR_STATUS_META: Record<ProposalStatus, { label: string; color: string; bg: string }> = {
  submitted: { label: '待接单', color: '#B45309', bg: '#FFFBEB' },
  reviewing: { label: '已受理', color: '#0A6CA8', bg: '#EAF3FB' },
  processing: { label: '维修中', color: '#B45309', bg: '#FFF7ED' },
  done: { label: '已完工', color: '#0E9F6E', bg: '#ECFDF5' },
};

export function StaffWorkbench() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { role, campusId, rev, bump, switchCampus, switchRole, toast } = useApp();
  const tabParam = searchParams.get('tab');
  const tab: StaffTab = tabParam === 'dorm' || tabParam === 'repair' ? tabParam : 'canteen';
  const setTab = (next: StaffTab) => {
    setSearchParams(next === 'canteen' ? {} : { tab: next }, { replace: true });
  };
  const [dormCampus, setDormCampus] = useState<CampusId>(campusId);
  /* 顶栏浏览校区切换时，宿管校区同步跟随 */
  useEffect(() => {
    setDormCampus(campusId);
  }, [campusId]);
  const [building, setBuilding] = useState('全校区宿舍');
  const [noticeType, setNoticeType] = useState<DormNoticeType>('water');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [urgent, setUrgent] = useState(false);

  const stats = useMemo(() => staffStats(campusId), [rev, campusId]);
  const canteens = useMemo(() => listCanteens(campusId), [rev, campusId]);
  const dishes = useMemo(() => listDishes(campusId), [rev, campusId]);
  const repairs = useMemo(() => listCampusRepairs(campusId), [rev, campusId]);
  const devices = useMemo(() => listDevices(campusId), [rev, campusId]);
  const notices = useMemo(() => listDormNotices(dormCampus), [rev, dormCampus]);

  if (role !== 'staff') {
    return (
      <div className="pb-6">
        <BackHeader title="后勤服务工作台" subtitle="仅后勤服务端可进入" onBack={() => navigate(-1)} />
        <div className="px-3 pt-3">
          <Card className="p-4 text-center">
            <Building2 size={26} className="mx-auto text-[#F59E0B]" />
            <div className="mt-2 text-[13px] font-bold text-ink-900">请先切换到后勤服务端</div>
            <p className="mt-1 text-[10px] leading-relaxed text-ink-400">
              后勤服务工作台包含食堂推热、宿管公告与报修工单三个子 Tab，仅对食堂 / 宿管 / 物业工作人员开放。
            </p>
            <PrimaryButton
              className="mt-3 w-full"
              onClick={() => {
                switchRole('staff');
                toast('已切换为后勤服务端 · 后勤王师傅', 'success');
              }}
            >
              一键切换后勤王师傅
            </PrimaryButton>
          </Card>
        </div>
      </div>
    );
  }

  const publishNotice = () => {
    const res = publishDormNotice({
      campusId: dormCampus,
      building,
      type: noticeType,
      title,
      content,
      urgent,
    });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setTitle('');
      setContent('');
      setUrgent(false);
      bump();
    }
  };

  return (
    <div className="pb-6">
      <BackHeader
        title="后勤服务工作台"
        subtitle={`后勤王师傅 · ${CAMPUS_NAME[campusId]} · 食堂 / 宿管 / 物业`}
        onBack={() => navigate(-1)}
        right={
          <span className="rounded-full bg-[#FFF7EC] px-2 py-1 text-[9px] font-semibold text-[#B45309]">
            工号 STAFF-2048
          </span>
        }
      />

      <div className="px-3 pt-2">
        <div className="mb-2">
          <AolanApprovalList campusId={campusId} />
        </div>
        <Segmented
          value={campusId}
          onChange={(v) => {
            switchCampus(v);
            setDormCampus(v);
            setBuilding('全校区宿舍');
          }}
          options={CAMPUS_TABS.map((c) => ({ value: c.id, label: c.short }))}
          size="sm"
        />

        <div className="mt-2.5 grid grid-cols-3 gap-2">
          {[
            { k: '今日推热', v: String(stats.todayPushed), icon: <Flame size={13} />, tone: '#F59E0B' },
            { k: '待处理报修', v: String(stats.pendingRepairs), icon: <Wrench size={13} />, tone: '#F43F5E' },
            {
              k: '在线自助设备',
              v: `${stats.onlineDevices}/${stats.totalDevices}`,
              icon: <CheckCircle2 size={13} />,
              tone: '#10B981',
            },
          ].map((s) => (
            <Card key={s.k} className="px-2 py-2.5">
              <span
                className="flex h-6 w-6 items-center justify-center rounded-lg"
                style={{ background: `${s.tone}16`, color: s.tone }}
              >
                {s.icon}
              </span>
              <div className="tnum mt-1 text-[17px] font-black leading-none text-ink-900">{s.v}</div>
              <div className="mt-0.5 text-[8.5px] leading-none text-ink-400">{s.k}</div>
            </Card>
          ))}
        </div>

        <Segmented
          className="mt-3"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'canteen', label: '食堂推热', badge: stats.todayPushed },
            { value: 'dorm', label: '宿管公告', badge: notices.length },
            { value: 'repair', label: '报修与设备', badge: stats.pendingRepairs },
          ]}
        />

        {tab === 'canteen' && (
          <div className="mt-3">
            <Card className="flex items-center gap-2.5 bg-gradient-to-r from-[#FFF7EC] to-white p-3">
              <ChefHat size={18} className="shrink-0 text-[#B45309]" />
              <p className="min-w-0 flex-1 text-[9.5px] leading-relaxed text-ink-500">
                勾选即上架今日自选菜牌；「推送热菜」会在首页与盲盒置顶加权，并定向通知所有订阅该本命菜的同学。
              </p>
              <button
                onClick={() => navigate('/canteen/self-select')}
                className="flex shrink-0 items-center gap-1 rounded-lg bg-[#F59E0B] px-2 py-1.5 text-[9.5px] font-semibold text-white active:scale-95"
              >
                <Camera size={11} />
                拍图上新
              </button>
            </Card>

            <SectionHeader
              className="mt-3"
              title="今日自选菜牌"
              subtitle={`${CAMPUS_NAME[campusId]} · ${dishes.length} 道菜`}
              icon={<UtensilsCrossed size={13} className="text-hohai-600" />}
            />
            <div className="space-y-2">
              {dishes.length === 0 ? (
                <EmptyState icon={<UtensilsCrossed size={24} />} title="本校区暂无菜牌" desc="点击右上角拍图上新第一道菜" />
              ) : (
                dishes.map((dish) => {
                  const canteen = canteens.find((c) => c.id === dish.canteenId);
                  const onShelf = dish.status !== 'soldout';
                  const statusMeta = DISH_STATUS_META[dish.status];
                  return (
                    <Card key={dish.id} className="p-2.5">
                      <div className="flex items-center gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[12px] font-bold text-ink-900">{dish.name}</span>
                            <Tag color={statusMeta.color} bg={statusMeta.bg}>{statusMeta.label}</Tag>
                          </div>
                          <div className="mt-0.5 truncate text-[9px] text-ink-400">
                            {canteen?.name ?? '食堂'} · ¥{dish.price} · 热度 {dish.heat} · 订阅 {dish.subscribers.length} 人
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            const res = setDishOnShelf(dish.id, !onShelf);
                            toast(res.message, res.ok ? 'success' : 'error');
                            if (res.ok) bump();
                          }}
                          className={cn(
                            'shrink-0 rounded-md px-2 py-1 text-[9px] font-semibold active:scale-95',
                            onShelf ? 'bg-hohai-50 text-hohai-700' : 'bg-[#FFF7EC] text-[#B45309]',
                          )}
                        >
                          {onShelf ? '✓ 已上架' : '上架菜牌'}
                        </button>
                      </div>
                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            const res = pushDish(dish.id);
                            toast(res.message, res.ok ? 'success' : 'error');
                            if (res.ok) bump();
                          }}
                          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#F59E0B] py-1.5 text-[10px] font-bold text-white active:scale-[0.98]"
                        >
                          <Flame size={11} />
                          推送热菜 · 定向 {dish.subscribers.length} 人
                        </button>
                      </div>
                    </Card>
                  );
                })
              )}
            </div>
          </div>
        )}

        {tab === 'dorm' && (
          <div className="mt-3">
            <Card className="p-3">
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-ink-900">
                <Megaphone size={14} className="text-[#0A6CA8]" />
                发布宿管公告
              </div>
              <p className="mt-1 text-[9px] leading-relaxed text-ink-400">
                公告会写入校区记录，并定向推送到对应楼栋同学的顶栏铃铛红点与宿舍页置顶栏。
              </p>

              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <Field label="校区">
                  <select
                    value={dormCampus}
                    onChange={(e) => {
                      setDormCampus(e.target.value as CampusId);
                      setBuilding('全校区宿舍');
                    }}
                    className={inputClass}
                  >
                    {CAMPUS_TABS.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </Field>
                <Field label="目标楼栋">
                  <select value={building} onChange={(e) => setBuilding(e.target.value)} className={inputClass}>
                    <option value="全校区宿舍">全校区宿舍</option>
                    {getDormBuildings(dormCampus).map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </Field>
              </div>

              <div className="mt-2">
                <div className="mb-1 text-[11.5px] font-semibold text-ink-600">公告类型</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(Object.keys(DORM_NOTICE_META) as DormNoticeType[]).map((t) => {
                    const meta = DORM_NOTICE_META[t];
                    const active = noticeType === t;
                    return (
                      <button
                        key={t}
                        onClick={() => setNoticeType(t)}
                        className={cn(
                          'rounded-lg border py-1.5 text-[9.5px] font-semibold transition',
                          active ? 'border-transparent text-white' : 'border-hohai-100 text-ink-500',
                        )}
                        style={active ? { background: meta.color } : undefined}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-2 space-y-2">
                <Field label="公告标题">
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className={inputClass}
                    placeholder="例如：3号楼今晚 23:00 停水检修"
                  />
                </Field>
                <Field label="公告正文" hint={`${content.length}/120`}>
                  <textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value.slice(0, 120))}
                    rows={3}
                    className={cn(inputClass, 'resize-none')}
                    placeholder="写清时间、范围与注意事项，方便同学提前准备"
                  />
                </Field>
              </div>

              <button
                onClick={() => setUrgent((v) => !v)}
                className="mt-2 flex w-full items-center justify-between rounded-xl bg-hohai-50/70 px-3 py-2"
              >
                <span className="flex items-center gap-1.5 text-[10.5px] font-semibold text-ink-700">
                  <ShieldAlert size={13} className="text-danger" />
                  紧急置顶（宿舍页置顶栏 + 铃铛优先）
                </span>
                <span className={cn('h-4 w-7 rounded-full p-0.5 transition', urgent ? 'bg-danger' : 'bg-ink-300')}>
                  <span className={cn('block h-3 w-3 rounded-full bg-white transition', urgent && 'translate-x-3')} />
                </span>
              </button>

              <PrimaryButton className="mt-2.5 w-full" onClick={publishNotice} icon={<Megaphone size={14} />}>
                发布公告并定向推送
              </PrimaryButton>
            </Card>

            <SectionHeader
              className="mt-3"
              title="已发布公告"
              subtitle={`${CAMPUS_NAME[dormCampus]} · 共 ${notices.length} 条`}
              icon={<Building2 size={13} className="text-hohai-600" />}
            />
            <div className="space-y-2">
              {notices.length === 0 ? (
                <EmptyState icon={<Megaphone size={22} />} title="暂无宿管公告" desc="发布后会出现在对应楼栋同学的宿舍页" />
              ) : (
                notices.map((n) => {
                  const meta = DORM_NOTICE_META[n.type];
                  return (
                    <Card key={n.recordId} className="p-2.5">
                      <div className="flex items-center gap-1.5">
                        <Tag color={meta.color} bg={meta.bg}>{meta.label}</Tag>
                        <Tag color="#51677D" bg="#F1F5F9">{n.building}</Tag>
                        {n.urgent && <Tag color="#BE123C" bg="#FFF1F2">紧急置顶</Tag>}
                        <span className="ml-auto text-[8.5px] text-ink-300">{formatRelative(n.createdAt)}</span>
                      </div>
                      <div className="mt-1.5 text-[11.5px] font-bold text-ink-900">{n.title}</div>
                      <p className="mt-0.5 line-2 text-[9.5px] leading-relaxed text-ink-500">{n.content}</p>
                    </Card>
                  );
                })
              )}
            </div>
          </div>
        )}

        {tab === 'repair' && (
          <div className="mt-3">
            <SectionHeader
              title="入校报备审批"
              subtitle="与报修同区紧凑收纳 · 批准后自动推送凭证"
              icon={<ShieldCheck size={13} className="text-[#0A6CA8]" />}
            />
            <GatePassApproval campusId={campusId} />

            <SectionHeader
              className="mt-3"
              title="空教室借用审批"
              subtitle="学生申请 · 一键批准 / 驳回后自动回推通知"
              icon={<CheckCircle2 size={13} className="text-hohai-600" />}
            />
            <RoomApprovalList campusId={campusId} />

            <SectionHeader
              className="mt-3"
              title="报修工单"
              subtitle={`${CAMPUS_NAME[campusId]} · 接单维修 → 标记完工自动回推通知`}
              icon={<Wrench size={13} className="text-hohai-600" />}
            />
            <div className="space-y-2">
              {repairs.length === 0 ? (
                <EmptyState icon={<Wrench size={22} />} title="本校区暂无报修" desc="同学提交的报修会实时出现在这里" />
              ) : (
                repairs.map((r) => {
                  const meta = REPAIR_STATUS_META[r.status];
                  const done = r.status === 'done';
                  return (
                    <Card key={r.id} className="p-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="min-w-0 flex-1 truncate text-[11.5px] font-bold text-ink-900">{r.title}</span>
                        <Tag color={meta.color} bg={meta.bg}>{meta.label}</Tag>
                      </div>
                      <div className="mt-0.5 truncate text-[9px] text-ink-400">
                        {r.location} · {r.authorName} · {formatRelative(r.createdAt)}
                      </div>
                      <p className="mt-1 line-2 text-[9.5px] leading-relaxed text-ink-500">{r.content}</p>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <span className="min-w-0 flex-1 truncate text-[8.5px] text-ink-300">{r.deptReply}</span>
                        {!done && (
                          <button
                            onClick={() => {
                              const res = advanceRepair(r.id);
                              toast(res.message, res.ok ? 'success' : 'error');
                              if (res.ok) bump();
                            }}
                            className={cn(
                              'shrink-0 rounded-md px-2 py-1 text-[9px] font-bold text-white active:scale-95',
                              r.status === 'processing' ? 'bg-[#0E9F6E]' : 'bg-[#F59E0B]',
                            )}
                          >
                            {r.status === 'processing' ? '标记已完工' : '接单维修'}
                          </button>
                        )}
                      </div>
                    </Card>
                  );
                })
              )}
            </div>

            <SectionHeader
              className="mt-4"
              title="自助设备状态"
              subtitle="洗衣机 · 打印机 · 自动咖啡机"
              icon={<CheckCircle2 size={13} className="text-hohai-600" />}
            />
            <Card className="divide-y divide-hohai-50">
              {devices.map((d) => {
                const meta = DEVICE_META[d.type];
                const online = d.status === 'online';
                return (
                  <div key={d.id} className="flex items-center gap-2 px-3 py-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-hohai-50 text-[14px]">
                      {meta.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-semibold text-ink-800">
                        {meta.label} · {d.building}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 text-[8.5px] text-ink-400">
                        <i className={cn('h-1.5 w-1.5 rounded-full', online ? 'bg-ok' : 'bg-danger')} />
                        {online ? '在线可用' : '维护中'}
                        {d.updatedAt && <span className="text-ink-300">· {formatRelative(d.updatedAt)}</span>}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        const res = setDeviceStatus(d.id, online ? 'maintain' : 'online');
                        toast(res.message, res.ok ? 'success' : 'error');
                        if (res.ok) bump();
                      }}
                      className={cn(
                        'shrink-0 rounded-md px-2 py-1 text-[9px] font-semibold active:scale-95',
                        online ? 'bg-[#FFF1F2] text-danger' : 'bg-[#ECFDF5] text-[#0E9F6E]',
                      )}
                    >
                      {online ? '设为维护' : '恢复在线'}
                    </button>
                  </div>
                );
              })}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

/** 空教室借用审批：批准 / 驳回后奥蓝申请状态与申请人通知同步更新 */
function RoomApprovalList({ campusId }: { campusId: CampusId }) {
  const { rev, bump, toast } = useApp();
  const items = useMemo(() => listPendingRoomRequests(campusId), [campusId, rev]);

  const review = (recordId: string, approved: boolean) => {
    const res = reviewRoomRequest(recordId, approved);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  if (items.length === 0) {
    return <Card className="px-3 py-3 text-center text-[9.5px] text-ink-400">本校区暂无待审批的空教室借用</Card>;
  }

  return (
    <div className="space-y-2">
      {items.map((it) => (
        <Card key={it.recordId} className="p-2.5">
          <div className="flex items-center gap-1.5">
            <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-ink-900">{it.room}</span>
            <Tag color="#0A6CA8" bg="#EAF3FB">{it.status}</Tag>
          </div>
          <div className="mt-0.5 truncate text-[8.5px] text-ink-400">
            {it.applicant} · {formatRelative(it.createdAt)}
          </div>
          <div className="mt-0.5 truncate text-[8.5px] text-ink-400">{it.note}</div>
          <div className="mt-1.5 flex gap-1.5">
            <button
              onClick={() => review(it.recordId, true)}
              className="flex-1 rounded-md bg-[#ECFDF5] py-1 text-[9px] font-bold text-[#0E6B4F] active:scale-95"
            >
              批准
            </button>
            <button
              onClick={() => review(it.recordId, false)}
              className="flex-1 rounded-md bg-[#FFF1F2] py-1 text-[9px] font-bold text-danger active:scale-95"
            >
              驳回
            </button>
          </div>
        </Card>
      ))}
    </div>
  );
}

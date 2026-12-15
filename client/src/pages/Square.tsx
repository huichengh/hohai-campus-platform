import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  BadgeCheck,
  CalendarDays,
  Camera,
  CheckCircle2,
  Heart,
  ImagePlus,
  Link2,
  Lock,
  MapPin,
  MessageCircle,
  Plus,
  Send,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  BackHeader,
  Card,
  EmptyState,
  Field,
  PrimaryButton,
  ProgressBar,
  Sheet,
  Tag,
  inputClass,
} from '../components/ui';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../store/AppProvider';
import { ANON_MASKS, PARTNER_TAGS, TREEHOLE_TAGS } from '../shared/constants';
import { CAMPUS_NAME, CAMPUS_SHORT, cn, compressImage, formatRelative } from '../shared/utils';
import {
  addComment,
  checkinClub,
  claimLostFound,
  countTopCards,
  createPost,
  displayNameOf,
  joinPartner,
  listClubs,
  listPosts,
  signupClub,
  toggleLike,
  useTopCardForPost,
  validateAnonMask,
  voteClub,
} from '../services/dataService';
import type { Club, CommunityPost, PostKind } from '../shared/types';

type SquareTab = 'recommend' | 'treehole' | 'partner' | 'lostfound' | 'clubs';

const TABS: { value: SquareTab; label: string }[] = [
  { value: 'recommend', label: '推荐' },
  { value: 'treehole', label: '树洞' },
  { value: 'partner', label: '搭子' },
  { value: 'lostfound', label: '失物招领' },
  { value: 'clubs', label: '社团活动' },
];

const KIND_LABEL: Record<PostKind, string> = {
  treehole: '树洞',
  partner: '搭子',
  lostfound: '失物',
  club: '社团',
  share: '分享',
  food: '干饭',
};

const IMAGE_HEIGHTS = ['h-[168px]', 'h-[122px]', 'h-[146px]', 'h-[110px]'];

const LOST_TAGS = ['寻物', '招领'];
const CLUB_TAGS = ['社团活动', '招新', '河海四宝'];

function kindOfTab(tab: SquareTab): PostKind | undefined {
  if (tab === 'treehole' || tab === 'partner' || tab === 'lostfound') return tab;
  if (tab === 'clubs') return 'club';
  return undefined;
}

export function Square() {
  const navigate = useNavigate();
  const { campusId, rev, bump, user, role, toast, showAchievement } = useApp();
  const [params, setParams] = useSearchParams();

  const tabParam = params.get('tab');
  const tab: SquareTab = TABS.some((t) => t.value === tabParam) ? (tabParam as SquareTab) : 'recommend';
  const setTab = (next: SquareTab) => {
    const nextParams = new URLSearchParams(params);
    nextParams.set('tab', next);
    setParams(nextParams, { replace: true });
  };

  const [scope, setScope] = useState<'campus' | 'all'>('campus');
  const [treeTag, setTreeTag] = useState<string>('');
  const [partnerTag, setPartnerTag] = useState<string>('');
  const [lostType, setLostType] = useState<'all' | '遗失' | '拾获'>('all');

  const [detailId, setDetailId] = useState<string | null>(null);
  const [clubId, setClubId] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const topCards = useMemo(() => countTopCards(user.id), [rev, user.id]);

  /* 首页跨校精选帖直达：?scope=all&post=xxx 自动切到看三校并展开详情 */
  useEffect(() => {
    const nextScope = params.get('scope');
    const postId = params.get('post');
    if (nextScope === 'all' || nextScope === 'campus') setScope(nextScope);
    if (postId) {
      setDetailId(postId);
      const next = new URLSearchParams(params);
      next.delete('post');
      setParams(next, { replace: true });
    }
  }, [params, setParams]);

  const [publishOpen, setPublishOpen] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [mask, setMask] = useState(ANON_MASKS[0]);
  const [customMask, setCustomMask] = useState('');
  const [partnerNeed, setPartnerNeed] = useState('4');
  const [partnerNote, setPartnerNote] = useState('');
  const [lostFormType, setLostFormType] = useState<'遗失' | '拾获'>('遗失');
  const [lostContact, setLostContact] = useState('');
  const [form, setForm] = useState<{ title: string; content: string; tags: string[]; images: string[]; partnerTag: string }>({
    title: '',
    content: '',
    tags: [],
    images: [],
    partnerTag: PARTNER_TAGS[0],
  });
  const fileRef = useRef<HTMLInputElement>(null);

  /* 失物招领频道仅展示当前浏览校区数据 */
  const effectiveScope: 'campus' | 'all' = tab === 'lostfound' ? 'campus' : scope;

  const posts = useMemo(() => {
    const list = listPosts({ kind: kindOfTab(tab), scope: effectiveScope, campusId });
    if (tab === 'treehole' && treeTag) return list.filter((p) => p.tags.includes(treeTag));
    if (tab === 'partner' && partnerTag) return list.filter((p) => p.partner?.tag === partnerTag);
    if (tab === 'lostfound' && lostType !== 'all') return list.filter((p) => p.lostfound?.type === lostType);
    return list;
  }, [rev, campusId, tab, effectiveScope, treeTag, partnerTag, lostType]);

  const clubs = useMemo(() => listClubs(scope === 'campus' ? campusId : undefined), [rev, campusId, scope]);
  const detail = useMemo(() => posts.find((p) => p.id === detailId) ?? null, [posts, detailId]);
  const currentClub = useMemo(() => clubs.find((c) => c.id === clubId) ?? null, [clubs, clubId]);

  const publishKind: PostKind =
    tab === 'partner' ? 'partner' : tab === 'lostfound' ? 'lostfound' : tab === 'clubs' ? 'club' : tab === 'treehole' ? 'treehole' : 'share';
  const publishLabel = publishKind === 'share' ? '分享' : KIND_LABEL[publishKind];
  const treeholeMode = publishKind === 'treehole';

  const tagOptions = treeholeMode
    ? TREEHOLE_TAGS
    : publishKind === 'lostfound'
      ? LOST_TAGS
      : publishKind === 'club'
        ? CLUB_TAGS
        : [];

  const totalVotes = clubs.reduce((s, c) => s + c.votes, 0);
  const myVoted = clubs.filter((c) => c.votedBy.includes(user.id)).length;

  const requireLogin = (tip: string): boolean => {
    if (role === 'guest') {
      toast(`${tip}，请先到「我的」完成认证`, 'error');
      navigate('/profile');
      return true;
    }
    return false;
  };

  const openPublish = () => {
    if (requireLogin('发帖需要登录')) return;
    setForm({ title: '', content: '', tags: [], images: [], partnerTag: PARTNER_TAGS[0] });
    setAnonymous(treeholeMode);
    setMask(ANON_MASKS[0]);
    setCustomMask('');
    setPartnerNeed('4');
    setPartnerNote('');
    setLostFormType('遗失');
    setLostContact('');
    setPublishOpen(true);
  };

  const like = (postId: string) => {
    if (requireLogin('点赞需要登录')) return;
    const res = toggleLike(postId);
    toast(res.message, res.ok ? 'success' : 'error');
    bump();
  };

  const sendComment = () => {
    if (requireLogin('评论需要登录')) return;
    if (!detail) return;
    if (!comment.trim()) {
      toast('写点什么再发送吧', 'error');
      return;
    }
    addComment(detail.id, comment);
    setComment('');
    toast('评论已发布', 'success');
    bump();
  };

  const onPickImages = async (files: File[]) => {
    if (!files.length) return;
    const room = 9 - form.images.length;
    if (room <= 0) {
      toast('最多上传 9 张图片', 'error');
      return;
    }
    try {
      const picked = await Promise.all(files.slice(0, room).map((f) => compressImage(f, 320, 0.7)));
      setForm((prev) => ({ ...prev, images: [...prev.images, ...picked].slice(0, 9) }));
      toast(`图片已优化为 320px 小图（${Math.min(files.length, room)} 张），发布后即可查看`, 'info');
    } catch {
      toast('图片处理失败，请重试', 'error');
    }
  };

  const toggleFormTag = (tag: string) => {
    setForm((prev) => ({
      ...prev,
      tags: prev.tags.includes(tag) ? prev.tags.filter((t) => t !== tag) : [...prev.tags, tag],
    }));
  };

  const submitPost = () => {
    if (!form.title.trim()) {
      toast('请填写标题', 'error');
      return;
    }
    const finalMask = customMask.trim() || mask;
    if (treeholeMode && anonymous) {
      const check = validateAnonMask(finalMask);
      if (!check.ok) {
        toast(check.message, 'error');
        return;
      }
    }
    const res = createPost({
      kind: publishKind,
      scope: publishKind === 'lostfound' ? 'campus' : scope,
      campusId,
      title: form.title.trim(),
      content: form.content.trim() || form.title.trim(),
      images: form.images,
      tags: treeholeMode && form.tags.length === 0 ? [TREEHOLE_TAGS[0]] : form.tags,
      anonymous: treeholeMode && anonymous,
      anonMask: treeholeMode && anonymous ? finalMask : undefined,
      partner:
        publishKind === 'partner'
          ? { tag: form.partnerTag, need: Number(partnerNeed) || 4, note: partnerNote.trim() || undefined }
          : undefined,
      lostfound:
        publishKind === 'lostfound'
          ? { type: lostFormType, contact: lostContact.trim() || undefined }
          : undefined,
    });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setPublishOpen(false);
      bump();
    }
  };

  const doJoin = (post: CommunityPost) => {
    if (requireLogin('报名搭子需要登录')) return;
    const res = joinPartner(post.id);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const doClaim = (post: CommunityPost) => {
    if (requireLogin('核销失物需要登录')) return;
    const res = claimLostFound(post.id);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const doSignup = (club: Club) => {
    if (requireLogin('报名社团活动需要登录')) return;
    const signed = club.activity.signups.includes(user.id);
    if (signed) {
      const res = checkinClub(club.id);
      toast(res.message, res.ok ? 'success' : 'error');
      if (res.ok) bump();
      return;
    }
    const res = signupClub(club.id);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      if (res.achievement) showAchievement(res.achievement);
      bump();
    }
  };

  const doVote = (club: Club) => {
    if (requireLogin('活动认可需要登录')) return;
    const res = voteClub(club.id);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const renderPartnerBlock = (post: CommunityPost) => {
    if (!post.partner) return null;
    const info = post.partner;
    const joined = info.members.includes(user.id);
    const full = info.members.length >= info.need;
    const left = Math.max(0, info.need - info.members.length);
    return (
      <div className="mt-1.5 rounded-xl bg-[#F2F8FF] px-2 py-1.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1 text-[9.5px] font-bold text-hohai-700">
            <Users size={10} />
            {info.members.length}/{info.need}人
          </span>
          <span className={cn('text-[9px] font-semibold', full ? 'text-ink-400' : 'text-danger')}>
            {full ? '已满员 · 锁定' : `差${left}人`}
          </span>
        </div>
        <ProgressBar value={(info.members.length / Math.max(1, info.need)) * 100} height={4} className="mt-1" color={full ? '#94A3B8' : '#004B97'} />
        {info.note && (
          <div className="mt-1 flex items-center gap-0.5 text-[8.5px] text-ink-400">
            <MapPin size={8} className="shrink-0" />
            <span className="truncate">{info.note}</span>
          </div>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            doJoin(post);
          }}
          disabled={full || joined}
          className={cn(
            'mt-1 flex w-full items-center justify-center gap-1 rounded-md py-1 text-[9.5px] font-semibold',
            joined
              ? 'bg-[#E7F7EF] text-[#0E9F6E]'
              : full
                ? 'bg-hohai-100 text-ink-400'
                : 'bg-hohai-700 text-white active:scale-[0.98]',
          )}
        >
          {joined ? <CheckCircle2 size={10} /> : full ? <Lock size={10} /> : <Plus size={10} />}
          {joined ? '已占坑' : full ? '已满员锁定' : '我要占坑'}
        </button>
      </div>
    );
  };

  const renderLostBlock = (post: CommunityPost) => {
    if (!post.lostfound) return null;
    const info = post.lostfound;
    const isOwner = post.authorId === user.id;
    return (
      <div className="mt-1.5 rounded-xl bg-[#FFF7EC] px-2 py-1.5">
        <div className="flex items-center justify-between">
          <Tag color={info.type === '遗失' ? '#B45309' : '#0E9F6E'} bg="#FFFFFF">
            {info.type}
          </Tag>
          {info.claimed ? (
            <span className="flex items-center gap-0.5 text-[9px] font-semibold text-[#0E9F6E]">
              <BadgeCheck size={10} /> 已认领
            </span>
          ) : (
            <span className="text-[9px] font-semibold text-[#B45309]">
              {isOwner
                ? '本人结案不加分'
                : info.type === '遗失'
                  ? `协助归还奖励 +${info.reward} 浪花`
                  : `确认认领后拾获者 +${info.reward} 浪花`}
            </span>
          )}
        </div>
        {info.contact && <div className="mt-1 truncate text-[8.5px] text-ink-400">联系：{info.contact}</div>}
        <button
          onClick={(e) => {
            e.stopPropagation();
            doClaim(post);
          }}
          disabled={info.claimed}
          className={cn(
            'mt-1 w-full rounded-md py-1 text-[9.5px] font-semibold',
            info.claimed ? 'bg-white text-ink-300' : 'bg-[#B45309] text-white active:scale-[0.98]',
          )}
        >
          {info.claimed ? '已完成核销' : isOwner ? '标记已找回（结案）' : '标记已认领'}
        </button>
      </div>
    );
  };

  return (
    <div className="pb-24">
      <BackHeader
        title="广场社区"
        subtitle={`${CAMPUS_NAME[campusId]} · 树洞 / 搭子 / 失物 / 社团`}
        onBack={() => navigate(-1)}
        bottom={
          <div className="flex gap-1.5 overflow-x-auto hide-scrollbar">
            {TABS.map((t) => (
              <button
                key={t.value}
                onClick={() => setTab(t.value)}
                className={cn(
                  'shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold transition active:scale-95',
                  tab === t.value ? 'hohai-gradient text-white shadow-soft' : 'bg-white text-ink-500 shadow-sm',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        }
      />

      <div className="px-3">
        <div className="mt-1.5 flex items-center justify-between">
          <span className="text-[10px] text-ink-400">
            {tab === 'clubs'
              ? `${scope === 'campus' ? CAMPUS_NAME[campusId] : '三校区'} · ${clubs.length} 个社团 · 活动认可 ${totalVotes}`
              : `${effectiveScope === 'campus' ? CAMPUS_NAME[campusId] : '三校区合并'} · ${posts.length} 条`}
          </span>
          {tab !== 'lostfound' && (
            <div className="flex rounded-full bg-white p-0.5 shadow-sm">
              {(['campus', 'all'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setScope(s)}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[10px] font-medium transition',
                    scope === s ? 'bg-hohai-700 text-white' : 'text-ink-400',
                  )}
                >
                  {s === 'campus' ? '本校区' : '看三校'}
                </button>
              ))}
            </div>
          )}
        </div>

        {tab === 'treehole' && (
          <div className="mt-2 flex gap-1.5 overflow-x-auto hide-scrollbar">
            {['', ...TREEHOLE_TAGS].map((t) => (
              <button
                key={t || 'all'}
                onClick={() => setTreeTag(t)}
                className={cn(
                  'shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-medium',
                  treeTag === t ? 'bg-[#5B21B6] text-white' : 'bg-white text-ink-500',
                )}
              >
                {t || '全部树洞'}
              </button>
            ))}
          </div>
        )}

        {tab === 'partner' && (
          <div className="mt-2 flex gap-1.5 overflow-x-auto hide-scrollbar">
            {['', ...PARTNER_TAGS].map((t) => (
              <button
                key={t || 'all'}
                onClick={() => setPartnerTag(t)}
                className={cn(
                  'shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-medium',
                  partnerTag === t ? 'hohai-gradient text-white' : 'bg-white text-ink-500',
                )}
              >
                {t || '全部搭子'}
              </button>
            ))}
          </div>
        )}

        {tab === 'partner' && (
          <div className="mt-2 flex items-center gap-1.5 rounded-xl bg-[#F2F8FF] px-2.5 py-1.5">
            <Sparkles size={11} className="shrink-0 text-hohai-600" />
            <span className="text-[9.5px] leading-snug text-ink-500">
              河海四宝搭子：足球约球 / 辩论观赛 / 健美操打卡 / 水利科创 / 自习干饭，满员后自动锁定，不设星级评价。
            </span>
          </div>
        )}

        {tab === 'lostfound' && (
          <div className="mt-2 flex items-center gap-1.5">
            {(['all', '遗失', '拾获'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setLostType(t)}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[10.5px] font-medium',
                  lostType === t ? 'bg-[#B45309] text-white' : 'bg-white text-ink-500',
                )}
              >
                {t === 'all' ? '全部' : t}
              </button>
            ))}
            <span className="ml-auto text-[9px] text-ink-300">仅本校区可见 · 核销 +30 浪花</span>
          </div>
        )}

        {tab === 'clubs' ? (
          <div className="mt-2 space-y-2.5">
            <Card className="border-[#F0DFAF] bg-gradient-to-br from-[#FFFBF0] to-white p-3">
              <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#92600A]">
                <Trophy size={13} />
                年度荣誉星 · 历年优秀社团永久展示
              </div>
              <p className="mt-1 text-[9.5px] leading-relaxed text-ink-500">
                不设 1-5 星分级、不做垫底排名：荣誉按年份长期保留，其余社团统一展示「活力新锐 / 科技先锋」正向标签。
              </p>
              <div className="mt-1.5 flex items-center gap-2 text-[9px] text-[#B45309]">
                <span className="rounded-full bg-white px-2 py-[2px] font-semibold">活动认可 {totalVotes}</span>
                <span className="rounded-full bg-white px-2 py-[2px] font-semibold">我已认可 {myVoted} 个社团</span>
                <span className="text-ink-300">报名并打卡后可认可 · 每人限 1 票</span>
              </div>
            </Card>

            {clubs.length === 0 ? (
              <EmptyState icon={<Users size={24} />} title="本校暂无社团" desc="切换到「看三校」查看其他校区社团" />
            ) : (
              clubs.map((club) => {
                const hasStar = club.honorStars.length > 0;
                const years = club.honorStars.map((s) => s.year).join(' / ');
                const signed = club.activity.signups.includes(user.id);
                const checkedIn = (club.activity.checkedIn ?? []).includes(user.id);
                const voted = club.votedBy.includes(user.id);
                return (
                  <Card key={club.id} className="p-3" onClick={() => setClubId(club.id)}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-[13px] font-bold text-ink-900">{club.name}</span>
                          <Tag
                            color={hasStar ? '#92600A' : '#0A6CA8'}
                            bg={hasStar ? '#FFF7E6' : '#EAF3FB'}
                            dot={hasStar ? '#C8A24A' : '#0A6CA8'}
                          >
                            {club.badge}
                          </Tag>
                          <Tag color="#51677D" bg="#F1F5F9">{CAMPUS_SHORT[club.campusId]}</Tag>
                        </div>
                        {hasStar && (
                          <div className="mt-1 text-[10px] font-semibold text-[#92600A]">
                            {years} 年度优秀社团
                            <span className="ml-0.5">🌟</span>
                          </div>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="tnum text-[14px] font-black text-hohai-700">{club.votes}</div>
                        <div className="text-[8.5px] text-ink-400">活动认可</div>
                      </div>
                    </div>

                    <p className="mt-1 line-2 text-[10.5px] leading-relaxed text-ink-500">{club.intro}</p>

                    {club.honorStars.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {club.honorStars.map((s) => (
                          <span
                            key={`${club.id}_${s.year}`}
                            className="flex max-w-full items-center gap-1 rounded-full bg-[#FFF7E6] px-2 py-[3px] text-[9px] font-medium text-[#92600A]"
                          >
                            <Trophy size={8} className="shrink-0" />
                            <span className="truncate">
                              {s.year} · {s.title}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}

                    {club.partners && club.partners.length > 0 && (
                      <div className="mt-1.5 flex items-start gap-1 rounded-lg bg-[#F5F3FF] px-2 py-1.5">
                        <Link2 size={10} className="mt-[1px] shrink-0 text-[#5B21B6]" />
                        <span className="line-2 text-[9px] leading-relaxed text-[#5B21B6]">
                          外部联动：{club.partners.join('；')}
                        </span>
                      </div>
                    )}

                    <div className="mt-2 rounded-xl bg-hohai-50 px-2.5 py-2">
                      <div className="truncate text-[10.5px] font-semibold text-ink-700">{club.activity.title}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] text-ink-400">
                        <span className="flex items-center gap-0.5">
                          <CalendarDays size={9} /> {club.activity.time}
                        </span>
                        <span className="flex items-center gap-0.5">
                          <MapPin size={9} /> {club.activity.place}
                        </span>
                        <span>已报名 {club.activity.signups.length} 人</span>
                      </div>
                    </div>

                    <div className="mt-2 flex gap-1.5">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          doSignup(club);
                        }}
                        disabled={checkedIn}
                        className={cn(
                          'flex-1 rounded-lg py-2 text-[11px] font-semibold',
                          checkedIn
                            ? 'bg-[#E7F7EF] text-[#0E9F6E]'
                            : signed
                              ? 'bg-[#FFF7E6] text-[#92600A] active:scale-[0.98]'
                              : 'bg-hohai-700 text-white active:scale-[0.98]',
                        )}
                      >
                        {checkedIn ? '已报名并打卡 ✓' : signed ? '活动现场打卡（素拓 +0.4）' : '报名社团活动'}
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          doVote(club);
                        }}
                        disabled={voted || !checkedIn}
                        className={cn(
                          'flex-1 rounded-lg py-2 text-[11px] font-semibold',
                          voted
                            ? 'bg-hohai-50 text-ink-300'
                            : checkedIn
                              ? 'bg-hohai-50 text-hohai-700 active:scale-[0.98]'
                              : 'bg-hohai-50 text-ink-300',
                        )}
                      >
                        {voted ? '已认可' : checkedIn ? `活动认可 · ${club.votes}` : '打卡后可认可'}
                      </button>
                    </div>
                    {!checkedIn && (
                      <p className="mt-1 text-center text-[8.5px] text-ink-300">需报名并完成活动打卡后方可投票</p>
                    )}
                  </Card>
                );
              })
            )}
          </div>
        ) : posts.length === 0 ? (
          <div className="mt-2.5">
            <EmptyState icon={<MessageCircle size={24} />} title="还没有内容" desc="点右下角「+」发帖，成为第一个发声的人" />
          </div>
        ) : (
          <div className="mt-2 columns-2 gap-2 [column-fill:_balance]">
            {posts.map((post, index) => {
              const liked = post.likedBy.includes(user.id);
              const masked = post.anonymous;
              const fromOther = post.campusId !== campusId;
              return (
                <div
                  key={post.id}
                  onClick={() => setDetailId(post.id)}
                  className="mb-2 break-inside-avoid overflow-hidden rounded-2xl bg-white shadow-soft press"
                >
                  {post.images[0] ? (
                    <SafeImage
                      src={post.images[0]}
                      alt={post.title}
                      kind={post.kind === 'lostfound' ? 'item' : post.kind === 'partner' || post.kind === 'club' ? 'club' : 'campus'}
                      className={cn('w-full', IMAGE_HEIGHTS[index % IMAGE_HEIGHTS.length])}
                      rounded="rounded-none"
                    />
                  ) : (
                    <div
                      className={cn(
                        'flex w-full flex-col justify-end px-2.5 py-2',
                        post.kind === 'partner'
                          ? 'h-[86px] bg-gradient-to-br from-[#004B97] via-[#0B6FB5] to-[#00A6D6]'
                          : post.kind === 'treehole'
                            ? 'h-[72px] bg-gradient-to-br from-[#F5F3FF] to-[#EDE9FE]'
                            : 'h-[64px] bg-gradient-to-br from-[#FFF7EC] to-[#FFF1D6]',
                      )}
                    >
                      <span
                        className={cn(
                          'text-[9px] font-semibold',
                          post.kind === 'partner' ? 'text-white/85' : 'text-ink-400',
                        )}
                      >
                        {post.kind === 'partner'
                          ? `河海四宝 · ${post.partner?.tag ?? '搭子'}`
                          : post.kind === 'treehole'
                            ? `树洞 · ${post.tags[0] ?? '#吐槽'}`
                            : KIND_LABEL[post.kind]}
                      </span>
                      <span
                        className={cn(
                          'mt-0.5 line-2 text-[11.5px] font-bold leading-snug',
                          post.kind === 'partner' ? 'text-white' : 'text-ink-700',
                        )}
                      >
                        {post.title}
                      </span>
                    </div>
                  )}

                  <div className="p-2">
                    {post.images[0] && (
                      <div className="line-2 text-[11px] font-semibold leading-snug text-ink-800">{post.title}</div>
                    )}
                    <p className={cn('line-2 text-[9.5px] leading-relaxed text-ink-400', post.images[0] && 'mt-1')}>
                      {post.content}
                    </p>

                    {renderPartnerBlock(post)}
                    {renderLostBlock(post)}

                    {post.tags.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {post.tags.slice(0, 2).map((t) => (
                          <span
                            key={`${post.id}_${t}`}
                            className="rounded-full bg-hohai-50 px-1.5 py-[2px] text-[8.5px] text-hohai-600"
                          >
                            {t.startsWith('#') ? t : `#${t}`}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-1.5 flex items-center justify-between border-t border-hohai-50 pt-1.5">
                      <span className="flex min-w-0 items-center gap-1">
                        <span
                          className={cn(
                            'flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[7.5px] font-bold',
                            masked ? 'bg-[#F5F3FF] text-[#5B21B6]' : 'bg-hohai-50 text-hohai-600',
                          )}
                        >
                          {displayNameOf(post).slice(0, 1)}
                        </span>
                        <span className="truncate text-[8.5px] text-ink-400">{displayNameOf(post)}</span>
                        {fromOther && scope === 'all' && (
                          <span className="shrink-0 rounded bg-hohai-50 px-1 text-[7.5px] text-hohai-600">
                            {CAMPUS_SHORT[post.campusId]}
                          </span>
                        )}
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            like(post.id);
                          }}
                          className={cn('flex items-center gap-0.5 text-[8.5px]', liked ? 'text-danger' : 'text-ink-400')}
                        >
                          <Heart size={10} fill={liked ? '#F43F5E' : 'none'} />
                          {post.likes}
                        </button>
                        <span className="flex items-center gap-0.5 text-[8.5px] text-ink-400">
                          <MessageCircle size={10} />
                          {post.comments.length}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <button
        onClick={openPublish}
        style={{ bottom: 'calc(76px + env(safe-area-inset-bottom, 0px))' }}
        className="fixed right-4 z-[950] flex h-[54px] w-[54px] flex-col items-center justify-center gap-0.5 rounded-full bg-gradient-to-br from-[#00A6D6] via-[#0B6FB5] to-[#004B97] text-white shadow-[0_14px_28px_-10px_rgba(0,75,151,0.85)] ring-4 ring-white/70 active:scale-95"
      >
        <Plus size={20} strokeWidth={2.6} />
        <span className="text-[8px] font-semibold leading-none">发帖</span>
      </button>

      <Sheet
        open={!!detail}
        onClose={() => setDetailId(null)}
        title={detail?.title ?? '详情'}
        footer={
          <div className="flex items-center gap-1.5">
            <input
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className={cn(inputClass, 'flex-1')}
              placeholder="友善评论，让讨论更有价值"
            />
            <PrimaryButton onClick={sendComment} icon={<Send size={13} />} className="shrink-0 px-3">
              发送
            </PrimaryButton>
          </div>
        }
      >
        {detail && (
          <div>
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold',
                  detail.anonymous ? 'bg-[#F5F3FF] text-[#5B21B6]' : 'bg-hohai-50 text-hohai-600',
                )}
              >
                {displayNameOf(detail).slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11.5px] font-semibold text-ink-800">{displayNameOf(detail)}</div>
                <div className="text-[9px] text-ink-400">
                  {formatRelative(detail.createdAt)} · {CAMPUS_NAME[detail.campusId]}
                  {detail.anonymous && ' · 匿名马甲'}
                </div>
              </div>
              <Tag>{KIND_LABEL[detail.kind]}</Tag>
            </div>

            {detail.tags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {detail.tags.map((t) => (
                  <Tag key={t}>{t}</Tag>
                ))}
              </div>
            )}

            <p className="mt-2 whitespace-pre-wrap text-[12px] leading-relaxed text-ink-700">{detail.content}</p>

            {detail.partner && (
              <div className="mt-2">
                <div className="mb-1 flex items-center gap-1 text-[11px] font-bold text-ink-800">
                  <Users size={12} className="text-hohai-600" /> 搭子进度
                </div>
                {renderPartnerBlock(detail)}
                <div className="mt-1 text-[9px] text-ink-400">满员后自动锁定，不再接受新占坑；不设星级与垫底评价。</div>
              </div>
            )}

            {detail.lostfound && (
              <div className="mt-2">
                <div className="mb-1 flex items-center gap-1 text-[11px] font-bold text-ink-800">
                  <BadgeCheck size={12} className="text-[#B45309]" /> 失物招领核销
                </div>
                {renderLostBlock(detail)}
                <div className="mt-1 text-[9px] text-ink-400">
                  仅本校区可见；标记认领后永久生效，并奖励发帖人 +{detail.lostfound.reward} 浪花积分。
                </div>
              </div>
            )}

            {detail.images.length > 0 && (
              <div className="mt-2 space-y-1.5">
                {detail.images.map((src, i) => (
                  <SafeImage key={`${detail.id}_img_${i}`} src={src} alt={detail.title} kind="campus" className="h-[180px] w-full" />
                ))}
              </div>
            )}

            <div className="mt-3 flex items-center gap-3 border-t border-hohai-50 pt-2">
              <button
                onClick={() => like(detail.id)}
                className={cn(
                  'flex items-center gap-1 text-[11px]',
                  detail.likedBy.includes(user.id) ? 'text-danger' : 'text-ink-500',
                )}
              >
                <Heart size={13} fill={detail.likedBy.includes(user.id) ? '#F43F5E' : 'none'} />
                {detail.likes}
              </button>
              <span className="flex items-center gap-1 text-[11px] text-ink-400">
                <MessageCircle size={13} />
                {detail.comments.length}
              </span>
            </div>

            {detail.authorId === user.id && (
              <button
                onClick={() => {
                  const res = useTopCardForPost(detail.id);
                  toast(res.message, res.ok ? 'success' : 'info');
                  if (res.ok) bump();
                }}
                disabled={topCards === 0}
                className={cn(
                  'mt-2 flex w-full items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-semibold active:scale-[0.99]',
                  topCards > 0
                    ? 'bg-[#FFF7E6] text-[#92600A] ring-1 ring-[#FDE68A]'
                    : 'bg-hohai-50 text-ink-400',
                )}
              >
                <Sparkles size={11} />
                {topCards > 0 ? `核销置顶卡 · 曝光 24 小时（剩 ${topCards} 张）` : '暂无置顶卡 · 可到福利商城兑换'}
              </button>
            )}

            <div className="mt-2">
              <div className="text-[11px] font-bold text-ink-800">真实评论 {detail.comments.length}</div>
              {detail.comments.length === 0 ? (
                <div className="mt-1.5 rounded-lg bg-hohai-50/70 px-2.5 py-3 text-center text-[10px] text-ink-400">
                  还没有评论，来抢沙发
                </div>
              ) : (
                <div className="mt-1.5 space-y-1.5">
                  {detail.comments.map((cm) => (
                    <div key={cm.id} className="rounded-lg bg-hohai-50/70 px-2.5 py-2">
                      <div className="flex items-center justify-between text-[9px] text-ink-400">
                        <span className="font-semibold text-ink-600">{cm.author}</span>
                        <span>{formatRelative(cm.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 text-[10.5px] leading-relaxed text-ink-700">{cm.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Sheet>

      <Sheet
        open={!!currentClub}
        onClose={() => setClubId(null)}
        title={currentClub?.name ?? '社团详情'}
        footer={
          currentClub &&
          (() => {
            const signed = currentClub.activity.signups.includes(user.id);
            const checkedIn = (currentClub.activity.checkedIn ?? []).includes(user.id);
            const voted = currentClub.votedBy.includes(user.id);
            return (
              <div className="flex gap-1.5">
                <PrimaryButton className="flex-1" onClick={() => doSignup(currentClub)} disabled={checkedIn}>
                  {checkedIn ? '已报名并打卡 ✓' : signed ? '活动现场打卡（素拓 +0.4）' : '报名社团活动'}
                </PrimaryButton>
                <PrimaryButton
                  variant="soft"
                  className="flex-1"
                  onClick={() => doVote(currentClub)}
                  disabled={!checkedIn || voted}
                >
                  {voted ? '已认可' : '活动认可'}
                </PrimaryButton>
              </div>
            );
          })()
        }
      >
        {currentClub && (
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[14px] font-bold text-ink-900">{currentClub.name}</span>
              <Tag
                color={currentClub.honorStars.length ? '#92600A' : '#0A6CA8'}
                bg={currentClub.honorStars.length ? '#FFF7E6' : '#EAF3FB'}
                dot={currentClub.honorStars.length ? '#C8A24A' : '#0A6CA8'}
              >
                {currentClub.badge}
              </Tag>
            </div>
            {currentClub.honorStars.length > 0 && (
              <div className="mt-1 text-[10.5px] font-semibold text-[#92600A]">
                {currentClub.honorStars.map((s) => s.year).join(' / ')} 年度优秀社团 🌟
              </div>
            )}
            <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">{currentClub.intro}</p>

            <div className="mt-2 flex flex-wrap gap-1">
              {currentClub.tags.map((t) => (
                <Tag key={t}>{t}</Tag>
              ))}
            </div>

            <div className="mt-3">
              <div className="text-[11px] font-bold text-ink-800">历年荣誉（按年份永久展示）</div>
              <div className="mt-1.5 space-y-1">
                {currentClub.honorStars.length === 0 ? (
                  <div className="rounded-lg bg-hohai-50/70 px-2.5 py-2 text-[10px] text-ink-400">
                    暂无年度荣誉星，正向标签为「{currentClub.badge}」，持续积累中。
                  </div>
                ) : (
                  currentClub.honorStars.map((s) => (
                    <div key={s.year} className="flex items-center gap-2 rounded-lg bg-hohai-50/70 px-2.5 py-1.5">
                      <span className="tnum shrink-0 rounded-md bg-white px-1.5 py-0.5 text-[9.5px] font-bold text-[#92600A]">
                        {s.year}
                      </span>
                      <span className="min-w-0 truncate text-[10px] text-ink-600">{s.title}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {currentClub.partners && currentClub.partners.length > 0 && (
              <div className="mt-3 rounded-xl bg-[#F5F3FF] px-2.5 py-2">
                <div className="flex items-center gap-1 text-[10.5px] font-bold text-[#5B21B6]">
                  <Link2 size={11} /> 外部联动
                </div>
                {currentClub.partners.map((p) => (
                  <div key={p} className="mt-1 text-[9.5px] leading-relaxed text-[#6D28D9]">
                    · {p}
                  </div>
                ))}
              </div>
            )}

            <div className="mt-3 flex items-center gap-3 text-[10px] text-ink-500">
              <span className="flex items-center gap-1">
                <Users size={11} className="text-hohai-500" /> {currentClub.members} 名成员
              </span>
              <span className="flex items-center gap-1">
                <Trophy size={11} className="text-[#C8A24A]" /> 年度声量 {currentClub.votes}
              </span>
            </div>

            <div className="mt-3 rounded-xl bg-hohai-50 px-2.5 py-2">
              <div className="text-[10.5px] font-semibold text-ink-700">{currentClub.activity.title}</div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9.5px] text-ink-400">
                <span className="flex items-center gap-0.5">
                  <CalendarDays size={9} /> {currentClub.activity.time}
                </span>
                <span className="flex items-center gap-0.5">
                  <MapPin size={9} /> {currentClub.activity.place}
                </span>
                <span>已报名 {currentClub.activity.signups.length} 人</span>
              </div>
            </div>
            <p className="mt-2 text-[8.5px] leading-relaxed text-ink-400">
              年度投票每人每社团限 1 票，防重复刷票；平台不对社团做 1-5 星分级或垫底排名。
            </p>
          </div>
        )}
      </Sheet>

      <Sheet open={publishOpen} onClose={() => setPublishOpen(false)} title={`发布${publishLabel}`}>
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 rounded-lg bg-hohai-50 px-2.5 py-1.5 text-[9.5px] text-ink-500">
            <span className="font-semibold text-hohai-700">发布类型</span>
            {publishLabel}
            <span className="ml-auto text-ink-300">
              {publishKind === 'lostfound' || scope === 'campus' ? '仅本校区可见' : '三校区可见'}
            </span>
          </div>

          <Field label="标题">
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className={inputClass}
              placeholder={
                publishKind === 'lostfound'
                  ? '例如：寻物 · 黑色充电宝'
                  : publishKind === 'partner'
                    ? '例如：周五足球约球，差 1 人'
                    : '一句话说清你想表达的事'
              }
            />
          </Field>

          <Field label="正文" hint={`${form.content.length} 字`}>
            <textarea
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              rows={4}
              className={cn(inputClass, 'resize-none')}
              placeholder="补充细节，让同学更快理解你的需求"
            />
          </Field>

          {treeholeMode && (
            <div className="rounded-xl bg-[#F5F3FF] px-2.5 py-2">
              <button
                onClick={() => setAnonymous((v) => !v)}
                className="flex w-full items-center justify-between"
              >
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#5B21B6]">
                  <Sparkles size={12} />
                  匿名马甲发帖
                </span>
                <span className={cn('h-4 w-7 rounded-full p-0.5 transition', anonymous ? 'bg-[#5B21B6]' : 'bg-ink-300')}>
                  <span className={cn('block h-3 w-3 rounded-full bg-white transition', anonymous && 'translate-x-3')} />
                </span>
              </button>
              {anonymous && (
                <div className="mt-1.5 space-y-1.5">
                  <div className="flex flex-wrap gap-1">
                    {ANON_MASKS.map((m) => (
                      <button
                        key={m}
                        onClick={() => {
                          setMask(m);
                          setCustomMask('');
                        }}
                        className={cn(
                          'rounded-full px-2 py-1 text-[9.5px] font-medium',
                          !customMask.trim() && mask === m ? 'bg-[#5B21B6] text-white' : 'bg-white text-[#5B21B6]',
                        )}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <input
                    value={customMask}
                    onChange={(e) => setCustomMask(e.target.value)}
                    maxLength={12}
                    placeholder="自定义匿名名称（2~12 字）"
                    className={cn(inputClass, 'h-8 px-2 text-[10px]')}
                  />
                  <p className="text-[8.5px] text-[#7C3AED]">
                    当前展示：{customMask.trim() || mask}
                    <span className="ml-1 text-[#7C3AED]/70">· 涉官方 / 师长及违规词会被拦截</span>
                  </p>
                </div>
              )}
              <p className="mt-1 text-[8.5px] text-[#7C3AED]">
                马甲只影响展示名，积分与内容归属仍记在你的账号上。
              </p>
            </div>
          )}

          {publishKind === 'partner' && (
            <>
              <Field label="河海四宝标签">
                <div className="flex flex-wrap gap-1.5">
                  {PARTNER_TAGS.map((t) => (
                    <button
                      key={t}
                      onClick={() => setForm({ ...form, partnerTag: t })}
                      className={cn(
                        'rounded-full px-2.5 py-1 text-[10.5px] font-medium',
                        form.partnerTag === t ? 'bg-hohai-700 text-white' : 'bg-hohai-50 text-ink-500',
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="队伍人数">
                  <input
                    value={partnerNeed}
                    onChange={(e) => setPartnerNeed(e.target.value)}
                    type="number"
                    min={2}
                    max={12}
                    className={inputClass}
                  />
                </Field>
                <Field label="集合时间地点">
                  <input
                    value={partnerNote}
                    onChange={(e) => setPartnerNote(e.target.value)}
                    className={inputClass}
                    placeholder="周五 18:30 · 文体中心"
                  />
                </Field>
              </div>
            </>
          )}

          {publishKind === 'lostfound' && (
            <>
              <Field label="类型">
                <div className="flex gap-1.5">
                  {(['遗失', '拾获'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setLostFormType(t)}
                      className={cn(
                        'flex-1 rounded-lg py-2 text-[11px] font-semibold',
                        lostFormType === t ? 'bg-[#B45309] text-white' : 'bg-hohai-50 text-ink-500',
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="联系方式" hint="核销后奖励 +30 浪花">
                <input
                  value={lostContact}
                  onChange={(e) => setLostContact(e.target.value)}
                  className={inputClass}
                  placeholder="微信 / 宿舍楼 / 服务台"
                />
              </Field>
            </>
          )}

          {tagOptions.length > 0 && (
            <Field label="标签">
              <div className="flex flex-wrap gap-1.5">
                {tagOptions.map((t) => {
                  const active = form.tags.includes(t);
                  return (
                    <button
                      key={t}
                      onClick={() => toggleFormTag(t)}
                      className={cn(
                        'rounded-full px-2.5 py-1 text-[10.5px] font-medium transition',
                        active ? 'bg-hohai-700 text-white' : 'bg-hohai-50 text-ink-500',
                      )}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </Field>
          )}

          <Field label="图片" hint="最多 9 张 · 仅存 320px 小图">
            <div className="flex flex-wrap gap-1.5">
              {form.images.map((src, i) => (
                <div key={`${src.slice(-12)}_${i}`} className="relative h-16 w-16 overflow-hidden rounded-lg">
                  <img src={src} alt={`已选图片 ${i + 1}`} className="h-full w-full object-cover" />
                  <button
                    onClick={() => setForm((prev) => ({ ...prev, images: prev.images.filter((_, idx) => idx !== i) }))}
                    className="absolute right-0.5 top-0.5 rounded-full bg-ink-900/60 p-0.5 text-white"
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
              {form.images.length < 9 && (
                <button
                  onClick={() => fileRef.current?.click()}
                  className="flex h-16 w-16 flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-hohai-200 bg-hohai-50/60 text-hohai-500"
                >
                  <ImagePlus size={16} />
                  <span className="text-[8px]">添加</span>
                </button>
              )}
            </div>
          </Field>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = '';
              void onPickImages(files);
            }}
          />

          <div className="rounded-lg bg-hohai-50 px-2.5 py-2 text-[9px] leading-relaxed text-ink-500">
            <Camera size={10} className="mr-1 inline" />
            图片会自动压缩为 320px 小图后本地持久化，最多 9 张，刷新后仍然可见。
          </div>

          <PrimaryButton className="w-full" onClick={submitPost} icon={<Send size={14} />}>
            发布到校园广场
          </PrimaryButton>
        </div>
      </Sheet>
    </div>
  );
}

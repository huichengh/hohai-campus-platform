/**
 * AI 每日校园早报：读取本地/后端真实数据，聚合 3~4 条高相关提醒。
 * 只做轻量计算，不新增数据表，不发起网络请求，静态部署同样可用。
 */

import type { CampusId } from '../shared/types';
import { CAMPUS_SHORT, isToday } from '../shared/utils';
import { getCampusWeather } from '../shared/liveData';
import { listCareer, listClassGroups, listSubscriptions, listTimetable } from './dataService';

export interface BriefItem {
  id: string;
  short: string;
  text: string;
  route: string;
  cta: string;
}

export interface DailyBrief {
  items: BriefItem[];
  summary: string;
}

/** 学期区间：1~18 周按单双周显示，区间外自动显示假期 */
const TERMS = [
  { name: '2026 秋季学期', start: new Date(2026, 8, 1), weeks: 18, breakAfter: '寒假假期中' },
  { name: '2027 春季学期', start: new Date(2027, 1, 23), weeks: 18, breakAfter: '暑假假期中' },
];
const WEEK_MS = 7 * 24 * 3600 * 1000;

export function teachingCalendar(): { label: string; week: number | null } {
  const now = Date.now();
  for (const term of TERMS) {
    const start = term.start.getTime();
    const end = start + term.weeks * WEEK_MS;
    if (now >= start && now < end) {
      const week = Math.floor((now - start) / WEEK_MS) + 1;
      return { label: `第 ${week} 教学周（${week % 2 === 1 ? '单' : '双'}周）`, week };
    }
  }
  if (now < TERMS[0].start.getTime()) return { label: '秋季学期未开始', week: null };
  for (let i = 0; i < TERMS.length - 1; i += 1) {
    const end = TERMS[i].start.getTime() + TERMS[i].weeks * WEEK_MS;
    if (now >= end && now < TERMS[i + 1].start.getTime()) return { label: TERMS[i].breakAfter, week: null };
  }
  return { label: TERMS[TERMS.length - 1].breakAfter, week: null };
}

export function getDailyBrief(campusId: CampusId): DailyBrief {
  const now = new Date();
  const weekday = now.getDay() === 0 ? 7 : now.getDay();
  const calendar = teachingCalendar();
  const items: BriefItem[] = [];

  const todaySlots = listTimetable()
    .filter((s) => s.weekday === weekday)
    .sort((a, b) => a.startSlot - b.startSlot);
  if (todaySlots.length) {
    const first = todaySlots[0];
    items.push({
      id: 'class',
      short: `第 ${first.startSlot} 节有课`,
      text: `${calendar.label} · 今天有 ${todaySlots.length} 节课，第一节「${first.name}」${first.startSlot}-${first.endSlot} 节在 ${first.location}`,
      route: '/timetable',
      cta: '查看课表',
    });
  } else {
    items.push({
      id: 'class',
      short: '今天没课',
      text: `${calendar.label} · 今天没有课程安排，可安排自习或旁听`,
      route: '/timetable',
      cta: '看课表',
    });
  }

  const weather = getCampusWeather(campusId);
  items.push({
    id: 'weather',
    short: weather.alert.includes('阵风') ? '大风提醒' : '天气平稳',
    text: `${CAMPUS_SHORT[campusId]} ${weather.text} ${weather.temp} · ${weather.wind}，${weather.alert}`,
    route: '/map',
    cta: '看地图',
  });

  const freshDish = listSubscriptions().find((d) => d.pushedAt && isToday(d.pushedAt));
  if (freshDish) {
    items.push({
      id: 'dish',
      short: `${freshDish.name}已上新`,
      text: `你订阅的本命菜「${freshDish.name}」刚刚上新，当前热度 ${freshDish.heat}，建议错峰前往`,
      route: '/canteen/self-select',
      cta: '去干饭',
    });
  }

  const talks = listCareer().filter((c) => c.type === 'talk');
  if (talks.length) {
    items.push({
      id: 'career',
      short: `${talks.length} 场宣讲`,
      text: `近期 ${talks.length} 场宣讲会，最近一场「${talks[0].company}」${talks[0].time}，可一键加入课表`,
      route: '/academics?tab=career',
      cta: '看宣讲',
    });
  }

  const pendingGroups = listClassGroups(campusId).filter((g) => g.need > g.confirmed);
  if (pendingGroups.length) {
    const first = pendingGroups[0];
    items.push({
      id: 'class_group',
      short: `${pendingGroups.length} 条接龙待确认`,
      text: `班级群「${first.groupName}」有 ${pendingGroups.length} 条接龙待确认，最新「${first.title}」截止 ${first.deadline}`,
      route: '/messages',
      cta: '去班级群',
    });
  }

  const picked = items.slice(0, 4);
  return {
    items: picked,
    summary: picked
      .slice(0, 3)
      .map((i) => i.short)
      .join(' · '),
  };
}

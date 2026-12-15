/**
 * AI 每日校园早报：读取本地真实数据，聚合 3~4 条高相关提醒。
 * 校历统一来自 shared/calendar，假期不催上课，只统计当周真实课程。
 */

import type { CampusId, SessionRole } from '../shared/types';
import { CAMPUS_SHORT, isToday } from '../shared/utils';
import { getCampusWeather } from '../shared/liveData';
import { matchTeachingWeek, teachingCalendar } from '../shared/calendar';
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

export function getDailyBrief(
  campusId: CampusId,
  userId?: string,
  role?: SessionRole,
  homeCampusId?: CampusId,
): DailyBrief {
  const now = new Date();
  const weekday = now.getDay() === 0 ? 7 : now.getDay();
  const calendar = teachingCalendar(now);
  const items: BriefItem[] = [];
  const isStudent = role === 'student';
  const isClassMember = role === 'student' || role === 'teacher';

  /* 仅学生生成本人今日排课提醒；游客与后勤不读取个人课表 */
  if (isStudent) {
    if (calendar.week === null) {
      items.push({
        id: 'holiday',
        short: calendar.holiday ?? '假期中',
        text: `当前处于${calendar.holiday ?? '假期'}，今日无排课，可安排自习、复习或陪伴家人`,
        route: '/timetable',
        cta: '看校历',
      });
    } else {
      const todayCourses = listTimetable()
        .filter((s) => s.weekday === weekday && s.slotType === 'course' && matchTeachingWeek(s.weeks, calendar.week as number))
        .sort((a, b) => a.startSlot - b.startSlot);
      if (todayCourses.length) {
        const first = todayCourses[0];
        items.push({
          id: 'class',
          short: `第 ${first.startSlot} 节有课`,
          text: `${calendar.label} · 今天有 ${todayCourses.length} 节课，第一节「${first.name}」第 ${first.startSlot}-${first.endSlot} 节在 ${first.location}`,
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
    }
  }

  const weather = getCampusWeather(campusId);
  items.push({
    id: 'weather',
    short: weather.alert.includes('阵风') ? '大风提醒' : '天气平稳',
    text: `${CAMPUS_SHORT[campusId]} ${weather.text} ${weather.temp} · ${weather.wind}，${weather.alert}`,
    route: '/campus-map',
    cta: '看地图',
  });

  const freshDish = listSubscriptions()
    .filter((d) => d.campusId === campusId && d.pushedAt && isToday(d.pushedAt))
    .sort((a, b) => (b.pushedAt ?? '').localeCompare(a.pushedAt ?? ''))[0];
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

  /* 仅本班师生统计本人尚未确认的接龙，且固定读取常驻班级校区 */
  if (isClassMember) {
    const pendingGroups = listClassGroups(homeCampusId ?? campusId).filter(
      (g) => g.need > g.confirmed && !(g.confirmedBy ?? []).includes(userId ?? ''),
    );
    if (pendingGroups.length) {
      const first = pendingGroups[0];
      items.push({
        id: 'class_group',
        short: `${pendingGroups.length} 条接龙待确认`,
        text: `班级群「${first.groupName}」有 ${pendingGroups.length} 条接龙待确认，最新「${first.title}」截止 ${first.deadline}`,
        route: '/class-group',
        cta: '去班级群',
      });
    }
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

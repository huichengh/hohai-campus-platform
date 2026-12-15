import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { CampusId, SessionRole, User } from '../shared/types';
import {
  currentRole,
  currentUser,
  getGrowthPoints,
  getPoints,
  getTodayPoints,
  getViewedCampus,
  setRole as persistRole,
  setViewedCampus as persistCampus,
  settleDueIotOrders,
  unreadCount,
} from '../services/dataService';
import { getLevel } from '../shared/utils';
import { probeHealth, startHealthMonitor, subscribeConnection, type ConnectionMode } from '../services/api';
import { installGlobalErrorLogging, logger } from '../services/logger';
import type { Achievement } from '../services/dataService';

export type ToastTone = 'success' | 'info' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

interface AppContextValue {
  rev: number;
  bump: () => void;
  user: User;
  role: SessionRole;
  campusId: CampusId;
  points: number;
  growthPoints: number;
  todayPoints: number;
  level: ReturnType<typeof getLevel>;
  unread: number;
  connection: ConnectionMode;
  switchRole: (role: SessionRole) => void;
  switchCampus: (campusId: CampusId) => void;
  toasts: ToastItem[];
  toast: (message: string, tone?: ToastTone) => void;
  dismissToast: (id: string) => void;
  passcodeOpen: boolean;
  setPasscodeOpen: (v: boolean) => void;
  aiOpen: boolean;
  setAiOpen: (v: boolean) => void;
  achievement: Achievement | null;
  showAchievement: (a: Achievement) => void;
  closeAchievement: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [rev, setRev] = useState(0);
  const [connection, setConnection] = useState<ConnectionMode>('probing');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [passcodeOpen, setPasscodeOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [achievement, setAchievement] = useState<Achievement | null>(null);

  const bump = useCallback(() => setRev((r) => r + 1), []);

  const toast = useCallback((message: string, tone: ToastTone = 'info') => {
    const item: ToastItem = { id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, message, tone };
    setToasts((prev) => [...prev.slice(-2), item]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== item.id));
    }, 2800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    installGlobalErrorLogging();
    const unsub = subscribeConnection(setConnection);
    probeHealth(800);
    const stopHealthMonitor = startHealthMonitor();
    /* 全局 IoT 到点完单扫描：离开宿舍页也准点完成并推送通知 */
    const iotTimer = window.setInterval(() => {
      if (settleDueIotOrders().length) setRev((r) => r + 1);
    }, 5000);
    return () => {
      unsub();
      stopHealthMonitor();
      window.clearInterval(iotTimer);
    };
  }, []);

  const user = useMemo(() => {
    void rev;
    return currentUser();
  }, [rev]);

  const role = useMemo(() => {
    void rev;
    return currentRole();
  }, [rev]);

  const campusId = useMemo(() => {
    void rev;
    return getViewedCampus();
  }, [rev]);

  const points = useMemo(() => {
    void rev;
    return getPoints(user.id);
  }, [rev, user.id]);

  const growthPoints = useMemo(() => {
    void rev;
    return getGrowthPoints(user.id);
  }, [rev, user.id]);

  const todayPoints = useMemo(() => {
    void rev;
    return getTodayPoints(user.id);
  }, [rev, user.id]);

  const unread = useMemo(() => {
    void rev;
    return unreadCount(user.id);
  }, [rev, user.id]);

  const level = useMemo(() => getLevel(growthPoints), [growthPoints]);

  const switchRole = useCallback(
    (next: SessionRole) => {
      persistRole(next);
      logger.info('auth', `切换角色 ${next}`);
      setRev((r) => r + 1);
    },
    [],
  );

  const switchCampus = useCallback((next: CampusId) => {
    persistCampus(next);
    logger.info('campus', `浏览校区切换为 ${next}`);
    setRev((r) => r + 1);
  }, []);

  const showAchievement = useCallback((a: Achievement) => {
    setAchievement(a);
  }, []);

  const closeAchievement = useCallback(() => setAchievement(null), []);

  const value: AppContextValue = {
    rev,
    bump,
    user,
    role,
    campusId,
    points,
    growthPoints,
    todayPoints,
    level,
    unread,
    connection,
    switchRole,
    switchCampus,
    toasts,
    toast,
    dismissToast,
    passcodeOpen,
    setPasscodeOpen,
    aiOpen,
    setAiOpen,
    achievement,
    showAchievement,
    closeAchievement,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp 必须在 AppProvider 内使用');
  return ctx;
}

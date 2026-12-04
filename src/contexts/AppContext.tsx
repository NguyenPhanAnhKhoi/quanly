import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, firebaseProjectId, googleProvider, isFirebaseConfigured } from '../firebase/config';
import { formatAuthError, type AuthErrorDetail } from '../utils/authErrors';
import {
  ensureUserProfile,
  subscribeActivities,
  subscribeAiConversations,
  subscribeDocuments,
  subscribeMilestones,
  subscribeNoteAnalyses,
  subscribeNotifications,
  subscribeProjects,
  subscribeReports,
  subscribeSmartNotes,
  subscribeTasks,
  updateUserPreferences,
} from '../services/firestoreService';
import {
  DEFAULT_DASHBOARD_WIDGETS,
  type ActivityLog,
  type AiConversation,
  type DocumentRecord,
  type Milestone,
  type NavTab,
  type NoteAnalysis,
  type NotificationItem,
  type Project,
  type ReportRecord,
  type SmartNote,
  type Task,
  type UserProfile,
} from '../types/models';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  user: User | null;
  profile: UserProfile | null;
  authLoading: boolean;
  authError: AuthErrorDetail | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  selectedProjectId: string;
  setSelectedProjectId: (id: string) => void;
  quickNoteOpen: boolean;
  setQuickNoteOpen: (open: boolean) => void;
  projects: Project[];
  milestones: Milestone[];
  tasks: Task[];
  smartNotes: SmartNote[];
  noteAnalyses: NoteAnalysis[];
  documents: DocumentRecord[];
  reports: ReportRecord[];
  activities: ActivityLog[];
  notifications: NotificationItem[];
  aiConversations: AiConversation[];
  dataReady: boolean;
  toasts: ToastMessage[];
  pushToast: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: string) => void;
  updateDashboardWidgets: (widgets: string[]) => Promise<void>;
  updateProfileName: (displayName: string) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<AuthErrorDetail | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('aph-theme') : null;
    const initial: 'light' | 'dark' = saved === 'light' ? 'light' : 'dark';
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', initial === 'dark');
    }
    return initial;
  });

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [quickNoteOpen, setQuickNoteOpen] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [smartNotes, setSmartNotes] = useState<SmartNote[]>([]);
  const [noteAnalyses, setNoteAnalyses] = useState<NoteAnalysis[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [aiConversations, setAiConversations] = useState<AiConversation[]>([]);
  const [dataReady, setDataReady] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem('aph-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthError(null);
      if (firebaseUser) {
        try {
          const prof = await ensureUserProfile({
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName,
            email: firebaseUser.email,
            photoURL: firebaseUser.photoURL,
          });
          setProfile(prof);
          setTheme(prof.theme);
        } catch (err) {
          setAuthError({
            code: 'profile/load-failed',
            title: 'Không thể tải hồ sơ người dùng',
            message: err instanceof Error ? err.message : 'Vui lòng thử tải lại trang.',
          });
        }
      } else {
        setProfile(null);
        setProjects([]);
        setMilestones([]);
        setTasks([]);
        setSmartNotes([]);
        setNoteAnalyses([]);
        setDocuments([]);
        setReports([]);
        setActivities([]);
        setNotifications([]);
        setAiConversations([]);
        setDataReady(false);
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsubs = [
      subscribeProjects(user.uid, (items) => {
        setProjects(items);
        setDataReady(true);
      }),
      subscribeMilestones(user.uid, setMilestones),
      subscribeTasks(user.uid, setTasks),
      subscribeSmartNotes(user.uid, setSmartNotes),
      subscribeNoteAnalyses(user.uid, setNoteAnalyses),
      subscribeDocuments(user.uid, setDocuments),
      subscribeReports(user.uid, setReports),
      subscribeActivities(user.uid, setActivities),
      subscribeNotifications(user.uid, setNotifications),
      subscribeAiConversations(user.uid, setAiConversations),
    ];
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    if (!isFirebaseConfigured) {
      const detail = formatAuthError(
        { code: 'auth/firebase-not-configured' },
        typeof window !== 'undefined' ? window.location.hostname : '',
        firebaseProjectId,
      );
      setAuthError(detail);
      pushToast('error', detail.title);
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
      pushToast('success', 'Đăng nhập thành công vào AI Project Hub.');
    } catch (err) {
      const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
      const detail = formatAuthError(err, hostname, firebaseProjectId);
      setAuthError(detail);
      pushToast('error', detail.title);
    }
  }, [pushToast]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setActiveTab('dashboard');
    setSelectedProjectId('');
    pushToast('info', 'Bạn đã đăng xuất an toàn.');
  }, [pushToast]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      if (user) {
        void updateUserPreferences(user.uid, { theme: next });
        setProfile((p) => (p ? { ...p, theme: next } : p));
      }
      return next;
    });
  }, [user]);

  const updateDashboardWidgets = useCallback(
    async (widgets: string[]) => {
      const clean = widgets.length > 0 ? widgets : DEFAULT_DASHBOARD_WIDGETS;
      setProfile((p) => (p ? { ...p, dashboardWidgets: clean } : p));
      if (user) {
        await updateUserPreferences(user.uid, { dashboardWidgets: clean });
      }
    },
    [user],
  );

  const updateProfileName = useCallback(
    async (displayName: string) => {
      if (!user) return;
      await updateUserPreferences(user.uid, { displayName });
      setProfile((p) => (p ? { ...p, displayName } : p));
      pushToast('success', 'Đã cập nhật tên hiển thị.');
    },
    [user, pushToast],
  );

  return (
    <AppContext.Provider
      value={{
        user,
        profile,
        authLoading,
        authError,
        signInWithGoogle,
        logout,
        theme,
        toggleTheme,
        activeTab,
        setActiveTab,
        selectedProjectId,
        setSelectedProjectId,
        quickNoteOpen,
        setQuickNoteOpen,
        projects,
        milestones,
        tasks,
        smartNotes,
        noteAnalyses,
        documents,
        reports,
        activities,
        notifications,
        aiConversations,
        dataReady,
        toasts,
        pushToast,
        dismissToast,
        updateDashboardWidgets,
        updateProfileName,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp phải được dùng bên trong AppProvider');
  return ctx;
}

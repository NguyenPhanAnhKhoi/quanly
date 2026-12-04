/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { AppProvider, useApp } from './contexts/AppContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AuthScreen } from './components/layout/AuthScreen';
import { AppShell } from './components/layout/AppShell';
import { DashboardView } from './features/dashboard/DashboardView';
import { ProjectsView } from './features/projects/ProjectsView';
import { TasksView } from './features/tasks/TasksView';
import { SmartNotesView } from './features/smart-notes/SmartNotesView';
import { AiAssistantView } from './features/ai-assistant/AiAssistantView';
import { RoadmapView } from './features/roadmap/RoadmapView';
import { ReportsView } from './features/reports/ReportsView';
import { DocumentsView } from './features/documents/DocumentsView';
import { CalendarView } from './features/calendar/CalendarView';
import { SettingsView } from './features/settings/SettingsView';
import { BrandMark } from './components/common/BrandMark';
import { testFirestoreConnection } from './firebase/config';

function AppRouter() {
  const { user, authLoading, activeTab } = useApp();

  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#090D16] text-slate-700 dark:text-slate-300">
        <div className="text-center space-y-4">
          <div className="inline-flex items-center justify-center">
            <BrandMark className="w-10 h-10" />
          </div>
          <div className="space-y-1.5">
            <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              AI Project Hub
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Đang kết nối không gian làm việc...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const renderActiveView = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardView />;
      case 'projects':
        return <ProjectsView />;
      case 'tasks':
        return <TasksView />;
      case 'smart-notes':
        return <SmartNotesView />;
      case 'ai-assistant':
        return <AiAssistantView />;
      case 'roadmap':
        return <RoadmapView />;
      case 'reports':
        return <ReportsView />;
      case 'documents':
        return <DocumentsView />;
      case 'calendar':
        return <CalendarView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return <AppShell>{renderActiveView()}</AppShell>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}

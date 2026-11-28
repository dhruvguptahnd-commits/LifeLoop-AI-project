import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { AuthProvider } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { CursorSpotlight, ScrollProgressBar } from '@/components/ui/CursorSpotlight';
import { ProtectedRoute, PublicAuthRoute } from '@/routes/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';

const LandingPage = lazy(() => import('@/pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const LoginPage = lazy(() => import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('@/pages/RegisterPage').then((m) => ({ default: m.RegisterPage })));
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const TasksPage = lazy(() => import('@/pages/TasksPage').then((m) => ({ default: m.TasksPage })));
const ShoppingPage = lazy(() => import('@/pages/ShoppingPage').then((m) => ({ default: m.ShoppingPage })));
const BillsPage = lazy(() => import('@/pages/BillsPage').then((m) => ({ default: m.BillsPage })));
const AssistantPage = lazy(() => import('@/pages/AssistantPage').then((m) => ({ default: m.AssistantPage })));
const SettingsPage = lazy(() => import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function RouteFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="ll-glass-card px-5 py-3 flex items-center gap-3">
        <div className="w-4 h-4 rounded-full border-2 border-ll-primary border-t-transparent animate-spin" />
        <span className="text-xs font-semibold text-ll-muted">Loading module...</span>
      </div>
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <AuthProvider>
              <ToastProvider>
                <ScrollProgressBar />
                <CursorSpotlight />
                <BrowserRouter>
                  <Suspense fallback={<RouteFallback />}>
                    <Routes>
                      <Route path="/" element={<LandingPage />} />
                      <Route
                        path="/login"
                        element={
                          <PublicAuthRoute>
                            <LoginPage />
                          </PublicAuthRoute>
                        }
                      />
                      <Route
                        path="/register"
                        element={
                          <PublicAuthRoute>
                            <RegisterPage />
                          </PublicAuthRoute>
                        }
                      />

                      <Route
                        element={
                          <ProtectedRoute>
                            <AppShell />
                          </ProtectedRoute>
                        }
                      >
                        <Route path="/dashboard" element={<DashboardPage />} />
                        <Route path="/tasks" element={<TasksPage />} />
                        <Route path="/reminders" element={<TasksPage />} />
                        <Route path="/shopping" element={<ShoppingPage />} />
                        <Route path="/bills" element={<BillsPage />} />
                        <Route path="/assistant" element={<AssistantPage />} />
                        <Route path="/settings" element={<SettingsPage />} />
                      </Route>

                      <Route path="*" element={<NotFoundPage />} />
                    </Routes>
                  </Suspense>
                </BrowserRouter>
              </ToastProvider>
            </AuthProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}

export default App;

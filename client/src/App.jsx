import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './i18n/LanguageContext';
import AppMuiProvider from './components/ui/AppMuiProvider';
import AppShell from './components/AppShell';
import { OptionalShellRoute, ProtectedRoute, PublicOnlyRoute } from './components/RouteGuards';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const InventoryPage = lazy(() => import('./pages/InventoryPage'));
const ReturnQCPage = lazy(() => import('./pages/ReturnQCPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const ExpensesPage = lazy(() => import('./pages/ExpensesPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const GuidePage = lazy(() => import('./pages/GuidePage'));
const DownloadAppPage = lazy(() => import('./pages/DownloadAppPage'));

function PageLoader() {
  return (
    <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <LanguageProvider>
          <AppMuiProvider>
            <ToastProvider>
              <AuthProvider>
                <Suspense fallback={<PageLoader />}>
                  <Routes>
                    <Route element={<PublicOnlyRoute />}>
                      <Route path="/login" element={<LoginPage />} />
                      <Route path="/register" element={<RegisterPage />} />
                    </Route>

                    <Route element={<ProtectedRoute />}>
                      <Route element={<AppShell />}>
                        <Route path="/dashboard" element={<DashboardPage />} />
                        <Route path="/inventory" element={<InventoryPage />} />
                        <Route path="/return-qc" element={<ReturnQCPage />} />
                        <Route path="/orders" element={<OrdersPage />} />
                        <Route path="/expenses" element={<ExpensesPage />} />
                        <Route path="/settings" element={<SettingsPage />} />
                        <Route path="/guide" element={<GuidePage />} />
                      </Route>
                    </Route>

                    <Route
                      path="/download-app"
                      element={
                        <OptionalShellRoute
                          shell={AppShell}
                          guestFallback={<DownloadAppPage standalone />}
                        />
                      }
                    >
                      <Route index element={<DownloadAppPage />} />
                    </Route>

                    <Route path="*" element={<Navigate to="/dashboard" replace />} />
                  </Routes>
                </Suspense>
              </AuthProvider>
            </ToastProvider>
          </AppMuiProvider>
        </LanguageProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}

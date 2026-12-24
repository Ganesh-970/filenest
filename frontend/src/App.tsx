import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { PendingFilesProvider } from './hooks/usePendingFiles';
import { ThemeProvider } from './hooks/useTheme';
import { ToastProvider } from './hooks/useToast';

const LandingPage = lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const AllToolsPage = lazy(() => import('./pages/AllToolsPage').then((m) => ({ default: m.AllToolsPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const BatchPage = lazy(() => import('./pages/BatchPage').then((m) => ({ default: m.BatchPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const ToolPage = lazy(() => import('./pages/ToolPage').then((m) => ({ default: m.ToolPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

const PageLoader: React.FC = () => (
  <div className="flex min-h-[50vh] items-center justify-center">
    <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
  </div>
);

export const App: React.FC = () => (
  <ThemeProvider>
    <ToastProvider>
      <PendingFilesProvider>
        <ErrorBoundary>
          <BrowserRouter>
            <div className="flex min-h-screen flex-col">
              <Navbar />
              <main className="flex-1">
                <Suspense fallback={<PageLoader />}>
                  <Routes>
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/tools" element={<AllToolsPage />} />
                    <Route path="/tools/:slug" element={<ToolPage />} />
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/batch" element={<BatchPage />} />
                    <Route path="/about" element={<AboutPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Suspense>
              </main>
              <Footer />
            </div>
          </BrowserRouter>
        </ErrorBoundary>
      </PendingFilesProvider>
    </ToastProvider>
  </ThemeProvider>
);

export default App;

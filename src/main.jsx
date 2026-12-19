/* eslint-disable react-refresh/only-export-components */
import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './index.css';

import { ErrorBoundary } from './components/ui/ErrorBoundary.jsx';
import { ProtectedRoute } from './components/auth/ProtectedRoute.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { SignupPage } from './pages/SignupPage.jsx';
import { PostDetailPage } from './pages/PostDetailPage.jsx';
import { AuthorProfilePage } from './pages/AuthorProfilePage.jsx';
import { BookmarksPage } from './pages/BookmarksPage.jsx';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage.jsx';
import { ResetPasswordPage } from './pages/ResetPasswordPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';

// Route-level code splitting for heavy editor/chart bundles
const WritePostPage = lazy(() =>
  import('./pages/WritePostPage.jsx').then((m) => ({ default: m.WritePostPage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage.jsx').then((m) => ({ default: m.DashboardPage }))
);
const PricingPage = lazy(() =>
  import('./pages/PricingPage.jsx').then((m) => ({ default: m.PricingPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage.jsx').then((m) => ({ default: m.AdminDashboardPage }))
);

function PageLoader() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 space-y-6">
      <div className="h-10 w-64 rounded-xl skeleton-shimmer" />
      <div className="h-64 w-full rounded-xl skeleton-shimmer" />
    </div>
  );
}

const withSuspense = (el) => <Suspense fallback={<PageLoader />}>{el}</Suspense>;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    children: [
      { path: '/', element: <HomePage /> },
      {
        path: '/login',
        element: (
          <ProtectedRoute requireGuest>
            <LoginPage />
          </ProtectedRoute>
        ),
      },
      {
        path: '/signup',
        element: (
          <ProtectedRoute requireGuest>
            <SignupPage />
          </ProtectedRoute>
        ),
      },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/post/:slug', element: <PostDetailPage /> },
      { path: '/author/:username', element: <AuthorProfilePage /> },
      { path: '/pricing', element: withSuspense(<PricingPage />) },
      {
        path: '/write',
        element: <ProtectedRoute>{withSuspense(<WritePostPage />)}</ProtectedRoute>,
      },
      {
        path: '/edit/:id',
        element: <ProtectedRoute>{withSuspense(<WritePostPage />)}</ProtectedRoute>,
      },
      {
        path: '/dashboard',
        element: <ProtectedRoute>{withSuspense(<DashboardPage />)}</ProtectedRoute>,
      },
      {
        path: '/bookmarks',
        element: (
          <ProtectedRoute>
            <BookmarksPage />
          </ProtectedRoute>
        ),
      },
      {
        path: '/admin',
        element: <ProtectedRoute requireAdmin>{withSuspense(<AdminDashboardPage />)}</ProtectedRoute>,
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>
);

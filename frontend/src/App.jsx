import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppProvider, useApp } from "./context/AppContext";
import Sidebar from "./components/Sidebar";

// Har bir sahifa faqat ochilganda yuklanadi
const Home = lazy(() => import("./pages/Home"));
const Auth = lazy(() => import("./pages/Auth"));
const AdminPanel = lazy(() => import("./pages/AdminPanel"));
const Listening = lazy(() => import("./pages/Listening"));
const Reading = lazy(() => import("./pages/Reading"));
const Writing = lazy(() => import("./pages/Writing"));
const Speaking = lazy(() => import("./pages/Speaking"));
const MockExam = lazy(() => import("./pages/MockExam"));
const MocExamtest = lazy(() => import("./pages/MocExamtest"));
const Account = lazy(() => import("./pages/Account"));

const loading = <p className="p-6 text-sm text-slate-500">Yuklanmoqda...</p>;

function ProtectedLayout({ children }) {
  const { user } = useApp();

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  return (
    <div className="h-screen w-full overflow-hidden flex flex-col md:flex-row bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      <Sidebar />
      <main className="flex-1 min-w-0 min-h-0 overflow-y-auto">
        <Suspense fallback={loading}>{children}</Suspense>
      </main>
    </div>
  );
}

function AdminRoute({ children }) {
  const { user } = useApp();

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (user.role !== "admin") {
    return <Navigate to="/listening" replace />;
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {children}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Suspense fallback={loading}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/auth" element={<Auth />} />

          <Route
            path="/listening"
            element={
              <ProtectedLayout>
                <Listening />
              </ProtectedLayout>
            }
          />
          <Route
            path="/reading"
            element={
              <ProtectedLayout>
                <Reading />
              </ProtectedLayout>
            }
          />
          <Route
            path="/writing"
            element={
              <ProtectedLayout>
                <Writing />
              </ProtectedLayout>
            }
          />
          <Route
            path="/speaking"
            element={
              <ProtectedLayout>
                <Speaking />
              </ProtectedLayout>
            }
          />
          <Route
            path="/mock-exam"
            element={
              <ProtectedLayout>
                <MockExam />
              </ProtectedLayout>
            }
          />

          {/* Mutlaqo alohida test beti */}
          <Route path="/moc-exam-test" element={<MocExamtest />} />

          <Route
            path="/account"
            element={
              <ProtectedLayout>
                <Account />
              </ProtectedLayout>
            }
          />

          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminPanel />
              </AdminRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
    </AppProvider>
  );
}
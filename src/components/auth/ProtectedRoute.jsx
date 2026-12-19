import { Navigate } from 'react-router-dom';
import { useAppStore } from '../../store/useAppStore';

export function ProtectedRoute({ children, requireGuest = false, requireAdmin = false }) {
  const user = useAppStore((s) => s.user);
  const isAuthReady = useAppStore((s) => s.isAuthReady);

  if (!isAuthReady) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-[#C2410C] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (requireGuest && user) {
    return <Navigate to="/" replace />;
  }

  if (!requireGuest && !user) {
    return <Navigate to="/login" replace />;
  }

  if (requireAdmin && user?.role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  return children;
}

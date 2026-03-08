import { useAuth } from '@/contexts/AuthContext';
import LoginPage from './LoginPage';
import WorkerDashboard from './WorkerDashboard';
import AdminPanel from './AdminPanel';

const Index = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!user) return <LoginPage />;
  if (user.role === 'admin') return <AdminPanel />;
  return <WorkerDashboard />;
};

export default Index;

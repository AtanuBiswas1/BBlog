import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useLogin } from '../hooks/useQueries';
import { useAppStore } from '../store/useAppStore';
import { apiRequest } from '../lib/api';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';

const API_BASE = import.meta.env.VITE_API_URL || '';

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const addToast = useAppStore((s) => s.addToast);
  const loginMutation = useLogin();
  const [error, setError] = useState('');
  const [oauthStatus, setOauthStatus] = useState({ google: false, github: false });
  const { register, handleSubmit, setValue } = useForm();

  useEffect(() => {
    apiRequest('/api/auth/oauth/status')
      .then((s) => s && setOauthStatus(s))
      .catch(() => {});

    const oauthErr = params.get('oauth_error');
    if (oauthErr) {
      setError(`OAuth sign-in unavailable (${oauthErr.replace(/_/g, ' ')})`);
    }
  }, [params]);

  const onSubmit = async (values) => {
    setError('');
    try {
      await loginMutation.mutateAsync(values);
      addToast('Signed in', 'success');
      navigate('/');
    } catch (err) {
      setError(err.message);
    }
  };

  const fillDemo = () => {
    setValue('email', 'demo@bblog.dev');
    setValue('password', 'Demo@1234');
  };

  const startOAuth = (provider) => {
    if (!oauthStatus[provider]) {
      addToast(`Configure ${provider.toUpperCase()}_CLIENT_ID in server/.env to enable live ${provider} OAuth 2.0`, 'info');
      return;
    }
    window.location.href = `${API_BASE}/api/auth/oauth/${provider}`;
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12 animate-fade-up">
      <Card className="w-full max-w-md p-8">
        <div className="mb-6">
          <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#C2410C] mb-1">BBlog</p>
          <h1 className="font-serif text-3xl font-semibold text-[#141413] dark:text-[#F2F0EC]">
            Welcome back
          </h1>
          <p className="mt-1 text-sm text-[#5C5A55] dark:text-[#A3A098]">
            Sign in to publish stories and view your analytics.
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#2B1416] border border-[#FECACA] dark:border-[#5C2328] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 mb-5">
          <Button variant="outline" size="md" onClick={() => startOAuth('google')}>
            Google OAuth2
          </Button>
          <Button variant="outline" size="md" onClick={() => startOAuth('github')}>
            GitHub OAuth2
          </Button>
        </div>

        <div className="relative my-5">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[#E6E2DA] dark:border-[#24262C]" />
          </div>
          <div className="relative flex justify-center text-[11px] uppercase font-mono">
            <span className="bg-white dark:bg-[#141518] px-2 text-[#8A867E]">or email</span>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Email" type="email" placeholder="you@example.com" {...register('email', { required: true })} />
          <div>
            <Input label="Password" type="password" placeholder="••••••••" {...register('password', { required: true })} />
            <div className="mt-1.5 text-right">
              <Link to="/forgot-password" className="text-xs text-[#C2410C] hover:underline">
                Forgot password?
              </Link>
            </div>
          </div>
          <Button type="submit" className="w-full" loading={loginMutation.isPending}>
            Sign In
          </Button>
        </form>

        <button
          type="button"
          onClick={fillDemo}
          className="mt-3 w-full py-2 px-3 rounded-lg border border-dashed border-[#DCD7CD] dark:border-[#2C2E35] text-xs font-medium text-[#5C5A55] dark:text-[#A3A098] hover:border-[#141413] hover:text-[#141413] dark:hover:text-white transition"
        >
          Fill demo credentials (demo@bblog.dev)
        </button>

        <p className="mt-6 text-center text-sm text-[#5C5A55] dark:text-[#A3A098]">
          New here?{' '}
          <Link to="/signup" className="font-medium text-[#C2410C] hover:underline">
            Create an account
          </Link>
        </p>
      </Card>
    </div>
  );
}

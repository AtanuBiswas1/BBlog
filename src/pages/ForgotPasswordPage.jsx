import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';

export function ForgotPasswordPage() {
  const addToast = useAppStore((s) => s.addToast);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sentInfo, setSentInfo] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/forgot-password', {
        method: 'POST',
        body: { email },
      });
      setSentInfo(res);
      addToast('Password reset instructions sent', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12 animate-fade-up">
      <Card className="w-full max-w-md p-8">
        <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#C2410C] mb-1">Security</p>
        <h1 className="font-serif text-3xl font-semibold text-[#141413] dark:text-[#F2F0EC]">
          Reset your password
        </h1>
        <p className="mt-1 text-sm text-[#5C5A55] dark:text-[#A3A098] mb-6">
          Enter your email and we will send you a password reset link.
        </p>

        {sentInfo ? (
          <div className="space-y-4 text-sm">
            <div className="p-4 rounded-xl bg-[#ECFDF5] dark:bg-[#0D261F] text-[#065F46] dark:text-[#6EE7B7]">
              If an account exists for <strong>{email}</strong>, a reset link has been sent.
            </div>
            {sentInfo.dev_reset_url && (
              <div className="p-3 rounded-lg bg-[#FAF8F5] dark:bg-[#0F1013] border border-[#E6E2DA] dark:border-[#24262C] text-xs break-all">
                <p className="font-semibold mb-1 text-[#C2410C]">Dev Mailer Preview Link:</p>
                <a href={sentInfo.dev_reset_url} className="underline">
                  {sentInfo.dev_reset_url}
                </a>
              </div>
            )}
            <Link to="/login" className="block text-center text-sm text-[#C2410C] hover:underline">
              Back to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Button type="submit" className="w-full" loading={loading}>
              Send Reset Link
            </Button>
            <p className="text-center text-xs text-[#8A867E]">
              <Link to="/login" className="hover:underline">
                Return to Sign In
              </Link>
            </p>
          </form>
        )}
      </Card>
    </div>
  );
}

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useRegister } from '../hooks/useQueries';
import { useAppStore } from '../store/useAppStore';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';

export function SignupPage() {
  const navigate = useNavigate();
  const addToast = useAppStore((s) => s.addToast);
  const registerMutation = useRegister();
  const [error, setError] = useState('');
  const { register, handleSubmit } = useForm();

  const onSubmit = async (values) => {
    setError('');
    try {
      await registerMutation.mutateAsync(values);
      addToast('Account created', 'success');
      navigate('/');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md p-8">
        <div className="mb-6">
          <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#C2410C] mb-1">
            BBlog
          </p>
          <h1 className="font-serif text-3xl font-semibold text-[#141413] dark:text-[#F2F0EC]">
            Create an account
          </h1>
          <p className="mt-1 text-sm text-[#5C5A55] dark:text-[#A3A098]">
            Start publishing essays and tracking reader engagement.
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#2B1416] border border-[#FECACA] dark:border-[#5C2328] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Full Name" placeholder="Atanu Biswas" {...register('name', { required: true, minLength: 2 })} />
          <Input label="Email" type="email" placeholder="you@example.com" {...register('email', { required: true })} />
          <Input label="Password" type="password" placeholder="At least 6 characters" {...register('password', { required: true, minLength: 6 })} />
          <Button type="submit" className="w-full" loading={registerMutation.isPending}>
            Create Account
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-[#5C5A55] dark:text-[#A3A098]">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-[#C2410C] hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}

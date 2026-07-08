import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthMutations } from '../hooks/queries.js';

export default function LoginPage() {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const { loginMutation, signupMutation } = useAuthMutations();
  const navigate = useNavigate();
  const activeMutation = mode === 'login' ? loginMutation : signupMutation;

  function handleSubmit(e) {
    e.preventDefault();
    activeMutation.mutate(form, { onSuccess: () => navigate('/projects') });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-alt px-4">
      <div className="w-full max-w-sm rounded-lg border border-border bg-surface p-6 shadow-sm">
        <h1 className="mb-1 text-xl font-semibold">TeamFlow</h1>
        <p className="mb-6 text-sm text-text-muted">{mode === 'login' ? 'Sign in to your account' : 'Create an account'}</p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          {mode === 'signup' && (
            <label className="flex flex-col gap-1 text-sm">
              Name
              <input
                required
                className="rounded-md border border-border bg-surface px-3 py-2 text-text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </label>
          )}
          <label className="flex flex-col gap-1 text-sm">
            Email
            <input
              required
              type="email"
              className="rounded-md border border-border bg-surface px-3 py-2 text-text"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Password
            <input
              required
              type="password"
              minLength={8}
              className="rounded-md border border-border bg-surface px-3 py-2 text-text"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            />
          </label>

          {activeMutation.isError && (
            <p role="alert" className="text-sm text-red-500">
              {activeMutation.error.message}
            </p>
          )}

          <button
            type="submit"
            disabled={activeMutation.isPending}
            className="mt-2 rounded-md bg-accent px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {activeMutation.isPending ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Sign up'}
          </button>
        </form>

        <button
          type="button"
          className="mt-4 text-sm text-accent underline"
          onClick={() => setMode((m) => (m === 'login' ? 'signup' : 'login'))}
        >
          {mode === 'login' ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
        </button>

        {mode === 'login' && (
          <p className="mt-4 text-xs text-text-muted">
            Seeded demo login: <code>admin@teamflow.dev</code> / <code>Password123</code>
          </p>
        )}
      </div>
    </div>
  );
}

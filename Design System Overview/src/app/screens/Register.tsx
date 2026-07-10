import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowRight, Eye, EyeOff, Lock, Mail, Shield, User } from 'lucide-react';
import logoUrl from '../../assets/logoData';

export default function Register() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password, honeypot: '' }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error || 'Registration failed');
        return;
      }
      navigate('/login');
    } catch {
      setError('Network error, please try again');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(109,74,255,0.16),_transparent_35%),radial-gradient(circle_at_bottom_right,_rgba(34,211,238,0.12),_transparent_30%)]" />
        <div className="relative mx-auto flex min-h-screen max-w-6xl items-center px-5 py-10 md:px-8">
          <div className="grid w-full gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
            <div className="space-y-6">
              <button onClick={() => navigate('/')} className="inline-flex items-center gap-3 text-left">
                <img src={logoUrl} alt="UptimeWatch" className="h-14 w-14 rounded-2xl object-cover shadow-md" />
                <div>
                  <div className="text-sm font-black tracking-tight">UptimeWatch</div>
                  <div className="text-[11px] text-muted-foreground">Free and open source</div>
                </div>
              </button>

              <div className="max-w-xl space-y-4">
                <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-semibold text-muted-foreground">
                  <Shield size={12} className="text-primary" />
                  Create your own self-hosted workspace
                </div>
                <h1 className="text-4xl font-black tracking-tight sm:text-5xl">Start your workspace.</h1>
                <p className="max-w-lg text-base leading-7 text-muted-foreground sm:text-lg">
                  Create an account to keep your monitors, vault, notes, daily questions, and server alerts in one place.
                </p>
              </div>
            </div>

            <div className="relative">
              <div className="absolute -inset-4 rounded-[32px] bg-primary/10 blur-3xl" />
              <div className="relative rounded-[32px] border border-border bg-card p-6 shadow-2xl sm:p-8">
                <div className="mb-6 text-center">
                  <h2 className="text-2xl font-black">Create account</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Set up access to your UptimeWatch workspace.</p>
                </div>

                <form onSubmit={handleRegister} className="space-y-4">
                  <div className="space-y-2">
                    <label htmlFor="username" className="px-2 text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
                      Username
                    </label>
                    <div className="relative">
                      <User size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <input
                        id="username"
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="your_name"
                        required
                        autoComplete="username"
                        className="w-full rounded-2xl border border-border bg-secondary py-4 pl-12 pr-4 text-sm font-medium text-foreground outline-none focus:border-primary/40"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="email" className="px-2 text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
                      Email
                    </label>
                    <div className="relative">
                      <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="hello@example.com"
                        required
                        autoComplete="email"
                        className="w-full rounded-2xl border border-border bg-secondary py-4 pl-12 pr-4 text-sm font-medium text-foreground outline-none focus:border-primary/40"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="password" className="px-2 text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
                      Password
                    </label>
                    <div className="relative">
                      <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        autoComplete="new-password"
                        className="w-full rounded-2xl border border-border bg-secondary py-4 pl-12 pr-12 text-sm font-medium text-foreground outline-none focus:border-primary/40"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="confirmPassword" className="px-2 text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
                      Confirm password
                    </label>
                    <div className="relative">
                      <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <input
                        id="confirmPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        autoComplete="new-password"
                        className="w-full rounded-2xl border border-border bg-secondary py-4 pl-12 pr-12 text-sm font-medium text-foreground outline-none focus:border-primary/40"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div className="rounded-2xl border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-4 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-95 disabled:opacity-60"
                  >
                    {loading ? 'Creating account...' : 'Create account'}
                    {!loading && <ArrowRight size={16} />}
                  </button>

                  <div className="text-center text-sm text-muted-foreground">
                    Already have an account?{' '}
                    <button type="button" onClick={() => navigate('/login')} className="font-semibold text-primary hover:underline">
                      Sign in
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

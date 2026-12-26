import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Shield, User } from 'lucide-react';
import logoUrl from '../../assets/logoData';

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, honeypot: '' }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error || 'Login failed');
        return;
      }
      localStorage.setItem('isLoggedIn', 'true');
      localStorage.setItem('userName', username);
      navigate('/dashboard');
    } catch {
      setError('Network error, please try again');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-background text-foreground">
      {/* Ambient background */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-grid opacity-50 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#ef4444]/15 blur-[120px] aurora-shift" />
        <div className="absolute -right-24 top-1/3 h-96 w-96 rounded-full bg-[#6366f1]/15 blur-[130px] aurora-shift" style={{ animationDelay: '4s' }} />
        <div className="absolute bottom-[-8rem] left-1/4 h-80 w-80 rounded-full bg-[#f97316]/10 blur-[120px] aurora-shift" style={{ animationDelay: '7s' }} />
      </div>

      <div className="relative mx-auto flex min-h-screen max-w-6xl items-center px-5 py-10 md:px-8">
        <div className="grid w-full gap-10 lg:grid-cols-[1fr_1fr] lg:items-center">
          {/* Left brand panel */}
          <div className="space-y-7 reveal-up">
            <button onClick={() => navigate('/')} className="inline-flex items-center gap-3 text-left">
              <span className="relative flex h-12 w-12 items-center justify-center">
                <span className="absolute inset-0 rounded-2xl gradient-brand opacity-90 blur-[10px]" />
                <img src={logoUrl} alt="OpenTrack" className="relative h-12 w-12 rounded-2xl object-cover ring-1 ring-white/15" />
              </span>
              <span>
                <span className="block text-sm font-extrabold tracking-tight">OpenTrack</span>
                <span className="block text-[11px] font-medium text-muted-foreground">by OpenDrap · free &amp; open source</span>
              </span>
            </button>

            <div className="max-w-xl space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground backdrop-blur">
                <Shield size={12} className="text-primary" />
                Sign in to your self-hosted workspace
              </div>
              <h1 className="text-4xl font-black leading-[1.05] tracking-[-0.04em] sm:text-5xl lg:text-6xl">
                Welcome back to
                <br />
                <span className="text-gradient-brand animate-gradient-x">your command center.</span>
              </h1>
              <p className="max-w-lg text-base leading-7 text-muted-foreground sm:text-lg">
                Open your vault, 2FA codes, monitors and alerts from one place. No pricing tiers, no client
                counts, and no external SaaS lock-in.
              </p>
            </div>

            <div className="hidden max-w-md grid-cols-2 gap-3 lg:grid">
              {[
                'Encrypted credential vault',
                'Built-in 2FA authenticator',
                'Uptime & SSL monitors',
                'Telegram alert delivery',
              ].map((t) => (
                <div key={t} className="flex items-center gap-2 rounded-2xl border border-border bg-card/70 px-3.5 py-3 text-xs font-semibold text-foreground backdrop-blur">
                  <CheckCircle2 size={15} className="shrink-0 text-emerald-500" />
                  {t}
                </div>
              ))}
            </div>
          </div>

          {/* Login card */}
          <div className="relative reveal-up" style={{ animationDelay: '0.1s' }}>
            <div className="absolute -inset-4 rounded-[36px] bg-gradient-to-tr from-[#ef4444]/15 via-transparent to-[#6366f1]/15 blur-3xl" />
            <div className="relative rounded-[30px] border border-border bg-card/90 p-6 shadow-[0_30px_80px_-24px_rgba(0,0,0,0.5)] backdrop-blur-xl sm:p-8">
              <div className="mb-6">
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-primary">
                  <Lock size={11} /> Secure sign in
                </div>
                <h2 className="text-2xl font-black tracking-tight sm:text-3xl">Sign in</h2>
                <p className="mt-1.5 text-sm text-muted-foreground">Use the account you created on OpenTrack.</p>
              </div>

              <form onSubmit={handleLogin} className="space-y-5">
                <div className="space-y-2">
                  <label htmlFor="username" className="px-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted-foreground">
                    Username
                  </label>
                  <div className="relative">
                    <User size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input
                      id="username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Username"
                      required
                      autoComplete="username"
                      className="w-full rounded-2xl border border-border bg-secondary/60 py-4 pl-12 pr-4 text-sm font-medium text-foreground outline-none transition-all placeholder:text-muted-foreground/70 focus:border-primary/50 focus:bg-secondary focus:ring-4 focus:ring-primary/10"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="password" className="px-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted-foreground">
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
                      autoComplete="current-password"
                      className="w-full rounded-2xl border border-border bg-secondary/60 py-4 pl-12 pr-12 text-sm font-medium text-foreground outline-none transition-all placeholder:text-muted-foreground/70 focus:border-primary/50 focus:bg-secondary focus:ring-4 focus:ring-primary/10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="rounded-2xl border border-destructive/25 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-shine group inline-flex w-full items-center justify-center gap-2 rounded-2xl gradient-brand px-4 py-4 text-sm font-extrabold text-white shadow-glow transition-all hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-60"
                >
                  {loading ? 'Signing in...' : 'Enter workspace'}
                  {!loading && <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />}
                </button>

                <div className="text-center text-sm text-muted-foreground">
                  New here?{' '}
                  <button type="button" onClick={() => navigate('/register')} className="font-bold text-primary hover:underline">
                    Create an account
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

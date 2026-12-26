import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail, Shield, User } from 'lucide-react';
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

  const inputCls = 'w-full rounded-2xl border border-border bg-secondary/60 py-3.5 pl-12 pr-4 text-sm font-medium text-foreground outline-none transition-all placeholder:text-muted-foreground/70 focus:border-primary/50 focus:bg-secondary focus:ring-4 focus:ring-primary/10';
  const labelCls = 'px-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted-foreground';

  return (
    <div className="relative min-h-screen overflow-hidden bg-background text-foreground">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-grid opacity-50 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#f97316]/15 blur-[120px] aurora-shift" />
        <div className="absolute -right-24 top-1/3 h-96 w-96 rounded-full bg-[#6366f1]/15 blur-[130px] aurora-shift" style={{ animationDelay: '4s' }} />
        <div className="absolute bottom-[-8rem] left-1/3 h-80 w-80 rounded-full bg-[#ef4444]/12 blur-[120px] aurora-shift" style={{ animationDelay: '7s' }} />
      </div>

      <div className="relative mx-auto flex min-h-screen max-w-6xl items-center px-5 py-10 md:px-8">
        <div className="grid w-full gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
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
                Create your own self-hosted workspace
              </div>
              <h1 className="text-4xl font-black leading-[1.05] tracking-[-0.04em] sm:text-5xl lg:text-6xl">
                Start your
                <br />
                <span className="text-gradient-brand animate-gradient-x">workspace.</span>
              </h1>
              <p className="max-w-lg text-base leading-7 text-muted-foreground sm:text-lg">
                Create an account to keep your credential vault, authenticator codes, uptime monitors and
                alerts in one private place.
              </p>
            </div>

            <div className="hidden max-w-md space-y-2.5 lg:block">
              {[
                'Free forever — no pricing tiers or client limits',
                'Your data stays on your own server',
                'Open source and ready to self-host',
              ].map((t) => (
                <div key={t} className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <CheckCircle2 size={15} className="shrink-0 text-emerald-500" />
                  {t}
                </div>
              ))}
            </div>
          </div>

          {/* Register card */}
          <div className="relative reveal-up" style={{ animationDelay: '0.1s' }}>
            <div className="absolute -inset-4 rounded-[36px] bg-gradient-to-tr from-[#f97316]/15 via-transparent to-[#6366f1]/15 blur-3xl" />
            <div className="relative rounded-[30px] border border-border bg-card/90 p-6 shadow-[0_30px_80px_-24px_rgba(0,0,0,0.5)] backdrop-blur-xl sm:p-8">
              <div className="mb-6">
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-primary">
                  <Shield size={11} /> Takes seconds
                </div>
                <h2 className="text-2xl font-black tracking-tight sm:text-3xl">Create account</h2>
                <p className="mt-1.5 text-sm text-muted-foreground">Set up access to your OpenTrack workspace.</p>
              </div>

              <form onSubmit={handleRegister} className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="username" className={labelCls}>Username</label>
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
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="email" className={labelCls}>Email</label>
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
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label htmlFor="password" className={labelCls}>Password</label>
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
                        className={`${inputCls} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="confirmPassword" className={labelCls}>Confirm</label>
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
                        className={`${inputCls} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                        aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      >
                        {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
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
                  {loading ? 'Creating account...' : 'Create account'}
                  {!loading && <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />}
                </button>

                <div className="text-center text-sm text-muted-foreground">
                  Already have an account?{' '}
                  <button type="button" onClick={() => navigate('/login')} className="font-bold text-primary hover:underline">
                    Sign in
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

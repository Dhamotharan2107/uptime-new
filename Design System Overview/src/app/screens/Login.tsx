import { useState } from 'react';
import { useNavigate } from 'react-router';
import { LockKeyhole, User, Lock, Eye, EyeOff, Sparkles } from 'lucide-react';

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
        body: JSON.stringify({
          username,
          password,
          honeypot: '',
        }),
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
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
      {/* Cartoon Background Elements */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-10 left-10 h-40 w-40 rounded-[40px] bg-pink-300/20 rotate-12 blur-xl animate-pulse" />
        <div className="absolute right-10 bottom-20 h-48 w-48 rounded-full bg-yellow-200/30 blur-2xl animate-bounce" style={{ animationDuration: '6s' }} />
        <div className="absolute left-1/4 bottom-10 h-32 w-32 rounded-full bg-blue-200/20 blur-xl" />
      </div>

      <div className="relative z-10 w-full max-w-sm space-y-8">
        {/* Logo Section */}
        <div className="flex flex-col items-center gap-4">
          <div className="group relative flex h-24 w-24 items-center justify-center rounded-[32px] border-4 border-primary/20 bg-white shadow-[0_12px_0_rgba(139,92,246,0.1)] transition-transform hover:rotate-12">
            <LockKeyhole size={48} className="text-primary animate-bounce" strokeWidth={3} />
            <div className="absolute -right-2 -top-2 h-8 w-8 rounded-full border-4 border-white bg-pink-400 p-1.5 text-white shadow-sm">
              <Sparkles size={16} strokeWidth={3} />
            </div>
          </div>
          <div className="text-center space-y-1">
            <h1 className="text-4xl font-black tracking-tighter text-foreground drop-shadow-sm">
              Uptime<span className="text-primary">Watch</span>
            </h1>
            <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest">Super Cute Monitor ✨</p>
          </div>
        </div>

        {/* Login Card */}
        <div className="rounded-[40px] border-4 border-black/5 bg-card p-8 shadow-[0_20px_0_rgba(0,0,0,0.05)] transition-all">
          <div className="mb-8 text-center">
            <h2 className="text-2xl font-black">Welcome Back! 👋</h2>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Ready for more magic?</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-6">
            <div className="space-y-2">
              <label htmlFor="username" className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                Who are you?
              </label>
              <div className="relative group">
                <User size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" strokeWidth={3} />
                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username"
                  required
                  autoComplete="username"
                  className="w-full rounded-2xl border-4 border-black/5 bg-secondary py-4 pl-12 pr-4 text-sm font-bold text-foreground outline-none focus:border-primary/30 transition-all"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="password" className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                Secret Password
              </label>
              <div className="relative group">
                <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" strokeWidth={3} />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  autoComplete="current-password"
                  className="w-full rounded-2xl border-4 border-black/5 bg-secondary py-4 pl-12 pr-12 text-sm font-bold text-foreground outline-none focus:border-primary/30 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors"
                >
                  {showPassword ? <EyeOff size={18} strokeWidth={3} /> : <Eye size={18} strokeWidth={3} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-2xl border-4 border-destructive/20 bg-destructive/10 px-4 py-3 text-center text-xs font-black text-destructive animate-bounce">
                Oops! {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-2xl bg-primary py-4 text-sm font-black text-white shadow-[0_8px_0_#be185d] transition-all hover:shadow-[0_4px_0_#be185d] disabled:opacity-60"
            >
              {loading ? 'Entering... ✨' : 'Let\'s Go! 🚀'}
            </button>

            <div className="text-center pt-2">
              <p className="text-xs font-bold text-muted-foreground">
                New here?{' '}
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="font-black text-primary hover:underline"
                >
                  Join the Fun! ✨
                </button>
              </p>
            </div>
          </form>
        </div>
        
        <p className="text-center text-[11px] text-muted-foreground/60">
          OpenTrack Manager &nbsp;·&nbsp;{' '}
          <a href="https://opendrap.website" target="_blank" rel="noopener noreferrer" className="font-semibold text-primary/70 hover:text-primary">OpenDrap</a>
        </p>
      </div>
    </div>
  );
}

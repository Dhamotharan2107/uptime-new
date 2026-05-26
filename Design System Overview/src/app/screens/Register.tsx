import { useState } from 'react';
import { useNavigate } from 'react-router';
import { LockKeyhole, Mail, Lock, Eye, EyeOff, User, Sparkles } from 'lucide-react';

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
        body: JSON.stringify({
          username,
          email,
          password,
          honeypot: '',
        }),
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
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
      {/* Cartoon Background Elements */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-10 left-10 h-40 w-40 rounded-[40px] bg-purple-300/20 rotate-12 blur-xl animate-pulse" />
        <div className="absolute right-10 top-20 h-48 w-48 rounded-full bg-cyan-200/30 blur-2xl" />
        <div className="absolute left-1/4 bottom-10 h-32 w-32 rounded-full bg-pink-200/20 blur-xl animate-bounce" style={{ animationDuration: '8s' }} />
      </div>

      <div className="relative z-10 w-full max-w-sm space-y-8">
        {/* Logo Section */}
        <div className="flex flex-col items-center gap-4">
          <div className="group relative flex h-20 w-20 items-center justify-center rounded-[28px] border-4 border-primary/20 bg-white shadow-[0_10px_0_rgba(139,92,246,0.1)] transition-transform hover:-rotate-12 active:translate-y-1 active:shadow-none">
            <LockKeyhole size={40} className="text-primary animate-pulse" strokeWidth={3} />
            <div className="absolute -left-2 -bottom-2 h-7 w-7 rounded-full border-4 border-white bg-success p-1.5 text-white shadow-sm">
              <Sparkles size={12} strokeWidth={3} />
            </div>
          </div>
          <div className="text-center">
            <h1 className="text-3xl font-black tracking-tighter text-foreground drop-shadow-sm">
              Join <span className="text-primary">Watch</span>
            </h1>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Start your cute journey! ✨</p>
          </div>
        </div>

        {/* Register Card */}
        <div className="rounded-[40px] border-4 border-black/5 bg-card p-8 shadow-[0_20px_0_rgba(0,0,0,0.05)]">
          <form onSubmit={handleRegister} className="space-y-4">
            <div className="space-y-1">
              <label htmlFor="username" className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Chosen Name</label>
              <div className="relative group">
                <User size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" strokeWidth={3} />
                <input id="username" type="text" value={username} onChange={(e) => setUsername(e.target.value)}
                  placeholder="your_cool_name" required autoComplete="username"
                  className="w-full rounded-2xl border-4 border-black/5 bg-secondary py-3.5 pl-12 pr-4 text-sm font-bold text-foreground outline-none focus:border-primary/30 transition-all" />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="email" className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Your Email</label>
              <div className="relative group">
                <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" strokeWidth={3} />
                <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                  placeholder="hello@example.com" required autoComplete="email"
                  className="w-full rounded-2xl border-4 border-black/5 bg-secondary py-3.5 pl-12 pr-4 text-sm font-bold text-foreground outline-none focus:border-primary/30 transition-all" />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="password" className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Secret Password</label>
              <div className="relative group">
                <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" strokeWidth={3} />
                <input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••" required autoComplete="new-password"
                  className="w-full rounded-2xl border-4 border-black/5 bg-secondary py-3.5 pl-12 pr-12 text-sm font-bold text-foreground outline-none focus:border-primary/30 transition-all" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors">
                  {showPassword ? <EyeOff size={16} strokeWidth={3} /> : <Eye size={16} strokeWidth={3} />}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="confirmPassword" className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Confirm It!</label>
              <div className="relative group">
                <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" strokeWidth={3} />
                <input id="confirmPassword" type={showConfirmPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••" required autoComplete="new-password"
                  className="w-full rounded-2xl border-4 border-black/5 bg-secondary py-3.5 pl-12 pr-12 text-sm font-bold text-foreground outline-none focus:border-primary/30 transition-all" />
                <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors">
                  {showConfirmPassword ? <EyeOff size={16} strokeWidth={3} /> : <Eye size={16} strokeWidth={3} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-2xl border-4 border-destructive/20 bg-destructive/10 px-4 py-3 text-center text-xs font-black text-destructive animate-shake">{error}</div>
            )}

            <button type="submit" disabled={loading}
              className="w-full rounded-2xl bg-primary py-4 text-sm font-black text-white shadow-[0_8px_0_#be185d] transition-all hover:shadow-[0_4px_0_#be185d] active:translate-y-1 active:shadow-none disabled:opacity-60 mt-4">
              {loading ? 'Creating Magic... ✨' : 'Join the Fun! 🎉'}
            </button>

            <div className="text-center pt-2">
              <p className="text-xs font-bold text-muted-foreground">
                Already a member?{' '}
                <button type="button" onClick={() => navigate('/login')} className="font-black text-primary hover:underline">
                  Sign In! 🚀
                </button>
              </p>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

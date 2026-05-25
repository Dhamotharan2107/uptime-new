import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { LockKeyhole, User, Lock, Eye, EyeOff } from 'lucide-react';

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const captchaToken = useRef('');

  useEffect(() => {
    fetch('/api/captcha')
      .then((r) => r.json())
      .then((d) => { captchaToken.current = d.token || ''; })
      .catch(() => {});
  }, []);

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
          captcha_token: captchaToken.current,
          honeypot: '',
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error || 'Login failed');
        const r = await fetch('/api/captcha');
        const d = await r.json();
        captchaToken.current = d.token || '';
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
      <div className="w-full max-w-md space-y-8">
        <div className="flex flex-col items-center gap-4">
          <div className="w-20 h-20 rounded-full bg-card-surface2 flex items-center justify-center">
            <LockKeyhole size={40} className="text-primary" />
          </div>
          <h1 className="text-4xl font-medium" style={{ fontFamily: 'var(--font-family-mono)' }}>
            <span className="text-primary">Uptime</span>
            <span className="text-foreground">Watch</span>
          </h1>
          <p className="text-muted-foreground text-center">
            Sign in to your account
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label htmlFor="username" className="block text-foreground text-sm font-medium mb-2">
              Username or Email
            </label>
            <div className="relative">
              <User size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="username or email"
                required
                autoComplete="username"
                className="w-full pl-12 pr-4 py-3 bg-input-background rounded-[10px] text-foreground placeholder-muted border-2 border-transparent focus:border-primary outline-none transition-colors"
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="block text-foreground text-sm font-medium mb-2">
              Password
            </label>
            <div className="relative">
              <Lock size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete="current-password"
                className="w-full pl-12 pr-12 py-3 bg-input-background rounded-[10px] text-foreground placeholder-muted border-2 border-transparent focus:border-primary outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-muted"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-[10px] bg-destructive/10 border border-destructive/30 px-4 py-3 text-sm text-destructive">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-[10px] bg-primary text-primary-foreground font-medium hover:opacity-90 transition-opacity disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>

          <div className="text-center">
            <span className="text-muted-foreground text-sm">Don't have an account? </span>
            <button
              type="button"
              onClick={() => navigate('/register')}
              className="text-primary text-sm font-medium hover:underline"
            >
              Sign Up
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

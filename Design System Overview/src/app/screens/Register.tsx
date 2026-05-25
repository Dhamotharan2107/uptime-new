import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { LockKeyhole, Mail, Lock, Eye, EyeOff, User } from 'lucide-react';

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
  const captchaToken = useRef('');

  useEffect(() => {
    fetch('/api/captcha')
      .then((r) => r.json())
      .then((d) => { captchaToken.current = d.token || ''; })
      .catch(() => {});
  }, []);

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
          captcha_token: captchaToken.current,
          honeypot: '',
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error || 'Registration failed');
        const r = await fetch('/api/captcha');
        const d = await r.json();
        captchaToken.current = d.token || '';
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
      <div className="w-full max-w-md space-y-8">
        <div className="flex flex-col items-center gap-4">
          <div className="w-20 h-20 rounded-full bg-card-surface2 flex items-center justify-center">
            <LockKeyhole size={40} className="text-primary" />
          </div>
          <h1 className="text-4xl font-medium" style={{ fontFamily: 'var(--font-family-mono)' }}>
            <span className="text-primary">Join</span>
            <span className="text-foreground"> UptimeWatch</span>
          </h1>
          <p className="text-muted-foreground text-center">
            Create your account to start monitoring
          </p>
        </div>

        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label htmlFor="username" className="block text-foreground text-sm font-medium mb-2">
              Username
            </label>
            <div className="relative">
              <User size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="your_username"
                required
                autoComplete="username"
                className="w-full pl-12 pr-4 py-3 bg-input-background rounded-[10px] text-foreground placeholder-muted border-2 border-transparent focus:border-primary outline-none transition-colors"
              />
            </div>
          </div>

          <div>
            <label htmlFor="email" className="block text-foreground text-sm font-medium mb-2">
              Email
            </label>
            <div className="relative">
              <Mail size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                required
                autoComplete="email"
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
                autoComplete="new-password"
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

          <div>
            <label htmlFor="confirmPassword" className="block text-foreground text-sm font-medium mb-2">
              Confirm Password
            </label>
            <div className="relative">
              <Lock size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
              <input
                id="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete="new-password"
                className="w-full pl-12 pr-12 py-3 bg-input-background rounded-[10px] text-foreground placeholder-muted border-2 border-transparent focus:border-primary outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-muted"
              >
                {showConfirmPassword ? <EyeOff size={20} /> : <Eye size={20} />}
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
            {loading ? 'Creating account...' : 'Create Account'}
          </button>

          <div className="text-center">
            <span className="text-muted-foreground text-sm">Already have an account? </span>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="text-primary text-sm font-medium hover:underline"
            >
              Sign In
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

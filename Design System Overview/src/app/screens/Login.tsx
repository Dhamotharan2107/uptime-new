import { useState } from 'react';
import { useNavigate } from 'react-router';
import { LockKeyhole, User, Lock, Eye, EyeOff } from 'lucide-react';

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
    <div className="min-h-screen flex flex-col items-center justify-center p-6" style={{ background: 'linear-gradient(135deg, #FFF5F7 0%, #FDF0FF 50%, #F0F7FF 100%)' }}>
      {/* Background blobs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-20 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-pink-200/40 blur-3xl" />
        <div className="absolute right-[-4rem] bottom-1/3 h-56 w-56 rounded-full bg-purple-200/30 blur-3xl" />
        <div className="absolute bottom-16 left-8 h-48 w-48 rounded-full bg-yellow-200/25 blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center gap-3 mb-8">
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-pink-400 to-purple-400 shadow-[0_8px_32px_rgba(244,114,182,0.4)]">
            <LockKeyhole size={36} className="text-white" />
          </div>
          <div>
            <h1 className="text-center text-3xl font-bold">
              <span className="text-pink-500">Uptime</span>
              <span className="text-gray-800">Watch</span>
            </h1>
            <p className="mt-1 text-center text-sm text-gray-400">Your cute uptime monitor 🌸</p>
          </div>
        </div>

        {/* Card */}
        <div className="rounded-3xl bg-white/90 p-6 shadow-[0_8px_40px_rgba(244,114,182,0.15)] border border-pink-100 backdrop-blur-md">
          <h2 className="mb-5 text-xl font-bold text-gray-800">Welcome back! 👋</h2>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="username" className="mb-1.5 block text-sm font-semibold text-gray-600">
                Username or Email
              </label>
              <div className="relative">
                <User size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="username or email"
                  required
                  autoComplete="username"
                  className="w-full rounded-2xl border border-pink-200 bg-pink-50/50 py-3 pl-10 pr-4 text-gray-700 placeholder-gray-400 outline-none focus:border-pink-400 focus:bg-white transition-all"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-gray-600">
                Password
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  autoComplete="current-password"
                  className="w-full rounded-2xl border border-pink-200 bg-pink-50/50 py-3 pl-10 pr-12 text-gray-700 placeholder-gray-400 outline-none focus:border-pink-400 focus:bg-white transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-2xl bg-gradient-to-r from-pink-400 to-purple-400 py-3 text-sm font-semibold text-white shadow-md hover:shadow-lg transition-all active:scale-[0.98] disabled:opacity-60"
            >
              {loading ? 'Signing in... ✨' : 'Sign In 🚀'}
            </button>

            <div className="text-center">
              <span className="text-sm text-gray-400">Don't have an account? </span>
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="text-sm font-semibold text-pink-500 hover:text-pink-600 transition-colors"
              >
                Sign Up
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

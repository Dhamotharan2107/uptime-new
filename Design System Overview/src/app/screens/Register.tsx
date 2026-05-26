import { useState } from 'react';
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

  const inputClass = "w-full rounded-2xl border border-pink-200 bg-pink-50/50 py-3 pl-10 pr-4 text-gray-700 placeholder-gray-400 outline-none focus:border-pink-400 focus:bg-white transition-all";
  const labelClass = "mb-1.5 block text-sm font-semibold text-gray-600";

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6" style={{ background: 'linear-gradient(135deg, #FFF5F7 0%, #FDF0FF 50%, #F0F7FF 100%)' }}>
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-20 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-pink-200/40 blur-3xl" />
        <div className="absolute right-[-4rem] bottom-1/3 h-56 w-56 rounded-full bg-purple-200/30 blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-sm">
        <div className="flex flex-col items-center gap-3 mb-7">
          <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-pink-400 to-purple-400 shadow-[0_8px_32px_rgba(244,114,182,0.4)]">
            <LockKeyhole size={30} className="text-white" />
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-bold">
              <span className="text-pink-500">Join</span>
              <span className="text-gray-800"> UptimeWatch</span>
            </h1>
            <p className="mt-1 text-sm text-gray-400">Create your account ✨</p>
          </div>
        </div>

        <div className="rounded-3xl bg-white/90 p-6 shadow-[0_8px_40px_rgba(244,114,182,0.15)] border border-pink-100 backdrop-blur-md">
          <form onSubmit={handleRegister} className="space-y-3">
            <div>
              <label htmlFor="username" className={labelClass}>Username</label>
              <div className="relative">
                <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input id="username" type="text" value={username} onChange={(e) => setUsername(e.target.value)}
                  placeholder="your_username" required autoComplete="username" className={inputClass} />
              </div>
            </div>

            <div>
              <label htmlFor="email" className={labelClass}>Email</label>
              <div className="relative">
                <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                  placeholder="your@email.com" required autoComplete="email" className={inputClass} />
              </div>
            </div>

            <div>
              <label htmlFor="password" className={labelClass}>Password</label>
              <div className="relative">
                <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••" required autoComplete="new-password"
                  className="w-full rounded-2xl border border-pink-200 bg-pink-50/50 py-3 pl-10 pr-12 text-gray-700 placeholder-gray-400 outline-none focus:border-pink-400 focus:bg-white transition-all" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="confirmPassword" className={labelClass}>Confirm Password</label>
              <div className="relative">
                <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input id="confirmPassword" type={showConfirmPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••" required autoComplete="new-password"
                  className="w-full rounded-2xl border border-pink-200 bg-pink-50/50 py-3 pl-10 pr-12 text-gray-700 placeholder-gray-400 outline-none focus:border-pink-400 focus:bg-white transition-all" />
                <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">{error}</div>
            )}

            <button type="submit" disabled={loading}
              className="w-full rounded-2xl bg-gradient-to-r from-pink-400 to-purple-400 py-3 text-sm font-semibold text-white shadow-md hover:shadow-lg transition-all active:scale-[0.98] disabled:opacity-60 mt-1">
              {loading ? 'Creating account... ✨' : 'Create Account 🎉'}
            </button>

            <div className="text-center">
              <span className="text-sm text-gray-400">Already have an account? </span>
              <button type="button" onClick={() => navigate('/login')} className="text-sm font-semibold text-pink-500 hover:text-pink-600 transition-colors">
                Sign In
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

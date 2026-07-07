import { useEffect, useMemo, useState, useRef } from 'react';
import { Camera, Mail, User, Calendar, Shield, LogOut, Edit2, RefreshCw, Sparkles, Upload } from 'lucide-react';
import { useNavigate } from 'react-router';
import BottomNav from '../components/BottomNav';

type Summary = {
  score: number;
  label: string;
  monitors: number;
  down_monitors: number;
  vault_entries: number;
  weak_passwords: number;
  old_passwords: number;
  duplicate_passwords: number;
  missing_2fa: number;
  authenticator_accounts: number;
};

export default function Profile() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(localStorage.getItem('userName') || 'OpenTrack User');
  const [email, setEmail] = useState(localStorage.getItem('userEmail') || 'connected@local');
  const [avatar, setAvatar] = useState(localStorage.getItem('userAvatar') || '');
  const [uploading, setUploading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 2400);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        setLoading(true);
        const [meRes, summaryRes] = await Promise.all([
          fetch('/api/me'),
          fetch('/api/security/summary'),
        ]);
        if (meRes.ok) {
          const me = await meRes.json();
          if (!alive) return;
          setName(me.username || name);
          setEmail(me.email || email);
          if (me.avatar) {
            setAvatar(me.avatar);
            localStorage.setItem('userAvatar', me.avatar);
          }
          localStorage.setItem('userName', me.username || name);
          localStorage.setItem('userEmail', me.email || email);
        }
        if (summaryRes.ok) {
          const data = await summaryRes.json();
          if (!alive) return;
          setSummary(data);
        }
      } catch (err) {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Unable to load profile summary');
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    return () => { alive = false; };
  }, []);

  const stats = useMemo(() => {
    return [
      { label: 'Total Monitors', value: `${summary?.monitors ?? 0}`, color: 'text-primary' },
      { label: 'Vault Items', value: `${summary?.vault_entries ?? 0}`, color: 'text-success' },
      { label: 'Authenticator', value: `${summary?.authenticator_accounts ?? 0}`, color: 'text-muted' },
    ];
  }, [summary]);

  const handleLogout = () => {
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('userEmail');
    localStorage.removeItem('userName');
    localStorage.removeItem('userAvatar');
    window.location.href = '/logout';
  };

  const handleSave = () => {
    localStorage.setItem('userName', name);
    setIsEditing(false);
  };

  const handleAvatarSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/profile/avatar', { method: 'POST', body: form });
      if (res.ok) {
        const data = await res.json();
        if (data.avatar_url) {
          setAvatar(data.avatar_url);
          localStorage.setItem('userAvatar', data.avatar_url);
        }
      }
    } catch {
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-background pb-[calc(9rem+env(safe-area-inset-bottom))] md:pb-8 md:ml-64">
      <div className="space-y-6 p-4 sm:p-6">
        <section className="rounded-[18px] border border-white/10 bg-card/80 p-4 shadow-[0_18px_40px_rgba(0,0,0,0.18)]">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-medium text-foreground">Profile</h1>
              <p className="text-sm text-muted">Your identity and live security score.</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => window.location.reload()}
                className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-card-surface2 transition-transform active:scale-95"
              >
                <RefreshCw size={18} />
              </button>
              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-2 rounded-[10px] bg-destructive px-4 py-2 font-medium text-destructive-foreground transition-opacity hover:opacity-90"
              >
                <LogOut size={18} />
                Logout
              </button>
            </div>
          </div>

          <div className="mt-4 rounded-[18px] border border-white/10 bg-[linear-gradient(135deg,rgba(139,92,246,0.18),rgba(6,182,212,0.12),rgba(255,255,255,0.04))] p-4">
            <div className="flex items-center gap-4">
              <div className="relative">
                {avatar ? (
                  <img
                    src={avatar}
                    alt="avatar"
                    className="h-20 w-20 rounded-full object-cover shadow-[0_0_40px_rgba(139,92,246,0.24)]"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-primary to-[var(--gradient-end)] text-3xl font-medium text-white shadow-[0_0_40px_rgba(139,92,246,0.24)]">
                    {name.charAt(0).toUpperCase()}
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarSelect}
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform active:scale-90 hover:brightness-110"
                >
                  {uploading ? (
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <Camera size={16} />
                  )}
                </button>
              </div>
              <div className="min-w-0 flex-1">
                {isEditing ? (
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-[12px] border-2 border-primary bg-input-background px-4 py-2 text-foreground outline-none"
                    />
                    <div className="flex gap-2">
                      <button onClick={handleSave} className="flex-1 rounded-[12px] bg-primary py-2 font-medium text-primary-foreground">Save</button>
                      <button
                        onClick={() => {
                          setName(localStorage.getItem('userName') || 'OpenTrack User');
                          setIsEditing(false);
                        }}
                        className="flex-1 rounded-[12px] bg-card-surface2 py-2 font-medium text-foreground"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-xl font-medium text-foreground">{name}</h2>
                      <button
                        onClick={() => setIsEditing(true)}
                        className="flex h-6 w-6 items-center justify-center rounded-full bg-card-surface2 text-muted transition-colors hover:text-primary"
                      >
                        <Edit2 size={12} />
                      </button>
                    </div>
                    <p className="mt-1 text-sm text-muted">{email}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {stats.map((stat, index) => (
              <div
                key={stat.label}
                className="rounded-[16px] border border-white/10 bg-white/5 p-4"
                style={{ animationDelay: `${index * 0.05}s` }}
              >
                <div className="text-sm text-muted">{stat.label}</div>
                <div className={`mt-2 text-2xl font-medium ${stat.color}`}>{stat.value}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-[18px] border border-white/10 bg-card/75 p-5 shadow-[0_18px_40px_rgba(0,0,0,0.18)]">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm uppercase tracking-[0.2em] text-muted">Live summary</p>
              <h3 className="mt-1 text-xl font-medium text-foreground">Current security posture</h3>
            </div>
            <Sparkles className="text-cyan-300" size={18} />
          </div>

          {loading && <div className="mt-4 rounded-[14px] bg-white/5 p-4 text-muted">Loading summary...</div>}
          {error && !loading && <div className="mt-4 rounded-[14px] bg-destructive/10 p-4 text-destructive">{error}</div>}

          {!loading && !error && summary && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                ['Down monitors', summary.down_monitors],
                ['Weak passwords', summary.weak_passwords],
                ['Old passwords', summary.old_passwords],
                ['Missing 2FA', summary.missing_2fa],
              ].map(([label, value], index) => (
                <div
                  key={label}
                  className="rounded-[14px] border border-white/10 bg-white/5 p-4"
                  style={{ animationDelay: `${index * 0.05}s` }}
                >
                  <div className="text-sm text-muted">{label}</div>
                  <div className="mt-2 text-2xl font-semibold text-foreground">{value as number}</div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-[18px] border border-white/10 bg-card/75 p-5 shadow-[0_18px_40px_rgba(0,0,0,0.18)]">
          <h3 className="mb-3 text-sm uppercase tracking-[0.2em] text-muted">Account information</h3>
          <div className="divide-y divide-white/8 overflow-hidden rounded-[16px] border border-white/10">
            <div className="flex items-center gap-3 bg-white/5 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-card-surface2">
                <User size={20} className="text-primary" />
              </div>
              <div className="flex-1">
                <div className="text-xs text-muted">Full Name</div>
                <div className="font-medium text-foreground">{name}</div>
              </div>
            </div>
            <div className="flex items-center gap-3 bg-white/5 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-card-surface2">
                <Mail size={20} className="text-success" />
              </div>
              <div className="flex-1">
                <div className="text-xs text-muted">Email Address</div>
                <div className="font-medium text-foreground">{email}</div>
              </div>
            </div>
            <div className="flex items-center gap-3 bg-white/5 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-card-surface2">
                <Calendar size={20} className="text-warning" />
              </div>
              <div className="flex-1">
                <div className="text-xs text-muted">Sync cadence</div>
                <div className="font-medium text-foreground">Every 2.4s</div>
              </div>
            </div>
            <div className="flex items-center gap-3 bg-white/5 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-card-surface2">
                <Shield size={20} className="text-primary" />
              </div>
              <div className="flex-1">
                <div className="text-xs text-muted">Account Status</div>
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 animate-pulse rounded-full bg-success" />
                  <span className="font-medium text-success">Connected</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <BottomNav />
    </div>
  );
}

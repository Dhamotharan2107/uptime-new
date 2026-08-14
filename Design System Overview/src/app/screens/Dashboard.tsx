import { useEffect, useState } from 'react';
import {
  Activity, AlertTriangle, Bell, ChevronRight, Database, Key, Plus, RefreshCw,
  ShieldCheck, StickyNote, Zap, CalendarDays, ServerCrash,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import BottomNav from '../components/BottomNav';

type Summary = {
  score: number; label: string;
  monitors: number; down_monitors: number;
  vault_entries: number; weak_passwords: number;
  missing_2fa: number; authenticator_accounts: number;
};
type AlertItem = { type: string; title: string; detail: string };

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function todayLabel() {
  return new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [userName, setUserName] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/me').then(r => r.ok && r.json()).then(d => { if (d?.username) setUserName(d.username); }).catch(() => {});
  }, []);

  const load = async (spin = true) => {
    if (spin) setLoading(true);
    try {
      const [sRes, aRes] = await Promise.all([
        fetch('/api/security/summary'),
        fetch('/api/security/alerts'),
      ]);
      if (sRes.ok) setSummary(await sRes.json());
      if (aRes.ok) setAlerts(await aRes.json());
    } finally {
      if (spin) setLoading(false);
    }
  };

  useEffect(() => { load(); const t = setInterval(() => load(false), 30000); return () => clearInterval(t); }, []);

  const firstName = userName.split(' ')[0] || 'there';
  const initial = (userName || 'U')[0].toUpperCase();
  const activeAlerts = alerts.filter(a => a.type !== 'success');

  const quickStats = [
    { label: 'Vault entries', value: summary?.vault_entries ?? 0, sub: 'credentials', icon: Database, color: 'text-purple-400', bg: 'bg-purple-500/10', path: '/vault' },
    { label: '2FA accounts', value: summary?.authenticator_accounts ?? 0, sub: 'authenticators', icon: ShieldCheck, color: 'text-green-400', bg: 'bg-green-500/10', path: '/authenticator' },
    { label: 'Monitors', value: summary?.monitors ?? 0, sub: `${summary?.down_monitors ?? 0} down`, icon: ServerCrash, color: 'text-cyan-400', bg: 'bg-cyan-500/10', path: '/dashboard' },
    { label: 'Security score', value: summary?.score ?? 0, sub: 'overall', icon: Zap, color: 'text-amber-400', bg: 'bg-amber-500/10', path: '/dashboard' },
  ];

  const quickActions = [
    { label: 'Add password', desc: 'New vault entry', icon: Plus, color: 'from-violet-500 to-purple-700', path: '/vault' },
    { label: 'Add 2FA', desc: 'Scan a QR code', icon: ShieldCheck, color: 'from-emerald-500 to-green-700', path: '/authenticator' },
    { label: 'New note', desc: 'Write & remind', icon: StickyNote, color: 'from-amber-500 to-orange-600', path: '/notes' },
    { label: 'Daily check-in', desc: 'Mark your day', icon: CalendarDays, color: 'from-cyan-500 to-blue-600', path: '/daily' },
  ];

  return (
    <div className="min-h-screen bg-background pb-32 md:pb-8 md:ml-64 text-foreground animate-[fadeIn_0.4s_ease-out]">
      {/* Header */}
      <div className="px-5 pt-12 md:pt-8 pb-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6D4AFF] to-[#22D3EE] text-lg font-black text-white shadow-lg shadow-primary/25">
            {initial}
          </div>
          <div>
            <p className="text-[11px] font-medium text-muted-foreground tracking-wide">{todayLabel()}</p>
            <h1 className="text-xl font-black tracking-tight">{userName ? `Good ${greeting().split(' ')[1]}, ${firstName}` : 'Dashboard'}</h1>
          </div>
        </div>
        <button onClick={() => load()} className="flex h-9 w-9 items-center justify-center rounded-xl bg-card border border-border text-muted-foreground hover:text-foreground transition-all" title="Refresh">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      <div className="px-4 md:px-6 py-4 md:grid md:grid-cols-2 md:gap-6 md:items-start">

        {/* ── Left column ── */}
        <div className="space-y-4">
          {/* Quick stats */}
          <div className="grid grid-cols-2 gap-3">
            {quickStats.map((s, i) => (
              <button key={s.label} onClick={() => navigate(s.path)}
                className="flex items-center gap-3 rounded-[18px] bg-card border border-border p-4 text-left transition-all active:scale-[0.98] hover:border-primary/25 hover:shadow-sm animate-[slideUp_0.35s_ease-out]"
                style={{ animationDelay: `${i * 0.05}s` }}>
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${s.bg}`}>
                  <s.icon size={18} className={s.color} />
                </div>
                <div className="min-w-0">
                  <div className="text-2xl font-black text-foreground leading-none tabular-nums">{s.value}</div>
                  <div className="text-xs text-muted-foreground mt-0.5 font-medium truncate">{s.label}</div>
                  <div className="text-[10px] text-muted-foreground/60">{s.sub}</div>
                </div>
              </button>
            ))}
          </div>

          {/* Quick actions */}
          <div className="rounded-[20px] bg-card border border-border p-4">
            <div className="flex items-center gap-2 px-1 mb-3">
              <Zap size={13} className="text-primary" />
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Quick actions</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {quickActions.map((a) => {
                const Icon = a.icon;
                return (
                  <button
                    key={a.label}
                    onClick={() => navigate(a.path)}
                    className="group flex items-center gap-3 rounded-2xl border border-border bg-secondary/40 p-3 text-left transition-all hover:border-primary/25 active:scale-[0.98]"
                  >
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${a.color} text-white shadow-md transition-transform group-hover:scale-105`}>
                      <Icon size={17} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">{a.label}</span>
                      <span className="block truncate text-[10px] text-muted-foreground">{a.desc}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* ── Right column ── */}
        <div className="space-y-4 mt-4 md:mt-0">
          {/* Security score — ring gauge */}
          {summary && (
            <div className="flex items-center gap-5 rounded-[20px] bg-card border border-border p-5 animate-[slideUp_0.35s_ease-out]">
              <div className="relative h-24 w-24 shrink-0">
                <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                  <circle cx="60" cy="60" r="50" fill="none" strokeWidth="11" className="stroke-secondary" />
                  <circle
                    cx="60" cy="60" r="50" fill="none" strokeWidth="11" strokeLinecap="round"
                    stroke="url(#scoreGradient)"
                    strokeDasharray={`${2 * Math.PI * 50}`}
                    strokeDashoffset={`${2 * Math.PI * 50 * (1 - Math.max(0, Math.min(100, summary.score)) / 100)}`}
                    className="transition-all duration-700"
                  />
                  <defs>
                    <linearGradient id="scoreGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#6d4aff" />
                      <stop offset="100%" stopColor="#22d3ee" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="text-2xl font-black tabular-nums leading-none">{summary.score}</div>
                  <div className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">Score</div>
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">{summary.label}</div>
                <h2 className="mt-1 text-lg font-black leading-tight">Your security posture</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {summary.weak_passwords > 0
                    ? `${summary.weak_passwords} weak password${summary.weak_passwords === 1 ? '' : 's'} · ${summary.missing_2fa} account${summary.missing_2fa === 1 ? '' : 's'} missing 2FA`
                    : 'No critical issues found in the latest scan.'}
                </p>
              </div>
            </div>
          )}

          {/* Empty state — brand new workspace */}
          {summary && summary.vault_entries === 0 && summary.authenticator_accounts === 0 && (
            <div className="rounded-[20px] border border-dashed border-border bg-card/50 p-6 text-center animate-[fadeIn_0.4s_ease-out]">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <ShieldCheck size={22} />
              </div>
              <h3 className="mt-3 text-base font-black">Welcome to UptimeWatch</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                Add your first credential to the vault or an authenticator account to start building your security score.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  onClick={() => navigate('/vault')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition-colors hover:opacity-95"
                >
                  <Database size={14} /> Add to vault
                </button>
                <button
                  onClick={() => navigate('/authenticator')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
                >
                  <ShieldCheck size={14} /> Set up 2FA
                </button>
              </div>
            </div>
          )}

          {/* Alerts — card format */}
          {activeAlerts.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 px-1">
                <AlertTriangle size={13} className="text-amber-500" />
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Alerts</span>
              </div>
              {activeAlerts.map((alert, i) => (
                <div key={i} className={`rounded-[18px] border p-4 ${alert.type === 'danger' ? 'bg-red-500/10 border-red-500/20' : 'bg-amber-500/10 border-amber-500/20'}`}>
                  <div className="text-sm font-semibold text-foreground">{alert.title}</div>
                  <div className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{alert.detail}</div>
                </div>
              ))}
            </div>
          )}

          {/* Security highlights — card format */}
          {summary && (summary.weak_passwords > 0 || summary.missing_2fa > 0) && (
            <div className="rounded-[20px] bg-card border border-border overflow-hidden">
              <div className="px-4 py-3.5 border-b border-border flex items-center gap-2">
                <Key size={14} className="text-primary" />
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Security tips</span>
              </div>
              <div className="divide-y divide-border/60">
                {summary.weak_passwords > 0 && (
                  <button onClick={() => navigate('/vault')} className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-secondary/40 transition-colors">
                    <div>
                      <div className="text-sm font-semibold text-foreground">Weak passwords</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{summary.weak_passwords} password{summary.weak_passwords > 1 ? 's' : ''} need updating</div>
                    </div>
                    <ChevronRight size={15} className="text-muted-foreground shrink-0" />
                  </button>
                )}
                {summary.missing_2fa > 0 && (
                  <button onClick={() => navigate('/authenticator')} className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-secondary/40 transition-colors">
                    <div>
                      <div className="text-sm font-semibold text-foreground">Enable 2FA</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{summary.missing_2fa} account{summary.missing_2fa > 1 ? 's' : ''} without authenticator</div>
                    </div>
                    <ChevronRight size={15} className="text-muted-foreground shrink-0" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Score breakdown card */}
          {summary && (
            <div className="rounded-[20px] bg-card border border-border p-5">
              <div className="flex items-center gap-2 mb-4">
                <Activity size={14} className="text-primary" />
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Security overview</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Vault entries', value: summary.vault_entries, color: 'text-purple-400', bg: 'bg-purple-500/10' },
                  { label: 'Weak passwords', value: summary.weak_passwords, color: summary.weak_passwords > 0 ? 'text-red-400' : 'text-green-400', bg: summary.weak_passwords > 0 ? 'bg-red-500/10' : 'bg-green-500/10' },
                  { label: '2FA accounts', value: summary.authenticator_accounts, color: 'text-green-400', bg: 'bg-green-500/10' },
                  { label: 'Missing 2FA', value: summary.missing_2fa, color: summary.missing_2fa > 0 ? 'text-amber-400' : 'text-green-400', bg: summary.missing_2fa > 0 ? 'bg-amber-500/10' : 'bg-green-500/10' },
                ].map(item => (
                  <div key={item.label} className={`rounded-xl ${item.bg} p-3`}>
                    <div className={`text-xl font-black tabular-nums ${item.color}`}>{item.value}</div>
                    <div className="text-[10px] text-muted-foreground font-medium mt-0.5">{item.label}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

      </div>

      <BottomNav />
    </div>
  );
}
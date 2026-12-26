import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  ChevronRight,
  Database,
  FolderOpen,
  Globe,
  KeyRound,
  RefreshCw,
  ServerCrash,
  Settings as SettingsIcon,
  ShieldCheck,
  ShieldPlus,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import BottomNav from '../components/BottomNav';
import { fetchMe } from '../lib/me';

type Summary = {
  score: number;
  label: string;
  monitors: number;
  down_monitors: number;
  vault_entries: number;
  weak_passwords: number;
  missing_2fa: number;
  authenticator_accounts: number;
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

function clampPct(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [userName, setUserName] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetchMe().then((d) => { if (alive && d?.username) setUserName(d.username); });
    return () => { alive = false; };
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

  useEffect(() => {
    load();
    const t = setInterval(() => load(false), 30000);
    return () => clearInterval(t);
  }, []);

  const firstName = userName.split(' ')[0] || 'there';
  const initial = (userName || 'U')[0].toUpperCase();
  const activeAlerts = alerts.filter((a) => a.type !== 'success');
  const score = summary?.score ?? 0;
  const ringCirc = 2 * Math.PI * 52;

  const quickStats = [
    { label: 'Vault entries', value: summary?.vault_entries ?? 0, sub: 'credentials saved', icon: Database, tone: 'text-indigo-500', tile: 'bg-indigo-500/15', path: '/vault' },
    { label: '2FA accounts', value: summary?.authenticator_accounts ?? 0, sub: 'authenticators', icon: ShieldCheck, tone: 'text-emerald-500', tile: 'bg-emerald-500/15', path: '/authenticator' },
    { label: 'Monitors', value: summary?.monitors ?? 0, sub: `${summary?.down_monitors ?? 0} down right now`, icon: ServerCrash, tone: 'text-orange-500', tile: 'bg-orange-500/15', path: '/dashboard' },
    { label: 'Weak passwords', value: summary?.weak_passwords ?? 0, sub: summary?.weak_passwords ? 'need attention' : 'all look strong', icon: KeyRound, tone: summary?.weak_passwords ? 'text-rose-500' : 'text-emerald-500', tile: summary?.weak_passwords ? 'bg-rose-500/15' : 'bg-emerald-500/15', path: '/vault' },
  ];

  const quickActions = [
    { label: 'Add password', desc: 'New vault entry', icon: KeyRound, color: 'from-[#ef4444] to-[#f97316]', path: '/vault' },
    { label: 'Add 2FA', desc: 'Scan a QR code', icon: ShieldPlus, color: 'from-[#6366f1] to-[#8b5cf6]', path: '/authenticator' },
    { label: 'Storage', desc: 'Your bucket files', icon: FolderOpen, color: 'from-[#0ea5e9] to-[#6366f1]', path: '/storage' },
    { label: 'Websites', desc: 'Published sites', icon: Globe, color: 'from-[#8b5cf6] to-[#ec4899]', path: '/websites' },
  ];

  const vaultHealth = summary && summary.vault_entries > 0
    ? clampPct((1 - summary.weak_passwords / summary.vault_entries) * 100)
    : 100;
  const twoFaCoverage = summary && (summary.authenticator_accounts + summary.missing_2fa) > 0
    ? clampPct((summary.authenticator_accounts / (summary.authenticator_accounts + summary.missing_2fa)) * 100)
    : 100;
  const monitorUptime = summary && summary.monitors > 0
    ? clampPct(((summary.monitors - summary.down_monitors) / summary.monitors) * 100)
    : 100;

  const healthBars = [
    { label: 'Vault health', value: vaultHealth, color: 'from-[#ef4444] to-[#f97316]' },
    { label: '2FA coverage', value: twoFaCoverage, color: 'from-[#6366f1] to-[#8b5cf6]' },
    { label: 'Monitors online', value: monitorUptime, color: 'from-[#8b5cf6] to-[#ec4899]' },
  ];

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-background pb-[calc(7.5rem+env(safe-area-inset-bottom))] text-foreground lg:ml-72 lg:pb-12">
      {/* ambient glow */}
      <div className="pointer-events-none absolute inset-0">
        <div className="aurora-shift absolute -left-24 -top-24 h-80 w-80 rounded-full bg-primary/10 blur-[120px]" />
        <div className="aurora-shift absolute right-0 top-1/4 h-80 w-80 rounded-full bg-indigo-500/10 blur-[130px]" style={{ animationDelay: '4s' }} />
        <div className="aurora-shift absolute -bottom-32 left-1/3 h-80 w-80 rounded-full bg-pink-500/10 blur-[130px]" style={{ animationDelay: '8s' }} />
      </div>

      <div className="relative mx-auto w-full max-w-6xl px-4 pt-7 sm:px-6 sm:pt-9 lg:px-10 lg:pt-10">
        {/* Header */}
        <header className="mb-6 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl gradient-brand text-lg font-black text-white shadow-glow ring-2 ring-primary/25 ring-offset-2 ring-offset-background">
              {initial}
              <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-background bg-success" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{todayLabel()}</p>
              <h1 className="truncate text-xl font-black tracking-tight sm:text-2xl">
                {userName ? `${greeting()}, ${firstName}` : 'Your workspace'}
              </h1>
            </div>
          </div>
          <button
            onClick={() => load()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-border bg-card text-muted-foreground shadow-sm transition-all hover:border-primary/30 hover:text-foreground"
            title="Refresh"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </header>

        {/* Hero bento */}
        <div className="grid gap-4 xl:grid-cols-[1.15fr_1fr]">
          {/* Security score */}
          <section className="relative overflow-hidden rounded-[28px] border border-border bg-card p-5 shadow-[var(--shadow-card)] transition-colors hover:border-primary/20 sm:p-6">
            <span className="pointer-events-none absolute inset-x-8 top-0 gradient-hairline" />
            <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-primary/15 blur-[70px]" />
            <div className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-indigo-500/10 blur-[70px]" />
            <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="relative mx-auto h-36 w-36 shrink-0 sm:mx-0">
                <div className="absolute inset-5 rounded-full bg-primary/25 blur-2xl" aria-hidden />
                <svg viewBox="0 0 120 120" className="relative h-full w-full -rotate-90 [filter:drop-shadow(0_0_10px_rgba(249,115,22,0.45))]">
                  <circle cx="60" cy="60" r="52" fill="none" strokeWidth="9" className="stroke-secondary" />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    strokeWidth="9"
                    strokeLinecap="round"
                    stroke="url(#scoreGradient)"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringCirc * (1 - Math.max(0, Math.min(100, score)) / 100)}
                    className="transition-all duration-700"
                  />
                  <defs>
                    <linearGradient id="scoreGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#ef4444" />
                      <stop offset="52%" stopColor="#f97316" />
                      <stop offset="100%" stopColor="#f59e0b" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="text-gradient-brand animate-gradient-x text-4xl font-black leading-none tabular-nums">{score}</div>
                  <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Score</div>
                </div>
              </div>

              <div className="min-w-0 flex-1 text-center sm:text-left">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-primary">
                  <Sparkles size={11} />
                  {summary?.label || 'Security posture'}
                </div>
                <h2 className="mt-3 text-xl font-black leading-tight sm:text-2xl">Your security at a glance</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {summary && summary.weak_passwords > 0
                    ? `${summary.weak_passwords} weak password${summary.weak_passwords === 1 ? '' : 's'} and ${summary.missing_2fa} account${summary.missing_2fa === 1 ? '' : 's'} missing 2FA need attention.`
                    : 'No critical issues found in the latest scan. Keep your vault and 2FA fresh.'}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
                  <button
                    onClick={() => navigate('/vault')}
                    className="btn-shine inline-flex items-center gap-1.5 rounded-xl gradient-brand px-3.5 py-2 text-xs font-bold text-white shadow-glow transition-all hover:-translate-y-0.5"
                  >
                    Open vault
                    <ArrowUpRight size={13} />
                  </button>
                  <button
                    onClick={() => navigate('/settings')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary px-3.5 py-2 text-xs font-bold text-foreground transition-colors hover:bg-secondary/70"
                  >
                    <SettingsIcon size={13} />
                    Settings
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Stat tiles */}
          <section className="grid grid-cols-2 gap-3">
            {quickStats.map((s) => {
              const Icon = s.icon;
              return (
                <button
                  key={s.label}
                  onClick={() => navigate(s.path)}
                  className="group relative flex flex-col justify-between overflow-hidden rounded-[24px] border border-border bg-card p-4 text-left shadow-[var(--shadow-card)] transition-all hover:-translate-y-1 hover:border-primary/30 hover:shadow-glow"
                >
                  <span className="pointer-events-none absolute inset-x-5 top-0 gradient-hairline opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                  <div className="flex items-center justify-between">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-xl transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-110 ${s.tile} ${s.tone}`}>
                      <Icon size={17} />
                    </span>
                    <ChevronRight size={15} className="text-muted-foreground/60 transition-transform group-hover:translate-x-0.5" />
                  </div>
                  <div className="mt-3">
                    <div className="text-2xl font-black leading-none tabular-nums">{s.value}</div>
                    <div className="mt-1.5 text-xs font-bold text-foreground">{s.label}</div>
                    <div className="mt-0.5 truncate text-[10px] font-medium text-muted-foreground">{s.sub}</div>
                  </div>
                </button>
              );
            })}
          </section>
        </div>

        {/* Quick actions */}
        <section className="mt-4 rounded-[24px] border border-border bg-card p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="mb-3 flex items-center gap-2 px-1">
            <Zap size={13} className="text-primary" />
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Quick actions</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
            {quickActions.map((a) => {
              const Icon = a.icon;
              return (
                <button
                  key={a.label}
                  onClick={() => navigate(a.path)}
                  className="group flex items-center gap-3 rounded-2xl border border-border bg-secondary/40 p-3 text-left transition-all hover:border-primary/25 hover:bg-secondary/70 active:scale-[0.98]"
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${a.color} text-white shadow-sm transition-transform group-hover:scale-105`}>
                    <Icon size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-bold text-foreground">{a.label}</span>
                    <span className="block truncate text-[10px] font-medium text-muted-foreground">{a.desc}</span>
                  </span>
                  <ArrowUpRight size={14} className="ml-auto shrink-0 text-muted-foreground opacity-0 transition-all duration-300 group-hover:translate-x-0.5 group-hover:opacity-100" />
                </button>
              );
            })}
          </div>
        </section>

        {/* Lower grid */}
        <div className="mt-4 grid gap-4 xl:grid-cols-2">
          {/* Security overview */}
          {summary && (
            <section className="rounded-[24px] border border-border bg-card p-5 shadow-[var(--shadow-card)]">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={14} className="text-primary" />
                  <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Security overview</span>
                </div>
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                  Live
                </span>
              </div>
              <div className="space-y-4">
                {healthBars.map((bar) => (
                  <div key={bar.label}>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground">{bar.label}</span>
                      <span className="font-bold tabular-nums text-muted-foreground">{bar.value}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-secondary">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${bar.color} transition-all duration-700`}
                        style={{ width: `${bar.value}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Alerts / tips / onboarding */}
          <div className="space-y-4">
            {summary && summary.vault_entries === 0 && summary.authenticator_accounts === 0 && (
              <section className="relative overflow-hidden rounded-[24px] border border-dashed border-primary/30 bg-card p-5 text-center shadow-[var(--shadow-card)]">
                <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-primary/15 blur-3xl" />
                <div className="relative">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl gradient-brand text-white shadow-glow">
                    <ShieldCheck size={22} />
                  </div>
                  <h3 className="mt-3 text-base font-black">Welcome to OpenTrack</h3>
                  <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
                    Add your first credential to the vault or pair an authenticator to start building your security score.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button
                      onClick={() => navigate('/vault')}
                      className="inline-flex items-center gap-1.5 rounded-xl gradient-brand px-4 py-2 text-xs font-bold text-white shadow-glow"
                    >
                      <Database size={14} /> Add to vault
                    </button>
                    <button
                      onClick={() => navigate('/authenticator')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary px-4 py-2 text-xs font-bold text-foreground"
                    >
                      <ShieldCheck size={14} /> Set up 2FA
                    </button>
                  </div>
                </div>
              </section>
            )}

            {activeAlerts.length > 0 && (
              <section className="rounded-[24px] border border-border bg-card p-5 shadow-[var(--shadow-card)]">
                <div className="mb-3 flex items-center gap-2">
                  <AlertTriangle size={14} className="text-amber-500" />
                  <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Alerts</span>
                  <span className="ml-auto rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                    {activeAlerts.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {activeAlerts.map((alert, i) => (
                    <div
                      key={i}
                      className={`flex items-start gap-3 rounded-2xl border p-3.5 ${
                        alert.type === 'danger'
                          ? 'border-rose-500/20 bg-rose-500/10'
                          : 'border-amber-500/20 bg-amber-500/10'
                      }`}
                    >
                      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                        alert.type === 'danger' ? 'bg-rose-500/15 text-rose-500' : 'bg-amber-500/15 text-amber-500'
                      }`}>
                        <Bell size={15} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-foreground">{alert.title}</div>
                        <div className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{alert.detail}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {summary && (summary.weak_passwords > 0 || summary.missing_2fa > 0) && (
              <section className="overflow-hidden rounded-[24px] border border-border bg-card shadow-[var(--shadow-card)]">
                <div className="flex items-center gap-2 border-b border-border px-5 py-3.5">
                  <KeyRound size={14} className="text-primary" />
                  <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Security tips</span>
                </div>
                <div className="divide-y divide-border/70">
                  {summary.weak_passwords > 0 && (
                    <button onClick={() => navigate('/vault')} className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-secondary/40">
                      <div>
                        <div className="text-sm font-bold text-foreground">Strengthen weak passwords</div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {summary.weak_passwords} password{summary.weak_passwords > 1 ? 's' : ''} can be improved
                        </div>
                      </div>
                      <ChevronRight size={15} className="shrink-0 text-muted-foreground" />
                    </button>
                  )}
                  {summary.missing_2fa > 0 && (
                    <button onClick={() => navigate('/authenticator')} className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-secondary/40">
                      <div>
                        <div className="text-sm font-bold text-foreground">Enable 2FA</div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {summary.missing_2fa} account{summary.missing_2fa > 1 ? 's' : ''} still need an authenticator
                        </div>
                      </div>
                      <ChevronRight size={15} className="shrink-0 text-muted-foreground" />
                    </button>
                  )}
                </div>
              </section>
            )}

            {summary && summary.vault_entries > 0 && activeAlerts.length === 0 && (
              <section className="flex items-center gap-3 rounded-[24px] border border-emerald-500/20 bg-emerald-500/10 p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
                  <ShieldCheck size={18} />
                </span>
                <div>
                  <div className="text-sm font-bold text-foreground">All clear</div>
                  <div className="text-xs text-muted-foreground">No active alerts in your workspace right now.</div>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      <BottomNav />
    </div>
  );
}

import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Key,
  Lock,
  Monitor,
  RefreshCw,
  Shield,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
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

type MonitorRow = {
  id: number;
  name: string;
  url: string;
  status: string;
  last_checked?: string;
  response_time?: number;
};

type AlertItem = {
  type: string;
  title: string;
  detail: string;
};

export default function Dashboard() {
  const navigate = useNavigate();
  const [userName, setUserName] = useState('User');
  const firstName = userName.split(' ')[0];

  const [summary, setSummary] = useState<Summary | null>(null);
  const [monitors, setMonitors] = useState<MonitorRow[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  useEffect(() => {
    fetch('/api/me').then(r => r.ok && r.json()).then(d => { if (d?.username) setUserName(d.username); }).catch(() => {});
  }, []);

  const load = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const [summaryRes, monitorsRes, alertsRes] = await Promise.all([
        fetch('/api/security/summary'),
        fetch('/api/monitors'),
        fetch('/api/security/alerts'),
      ]);
      if (summaryRes.ok) setSummary(await summaryRes.json());
      if (monitorsRes.ok) setMonitors(await monitorsRes.json());
      if (alertsRes.ok) setAlerts(await alertsRes.json());
      setLastUpdated(new Date());
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const interval = setInterval(() => load(false), 30000);
    return () => clearInterval(interval);
  }, []);

  const upCount = monitors.filter((m) => m.status === 'up').length;
  const downCount = monitors.filter((m) => m.status === 'down').length;
  const unknownCount = monitors.length - upCount - downCount;
  const allUp = monitors.length > 0 && downCount === 0;

  const scoreColor =
    (summary?.score ?? 0) >= 85
      ? 'text-success'
      : (summary?.score ?? 0) >= 65
      ? 'text-warning'
      : 'text-destructive';

  const alertColor = (type: string) => {
    if (type === 'danger') return 'border-destructive/30 bg-destructive/10 text-destructive';
    if (type === 'warning') return 'border-warning/30 bg-warning/10 text-warning';
    return 'border-success/30 bg-success/10 text-success';
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-background pb-[calc(9rem+env(safe-area-inset-bottom))] text-foreground">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-fuchsia-500/20 blur-3xl" />
        <div className="absolute right-[-6rem] top-28 h-72 w-72 rounded-full bg-cyan-400/15 blur-3xl" />
      </div>

      <div className="relative z-10 space-y-5 p-4 sm:p-6">

        {/* Header */}
        <section className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted">Welcome back,</p>
            <h1 className="text-2xl font-semibold">{firstName}</h1>
          </div>
          <button
            onClick={() => load()}
            className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-card-surface2 transition-transform active:scale-95"
            title="Refresh"
          >
            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
          </button>
        </section>

        {/* Overall status hero */}
        <section className="relative overflow-hidden rounded-[24px] border border-white/10 bg-card/80 p-5 shadow-[0_20px_50px_rgba(0,0,0,0.28)] backdrop-blur-xl">
          <div className={`absolute inset-0 ${allUp ? 'bg-[linear-gradient(135deg,rgba(52,211,153,0.12),rgba(6,182,212,0.08))]' : 'bg-[linear-gradient(135deg,rgba(239,68,68,0.12),rgba(245,158,11,0.08))]'}`} />
          <div className="relative flex items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                {allUp ? (
                  <CheckCircle2 size={22} className="text-success" />
                ) : downCount > 0 ? (
                  <XCircle size={22} className="text-destructive" />
                ) : (
                  <Clock size={22} className="text-muted" />
                )}
                <span className={`text-lg font-semibold ${allUp ? 'text-success' : downCount > 0 ? 'text-destructive' : 'text-muted'}`}>
                  {monitors.length === 0
                    ? 'No monitors yet'
                    : allUp
                    ? 'All systems operational'
                    : `${downCount} monitor${downCount > 1 ? 's' : ''} down`}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted">
                {lastUpdated ? `Last checked ${lastUpdated.toLocaleTimeString()}` : 'Loading...'}
              </p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold">
                {upCount}<span className="text-lg text-muted">/{monitors.length}</span>
              </div>
              <p className="text-xs text-muted uppercase tracking-wider">Up</p>
            </div>
          </div>

          {monitors.length > 0 && (
            <div className="relative mt-4 flex gap-2">
              <div className="flex-1 overflow-hidden rounded-full bg-white/10 h-2">
                <div
                  className="h-full rounded-full bg-success transition-all duration-700"
                  style={{ width: `${monitors.length ? (upCount / monitors.length) * 100 : 0}%` }}
                />
              </div>
            </div>
          )}
        </section>

        {/* Stat cards */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <button
            onClick={() => navigate('/monitors')}
            className="rounded-[18px] border border-white/10 bg-card/75 p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 active:scale-95"
          >
            <Monitor size={20} className="text-primary mb-2" />
            <div className="text-2xl font-semibold">{monitors.length}</div>
            <div className="text-xs text-muted mt-1">Monitors</div>
          </button>

          <button
            onClick={() => navigate('/monitors')}
            className="rounded-[18px] border border-white/10 bg-card/75 p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 active:scale-95"
          >
            {downCount > 0 ? (
              <AlertTriangle size={20} className="text-destructive mb-2" />
            ) : (
              <Activity size={20} className="text-success mb-2" />
            )}
            <div className={`text-2xl font-semibold ${downCount > 0 ? 'text-destructive' : 'text-success'}`}>
              {downCount}
            </div>
            <div className="text-xs text-muted mt-1">Down</div>
          </button>

          <button
            onClick={() => navigate('/vault')}
            className="rounded-[18px] border border-white/10 bg-card/75 p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 active:scale-95"
          >
            <Lock size={20} className="text-cyan-400 mb-2" />
            <div className="text-2xl font-semibold">{summary?.vault_entries ?? '—'}</div>
            <div className="text-xs text-muted mt-1">Vault items</div>
          </button>

          <button
            onClick={() => navigate('/authenticator')}
            className="rounded-[18px] border border-white/10 bg-card/75 p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 active:scale-95"
          >
            <Key size={20} className="text-amber-400 mb-2" />
            <div className="text-2xl font-semibold">{summary?.authenticator_accounts ?? '—'}</div>
            <div className="text-xs text-muted mt-1">2FA accounts</div>
          </button>
        </section>

        {/* Security score */}
        {summary && (
          <section className="rounded-[24px] border border-white/10 bg-card/75 p-5 shadow-[0_18px_40px_rgba(0,0,0,0.18)]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {summary.score >= 65 ? (
                  <Shield size={20} className="text-primary" />
                ) : (
                  <ShieldAlert size={20} className="text-destructive" />
                )}
                <h2 className="font-semibold">Security Score</h2>
              </div>
              <span className={`text-3xl font-bold ${scoreColor}`}>{summary.score}<span className="text-base text-muted font-normal">/100</span></span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-700 ${summary.score >= 85 ? 'bg-success' : summary.score >= 65 ? 'bg-warning' : 'bg-destructive'}`}
                style={{ width: `${summary.score}%` }}
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: 'Weak passwords', value: summary.weak_passwords, bad: summary.weak_passwords > 0 },
                { label: 'Old passwords', value: summary.old_passwords, bad: summary.old_passwords > 0 },
                { label: 'Duplicates', value: summary.duplicate_passwords, bad: summary.duplicate_passwords > 0 },
                { label: 'Missing 2FA', value: summary.missing_2fa, bad: summary.missing_2fa > 0 },
              ].map(({ label, value, bad }) => (
                <div key={label} className={`rounded-[12px] border px-3 py-2 text-center ${bad ? 'border-destructive/20 bg-destructive/8' : 'border-white/8 bg-white/5'}`}>
                  <div className={`text-xl font-semibold ${bad ? 'text-destructive' : 'text-success'}`}>{value}</div>
                  <div className="text-[11px] text-muted mt-0.5">{label}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Alerts */}
        {alerts.length > 0 && (
          <section className="rounded-[24px] border border-white/10 bg-card/75 p-5 shadow-[0_18px_40px_rgba(0,0,0,0.18)]">
            <div className="flex items-center gap-2 mb-4">
              <Sparkles size={16} className="text-cyan-300" />
              <h2 className="font-semibold text-sm uppercase tracking-wider text-muted">Security Alerts</h2>
            </div>
            <div className="space-y-2">
              {alerts.map((alert, i) => (
                <div key={i} className={`rounded-[14px] border px-4 py-3 ${alertColor(alert.type)}`}>
                  <div className="font-medium text-sm">{alert.title}</div>
                  <div className="text-xs mt-0.5 opacity-80">{alert.detail}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Recent monitors */}
        {monitors.length > 0 && (
          <section className="rounded-[24px] border border-white/10 bg-card/75 p-5 shadow-[0_18px_40px_rgba(0,0,0,0.18)]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold">Recent Monitors</h2>
              <button
                onClick={() => navigate('/monitors')}
                className="text-sm text-primary hover:underline"
              >
                View all
              </button>
            </div>
            <div className="space-y-2">
              {monitors.slice(0, 5).map((m) => (
                <div key={m.id} className="flex items-center gap-3 rounded-[14px] border border-white/8 bg-white/5 px-4 py-3">
                  <div className={`h-2.5 w-2.5 rounded-full flex-shrink-0 ${m.status === 'up' ? 'bg-success shadow-[0_0_8px_rgba(52,211,153,0.6)]' : m.status === 'down' ? 'bg-destructive shadow-[0_0_8px_rgba(239,68,68,0.6)]' : 'bg-muted'} ${m.status === 'up' ? 'animate-pulse' : ''}`} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-sm">{m.name || m.url}</div>
                    <div className="truncate text-xs text-muted">{m.url}</div>
                  </div>
                  {m.response_time != null && (
                    <span className="text-xs text-muted flex-shrink-0">{m.response_time}ms</span>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Empty state */}
        {!loading && monitors.length === 0 && (
          <section className="rounded-[24px] border border-white/10 bg-card/75 p-8 text-center shadow-[0_18px_40px_rgba(0,0,0,0.18)]">
            <Monitor size={40} className="text-muted mx-auto mb-3" />
            <h2 className="font-semibold text-lg mb-1">No monitors yet</h2>
            <p className="text-sm text-muted mb-4">Add your first URL or service to start monitoring uptime.</p>
            <button
              onClick={() => navigate('/monitors')}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity"
            >
              <Monitor size={16} />
              Add monitor
            </button>
          </section>
        )}

        {loading && (
          <div className="rounded-[18px] border border-white/10 bg-card/75 p-6 text-center text-muted text-sm">
            Loading dashboard...
          </div>
        )}

      </div>

      <BottomNav />
    </div>
  );
}

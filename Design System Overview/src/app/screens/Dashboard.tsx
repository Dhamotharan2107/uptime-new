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
    <div className="relative min-h-screen overflow-hidden pb-[calc(9rem+env(safe-area-inset-bottom))]" style={{ background: 'linear-gradient(135deg, #FFF5F7 0%, #FDF0FF 50%, #F0F7FF 100%)' }}>
      {/* Cute pastel blobs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-16 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-pink-200/40 blur-3xl" />
        <div className="absolute right-[-4rem] top-32 h-56 w-56 rounded-full bg-purple-200/30 blur-3xl" />
        <div className="absolute bottom-40 left-8 h-48 w-48 rounded-full bg-yellow-200/25 blur-3xl" />
      </div>

      <div className="relative z-10 space-y-5 p-4 sm:p-6">

        {/* Header */}
        <section className="flex items-center justify-between pt-2">
          <div>
            <p className="text-sm font-medium text-gray-400">Welcome back 👋</p>
            <h1 className="text-2xl font-bold text-gray-800">{firstName}</h1>
          </div>
          <button
            onClick={() => load()}
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white shadow-sm border border-pink-100 transition-transform active:scale-95 hover:shadow-md"
            title="Refresh"
          >
            <RefreshCw size={17} className={`text-pink-400 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </section>

        {/* Overall status hero */}
        <section className={`relative overflow-hidden rounded-3xl p-5 shadow-[0_8px_32px_rgba(0,0,0,0.08)] ${
          allUp
            ? 'bg-gradient-to-br from-green-100 to-emerald-50 border border-green-200'
            : downCount > 0
            ? 'bg-gradient-to-br from-red-100 to-pink-50 border border-red-200'
            : 'bg-white border border-pink-100'
        }`}>
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-2xl">
                  {monitors.length === 0 ? '📡' : allUp ? '✅' : downCount > 0 ? '🔴' : '⏳'}
                </span>
                <span className={`text-base font-bold ${allUp ? 'text-green-700' : downCount > 0 ? 'text-red-600' : 'text-gray-500'}`}>
                  {monitors.length === 0
                    ? 'No monitors yet'
                    : allUp
                    ? 'All systems up!'
                    : `${downCount} monitor${downCount > 1 ? 's' : ''} down`}
                </span>
              </div>
              <p className="mt-1 text-sm text-gray-400">
                {lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : 'Loading...'}
              </p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold text-gray-800">
                {upCount}<span className="text-base text-gray-400">/{monitors.length}</span>
              </div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Online</p>
            </div>
          </div>

          {monitors.length > 0 && (
            <div className="relative mt-4">
              <div className="h-2.5 overflow-hidden rounded-full bg-white/60">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${allUp ? 'bg-green-400' : 'bg-red-400'}`}
                  style={{ width: `${monitors.length ? (upCount / monitors.length) * 100 : 0}%` }}
                />
              </div>
            </div>
          )}
        </section>

        {/* Stat cards */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Monitors', value: monitors.length, emoji: '📡', bg: 'bg-blue-50', border: 'border-blue-100', text: 'text-blue-600', onClick: () => navigate('/monitors') },
            { label: 'Down', value: downCount, emoji: downCount > 0 ? '🔴' : '✅', bg: downCount > 0 ? 'bg-red-50' : 'bg-green-50', border: downCount > 0 ? 'border-red-100' : 'border-green-100', text: downCount > 0 ? 'text-red-500' : 'text-green-500', onClick: () => navigate('/monitors') },
            { label: 'Vault', value: summary?.vault_entries ?? '—', emoji: '🔐', bg: 'bg-purple-50', border: 'border-purple-100', text: 'text-purple-600', onClick: () => navigate('/vault') },
            { label: '2FA', value: summary?.authenticator_accounts ?? '—', emoji: '🔑', bg: 'bg-yellow-50', border: 'border-yellow-100', text: 'text-yellow-600', onClick: () => navigate('/authenticator') },
          ].map(({ label, value, emoji, bg, border, text, onClick }) => (
            <button
              key={label}
              onClick={onClick}
              className={`rounded-2xl border ${bg} ${border} p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md active:scale-95`}
            >
              <div className="text-2xl mb-2">{emoji}</div>
              <div className={`text-2xl font-bold ${text}`}>{value}</div>
              <div className="text-xs font-medium text-gray-400 mt-0.5">{label}</div>
            </button>
          ))}
        </section>

        {/* Security score */}
        {summary && (
          <section className="rounded-3xl bg-white border border-pink-100 p-5 shadow-[0_4px_20px_rgba(244,114,182,0.1)]">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">{summary.score >= 65 ? '🛡️' : '⚠️'}</span>
                <h2 className="font-bold text-gray-700">Security Score</h2>
              </div>
              <span className={`text-3xl font-bold ${scoreColor}`}>
                {summary.score}<span className="text-sm font-normal text-gray-400">/100</span>
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-gray-100">
              <div
                className={`h-full rounded-full transition-all duration-700 ${summary.score >= 85 ? 'bg-gradient-to-r from-green-400 to-emerald-400' : summary.score >= 65 ? 'bg-gradient-to-r from-yellow-400 to-amber-400' : 'bg-gradient-to-r from-red-400 to-pink-400'}`}
                style={{ width: `${summary.score}%` }}
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: 'Weak PWs', value: summary.weak_passwords, bad: summary.weak_passwords > 0 },
                { label: 'Old PWs', value: summary.old_passwords, bad: summary.old_passwords > 0 },
                { label: 'Duplicates', value: summary.duplicate_passwords, bad: summary.duplicate_passwords > 0 },
                { label: 'No 2FA', value: summary.missing_2fa, bad: summary.missing_2fa > 0 },
              ].map(({ label, value, bad }) => (
                <div key={label} className={`rounded-2xl px-3 py-2 text-center border ${bad ? 'bg-red-50 border-red-100' : 'bg-green-50 border-green-100'}`}>
                  <div className={`text-xl font-bold ${bad ? 'text-red-500' : 'text-green-500'}`}>{value}</div>
                  <div className="text-[11px] font-medium text-gray-400 mt-0.5">{label}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Alerts */}
        {alerts.length > 0 && (
          <section className="rounded-3xl bg-white border border-pink-100 p-5 shadow-[0_4px_20px_rgba(244,114,182,0.1)]">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles size={15} className="text-pink-400" />
              <h2 className="font-bold text-sm text-gray-600 uppercase tracking-wider">Security Alerts</h2>
            </div>
            <div className="space-y-2">
              {alerts.map((alert, i) => (
                <div key={i} className={`rounded-2xl border px-4 py-3 ${alertColor(alert.type)}`}>
                  <div className="font-semibold text-sm">{alert.title}</div>
                  <div className="text-xs mt-0.5 opacity-80">{alert.detail}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Recent monitors */}
        {monitors.length > 0 && (
          <section className="rounded-3xl bg-white border border-pink-100 p-5 shadow-[0_4px_20px_rgba(244,114,182,0.1)]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-gray-700">Recent Monitors</h2>
              <button
                onClick={() => navigate('/monitors')}
                className="text-sm font-semibold text-pink-500 hover:text-pink-600 transition-colors"
              >
                View all →
              </button>
            </div>
            <div className="space-y-2">
              {monitors.slice(0, 5).map((m) => (
                <div key={m.id} className="flex items-center gap-3 rounded-2xl bg-gray-50 border border-gray-100 px-4 py-3">
                  <div className={`h-2.5 w-2.5 rounded-full flex-shrink-0 ${
                    m.status === 'up' ? 'bg-green-400 shadow-[0_0_6px_rgba(74,222,128,0.7)]' :
                    m.status === 'down' ? 'bg-red-400 shadow-[0_0_6px_rgba(248,113,113,0.7)]' :
                    'bg-gray-300'
                  } ${m.status === 'up' ? 'animate-pulse' : ''}`} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-sm text-gray-700">{m.name || m.url}</div>
                    <div className="truncate text-xs text-gray-400">{m.url}</div>
                  </div>
                  {m.response_time != null && (
                    <span className="text-xs font-medium text-gray-400 flex-shrink-0 bg-white rounded-full px-2 py-0.5 border border-gray-100">{m.response_time}ms</span>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Empty state */}
        {!loading && monitors.length === 0 && (
          <section className="rounded-3xl bg-white border border-pink-100 p-8 text-center shadow-[0_4px_20px_rgba(244,114,182,0.1)]">
            <div className="text-5xl mb-3">📡</div>
            <h2 className="font-bold text-gray-700 text-lg mb-1">No monitors yet</h2>
            <p className="text-sm text-gray-400 mb-4">Add your first URL or service to start monitoring uptime.</p>
            <button
              onClick={() => navigate('/monitors')}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-pink-400 to-purple-400 px-5 py-2.5 text-sm font-semibold text-white shadow-md hover:shadow-lg transition-all active:scale-95"
            >
              <Monitor size={15} />
              Add monitor
            </button>
          </section>
        )}

        {loading && (
          <div className="rounded-3xl bg-white border border-pink-100 p-6 text-center shadow-sm">
            <div className="animate-pulse text-2xl">✨</div>
            <p className="mt-2 text-sm text-gray-400">Loading dashboard...</p>
          </div>
        )}

      </div>

      <BottomNav />
    </div>
  );
}

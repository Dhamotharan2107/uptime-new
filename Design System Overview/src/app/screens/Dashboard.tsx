import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Globe,
  Key,
  Lock,
  Monitor,
  RefreshCw,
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

  const alertColor = (type: string) => {
    if (type === 'danger') return 'border-destructive/30 bg-destructive/10 text-destructive';
    if (type === 'warning') return 'border-warning/30 bg-warning/10 text-warning';
    return 'border-success/30 bg-success/10 text-success';
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-background pb-[calc(10rem+env(safe-area-inset-bottom))] text-foreground">
      {/* Cartoon Background Elements */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-10 left-10 h-32 w-32 rounded-[40px] bg-pink-300/20 rotate-12 blur-xl animate-pulse" />
        <div className="absolute right-10 top-1/4 h-24 w-24 rounded-full bg-yellow-200/30 blur-lg" />
        <div className="absolute bottom-1/4 left-[-2rem] h-40 w-40 rounded-full bg-blue-200/20 blur-2xl" />
      </div>

      <div className="relative z-10 space-y-6 p-6">
        {/* Header Section */}
        <header className="flex items-center justify-between pt-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-primary ring-2 ring-primary/20">
              <Sparkles size={12} className="animate-spin" style={{ animationDuration: '3s' }} />
              Super System!
            </div>
            <h1 className="text-3xl font-black tracking-tight text-foreground">
              Hi, {firstName}! 👋
            </h1>
          </div>
          <button
            onClick={() => load()}
            className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white border-4 border-primary/20 shadow-[0_6px_0_rgba(139,92,246,0.1)] transition-all active:translate-y-1 active:shadow-none hover:rotate-12"
          >
            <RefreshCw size={24} className={`text-primary ${loading ? 'animate-spin' : ''}`} />
          </button>
        </header>

        {/* Hero Status Card */}
        <section className={`relative overflow-hidden rounded-[40px] border-4 p-6 shadow-[0_12px_0_rgba(0,0,0,0.05)] transition-all hover:translate-y-1 hover:shadow-[0_6px_0_rgba(0,0,0,0.05)] ${
          allUp
            ? 'bg-success/10 border-success/30'
            : downCount > 0
            ? 'bg-destructive/10 border-destructive/30'
            : 'bg-card border-primary/20'
        }`}>
          <div className="relative z-10 flex items-center justify-between gap-6">
            <div className="space-y-1">
              <div className="flex items-center gap-3">
                <div className={`flex h-12 w-12 items-center justify-center rounded-2xl text-2xl shadow-inner ${allUp ? 'bg-success text-white' : 'bg-destructive text-white'}`}>
                  {monitors.length === 0 ? '📡' : allUp ? '✨' : '⚠️'}
                </div>
                <div>
                  <h2 className="text-sm font-black uppercase tracking-wider text-muted-foreground">Status</h2>
                  <p className="text-xl font-black">
                    {monitors.length === 0 ? 'No URLS yet!' : allUp ? 'All Good! ✨' : `${downCount} Down! 😱`}
                  </p>
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-4xl font-black tracking-tighter text-foreground">
                {upCount}<span className="text-lg text-muted-foreground">/{monitors.length}</span>
              </div>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Online</p>
            </div>
          </div>
          
          {monitors.length > 0 && (
            <div className="mt-6 h-4 w-full rounded-full border-2 border-black/5 bg-black/5 p-1">
              <div
                className={`h-full rounded-full transition-all duration-1000 ${allUp ? 'bg-success' : 'bg-destructive'}`}
                style={{ width: `${(upCount / monitors.length) * 100}%` }}
              />
            </div>
          )}
        </section>

        {/* Playful Stat Grid */}
        <div className="grid grid-cols-2 gap-4">
          <button
            onClick={() => navigate('/monitors')}
            className="group relative flex flex-col gap-4 rounded-[32px] border-4 border-blue-200 bg-blue-50 p-6 text-left shadow-[0_8px_0_#bae6fd] transition-all active:translate-y-1 active:shadow-none"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-400 text-white shadow-inner group-hover:rotate-12 transition-transform">
              <Globe size={24} strokeWidth={3} />
            </div>
            <div>
              <div className="text-3xl font-black text-blue-900">{monitors.length}</div>
              <div className="text-xs font-black uppercase tracking-widest text-blue-500">Monitors</div>
            </div>
          </button>

          <button
            onClick={() => navigate('/vault')}
            className="group relative flex flex-col gap-4 rounded-[32px] border-4 border-purple-200 bg-purple-50 p-6 text-left shadow-[0_8px_0_#ddd6fe] transition-all active:translate-y-1 active:shadow-none"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-400 text-white shadow-inner group-hover:-rotate-12 transition-transform">
              <Lock size={24} strokeWidth={3} />
            </div>
            <div>
              <div className="text-3xl font-black text-purple-900">{summary?.vault_entries ?? 0}</div>
              <div className="text-xs font-black uppercase tracking-widest text-purple-500">Vault</div>
            </div>
          </button>
        </div>

        {/* Security Alerts (Bubbles) */}
        {alerts.length > 0 && (
          <section className="space-y-4">
            <h3 className="flex items-center gap-2 px-2 text-sm font-black uppercase tracking-widest text-muted-foreground">
              <AlertTriangle size={16} className="text-warning" />
              Watch Out!
            </h3>
            <div className="space-y-3">
              {alerts.map((alert, i) => (
                <div 
                  key={i} 
                  className={`relative rounded-[24px] border-4 p-4 shadow-[0_6px_0_rgba(0,0,0,0.05)] ${
                    alert.type === 'danger' ? 'bg-red-50 border-red-200 text-red-900' : 'bg-yellow-50 border-yellow-200 text-yellow-900'
                  }`}
                >
                  <div className="font-black text-sm mb-0.5">{alert.title}</div>
                  <div className="text-xs font-bold opacity-70 leading-relaxed">{alert.detail}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Monitor List (Cartoon Cards) */}
        {monitors.length > 0 && (
          <section className="space-y-4 pb-4">
            <div className="flex items-center justify-between px-2">
              <h3 className="text-sm font-black uppercase tracking-widest text-muted-foreground">Live Feed</h3>
              <button onClick={() => navigate('/monitors')} className="text-xs font-black text-primary hover:underline">See All ✨</button>
            </div>
            <div className="space-y-4">
              {monitors.slice(0, 5).map((m) => (
                <div 
                  key={m.id} 
                  className="flex items-center gap-4 rounded-[32px] border-4 border-black/5 bg-card p-4 transition-all hover:scale-[1.02] hover:shadow-xl"
                >
                  <div className={`relative flex h-14 w-14 shrink-0 items-center justify-center rounded-[20px] font-black text-white shadow-inner ${
                    m.status === 'up' ? 'bg-success' : 'bg-destructive'
                  }`}>
                    {m.name?.[0]?.toUpperCase() || 'M'}
                    <div className="absolute -right-1 -top-1 h-5 w-5 rounded-full border-4 border-card bg-white p-0.5 shadow-sm">
                      <div className={`h-full w-full rounded-full ${m.status === 'up' ? 'bg-success' : 'bg-destructive'}`} />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-lg font-black leading-tight text-foreground">{m.name || m.url}</div>
                    <div className="truncate text-xs font-bold text-muted-foreground">{m.url}</div>
                  </div>
                  {m.response_time != null && (
                    <div className="rounded-xl border-2 border-black/5 bg-card-surface2 px-3 py-1 text-[10px] font-black shadow-sm">
                      {m.response_time}ms
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
      <BottomNav />
    </div>
  );
}

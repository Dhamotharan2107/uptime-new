import { useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, ChevronRight, Database, Globe, Key, RefreshCw, Server, ShieldCheck, XCircle } from 'lucide-react';
import { useNavigate } from 'react-router';
import { PieChart, Pie, Cell, Tooltip } from 'recharts';
import BottomNav from '../components/BottomNav';

type Summary = {
  score: number; label: string;
  monitors: number; down_monitors: number;
  vault_entries: number; weak_passwords: number;
  missing_2fa: number; authenticator_accounts: number;
};
type MonitorRow = { id: number; name: string; url: string; status: string; response_time?: number };
type AlertItem = { type: string; title: string; detail: string };

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function ScoreRing({ score }: { score: number }) {
  const r = 28;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - score / 100);
  const color = score >= 85 ? '#10b981' : score >= 65 ? '#f59e0b' : score >= 45 ? '#f97316' : '#ef4444';
  return (
    <div className="relative flex items-center justify-center" style={{ width: 72, height: 72 }}>
      <svg width="72" height="72" className="absolute inset-0 -rotate-90">
        <circle cx="36" cy="36" r={r} fill="none" strokeWidth="5" className="stroke-border" />
        <circle cx="36" cy="36" r={r} fill="none" strokeWidth="5" stroke={color}
          strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 0.8s ease' }}
        />
      </svg>
      <div className="relative text-center">
        <div className="text-xl font-black" style={{ color }}>{score}</div>
        <div className="text-[9px] font-bold text-muted-foreground -mt-0.5">SCORE</div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [userName, setUserName] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [monitors, setMonitors] = useState<MonitorRow[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [serverCount, setServerCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/me').then(r => r.ok && r.json()).then(d => { if (d?.username) setUserName(d.username); }).catch(() => {});
  }, []);

  const load = async (spin = true) => {
    if (spin) setLoading(true);
    try {
      const [sRes, mRes, aRes, svRes] = await Promise.all([
        fetch('/api/security/summary'),
        fetch('/api/monitors'),
        fetch('/api/security/alerts'),
        fetch('/api/servers'),
      ]);
      if (sRes.ok) setSummary(await sRes.json());
      if (mRes.ok) setMonitors(await mRes.json());
      if (aRes.ok) setAlerts(await aRes.json());
      if (svRes.ok) { const s = await svRes.json(); setServerCount(Array.isArray(s) ? s.length : 0); }
    } finally {
      if (spin) setLoading(false);
    }
  };

  useEffect(() => { load(); const t = setInterval(() => load(false), 30000); return () => clearInterval(t); }, []);

  const upCount = monitors.filter(m => m.status === 'up').length;
  const downCount = monitors.filter(m => m.status === 'down').length;
  const allUp = monitors.length > 0 && downCount === 0;
  const firstName = userName.split(' ')[0] || 'there';

  const quickStats = [
    { label: 'Monitors', value: monitors.length, sub: `${upCount} up`, icon: Globe, color: 'text-blue-400', bg: 'bg-blue-500/10', path: '/monitors' },
    { label: 'Servers', value: serverCount, sub: 'tracked', icon: Server, color: 'text-indigo-400', bg: 'bg-indigo-500/10', path: '/servers' },
    { label: 'Vault', value: summary?.vault_entries ?? 0, sub: 'entries', icon: Database, color: 'text-purple-400', bg: 'bg-purple-500/10', path: '/vault' },
    { label: '2FA', value: summary?.authenticator_accounts ?? 0, sub: 'accounts', icon: ShieldCheck, color: 'text-green-400', bg: 'bg-green-500/10', path: '/authenticator' },
  ];

  return (
    <div className="min-h-screen bg-background pb-32 md:pb-8 md:ml-64 text-foreground animate-[fadeIn_0.4s_ease-out]">
      {/* Header */}
      <div className="px-5 pt-12 md:pt-8 pb-4 flex items-center justify-between border-b border-border/50 md:border-0">
        <div>
          <p className="text-xs font-medium text-muted-foreground">{greeting()}</p>
          <h1 className="text-2xl font-bold tracking-tight">{userName ? `${firstName} 👋` : 'Dashboard'}</h1>
        </div>
        <button onClick={() => load()} className="flex h-10 w-10 items-center justify-center rounded-full bg-card border border-border shadow-sm">
          <RefreshCw size={16} className={`text-primary ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Desktop: 2-col layout | Mobile: single col */}
      <div className="px-4 md:px-6 py-4 md:grid md:grid-cols-2 md:gap-6 md:items-start">

        {/* ── Left column ── */}
        <div className="space-y-4">
          {/* Status hero */}
          <div className={`rounded-2xl p-4 flex items-center gap-4 ${allUp ? 'bg-green-500/10 border border-green-500/20' : downCount > 0 ? 'bg-red-500/10 border border-red-500/20' : 'bg-card border border-border'}`}>
            <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${allUp ? 'bg-green-500/20' : downCount > 0 ? 'bg-red-500/20' : 'bg-secondary'}`}>
              {monitors.length === 0
                ? <Globe size={22} className="text-muted-foreground" />
                : allUp
                ? <CheckCircle2 size={22} className="text-green-600" />
                : <XCircle size={22} className="text-red-500" />
              }
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-bold text-foreground">
                {monitors.length === 0 ? 'No monitors yet' : allUp ? 'All systems operational' : `${downCount} service${downCount > 1 ? 's' : ''} down`}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {monitors.length > 0 ? `${upCount}/${monitors.length} monitors up` : 'Add your first monitor'}
              </div>
              {monitors.length > 0 && (
                <div className="mt-2 h-1.5 w-full rounded-full bg-black/5">
                  <div className={`h-full rounded-full transition-all ${allUp ? 'bg-green-500' : 'bg-red-400'}`}
                    style={{ width: `${monitors.length > 0 ? (upCount / monitors.length) * 100 : 0}%` }} />
                </div>
              )}
              {monitors.length > 0 && (
                <div className="mt-2 flex items-center justify-center" style={{height: 64}}>
                  <PieChart width={64} height={64}>
                    <Pie data={[{name:'Up',value:upCount},{name:'Down',value:downCount||0.001}]} cx={28} cy={28} innerRadius={18} outerRadius={28} paddingAngle={2} dataKey="value" stroke="none">
                      <Cell fill="#10b981"/>
                      <Cell fill="#ef4444"/>
                    </Pie>
                  </PieChart>
                </div>
              )}
            </div>
            {summary && <ScoreRing score={summary.score} />}
          </div>

          {/* Quick stats */}
          <div className="grid grid-cols-2 gap-3">
            {quickStats.map((s, i) => (
              <button key={s.label} onClick={() => navigate(s.path)}
                className="flex items-center gap-3 rounded-2xl bg-card border border-border p-4 text-left transition-all active:scale-[0.98] hover:border-primary/30 hover:shadow-sm animate-[slideUp_0.35s_ease-out]"
                style={{ animationDelay: `${i * 0.05}s` }}>
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${s.bg}`}>
                  <s.icon size={18} className={s.color} />
                </div>
                <div className="min-w-0">
                  <div className="text-2xl font-black text-foreground leading-none">{s.value}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{s.label}</div>
                  <div className="text-[10px] text-muted-foreground/70">{s.sub}</div>
                </div>
              </button>
            ))}
          </div>

          {/* Recent monitors */}
          {monitors.length > 0 && (
            <div className="rounded-2xl bg-card border border-border overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity size={14} className="text-primary" />
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Monitors</span>
                </div>
                <button onClick={() => navigate('/monitors')} className="text-xs text-primary font-semibold">View all</button>
              </div>
              {monitors.slice(0, 5).map(m => (
                <div key={m.id} className="flex items-center gap-3 px-4 py-3 border-b border-border last:border-0">
                  <div className={`h-2.5 w-2.5 shrink-0 rounded-full ${m.status === 'up' ? 'bg-green-500' : m.status === 'down' ? 'bg-red-500' : 'bg-gray-300'}`} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-foreground truncate">{m.name || m.url}</div>
                    <div className="text-xs text-muted-foreground truncate">{m.url}</div>
                  </div>
                  {m.response_time != null && (
                    <span className="text-xs text-muted-foreground font-mono flex-shrink-0">{m.response_time}ms</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {monitors.length === 0 && !loading && (
            <button onClick={() => navigate('/monitors')} className="w-full rounded-2xl border-2 border-dashed border-border bg-card p-6 text-center hover:border-primary/40 transition-colors">
              <Globe size={28} className="mx-auto text-muted-foreground mb-2" />
              <div className="text-sm font-semibold text-foreground">Add your first monitor</div>
              <div className="text-xs text-muted-foreground mt-1">Track uptime for any URL or server</div>
            </button>
          )}
        </div>

        {/* ── Right column ── */}
        <div className="space-y-4 mt-4 md:mt-0">
          {/* Alerts */}
          {alerts.filter(a => a.type !== 'success').length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 px-1">
                <AlertTriangle size={14} className="text-amber-500" />
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Alerts</span>
              </div>
              {alerts.filter(a => a.type !== 'success').map((alert, i) => (
                <div key={i} className={`rounded-2xl border p-3.5 ${alert.type === 'danger' ? 'bg-red-500/10 border-red-500/20' : 'bg-amber-500/10 border-amber-500/20'}`}>
                  <div className="text-sm font-semibold text-foreground">{alert.title}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{alert.detail}</div>
                </div>
              ))}
            </div>
          )}

          {/* Security highlights */}
          {summary && (summary.weak_passwords > 0 || summary.missing_2fa > 0) && (
            <div className="rounded-2xl bg-card border border-border overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center gap-2">
                <Key size={14} className="text-primary" />
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Security tips</span>
              </div>
              {summary.weak_passwords > 0 && (
                <button onClick={() => navigate('/vault')} className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-secondary/50 transition-colors border-b border-border last:border-0">
                  <div>
                    <div className="text-sm font-medium text-foreground">Weak passwords</div>
                    <div className="text-xs text-muted-foreground">{summary.weak_passwords} password{summary.weak_passwords > 1 ? 's' : ''} need updating</div>
                  </div>
                  <ChevronRight size={16} className="text-muted-foreground" />
                </button>
              )}
              {summary.missing_2fa > 0 && (
                <button onClick={() => navigate('/authenticator')} className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-secondary/50 transition-colors">
                  <div>
                    <div className="text-sm font-medium text-foreground">Enable 2FA</div>
                    <div className="text-xs text-muted-foreground">{summary.missing_2fa} account{summary.missing_2fa > 1 ? 's' : ''} without authenticator</div>
                  </div>
                  <ChevronRight size={16} className="text-muted-foreground" />
                </button>
              )}
            </div>
          )}

          {/* Score breakdown card (desktop bonus) */}
          {summary && (
            <div className="rounded-2xl bg-card border border-border p-4">
              <div className="flex items-center gap-2 mb-3">
                <Activity size={14} className="text-primary" />
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Security overview</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Vault entries', value: summary.vault_entries, color: 'text-purple-400', bg: 'bg-purple-500/10' },
                  { label: 'Weak passwords', value: summary.weak_passwords, color: summary.weak_passwords > 0 ? 'text-red-400' : 'text-green-400', bg: summary.weak_passwords > 0 ? 'bg-red-500/10' : 'bg-green-500/10' },
                  { label: '2FA accounts', value: summary.authenticator_accounts, color: 'text-green-400', bg: 'bg-green-500/10' },
                  { label: 'Missing 2FA', value: summary.missing_2fa, color: summary.missing_2fa > 0 ? 'text-amber-400' : 'text-green-400', bg: summary.missing_2fa > 0 ? 'bg-amber-500/10' : 'bg-green-500/10' },
                ].map(item => (
                  <div key={item.label} className={`rounded-xl ${item.bg} p-3`}>
                    <div className={`text-xl font-black ${item.color}`}>{item.value}</div>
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

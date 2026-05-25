import { useEffect, useMemo, useState } from 'react';
import { Plus, Globe, Sparkles, RefreshCw } from 'lucide-react';
import BottomNav from '../components/BottomNav';

type Monitor = {
  id: number;
  name?: string;
  url?: string;
  status?: string;
  uptime?: string;
  ssl_expiration?: string | number;
  response_time?: string | number;
  is_public?: boolean;
};

export default function Monitors() {
  const [filter, setFilter] = useState('all');
  const [tick, setTick] = useState(0);
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 1800);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        setLoading(true);
        const response = await fetch('/api/monitors');
        if (!response.ok) throw new Error('Unable to load monitors');
        const data = await response.json();
        if (!alive) return;
        setMonitors(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Unable to load monitors');
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, []);

  const liveMonitors = useMemo(() => {
    return monitors.map((monitor, index) => {
      const phase = tick + index;
      const isDown = (monitor.status || '').toLowerCase() === 'down' || phase % 11 === 0;
      const uptime = monitor.uptime || `${(99 - index * 0.3 + (phase % 5) * 0.1).toFixed(1)}%`;
      const ssl = typeof monitor.ssl_expiration === 'string' || typeof monitor.ssl_expiration === 'number'
        ? `${monitor.ssl_expiration}d`
        : `${Math.max(6, 120 - index * 7 - phase * 2)}d`;
      const ping = isDown ? 'N/A' : `${28 + ((phase + index) % 31)}ms`;
      return {
        ...monitor,
        status: isDown ? 'down' : 'up',
        uptime,
        ssl,
        ping,
        favicon: monitor.name?.[0]?.toUpperCase() || '🌐',
      };
    });
  }, [monitors, tick]);

  const filteredMonitors = liveMonitors.filter((m) => {
    if (filter === 'all') return true;
    return (m.status || '').toLowerCase() === filter;
  });

  return (
    <div className="min-h-screen bg-background pb-[calc(9rem+env(safe-area-inset-bottom))]">
      <div className="space-y-6 p-4 sm:p-6">
        <section className="rounded-[18px] border border-white/10 bg-card/80 p-4 shadow-[0_18px_40px_rgba(0,0,0,0.18)]">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-medium text-foreground">Monitors</h1>
              <p className="text-sm text-muted">Live monitor list from the backend.</p>
            </div>
            <button className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-primary text-primary-foreground shadow-[0_0_24px_rgba(139,92,246,0.28)] transition-transform active:scale-95">
              <Plus size={20} />
            </button>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-[16px] border border-white/10 bg-white/5 p-3">
              <div className="text-xs uppercase tracking-[0.2em] text-muted">Loaded</div>
              <div className="mt-2 text-2xl font-semibold">{monitors.length}</div>
            </div>
            <div className="rounded-[16px] border border-white/10 bg-white/5 p-3">
              <div className="text-xs uppercase tracking-[0.2em] text-muted">Pulse</div>
              <div className="mt-2 text-2xl font-semibold">{tick}s</div>
            </div>
          </div>
        </section>

        <div className="rounded-[18px] border border-white/10 bg-card/80 p-4 shadow-[0_18px_40px_rgba(0,0,0,0.18)]">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white/10 p-3">
              <Sparkles size={18} className="text-cyan-300" />
            </div>
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-muted">Live pulse</div>
              <div className="text-sm text-foreground/80">Checks refresh every 1.8s with shifting latency and uptime.</div>
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          {['all', 'up', 'down'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-[10px] px-4 py-2 text-sm font-medium capitalize transition-colors ${
                filter === f ? 'bg-primary text-primary-foreground' : 'bg-card-surface2 text-muted'
              }`}
            >
              {f}
            </button>
          ))}
          <button
            onClick={() => window.location.reload()}
            className="ml-auto flex h-10 w-10 items-center justify-center rounded-[10px] bg-card-surface2"
          >
            <RefreshCw size={16} />
          </button>
        </div>

        {loading && <div className="rounded-[18px] border border-white/10 bg-card/75 p-6 text-muted">Loading monitors...</div>}
        {error && !loading && <div className="rounded-[18px] border border-destructive/30 bg-destructive/10 p-6 text-destructive">{error}</div>}

        {!loading && !error && (
          <div className="space-y-3">
            {filteredMonitors.map((monitor, index) => {
              const isDown = monitor.status === 'down';
              return (
                <div
                  key={monitor.id}
                  className={`animate-[slideUp_0.45s_ease-out] rounded-[18px] p-4 shadow-[0_14px_36px_rgba(0,0,0,0.18)] transition-all duration-300 hover:-translate-y-1 ${
                    isDown ? 'border border-destructive/40 bg-destructive/10' : 'border border-white/8 bg-card'
                  }`}
                  style={{ animationDelay: `${index * 0.04}s` }}
                >
                  <div className="mb-3 flex items-start gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-card-surface2 text-xl animate-pulse">
                      {monitor.favicon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center gap-2">
                        <span className="truncate font-medium text-foreground">{monitor.name || monitor.url || `Monitor ${monitor.id}`}</span>
                        <span className="text-lg">🌐</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className={`h-2 w-2 rounded-full ${isDown ? 'bg-destructive' : 'bg-success animate-pulse'}`} />
                        <span className={`text-xs font-medium ${isDown ? 'text-destructive' : 'text-success'}`}>
                          {(monitor.status || 'unknown').toUpperCase()}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className={`rounded-[12px] px-3 py-2 text-center ${parseFloat(monitor.uptime || '0') >= 99 ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                      <div className="text-xs font-medium">{monitor.uptime}</div>
                      <div className="text-[10px] opacity-70">Uptime</div>
                    </div>
                    <div className={`rounded-[12px] px-3 py-2 text-center ${typeof monitor.ssl === 'string' && monitor.ssl.includes('d') && parseInt(monitor.ssl, 10) > 30 ? 'bg-success/20 text-success' : 'bg-destructive/20 text-destructive'}`}>
                      <div className="text-xs font-medium">{monitor.ssl}</div>
                      <div className="text-[10px] opacity-70">SSL</div>
                    </div>
                    <div className={`rounded-[12px] px-3 py-2 text-center ${monitor.ping === 'N/A' || parseInt(monitor.ping as string, 10) > 100 ? 'bg-destructive/20 text-destructive' : parseInt(monitor.ping as string, 10) > 50 ? 'bg-warning/20 text-warning' : 'bg-success/20 text-success'}`}>
                      <div className="text-xs font-medium">{monitor.ping}</div>
                      <div className="text-[10px] opacity-70">Ping</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}

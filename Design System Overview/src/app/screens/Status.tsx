import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { Activity, ArrowLeft, Clock3, ShieldCheck } from 'lucide-react';
import BottomNav from '../components/BottomNav';

type Monitor = {
  id: number;
  name?: string;
  url?: string;
  status?: string;
  response_time?: number | string;
  uptime?: string;
  is_public?: boolean;
};

export default function Status() {
  const { username = '' } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [monitors, setMonitors] = useState<Monitor[]>([]);

  useEffect(() => {
    let alive = true;

    const load = async () => {
      try {
        setLoading(true);
        setError('');
        const response = await fetch(`/api/status/${encodeURIComponent(username)}`);
        if (!response.ok) {
          throw new Error('Status page not found');
        }
        const data = await response.json();
        if (!alive) return;
        setMonitors(Array.isArray(data.monitors) ? data.monitors : []);
      } catch (err) {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Unable to load status page');
      } finally {
        if (alive) setLoading(false);
      }
    };

    load();

    return () => {
      alive = false;
    };
  }, [username]);

  const total = monitors.length;
  const up = monitors.filter((monitor) => (monitor.status || '').toLowerCase() === 'up').length;
  const down = monitors.filter((monitor) => (monitor.status || '').toLowerCase() === 'down').length;

  return (
    <div className="min-h-screen bg-background pb-[calc(9rem+env(safe-area-inset-bottom))] text-foreground">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-cyan-400/15 blur-3xl" />
        <div className="absolute right-[-5rem] top-40 h-72 w-72 rounded-full bg-emerald-400/10 blur-3xl" />
      </div>

      <div className="relative z-10 space-y-6 p-4 sm:p-6">
        <section className="rounded-[28px] border border-white/10 bg-card/75 p-6 shadow-[0_20px_50px_rgba(0,0,0,0.25)] backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-foreground/70">
                <ShieldCheck size={14} />
                Public status
              </div>
              <h1 className="mt-3 text-3xl font-semibold">{username || 'Status page'}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                Live public monitors exposed by the FastAPI backend and rendered in the React shell.
              </p>
            </div>
            <a
              href="/"
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-foreground/80 transition hover:border-white/20 hover:bg-white/10"
            >
              <ArrowLeft size={16} />
              Home
            </a>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-[22px] border border-white/10 bg-white/5 p-4">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
                <Activity size={14} />
                Monitors
              </div>
              <div className="mt-3 text-3xl font-semibold">{total}</div>
            </div>
            <div className="rounded-[22px] border border-emerald-400/15 bg-emerald-400/10 p-4">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-emerald-100/70">
                <ShieldCheck size={14} />
                Up
              </div>
              <div className="mt-3 text-3xl font-semibold text-emerald-100">{up}</div>
            </div>
            <div className="rounded-[22px] border border-rose-400/15 bg-rose-400/10 p-4">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-rose-100/70">
                <Clock3 size={14} />
                Down
              </div>
              <div className="mt-3 text-3xl font-semibold text-rose-100">{down}</div>
            </div>
          </div>
        </section>

        {loading && (
          <section className="rounded-[28px] border border-white/10 bg-card/75 p-6 text-muted-foreground">
            Loading status...
          </section>
        )}

        {error && !loading && (
          <section className="rounded-[28px] border border-rose-400/20 bg-rose-400/10 p-6 text-rose-100">
            {error}
          </section>
        )}

        {!loading && !error && (
          <section className="space-y-3">
            {monitors.length === 0 ? (
              <div className="rounded-[28px] border border-white/10 bg-card/75 p-6 text-muted-foreground">
                No public monitors are available for this account.
              </div>
            ) : (
              monitors.map((monitor) => {
                const isDown = (monitor.status || '').toLowerCase() === 'down';
                return (
                  <article
                    key={monitor.id}
                    className="rounded-[24px] border border-white/10 bg-card/75 p-5 shadow-[0_18px_40px_rgba(0,0,0,0.2)] backdrop-blur-md"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-lg font-medium">
                          {monitor.name || monitor.url || `Monitor ${monitor.id}`}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {monitor.url || 'No URL available'}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] ${
                          isDown
                            ? 'bg-rose-400/15 text-rose-100'
                            : 'bg-emerald-400/15 text-emerald-100'
                        }`}
                      >
                        {(monitor.status || 'unknown').toUpperCase()}
                      </span>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                        <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                          Uptime
                        </div>
                        <div className="mt-2 text-2xl font-semibold">{monitor.uptime || 'N/A'}</div>
                      </div>
                      <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                        <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                          Response
                        </div>
                        <div className="mt-2 text-2xl font-semibold">
                          {monitor.response_time ?? 'N/A'}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                        <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                          Visibility
                        </div>
                        <div className="mt-2 text-2xl font-semibold">
                          {monitor.is_public ? 'Public' : 'Private'}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        )}
      </div>

      <BottomNav />
    </div>
  );
}

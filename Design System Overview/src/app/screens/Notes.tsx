import { useEffect, useMemo, useState } from 'react';
import { Activity, MessageSquareQuote, RefreshCw, Search, ShieldAlert, Sparkles } from 'lucide-react';
import BottomNav from '../components/BottomNav';

type ActivityItem = {
  action: string;
  detail: string;
  created_at: string;
};

type AlertItem = {
  type: string;
  title: string;
  detail: string;
};

export default function Notes() {
  const [searchQuery, setSearchQuery] = useState('');
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 2600);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        setLoading(true);
        const [activityRes, alertsRes] = await Promise.all([fetch('/api/activity'), fetch('/api/security/alerts')]);
        if (!activityRes.ok || !alertsRes.ok) throw new Error('Unable to load live digest');
        const activityJson = await activityRes.json();
        const alertsJson = await alertsRes.json();
        if (!alive) return;
        setActivities(Array.isArray(activityJson) ? activityJson : []);
        setAlerts(Array.isArray(alertsJson) ? alertsJson : []);
      } catch (err) {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Unable to load live digest');
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    const refresh = window.setInterval(load, 12000);
    return () => {
      alive = false;
      window.clearInterval(refresh);
    };
  }, []);

  const cards = useMemo(() => {
    const combined = [
      ...activities.slice(0, 6).map((item, index) => ({
        id: `activity-${index}`,
        title: item.action,
        detail: item.detail,
        tone:
          index % 3 === 0
            ? 'from-fuchsia-500/20 to-violet-500/20'
            : index % 3 === 1
              ? 'from-cyan-500/20 to-sky-500/20'
              : 'from-emerald-500/20 to-lime-500/20',
        icon: Activity,
      })),
      ...alerts.slice(0, 4).map((item, index) => ({
        id: `alert-${index}`,
        title: item.title,
        detail: item.detail,
        tone: 'from-rose-500/20 to-amber-500/20',
        icon: ShieldAlert,
      })),
    ];

    return combined.filter((card) => {
      const text = `${card.title} ${card.detail}`.toLowerCase();
      return !searchQuery || text.includes(searchQuery.toLowerCase());
    });
  }, [activities, alerts, searchQuery]);

  return (
    <div className="min-h-screen bg-background pb-[calc(9rem+env(safe-area-inset-bottom))] text-foreground">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 top-12 h-72 w-72 rounded-full bg-fuchsia-500/10 blur-3xl" />
        <div className="absolute right-[-5rem] top-32 h-80 w-80 rounded-full bg-cyan-400/10 blur-3xl" />
      </div>

      <div className="relative z-10 space-y-6 p-4 sm:p-6">
        <section className="overflow-hidden rounded-[28px] border border-white/10 bg-gradient-to-br from-card/90 via-card/80 to-white/5 p-5 shadow-[0_18px_50px_rgba(0,0,0,0.22)] backdrop-blur-md">
          <div className="flex items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-foreground/70">
                <Sparkles size={14} className="text-cyan-300" />
                Live digest
              </div>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Notes</h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
                This is now a live story feed built from backend activity and alerts, styled more like a polished journal than a static notes page.
              </p>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-primary text-primary-foreground shadow-[0_0_24px_rgba(139,92,246,0.28)] transition-transform active:scale-95"
            >
              <RefreshCw size={18} />
            </button>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-[18px] border border-white/10 bg-white/5 p-4">
              <div className="text-xs uppercase tracking-[0.22em] text-muted">Activity</div>
              <div className="mt-2 text-2xl font-semibold">{activities.length}</div>
              <div className="mt-1 text-sm text-muted">Backend events</div>
            </div>
            <div className="rounded-[18px] border border-white/10 bg-white/5 p-4">
              <div className="text-xs uppercase tracking-[0.22em] text-muted">Alerts</div>
              <div className="mt-2 text-2xl font-semibold text-warning">{alerts.length}</div>
              <div className="mt-1 text-sm text-muted">Security notices</div>
            </div>
            <div className="rounded-[18px] border border-white/10 bg-white/5 p-4">
              <div className="text-xs uppercase tracking-[0.22em] text-muted">Pulse</div>
              <div className="mt-2 text-2xl font-semibold text-cyan-300">{tick}s</div>
              <div className="mt-1 text-sm text-muted">Refresh rhythm</div>
            </div>
          </div>
        </section>

        <div className="relative">
          <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search activity or alerts..."
            className="w-full rounded-[14px] border-none bg-card-surface2 py-3 pl-12 pr-4 text-foreground outline-none"
          />
        </div>

        {loading && <div className="rounded-[18px] border border-white/10 bg-card/75 p-6 text-muted">Loading notes...</div>}
        {error && !loading && <div className="rounded-[18px] border border-destructive/30 bg-destructive/10 p-6 text-destructive">{error}</div>}

        {!loading && !error && (
          <div className="grid gap-3">
            {cards.map((card, index) => {
              const Icon = card.icon;
              return (
                <article
                  key={card.id}
                  className="animate-[slideUp_0.45s_ease-out] rounded-[22px] border border-white/10 bg-card p-4 shadow-[0_14px_36px_rgba(0,0,0,0.18)]"
                  style={{ animationDelay: `${index * 0.05}s` }}
                >
                  <div className="flex items-start gap-3">
                    <div className={`flex h-12 w-12 items-center justify-center rounded-[14px] bg-gradient-to-br ${card.tone}`}>
                      <Icon size={18} className="text-foreground" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="truncate text-lg font-medium">{card.title}</h3>
                        <span className="rounded-full bg-white/5 px-2 py-1 text-[11px] uppercase tracking-[0.18em] text-muted">
                          live
                        </span>
                      </div>
                      <p className="mt-2 text-sm leading-6 text-muted">{card.detail}</p>
                    </div>
                  </div>
                </article>
              );
            })}

            {cards.length === 0 && (
              <div className="rounded-[18px] border border-white/10 bg-card/75 p-6 text-center text-muted">
                No live notes match your search.
              </div>
            )}
          </div>
        )}

        <section className="rounded-[24px] border border-white/10 bg-card/75 p-5 shadow-[0_18px_40px_rgba(0,0,0,0.18)]">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm uppercase tracking-[0.2em] text-muted">Curated summary</p>
              <h3 className="mt-1 text-xl font-medium">What the system is telling you</h3>
            </div>
            <MessageSquareQuote className="text-cyan-300" size={18} />
          </div>
          <p className="mt-4 text-sm leading-7 text-muted">
            Notes now reflect backend activity and alert events instead of manually edited demo content. The feed updates with the same live signals that power the rest of the app.
          </p>
          <div className="mt-4 rounded-[18px] border border-white/10 bg-white/5 p-4">
            <div className="flex items-center gap-2 text-sm text-foreground">
              <Sparkles size={16} className="text-primary" />
              {alerts[0]?.title || 'No critical alerts right now'}
            </div>
            <div className="mt-2 text-sm text-muted">{alerts[0]?.detail || 'The digest stays in sync with your latest backend state.'}</div>
          </div>
        </section>
      </div>

      <BottomNav />
    </div>
  );
}

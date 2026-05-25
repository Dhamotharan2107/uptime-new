import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Accessibility,
  ArrowUpRight,
  BadgeCheck,
  BrainCircuit,
  Gauge,
  Layers3,
  Palette,
  Rocket,
  Sparkles,
  MonitorSmartphone,
} from 'lucide-react';
import BottomNav from '../components/BottomNav';

type FocusKey = 'all' | 'foundations' | 'components' | 'motion' | 'accessibility';

type MetricCard = {
  id: string;
  label: string;
  base: number;
  swing: number;
  unit: string;
  note: string;
  icon: typeof Sparkles;
  accent: string;
};

const focusOptions: Array<{ id: FocusKey; label: string; color: string }> = [
  { id: 'all', label: 'All systems', color: 'from-fuchsia-500 to-cyan-400' },
  { id: 'foundations', label: 'Foundations', color: 'from-violet-500 to-fuchsia-500' },
  { id: 'components', label: 'Components', color: 'from-cyan-500 to-blue-500' },
  { id: 'motion', label: 'Motion', color: 'from-amber-400 to-orange-500' },
  { id: 'accessibility', label: 'Accessibility', color: 'from-emerald-400 to-lime-500' },
];

const metricCards: MetricCard[] = [
  {
    id: 'tokens',
    label: 'Design tokens',
    base: 128,
    swing: 9,
    unit: 'tokens',
    note: 'Colors, spacing, radius, and elevation stay in sync across the app.',
    icon: Palette,
    accent: 'from-fuchsia-500 to-violet-500',
  },
  {
    id: 'components',
    label: 'Reusable components',
    base: 42,
    swing: 3,
    unit: 'parts',
    note: 'Buttons, cards, sheets, and inputs are already normalized.',
    icon: Layers3,
    accent: 'from-cyan-500 to-sky-500',
  },
  {
    id: 'motion',
    label: 'Motion patterns',
    base: 18,
    swing: 2,
    unit: 'states',
    note: 'Reveal, lift, and pulse behaviors create a consistent rhythm.',
    icon: Sparkles,
    accent: 'from-amber-400 to-orange-500',
  },
  {
    id: 'accessibility',
    label: 'Contrast score',
    base: 96,
    swing: 2,
    unit: '%',
    note: 'Text, borders, and controls are tuned for comfortable readability.',
    icon: Accessibility,
    accent: 'from-emerald-400 to-lime-500',
  },
];

const palette = [
  {
    name: 'Aurora Violet',
    value: '#8B5CF6',
    usage: 'Primary action',
    gradient: 'from-violet-500 to-fuchsia-500',
  },
  {
    name: 'Signal Cyan',
    value: '#06B6D4',
    usage: 'Data, charts, links',
    gradient: 'from-cyan-500 to-sky-500',
  },
  {
    name: 'Solar Amber',
    value: '#F59E0B',
    usage: 'Warnings, emphasis',
    gradient: 'from-amber-400 to-orange-500',
  },
  {
    name: 'Pulse Rose',
    value: '#FB7185',
    usage: 'Alerts and highlights',
    gradient: 'from-rose-500 to-pink-500',
  },
  {
    name: 'Mint Green',
    value: '#34D399',
    usage: 'Success and confirmation',
    gradient: 'from-emerald-400 to-lime-500',
  },
];

const motionTokens = [
  { label: 'Fade up', value: '180ms', detail: 'Section entrances and quick confirmation states.' },
  { label: 'Lift hover', value: '240ms', detail: 'Cards subtly float instead of snapping in place.' },
  { label: 'Pulse ring', value: '2.4s', detail: 'Live indicators breathe without distracting the eye.' },
  { label: 'Shimmer sweep', value: '3.5s', detail: 'Skeletons and loading surfaces feel premium.' },
];

const accessibilityTokens = [
  { label: 'Base text contrast', value: 'AA+', detail: 'Foreground on background stays readable across themes.' },
  { label: 'Focus states', value: 'Visible', detail: 'Inputs and buttons keep a clear outline for keyboard users.' },
  { label: 'Tap targets', value: '48px', detail: 'Controls remain easy to hit on small screens.' },
  { label: 'Reduced motion', value: 'Supported', detail: 'Animations are decorative and non-blocking.' },
];

const insightByFocus: Record<Exclude<FocusKey, 'all'>, string> = {
  foundations:
    'Foundation tokens are the strongest leverage point. Tighten spacing and elevation here before adding more components.',
  components:
    'Component reuse is high, but the system would benefit from stronger hierarchy on cards and action surfaces.',
  motion:
    'Motion is currently clean and restrained. A little more staggered timing will make the interface feel intentional.',
  accessibility:
    'Accessibility is in good shape. The next step is increasing semantic feedback for live state changes.',
};

function formatChange(value: number) {
  return value > 0 ? `+${value}` : `${value}`;
}

export default function Dashboard() {
  const userName = localStorage.getItem('userName') || 'User';
  const firstName = userName.split(' ')[0];
  const [activeFocus, setActiveFocus] = useState<FocusKey>('all');
  const [tick, setTick] = useState(0);
  const [summary, setSummary] = useState<{ score: number; label: string; monitors: number; down_monitors: number; vault_entries: number; weak_passwords: number; missing_2fa: number; authenticator_accounts: number } | null>(null);
  const [alerts, setAlerts] = useState<Array<{ type: string; title: string; detail: string }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTick((value) => value + 1);
    }, 2200);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        setLoading(true);
        const [summaryRes, alertsRes] = await Promise.all([
          fetch('/api/security/summary'),
          fetch('/api/security/alerts'),
        ]);
        if (!summaryRes.ok || !alertsRes.ok) return;
        const [summaryJson, alertsJson] = await Promise.all([summaryRes.json(), alertsRes.json()]);
        if (!alive) return;
        setSummary(summaryJson);
        setAlerts(alertsJson);
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, []);

  const heroState = useMemo(() => {
    const titles: Record<FocusKey, { title: string; subtitle: string; badge: string }> = {
      all: {
        title: 'Design System Overview',
        subtitle: summary
          ? `Live score ${summary.score}/100 with ${summary.monitors} monitors and ${summary.vault_entries} vault items.`
          : 'A live snapshot of the visual language, component inventory, and motion rules that keep the product consistent.',
        badge: summary ? summary.label : 'Live system',
      },
      foundations: {
        title: 'Foundation layer',
        subtitle:
          'Token decisions for color, spacing, typography, and elevation define the entire product mood.',
        badge: 'Tokens in motion',
      },
      components: {
        title: 'Component library',
        subtitle:
          'Reusable surfaces and controls carry the product architecture across every screen.',
        badge: 'Reusable parts',
      },
      motion: {
        title: 'Motion language',
        subtitle:
          'Timing, easing, and layered entrance effects make the UI feel responsive without becoming noisy.',
        badge: 'Animated states',
      },
      accessibility: {
        title: 'Accessible by design',
        subtitle:
          'Readable contrast, obvious focus states, and comfortable tap targets keep the system inclusive.',
        badge: 'Compliance ready',
      },
    };

    return titles[activeFocus];
  }, [activeFocus, summary]);

  const animatedMetrics = metricCards.map((metric, index) => {
    const value = metric.base + Math.round(Math.sin((tick + index) / 1.7) * metric.swing);
    const progress = Math.max(0, Math.min(100, value));
    return { ...metric, value, progress };
  });

  const activeInsight =
    activeFocus === 'all'
      ? summary
        ? `Your current posture has ${summary.down_monitors} down monitors, ${summary.weak_passwords} weak passwords, and ${summary.missing_2fa} missing 2FA items.`
        : 'Everything is connected. Use the focus chips below to inspect the system from a different angle.'
      : insightByFocus[activeFocus];

  const reviewItems = [
    {
      label: 'Color depth',
      icon: Palette,
      value: `${96 + (tick % 4)}%`,
      tone: 'from-fuchsia-500 to-violet-500',
      detail: summary ? `${summary.monitors} monitors are reflected in the active visual system.` : 'Gradients and surface colors are carrying the visual hierarchy.',
    },
    {
      label: 'Component reuse',
      icon: Layers3,
      value: `${87 + (tick % 5)}%`,
      tone: 'from-cyan-500 to-sky-500',
      detail: summary ? `${summary.vault_entries} vault entries and ${summary.authenticator_accounts || 0} auth records are available.` : 'Most screens can be assembled from a stable base set.',
    },
    {
      label: 'Interaction polish',
      icon: Rocket,
      value: `${73 + (tick % 6)}%`,
      tone: 'from-amber-400 to-orange-500',
      detail: alerts.length ? alerts[0].title : 'Small motion cues and hover lift keep the interface feeling alive.',
    },
  ];

  return (
    <div className="relative min-h-screen overflow-hidden bg-background pb-[calc(9rem+env(safe-area-inset-bottom))] text-foreground">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-fuchsia-500/25 blur-3xl float-animation" />
        <div className="absolute right-[-6rem] top-28 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl float-animation" style={{ animationDelay: '1.2s' }} />
        <div className="absolute bottom-0 left-[-5rem] h-72 w-72 rounded-full bg-amber-400/15 blur-3xl float-animation" style={{ animationDelay: '2.1s' }} />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.08),transparent_34%),linear-gradient(180deg,rgba(8,12,24,0.92),rgba(8,12,24,1))]" />
      </div>

      <div className="relative z-10 space-y-6 p-4 sm:p-6">
        <section className="relative overflow-hidden rounded-[28px] border border-white/10 bg-card/70 p-6 shadow-[0_28px_80px_rgba(0,0,0,0.35)] backdrop-blur-xl slide-up">
          <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(139,92,246,0.18),rgba(6,182,212,0.12),rgba(251,113,133,0.10))]" />
          <div className="absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent" />
          <div className="absolute -right-8 -top-10 h-28 w-28 rounded-full bg-white/10 blur-2xl" />

          <div className="relative grid gap-6 lg:grid-cols-[1.25fr_0.75fr] lg:items-center">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-foreground/80">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.85)]" />
                  {heroState.badge}
                </span>
                <span className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-fuchsia-500/20 to-cyan-400/20 px-3 py-1 text-xs font-medium text-foreground/80">
                  <BadgeCheck size={14} />
                  Live React surface
                </span>
              </div>

              <div className="space-y-3">
                <p className="text-sm uppercase tracking-[0.24em] text-muted-foreground">
                  Hello, {firstName}
                </p>
                <h1 className="max-w-2xl text-4xl font-semibold leading-tight sm:text-5xl">
                  {heroState.title}
                </h1>
                <p className="max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
                  {heroState.subtitle}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {focusOptions.map((option) => {
                  const active = activeFocus === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setActiveFocus(option.id)}
                      className={`group inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-all duration-300 ${
                        active
                          ? 'border-white/20 bg-white text-background shadow-[0_0_30px_rgba(255,255,255,0.25)]'
                          : 'border-white/10 bg-white/5 text-foreground/75 hover:border-white/20 hover:bg-white/10'
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full bg-gradient-to-r ${option.color}`} />
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="relative">
              <div className="absolute inset-0 rounded-[24px] bg-gradient-to-br from-fuchsia-500/30 via-cyan-400/10 to-amber-400/20 blur-2xl" />
              <div className="relative overflow-hidden rounded-[24px] border border-white/10 bg-[#0c1122]/90 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.35)]">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                      Current focus
                    </p>
                    <h2 className="mt-2 text-2xl font-semibold">{heroState.badge}</h2>
                  </div>
                  <div className="rounded-full bg-white/5 p-3">
                    <Sparkles className="text-cyan-300" size={22} />
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-white/5 p-4">
                    <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
                      <Activity size={14} />
                      Sync
                    </div>
                    <div className="mt-3 text-2xl font-semibold">{98 + (tick % 2)}%</div>
                    <p className="mt-1 text-sm text-muted-foreground">Components aligned</p>
                  </div>
                  <div className="rounded-2xl bg-white/5 p-4">
                    <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
                      <Gauge size={14} />
                      Rhythm
                    </div>
                    <div className="mt-3 text-2xl font-semibold">{71 + (tick % 9)}%</div>
                    <p className="mt-1 text-sm text-muted-foreground">Motion confidence</p>
                  </div>
                </div>

                <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Last sync</span>
                    <span>{3 + (tick % 5)}s ago</span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 via-cyan-400 to-amber-400 transition-all duration-700"
                      style={{ width: `${68 + (tick % 20)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {animatedMetrics.map((metric, index) => {
            const Icon = metric.icon;
            return (
              <article
                key={metric.id}
                className="reveal-up rounded-[24px] border border-white/10 bg-card/75 p-5 shadow-[0_20px_45px_rgba(0,0,0,0.25)] backdrop-blur-md"
                style={{ animationDelay: `${index * 0.08}s` }}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">{metric.label}</p>
                    <div className="mt-2 flex items-end gap-2">
                      <span className="text-3xl font-semibold">{metric.value}</span>
                      <span className="pb-1 text-sm text-muted-foreground">{metric.unit}</span>
                    </div>
                  </div>
                  <div className={`rounded-2xl bg-gradient-to-br ${metric.accent} p-3 shadow-[0_10px_30px_rgba(0,0,0,0.3)]`}>
                    <Icon size={20} className="text-white" />
                  </div>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${metric.accent} transition-all duration-1000`}
                    style={{ width: `${metric.progress}%` }}
                  />
                </div>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">{metric.note}</p>
              </article>
            );
          })}
        </section>

        <section className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
          <article className="rounded-[28px] border border-white/10 bg-card/75 p-6 shadow-[0_20px_50px_rgba(0,0,0,0.25)] backdrop-blur-md slide-up">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm uppercase tracking-[0.22em] text-muted-foreground">
                  Color system
                </p>
                <h2 className="mt-2 text-2xl font-semibold">High-contrast gradients with purpose</h2>
              </div>
              <div className="hidden rounded-full border border-white/10 bg-white/5 p-3 sm:block">
                <Palette size={20} className="text-fuchsia-300" />
              </div>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {palette.map((item, index) => (
                <div
                  key={item.name}
                  className="group overflow-hidden rounded-[22px] border border-white/10 bg-white/[0.05] p-4 transition-all duration-300 hover:-translate-y-1 hover:bg-white/[0.08]"
                  style={{ animationDelay: `${index * 0.05}s` }}
                >
                  <div className={`h-24 rounded-[18px] bg-gradient-to-br ${item.gradient} shadow-[0_20px_45px_rgba(0,0,0,0.25)]`} />
                  <div className="mt-4 flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{item.name}</p>
                      <p className="text-sm text-muted-foreground">{item.usage}</p>
                    </div>
                    <span className="rounded-full border border-white/10 bg-white/5 px-2 py-1 font-mono text-xs text-foreground/80">
                      {item.value}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </article>

          <article className="rounded-[28px] border border-white/10 bg-card/75 p-6 shadow-[0_20px_50px_rgba(0,0,0,0.25)] backdrop-blur-md slide-up">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm uppercase tracking-[0.22em] text-muted-foreground">
                  Live review
                </p>
                <h2 className="mt-2 text-2xl font-semibold">Signals worth attention</h2>
              </div>
              <div className="rounded-full bg-white/5 p-3">
                <BrainCircuit size={20} className="text-cyan-300" />
              </div>
            </div>

            <div className="mt-6 space-y-3">
              {reviewItems.map((item, index) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="flex items-center gap-4 rounded-[20px] border border-white/10 bg-white/5 p-4"
                    style={{ animationDelay: `${index * 0.06}s` }}
                  >
                    <div className={`rounded-2xl bg-gradient-to-br ${item.tone} p-3 shadow-[0_12px_30px_rgba(0,0,0,0.25)]`}>
                      <Icon size={18} className="text-white" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-medium">{item.label}</p>
                        <span className="text-sm font-semibold text-foreground/90">{item.value}</span>
                      </div>
                      <p className="mt-1 text-sm leading-6 text-muted-foreground">{item.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </article>
        </section>

        <section className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
          <article className="rounded-[28px] border border-white/10 bg-card/75 p-6 shadow-[0_20px_50px_rgba(0,0,0,0.25)] backdrop-blur-md slide-up">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm uppercase tracking-[0.22em] text-muted-foreground">
                  Motion tokens
                </p>
                <h2 className="mt-2 text-2xl font-semibold">Deliberate animation, not decoration</h2>
              </div>
              <div className="rounded-full bg-white/5 p-3">
                <Sparkles size={20} className="text-amber-300" />
              </div>
            </div>

            <div className="mt-6 space-y-3">
              {motionTokens.map((token, index) => (
                <div
                  key={token.label}
                  className="rounded-[20px] border border-white/10 bg-white/5 p-4"
                  style={{ animationDelay: `${index * 0.05}s` }}
                >
                  <div className="flex items-center justify-between gap-4">
                    <p className="font-medium">{token.label}</p>
                    <span className="rounded-full bg-gradient-to-r from-fuchsia-500/20 to-cyan-400/20 px-3 py-1 font-mono text-xs">
                      {token.value}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{token.detail}</p>
                </div>
              ))}
            </div>
          </article>

          <article className="rounded-[28px] border border-white/10 bg-card/75 p-6 shadow-[0_20px_50px_rgba(0,0,0,0.25)] backdrop-blur-md slide-up">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm uppercase tracking-[0.22em] text-muted-foreground">
                  Accessibility
                </p>
                <h2 className="mt-2 text-2xl font-semibold">Checks that keep the system usable</h2>
              </div>
              <div className="rounded-full bg-white/5 p-3">
                <Accessibility size={20} className="text-emerald-300" />
              </div>
            </div>

            <div className="mt-6 space-y-3">
              {accessibilityTokens.map((token, index) => (
                <div
                  key={token.label}
                  className="rounded-[20px] border border-white/10 bg-white/5 p-4"
                  style={{ animationDelay: `${index * 0.05}s` }}
                >
                  <div className="flex items-center justify-between gap-4">
                    <p className="font-medium">{token.label}</p>
                    <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 font-mono text-xs text-emerald-200">
                      {token.value}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{token.detail}</p>
                </div>
              ))}
            </div>
          </article>
        </section>

        <section className="rounded-[28px] border border-white/10 bg-card/75 p-6 shadow-[0_20px_50px_rgba(0,0,0,0.25)] backdrop-blur-md slide-up">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
                <p className="text-sm uppercase tracking-[0.22em] text-muted-foreground">
                  System overview
                </p>
              <h2 className="mt-2 text-2xl font-semibold">What the live data is saying</h2>
            </div>
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-foreground/85 transition-all hover:border-white/20 hover:bg-white/10"
              onClick={() => setActiveFocus('all')}
            >
              Reset focus
              <ArrowUpRight size={16} />
            </button>
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="rounded-[24px] border border-white/10 bg-[linear-gradient(135deg,rgba(139,92,246,0.18),rgba(6,182,212,0.10),rgba(255,255,255,0.04))] p-5">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-white/10 p-3">
                  <MonitorSmartphone size={20} className="text-white" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Current view</p>
                  <p className="text-lg font-semibold">{heroState.badge}</p>
                </div>
              </div>
              <p className="mt-4 text-sm leading-7 text-foreground/80">{activeInsight}</p>
              <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Live refresh cadence</span>
                  <span className="font-medium">{loading ? 'Syncing...' : 'Every 2.2s'}</span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 via-cyan-400 to-emerald-400 transition-all duration-700"
                    style={{ width: `${58 + (tick % 34)}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {metricCards.map((metric, index) => {
                const Icon = metric.icon;
                const value = metric.base + Math.round(Math.sin((tick + index) / 1.7) * metric.swing);
                return (
                  <div
                    key={metric.id}
                    className="flex items-center gap-4 rounded-[22px] border border-white/10 bg-white/5 p-4"
                  >
                    <div className={`rounded-2xl bg-gradient-to-br ${metric.accent} p-3`}>
                      <Icon size={18} className="text-white" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-medium">{metric.label}</p>
                        <span className="font-mono text-sm text-foreground/80">
                          {value}
                          {metric.unit}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{formatChange((tick % 3) - 1)}</span>
                        <span>{metric.note}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      <BottomNav />
    </div>
  );
}

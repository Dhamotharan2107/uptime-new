import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  ArrowRight,
  Bell,
  Bot,
  CheckCircle2,
  Clock,
  Code2,
  Database,
  FolderOpen,
  GitBranch,
  Globe,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
  MonitorCheck,
  Radio,
  Send,
  Server,
  Shield,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import logoUrl from '../../assets/logoData';

const features = [
  {
    icon: Server,
    title: 'Monitor everything',
    text: 'HTTP, SSL, ports, DNS, ping, UDP and server heartbeats — all in one live, clean view.',
    tag: 'Uptime',
    accent: 'from-[#ef4444] to-[#f97316]',
  },
  {
    icon: Bell,
    title: 'Alerts that matter',
    text: 'Telegram alerts for downtime, recovery and security events — with zero noise.',
    tag: 'Notifications',
    accent: 'from-[#f97316] to-[#f59e0b]',
  },
  {
    icon: LockKeyhole,
    title: 'Vault for secrets',
    text: 'Passwords, API keys and recovery codes protected with built-in encryption.',
    tag: 'Vault',
    accent: 'from-[#6366f1] to-[#8b5cf6]',
  },
  {
    icon: ShieldCheck,
    title: 'Built-in 2FA',
    text: 'One-tap TOTP codes right beside your credentials. No separate app needed.',
    tag: 'Authenticator',
    accent: 'from-[#8b5cf6] to-[#ec4899]',
  },
  {
    icon: FolderOpen,
    title: 'Storage in your bucket',
    text: 'Browse, upload, search and share files in your own Hugging Face bucket — drag, drop and done.',
    tag: 'OpenHTML',
    accent: 'from-[#0ea5e9] to-[#6366f1]',
  },
  {
    icon: Globe,
    title: 'Publish websites instantly',
    text: 'Drop an index.html in websites/ and it is live at a public link like /you/mysite/. No build step, no redeploy.',
    tag: 'Websites',
    accent: 'from-[#ec4899] to-[#f97316]',
  },
  {
    icon: Code2,
    title: 'Open source, self-hosted',
    text: 'Your data stays on your server. No pricing pages, no client limits, no vendor lock-in.',
    tag: 'Freedom',
    accent: 'from-[#0ea5e9] to-[#6366f1]',
  },
];

const steps = [
  {
    step: '01',
    title: 'Create your account',
    text: 'Register in seconds — no credit card, no plan, no limits.',
  },
  {
    step: '02',
    title: 'Add what matters',
    text: 'Save credentials, add monitors, pair 2FA, store files, publish websites and connect Telegram.',
  },
  {
    step: '03',
    title: 'Relax — we watch it',
    text: 'OpenTrack tracks everything and pings you only when something needs you.',
  },
];

const compareRows = [
  ['Pricing', 'Public pages, tier limits', 'Free & open source'],
  ['Client count limits', 'Locked behind plans', 'No limits'],
  ['Your data', 'Stored in vendor systems', 'Stored on your server'],
  ['Source code', 'Closed or partial', 'Open source'],
  ['File storage & websites', 'Separate subscriptions', 'Built in — on your bucket'],
  ['Deployment', 'Vendor-managed', 'Self-hosted'],
];

const monitors = [
  { icon: MonitorCheck, name: 'API gateway', meta: 'HTTP · uptime 99.98%', status: 'UP', tone: 'success' },
  { icon: Globe, name: 'uptimewatch.app', meta: 'HTTPS · 212 ms', status: 'Fast', tone: 'orange' },
  { icon: ShieldCheck, name: 'SSL certificate', meta: 'Renews in 23 days', status: 'OK', tone: 'amber' },
  { icon: Server, name: 'Frankfurt node', meta: 'RAM 42% · CPU 18%', status: 'Live', tone: 'cool' },
];

const toneStyles: Record<string, string> = {
  success: 'bg-emerald-500/12 text-emerald-500',
  orange: 'bg-orange-500/12 text-orange-500',
  amber: 'bg-amber-500/12 text-amber-500',
  cool: 'bg-indigo-500/12 text-indigo-400',
};

const ticker = ['HTTP', 'SSL', 'TCP', 'UDP', 'DNS', 'PING', 'HEARTBEAT', 'TELEGRAM ALERTS', '2FA TOTP', 'ENCRYPTED VAULT', 'BUCKET STORAGE', 'WEBSITE HOSTING', 'MCP SERVER'];

export default function Landing() {
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-background text-foreground">
      {/* ── Ambient background ── */}
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute inset-0 bg-grid opacity-60 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
        <div className="absolute -top-40 left-[-10%] h-[32rem] w-[32rem] rounded-full bg-[#ef4444]/15 blur-[130px] aurora-shift" />
        <div className="absolute right-[-10%] top-[-8rem] h-[28rem] w-[28rem] rounded-full bg-[#f97316]/12 blur-[130px] aurora-shift" style={{ animationDelay: '3s' }} />
        <div className="absolute left-1/3 top-[38rem] h-[26rem] w-[26rem] rounded-full bg-[#6366f1]/12 blur-[140px] aurora-shift" style={{ animationDelay: '6s' }} />
      </div>

      {/* ── Header ── */}
      <header className={`sticky top-0 z-40 glass transition-shadow duration-300 ${scrolled ? 'shadow-[0_12px_40px_-12px_rgba(0,0,0,0.45)]' : ''}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 md:px-8">
          <a href="#top" className="flex items-center gap-3">
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center">
              <span className="absolute inset-0 rounded-2xl gradient-brand opacity-90 blur-[10px]" />
              <img src={logoUrl} alt="OpenTrack logo" className="relative h-10 w-10 rounded-2xl object-cover ring-1 ring-white/15" />
            </span>
            <span className="hidden min-[380px]:block">
              <span className="block text-sm font-extrabold tracking-tight">OpenTrack</span>
              <span className="block text-[11px] font-medium text-muted-foreground">Free &amp; open source</span>
            </span>
          </a>

          <nav className="hidden items-center gap-1 rounded-full border border-border bg-card/60 p-1 text-sm font-semibold text-muted-foreground md:flex">
            <a href="#features" className="rounded-full px-4 py-2 transition-colors hover:bg-secondary hover:text-foreground">Features</a>
            <a href="#storage" className="rounded-full px-4 py-2 transition-colors hover:bg-secondary hover:text-foreground">Storage</a>
            <a href="#how" className="rounded-full px-4 py-2 transition-colors hover:bg-secondary hover:text-foreground">How it works</a>
            <a href="#compare" className="rounded-full px-4 py-2 transition-colors hover:bg-secondary hover:text-foreground">Why us</a>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="rounded-xl border border-border bg-card px-3.5 py-2 text-sm font-bold text-foreground transition-colors hover:bg-secondary"
            >
              Log in
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-1.5 rounded-xl gradient-brand px-3.5 py-2 text-sm font-bold text-white shadow-glow transition-all hover:-translate-y-0.5"
            >
              Get started
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </header>

      <main id="top" className="relative z-10 mx-auto max-w-6xl px-5 md:px-8">
        {/* ───────── HERO ───────── */}
        <section className="grid items-center gap-12 pb-16 pt-14 md:pt-20 lg:grid-cols-[1.02fr_0.98fr]">
          <div className="space-y-7 reveal-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 py-1 pl-1 pr-3 text-xs font-bold text-muted-foreground shadow-sm backdrop-blur">
              <span className="inline-flex items-center gap-1 rounded-full gradient-brand px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                <Sparkles size={10} /> New
              </span>
              Storage, Websites &amp; MCP — powered by OpenHTML
            </div>

            <h1 className="max-w-2xl text-[2.65rem] font-black leading-[1.02] tracking-[-0.045em] sm:text-6xl lg:text-[4.25rem]">
              Watch everything.
              <br />
              <span className="text-gradient-brand animate-gradient-x">Miss nothing.</span>
            </h1>

            <p className="max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
              OpenTrack keeps your <strong className="font-bold text-foreground">sites online</strong>, your{' '}
              <strong className="font-bold text-foreground">passwords safe</strong>, your{' '}
              <strong className="font-bold text-foreground">files in your own bucket</strong> and your{' '}
              <strong className="font-bold text-foreground">websites published</strong> — from one beautiful,
              self-hosted workspace.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => navigate('/register')}
                className="btn-shine group inline-flex items-center gap-2 rounded-2xl gradient-brand px-6 py-3.5 text-sm font-bold text-white shadow-glow transition-all hover:-translate-y-0.5"
              >
                Start free — it takes seconds
                <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
              </button>
              <a
                href="#features"
                className="inline-flex items-center gap-2 rounded-2xl border border-border bg-card/80 px-6 py-3.5 text-sm font-bold text-foreground backdrop-blur transition-colors hover:bg-secondary"
              >
                See what&apos;s inside
              </a>
            </div>

            <div className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] font-medium text-muted-foreground">
              {['No pricing page', 'No client limits', 'No vendor lock-in', 'Your bucket, your files'].map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-emerald-500" />
                  {t}
                </span>
              ))}
            </div>
          </div>

          {/* Product mockup */}
          <div className="relative reveal-up" style={{ animationDelay: '0.12s' }}>
            <div className="absolute -inset-8 rounded-[44px] bg-gradient-to-tr from-[#ef4444]/20 via-[#f97316]/10 to-[#6366f1]/20 blur-3xl" />

            <div className="relative overflow-hidden rounded-[28px] border border-border bg-card shadow-[0_30px_80px_-24px_rgba(0,0,0,0.55)]">
              {/* Browser chrome */}
              <div className="flex items-center gap-3 border-b border-border bg-secondary/40 px-4 py-3">
                <div className="flex gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#ef4444]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#f59e0b]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#22c55e]" />
                </div>
                <div className="mx-auto flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1 text-[10px] font-semibold text-muted-foreground">
                  <LockKeyhole size={10} className="text-emerald-500" />
                  app.opentrack.local/dashboard
                </div>
                <div className="w-10" />
              </div>

              <div className="p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl gradient-brand text-[11px] font-black text-white shadow-glow">
                      D
                    </div>
                    <div>
                      <div className="text-sm font-extrabold leading-tight">Good evening, Dhamu</div>
                      <div className="text-[10px] font-medium text-muted-foreground">Everything looks calm today</div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-1 text-[10px] font-bold text-emerald-500">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                    All systems live
                  </span>
                </div>

                {/* Mini stats */}
                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  {[
                    { label: 'Security score', value: '94', tone: 'text-orange-500', bg: 'bg-orange-500/10', sub: 'Excellent' },
                    { label: 'Vault entries', value: '42', tone: 'text-indigo-400', bg: 'bg-indigo-500/10', sub: 'Encrypted' },
                    { label: '2FA active', value: '12', tone: 'text-emerald-500', bg: 'bg-emerald-500/10', sub: 'Protected' },
                  ].map((s) => (
                    <div key={s.label} className={`rounded-2xl border border-border ${s.bg} px-3 py-2.5`}>
                      <div className={`text-xl font-black leading-none tabular-nums ${s.tone}`}>{s.value}</div>
                      <div className="mt-1.5 text-[10px] font-bold text-foreground">{s.label}</div>
                      <div className="text-[9px] font-medium text-muted-foreground">{s.sub}</div>
                    </div>
                  ))}
                </div>

                {/* Monitor list */}
                <div className="mt-4 space-y-2">
                  {monitors.map((m) => {
                    const Icon = m.icon;
                    return (
                      <div key={m.name} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/35 px-3.5 py-2.5">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-card text-primary shadow-sm">
                            <Icon size={15} />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-bold">{m.name}</div>
                            <div className="truncate text-[10px] font-medium text-muted-foreground">{m.meta}</div>
                          </div>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${toneStyles[m.tone]}`}>
                          {m.status}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Vault footer */}
                <div className="mt-3 flex items-center gap-3 rounded-2xl border border-border bg-secondary/35 px-3.5 py-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-400">
                    <KeyRound size={15} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-bold">Vault</div>
                    <div className="truncate text-[10px] font-medium text-muted-foreground">42 credentials stored encrypted</div>
                  </div>
                  <div className="flex -space-x-1.5">
                    {['K', 'A', 'S'].map((c, i) => (
                      <span
                        key={c}
                        className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-card text-[9px] font-black text-white"
                        style={{ backgroundColor: ['#ef4444', '#f97316', '#6366f1'][i] }}
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Storage + Websites tiles */}
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <div className="flex items-center gap-2.5 rounded-2xl border border-border bg-secondary/35 px-3.5 py-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/12 text-sky-400">
                      <FolderOpen size={15} />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-bold">Storage</div>
                      <div className="truncate text-[10px] font-medium text-muted-foreground">HF bucket · drag &amp; drop</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-2xl border border-border bg-secondary/35 px-3.5 py-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-pink-500/12 text-pink-400">
                      <Globe size={15} />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-bold">Websites</div>
                      <div className="truncate text-[10px] font-medium text-muted-foreground">Live at /you/… links</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Floating alert card */}
            <div className="absolute -right-2 -top-5 flex items-center gap-2.5 rounded-2xl border border-border bg-card/95 px-3.5 py-2.5 shadow-xl backdrop-blur float-animation sm:-right-5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
                <Bell size={15} />
              </div>
              <div>
                <div className="text-xs font-extrabold">Alert resolved</div>
                <div className="text-[10px] font-medium text-muted-foreground">site recovered · 1 min ago</div>
              </div>
            </div>

            {/* Floating 2FA card */}
            <div
              className="absolute -bottom-6 -left-2 flex items-center gap-2.5 rounded-2xl border border-border bg-card/95 px-3.5 py-2.5 shadow-xl backdrop-blur float-animation sm:-left-6"
              style={{ animationDelay: '1.5s' }}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-400">
                <ShieldCheck size={15} />
              </div>
              <div>
                <div className="text-xs font-extrabold">2FA code ready</div>
                <div className="text-[10px] font-mono font-semibold text-muted-foreground">482 159</div>
              </div>
            </div>
          </div>
        </section>

        {/* ───────── TICKER ───────── */}
        <section className="relative overflow-hidden rounded-2xl border border-border bg-card/60 py-3 backdrop-blur">
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-background to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-background to-transparent" />
          <div className="flex w-max marquee-track items-center gap-3">
            {[...ticker, ...ticker].map((t, i) => (
              <span key={`${t}-${i}`} className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
                <span className={`h-1.5 w-1.5 rounded-full ${i % 3 === 0 ? 'bg-[#ef4444]' : i % 3 === 1 ? 'bg-[#f97316]' : 'bg-[#6366f1]'}`} />
                {t}
              </span>
            ))}
          </div>
        </section>

        {/* ───────── STAT STRIP ───────── */}
        <section className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[28px] border border-border bg-border sm:grid-cols-4">
          {[
            { value: '7+', label: 'monitor types' },
            { value: '100%', label: 'your data, your server' },
            { value: '$0', label: 'forever, open source' },
            { value: '1', label: 'workspace for all of it' },
          ].map((s) => (
            <div key={s.label} className="bg-card px-4 py-6 text-center">
              <div className="text-3xl font-black tracking-tight text-gradient-brand md:text-4xl">{s.value}</div>
              <div className="mt-1.5 text-xs font-semibold text-muted-foreground">{s.label}</div>
            </div>
          ))}
        </section>

        {/* ───────── FEATURES ───────── */}
        <section id="features" className="scroll-mt-24 pt-24">
          <div className="mx-auto max-w-2xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              <Zap size={12} className="text-primary" />
              Everything in one place
            </div>
            <h2 className="mt-4 text-3xl font-black tracking-[-0.04em] sm:text-4xl md:text-[2.75rem]">
              Seven tools. One workspace.{' '}
              <span className="text-gradient-cool">Zero clutter.</span>
            </h2>
            <p className="mt-4 text-base leading-7 text-muted-foreground">
              Stop juggling tabs and subscriptions. OpenTrack bundles the security essentials into one
              friendly, self-hosted interface.
            </p>
          </div>

          <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {features.map((f, i) => {
              const Icon = f.icon;
              const wide = i === 0 || i === 6;
              return (
                <div
                  key={f.title}
                  className={`group relative overflow-hidden rounded-[26px] border border-border bg-card p-6 shadow-[var(--shadow-card)] transition-all hover:-translate-y-1 hover:border-primary/30 ${wide ? 'lg:col-span-2' : ''}`}
                >
                  <div className={`pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-gradient-to-br ${f.accent} opacity-10 blur-3xl transition-opacity group-hover:opacity-25`} />
                  <div className="relative flex items-start justify-between gap-4">
                    <div className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${f.accent} text-white shadow-lg transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110`}>
                      <Icon size={22} />
                    </div>
                    <span className="rounded-full border border-border bg-secondary/70 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
                      {f.tag}
                    </span>
                  </div>
                  <h3 className="relative mt-5 text-lg font-extrabold tracking-tight">{f.title}</h3>
                  <p className="relative mt-2 max-w-md text-sm leading-6 text-muted-foreground">{f.text}</p>

                  {i === 0 && (
                    <div className="relative mt-5 flex flex-wrap gap-2">
                      {['HTTP', 'SSL', 'DNS', 'TCP', 'UDP', 'PING', 'HEARTBEAT'].map((chip) => (
                        <span key={chip} className="rounded-lg border border-border bg-secondary/60 px-2.5 py-1 font-mono text-[10px] font-bold text-muted-foreground transition-colors group-hover:border-primary/25 group-hover:text-foreground">
                          {chip}
                        </span>
                      ))}
                    </div>
                  )}
                  {i === 6 && (
                    <div className="relative mt-5 flex flex-wrap items-center gap-2 text-[11px] font-bold text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-2.5 py-1"><Terminal size={12} className="text-indigo-400" /> Docker ready</span>
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-2.5 py-1"><Database size={12} className="text-orange-500" /> SQLite / Postgres</span>
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-2.5 py-1"><Clock size={12} className="text-primary" /> Cron friendly</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* ───────── STORAGE + WEBSITES + MCP SHOWCASE ───────── */}
        <section id="storage" className="scroll-mt-24 pt-24">
          <div className="grid items-center gap-10 lg:grid-cols-[0.95fr_1.05fr]">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                <FolderOpen size={12} className="text-primary" />
                OpenHTML, inside OpenTrack
              </div>
              <h2 className="mt-4 text-3xl font-black tracking-[-0.04em] sm:text-4xl">
                Your bucket is now a{' '}
                <span className="text-gradient-brand">file manager &amp; website host.</span>
              </h2>
              <p className="mt-4 max-w-md text-base leading-7 text-muted-foreground">
                The OpenHTML experience from <span className="font-semibold text-foreground">opendrap/openhtml</span> now
                lives here — same bucket, same login, sandboxed public links.
              </p>
              <ul className="mt-6 space-y-3.5">
                {[
                  { icon: FolderOpen, title: 'Browse, upload & search', text: 'Drag-and-drop files or whole folders into your Hugging Face bucket, organised per user.' },
                  { icon: Globe, title: 'index.html = live website', text: 'Any folder under websites/ with an index.html gets a public link like /you/websites/mysite/ — CSS, JS and images just working.' },
                  { icon: ShieldCheck, title: 'Private by default, public by choice', text: 'Storage stays behind your login. Published sites run sandboxed, so their scripts can’t touch your session.' },
                  { icon: Bot, title: 'MCP server for AI clients', text: 'Opencode, Claude Code, Cursor and VS Code can list, read, upload and publish through /api/mcp — OAuth 2.1 or a personal token.' },
                ].map((row) => {
                  const Icon = row.icon;
                  return (
                    <li key={row.title} className="flex gap-3.5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl gradient-brand text-white shadow-glow">
                        <Icon size={17} />
                      </span>
                      <span>
                        <span className="block text-sm font-extrabold">{row.title}</span>
                        <span className="mt-0.5 block text-sm leading-relaxed text-muted-foreground">{row.text}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
              <button
                onClick={() => navigate('/register')}
                className="btn-shine group mt-8 inline-flex items-center gap-2 rounded-2xl gradient-brand px-5 py-3 text-sm font-bold text-white shadow-glow transition-all hover:-translate-y-0.5"
              >
                Open your bucket
                <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>

            {/* Bucket mockup */}
            <div className="relative">
              <div className="absolute -inset-6 rounded-[40px] bg-gradient-to-tr from-[#0ea5e9]/20 via-transparent to-[#ec4899]/20 blur-3xl" />
              <div className="relative overflow-hidden rounded-[28px] border border-border bg-card shadow-[0_30px_80px_-24px_rgba(0,0,0,0.55)]">
                <div className="flex items-center gap-3 border-b border-border bg-secondary/40 px-4 py-3">
                  <div className="flex gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#ef4444]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#f59e0b]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#22c55e]" />
                  </div>
                  <div className="mx-auto flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1 font-mono text-[10px] font-semibold text-muted-foreground">
                    HF bucket · OpenTrack bucket · /storage
                  </div>
                  <div className="w-10" />
                </div>
                <div className="space-y-2 p-4 sm:p-5">
                  {[
                    { icon: FolderOpen, name: 'websites/', meta: '3 sites published', tone: 'bg-amber-500/15 text-amber-500' },
                    { icon: FolderOpen, name: 'docs/', meta: '12 files', tone: 'bg-amber-500/15 text-amber-500' },
                    { icon: Code2, name: 'index.html', meta: 'websites/mysite · 4.2 KB', tone: 'bg-sky-500/15 text-sky-400' },
                    { icon: Database, name: 'backup-2026-12-26.json', meta: 'Database backup', tone: 'bg-emerald-500/15 text-emerald-500' },
                  ].map((row) => {
                    const Icon = row.icon;
                    return (
                      <div key={row.name} className="flex items-center gap-3 rounded-2xl border border-border bg-secondary/35 px-3.5 py-2.5">
                        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${row.tone}`}><Icon size={15} /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-mono text-[13px] font-bold">{row.name}</span>
                          <span className="block truncate text-[10px] font-medium text-muted-foreground">{row.meta}</span>
                        </span>
                      </div>
                    );
                  })}
                  <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-3">
                    <Globe size={16} className="shrink-0 text-emerald-500" />
                    <span className="min-w-0 flex-1 truncate font-mono text-[11px] font-bold text-emerald-500">/you/websites/mysite/</span>
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wide text-white">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> Live
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-2xl border border-border bg-secondary/35 px-3.5 py-2.5">
                    <Bot size={16} className="shrink-0 text-violet-400" />
                    <span className="min-w-0 flex-1 truncate font-mono text-[11px] font-bold">POST /api/mcp</span>
                    <span className="shrink-0 rounded-full bg-violet-500/15 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wide text-violet-400">16 tools · OAuth</span>
                  </div>
                </div>
              </div>
              <div className="absolute -bottom-5 -right-2 flex items-center gap-2.5 rounded-2xl border border-border bg-card/95 px-3.5 py-2.5 shadow-xl backdrop-blur float-animation sm:-right-4">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-pink-500/15 text-pink-500">
                  <Globe size={15} />
                </div>
                <div>
                  <div className="text-xs font-extrabold">Website published</div>
                  <div className="text-[10px] font-medium text-muted-foreground">link copied · 2s ago</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ───────── HOW IT WORKS ───────── */}
        <section id="how" className="scroll-mt-24 pt-24">
          <div className="mx-auto max-w-2xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              <GitBranch size={12} className="text-primary" />
              Simple by design
            </div>
            <h2 className="mt-4 text-3xl font-black tracking-[-0.04em] sm:text-4xl">
              Set up in under a minute
            </h2>
            <p className="mt-3 text-base leading-7 text-muted-foreground">
              No onboarding calls, no billing setup, no complicated config files.
            </p>
          </div>

          <div className="relative mt-12 grid gap-4 md:grid-cols-3">
            <div className="pointer-events-none absolute left-[16%] right-[16%] top-10 hidden border-t-2 border-dashed border-border md:block" />
            {steps.map((s, i) => (
              <div
                key={s.step}
                className="relative rounded-[26px] border border-border bg-card p-6 shadow-[var(--shadow-card)] reveal-up"
                style={{ animationDelay: `${i * 0.08}s` }}
              >
                <div className="relative z-10 flex h-14 w-14 items-center justify-center rounded-2xl gradient-brand text-lg font-black text-white shadow-glow">
                  {s.step}
                </div>
                <h3 className="mt-5 text-lg font-extrabold">{s.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{s.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ───────── COMPARISON ───────── */}
        <section id="compare" className="scroll-mt-24 pt-24">
          <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                <Shield size={12} className="text-primary" />
                Why people switch
              </div>
              <h2 className="mt-4 text-3xl font-black tracking-[-0.04em] sm:text-4xl">
                Less noise,
                <br />
                <span className="text-gradient-cool">more control.</span>
              </h2>
              <p className="mt-4 max-w-md text-base leading-7 text-muted-foreground">
                Typical security tools start with pricing pages and feature tiers. OpenTrack starts with
                what you actually need — and keeps it on your own server.
              </p>
              <button
                onClick={() => navigate('/register')}
                className="btn-shine mt-7 inline-flex items-center gap-2 rounded-2xl gradient-brand px-5 py-3 text-sm font-bold text-white shadow-glow transition-all hover:-translate-y-0.5"
              >
                Try it free
                <ArrowRight size={15} />
              </button>
            </div>

            <div className="overflow-hidden rounded-[28px] border border-border bg-card shadow-[var(--shadow-card)]">
              <div className="grid grid-cols-[1.05fr_1fr_1fr] items-center gap-3 bg-secondary/50 px-5 py-4 text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-foreground md:px-6">
                <div />
                <div>Typical tools</div>
                <div className="inline-flex items-center gap-1.5 text-primary">
                  <Sparkles size={12} /> OpenTrack
                </div>
              </div>
              {compareRows.map((row, idx) => (
                <div
                  key={row[0]}
                  className={`grid grid-cols-[1.05fr_1fr_1fr] items-center gap-3 px-5 py-4 text-sm md:px-6 ${
                    idx !== compareRows.length - 1 ? 'border-b border-border' : ''
                  }`}
                >
                  <div className="font-bold text-foreground">{row[0]}</div>
                  <div className="text-xs leading-relaxed text-muted-foreground sm:text-sm">{row[1]}</div>
                  <div className="inline-flex items-start gap-1.5 text-xs font-bold leading-relaxed text-primary sm:text-sm">
                    <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
                    {row[2]}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ───────── FINAL CTA ───────── */}
        <section className="relative mt-24 overflow-hidden rounded-[36px] border border-white/10 bg-[#0e1016] p-9 text-center text-white shadow-[0_40px_100px_-30px_rgba(0,0,0,0.7)] md:p-16">
          <div className="pointer-events-none absolute inset-0 bg-grid opacity-70" />
          <div className="pointer-events-none absolute -left-20 top-0 h-72 w-72 rounded-full bg-[#ef4444]/35 blur-[100px]" />
          <div className="pointer-events-none absolute -right-16 bottom-0 h-72 w-72 rounded-full bg-[#6366f1]/35 blur-[100px]" />
          <div className="pointer-events-none absolute left-1/2 top-0 h-56 w-[36rem] -translate-x-1/2 rounded-full bg-[#f97316]/20 blur-[100px]" />
          <div className="relative mx-auto max-w-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl gradient-brand text-white shadow-glow">
              <Send size={22} />
            </div>
            <h2 className="mt-6 text-3xl font-black tracking-[-0.04em] sm:text-4xl md:text-5xl">
              Your security shouldn&apos;t wait for a plan.
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-base leading-7 text-white/65">
              Create your account and get monitoring, a credential vault, 2FA, bucket storage, published
              websites, MCP for AI clients and alerts — free, forever, on your own hardware.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => navigate('/register')}
                className="inline-flex items-center gap-2 rounded-2xl bg-white px-7 py-3.5 text-sm font-extrabold text-[#0e1016] shadow-xl transition-all hover:-translate-y-0.5 hover:bg-white/90"
              >
                Start free now
                <ArrowRight size={16} />
              </button>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-6 py-3.5 text-sm font-bold text-white backdrop-blur transition-colors hover:bg-white/10"
              >
                I already have an account
              </Link>
            </div>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold text-white/55">
              <span className="inline-flex items-center gap-1.5"><Radio size={13} className="text-emerald-400" /> Self-hosted</span>
              <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} className="text-orange-400" /> Open source</span>
              <span className="inline-flex items-center gap-1.5"><LayoutDashboard size={13} className="text-indigo-400" /> No limits</span>
            </div>
          </div>
        </section>
      </main>

      {/* ───────── FOOTER ───────── */}
      <footer className="relative z-10 mt-16 border-t border-border/70">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-muted-foreground md:flex-row md:px-8">
          <div className="flex items-center gap-2.5">
            <img src={logoUrl} alt="OpenTrack" className="h-8 w-8 rounded-xl object-cover ring-1 ring-white/10" />
            <div>
              <div className="text-sm font-extrabold text-foreground">OpenTrack</div>
              <div className="text-[11px] font-medium">by OpenDrap</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium">
            <a href="#features" className="transition-colors hover:text-foreground">Features</a>
            <a href="#storage" className="transition-colors hover:text-foreground">Storage &amp; Websites</a>
            <a href="#how" className="transition-colors hover:text-foreground">How it works</a>
            <a href="#compare" className="transition-colors hover:text-foreground">Why us</a>
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <Code2 size={13} className="text-primary" />
              Free &amp; open source
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

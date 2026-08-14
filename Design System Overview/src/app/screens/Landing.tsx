import { Link, useNavigate } from 'react-router';
import {
  ArrowRight, Bell, CheckCircle2, Database, FileText, GitBranch, Globe,
  HeartPulse, Key, LayoutDashboard, LockKeyhole, MonitorCheck, Send, Server,
  Shield, ShieldCheck, Sparkles, Zap,
} from 'lucide-react';
import logoUrl from '../../assets/logoData';

const features = [
  {
    icon: Server,
    title: 'Monitor everything',
    text: 'HTTP, SSL, ports, DNS, ping, UDP, and server heartbeats — all in one clean dashboard.',
  },
  {
    icon: LockKeyhole,
    title: 'Vault for secrets',
    text: 'Passwords, API keys, and recovery codes stored with built-in secure handling.',
  },
  {
    icon: ShieldCheck,
    title: 'Built-in 2FA',
    text: 'One-tap TOTP codes right beside your credentials. No separate app needed.',
  },
  {
    icon: Bell,
    title: 'Alerts that matter',
    text: 'Telegram alerts for downtime, recovery, reminders, and security events — only when needed.',
  },
  {
    icon: HeartPulse,
    title: 'Daily check-ins',
    text: 'Tiny daily security questions keep good habits on track without feeling like work.',
  },
  {
    icon: FileText,
    title: 'Notes & reminders',
    text: 'Jot quick notes with gentle reminders delivered exactly when you want them.',
  },
];

const steps = [
  {
    step: '1',
    title: 'Create your account',
    text: 'Register in seconds — no credit card, no plan, no limits.',
  },
  {
    step: '2',
    title: 'Add what matters',
    text: 'Save credentials, add monitors, pair 2FA, and set reminders.',
  },
  {
    step: '3',
    title: 'Relax — we watch it',
    text: 'UptimeWatch tracks everything and alerts you only when something needs you.',
  },
];

const compareRows = [
  ['Pricing', 'Public pages, tier limits', 'Free & open source'],
  ['Client count limits', 'Locked behind plans', 'No limits'],
  ['Your data', 'Stored in vendor systems', 'Stored on your server'],
  ['Source code', 'Closed or partial', 'Open source'],
  ['Deployment', 'Vendor-managed', 'Self-hosted'],
];

const monitors = [
  { icon: MonitorCheck, name: 'API gateway', meta: 'HTTP · uptime 99.98%', status: 'UP', tone: 'success' },
  { icon: Globe, name: 'uptimewatch.app', meta: 'HTTPS · 212 ms', status: 'Fast', tone: 'info' },
  { icon: ShieldCheck, name: 'SSL certificate', meta: 'Renews in 23 days', status: 'OK', tone: 'warning' },
  { icon: Server, name: 'Frankfurt node', meta: 'RAM 42% · CPU 18%', status: 'Ok', tone: 'info' },
];

const toneStyles: Record<string, string> = {
  success: 'bg-[#00D26A]/15 text-[#00D26A]',
  info: 'bg-[#22D3EE]/15 text-[#22D3EE]',
  warning: 'bg-[#FFB020]/15 text-[#FFB020]',
};

export default function Landing() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background text-foreground scroll-smooth">
      <div className="relative overflow-hidden">
        {/* Ambient background */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_-10%,_rgba(109,74,255,0.28),_transparent_40%),radial-gradient(circle_at_85%_5%,_rgba(34,211,238,0.18),_transparent_35%),linear-gradient(to_bottom,_rgba(255,255,255,0.03),_transparent_35%)]" />
          <div className="absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-primary/25 blur-[110px] aurora-shift" />
          <div className="absolute -top-10 right-10 h-64 w-64 rounded-full bg-cyan-400/20 blur-[100px] aurora-shift" style={{ animationDelay: '4s' }} />
        </div>

        {/* Header */}
        <header className="sticky top-0 z-30 border-b border-border/60 glass">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5 md:px-8">
            <a href="#" className="flex items-center gap-3">
              <img src={logoUrl} alt="UptimeWatch logo" className="h-10 w-10 rounded-xl object-cover shadow-md" />
              <span className="hidden min-[380px]:block">
                <span className="block text-sm font-black tracking-tight">UptimeWatch</span>
                <span className="block text-[11px] text-muted-foreground">Free & open source</span>
              </span>
            </a>

            <nav className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex">
              <a href="#features" className="transition-colors hover:text-foreground">Features</a>
              <a href="#how" className="transition-colors hover:text-foreground">How it works</a>
              <a href="#compare" className="transition-colors hover:text-foreground">Why us</a>
            </nav>

            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-xl border border-border bg-card px-3.5 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
              >
                Log in
              </Link>
              <Link
                to="/register"
                className="rounded-xl bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:-translate-y-0.5 hover:opacity-95"
              >
                Get started
              </Link>
            </div>
          </div>
        </header>

        <main className="relative z-10 mx-auto max-w-6xl px-5 pb-16 md:px-8">
          {/* ───────── HERO ───────── */}
          <section className="grid items-center gap-12 pb-20 pt-14 md:pt-20 lg:grid-cols-[1.02fr_0.98fr]">
            <div className="space-y-7 reveal-up">
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-muted-foreground">
                <Sparkles size={13} className="text-primary" />
                Self-hosted uptime monitoring, vault & alerts
              </div>

              <h1 className="max-w-2xl text-4xl font-black leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
                One app to{' '}
                <span className="bg-gradient-to-r from-[#6D4AFF] to-[#22D3EE] bg-clip-text text-transparent">watch everything</span>{' '}
                that matters.
              </h1>

              <p className="max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
                UptimeWatch keeps your <strong className="font-semibold text-foreground">sites online</strong>, your{' '}
                <strong className="font-semibold text-foreground">passwords safe</strong>, and your{' '}
                <strong className="font-semibold text-foreground">habits on track</strong> — in one simple,
                self-hosted workspace.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => navigate('/register')}
                  className="inline-flex items-center gap-2 rounded-2xl bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:-translate-y-0.5 hover:opacity-95"
                >
                  Start free — it takes seconds
                  <ArrowRight size={16} />
                </button>
                <a
                  href="#features"
                  className="inline-flex items-center gap-2 rounded-2xl border border-border bg-card px-6 py-3.5 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
                >
                  See what's inside
                </a>
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                {['No pricing page', 'No client limits', 'No vendor lock-in'].map((t) => (
                  <span key={t} className="inline-flex items-center gap-1.5">
                    <CheckCircle2 size={15} className="text-success" />
                    {t}
                  </span>
                ))}
              </div>
            </div>

            {/* Live product mockup */}
            <div className="relative reveal-up" style={{ animationDelay: '0.12s' }}>
              <div className="absolute -inset-6 rounded-[36px] bg-primary/10 blur-3xl" />
              <div className="relative rounded-[28px] border border-border bg-card p-5 shadow-2xl glow-pulse">
                {/* Mockup header */}
                <div className="flex items-center justify-between border-b border-border pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <LayoutDashboard size={17} />
                    </div>
                    <div>
                      <div className="text-sm font-bold">Your workspace</div>
                      <div className="text-[11px] text-muted-foreground">Everything live, right now</div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-[11px] font-bold text-success">
                    <span className="h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
                    All systems live
                  </span>
                </div>

                {/* Mini stats */}
                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  {[
                    { label: 'Monitors up', value: '12', color: 'text-success', bg: 'bg-success/10' },
                    { label: 'Alerts open', value: '0', color: 'text-muted-foreground', bg: 'bg-secondary' },
                    { label: 'Security', value: '94', color: 'text-cyan-400', bg: 'bg-cyan-400/10' },
                  ].map((s) => (
                    <div key={s.label} className={`rounded-2xl ${s.bg} px-3 py-2.5`}>
                      <div className={`text-lg font-black leading-none tabular-nums ${s.color}`}>{s.value}</div>
                      <div className="mt-1 text-[10px] font-medium text-muted-foreground">{s.label}</div>
                    </div>
                  ))}
                </div>

                {/* Monitor list */}
                <div className="mt-4 space-y-2">
                  {monitors.map((m) => {
                    const Icon = m.icon;
                    return (
                      <div key={m.name} className="flex items-center justify-between rounded-2xl border border-border bg-secondary/30 px-3.5 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-card text-primary">
                            <Icon size={16} />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold">{m.name}</div>
                            <div className="truncate text-[11px] text-muted-foreground">{m.meta}</div>
                          </div>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${toneStyles[m.tone]}`}>
                          {m.status}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Vault footer */}
                <div className="mt-4 flex items-center gap-3 rounded-2xl border border-border bg-secondary/30 px-3.5 py-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Key size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">Vault</div>
                    <div className="truncate text-[11px] text-muted-foreground">42 credentials stored encrypted</div>
                  </div>
                  <div className="flex -space-x-1.5">
                    {['A', 'B', 'C'].map((c, i) => (
                      <span
                        key={c}
                        className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-card text-[9px] font-bold text-background"
                        style={{ backgroundColor: ['#6D4AFF', '#22D3EE', '#00D26A'][i] }}
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Floating alert card */}
              <div className="absolute -right-3 -top-5 flex items-center gap-2.5 rounded-2xl border border-border bg-card px-3.5 py-2.5 shadow-xl float-animation">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-success/15 text-success">
                  <Bell size={15} />
                </div>
                <div>
                  <div className="text-xs font-bold">Alert sent</div>
                  <div className="text-[10px] text-muted-foreground">site recovered · 1 min ago</div>
                </div>
              </div>

              {/* Floating 2FA card */}
              <div className="absolute -left-4 bottom-10 flex items-center gap-2.5 rounded-2xl border border-border bg-card px-3.5 py-2.5 shadow-xl float-animation" style={{ animationDelay: '1.5s' }}>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <ShieldCheck size={15} />
                </div>
                <div>
                  <div className="text-xs font-bold">2FA code ready</div>
                  <div className="text-[10px] font-mono text-muted-foreground">482 159</div>
                </div>
              </div>
            </div>
          </section>

          {/* ───────── STAT STRIP ───────── */}
          <section className="grid grid-cols-2 gap-4 rounded-[24px] border border-border bg-card p-6 sm:grid-cols-4 md:p-8">
            {[
              { value: '7+', label: 'monitor types' },
              { value: '100%', label: 'your data, your server' },
              { value: '$0', label: 'forever, open source' },
              { value: '1', label: 'app for all of it' },
            ].map((s) => (
              <div key={s.label} className="text-center">
                <div className="bg-gradient-to-r from-[#6D4AFF] to-[#22D3EE] bg-clip-text text-3xl font-black text-transparent md:text-4xl">
                  {s.value}
                </div>
                <div className="mt-1 text-xs font-medium text-muted-foreground md:text-sm">{s.label}</div>
              </div>
            ))}
          </section>

          {/* ───────── FEATURES ───────── */}
          <section id="features" className="scroll-mt-24 pt-20">
            <div className="mx-auto max-w-2xl text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-muted-foreground">
                <Zap size={13} className="text-primary" />
                Everything in one place
              </div>
              <h2 className="mt-4 text-3xl font-black tracking-tight sm:text-4xl">
                Six tools. One dashboard. Zero clutter.
              </h2>
              <p className="mt-3 text-base leading-7 text-muted-foreground">
                Stop juggling tabs and subscriptions. UptimeWatch bundles the security essentials into a single,
                friendly interface.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((f, i) => {
                const Icon = f.icon;
                return (
                  <div
                    key={f.title}
                    className="group rounded-3xl border border-border bg-card p-6 transition-all hover:-translate-y-1 hover:border-primary/30 hover:shadow-xl reveal-up"
                    style={{ animationDelay: `${i * 0.06}s` }}
                  >
                    <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      <Icon size={22} />
                    </div>
                    <h3 className="text-lg font-bold">{f.title}</h3>
                    <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{f.text}</p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* ───────── HOW IT WORKS ───────── */}
          <section id="how" className="scroll-mt-24 pt-20">
            <div className="mx-auto max-w-2xl text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-muted-foreground">
                <GitBranch size={13} className="text-primary" />
                Simple by design
              </div>
              <h2 className="mt-4 text-3xl font-black tracking-tight sm:text-4xl">
                Set up in under a minute
              </h2>
            </div>

            <div className="relative mt-12 grid gap-10 md:grid-cols-3 md:gap-6">
              <div className="absolute left-[16%] right-[16%] top-7 hidden border-t-2 border-dashed border-border md:block" />
              {steps.map((s, i) => (
                <div key={s.step} className="relative text-center reveal-up" style={{ animationDelay: `${i * 0.08}s` }}>
                  <div className="relative z-10 mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-xl font-black text-primary-foreground shadow-lg shadow-primary/30">
                    {s.step}
                  </div>
                  <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
                  <p className="mx-auto mt-1.5 max-w-xs text-sm leading-6 text-muted-foreground">{s.text}</p>
                </div>
              ))}
            </div>
          </section>

          {/* ───────── COMPARISON ───────── */}
          <section id="compare" className="scroll-mt-24 pt-20">
            <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-muted-foreground">
                  <Shield size={13} className="text-primary" />
                  Why people switch
                </div>
                <h2 className="mt-4 text-3xl font-black tracking-tight sm:text-4xl">
                  Less noise, more control
                </h2>
                <p className="mt-3 max-w-md text-base leading-7 text-muted-foreground">
                  Typical security tools start with pricing pages and feature tiers. UptimeWatch starts with
                  what you actually need — and keeps it on your own server.
                </p>
                <button
                  onClick={() => navigate('/register')}
                  className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:-translate-y-0.5 hover:opacity-95"
                >
                  Try it free
                  <ArrowRight size={15} />
                </button>
              </div>

              <div className="overflow-hidden rounded-3xl border border-border bg-card">
                <div className="grid grid-cols-[1.1fr_1fr_1fr] bg-secondary/50 px-5 py-3.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  <div />
                  <div>Typical tools</div>
                  <div className="text-primary">UptimeWatch</div>
                </div>
                {compareRows.map((row, idx) => (
                  <div
                    key={row[0]}
                    className={`grid grid-cols-[1.1fr_1fr_1fr] items-center px-5 py-4 text-sm ${
                      idx !== compareRows.length - 1 ? 'border-b border-border' : ''
                    }`}
                  >
                    <div className="font-semibold text-foreground">{row[0]}</div>
                    <div className="pr-4 text-muted-foreground">{row[1]}</div>
                    <div className="inline-flex items-center gap-1.5 font-semibold text-primary">
                      <CheckCircle2 size={14} />
                      {row[2]}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ───────── FINAL CTA ───────── */}
          <section className="relative mt-24 overflow-hidden rounded-[32px] border border-border bg-card p-10 text-center md:p-16">
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute left-1/2 top-0 h-56 w-[36rem] -translate-x-1/2 rounded-full bg-primary/20 blur-[100px]" />
            </div>
            <div className="relative mx-auto max-w-2xl">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                <Send size={22} />
              </div>
              <h2 className="mt-5 text-3xl font-black tracking-tight sm:text-4xl">
                Your security shouldn't wait for a plan.
              </h2>
              <p className="mt-3 text-base leading-7 text-muted-foreground">
                Create your account and get monitoring, a credential vault, 2FA, and alerts — free, forever,
                on your own hardware.
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={() => navigate('/register')}
                  className="inline-flex items-center gap-2 rounded-2xl bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:-translate-y-0.5 hover:opacity-95"
                >
                  Start free now
                  <ArrowRight size={16} />
                </button>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-2xl border border-border bg-secondary px-6 py-3.5 text-sm font-semibold text-foreground transition-colors hover:bg-card"
                >
                  I already have an account
                </Link>
              </div>
            </div>
          </section>
        </main>

        {/* ───────── FOOTER ───────── */}
        <footer className="border-t border-border/60">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-muted-foreground md:flex-row md:px-8">
            <div className="flex items-center gap-2.5">
              <img src={logoUrl} alt="UptimeWatch" className="h-7 w-7 rounded-lg object-cover" />
              <span className="font-semibold text-foreground">UptimeWatch</span>
            </div>
            <div className="flex items-center gap-2">
              <Database size={14} className="text-primary" />
              Free & open source — run it on your own server
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
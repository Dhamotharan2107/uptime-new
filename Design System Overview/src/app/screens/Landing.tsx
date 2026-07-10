import { Link, useNavigate } from 'react-router';
import { ArrowRight, CheckCircle2, Shield, Sparkles, Globe, LockKeyhole, FileText, GitBranch } from 'lucide-react';
import logoUrl from '../../assets/logoData';

const highlights = [
  {
    icon: Shield,
    title: 'Monitor everything in one place',
    text: 'HTTP, SSL, ports, DNS, ping, UDP, heartbeats, and server health live together in a single dashboard.',
  },
  {
    icon: LockKeyhole,
    title: 'Keep secrets private',
    text: 'Store passwords, API keys, TOTP codes, recovery data, and notes with built-in secure handling.',
  },
  {
    icon: Sparkles,
    title: 'Simple daily workflow',
    text: 'Open, check, and manage things fast without digging through multiple tools or tabs.',
  },
  {
    icon: Globe,
    title: 'Run it yourself',
    text: 'Self-hosted by design, so your data stays under your control instead of inside a paid SaaS.',
  },
];

const sections = [
  'Uptime monitoring for services and servers',
  'Heartbeat-based server alerts',
  'Credential vault for logins and API keys',
  '2FA authenticator support',
  'Telegram alerts and reminders',
  'Backups and audit logs',
  'Daily check-ins and notes',
  'Optional AI security analysis',
];

const compareRows = [
  ['Public pricing pages', 'Needed in many SaaS tools', 'Not here'],
  ['Client count limits', 'Often locked behind plans', 'Not here'],
  ['Your own data', 'Stored in vendor systems', 'Stored on your server'],
  ['Source code access', 'Usually partial or closed', 'Open source'],
  ['Deployment', 'Vendor-managed', 'Self-hosted'],
];

export default function Landing() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(109,74,255,0.18),_transparent_35%),radial-gradient(circle_at_top_right,_rgba(34,211,238,0.12),_transparent_30%),linear-gradient(to_bottom,_rgba(255,255,255,0.03),_transparent_40%)]" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />

        <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5 md:px-8">
          <div className="flex items-center gap-3">
            <img src={logoUrl} alt="UptimeWatch" className="h-11 w-11 rounded-2xl object-cover shadow-md" />
            <div>
              <div className="text-sm font-black tracking-tight">UptimeWatch</div>
              <div className="text-[11px] text-muted-foreground">Free and open source</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              Login
            </Link>
            <Link
              to="/register"
              className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:opacity-95"
            >
              Get Started
            </Link>
          </div>
        </header>

        <main className="relative z-10 mx-auto max-w-6xl px-5 pb-20 pt-8 md:px-8 md:pt-14">
          <section className="grid gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
            <div className="space-y-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-semibold text-muted-foreground">
                <FileText size={12} className="text-primary" />
                Self-hosted uptime monitoring and vault
              </div>
              <div className="space-y-4">
                <h1 className="max-w-2xl text-4xl font-black tracking-tight sm:text-5xl lg:text-6xl">
                  One app for monitoring, secrets, notes, and alerts.
                </h1>
                <p className="max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
                  UptimeWatch helps you track services, servers, credentials, reminders, and security tasks in one place.
                  It is free, open source, and meant to be hosted by you.
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => navigate('/register')}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition-transform hover:-translate-y-0.5"
                >
                  Start free
                  <ArrowRight size={16} />
                </button>
                <button
                  onClick={() => navigate('/login')}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-5 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
                >
                  Sign in
                </button>
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-3 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-success" />
                  No pricing page
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-success" />
                  No client count limits
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-success" />
                  No vendor lock-in
                </div>
              </div>
            </div>

            <div className="relative">
              <div className="absolute -inset-4 rounded-[32px] bg-primary/10 blur-3xl" />
              <div className="relative rounded-[32px] border border-border bg-card p-5 shadow-xl">
                <div className="flex items-center justify-between border-b border-border pb-4">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">What you get</div>
                    <div className="mt-1 text-lg font-black">Everything in one workspace</div>
                  </div>
                  <GitBranch size={18} className="text-primary" />
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {highlights.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.title} className="rounded-2xl border border-border bg-secondary/40 p-4">
                        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                          <Icon size={18} />
                        </div>
                        <div className="text-sm font-bold">{item.title}</div>
                        <div className="mt-1 text-xs leading-5 text-muted-foreground">{item.text}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          <section className="mt-16 grid gap-6 lg:grid-cols-2">
            <div className="rounded-[28px] border border-border bg-card p-6">
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">Included features</div>
              <h2 className="mt-2 text-2xl font-black">Built for practical daily use</h2>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {sections.map((item) => (
                  <div key={item} className="flex items-start gap-2 rounded-2xl border border-border bg-secondary/30 p-3">
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-primary" />
                    <span className="text-sm text-foreground">{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-[28px] border border-border bg-card p-6">
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">How it works</div>
              <h2 className="mt-2 text-2xl font-black">Keep the setup simple</h2>
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl border border-border bg-secondary/30 p-4">
                  <div className="text-sm font-bold">1. Register</div>
                  <p className="mt-1 text-sm text-muted-foreground">Create your account and start with a clean dashboard.</p>
                </div>
                <div className="rounded-2xl border border-border bg-secondary/30 p-4">
                  <div className="text-sm font-bold">2. Add what matters</div>
                  <p className="mt-1 text-sm text-muted-foreground">Add monitors, notes, credentials, daily questions, and servers.</p>
                </div>
                <div className="rounded-2xl border border-border bg-secondary/30 p-4">
                  <div className="text-sm font-bold">3. Get alerts</div>
                  <p className="mt-1 text-sm text-muted-foreground">Use Telegram reminders and monitoring alerts when something changes.</p>
                </div>
              </div>
            </div>

            <div className="rounded-[28px] border border-border bg-card p-6">
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">Why people switch</div>
              <h2 className="mt-2 text-2xl font-black">Less noise, more control</h2>
              <div className="mt-5 overflow-hidden rounded-2xl border border-border">
                <div className="grid grid-cols-[1.1fr_0.9fr_0.9fr] bg-secondary/50 px-4 py-3 text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  <div>Topic</div>
                  <div>Typical tools</div>
                  <div>UptimeWatch</div>
                </div>
                {compareRows.map((row, idx) => (
                  <div key={row[0]} className={`grid grid-cols-[1.1fr_0.9fr_0.9fr] px-4 py-4 text-sm ${idx !== compareRows.length - 1 ? 'border-b border-border' : ''}`}>
                    <div className="font-semibold text-foreground">{row[0]}</div>
                    <div className="text-muted-foreground">{row[1]}</div>
                    <div className="font-semibold text-primary">{row[2]}</div>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-sm leading-6 text-muted-foreground">
                The focus is simplicity: one self-hosted app for monitoring, security tracking, notes, and alerts without the usual SaaS overhead.
              </p>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

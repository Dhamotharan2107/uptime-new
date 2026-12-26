import {
  FolderOpen,
  Home,
  Lock,
  Settings as SettingsIcon,
  ShieldCheck,
  LogOut,
  Sparkles,
} from 'lucide-react';
import logoUrl from '../../assets/logoData';
import { useNavigate, useLocation } from 'react-router';
import { useEffect, useState } from 'react';
import { fetchMe } from '../lib/me';

const navItems = [
  { path: '/dashboard', icon: Home, label: 'Home' },
  { path: '/vault', icon: Lock, label: 'Vault' },
  { path: '/authenticator', icon: ShieldCheck, label: '2FA' },
  { path: '/storage', icon: FolderOpen, label: 'Storage' },
  { path: '/settings', icon: SettingsIcon, label: 'Settings' },
];

export default function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const [userName, setUserName] = useState('');

  useEffect(() => {
    let alive = true;
    fetchMe().then((d) => { if (alive && d?.username) setUserName(d.username); });
    return () => { alive = false; };
  }, []);

  const activePath = location.pathname;
  const initial = (userName || 'U')[0].toUpperCase();

  return (
    <>
      {/* ── Desktop Sidebar ── */}
      <aside className="glass-panel fixed inset-y-0 left-0 z-50 hidden w-72 flex-col overflow-y-auto overflow-x-hidden border-r border-border lg:flex">
        <span className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-primary/40 to-transparent" />
        <span className="pointer-events-none absolute -left-24 top-20 h-56 w-56 rounded-full bg-primary/10 blur-[90px]" />
        <span className="pointer-events-none absolute inset-0 bg-grid opacity-30 [mask-image:linear-gradient(to_bottom,black,transparent_45%)]" />
        <span className="pointer-events-none absolute inset-x-8 top-0 gradient-hairline" />
        {/* Brand */}
        <div className="relative px-5 pt-6 pb-5">
          <button onClick={() => navigate('/dashboard')} className="group flex w-full items-center gap-3 rounded-2xl text-left">
            <span className="relative flex h-11 w-11 shrink-0 items-center justify-center transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-105">
              <span className="absolute inset-0 rounded-2xl gradient-brand opacity-90 blur-[10px]" />
              <img src={logoUrl} alt="OpenTrack" className="relative h-11 w-11 rounded-2xl object-cover ring-1 ring-white/15" />
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-extrabold tracking-tight text-foreground">OpenTrack</span>
              <span className="block text-[11px] font-medium text-muted-foreground">Uptime, security &amp; files</span>
            </span>
          </button>
        </div>

        {/* Nav */}
        <div className="px-3">
          <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground/70">Workspace</div>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activePath === item.path || (item.path !== '/dashboard' && activePath.startsWith(item.path));
              return (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  className={`group relative flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-all active:scale-[0.99] ${
                    active
                      ? 'bg-gradient-to-r from-primary/15 via-primary/8 to-transparent text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                      : 'text-muted-foreground hover:translate-x-0.5 hover:bg-secondary/70 hover:text-foreground'
                  }`}
                >
                  {active && (
                    <span className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full gradient-brand" />
                  )}
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-300 group-hover:scale-105 ${
                      active
                        ? 'gradient-brand text-white shadow-glow'
                        : 'bg-secondary text-muted-foreground group-hover:text-foreground'
                    }`}
                  >
                    <Icon size={17} strokeWidth={2.2} />
                  </span>
                  <span className={`flex-1 text-sm ${active ? 'font-bold' : 'font-medium'}`}>{item.label}</span>
                  {active && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer — user card */}
        <div className="mt-auto space-y-3 px-4 pb-5 pt-4">
          <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-emerald-500/12 via-secondary/60 to-indigo-500/12 p-3.5">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-success">
              <Sparkles size={13} />
              Self-hosted · private by default
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              Your credentials and monitors stay on your own server.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-2.5 shadow-sm">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full gradient-brand text-sm font-extrabold text-white shadow-glow ring-2 ring-white/20">
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold text-foreground">{userName || 'User'}</div>
              <div className="flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
                <span className="h-1.5 w-1.5 rounded-full bg-success" />
                Signed in
              </div>
            </div>
            <a
              href="/logout"
              className="flex h-8 w-8 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              title="Log out"
            >
              <LogOut size={15} />
            </a>
          </div>
          <a
            href="https://opendrap.website"
            target="_blank"
            rel="noopener noreferrer"
            className="block text-center text-[10px] font-semibold tracking-wide text-muted-foreground transition-colors hover:text-primary"
          >
            opendrap.website
          </a>
        </div>
      </aside>

      {/* ── Mobile bottom tab bar ── */}
      <nav className="fixed bottom-0 left-0 right-0 z-[100] px-3 pb-[max(0.65rem,env(safe-area-inset-bottom))] lg:hidden">
        <div className="relative mx-auto flex max-w-lg items-stretch justify-between gap-0.5 overflow-hidden rounded-[26px] border border-border bg-gradient-to-b from-card/92 to-card/75 px-1.5 py-1.5 shadow-[0_-8px_40px_rgba(0,0,0,0.28)] backdrop-blur-2xl">
          <span className="pointer-events-none absolute inset-x-8 top-0 gradient-hairline" />
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activePath === item.path || (item.path !== '/dashboard' && activePath.startsWith(item.path));
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={`group flex flex-1 flex-col items-center gap-0.5 rounded-[20px] px-1 py-1.5 transition-all active:scale-95 ${
                  active ? 'text-foreground' : 'text-muted-foreground'
                }`}
              >
                <span
                  className={`flex h-8 w-12 items-center justify-center rounded-full transition-all duration-300 ${
                    active ? 'gradient-brand text-white shadow-glow scale-105' : 'group-hover:scale-105'
                  }`}
                >
                  <Icon size={18} strokeWidth={active ? 2.4 : 1.9} />
                </span>
                <span className={`text-[10px] ${active ? 'font-bold' : 'font-medium'}`}>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}

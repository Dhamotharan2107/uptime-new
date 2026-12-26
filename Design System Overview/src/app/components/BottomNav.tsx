import {
  Home,
  Lock,
  Settings as SettingsIcon,
  StickyNote,
  ShieldCheck,
  LogOut,
  CalendarDays,
  LayoutGrid,
} from 'lucide-react';
import logoUrl from '../../assets/logoData';
import { useNavigate, useLocation } from 'react-router';
import { useEffect, useState } from 'react';

const navItems = [
  { path: '/dashboard', icon: Home, label: 'Home' },
  { path: '/vault', icon: Lock, label: 'Vault' },
  { path: '/authenticator', icon: ShieldCheck, label: '2FA' },
  { path: '/notes', icon: StickyNote, label: 'Notes' },
  { path: '/daily', icon: CalendarDays, label: 'Daily' },
  { path: '/settings', icon: SettingsIcon, label: 'Settings' },
];

export default function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const [userName, setUserName] = useState('');

  useEffect(() => {
    fetch('/api/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.username) setUserName(d.username); })
      .catch(() => {});
  }, []);

  const activePath = location.pathname;
  const initial = (userName || 'U')[0].toUpperCase();

  return (
    <>
      {/* ── Desktop Sidebar ── */}
      <aside className="hidden md:flex fixed left-0 top-0 h-full w-64 flex-col bg-card border-r border-border z-50 shadow-sm">
        {/* Brand */}
        <div className="px-5 py-4 border-b border-border flex-shrink-0">
          <div className="flex items-center gap-3">
            <img src={logoUrl} alt="OpenTrack" className="h-10 w-10 rounded-xl object-cover flex-shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-foreground">OpenTrack</div>
              <div className="text-[10px] text-muted-foreground font-medium leading-tight">by OpenDrap</div>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activePath === item.path;
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all group ${
                  active
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                }`}
              >
                <span className={`flex h-8 w-8 items-center justify-center rounded-lg transition-all ${active ? 'bg-primary text-white shadow-md shadow-primary/30' : 'bg-secondary text-muted-foreground group-hover:text-foreground'}`}>
                  <Icon size={16} strokeWidth={2.2} className="flex-shrink-0" />
                </span>
                <span className={`text-sm flex-1 ${active ? 'font-semibold' : 'font-medium'}`}>{item.label}</span>
                {active && <div className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />}
              </button>
            );
          })}
        </nav>

        {/* Footer — user card */}
        <div className="px-4 py-4 border-t border-border flex-shrink-0 space-y-3">
          <div className="flex items-center gap-3 rounded-2xl bg-secondary/60 border border-border p-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#6D4AFF] to-[#22D3EE] text-sm font-bold text-white shadow-md shadow-primary/20">
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-foreground">{userName || 'User'}</div>
              <div className="text-[10px] text-muted-foreground">Signed in</div>
            </div>
            <a
              href="/logout"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
              title="Log out"
            >
              <LogOut size={15} />
            </a>
          </div>
          <a href="https://opendrap.website" target="_blank" rel="noopener noreferrer" className="block text-[10px] text-muted-foreground font-medium text-center hover:text-primary transition-colors">
            opendrap.website
          </a>
        </div>
      </aside>

      {/* ── Mobile bottom tab bar ── */}
      <nav className="fixed bottom-0 left-0 right-0 z-[100] md:hidden">
        <div className="mx-auto flex max-w-md items-stretch justify-between gap-1 border-t border-border bg-card/90 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl shadow-[0_-8px_30px_rgba(0,0,0,0.2)]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activePath === item.path;
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={`flex flex-1 flex-col items-center gap-0.5 rounded-2xl px-1 py-1.5 transition-all active:scale-95 ${
                  active ? 'text-primary' : 'text-muted-foreground'
                }`}
              >
                <span
                  className={`flex h-8 w-14 items-center justify-center rounded-full transition-all ${
                    active ? 'bg-primary/15 shadow-inner' : ''
                  }`}
                >
                  <Icon size={19} strokeWidth={active ? 2.4 : 1.9} />
                </span>
                <span className={`text-[10px] font-semibold ${active ? '' : 'font-medium'}`}>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
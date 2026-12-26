import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Bell,
  ChevronRight,
  LogOut,
  MessageCircle,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import BottomNav from '../components/BottomNav';
import { useTheme } from '../context/ThemeContext';

type BotInfo = {
  enabled?: boolean;
  username?: string | null;
};

export default function Settings() {
  const navigate = useNavigate();
  const { theme, nextTheme } = useTheme();
  const [showTelegramModal, setShowTelegramModal] = useState(false);
  const [telegramChatId, setTelegramChatId] = useState('');
  const [telegramStatus, setTelegramStatus] = useState('');
  const [botInfo, setBotInfo] = useState<BotInfo>({ enabled: false, username: null });
  const [userName, setUserName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setError('');
      setSaving(true);
      const [settingsRes, botRes, meRes] = await Promise.all([
        fetch('/api/settings'),
        fetch('/api/bot-info'),
        fetch('/api/me'),
      ]);
      if (!settingsRes.ok || !botRes.ok) {
        throw new Error('Unable to load settings');
      }
      const settingsJson = await settingsRes.json();
      const botJson = await botRes.json();
      if (meRes.ok) {
        const me = await meRes.json();
        setUserName(me.username || '');
      }
      setTelegramChatId(settingsJson.telegram_chat_id || '');
      setBotInfo(botJson || { enabled: false, username: null });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load settings');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleTestTelegram = async () => {
    try {
      setTelegramStatus('');
      const response = await fetch('/api/telegram/test', { method: 'POST' });
      if (!response.ok) {
        const json = await response.json().catch(() => ({}));
        throw new Error(json.detail || json.error || 'Unable to send test');
      }
      setTelegramStatus('Test message delivered to your bot');
    } catch (err) {
      setTelegramStatus(err instanceof Error ? err.message : 'Unable to send test');
    }
  };

  const initial = (userName || 'U')[0].toUpperCase();
  const themeLabel = theme === 'dark' ? 'Dark mode' : theme === 'amoled' ? 'AMOLED mode' : 'Light mode';
  const ThemeIcon = theme === 'light' ? Sun : theme === 'amoled' ? Monitor : Moon;

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-background pb-[calc(7.5rem+env(safe-area-inset-bottom))] text-foreground lg:ml-72 lg:pb-12">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-primary/15 blur-[110px]" />
        <div className="absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-indigo-500/10 blur-[110px]" />
      </div>

      <div className="relative mx-auto w-full max-w-3xl px-4 pt-8 sm:px-6 sm:pt-10 lg:px-10">
        {/* Header */}
        <div className="mb-7 flex items-center justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              <Sparkles size={11} className="text-primary" />
              Workspace preferences
            </div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Settings</h1>
            <p className="mt-1 text-sm text-muted-foreground">Customize your workspace and notification channels.</p>
          </div>
          <button
            onClick={() => load()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-border bg-card text-muted-foreground shadow-sm transition-all hover:text-foreground"
            title="Refresh"
          >
            <RefreshCw size={16} className={saving ? 'animate-spin' : ''} />
          </button>
        </div>

        {error && (
          <div className="mb-5 rounded-2xl border border-destructive/25 bg-destructive/10 p-4 text-sm font-medium text-destructive">
            {error}
          </div>
        )}

        <div className="space-y-6">
          {/* Profile card */}
          <section>
            <h2 className="mb-2 px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Account</h2>
            <button
              onClick={() => navigate('/profile')}
              className="group relative w-full overflow-hidden rounded-[24px] border border-border bg-card p-5 text-left shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-primary/30"
            >
              <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-primary/15 blur-3xl transition-opacity group-hover:opacity-100" />
              <div className="relative flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl gradient-brand text-xl font-black text-white shadow-glow">
                  {initial}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-base font-bold">{userName || 'Your account'}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <ShieldCheck size={13} className="text-success" />
                    Self-hosted profile · encrypted vault
                  </div>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary">
                  <ChevronRight size={17} />
                </span>
              </div>
            </button>
          </section>

          {/* Appearance */}
          <section>
            <h2 className="mb-2 px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Appearance</h2>
            <div className="overflow-hidden rounded-[24px] border border-border bg-card shadow-[var(--shadow-card)]">
              <button
                onClick={nextTheme}
                className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-secondary/50"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
                  <Palette size={19} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold">Theme</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">Tap to cycle dark, light and AMOLED</span>
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary px-3 py-1.5 text-[11px] font-bold text-foreground">
                  <ThemeIcon size={13} className="text-primary" />
                  {themeLabel}
                </span>
              </button>
            </div>
          </section>

          {/* Notifications */}
          <section>
            <h2 className="mb-2 px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Notifications</h2>
            <div className="overflow-hidden rounded-[24px] border border-border bg-card shadow-[var(--shadow-card)]">
              <div className="flex items-start gap-4 p-5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-500">
                  <MessageCircle size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold">Telegram alerts</span>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      telegramChatId ? 'bg-success/15 text-success' : 'bg-secondary text-muted-foreground'
                    }`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${telegramChatId ? 'bg-success' : 'bg-muted-foreground'}`} />
                      {telegramChatId ? 'Connected' : (botInfo.enabled ? 'Not linked' : 'Disabled')}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Get downtime, recovery and security alerts straight to your Telegram chat.
                  </p>
                  {telegramChatId && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/10 px-2 py-1 font-mono text-[10px] font-semibold text-cyan-500">
                      Chat ID: {telegramChatId}
                    </div>
                  )}
                  <div className="mt-3.5 flex flex-wrap gap-2">
                    {botInfo.enabled && !telegramChatId && (
                      <a
                        href={`https://t.me/gspnew_bot${userName ? `?start=${encodeURIComponent(userName)}` : ''}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-xl bg-[#229ED9] px-3.5 py-2 text-xs font-bold text-white transition-all hover:bg-[#1b86b5]"
                      >
                        Open Bot
                      </a>
                    )}
                    <button
                      onClick={() => setShowTelegramModal(true)}
                      className="rounded-xl border border-border bg-secondary px-3.5 py-2 text-xs font-bold text-foreground transition-colors hover:bg-secondary/70"
                    >
                      Connection info
                    </button>
                    <button
                      onClick={handleTestTelegram}
                      disabled={!telegramChatId}
                      className="rounded-xl border border-border bg-secondary px-3.5 py-2 text-xs font-bold text-foreground transition-colors hover:bg-secondary/70 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Send test
                    </button>
                  </div>
                  {telegramStatus && (
                    <div className="mt-3 rounded-xl border border-primary/20 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary">
                      {telegramStatus}
                    </div>
                  )}
                </div>
              </div>
              <div className="border-t border-border/70 bg-secondary/30 px-5 py-3 text-[11px] leading-relaxed text-muted-foreground">
                <Bell size={12} className="mr-1.5 inline -mt-0.5 text-primary" />
                Scheduled alerts have been removed. Alerts fire automatically when a monitor changes state.
              </div>
            </div>
          </section>

          {/* Sign Out */}
          <section className="pt-1">
            <button
              onClick={() => {
                localStorage.removeItem('isLoggedIn');
                localStorage.removeItem('userEmail');
                localStorage.removeItem('userName');
                window.location.href = '/logout';
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 py-3.5 text-sm font-bold text-destructive transition-all hover:bg-destructive/15"
            >
              <LogOut size={15} />
              Sign out
            </button>
            <div className="mt-4 text-center text-[11px] text-muted-foreground">
              OpenTrack Manager ·{' '}
              <a href="https://opendrap.website" target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
                OpenDrap
              </a>
            </div>
          </section>
        </div>
      </div>

      {/* Telegram Modal */}
      {showTelegramModal && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowTelegramModal(false)}
        >
          <div
            className="w-full max-w-md rounded-[28px] border border-border bg-card p-6 shadow-2xl animate-[scaleIn_0.15s_cubic-bezier(0.16,1,0.3,1)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-500">
                  <MessageCircle size={19} />
                </span>
                <div>
                  <h3 className="text-lg font-black">Telegram</h3>
                  <p className="text-xs text-muted-foreground">Link your bot for alerts</p>
                </div>
              </div>
              <button
                onClick={() => setShowTelegramModal(false)}
                className="rounded-xl bg-secondary p-2 text-muted-foreground transition-all hover:text-foreground"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mb-4 space-y-2 rounded-2xl border border-border bg-secondary/50 px-4 py-3.5 text-sm">
              {botInfo.enabled ? (
                <>
                  <div className="flex justify-between gap-4">
                    <span className="text-muted-foreground">Bot</span>
                    <span className="font-semibold text-foreground">@gspnew_bot</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-muted-foreground">Status</span>
                    <span className="font-semibold text-success">Online</span>
                  </div>
                  {telegramChatId && (
                    <div className="flex justify-between gap-4">
                      <span className="text-muted-foreground">Linked chat</span>
                      <span className="font-mono text-xs font-semibold text-foreground">{telegramChatId}</span>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm font-medium text-destructive">Bot is not enabled on the server</p>
              )}
            </div>

            {botInfo.enabled && !telegramChatId && (
              <a
                href={`https://t.me/gspnew_bot${userName ? `?start=${encodeURIComponent(userName)}` : ''}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-3 flex items-center justify-center rounded-xl bg-[#229ED9] py-3 text-sm font-bold text-white transition-colors hover:bg-[#1b86b5]"
              >
                Open @gspnew_bot
              </a>
            )}

            <button
              onClick={() => setShowTelegramModal(false)}
              className="w-full rounded-xl gradient-brand py-3 text-sm font-bold text-white shadow-glow"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}

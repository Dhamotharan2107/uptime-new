import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Calendar,
  ChevronRight,
  Lock,
  MessageCircle,
  Moon,
  RefreshCw,
  Shield,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import BottomNav from '../components/BottomNav';
import { useTheme } from '../context/ThemeContext';
import TelegramScheduler from '../components/TelegramScheduler';

type BotInfo = {
  enabled?: boolean;
  username?: string | null;
};

export default function Settings() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [showTelegramModal, setShowTelegramModal] = useState(false);
  const [showScheduler, setShowScheduler] = useState(false);
  const [telegramChatId, setTelegramChatId] = useState('');
  const [pinEnabled, setPinEnabled] = useState(false);
  const [pinTimeout, setPinTimeout] = useState(5);
  const [telegramStatus, setTelegramStatus] = useState('');
  const [scheduledAlerts, setScheduledAlerts] = useState<any[]>(() => {
    const saved = localStorage.getItem('scheduledAlerts');
    return saved ? JSON.parse(saved) : [];
  });
  const [botInfo, setBotInfo] = useState<BotInfo>({ enabled: false, username: null });
  const [userName, setUserName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async (quiet = false) => {
    try {
      if (!quiet) setLoading(true);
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
      setPinEnabled(!!settingsJson.pin_enabled);
      setPinTimeout(settingsJson.pin_timeout_minutes || 5);
      setBotInfo(botJson || { enabled: false, username: null });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load settings');
    } finally {
      if (!quiet) setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveSetting = async (key: string, value: any) => {
    try {
      setSaving(true);
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: value }),
      });
      if (!res.ok) throw new Error('Failed to save');
      await load(true);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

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

  const handleScheduleAlert = (alert: any) => {
    const newAlerts = [...scheduledAlerts, alert];
    setScheduledAlerts(newAlerts);
    localStorage.setItem('scheduledAlerts', JSON.stringify(newAlerts));
  };

  const settingsSections = [
    {
      title: 'Profile',
      items: [
        {
          id: 'profile',
          icon: User,
          iconColor: 'var(--primary)',
          iconBg: 'rgba(244, 114, 182, 0.18)',
          title: userName || 'Account',
          subtitle: 'View your super profile',
          onClick: () => navigate('/profile'),
        },
      ],
    },
    {
      title: 'Security',
      items: [
        {
          id: 'pin',
          icon: Shield,
          iconColor: 'var(--success)',
          iconBg: 'rgba(52, 211, 153, 0.18)',
          title: 'PIN Lock',
          subtitle: pinEnabled ? 'Enabled' : 'Disabled',
          onClick: () => saveSetting('pin_enabled', !pinEnabled),
          showToggle: true,
          toggleValue: pinEnabled,
        },
        {
          id: 'timeout',
          icon: Lock,
          iconColor: 'var(--warning)',
          iconBg: 'rgba(251, 146, 60, 0.18)',
          title: 'Auto-lock timeout',
          subtitle: `${pinTimeout} minutes`,
          onClick: () => {
            const val = prompt('Enter timeout in minutes (1-60):', pinTimeout.toString());
            if (val && !isNaN(parseInt(val))) {
              saveSetting('pin_timeout_minutes', parseInt(val));
            }
          },
        },
      ],
    },
    {
      title: 'Appearance',
      items: [
        {
          id: 'theme',
          icon: theme === 'dark' ? Moon : Sun,
          iconColor: 'var(--warning)',
          iconBg: 'rgba(251, 146, 60, 0.18)',
          title: 'Theme',
          subtitle: theme === 'dark' ? 'Dark mode' : 'Light mode',
          onClick: toggleTheme,
          showToggle: true,
          toggleValue: theme === 'dark',
        },
      ],
    },
    {
      title: 'Notifications',
      items: [
        {
          id: 'telegram',
          icon: MessageCircle,
          iconColor: '#06B6D4',
          iconBg: 'rgba(6, 182, 212, 0.18)',
          title: 'Telegram',
          subtitle: telegramChatId ? 'Connected' : (botInfo.enabled ? 'Send /start to link' : 'Not connected'),
          onClick: () => setShowTelegramModal(true),
        },
        {
          id: 'schedule',
          icon: Calendar,
          iconColor: 'var(--primary)',
          iconBg: 'rgba(244, 114, 182, 0.18)',
          title: 'Schedule Alerts',
          subtitle: `${scheduledAlerts.length} scheduled`,
          onClick: () => setShowScheduler(true),
        },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-background pb-[calc(10rem+env(safe-area-inset-bottom))] text-foreground">
      {/* Cartoon Background Elements */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-24 top-10 h-72 w-72 rounded-full bg-fuchsia-500/10 blur-3xl animate-pulse" />
        <div className="absolute right-[-5rem] top-40 h-80 w-80 rounded-full bg-cyan-400/10 blur-3xl" />
      </div>

      <div className="relative z-10 space-y-8 p-6">
        {/* Header Section */}
        <section className="overflow-hidden rounded-[40px] border-4 border-primary/20 bg-card p-6 shadow-[0_12px_0_rgba(0,0,0,0.05)] transition-all hover:translate-y-1">
          <div className="flex items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-pink-100 px-4 py-1.5 text-[10px] font-black uppercase tracking-widest text-pink-600 ring-2 ring-pink-200">
                <Sparkles size={14} className="animate-spin-slow" />
                Your Space
              </div>
              <h1 className="mt-3 text-4xl font-black tracking-tight">Settings</h1>
              <p className="mt-2 text-sm font-bold text-muted-foreground leading-relaxed">
                Make it yours! Customize your super app experience here. ✨
              </p>
            </div>
            <button
              onClick={() => load()}
              className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-[0_6px_0_#be185d] transition-transform active:translate-y-1 active:shadow-none"
            >
              <RefreshCw size={24} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </section>

        {loading && <div className="rounded-3xl border-4 border-black/5 bg-card/75 p-8 text-center font-bold text-muted-foreground">✨ Setting things up...</div>}
        {error && !loading && <div className="rounded-3xl border-4 border-destructive/20 bg-destructive/10 p-6 font-bold text-destructive">{error}</div>}

        {!loading && !error && settingsSections.map((section) => (
          <div key={section.title} className="space-y-3">
            <h3 className="px-4 text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">{section.title}</h3>
            <div className="overflow-hidden rounded-[32px] border-4 border-black/5 bg-card shadow-[0_12px_0_rgba(0,0,0,0.05)]">
              {section.items.map((item, index) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={item.onClick}
                    disabled={saving}
                    className={`flex w-full items-center gap-4 border-b-4 border-black/5 p-5 text-left transition-colors hover:bg-secondary ${
                      index !== section.items.length - 1 ? '' : 'border-b-0'
                    } ${saving ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl shadow-inner" style={{ backgroundColor: item.iconBg }}>
                      <Icon size={22} style={{ color: item.iconColor }} strokeWidth={3} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="mb-0.5 text-lg font-black">{item.title}</div>
                      <div className="text-xs font-bold text-muted-foreground">{item.subtitle}</div>
                    </div>
                    {item.showToggle ? (
                      <div className={`relative h-8 w-14 rounded-full border-4 border-black/5 transition-colors ${item.toggleValue ? 'bg-primary' : 'bg-secondary'}`}>
                        <div className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${item.toggleValue ? 'translate-x-6' : 'translate-x-0.5'}`} />
                      </div>
                    ) : (
                      <ChevronRight size={24} className="text-muted-foreground" strokeWidth={3} />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <section className="rounded-[32px] border-4 border-cyan-200 bg-cyan-50 p-6 shadow-[0_8px_0_#a5f3fc]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-cyan-600">Telegram</p>
              <h3 className="mt-1 text-2xl font-black text-cyan-900">Get Super Alerts!</h3>
            </div>
            <div className="rounded-2xl bg-cyan-400 p-3 text-white shadow-inner">
              <MessageCircle size={24} strokeWidth={3} />
            </div>
          </div>
          <div className="mt-6">
            <div className="rounded-3xl border-4 border-black/5 bg-white p-5">
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">Status</div>
              <div className="mt-2 text-xl font-black text-foreground">{telegramChatId ? '🚀 Connected!' : '💤 Not Linked'}</div>
              <div className="mt-1 text-sm font-bold text-muted-foreground leading-relaxed">
                {botInfo.enabled
                  ? 'Tap Open Bot to start your super notification journey!'
                  : 'Backend bot is sleeping. Enable it to get alerts!'}
              </div>
              {telegramChatId && (
                <div className="mt-3 inline-block rounded-lg bg-cyan-100 px-3 py-1 text-[10px] font-black text-cyan-700">ID: {telegramChatId}</div>
              )}
              <div className="mt-6 flex flex-wrap gap-3">
                {botInfo.enabled && !telegramChatId && (
                  <a
                    href={`https://t.me/gspnew_bot${userName ? `?start=${encodeURIComponent(userName)}` : ''}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 rounded-2xl bg-[#229ED9] px-6 py-3 text-center text-sm font-black text-white shadow-[0_6px_0_#1d86b9] active:translate-y-1 active:shadow-none"
                  >
                    Open Bot
                  </a>
                )}
                <button
                  onClick={() => setShowTelegramModal(true)}
                  className="flex-1 rounded-2xl bg-primary px-6 py-3 text-sm font-black text-primary-foreground shadow-[0_6px_0_#be185d] active:translate-y-1 active:shadow-none"
                >
                  Info ✨
                </button>
                <button
                  onClick={handleTestTelegram}
                  disabled={!telegramChatId}
                  className="flex-1 rounded-2xl bg-secondary px-6 py-3 text-sm font-black text-foreground shadow-[0_6px_0_rgba(0,0,0,0.05)] disabled:opacity-40 active:translate-y-1 active:shadow-none"
                >
                  Test 🔔
                </button>
              </div>
            </div>
          </div>
          {telegramStatus && <div className="mt-4 rounded-2xl border-4 border-primary/20 bg-primary/5 p-4 text-center text-xs font-black text-primary animate-bounce">{telegramStatus}</div>}
        </section>

        <div className="pt-4 pb-8 space-y-4">
          <button
            onClick={() => {
              localStorage.removeItem('isLoggedIn');
              localStorage.removeItem('userEmail');
              localStorage.removeItem('userName');
              window.location.href = '/logout';
            }}
            className="w-full flex items-center justify-center gap-2 rounded-[24px] border-4 border-destructive/30 bg-destructive/10 py-4 text-lg font-black text-destructive hover:bg-destructive/20 shadow-[0_8px_0_rgba(248,113,113,0.2)] active:translate-y-1 active:shadow-none transition-all"
          >
            Sign Out 👋
          </button>
          <div className="text-center text-xs font-black text-muted-foreground uppercase tracking-widest">UptimeWatch Super v2.0</div>
        </div>
      </div>

      {/* Telegram Modal */}
      {showTelegramModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4" onClick={() => setShowTelegramModal(false)}>
          <div
            className="w-full max-w-md animate-[slideUp_0.3s_ease-out] space-y-6 rounded-[40px] border-8 border-cyan-200 bg-card p-8 shadow-[0_40px_100px_rgba(0,0,0,0.5)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">Telegram</div>
                <h3 className="mt-1 text-2xl font-black">Link Your Bot! 🤖</h3>
              </div>
              <button onClick={() => setShowTelegramModal(false)} className="rounded-2xl bg-secondary p-3 text-muted-foreground">
                <X size={20} strokeWidth={3} />
              </button>
            </div>

            <div className="rounded-[32px] border-4 border-black/5 bg-secondary p-5 space-y-3">
              {botInfo.enabled ? (
                <div className="space-y-2 font-bold text-sm text-muted-foreground">
                  <p>Bot: <strong className="text-foreground">@gspnew_bot</strong></p>
                  <p>Status: <span className="text-success">Super Online! ✨</span></p>
                  {telegramChatId
                    ? <p>Linked to: <strong className="text-primary">{telegramChatId}</strong></p>
                    : <p>Tap below to start your adventure with the bot!</p>
                  }
                </div>
              ) : (
                <p className="font-bold text-sm text-destructive">Oh no! The bot is sleeping. Enable it in your settings! 💤</p>
              )}
            </div>

            {botInfo.enabled && !telegramChatId && (
              <a
                href={`https://t.me/gspnew_bot${userName ? `?start=${encodeURIComponent(userName)}` : ''}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-2xl bg-[#229ED9] py-4 text-lg font-black text-white shadow-[0_8px_0_#1d86b9] active:translate-y-1 active:shadow-none"
              >
                Go to @gspnew_bot! 🚀
              </a>
            )}

            <button
              onClick={() => setShowTelegramModal(false)}
              className="w-full rounded-2xl bg-primary py-4 text-lg font-black text-primary-foreground shadow-[0_8px_0_#be185d] active:translate-y-1 active:shadow-none"
            >
              Done! ✨
            </button>
          </div>
        </div>
      )}

      {showScheduler && (
        <TelegramScheduler
          telegramReady={Boolean(telegramChatId)}
          onClose={() => setShowScheduler(false)}
          onSchedule={handleScheduleAlert}
        />
      )}

      <BottomNav />
    </div>
  );
}

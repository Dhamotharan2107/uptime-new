import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Calendar,
  ChevronRight,
  MessageCircle,
  Moon,
  RefreshCw,
  Sun,
  User,
  X,
  Monitor,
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
  const { theme, nextTheme } = useTheme();
  const [showTelegramModal, setShowTelegramModal] = useState(false);
  const [showScheduler, setShowScheduler] = useState(false);
  const [telegramChatId, setTelegramChatId] = useState('');
  const [telegramStatus, setTelegramStatus] = useState('');
  const [scheduledAlerts, setScheduledAlerts] = useState<any[]>(() => {
    const saved = localStorage.getItem('scheduledAlerts');
    return saved ? JSON.parse(saved) : [];
  });
  const [botInfo, setBotInfo] = useState<BotInfo>({ enabled: false, username: null });
  const [userName, setUserName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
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
      await load();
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
      title: 'Appearance',
      items: [
        {
          id: 'theme',
          icon: theme === 'light' ? Sun : theme === 'amoled' ? Monitor : Moon,
          iconColor: 'var(--warning)',
          iconBg: 'rgba(251, 146, 60, 0.18)',
          title: 'Theme',
          subtitle: theme === 'dark' ? 'Dark mode' : theme === 'amoled' ? 'AMOLED mode' : 'Light mode',
          onClick: nextTheme,
          showToggle: false,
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
    <div className="min-h-screen bg-background pb-32 md:pb-8 md:ml-64 text-foreground">
      {/* Header */}
      <div className="px-5 pt-12 md:pt-8 pb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black tracking-tight">Settings</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Customize your workspace</p>
        </div>
        <button onClick={() => load()} className="flex h-9 w-9 items-center justify-center rounded-xl bg-card border border-border text-muted-foreground hover:text-foreground transition-all">
          <RefreshCw size={15} className={saving ? 'animate-spin' : ''} />
        </button>
      </div>

      {error && <div className="mx-5 rounded-[16px] bg-destructive/8 border border-destructive/20 p-4 text-sm font-medium text-destructive mb-4">{error}</div>}

      <div className="px-5 space-y-6 max-w-xl">
        {settingsSections.map((section) => (
          <div key={section.title} className="space-y-2">
            <h3 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-1">{section.title}</h3>
            <div className="rounded-[18px] bg-card border border-border divide-y divide-border/60">
              {section.items.map((item, index) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={item.onClick}
                    disabled={saving}
                    className={`flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-secondary/40 ${saving ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: item.iconBg }}>
                      <Icon size={18} style={{ color: item.iconColor }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-foreground">{item.title}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{item.subtitle}</div>
                    </div>
                    {item.showToggle ? (
                      <div className={`relative h-6 w-11 rounded-full transition-colors ${item.toggleValue ? 'bg-primary' : 'bg-secondary'}`}>
                        <div className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${item.toggleValue ? 'translate-x-5.5' : 'translate-x-0.5'}`} />
                      </div>
                    ) : (
                      <ChevronRight size={16} className="text-muted-foreground shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Telegram Section */}
        <div className="rounded-[18px] bg-card border border-border p-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-500 shrink-0">
              <MessageCircle size={18} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-foreground">Telegram</div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {telegramChatId ? 'Connected' : (botInfo.enabled ? 'Send /start to link' : 'Not connected')}
              </div>
              {telegramChatId && (
                <div className="mt-2 inline-block rounded-md bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-500">ID: {telegramChatId}</div>
              )}
              <div className="flex flex-wrap gap-2 mt-3">
                {botInfo.enabled && !telegramChatId && (
                  <a href={`https://t.me/gspnew_bot${userName ? `?start=${encodeURIComponent(userName)}` : ''}`}
                    target="_blank" rel="noopener noreferrer"
                    className="rounded-lg bg-[#229ED9] px-3.5 py-2 text-xs font-semibold text-white transition-all hover:bg-[#1b86b5]">
                    Open Bot
                  </a>
                )}
                <button onClick={() => setShowTelegramModal(true)} className="rounded-lg bg-secondary px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-secondary/80 transition-all">
                  Info
                </button>
                <button onClick={handleTestTelegram} disabled={!telegramChatId}
                  className="rounded-lg bg-secondary px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-secondary/80 transition-all disabled:opacity-40">
                  Test
                </button>
              </div>
            </div>
          </div>
          {telegramStatus && <div className="mt-3 rounded-lg bg-primary/8 border border-primary/20 px-3 py-2 text-xs text-primary font-medium">{telegramStatus}</div>}
        </div>

        {/* Sign Out */}
        <div className="pt-2 pb-6 space-y-4">
          <button
            onClick={() => {
              localStorage.removeItem('isLoggedIn');
              localStorage.removeItem('userEmail');
              localStorage.removeItem('userName');
              window.location.href = '/logout';
            }}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-destructive/8 py-3 text-sm font-semibold text-destructive hover:bg-destructive/15 transition-all"
          >
            Sign Out
          </button>
          <div className="text-center text-[10px] text-muted-foreground">
            OpenTrack Manager · <a href="https://opendrap.website" target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">OpenDrap</a>
          </div>
        </div>
      </div>

      {/* Telegram Modal */}
      {showTelegramModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setShowTelegramModal(false)}>
          <div
            className="w-full max-w-md rounded-[28px] bg-card border border-white/10 p-6 shadow-2xl animate-[scaleIn_0.15s_cubic-bezier(0.16,1,0.3,1)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold">Telegram</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Link your bot for alerts</p>
              </div>
              <button onClick={() => setShowTelegramModal(false)} className="rounded-xl bg-secondary p-2 text-muted-foreground hover:text-foreground transition-all">
                <X size={18} />
              </button>
            </div>

            <div className="rounded-xl bg-secondary px-4 py-3 mb-4">
              {botInfo.enabled ? (
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">Bot:</span><span className="font-semibold text-foreground">@gspnew_bot</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Status:</span><span className="font-semibold text-success">Online</span></div>
                  {telegramChatId && <div className="flex justify-between"><span className="text-muted-foreground">Linked:</span><span className="font-semibold text-foreground">{telegramChatId}</span></div>}
                </div>
              ) : (
                <p className="text-sm text-destructive font-medium">Bot is not enabled</p>
              )}
            </div>

            {botInfo.enabled && !telegramChatId && (
              <a href={`https://t.me/gspnew_bot${userName ? `?start=${encodeURIComponent(userName)}` : ''}`}
                target="_blank" rel="noopener noreferrer"
                className="flex items-center justify-center rounded-xl bg-[#229ED9] py-3 text-sm font-semibold text-white hover:bg-[#1b86b5] transition-all mb-3">
                Open @gspnew_bot
              </a>
            )}

            <button onClick={() => setShowTelegramModal(false)}
              className="w-full rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground">
              Close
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

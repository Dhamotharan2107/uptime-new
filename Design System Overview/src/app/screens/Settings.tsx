import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  ChevronRight,
  Clock,
  Database,
  Download,
  Fingerprint,
  Globe,
  Lock,
  MessageCircle,
  Moon,
  RefreshCw,
  Shield,
  Sparkles,
  Sun,
  Upload,
  User,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import BottomNav from '../components/BottomNav';
import { useTheme } from '../context/ThemeContext';
import TelegramScheduler, { ScheduledAlert } from '../components/TelegramScheduler';

type Summary = {
  score: number;
  label: string;
  monitors: number;
  down_monitors: number;
  vault_entries: number;
  weak_passwords: number;
  old_passwords: number;
  duplicate_passwords: number;
  missing_2fa: number;
  authenticator_accounts: number;
};

type BotInfo = {
  enabled?: boolean;
  username?: string | null;
};

export default function Settings() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [showTelegramModal, setShowTelegramModal] = useState(false);
  const [showScheduler, setShowScheduler] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [telegramBotToken, setTelegramBotToken] = useState('');
  const [telegramChatId, setTelegramChatId] = useState('');
  const [pinEnabled, setPinEnabled] = useState(false);
  const [pinTimeoutMinutes, setPinTimeoutMinutes] = useState(5);
  const [pinValue, setPinValue] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [telegramStatus, setTelegramStatus] = useState('');
  const [scheduledAlerts, setScheduledAlerts] = useState<ScheduledAlert[]>(() => {
    const saved = localStorage.getItem('scheduledAlerts');
    return saved ? JSON.parse(saved) : [];
  });
  const [summary, setSummary] = useState<Summary | null>(null);
  const [alerts, setAlerts] = useState<Array<{ type: string; title: string; detail: string }>>([]);
  const [botInfo, setBotInfo] = useState<BotInfo>({ enabled: false, username: null });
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
        const [summaryRes, alertsRes, settingsRes, botRes] = await Promise.all([
          fetch('/api/security/summary'),
          fetch('/api/security/alerts'),
          fetch('/api/settings'),
          fetch('/api/bot-info'),
        ]);
        if (!summaryRes.ok || !alertsRes.ok || !settingsRes.ok || !botRes.ok) {
          throw new Error('Unable to load settings data');
        }
        const summaryJson = await summaryRes.json();
        const alertsJson = await alertsRes.json();
        const settingsJson = await settingsRes.json();
        const botJson = await botRes.json();
        if (!alive) return;
        setSummary(summaryJson);
        setAlerts(Array.isArray(alertsJson) ? alertsJson : []);
        setTelegramBotToken(settingsJson.telegram_token || '');
        setTelegramChatId(settingsJson.telegram_chat_id || '');
        setPinEnabled(Boolean(settingsJson.pin_enabled));
        setPinTimeoutMinutes(Number(settingsJson.pin_timeout_minutes || 5));
        setBotInfo(botJson || { enabled: false, username: null });
      } catch (err) {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Unable to load settings data');
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, []);

  const handleSaveTelegram = async () => {
    try {
      setSaveBusy(true);
      setTelegramStatus('');
      const response = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          telegram_token: telegramBotToken,
          telegram_chat_id: telegramChatId,
        }),
      });
      if (!response.ok) {
        throw new Error('Unable to save Telegram settings');
      }
      setTelegramStatus('Saved on the backend');
      setShowTelegramModal(false);
    } catch (err) {
      setTelegramStatus(err instanceof Error ? err.message : 'Unable to save Telegram settings');
    } finally {
      setSaveBusy(false);
    }
  };

  const handleTestTelegram = async () => {
    try {
      setSaveBusy(true);
      setTelegramStatus('');
      const response = await fetch('/api/telegram/test', { method: 'POST' });
      if (!response.ok) {
        const json = await response.json().catch(() => ({}));
        throw new Error(json.detail || 'Unable to send Telegram test');
      }
      setTelegramStatus('Test message delivered to your bot');
    } catch (err) {
      setTelegramStatus(err instanceof Error ? err.message : 'Unable to send Telegram test');
    } finally {
      setSaveBusy(false);
    }
  };

  const handleScheduleAlert = (alert: ScheduledAlert) => {
    const newAlerts = [...scheduledAlerts, alert];
    setScheduledAlerts(newAlerts);
    localStorage.setItem('scheduledAlerts', JSON.stringify(newAlerts));
  };

  const handlePinSubmit = async () => {
    try {
      setPinBusy(true);
      setPinError('');
      if (!pinValue.trim()) {
        throw new Error('Enter a PIN first');
      }
      if (!pinEnabled && pinValue !== pinConfirm) {
        throw new Error('PINs do not match');
      }

      if (!pinEnabled) {
        const setupResponse = await fetch('/api/security/pin/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pin: pinValue,
            confirm: pinConfirm,
            timeout: pinTimeoutMinutes,
          }),
        });
        const setupJson = await setupResponse.json();
        if (!setupResponse.ok || !setupJson.ok) {
          throw new Error(setupJson.error || 'Unable to enable device lock');
        }
      }

      const verifyResponse = await fetch('/api/security/pin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pinValue }),
      });
      const verifyJson = await verifyResponse.json();
      if (!verifyResponse.ok || !verifyJson.ok) {
        throw new Error(verifyJson.error || 'Unable to unlock app');
      }

      setPinEnabled(true);
      setTelegramStatus('');
      setShowPinModal(false);
      setPinValue('');
      setPinConfirm('');
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Unable to unlock app');
    } finally {
      setPinBusy(false);
    }
  };

  const liveItems = useMemo(
    () => [
      { title: 'Security score', value: `${summary?.score ?? 0}/100`, detail: summary?.label ?? 'Loading' },
      {
        title: 'Telegram',
        value: telegramBotToken ? 'Connected' : 'Not linked',
        detail: botInfo.enabled && botInfo.username ? `@${botInfo.username}` : 'Backend bot not configured',
      },
      { title: 'Device lock', value: pinEnabled ? 'Active' : 'Off', detail: `${pinTimeoutMinutes} minute unlock window` },
    ],
    [botInfo.enabled, botInfo.username, pinEnabled, pinTimeoutMinutes, summary?.label, summary?.score, telegramBotToken]
  );

  const settingsSections = [
    {
      title: 'Account',
      items: [
        {
          id: 'profile',
          icon: User,
          iconColor: 'var(--primary)',
          iconBg: 'rgba(124, 106, 255, 0.18)',
          title: 'Profile',
          subtitle: 'Manage your account',
          onClick: () => navigate('/profile'),
        },
        {
          id: 'security',
          icon: Lock,
          iconColor: 'var(--primary)',
          iconBg: 'rgba(124, 106, 255, 0.18)',
          title: 'Security',
          subtitle: summary ? `${summary.score}/100 score` : 'Password and authentication',
        },
        {
          id: 'biometric',
          icon: Fingerprint,
          iconColor: '#06B6D4',
          iconBg: 'rgba(6, 182, 212, 0.18)',
          title: 'Biometric / Device Lock',
          subtitle: pinEnabled ? 'PIN lock is active' : 'Set up a secure device unlock',
          onClick: () => setShowPinModal(true),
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
          iconBg: 'rgba(245, 158, 11, 0.18)',
          title: 'Theme',
          subtitle: theme === 'dark' ? 'Dark mode' : 'Light mode',
          onClick: toggleTheme,
          showToggle: true,
        },
        {
          id: 'language',
          icon: Globe,
          iconColor: '#06B6D4',
          iconBg: 'rgba(6, 182, 212, 0.18)',
          title: 'Language',
          subtitle: 'English (US)',
        },
      ],
    },
    {
      title: 'Notifications',
      items: [
        {
          id: 'notifications',
          icon: Bell,
          iconColor: 'var(--success)',
          iconBg: 'rgba(34, 197, 94, 0.18)',
          title: 'Push Notifications',
          subtitle: 'Enable push notifications',
        },
        {
          id: 'telegram',
          icon: MessageCircle,
          iconColor: '#06B6D4',
          iconBg: 'rgba(6, 182, 212, 0.18)',
          title: 'Telegram Alerts',
          subtitle: telegramBotToken ? 'Connected to your bot' : 'Connect your bot',
          onClick: () => setShowTelegramModal(true),
        },
        {
          id: 'schedule',
          icon: Calendar,
          iconColor: 'var(--primary)',
          iconBg: 'rgba(124, 106, 255, 0.18)',
          title: 'Schedule Alerts',
          subtitle: `${scheduledAlerts.length} scheduled`,
          onClick: () => setShowScheduler(true),
        },
        {
          id: 'autolock',
          icon: Clock,
          iconColor: 'var(--warning)',
          iconBg: 'rgba(245, 158, 11, 0.18)',
          title: 'Auto-lock',
          subtitle: `${pinTimeoutMinutes} minutes`,
        },
      ],
    },
    {
      title: 'Data',
      items: [
        {
          id: 'backup',
          icon: Download,
          iconColor: 'var(--primary)',
          iconBg: 'rgba(124, 106, 255, 0.18)',
          title: 'Backup & Export',
          subtitle: 'Export your data securely',
        },
        {
          id: 'import',
          icon: Upload,
          iconColor: 'var(--success)',
          iconBg: 'rgba(34, 197, 94, 0.18)',
          title: 'Import',
          subtitle: 'Import data from other apps',
        },
        {
          id: 'storage',
          icon: Database,
          iconColor: '#06B6D4',
          iconBg: 'rgba(6, 182, 212, 0.18)',
          title: 'Storage',
          subtitle: `${summary?.vault_entries ?? 0} vault entries`,
        },
      ],
    },
    {
      title: 'Security',
      items: [
        {
          id: 'breach',
          icon: Shield,
          iconColor: 'var(--destructive)',
          iconBg: 'rgba(239, 68, 68, 0.18)',
          title: 'Breach Monitor',
          subtitle: alerts.length ? `${alerts.length} live alerts` : 'Check for compromised accounts',
        },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-background pb-[calc(9rem+env(safe-area-inset-bottom))] text-foreground">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 top-10 h-72 w-72 rounded-full bg-fuchsia-500/10 blur-3xl" />
        <div className="absolute right-[-5rem] top-40 h-80 w-80 rounded-full bg-cyan-400/10 blur-3xl" />
      </div>

      <div className="relative z-10 space-y-6 p-4 sm:p-6">
        <section className="overflow-hidden rounded-[28px] border border-white/10 bg-gradient-to-br from-card/90 via-card/80 to-white/5 p-5 shadow-[0_18px_50px_rgba(0,0,0,0.22)] backdrop-blur-md">
          <div className="flex items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-foreground/70">
                <Sparkles size={14} className="text-cyan-300" />
                Live system controls
              </div>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Settings</h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
                Telegram now saves to your backend, the device lock uses the real PIN flow, and the controls stay synced with your live security state.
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
            {liveItems.map((item, index) => (
              <div
                key={item.title}
                className="rounded-[18px] border border-white/10 bg-white/5 p-4"
                style={{ animationDelay: `${index * 0.05}s` }}
              >
                <div className="text-xs uppercase tracking-[0.22em] text-muted">{item.title}</div>
                <div className="mt-2 text-2xl font-semibold">{item.value}</div>
                <div className="mt-1 text-sm text-muted">{item.detail}</div>
              </div>
            ))}
          </div>
        </section>

        {loading && <div className="rounded-[18px] border border-white/10 bg-card/75 p-6 text-muted">Loading settings...</div>}
        {error && !loading && <div className="rounded-[18px] border border-destructive/30 bg-destructive/10 p-6 text-destructive">{error}</div>}

        {!loading && !error && alerts.length > 0 && (
          <section className="rounded-[24px] border border-white/10 bg-card/75 p-5 shadow-[0_18px_40px_rgba(0,0,0,0.18)]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm uppercase tracking-[0.2em] text-muted">Live alerts</p>
                <h3 className="mt-1 text-xl font-medium">Backend security notices</h3>
              </div>
              <Sparkles className="text-cyan-300" size={18} />
            </div>
            <div className="mt-4 space-y-3">
              {alerts.map((alert, index) => (
                <div key={`${alert.title}-${index}`} className="rounded-[16px] border border-white/10 bg-white/5 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-medium">{alert.title}</div>
                    <span className="rounded-full bg-primary/15 px-2 py-1 text-[11px] uppercase tracking-[0.18em] text-primary">
                      {alert.type}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-muted">{alert.detail}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {settingsSections.map((section) => (
          <div key={section.title}>
            <h3 className="mb-3 text-sm font-medium uppercase text-muted">{section.title}</h3>
            <div className="overflow-hidden rounded-[18px] border border-white/10 bg-card/90 shadow-[0_18px_40px_rgba(0,0,0,0.15)]">
              {section.items.map((item, index) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={item.onClick}
                    className={`flex w-full items-center gap-4 border-b border-white/8 p-4 text-left transition-colors hover:bg-card-surface2 ${
                      index !== section.items.length - 1 ? '' : 'border-b-0'
                    }`}
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-[12px]" style={{ backgroundColor: item.iconBg }}>
                      <Icon size={20} style={{ color: item.iconColor }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="mb-0.5 font-medium">{item.title}</div>
                      <div className="text-sm text-muted">{item.subtitle}</div>
                    </div>
                    {item.showToggle ? (
                      <div className={`relative h-6 w-12 rounded-full transition-colors ${theme === 'dark' ? 'bg-primary' : 'bg-card-surface2'}`}>
                        <div className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${theme === 'dark' ? 'translate-x-6' : 'translate-x-0.5'}`} />
                      </div>
                    ) : (
                      <ChevronRight size={20} className="text-muted" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <section className="rounded-[24px] border border-white/10 bg-card/75 p-5 shadow-[0_18px_40px_rgba(0,0,0,0.16)]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm uppercase tracking-[0.2em] text-muted">Control center</p>
              <h3 className="mt-1 text-xl font-medium">Telegram and device lock</h3>
            </div>
            <MessageCircle className="text-cyan-300" size={18} />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-[18px] border border-white/10 bg-white/5 p-4">
              <div className="text-xs uppercase tracking-[0.18em] text-muted">Telegram</div>
              <div className="mt-2 text-lg font-medium">{telegramBotToken ? 'Connected' : 'Not connected'}</div>
              <div className="mt-1 text-sm text-muted">
                {botInfo.enabled && botInfo.username ? `@${botInfo.username} is available for alerts.` : 'Save your bot token and chat ID to activate alerts.'}
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => setShowTelegramModal(true)}
                  className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
                >
                  Configure
                </button>
                <button
                  onClick={handleTestTelegram}
                  disabled={saveBusy}
                  className="rounded-full bg-card-surface2 px-4 py-2 text-sm font-medium text-foreground disabled:opacity-60"
                >
                  Test
                </button>
              </div>
            </div>
            <div className="rounded-[18px] border border-white/10 bg-white/5 p-4">
              <div className="text-xs uppercase tracking-[0.18em] text-muted">Device lock</div>
              <div className="mt-2 text-lg font-medium">{pinEnabled ? 'Enabled' : 'Off'}</div>
              <div className="mt-1 text-sm text-muted">
                {pinEnabled
                  ? `Unlock stays active for ${pinTimeoutMinutes} minutes after verification.`
                  : 'Set a PIN to protect the app with a secure unlock flow.'}
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => setShowPinModal(true)}
                  className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
                >
                  {pinEnabled ? 'Update' : 'Set up'}
                </button>
                <button
                  onClick={() => navigate('/lock')}
                  className="rounded-full bg-card-surface2 px-4 py-2 text-sm font-medium text-foreground"
                >
                  Open lock screen
                </button>
              </div>
            </div>
          </div>
          {telegramStatus && <div className="mt-4 rounded-[14px] border border-white/10 bg-white/5 p-3 text-sm text-muted">{telegramStatus}</div>}
        </section>

        <div className="pt-2 pb-4 space-y-3">
          <button
            onClick={() => {
              localStorage.removeItem('isLoggedIn');
              localStorage.removeItem('userEmail');
              localStorage.removeItem('userName');
              window.location.href = '/logout';
            }}
            className="w-full flex items-center justify-center gap-2 rounded-[14px] border border-destructive/30 bg-destructive/10 py-3 text-sm font-medium text-destructive hover:bg-destructive/20 transition-colors"
          >
            Sign Out
          </button>
          <div className="text-center text-sm text-muted">UptimeWatch v2.0</div>
        </div>
      </div>

      {showTelegramModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setShowTelegramModal(false)}>
          <div
            className="w-full max-w-md space-y-5 rounded-[24px] border border-white/10 bg-card p-5 shadow-[0_30px_80px_rgba(0,0,0,0.4)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-[0.18em] text-muted">Telegram integration</div>
                <h3 className="mt-1 text-xl font-medium">Connect your bot</h3>
              </div>
              <button onClick={() => setShowTelegramModal(false)} className="rounded-lg bg-card-surface2 px-3 py-2 text-sm">
                Close
              </button>
            </div>

            <div className="rounded-[16px] border border-white/10 bg-white/5 p-4 text-sm text-muted">
              {botInfo.enabled && botInfo.username
                ? `Server bot is online as @${botInfo.username}. Save your token and chat ID here to send alerts.`
                : 'The backend bot is currently offline. You can still save your user token and chat ID for alert delivery.'}
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium">Bot Token</label>
                <input
                  type="text"
                  value={telegramBotToken}
                  onChange={(e) => setTelegramBotToken(e.target.value)}
                  placeholder="Enter your bot token"
                  className="w-full rounded-[14px] border border-white/10 bg-input-background px-4 py-3 outline-none transition-colors focus:border-primary"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium">Chat ID</label>
                <input
                  type="text"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  placeholder="Enter your chat ID"
                  className="w-full rounded-[14px] border border-white/10 bg-input-background px-4 py-3 outline-none transition-colors focus:border-primary"
                />
              </div>
            </div>

            <div className="flex gap-3">
              <button onClick={() => setShowTelegramModal(false)} className="flex-1 rounded-[14px] bg-card-surface2 py-3 font-medium">
                Cancel
              </button>
              <button
                onClick={handleSaveTelegram}
                disabled={saveBusy}
                className="flex-1 rounded-[14px] bg-primary py-3 font-medium text-primary-foreground disabled:opacity-60"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {showPinModal && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/60 sm:items-center sm:justify-center sm:p-4" onClick={() => setShowPinModal(false)}>
          <div
            className="w-full rounded-t-[28px] border border-white/10 bg-card p-5 shadow-[0_-30px_80px_rgba(0,0,0,0.45)] sm:max-w-md sm:rounded-[28px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-[0.18em] text-muted">Device lock</div>
                <h3 className="mt-1 text-xl font-medium">{pinEnabled ? 'Verify and refresh' : 'Set up PIN lock'}</h3>
              </div>
              <button onClick={() => setShowPinModal(false)} className="rounded-lg bg-card-surface2 px-3 py-2 text-sm">
                Close
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {!pinEnabled && (
                <div className="rounded-[16px] border border-white/10 bg-white/5 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm text-foreground">Unlock window</span>
                    <span className="text-xs uppercase tracking-[0.18em] text-muted">{pinTimeoutMinutes} min</span>
                  </div>
                  <input
                    type="range"
                    min="2"
                    max="15"
                    value={pinTimeoutMinutes}
                    onChange={(e) => setPinTimeoutMinutes(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer appearance-none rounded-full bg-card-surface2"
                  />
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm font-medium">PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={pinValue}
                  onChange={(e) => setPinValue(e.target.value)}
                  placeholder="Enter a 4+ digit PIN"
                  className="w-full rounded-[14px] border border-white/10 bg-input-background px-4 py-3 outline-none transition-colors focus:border-primary"
                />
              </div>

              {!pinEnabled && (
                <div>
                  <label className="mb-2 block text-sm font-medium">Confirm PIN</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    value={pinConfirm}
                    onChange={(e) => setPinConfirm(e.target.value)}
                    placeholder="Confirm your PIN"
                    className="w-full rounded-[14px] border border-white/10 bg-input-background px-4 py-3 outline-none transition-colors focus:border-primary"
                  />
                </div>
              )}

              <div className="rounded-[16px] border border-white/10 bg-white/5 p-4 text-sm text-muted">
                {pinEnabled
                  ? 'Enter your current PIN to renew the unlock cookie.'
                  : 'This enables the existing backend PIN protection and sets a short unlock cookie for the live app.'}
              </div>

              {pinError && <div className="rounded-[14px] border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{pinError}</div>}

              <div className="flex gap-3">
                <button onClick={() => setShowPinModal(false)} className="flex-1 rounded-[14px] bg-card-surface2 py-3 font-medium">
                  Cancel
                </button>
                <button
                  onClick={handlePinSubmit}
                  disabled={pinBusy}
                  className="flex-1 rounded-[14px] bg-primary py-3 font-medium text-primary-foreground disabled:opacity-60"
                >
                  {pinEnabled ? 'Unlock' : 'Enable'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showScheduler && (
        <TelegramScheduler
          telegramReady={Boolean(telegramBotToken && telegramChatId)}
          onClose={() => setShowScheduler(false)}
          onSchedule={handleScheduleAlert}
        />
      )}

      <BottomNav />
    </div>
  );
}

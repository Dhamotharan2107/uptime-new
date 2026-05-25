import { useState } from 'react';
import {
  Lock,
  Clock,
  MessageCircle,
  Download,
  Upload,
  Shield,
  ChevronRight,
  Sun,
  Moon,
  Bell,
  Fingerprint,
  Globe,
  Database,
  User,
  Calendar,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import BottomNav from '../components/BottomNav';
import { useTheme } from '../context/ThemeContext';
import TelegramScheduler, { ScheduledAlert } from '../components/TelegramScheduler';

export default function Settings() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [showTelegramModal, setShowTelegramModal] = useState(false);
  const [showScheduler, setShowScheduler] = useState(false);
  const [telegramBotToken, setTelegramBotToken] = useState(
    localStorage.getItem('telegramBotToken') || ''
  );
  const [telegramChatId, setTelegramChatId] = useState(
    localStorage.getItem('telegramChatId') || ''
  );
  const [scheduledAlerts, setScheduledAlerts] = useState<ScheduledAlert[]>(() => {
    const saved = localStorage.getItem('scheduledAlerts');
    return saved ? JSON.parse(saved) : [];
  });

  const handleSaveTelegram = () => {
    localStorage.setItem('telegramBotToken', telegramBotToken);
    localStorage.setItem('telegramChatId', telegramChatId);
    setShowTelegramModal(false);
  };

  const handleScheduleAlert = (alert: ScheduledAlert) => {
    const newAlerts = [...scheduledAlerts, alert];
    setScheduledAlerts(newAlerts);
    localStorage.setItem('scheduledAlerts', JSON.stringify(newAlerts));
  };

  const settingsSections = [
    {
      title: 'Account',
      items: [
        {
          id: 'profile',
          icon: User,
          iconColor: 'var(--primary)',
          iconBg: 'rgba(124, 106, 255, 0.2)',
          title: 'Profile',
          subtitle: 'Manage your account',
          onClick: () => navigate('/profile'),
        },
        {
          id: 'security',
          icon: Lock,
          iconColor: 'var(--primary)',
          iconBg: 'rgba(124, 106, 255, 0.2)',
          title: 'Security',
          subtitle: 'Password and authentication',
        },
        {
          id: 'biometric',
          icon: Fingerprint,
          iconColor: '#06B6D4',
          iconBg: 'rgba(6, 182, 212, 0.2)',
          title: 'Biometric Login',
          subtitle: 'Use fingerprint or face ID',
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
          iconBg: 'rgba(245, 158, 11, 0.2)',
          title: 'Theme',
          subtitle: theme === 'dark' ? 'Dark mode' : 'Light mode',
          onClick: toggleTheme,
          showToggle: true,
        },
        {
          id: 'language',
          icon: Globe,
          iconColor: '#06B6D4',
          iconBg: 'rgba(6, 182, 212, 0.2)',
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
          iconBg: 'rgba(34, 197, 94, 0.2)',
          title: 'Push Notifications',
          subtitle: 'Enable push notifications',
        },
        {
          id: 'telegram',
          icon: MessageCircle,
          iconColor: '#06B6D4',
          iconBg: 'rgba(6, 182, 212, 0.2)',
          title: 'Telegram Alerts',
          subtitle: telegramBotToken ? 'Connected' : 'Not connected',
          onClick: () => setShowTelegramModal(true),
        },
        {
          id: 'schedule',
          icon: Calendar,
          iconColor: 'var(--primary)',
          iconBg: 'rgba(124, 106, 255, 0.2)',
          title: 'Schedule Alerts',
          subtitle: `${scheduledAlerts.length} scheduled`,
          onClick: () => setShowScheduler(true),
        },
        {
          id: 'autolock',
          icon: Clock,
          iconColor: 'var(--warning)',
          iconBg: 'rgba(245, 158, 11, 0.2)',
          title: 'Auto-lock',
          subtitle: '5 minutes',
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
          iconBg: 'rgba(124, 106, 255, 0.2)',
          title: 'Backup & Export',
          subtitle: 'Export your data securely',
        },
        {
          id: 'import',
          icon: Upload,
          iconColor: 'var(--success)',
          iconBg: 'rgba(34, 197, 94, 0.2)',
          title: 'Import',
          subtitle: 'Import data from other apps',
        },
        {
          id: 'storage',
          icon: Database,
          iconColor: '#06B6D4',
          iconBg: 'rgba(6, 182, 212, 0.2)',
          title: 'Storage',
          subtitle: '124 MB used',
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
          iconBg: 'rgba(239, 68, 68, 0.2)',
          title: 'Breach Monitor',
          subtitle: 'Check for compromised accounts',
        },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="p-6 space-y-6">
        <h1 className="text-2xl font-medium text-foreground">Settings</h1>

        {settingsSections.map((section) => (
          <div key={section.title}>
            <h3 className="text-muted text-sm font-medium mb-3 uppercase">
              {section.title}
            </h3>
            <div className="bg-card rounded-[14px] overflow-hidden">
              {section.items.map((item, index) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={item.onClick}
                    className={`w-full flex items-center gap-4 p-4 text-left transition-colors hover:bg-card-surface2 ${
                      index !== section.items.length - 1 ? 'border-b border-border' : ''
                    }`}
                  >
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: item.iconBg }}
                    >
                      <Icon size={20} style={{ color: item.iconColor }} />
                    </div>
                    <div className="flex-1">
                      <div className="text-foreground font-medium mb-0.5">
                        {item.title}
                      </div>
                      <div className="text-muted text-sm">{item.subtitle}</div>
                    </div>
                    {item.showToggle ? (
                      <div
                        className={`w-12 h-6 rounded-full transition-colors relative ${
                          theme === 'dark' ? 'bg-primary' : 'bg-card-surface2'
                        }`}
                      >
                        <div
                          className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-transform ${
                            theme === 'dark' ? 'translate-x-6' : 'translate-x-0.5'
                          }`}
                        />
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

        <div className="pt-8 pb-4 text-center">
          <div className="text-muted text-sm">OpenTracker v2.0</div>
          <a
            href="https://inotech.io"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary text-sm hover:underline"
          >
            inotech.io
          </a>
        </div>
      </div>

      {showTelegramModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6"
          onClick={() => setShowTelegramModal(false)}
        >
          <div
            className="w-full max-w-md bg-card rounded-[14px] p-6 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-medium text-foreground">
                Telegram Integration
              </h3>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-foreground text-sm font-medium mb-2">
                  Bot Token
                </label>
                <input
                  type="text"
                  value={telegramBotToken}
                  onChange={(e) => setTelegramBotToken(e.target.value)}
                  placeholder="Enter your bot token"
                  className="w-full px-4 py-3 bg-input-background rounded-[10px] text-foreground placeholder-muted border-2 border-transparent focus:border-primary outline-none transition-colors"
                />
                <p className="text-muted text-xs mt-1">
                  Get it from @BotFather on Telegram
                </p>
              </div>

              <div>
                <label className="block text-foreground text-sm font-medium mb-2">
                  Chat ID
                </label>
                <input
                  type="text"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  placeholder="Enter your chat ID"
                  className="w-full px-4 py-3 bg-input-background rounded-[10px] text-foreground placeholder-muted border-2 border-transparent focus:border-primary outline-none transition-colors"
                />
                <p className="text-muted text-xs mt-1">
                  Get it from @userinfobot on Telegram
                </p>
              </div>

              <div className="bg-card-surface2 rounded-[10px] p-4">
                <h4 className="text-foreground font-medium mb-2 text-sm">
                  How to set up:
                </h4>
                <ol className="text-muted text-xs space-y-1 list-decimal list-inside">
                  <li>Open Telegram and search for @BotFather</li>
                  <li>Create a new bot with /newbot command</li>
                  <li>Copy the bot token and paste above</li>
                  <li>Search for @userinfobot to get your chat ID</li>
                  <li>Start a chat with your bot</li>
                </ol>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setShowTelegramModal(false)}
                className="flex-1 py-3 rounded-[10px] bg-card-surface2 text-foreground font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveTelegram}
                className="flex-1 py-3 rounded-[10px] bg-primary text-primary-foreground font-medium"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {showScheduler && (
        <TelegramScheduler
          onClose={() => setShowScheduler(false)}
          onSchedule={handleScheduleAlert}
        />
      )}

      <BottomNav />
    </div>
  );
}

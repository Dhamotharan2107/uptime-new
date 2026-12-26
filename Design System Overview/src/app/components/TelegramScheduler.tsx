import { useState } from 'react';
import { Bell, Clock, X, Calendar, Send, Trash2 } from 'lucide-react';

interface TelegramSchedulerProps {
  telegramReady: boolean;
  onClose: () => void;
  onSchedule: (alert: ScheduledAlert) => void;
}

export interface ScheduledAlert {
  id: number;
  message: string;
  scheduleType: 'once' | 'daily' | 'weekly';
  time: string;
  date?: string;
  enabled: boolean;
}

export default function TelegramScheduler({ telegramReady, onClose, onSchedule }: TelegramSchedulerProps) {
  const [message, setMessage] = useState('');
  const [scheduleType, setScheduleType] = useState<'once' | 'daily' | 'weekly'>('daily');
  const [time, setTime] = useState('09:00');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [sending, setSending] = useState(false);
  const [savedAlerts, setSavedAlerts] = useState<ScheduledAlert[]>(() => {
    const saved = localStorage.getItem('scheduledAlerts');
    return saved ? JSON.parse(saved) : [];
  });

  const handleSchedule = async () => {
    if (!message.trim()) {
      alert('Please enter a message');
      return;
    }

    if (!telegramReady) {
      alert('Link your Telegram bot in Settings first');
      return;
    }

    const alert: ScheduledAlert = {
      id: Date.now(),
      message,
      scheduleType,
      time,
      date: scheduleType === 'once' ? date : undefined,
      enabled: true,
    };

    onSchedule(alert);
    setSavedAlerts((prev) => [...prev, alert]);
    setMessage('');
  };

  const handleSendNow = async () => {
    if (!message.trim()) return;
    setSending(true);
    try {
      const res = await fetch('/api/telegram/send-scheduled', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: message.trim() }),
      });
      if (res.ok) {
        alert('Message sent to your Telegram!');
        setMessage('');
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to send');
      }
    } catch {
      alert('Failed to send');
    } finally {
      setSending(false);
    }
  };

  const deleteAlert = (id: number) => {
    const updated = savedAlerts.filter((a) => a.id !== id);
    setSavedAlerts(updated);
    localStorage.setItem('scheduledAlerts', JSON.stringify(updated));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center" onClick={onClose}>
      <div
        className="w-full max-w-md space-y-5 rounded-t-[28px] border border-white/10 bg-card p-6 shadow-[0_-30px_80px_rgba(0,0,0,0.45)] sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/20">
              <Bell size={20} className="text-primary" />
            </div>
            <h3 className="text-xl font-medium text-foreground">Schedule Telegram Alert</h3>
          </div>
          <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-lg bg-card-surface2">
            <X size={18} className="text-foreground" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-foreground">Message</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Enter your alert message..."
              rows={3}
              className="w-full resize-none rounded-[14px] border border-white/10 bg-input-background px-4 py-3 text-foreground outline-none transition-colors focus:border-primary"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-foreground">Schedule Type</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: 'once', label: 'Once', icon: Calendar },
                { value: 'daily', label: 'Daily', icon: Clock },
                { value: 'weekly', label: 'Weekly', icon: Bell },
              ].map((type) => {
                const Icon = type.icon;
                return (
                  <button
                    key={type.value}
                    onClick={() => setScheduleType(type.value as any)}
                    className={`flex flex-col items-center gap-1 rounded-[14px] px-4 py-3 font-medium transition-all ${
                      scheduleType === type.value
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-card-surface2 text-muted'
                    }`}
                  >
                    <Icon size={20} />
                    <span className="text-xs">{type.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {scheduleType === 'once' && (
            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                min={new Date().toISOString().split('T')[0]}
                className="w-full rounded-[14px] border border-white/10 bg-input-background px-4 py-3 text-foreground outline-none transition-colors focus:border-primary"
              />
            </div>
          )}

          <div>
            <label className="mb-2 block text-sm font-medium text-foreground">Time</label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full rounded-[14px] border border-white/10 bg-input-background px-4 py-3 text-foreground outline-none transition-colors focus:border-primary"
            />
          </div>

          <div className="flex gap-2">
            <button
              onClick={handleSchedule}
              disabled={!telegramReady || !message.trim()}
              className="flex-1 rounded-[14px] bg-card-surface2 py-3 font-medium text-foreground disabled:opacity-40"
            >
              Save Schedule
            </button>
            <button
              onClick={handleSendNow}
              disabled={sending || !telegramReady || !message.trim()}
              className="flex items-center justify-center gap-2 rounded-[14px] bg-primary py-3 font-medium text-primary-foreground disabled:opacity-40"
            >
              <Send size={16} />
              Send Now
            </button>
          </div>
        </div>

        {savedAlerts.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-muted">Saved alerts ({savedAlerts.length})</h4>
            {savedAlerts.map((alert) => (
              <div key={alert.id} className="flex items-center justify-between rounded-[14px] border border-white/10 bg-white/5 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-foreground">{alert.message}</p>
                  <p className="text-xs text-muted">
                    {alert.scheduleType === 'once' && alert.date
                      ? `${alert.date} at ${alert.time}`
                      : `${alert.scheduleType} at ${alert.time}`}
                  </p>
                </div>
                <button onClick={() => deleteAlert(alert.id)} className="ml-2 rounded-lg bg-rose-500/15 p-1.5 text-rose-400">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
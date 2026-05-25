import { useState } from 'react';
import { Bell, Clock, X, Calendar } from 'lucide-react';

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

  const handleSchedule = () => {
    if (!message.trim()) {
      alert('Please enter a message');
      return;
    }

    if (!telegramReady) {
      alert('Please configure Telegram bot in Settings first');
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
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md space-y-6 rounded-t-[28px] border border-white/10 bg-card p-6 shadow-[0_-30px_80px_rgba(0,0,0,0.45)] sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/20">
              <Bell size={20} className="text-primary" />
            </div>
            <h3 className="text-xl font-medium text-foreground">Schedule Telegram Alert</h3>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-card-surface2"
          >
            <X size={18} className="text-foreground" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-foreground">Alert Message</label>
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

          <div className="rounded-[16px] border border-white/10 bg-white/5 p-4">
            <h4 className="mb-2 flex items-center gap-2 text-sm font-medium text-foreground">
              <Bell size={16} className="text-primary" />
              Alert Preview
            </h4>
            <p className="text-xs text-muted">{message || 'Your message will appear here'}</p>
            <p className="mt-2 text-xs text-muted">
              {scheduleType === 'once' && `On ${date} at ${time}`}
              {scheduleType === 'daily' && `Every day at ${time}`}
              {scheduleType === 'weekly' && `Every week at ${time}`}
            </p>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 rounded-[14px] bg-card-surface2 py-3 font-medium text-foreground"
          >
            Cancel
          </button>
          <button
            onClick={handleSchedule}
            className="flex-1 rounded-[14px] bg-primary py-3 font-medium text-primary-foreground"
          >
            Schedule Alert
          </button>
        </div>
      </div>
    </div>
  );
}

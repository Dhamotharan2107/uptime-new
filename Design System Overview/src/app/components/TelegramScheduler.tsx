import { useState } from 'react';
import { Bell, Clock, X, Calendar } from 'lucide-react';

interface TelegramSchedulerProps {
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

export default function TelegramScheduler({ onClose, onSchedule }: TelegramSchedulerProps) {
  const [message, setMessage] = useState('');
  const [scheduleType, setScheduleType] = useState<'once' | 'daily' | 'weekly'>('daily');
  const [time, setTime] = useState('09:00');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);

  const handleSchedule = () => {
    if (!message.trim()) {
      alert('Please enter a message');
      return;
    }

    const telegramBotToken = localStorage.getItem('telegramBotToken');
    const telegramChatId = localStorage.getItem('telegramChatId');

    if (!telegramBotToken || !telegramChatId) {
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
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-card rounded-[14px] p-6 space-y-6 scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
              <Bell size={20} className="text-primary" />
            </div>
            <h3 className="text-xl font-medium text-foreground">
              Schedule Telegram Alert
            </h3>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-card-surface2 flex items-center justify-center"
          >
            <X size={20} className="text-foreground" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-foreground text-sm font-medium mb-2">
              Alert Message
            </label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Enter your alert message..."
              rows={3}
              className="w-full px-4 py-3 bg-input-background rounded-[10px] text-foreground placeholder-muted border-2 border-transparent focus:border-primary outline-none transition-colors resize-none"
            />
          </div>

          <div>
            <label className="block text-foreground text-sm font-medium mb-2">
              Schedule Type
            </label>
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
                    className={`px-4 py-3 rounded-[10px] font-medium transition-all flex flex-col items-center gap-1 ${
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
              <label className="block text-foreground text-sm font-medium mb-2">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                min={new Date().toISOString().split('T')[0]}
                className="w-full px-4 py-3 bg-input-background rounded-[10px] text-foreground border-2 border-transparent focus:border-primary outline-none transition-colors"
              />
            </div>
          )}

          <div>
            <label className="block text-foreground text-sm font-medium mb-2">
              Time
            </label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full px-4 py-3 bg-input-background rounded-[10px] text-foreground border-2 border-transparent focus:border-primary outline-none transition-colors"
            />
          </div>

          <div className="bg-card-surface2 rounded-[10px] p-4">
            <h4 className="text-foreground font-medium mb-2 text-sm flex items-center gap-2">
              <Bell size={16} className="text-primary" />
              Alert Preview
            </h4>
            <p className="text-muted text-xs">
              {message || 'Your message will appear here'}
            </p>
            <p className="text-muted text-xs mt-2">
              {scheduleType === 'once' && `On ${date} at ${time}`}
              {scheduleType === 'daily' && `Every day at ${time}`}
              {scheduleType === 'weekly' && `Every week at ${time}`}
            </p>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-3 rounded-[10px] bg-card-surface2 text-foreground font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleSchedule}
            className="flex-1 py-3 rounded-[10px] bg-primary text-primary-foreground font-medium"
          >
            Schedule Alert
          </button>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Lock, Monitor, Key, AlertTriangle } from 'lucide-react';
import BottomNav from '../components/BottomNav';

export default function Activity() {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 2400);
    return () => window.clearInterval(timer);
  }, []);

  const baseActivities = [
    {
      id: 1,
      type: 'auth',
      icon: Lock,
      color: 'var(--primary)',
      bgColor: 'rgba(124, 106, 255, 0.2)',
      action: 'Successful login',
      detail: 'iPhone 14 Pro • San Francisco, CA',
      time: '2 min ago',
      date: 'today',
    },
    {
      id: 2,
      type: 'monitor',
      icon: Monitor,
      color: 'var(--gradient-end)',
      bgColor: 'rgba(6, 182, 212, 0.2)',
      action: 'Monitor alert resolved',
      detail: 'api.example.com is back online',
      time: '15 min ago',
      date: 'today',
    },
    {
      id: 3,
      type: 'vault',
      icon: Key,
      color: 'var(--success)',
      bgColor: 'rgba(34, 197, 94, 0.2)',
      action: 'Password updated',
      detail: 'GitHub account password changed',
      time: '1 hour ago',
      date: 'today',
    },
    {
      id: 4,
      type: 'alert',
      icon: AlertTriangle,
      color: 'var(--destructive)',
      bgColor: 'rgba(239, 68, 68, 0.2)',
      action: 'Security alert',
      detail: 'Weak password detected in Bank Account',
      time: '3 hours ago',
      date: 'today',
    },
    {
      id: 5,
      type: 'auth',
      icon: Lock,
      color: 'var(--primary)',
      bgColor: 'rgba(124, 106, 255, 0.2)',
      action: 'Failed login attempt',
      detail: 'Unknown device • Moscow, Russia',
      time: '9:42 AM',
      date: 'yesterday',
    },
    {
      id: 6,
      type: 'monitor',
      icon: Monitor,
      color: 'var(--gradient-end)',
      bgColor: 'rgba(6, 182, 212, 0.2)',
      action: 'New monitor added',
      detail: 'shop.store.com',
      time: '8:15 AM',
      date: 'yesterday',
    },
  ];

  const activities = useMemo(
    () =>
      baseActivities.map((activity, index) => ({
        ...activity,
        time:
          index === 0
            ? `${2 + (tick % 3)} min ago`
            : index === 1
            ? `${12 + (tick % 4)} min ago`
            : index === 2
            ? `${1 + (tick % 2)} hour ago`
            : activity.time,
      })),
    [tick]
  );

  const groupedActivities = activities.reduce((acc, activity) => {
    if (!acc[activity.date]) {
      acc[activity.date] = [];
    }
    acc[activity.date].push(activity);
    return acc;
  }, {} as Record<string, typeof activities>);

  return (
    <div className="min-h-screen bg-background pb-32 md:pb-8 md:ml-64 text-foreground">
      {/* Header */}
      <div className="px-5 pt-12 md:pt-8 pb-3 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black tracking-tight">Activity</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Recent events across your workspace</p>
        </div>
      </div>

      <div className="px-5 space-y-4">
        <div className="relative">
          <div className="absolute left-[17px] top-10 bottom-0 w-[2px] bg-border" />

          {Object.entries(groupedActivities).map(([date, items]) => (
            <div key={date}>
              <div className="mb-3">
                <span className="inline-block px-3 py-1 rounded-lg bg-secondary text-muted-foreground text-xs font-semibold capitalize">
                  {date}
                </span>
              </div>

              <div className="space-y-3 pb-4">
                {items.map((activity) => {
                  const Icon = activity.icon;
                  return (
                    <div key={activity.id} className="flex gap-3 relative">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center relative z-10 shrink-0"
                        style={{ backgroundColor: activity.bgColor }}
                      >
                        <Icon size={16} style={{ color: activity.color }} />
                      </div>

                      <div className="flex-1 rounded-[16px] bg-card border border-border p-3.5">
                        <div className="text-sm font-semibold text-foreground">
                          {activity.action}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {activity.detail}
                        </div>
                        <div className="text-[10px] text-muted-foreground/60 mt-1.5">{activity.time}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <BottomNav />
    </div>
  );
}

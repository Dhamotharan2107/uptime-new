import { Lock, Monitor, Key, AlertTriangle, Sparkles } from 'lucide-react';
import BottomNav from '../components/BottomNav';

export default function Activity() {
  const activities = [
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

  const groupedActivities = activities.reduce((acc, activity) => {
    if (!acc[activity.date]) {
      acc[activity.date] = [];
    }
    acc[activity.date].push(activity);
    return acc;
  }, {} as Record<string, typeof activities>);

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="p-6 space-y-6">
        <h1 className="text-2xl font-medium text-foreground">Activity</h1>

        <div className="relative">
          <div className="absolute left-5 top-0 bottom-0 w-0.5 bg-card-surface2" />

          <div className="space-y-6">
            {Object.entries(groupedActivities).map(([date, items]) => (
              <div key={date}>
                <div className="mb-4">
                  <span className="px-3 py-1 rounded-[6px] bg-card-surface2 text-primary text-sm font-medium capitalize">
                    {date}
                  </span>
                </div>

                <div className="space-y-4">
                  {items.map((activity) => {
                    const Icon = activity.icon;
                    return (
                      <div key={activity.id} className="flex gap-4 relative">
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center relative z-10 flex-shrink-0"
                          style={{ backgroundColor: activity.bgColor }}
                        >
                          <Icon size={20} style={{ color: activity.color }} />
                        </div>

                        <div className="flex-1 bg-card rounded-[14px] p-4">
                          <div className="text-foreground font-medium mb-1">
                            {activity.action}
                          </div>
                          <div className="text-muted text-sm mb-2">
                            {activity.detail}
                          </div>
                          <div className="text-muted text-xs">{activity.time}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-gradient-to-r from-[var(--primary)] to-[var(--gradient-end)] rounded-[14px] p-[2px]">
          <div className="bg-card rounded-[14px] p-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[var(--primary)] to-[var(--gradient-end)] flex items-center justify-center flex-shrink-0">
                <Sparkles size={24} className="text-foreground" />
              </div>
              <div className="flex-1">
                <h3 className="text-foreground text-lg font-medium mb-2">
                  AI Security Audit
                </h3>
                <p className="text-muted text-sm mb-4">
                  Let AI analyze your security posture and get personalized
                  recommendations to improve your score.
                </p>
                <button className="w-full py-3 rounded-[10px] bg-primary text-foreground font-medium flex items-center justify-center gap-2">
                  Run Audit <Sparkles size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <BottomNav />
    </div>
  );
}

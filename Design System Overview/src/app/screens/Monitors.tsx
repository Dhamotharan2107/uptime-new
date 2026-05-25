import { useState } from 'react';
import { Plus, Globe } from 'lucide-react';
import BottomNav from '../components/BottomNav';

export default function Monitors() {
  const [filter, setFilter] = useState('all');

  const monitors = [
    {
      id: 1,
      domain: 'api.example.com',
      favicon: '🌐',
      status: 'up',
      uptime: '99.9%',
      ssl: '89d',
      ping: '45ms',
      flag: '🇺🇸',
    },
    {
      id: 2,
      domain: 'app.company.io',
      favicon: '📱',
      status: 'up',
      uptime: '100%',
      ssl: '120d',
      ping: '32ms',
      flag: '🇬🇧',
    },
    {
      id: 3,
      domain: 'cdn.assets.net',
      favicon: '☁️',
      status: 'down',
      uptime: '94.2%',
      ssl: '12d',
      ping: 'N/A',
      flag: '🇩🇪',
    },
    {
      id: 4,
      domain: 'shop.store.com',
      favicon: '🛒',
      status: 'up',
      uptime: '98.5%',
      ssl: '203d',
      ping: '58ms',
      flag: '🇺🇸',
    },
  ];

  const filteredMonitors = monitors.filter((m) => {
    if (filter === 'all') return true;
    return m.status === filter;
  });

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-medium text-foreground">Monitors</h1>
          <button className="w-10 h-10 rounded-[10px] bg-primary flex items-center justify-center">
            <Plus size={20} className="text-foreground" />
          </button>
        </div>

        <div className="flex gap-2">
          {['all', 'up', 'down'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-[6px] text-sm font-medium capitalize transition-colors ${
                filter === f
                  ? 'bg-primary text-foreground'
                  : 'bg-card-surface2 text-muted'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {filteredMonitors.map((monitor) => {
            const isDown = monitor.status === 'down';
            return (
              <div
                key={monitor.id}
                className={`rounded-[14px] p-4 ${
                  isDown
                    ? 'bg-destructive/10 border-2 border-[var(--destructive)]'
                    : 'bg-card'
                }`}
              >
                <div className="flex items-start gap-3 mb-3">
                  <div className="w-10 h-10 rounded-lg bg-card-surface2 flex items-center justify-center text-xl">
                    {monitor.favicon}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-foreground font-medium">
                        {monitor.domain}
                      </span>
                      <span className="text-lg">{monitor.flag}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-2 h-2 rounded-full ${
                          isDown
                            ? 'bg-destructive'
                            : 'bg-success animate-pulse'
                        }`}
                      />
                      <span
                        className={`text-xs font-medium ${
                          isDown ? 'text-destructive' : 'text-success'
                        }`}
                      >
                        {monitor.status.toUpperCase()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <div
                    className={`flex-1 px-3 py-1.5 rounded-[6px] text-center ${
                      parseFloat(monitor.uptime) >= 99
                        ? 'bg-success/20 text-success'
                        : 'bg-warning/20 text-warning'
                    }`}
                  >
                    <div className="text-xs font-medium">{monitor.uptime}</div>
                    <div className="text-[10px] opacity-70">Uptime</div>
                  </div>
                  <div
                    className={`flex-1 px-3 py-1.5 rounded-[6px] text-center ${
                      parseInt(monitor.ssl) > 30
                        ? 'bg-success/20 text-success'
                        : 'bg-destructive/20 text-destructive'
                    }`}
                  >
                    <div className="text-xs font-medium">{monitor.ssl}</div>
                    <div className="text-[10px] opacity-70">SSL</div>
                  </div>
                  <div
                    className={`flex-1 px-3 py-1.5 rounded-[6px] text-center ${
                      monitor.ping === 'N/A' || parseInt(monitor.ping) > 100
                        ? 'bg-destructive/20 text-destructive'
                        : parseInt(monitor.ping) > 50
                        ? 'bg-warning/20 text-warning'
                        : 'bg-success/20 text-success'
                    }`}
                  >
                    <div className="text-xs font-medium">{monitor.ping}</div>
                    <div className="text-[10px] opacity-70">Ping</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <BottomNav />
    </div>
  );
}

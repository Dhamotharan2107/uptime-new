import { useState, useEffect } from 'react';
import { Search, Copy, Check, QrCode, Plus } from 'lucide-react';
import BottomNav from '../components/BottomNav';
import QRScanner from '../components/QRScanner';

export default function Authenticator() {
  const [filter, setFilter] = useState('all');
  const [timeLeft, setTimeLeft] = useState(30);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [showAddMenu, setShowAddMenu] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) return 30;
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const accounts = [
    {
      id: 1,
      icon: '📧',
      name: 'Gmail',
      issuer: 'Google',
      code: '482 916',
      category: 'personal',
      pinned: true,
    },
    {
      id: 2,
      icon: '💼',
      name: 'Slack',
      issuer: 'Workspace',
      code: '739 245',
      category: 'work',
      pinned: true,
    },
    {
      id: 3,
      icon: '🐙',
      name: 'GitHub',
      issuer: 'john-dev',
      code: '158 672',
      category: 'work',
      pinned: false,
    },
    {
      id: 4,
      icon: '🔐',
      name: 'AWS Console',
      issuer: 'Root Account',
      code: '924 381',
      category: 'work',
      pinned: false,
    },
    {
      id: 5,
      icon: '🏦',
      name: 'Bank',
      issuer: 'Checking',
      code: '567 803',
      category: 'finance',
      pinned: false,
    },
  ];

  const filteredAccounts = accounts.filter((a) => {
    if (filter === 'all') return true;
    return a.category === filter.toLowerCase();
  });

  const pinnedAccounts = filteredAccounts.filter((a) => a.pinned);
  const otherAccounts = filteredAccounts.filter((a) => !a.pinned);

  const copyCode = (id: number) => {
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleQRScan = (data: string) => {
    console.log('QR Code scanned:', data);
    setShowScanner(false);
    alert(`QR Code scanned: ${data}`);
  };

  const progressPercentage = (timeLeft / 30) * 100;
  const isLowTime = timeLeft < 5;
  const ringColor = isLowTime ? 'var(--destructive)' : 'var(--primary)';

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-medium text-foreground">Authenticator</h1>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowAddMenu(true)}
              className="w-10 h-10 rounded-[10px] bg-primary flex items-center justify-center"
            >
              <Plus size={20} className="text-primary-foreground" />
            </button>
            <div className="relative w-12 h-12">
              <svg className="w-12 h-12 transform -rotate-90">
                <circle
                  cx="24"
                  cy="24"
                  r="20"
                  stroke="var(--card-surface2)"
                  strokeWidth="4"
                  fill="none"
                />
                <circle
                  cx="24"
                  cy="24"
                  r="20"
                  stroke={ringColor}
                  strokeWidth="4"
                  fill="none"
                  strokeDasharray={`${2 * Math.PI * 20 * (progressPercentage / 100)} ${
                    2 * Math.PI * 20
                  }`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center text-sm font-medium text-foreground">
                {timeLeft}
              </div>
            </div>
          </div>
        </div>

        <div className="relative">
          <Search
            size={20}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="text"
            placeholder="Search accounts..."
            className="w-full pl-12 pr-4 py-3 bg-input-background rounded-[10px] text-foreground placeholder-muted border-none outline-none"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2">
          {['All', 'Work', 'Personal', 'Finance'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f.toLowerCase())}
              className={`px-4 py-2 rounded-[6px] text-sm font-medium whitespace-nowrap transition-colors ${
                filter === f.toLowerCase()
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-card-surface2 text-muted'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {pinnedAccounts.length > 0 && (
          <div>
            <h3 className="text-muted text-sm mb-3">Pinned</h3>
            <div className="grid grid-cols-2 gap-3">
              {pinnedAccounts.map((account) => (
                <div
                  key={account.id}
                  className="bg-card rounded-[14px] p-4 relative"
                >
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-12 h-12 rounded-lg bg-card-surface2 flex items-center justify-center text-2xl">
                      {account.icon}
                    </div>
                    <div className="text-center">
                      <div className="text-foreground font-medium text-sm mb-0.5">
                        {account.name}
                      </div>
                      <div className="text-muted text-xs">{account.issuer}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="px-1.5 py-0.5 rounded bg-primary/20 text-primary text-xs">
                        {account.category}
                      </span>
                    </div>
                    <div
                      className="text-3xl font-medium text-foreground tracking-wider"
                      style={{ fontFamily: 'var(--font-family-mono)' }}
                    >
                      {account.code}
                    </div>
                    <div className="w-full h-1 bg-card-surface2 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${progressPercentage}%`,
                          backgroundColor: ringColor,
                        }}
                      />
                    </div>
                    <button
                      onClick={() => copyCode(account.id)}
                      className={`w-full py-2 rounded-[10px] font-medium transition-colors ${
                        copiedId === account.id
                          ? 'bg-success text-foreground'
                          : 'bg-primary text-primary-foreground'
                      }`}
                    >
                      {copiedId === account.id ? (
                        <span className="flex items-center justify-center gap-2">
                          <Check size={16} /> Copied
                        </span>
                      ) : (
                        <span className="flex items-center justify-center gap-2">
                          <Copy size={16} /> Copy
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {otherAccounts.length > 0 && (
          <div>
            <h3 className="text-muted text-sm mb-3">All Accounts</h3>
            <div className="space-y-3">
              {otherAccounts.map((account) => (
                <div key={account.id} className="bg-card rounded-[14px] p-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-lg bg-card-surface2 flex items-center justify-center text-2xl">
                      {account.icon}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-foreground font-medium">
                          {account.name}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-[6px] bg-primary/20 text-primary text-xs">
                          {account.category}
                        </span>
                      </div>
                      <div className="text-muted text-sm mb-2">
                        {account.issuer}
                      </div>
                      <div
                        className="text-2xl font-medium text-foreground mb-2 tracking-wider"
                        style={{ fontFamily: 'var(--font-family-mono)' }}
                      >
                        {account.code}
                      </div>
                      <div className="w-full h-1 bg-card-surface2 rounded-full overflow-hidden mb-3">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${progressPercentage}%`,
                            backgroundColor: ringColor,
                          }}
                        />
                      </div>
                    </div>
                    <button
                      onClick={() => copyCode(account.id)}
                      className="w-10 h-10 rounded-lg bg-card-surface2 flex items-center justify-center"
                    >
                      {copiedId === account.id ? (
                        <Check size={20} className="text-success" />
                      ) : (
                        <Copy size={20} className="text-primary" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {showAddMenu && (
        <div
          className="fixed inset-0 bg-black/50 flex items-end z-50"
          onClick={() => setShowAddMenu(false)}
        >
          <div
            className="w-full bg-card rounded-t-[14px] p-6 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-medium text-foreground mb-4">
              Add Account
            </h3>
            <button
              onClick={() => {
                setShowAddMenu(false);
                setShowScanner(true);
              }}
              className="w-full flex items-center gap-4 p-4 rounded-[10px] bg-card-surface2 hover:bg-primary/10 transition-colors"
            >
              <div className="w-10 h-10 rounded-lg bg-primary/20 flex items-center justify-center">
                <QrCode size={20} className="text-primary" />
              </div>
              <div className="flex-1 text-left">
                <div className="text-foreground font-medium">Scan QR Code</div>
                <div className="text-muted text-sm">
                  Scan a QR code from your authenticator
                </div>
              </div>
            </button>
            <button className="w-full flex items-center gap-4 p-4 rounded-[10px] bg-card-surface2 hover:bg-primary/10 transition-colors">
              <div className="w-10 h-10 rounded-lg bg-success/20 flex items-center justify-center">
                <Plus size={20} className="text-success" />
              </div>
              <div className="flex-1 text-left">
                <div className="text-foreground font-medium">Manual Entry</div>
                <div className="text-muted text-sm">
                  Enter the secret key manually
                </div>
              </div>
            </button>
          </div>
        </div>
      )}

      {showScanner && (
        <QRScanner
          onScan={handleQRScan}
          onClose={() => setShowScanner(false)}
        />
      )}

      <BottomNav />
    </div>
  );
}

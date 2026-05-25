import { useState } from 'react';
import { Search, Eye, EyeOff, Copy, X, Check } from 'lucide-react';
import BottomNav from '../components/BottomNav';

export default function Vault() {
  const [filter, setFilter] = useState('all');
  const [showGenerator, setShowGenerator] = useState(false);
  const [visiblePasswords, setVisiblePasswords] = useState<Set<number>>(new Set());
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [passwordLength, setPasswordLength] = useState(16);
  const [useSymbols, setUseSymbols] = useState(true);
  const [useNumbers, setUseNumbers] = useState(true);
  const [useUppercase, setUseUppercase] = useState(true);
  const [generatedPassword, setGeneratedPassword] = useState('Kp9#mX2@nQ5$vB8!');

  const passwords = [
    {
      id: 1,
      emoji: '📧',
      site: 'Gmail',
      username: 'user@gmail.com',
      password: '••••••••',
      strength: 85,
      category: 'personal',
      warnings: [],
    },
    {
      id: 2,
      emoji: '💼',
      site: 'Slack Workspace',
      username: 'john.doe',
      password: '••••••••',
      strength: 92,
      category: 'work',
      warnings: [],
    },
    {
      id: 3,
      emoji: '🏦',
      site: 'Bank Account',
      username: 'johndoe123',
      password: '••••••••',
      strength: 45,
      category: 'finance',
      warnings: ['old', 'no2fa'],
    },
    {
      id: 4,
      emoji: '🔐',
      site: 'GitHub',
      username: 'john-dev',
      password: '••••••••',
      strength: 78,
      category: 'work',
      warnings: ['no2fa'],
    },
  ];

  const filteredPasswords = passwords.filter((p) => {
    if (filter === 'all') return true;
    return p.category === filter.toLowerCase();
  });

  const togglePassword = (id: number) => {
    const newVisible = new Set(visiblePasswords);
    if (newVisible.has(id)) {
      newVisible.delete(id);
    } else {
      newVisible.add(id);
    }
    setVisiblePasswords(newVisible);
  };

  const copyPassword = (id: number) => {
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const generateNewPassword = () => {
    const chars = 'abcdefghijklmnopqrstuvwxyz';
    const upper = useUppercase ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : '';
    const nums = useNumbers ? '0123456789' : '';
    const symbols = useSymbols ? '!@#$%^&*' : '';
    const allChars = chars + upper + nums + symbols;

    let result = '';
    for (let i = 0; i < passwordLength; i++) {
      result += allChars.charAt(Math.floor(Math.random() * allChars.length));
    }
    setGeneratedPassword(result);
  };

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="p-6 space-y-6">
        <h1 className="text-2xl font-medium text-foreground">Vault</h1>

        <div className="relative">
          <Search
            size={20}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="text"
            placeholder="Search passwords..."
            className="w-full pl-12 pr-4 py-3 bg-card-surface2 rounded-[10px] text-foreground placeholder-[var(--muted)] border-none outline-none"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2">
          {['All', 'Work', 'Personal', 'Finance'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f.toLowerCase())}
              className={`px-4 py-2 rounded-[6px] text-sm font-medium whitespace-nowrap transition-colors ${
                filter === f.toLowerCase()
                  ? 'bg-primary text-foreground'
                  : 'bg-card-surface2 text-muted'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {filteredPasswords.map((item) => {
            const strengthColor =
              item.strength >= 80
                ? 'var(--success)'
                : item.strength >= 60
                ? 'var(--warning)'
                : 'var(--destructive)';

            return (
              <div key={item.id} className="bg-card rounded-[14px] p-4">
                <div className="flex items-start gap-3 mb-3">
                  <div className="w-10 h-10 rounded-lg bg-card-surface2 flex items-center justify-center text-xl">
                    {item.emoji}
                  </div>
                  <div className="flex-1">
                    <div className="text-foreground font-medium mb-1">
                      {item.site}
                    </div>
                    <div className="text-muted text-sm">{item.username}</div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => togglePassword(item.id)}
                      className="w-8 h-8 rounded-lg bg-card-surface2 flex items-center justify-center"
                    >
                      {visiblePasswords.has(item.id) ? (
                        <EyeOff size={16} className="text-muted" />
                      ) : (
                        <Eye size={16} className="text-muted" />
                      )}
                    </button>
                    <button
                      onClick={() => copyPassword(item.id)}
                      className="w-8 h-8 rounded-lg bg-card-surface2 flex items-center justify-center"
                    >
                      {copiedId === item.id ? (
                        <Check size={16} className="text-success" />
                      ) : (
                        <Copy size={16} className="text-muted" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="w-full h-1.5 bg-card-surface2 rounded-full overflow-hidden mb-2">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${item.strength}%`,
                      backgroundColor: strengthColor,
                    }}
                  />
                </div>

                {item.warnings.length > 0 && (
                  <div className="flex gap-2 flex-wrap">
                    {item.warnings.map((warning) => (
                      <span
                        key={warning}
                        className="px-2 py-1 rounded-[6px] bg-warning/20 text-warning text-xs"
                      >
                        {warning === 'old' ? '⏰ Old' : '🔒 No 2FA'}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <button
          onClick={() => setShowGenerator(true)}
          className="w-full py-3 rounded-[10px] bg-primary text-foreground font-medium"
        >
          Generate Password
        </button>
      </div>

      {showGenerator && (
        <div
          className="fixed inset-0 bg-black/50 flex items-end z-50"
          onClick={() => setShowGenerator(false)}
        >
          <div
            className="w-full bg-card rounded-t-[14px] p-6 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-medium text-foreground">
                Password Generator
              </h3>
              <button
                onClick={() => setShowGenerator(false)}
                className="w-8 h-8 rounded-lg bg-card-surface2 flex items-center justify-center"
              >
                <X size={20} className="text-foreground" />
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-foreground text-sm">Length: {passwordLength}</span>
              </div>
              <input
                type="range"
                min="8"
                max="32"
                value={passwordLength}
                onChange={(e) => {
                  setPasswordLength(Number(e.target.value));
                  generateNewPassword();
                }}
                className="w-full h-2 bg-card-surface2 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:rounded-full"
              />
            </div>

            <div className="space-y-3">
              {[
                { label: 'Symbols (!@#$)', state: useSymbols, setState: setUseSymbols },
                { label: 'Numbers (0-9)', state: useNumbers, setState: setUseNumbers },
                { label: 'Uppercase (A-Z)', state: useUppercase, setState: setUseUppercase },
              ].map((toggle) => (
                <div key={toggle.label} className="flex items-center justify-between">
                  <span className="text-foreground">{toggle.label}</span>
                  <button
                    onClick={() => {
                      toggle.setState(!toggle.state);
                      setTimeout(generateNewPassword, 50);
                    }}
                    className={`w-12 h-6 rounded-full transition-colors relative ${
                      toggle.state ? 'bg-primary' : 'bg-card-surface2'
                    }`}
                  >
                    <div
                      className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-transform ${
                        toggle.state ? 'translate-x-6' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>

            <div className="bg-success/20 rounded-[10px] p-4">
              <div
                className="text-success text-center text-2xl font-medium tracking-wider"
                style={{ fontFamily: 'var(--font-family-mono)' }}
              >
                {generatedPassword}
              </div>
            </div>

            <button
              onClick={generateNewPassword}
              className="w-full py-3 rounded-[10px] bg-primary text-foreground font-medium"
            >
              Copy Password
            </button>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}

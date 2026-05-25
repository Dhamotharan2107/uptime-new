import { useState } from 'react';
import { Delete, Fingerprint, LockKeyhole } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';

export default function LockScreen() {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const pinLength = 4;

  const goToNext = () => {
    const next = searchParams.get('next');
    navigate(next || '/dashboard', { replace: true });
  };

  const handleNumberClick = async (num: string) => {
    if (pin.length >= pinLength || loading) return;
    const newPin = pin + num;
    setPin(newPin);
    setError('');
    if (newPin.length === pinLength) {
      try {
        setLoading(true);
        const response = await fetch('/api/security/pin/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: newPin }),
        });
        const json = await response.json().catch(() => ({}));
        if (!response.ok || !json.ok) {
          throw new Error(json.error || 'Invalid PIN');
        }
        setTimeout(goToNext, 280);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Invalid PIN');
        setPin('');
      } finally {
        setLoading(false);
      }
    }
  };

  const handleBackspace = () => {
    if (loading) return;
    setPin(pin.slice(0, -1));
    setError('');
  };

  const numbers = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];

  return (
    <div className="min-h-screen bg-background px-6 py-10 text-foreground">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-0 h-80 w-80 -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" />
        <div className="absolute bottom-0 right-0 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl" />
      </div>

      <div className="relative z-10 flex min-h-[calc(100vh-5rem)] flex-col items-center justify-center gap-8">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-white/10 bg-card/80 shadow-[0_18px_50px_rgba(0,0,0,0.25)]">
            <LockKeyhole size={32} className="text-primary" />
          </div>
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">
              <span className="text-primary">Open</span>
              <span className="text-foreground">Tracker</span>
            </h1>
            <p className="mt-2 text-sm text-muted">Enter your PIN to unlock the app.</p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-3">
          {Array.from({ length: pinLength }).map((_, i) => (
            <div
              key={i}
              className={`h-4 w-4 rounded-full transition-all ${
                i < pin.length ? 'bg-primary shadow-[0_0_18px_rgba(139,92,246,0.45)]' : 'border border-white/15 bg-transparent'
              }`}
            />
          ))}
        </div>

        {error && (
          <div className="rounded-full border border-destructive/30 bg-destructive/10 px-4 py-2 text-sm text-destructive">
            {error}
          </div>
        )}

        <div className="grid w-full max-w-xs grid-cols-3 gap-3">
          {numbers.map((num, idx) => {
            if (num === '') {
              return <div key={idx} />;
            }
            if (num === 'back') {
              return (
                <button
                  key={idx}
                  onClick={handleBackspace}
                  className="flex h-16 items-center justify-center rounded-[16px] border border-white/10 bg-card/80 transition-colors hover:bg-white/5"
                >
                  <Delete size={22} className="text-foreground" />
                </button>
              );
            }
            return (
              <button
                key={idx}
                onClick={() => handleNumberClick(num)}
                disabled={loading}
                className="flex h-16 items-center justify-center rounded-[16px] border border-white/10 bg-card/80 text-xl font-medium text-foreground transition-transform active:scale-95 disabled:opacity-70"
              >
                {num}
              </button>
            );
          })}
        </div>

        <button
          onClick={() => navigate('/settings')}
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-muted transition hover:bg-white/10"
        >
          <Fingerprint size={16} />
          Use biometric setup
        </button>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { LockKeyhole, Delete } from 'lucide-react';
import { useNavigate } from 'react-router';

export default function LockScreen() {
  const [pin, setPin] = useState('');
  const navigate = useNavigate();
  const pinLength = 4;

  const handleNumberClick = (num: string) => {
    if (pin.length < pinLength) {
      const newPin = pin + num;
      setPin(newPin);
      if (newPin.length === pinLength) {
        setTimeout(() => {
          navigate('/dashboard');
        }, 300);
      }
    }
  };

  const handleBackspace = () => {
    setPin(pin.slice(0, -1));
  };

  const numbers = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];

  return (
    <div className="min-h-screen bg-[#0A0A0F] flex flex-col items-center justify-center p-6">
      <div className="flex flex-col items-center gap-8 max-w-sm w-full">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-[#1A1A2E] flex items-center justify-center">
            <LockKeyhole size={32} className="text-[#7C6AFF]" />
          </div>
          <h1 className="text-3xl font-medium" style={{ fontFamily: 'var(--font-family-mono)' }}>
            <span className="text-[#7C6AFF]">Open</span>
            <span className="text-[#E2E2F0]">Tracker</span>
          </h1>
        </div>

        <div className="flex gap-4 justify-center my-4">
          {Array.from({ length: pinLength }).map((_, i) => (
            <div
              key={i}
              className={`w-4 h-4 rounded-full transition-all ${
                i < pin.length
                  ? 'bg-[#7C6AFF]'
                  : 'bg-transparent border-2 border-[#1A1A2E]'
              }`}
            />
          ))}
        </div>

        <div className="grid grid-cols-3 gap-4 w-full max-w-xs">
          {numbers.map((num, idx) => {
            if (num === '') {
              return <div key={idx} />;
            }
            if (num === 'back') {
              return (
                <button
                  key={idx}
                  onClick={handleBackspace}
                  className="h-16 rounded-[10px] bg-[#1A1A2E] hover:bg-[#252538] transition-colors flex items-center justify-center"
                >
                  <Delete size={24} className="text-[#E2E2F0]" />
                </button>
              );
            }
            return (
              <button
                key={idx}
                onClick={() => handleNumberClick(num)}
                className="h-16 rounded-[10px] bg-[#1A1A2E] hover:bg-[#252538] transition-colors text-[#E2E2F0] text-xl font-medium"
              >
                {num}
              </button>
            );
          })}
        </div>

        <button className="text-[#7C6AFF] text-sm mt-4 hover:underline">
          Use Biometrics
        </button>
      </div>
    </div>
  );
}

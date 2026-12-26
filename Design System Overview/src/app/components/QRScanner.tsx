import { useEffect, useRef, useState } from 'react';
import { X, Camera, Flashlight, Scan } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';

interface QRScannerProps {
  onScan: (data: string) => void;
  onClose: () => void;
}

export default function QRScanner({ onScan, onClose }: QRScannerProps) {
  const [error, setError] = useState<string>('');
  const [scanned, setScanned] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    let scanner: Html5Qrcode | null = null;

    const startScanner = async () => {
      try {
        scanner = new Html5Qrcode('qr-reader');
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 250, height: 250 },
          },
          (decodedText) => {
            if (isMountedRef.current && !scanned) {
              setScanned(true);
              setTimeout(() => onScan(decodedText), 300);
            }
          },
          () => {}
        );
      } catch (err) {
        if (isMountedRef.current) {
          setError('Camera access required. Please grant permissions.');
        }
      }
    };

    startScanner();

    return () => {
      isMountedRef.current = false;
      if (scanner) {
        scanner.stop().then(() => scanner?.clear()).catch(() => {});
      }
    };
  }, [onScan, scanned]);

  return (
    <div className="fixed inset-0 z-[300] flex flex-col bg-black">
      {/* Header */}
      <div className="relative z-10 flex items-center justify-between px-6 pt-14 pb-4">
        <div>
          <h2 className="text-xl font-bold text-white">Scan QR Code</h2>
          <p className="text-sm text-white/60 mt-0.5">Point camera at QR code</p>
        </div>
        <button
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md hover:bg-white/20 transition-all"
        >
          <X size={20} />
        </button>
      </div>

      {/* Scanner area */}
      <div className="flex-1 flex items-center justify-center px-6">
        {error ? (
          <div className="text-center space-y-5">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-white/10">
              <Camera size={36} className="text-white/50" />
            </div>
            <p className="text-white/80 font-medium">{error}</p>
            <button
              onClick={onClose}
              className="inline-flex items-center gap-2 rounded-full bg-white/10 px-6 py-3 text-white font-medium backdrop-blur-md hover:bg-white/20 transition-all"
            >
              <X size={16} /> Close
            </button>
          </div>
        ) : (
          <div className="relative w-full max-w-sm">
            {/* Glowing frame */}
            <div className="absolute -inset-1 rounded-[28px] bg-gradient-to-br from-[#6D4AFF] to-[#8B5CF6] opacity-20 blur-xl" />
            <div className="relative rounded-[24px] overflow-hidden border-2 border-[#6D4AFF]/30 bg-black/60 backdrop-blur-sm">
              <div id="qr-reader" className="[&_video]:rounded-[22px] [&_video]:object-cover" />
              {/* Scanning line animation */}
              <div className="absolute left-4 right-4 top-1/2 h-0.5 bg-gradient-to-r from-transparent via-[#6D4AFF] to-transparent opacity-70 animate-[scanLine_2s_ease-in-out_infinite]" />
              {/* Corner decorations */}
              <div className="absolute top-3 left-3 w-8 h-8 border-t-2 border-l-2 border-[#6D4AFF] rounded-tl-xl animate-[cornerGlow_2s_ease-in-out_infinite]" />
              <div className="absolute top-3 right-3 w-8 h-8 border-t-2 border-r-2 border-[#6D4AFF] rounded-tr-xl animate-[cornerGlow_2s_ease-in-out_infinite_0.5s]" />
              <div className="absolute bottom-3 left-3 w-8 h-8 border-b-2 border-l-2 border-[#6D4AFF] rounded-bl-xl animate-[cornerGlow_2s_ease-in-out_infinite_1s]" />
              <div className="absolute bottom-3 right-3 w-8 h-8 border-b-2 border-r-2 border-[#6D4AFF] rounded-br-xl animate-[cornerGlow_2s_ease-in-out_infinite_1.5s]" />
            </div>
            {scanned && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm rounded-[24px]">
                <div className="flex flex-col items-center gap-2">
                  <div className="h-12 w-12 rounded-full bg-[#00D26A]/20 flex items-center justify-center">
                    <Scan size={24} className="text-[#00D26A]" />
                  </div>
                  <p className="text-white font-medium">Code scanned!</p>
                </div>
              </div>
            )}
            <p className="text-white/50 text-center mt-5 text-sm font-medium">
              Position QR code within the frame
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

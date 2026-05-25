import { useEffect, useRef, useState } from 'react';
import { X, Camera } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';

interface QRScannerProps {
  onScan: (data: string) => void;
  onClose: () => void;
}

export default function QRScanner({ onScan, onClose }: QRScannerProps) {
  const [error, setError] = useState<string>('');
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
            if (isMountedRef.current) {
              onScan(decodedText);
            }
          },
          () => {
            // Silent error handling for continuous scanning
          }
        );
      } catch (err) {
        if (isMountedRef.current) {
          setError('Failed to access camera. Please grant camera permissions.');
        }
        console.error(err);
      }
    };

    startScanner();

    return () => {
      isMountedRef.current = false;
      if (scanner) {
        scanner
          .stop()
          .then(() => {
            scanner?.clear();
          })
          .catch((err) => console.error('Error stopping scanner:', err));
      }
    };
  }, [onScan]);

  return (
    <div className="fixed inset-0 bg-black/90 z-50 flex flex-col">
      <div className="flex items-center justify-between p-6">
        <h3 className="text-xl font-medium text-white">Scan QR Code</h3>
        <button
          onClick={onClose}
          className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-white/20 transition-colors"
        >
          <X size={24} />
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-6">
        {error ? (
          <div className="text-center space-y-4">
            <Camera size={64} className="text-white/50 mx-auto" />
            <p className="text-white">{error}</p>
            <button
              onClick={onClose}
              className="px-6 py-3 rounded-[10px] bg-[#7C6AFF] text-white font-medium hover:opacity-90 transition-opacity"
            >
              Close
            </button>
          </div>
        ) : (
          <div className="w-full max-w-sm">
            <div id="qr-reader" className="rounded-[14px] overflow-hidden" />
            <p className="text-white/70 text-center mt-4 text-sm">
              Point your camera at a QR code to scan
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

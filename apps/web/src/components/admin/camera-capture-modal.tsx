import { useEffect, useRef, useState } from 'react';
import { Camera, X, RotateCcw, Check } from 'lucide-react';

interface Props {
  onCapture: (file: File) => void;
  onClose: () => void;
}

export function CameraCaptureModal({ onCapture, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let activeStream: MediaStream | null = null;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((s) => {
        activeStream = s;
        setStream(s);
        if (videoRef.current) {
          videoRef.current.srcObject = s;
        }
      })
      .catch(() => {
        setError('Não foi possível acessar a câmera. Verifique se deu permissão no navegador ou se há uma webcam conectada.');
      });

    return () => {
      if (activeStream) {
        activeStream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  function takePhoto() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `foto_camera_${Date.now()}.jpg`, { type: 'image/jpeg' });
      setCapturedFile(file);
      setPreviewUrl(URL.createObjectURL(blob));
    }, 'image/jpeg', 0.9);
  }

  function confirmPhoto() {
    if (capturedFile) {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      onCapture(capturedFile);
      onClose();
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
      <div style={{ background: '#0f172a', color: '#fff', borderRadius: '14px', width: '100%', maxWidth: '520px', overflow: 'hidden', border: '1px solid #334155' }}>
        <div style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #1e293b' }}>
          <span style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}><Camera size={18} color="#38bdf8" /> Câmera ao Vivo</span>
          <button type="button" onClick={() => { if (stream) stream.getTracks().forEach((t) => t.stop()); onClose(); }} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}><X size={20} /></button>
        </div>

        <div style={{ position: 'relative', background: '#000', minHeight: '280px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {error ? (
            <p style={{ padding: '20px', textAlign: 'center', color: '#fca5a5', fontSize: '0.88rem' }}>{error}</p>
          ) : previewUrl ? (
            <img src={previewUrl} alt="Prévia" style={{ width: '100%', maxHeight: '380px', objectFit: 'contain' }} />
          ) : (
            <video ref={videoRef} autoPlay playsInline style={{ width: '100%', maxHeight: '380px', objectFit: 'cover' }} />
          )}
          <canvas ref={canvasRef} style={{ display: 'none' }} />
        </div>

        <div style={{ padding: '14px 16px', display: 'flex', justifyContent: 'center', gap: '12px', background: '#1e293b' }}>
          {!error && !previewUrl && (
            <button type="button" onClick={takePhoto} style={{ background: '#1877f2', color: '#fff', border: 'none', padding: '10px 24px', borderRadius: '24px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Camera size={18} /> Capturar Foto
            </button>
          )}
          {previewUrl && (
            <>
              <button type="button" onClick={() => { setPreviewUrl(''); setCapturedFile(null); }} style={{ background: '#475569', color: '#fff', border: 'none', padding: '9px 18px', borderRadius: '20px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <RotateCcw size={16} /> Tirar Outra
              </button>
              <button type="button" onClick={confirmPhoto} style={{ background: '#16a34a', color: '#fff', border: 'none', padding: '9px 20px', borderRadius: '20px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Check size={16} /> Usar esta Foto
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

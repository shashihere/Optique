import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Camera, Trash2, Upload } from "lucide-react";
import { api } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import type { Product, TryOnAlignment, TryOnSession } from "@/types";
import { formatINR } from "@/utils/cn";
import { Badge, Button, Card } from "@/components/ui/primitives";

export function VirtualTryOn() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const initialProductId = searchParams.get("productId") || "";

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [frames, setFrames] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [selfieId, setSelfieId] = useState<string | null>(null);
  const [selfieLocalUrl, setSelfieLocalUrl] = useState<string | null>(null);
  const [alignment, setAlignment] = useState<TryOnAlignment>({
    center_x: 0.5,
    eye_y: 0.42,
    eye_distance: 0.24,
    frame_width_ratio: 0.5,
    angle_deg: 0,
  });

  const [scale, setScale] = useState(1.0);
  const [offsetX, setOffsetX] = useState(0.0);
  const [offsetY, setOffsetY] = useState(0.0);
  const [rotationDeg, setRotationDeg] = useState(0.0);

  const [consentExternal, setConsentExternal] = useState(false);
  const [activeSession, setActiveSession] = useState<TryOnSession | null>(null);
  const [history, setHistory] = useState<TryOnSession[]>([]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api.listProducts({ page_size: 24 }).then((res) => {
      setFrames(res.items);
      const match = res.items.find((p) => p.id === initialProductId) || res.items[0] || null;
      setSelectedProduct(match);
    });
  }, [initialProductId]);

  const loadHistory = async () => {
    if (!user) return;
    const list = await api.getTryOnHistory().catch(() => []);
    setHistory(list);
  };

  useEffect(() => {
    void loadHistory();
  }, [user]);

  // Render Stage 1 Canvas preview locally (zero API cost)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !selfieLocalUrl) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const faceImg = new Image();
    faceImg.onload = () => {
      canvas.width = 560;
      canvas.height = Math.round((faceImg.height / Math.max(1, faceImg.width)) * 560);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(faceImg, 0, 0, canvas.width, canvas.height);

      if (!selectedProduct) return;
      const frameImg = new Image();
      frameImg.onload = () => {
        const cx = (alignment.center_x + offsetX) * canvas.width;
        const cy = (alignment.eye_y + offsetY) * canvas.height;
        const fw = alignment.frame_width_ratio * scale * canvas.width;
        const fh = fw * (frameImg.height / Math.max(1, frameImg.width));

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(((alignment.angle_deg + rotationDeg) * Math.PI) / 180);
        ctx.shadowColor = "rgba(0,0,0,0.28)";
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 4;
        ctx.drawImage(frameImg, -fw / 2, -fh / 2, fw, fh);
        ctx.restore();
      };
      frameImg.src = selectedProduct.images.tryon_asset;
    };
    faceImg.src = selfieLocalUrl;
  }, [selfieLocalUrl, selectedProduct, alignment, scale, offsetX, offsetY, rotationDeg]);

  // Poll Stage 2 async job while queued/processing
  useEffect(() => {
    if (!activeSession || !["queued", "processing"].includes(activeSession.status)) return;
    const timer = window.setInterval(() => {
      void api.getTryOnSession(activeSession.id).then((updated) => {
        setActiveSession(updated);
        if (updated.status === "completed" || updated.status === "failed") {
          setGenerating(false);
          void loadHistory();
        }
      });
    }, 1500);
    return () => window.clearInterval(timer);
  }, [activeSession]);

  const handleUploadSelfie = async (file: File) => {
    setError(null);
    setSelfieLocalUrl(URL.createObjectURL(file));
    try {
      const res = await api.uploadTryOnSelfie(file);
      setSelfieId(res.selfie_id);
      setAlignment(res.alignment);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload portrait");
    }
  };

  const handleGenerateFinal = async () => {
    if (!selfieId || !selectedProduct) return;
    setError(null);
    setGenerating(true);
    try {
      const created = await api.generateTryOn(selectedProduct.id, selfieId, consentExternal);
      const initial = await api.getTryOnSession(created.session_id);
      setActiveSession(initial);
    } catch (err) {
      setGenerating(false);
      setError(err instanceof Error ? err.message : "Generation request failed");
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <Card className="rounded-2xl p-8">
          <Camera className="mx-auto h-6 w-6 text-[#9E6A45]" strokeWidth={1.5} />
          <h1 className="mt-4 text-2xl font-medium text-[#1F1E1C]">Virtual Try-On Studio</h1>
          <p className="mt-2 text-sm text-[#5C5750]">
            Sign in to align frames locally on canvas and generate studio try-on previews.
          </p>
          <div className="mt-6">
            <Link to="/auth"><Button size="lg">Sign in</Button></Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-3xl font-medium text-[#1F1E1C] sm:text-4xl">Virtual Try-On Studio</h1>
        <p className="mt-1.5 max-w-3xl text-sm text-[#5C5750]">
          Stage 1 overlays transparent frame assets locally on canvas. Stage 2 renders a generative
          preview when opted in (stylistic simulation rather than calibrated physical sizing).
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Stage 1 Local Canvas + Stage 2 Final Output */}
        <Card className="space-y-4 rounded-2xl p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium text-[#1F1E1C]">Stage 1 · Canvas Alignment</h2>
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#E6E1DA] bg-[#F3EFE9] px-3 text-xs font-medium text-[#1F1E1C] transition-colors hover:border-[#1F1E1C]">
              <Upload className="h-4 w-4" strokeWidth={1.5} /> Upload Selfie
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadSelfie(f);
                }}
              />
            </label>
          </div>

          <div className="flex min-h-80 items-center justify-center overflow-hidden rounded-xl border border-[#E6E1DA] bg-[#F3EFE9]/60 p-3">
            {selfieLocalUrl ? (
              <canvas ref={canvasRef} className="max-h-[460px] w-auto rounded-lg" />
            ) : (
              <p className="text-sm text-[#78726A]">Upload a front-facing portrait to align frames</p>
            )}
          </div>

          {/* Alignment Controls */}
          <div className="grid grid-cols-2 gap-4 rounded-lg border border-[#E6E1DA] bg-[#FAF8F6] p-4 text-xs sm:grid-cols-4">
            <label className="space-y-1.5 text-[#5C5750]">
              <span className="block font-mono tabular-nums">Scale ({scale.toFixed(2)}x)</span>
              <input type="range" min="0.7" max="1.4" step="0.02" value={scale} onChange={(e) => setScale(Number(e.target.value))} className="w-full accent-[#1F1E1C]" />
            </label>
            <label className="space-y-1.5 text-[#5C5750]">
              <span className="block font-mono tabular-nums">Horizontal ({offsetX.toFixed(2)})</span>
              <input type="range" min="-0.15" max="0.15" step="0.01" value={offsetX} onChange={(e) => setOffsetX(Number(e.target.value))} className="w-full accent-[#1F1E1C]" />
            </label>
            <label className="space-y-1.5 text-[#5C5750]">
              <span className="block font-mono tabular-nums">Vertical ({offsetY.toFixed(2)})</span>
              <input type="range" min="-0.15" max="0.15" step="0.01" value={offsetY} onChange={(e) => setOffsetY(Number(e.target.value))} className="w-full accent-[#1F1E1C]" />
            </label>
            <label className="space-y-1.5 text-[#5C5750]">
              <span className="block font-mono tabular-nums">Tilt ({rotationDeg}°)</span>
              <input type="range" min="-15" max="15" step="1" value={rotationDeg} onChange={(e) => setRotationDeg(Number(e.target.value))} className="w-full accent-[#1F1E1C]" />
            </label>
          </div>

          <label className="flex items-start gap-2.5 border-l-2 border-[#C98E63] bg-[#FAF8F6] p-3 text-xs text-[#5C5750]">
            <input
              type="checkbox"
              checked={consentExternal}
              onChange={(e) => setConsentExternal(e.target.checked)}
              className="mt-0.5 accent-[#C98E63]"
            />
            <span>
              I consent to sending my uploaded portrait to the configured external AI image service (OpenAI Image API when active) to generate a final try-on preview.
            </span>
          </label>

          {error && <p className="text-xs text-[#DC2626]">{error}</p>}

          <Button
            onClick={handleGenerateFinal}
            disabled={!selfieId || !selectedProduct || !consentExternal || generating}
            size="lg"
            className="w-full"
          >
            <Camera className="h-4 w-4 text-[#E4B492]" strokeWidth={1.5} />
            {generating ? "Generating preview" : "Generate Final Try-On"}
          </Button>
        </Card>

        {/* Frame Selector + Generated Result */}
        <div className="space-y-6 lg:col-span-5">
          <Card className="rounded-2xl p-5">
            <h2 className="text-lg font-medium text-[#1F1E1C]">Select Frame</h2>
            <div className="mt-3 grid max-h-64 grid-cols-2 gap-2.5 overflow-y-auto pr-1">
              {frames.map((frame) => (
                <button
                  key={frame.id}
                  type="button"
                  onClick={() => setSelectedProduct(frame)}
                  className={`rounded-lg border p-2.5 text-left transition-colors duration-150 cursor-pointer ${
                    selectedProduct?.id === frame.id
                      ? "border-[#1F1E1C] bg-[#F3EFE9]"
                      : "border-[#E6E1DA] bg-[#FAF8F6] hover:bg-[#F3EFE9]/60"
                  }`}
                >
                  <img src={frame.images.tryon_asset} alt={frame.name} className="h-10 w-full object-contain" />
                  <p className="mt-1.5 truncate text-xs font-medium text-[#1F1E1C]">{frame.name}</p>
                  <p className="font-mono text-xs tabular-nums text-[#78726A]">{formatINR(frame.price)}</p>
                </button>
              ))}
            </div>
          </Card>

          {activeSession && (
            <Card className="space-y-3 rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-medium text-[#1F1E1C]">Stage 2 · AI Output</h2>
                <Badge tone="terracotta">{activeSession.status}</Badge>
              </div>
              {activeSession.generated_image_url ? (
                <img
                  src={activeSession.generated_image_url}
                  alt="Generated virtual try-on"
                  className="w-full rounded-xl border border-[#E6E1DA]"
                />
              ) : (
                <p className="text-xs text-[#5C5750]">
                  {activeSession.error || `Processing with ${activeSession.model}`}
                </p>
              )}
              <p className="text-xs text-[#78726A]">{activeSession.disclaimer}</p>
            </Card>
          )}

          {history.length > 0 && (
            <Card className="rounded-2xl p-5">
              <h3 className="text-base font-medium text-[#1F1E1C]">Recent Try-On Sessions</h3>
              <div className="mt-3 space-y-2">
                {history.slice(0, 5).map((s) => (
                  <div
                    key={s.id}
                    className="flex h-9 items-center justify-between rounded-lg border border-[#E6E1DA] bg-[#FAF8F6] px-3 text-xs"
                  >
                    <button type="button" onClick={() => setActiveSession(s)} className="text-left font-medium text-[#1F1E1C] cursor-pointer">
                      {s.status} · <span className="font-mono text-[#78726A]">{s.model}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void api.deleteTryOnSession(s.id).then(loadHistory)}
                      className="text-[#78726A] transition-colors hover:text-[#DC2626] cursor-pointer"
                      aria-label="Delete try-on session"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                    </button>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

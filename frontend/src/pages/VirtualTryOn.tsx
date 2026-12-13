import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ExternalLink, RotateCcw, Search, Trash2, Upload } from "lucide-react";
import { api, resolveApiUrl } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { useCachedState } from "@/contexts/PageStateContext";
import type { Product, TryOnAlignment, TryOnSession } from "@/types";
import { formatINR } from "@/utils/cn";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { StudioAuthGate } from "@/components/ui/StudioAuthGate";

type LoadedFrameOverlay = {
  img: HTMLImageElement;
  blendMode: "source-over" | "multiply";
  scaleBoost: number;
};

export function pickFrontProductImageUrl(product: Product): string | null {
  const candidates = [...(product.images.gallery || []), product.images.primary].filter(
    (u): u is string => Boolean(u) && (u.startsWith("http://") || u.startsWith("https://"))
  );
  if (candidates.length === 0) return null;
  const rank = (url: string) => {
    const lower = url.toLowerCase();
    if (lower.includes("_back") || lower.includes("back.")) return 3;
    if (
      lower.includes("-pdp-1") ||
      lower.includes("_001") ||
      lower.includes("_1.") ||
      lower.includes("_1_") ||
      lower.includes("front")
    ) {
      return 0;
    }
    if (lower.includes("-pdp-5") || lower.includes("_2.") || lower.includes("_2_")) return 1;
    return 2;
  };
  return [...candidates].sort((a, b) => rank(a) - rank(b))[0];
}

export function VirtualTryOn() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialProductId = searchParams.get("productId") || "";

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const faceImgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const [frames, setFrames] = useCachedState<Product[]>("tryon.frames", []);
  const [selectedProduct, setSelectedProduct] = useCachedState<Product | null>("tryon.selectedProduct", null);
  const [frameQuery, setFrameQuery] = useCachedState("tryon.frameQuery", "");
  const [loadedFrame, setLoadedFrame] = useState<LoadedFrameOverlay | null>(null);
  const [loadingFrame, setLoadingFrame] = useState(false);

  const [selfieId, setSelfieId] = useCachedState<string | null>("tryon.selfieId", null);
  const [selfieLocalUrl, setSelfieLocalUrl] = useCachedState<string | null>("tryon.selfieLocalUrl", null);
  const [faceReadyTick, setFaceReadyTick] = useState(0);
  const [alignment, setAlignment] = useCachedState<TryOnAlignment>("tryon.alignment", {
    center_x: 0.5,
    eye_y: 0.4,
    eye_distance: 0.2,
    frame_width_ratio: 0.36,
    angle_deg: 0,
  });

  const [scale, setScale] = useCachedState("tryon.scale", 1.0);
  const [offsetX, setOffsetX] = useCachedState("tryon.offsetX", 0.0);
  const [offsetY, setOffsetY] = useCachedState("tryon.offsetY", 0.0);
  const [rotationDeg, setRotationDeg] = useCachedState("tryon.rotationDeg", 0.0);

  const [consentExternal, setConsentExternal] = useCachedState("tryon.consentExternal", false);
  const [activeSession, setActiveSession] = useCachedState<TryOnSession | null>("tryon.activeSession", null);
  const [history, setHistory] = useCachedState<TryOnSession[]>("tryon.history", []);
  const [generating, setGenerating] = useState(false);
  const [stage2Broken, setStage2Broken] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStage2Broken(false);
  }, [activeSession?.id, activeSession?.generated_image_url]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const needsList = frames.length === 0;
      const needsTarget = Boolean(initialProductId) && selectedProduct?.id !== initialProductId;
      if (!needsList && !needsTarget) return;

      const [listRes, targetedRes] = await Promise.allSettled([
        needsList ? api.listProducts({ page_size: 100 }) : Promise.resolve(null),
        needsTarget ? api.getProduct(initialProductId) : Promise.resolve(null),
      ]);
      if (cancelled) return;

      const listItems = listRes.status === "fulfilled" && listRes.value ? listRes.value.items : frames;
      const targeted = targetedRes.status === "fulfilled" ? targetedRes.value : null;

      let merged = listItems;
      if (targeted) {
        const without = listItems.filter((p) => p.id !== targeted.id);
        merged = [targeted, ...without];
      }
      setFrames(merged);

      if (targeted) {
        setSelectedProduct(targeted);
      } else if (needsTarget && initialProductId) {
        const match = merged.find((p) => p.id === initialProductId) || merged[0] || null;
        setSelectedProduct(match);
      } else if (!selectedProduct) {
        setSelectedProduct(merged[0] || null);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [initialProductId]);

  const loadHistory = async () => {
    if (!user) return;
    const list = await api.getTryOnHistory().catch(() => []);
    setHistory(list);
  };

  useEffect(() => {
    if (user && history.length === 0) {
      void loadHistory();
    }
  }, [user]);

  // Decode selfie once whenever uploaded
  useEffect(() => {
    if (!selfieLocalUrl) {
      faceImgRef.current = null;
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      faceImgRef.current = img;
      setFaceReadyTick((t) => t + 1);
    };
    img.src = selfieLocalUrl;
    return () => {
      cancelled = true;
    };
  }, [selfieLocalUrl]);

  // Load pre-generated transparent front-view PNG cutout first; fall back cleanly to
  // backend cutout endpoint, browser front-view photo with multiply blend, or shape SVG.
  useEffect(() => {
    if (!selectedProduct) {
      setLoadedFrame(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    const controller = new AbortController();
    setLoadingFrame(true);

    const tryLoadImage = (
      src: string,
      blendMode: "source-over" | "multiply",
      scaleBoost: number,
      onFail: () => void
    ) => {
      const img = new Image();
      img.onload = () => {
        if (cancelled) return;
        setLoadedFrame({ img, blendMode, scaleBoost });
        setLoadingFrame(false);
      };
      img.onerror = () => {
        if (!cancelled) onFail();
      };
      img.src = src;
    };

    const loadFrontOrSvg = () => {
      const frontUrl = pickFrontProductImageUrl(selectedProduct);
      const loadSvg = () =>
        tryLoadImage(selectedProduct.images.tryon_asset, "source-over", 1, () =>
          setLoadingFrame(false)
        );
      if (frontUrl) {
        tryLoadImage(frontUrl, "multiply", 1.08, loadSvg);
      } else {
        loadSvg();
      }
    };

    const loadRemoteOrFallback = async () => {
      try {
        const resp = await fetch(api.tryOnCutoutUrl(selectedProduct.id), {
          signal: controller.signal,
        });
        const contentType = (resp.headers.get("content-type") || "").toLowerCase();
        if (resp.ok && contentType.includes("image/png") && typeof URL.createObjectURL === "function") {
          const blob = await resp.blob();
          if (cancelled) return;
          objectUrl = URL.createObjectURL(blob);
          tryLoadImage(objectUrl, "source-over", 1, loadFrontOrSvg);
          return;
        }
      } catch {
        // Network / abort / CORS error handled below
      }
      if (!cancelled) loadFrontOrSvg();
    };

    const staticCutoutUrl = `/cutouts/${encodeURIComponent(selectedProduct.id)}.png`;
    tryLoadImage(staticCutoutUrl, "source-over", 1, () => {
      void loadRemoteOrFallback();
    });

    return () => {
      cancelled = true;
      controller.abort();
      if (objectUrl && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [selectedProduct?.id]);

  // Render Stage 1 Canvas locally at 60fps without refetching images
  useEffect(() => {
    const canvas = canvasRef.current;
    const faceImg = faceImgRef.current;
    if (!canvas || !faceImg) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = 560;
    canvas.height = Math.round((faceImg.height / Math.max(1, faceImg.width)) * 560);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(faceImg, 0, 0, canvas.width, canvas.height);

    if (!loadedFrame) return;

    const cx = (alignment.center_x + offsetX) * canvas.width;
    const cy = (alignment.eye_y + offsetY) * canvas.height;
    const fw = alignment.frame_width_ratio * scale * loadedFrame.scaleBoost * canvas.width;
    const fh = fw * (loadedFrame.img.height / Math.max(1, loadedFrame.img.width));

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(((alignment.angle_deg + rotationDeg) * Math.PI) / 180);
    ctx.globalCompositeOperation = loadedFrame.blendMode;
    if (loadedFrame.blendMode === "source-over") {
      ctx.shadowColor = "rgba(0,0,0,0.22)";
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 3;
    }
    ctx.drawImage(loadedFrame.img, -fw / 2, -fh / 2, fw, fh);
    ctx.restore();
  }, [faceReadyTick, loadedFrame, alignment, scale, offsetX, offsetY, rotationDeg]);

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

  const handleSelectFrame = (frame: Product) => {
    setSelectedProduct(frame);
    setSearchParams({ productId: frame.id }, { replace: true });
  };

  const handleUploadSelfie = async (file: File) => {
    setError(null);
    setSelfieLocalUrl(URL.createObjectURL(file));
    try {
      const res = await api.uploadTryOnSelfie(file);
      setSelfieId(res.selfie_id);
      setAlignment(res.alignment);
      setScale(1.0);
      setOffsetX(0.0);
      setOffsetY(0.0);
      setRotationDeg(0.0);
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

  const filteredFrames = useMemo(() => {
    const q = frameQuery.trim().toLowerCase();
    if (!q) return frames;
    return frames.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.brand.toLowerCase().includes(q) ||
        f.specifications.color.toLowerCase().includes(q) ||
        f.specifications.shape.toLowerCase().includes(q)
    );
  }, [frames, frameQuery]);

  if (!user) {
    return (
      <StudioAuthGate
        eyebrow="Live Try-On Atelier"
        heading="Virtual Try-On Studio"
        accentWord="see every frame on"
        description="Align transparent front-view cutouts on your portrait canvas with manual fit controls, then opt in for a photorealistic AI studio preview."
        highlights={[
          "Instant Stage 1 alignment across 121 straight-on frame cutouts",
          "Fine-tune scale, bridge height, horizontal shift & tilt live",
          "Opt-in Stage 2 OpenAI preview using your exact frame & portrait",
        ]}
        previewImage="/images/acetate-essentials.jpg"
        previewAlt="Tortoiseshell acetate eyeglasses editorial preview"
        ctaLabel="Sign in to Try On"
      />
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="rounded-2xl bg-[#F1F5F9] px-6 py-7 sm:px-8">
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#132D56]">
          Interactive Mirror
        </p>
        <h1 className="mt-1.5 text-3xl font-medium tracking-tight text-[#0F172A] sm:text-4xl">
          Virtual Try-On Studio{" "}
          <span className="font-cursive text-[1.14em] font-normal text-[#132D56]">
            live fit check
          </span>
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm text-[#64748B]">
          Stage 1 places the extracted front-view cutout of your selected frame on canvas (drag directly
          on the photo or use sliders to fine-tune fit). Stage 2 renders an AI preview when opted in.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Stage 1 Local Canvas + Stage 2 Final Output */}
        <Card className="space-y-4 rounded-2xl p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-medium text-[#0F172A]">Stage 1 · Canvas Alignment</h2>
              {loadingFrame && (
                <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 text-xs text-[#64748B]">
                  Loading frame...
                </span>
              )}
            </div>
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-black/15 bg-[#F1F5F9] px-3 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#0F172A]">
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

          <div className="flex min-h-80 items-center justify-center overflow-hidden rounded-xl border border-black/10 bg-[#F1F5F9]/75 p-3">
            {selfieLocalUrl ? (
              <canvas
                ref={canvasRef}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offsetX, oy: offsetY };
                }}
                onPointerMove={(e) => {
                  const start = dragStartRef.current;
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (!start || !rect.width || !rect.height) return;
                  const dx = (e.clientX - start.x) / rect.width;
                  const dy = (e.clientY - start.y) / rect.height;
                  setOffsetX(Math.max(-0.2, Math.min(0.2, Number((start.ox + dx).toFixed(3)))));
                  setOffsetY(Math.max(-0.2, Math.min(0.2, Number((start.oy + dy).toFixed(3)))));
                }}
                onPointerUp={() => {
                  dragStartRef.current = null;
                }}
                className="max-h-[460px] w-auto cursor-grab rounded-lg active:cursor-grabbing"
              />
            ) : (
              <p className="text-sm text-[#64748B]">Upload a front-facing portrait to align frames</p>
            )}
          </div>

          {/* Alignment Controls */}
          <div className="space-y-2 rounded-lg border border-black/10 bg-[#F1F5F9]/60 p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[#0F172A]">Fine-Tune Fit (or drag directly on photo)</span>
              <button
                type="button"
                onClick={() => {
                  setScale(1.0);
                  setOffsetX(0.0);
                  setOffsetY(0.0);
                  setRotationDeg(0.0);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <label className="space-y-1.5 text-[#475569]">
                <span className="block font-mono tabular-nums">Scale ({scale.toFixed(2)}x)</span>
                <input type="range" min="0.65" max="1.5" step="0.02" value={scale} onChange={(e) => setScale(Number(e.target.value))} className="w-full accent-[#132D56]" />
              </label>
              <label className="space-y-1.5 text-[#475569]">
                <span className="block font-mono tabular-nums">Horizontal ({offsetX.toFixed(2)})</span>
                <input type="range" min="-0.2" max="0.2" step="0.01" value={offsetX} onChange={(e) => setOffsetX(Number(e.target.value))} className="w-full accent-[#132D56]" />
              </label>
              <label className="space-y-1.5 text-[#475569]">
                <span className="block font-mono tabular-nums">Vertical ({offsetY.toFixed(2)})</span>
                <input type="range" min="-0.2" max="0.2" step="0.01" value={offsetY} onChange={(e) => setOffsetY(Number(e.target.value))} className="w-full accent-[#132D56]" />
              </label>
              <label className="space-y-1.5 text-[#475569]">
                <span className="block font-mono tabular-nums">Tilt ({rotationDeg}°)</span>
                <input type="range" min="-15" max="15" step="1" value={rotationDeg} onChange={(e) => setRotationDeg(Number(e.target.value))} className="w-full accent-[#132D56]" />
              </label>
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border-l-2 border-[#132D56] bg-[#F8FAFC] p-3 text-xs text-[#475569]">
            <input
              type="checkbox"
              checked={consentExternal}
              onChange={(e) => setConsentExternal(e.target.checked)}
              className="mt-0.5 accent-[#132D56]"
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
            className="w-full rounded-full"
          >
            {generating ? "Generating preview..." : "Generate Final Try-On"}
          </Button>
        </Card>

        {/* Active Selected Frame + Frame Selector + Stage 2 Result */}
        <div className="space-y-6 lg:col-span-5">
          {selectedProduct && (
            <Card className="rounded-2xl p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#132D56]">
                Active Selected Frame
              </p>
              <div className="mt-2.5 flex items-center gap-3.5">
                <Link
                  to={`/products/${selectedProduct.id}`}
                  className="flex h-16 w-24 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] p-2"
                >
                  <img
                    src={selectedProduct.images.primary}
                    alt={selectedProduct.name}
                    className="h-full w-full object-contain mix-blend-multiply"
                    onError={(e) => {
                      e.currentTarget.src = selectedProduct.images.tryon_asset;
                    }}
                  />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link to={`/products/${selectedProduct.id}`} className="line-clamp-1 text-sm font-medium text-[#0F172A] hover:text-[#132D56]">
                    {selectedProduct.name}
                  </Link>
                  <p className="mt-0.5 text-xs capitalize text-[#64748B]">
                    {selectedProduct.brand} · {selectedProduct.specifications.color} · {selectedProduct.specifications.shape}
                  </p>
                  <div className="mt-1 flex items-center gap-3">
                    <span className="font-mono text-xs font-medium tabular-nums text-[#0F172A]">
                      {formatINR(selectedProduct.price)}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                      {selectedProduct.specifications.lens_width_mm}·{selectedProduct.specifications.bridge_width_mm}·{selectedProduct.specifications.temple_length_mm}
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          )}

          <Card className="rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-medium text-[#0F172A]">Select Frame</h2>
              <span className="font-mono text-xs text-[#64748B]">{filteredFrames.length} frames</span>
            </div>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={frameQuery}
                onChange={(e) => setFrameQuery(e.target.value)}
                placeholder="Filter frames by name, brand, shape..."
                className="h-9 w-full rounded-full border border-black/15 bg-[#F8FAFC] pl-8 pr-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#132D56] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="mt-3 grid max-h-72 grid-cols-2 gap-2.5 overflow-y-auto pr-1">
              {filteredFrames.map((frame) => (
                <button
                  key={frame.id}
                  type="button"
                  onClick={() => handleSelectFrame(frame)}
                  className={`rounded-xl border p-2.5 text-left transition-colors duration-150 cursor-pointer ${
                    selectedProduct?.id === frame.id
                      ? "border-[#132D56] bg-[#F8FAFC] ring-1 ring-[#132D56]/35"
                      : "border-black/10 bg-white hover:bg-[#F8FAFC]"
                  }`}
                >
                  <div className="flex h-14 w-full items-center justify-center rounded-lg bg-[#F1F5F9] p-1.5">
                    <img
                      src={`/cutouts/${encodeURIComponent(frame.id)}.png`}
                      alt={frame.name}
                      className="h-full w-full object-contain"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (target.src !== frame.images.primary) {
                          target.src = frame.images.primary;
                        } else {
                          target.src = frame.images.tryon_asset;
                        }
                      }}
                    />
                  </div>
                  <p className="mt-1.5 truncate text-xs font-medium text-[#0F172A]">{frame.name}</p>
                  <p className="font-mono text-xs tabular-nums text-[#64748B]">{formatINR(frame.price)}</p>
                </button>
              ))}
            </div>
          </Card>

          {activeSession && (() => {
            const outputUrl = resolveApiUrl(activeSession.generated_image_url);
            return (
              <Card className="space-y-3 rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-medium text-[#0F172A]">Stage 2 · AI Output</h2>
                  <div className="flex items-center gap-2">
                    {outputUrl && !stage2Broken && (
                      <a
                        href={outputUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F172A] transition-colors hover:border-[#132D56] hover:text-[#132D56]"
                      >
                        Open Full Image <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    <Badge tone="terracotta">{activeSession.status}</Badge>
                  </div>
                </div>
                {outputUrl && !stage2Broken ? (
                  <a
                    href={outputUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block overflow-hidden rounded-xl border border-black/10 bg-[#F1F5F9]"
                  >
                    <img
                      src={outputUrl}
                      alt="Generated virtual try-on"
                      onError={() => setStage2Broken(true)}
                      className="w-full object-contain transition-transform duration-300 hover:scale-[1.01]"
                    />
                  </a>
                ) : stage2Broken ? (
                  <p className="rounded-lg bg-[#F8FAFC] p-3 text-xs text-[#64748B]">
                    Preview asset expired from temporary server storage. Click Generate Final Try-On to create a fresh preview.
                  </p>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    {activeSession.error || `Processing with ${activeSession.model}`}
                  </p>
                )}
                <p className="text-xs text-[#64748B]">{activeSession.disclaimer}</p>
              </Card>
            );
          })()}

          {history.length > 0 && (
            <Card className="rounded-2xl p-5">
              <h3 className="text-base font-medium text-[#0F172A]">Recent Try-On Sessions</h3>
              <div className="mt-3 space-y-2">
                {history.slice(0, 5).map((s) => (
                  <div
                    key={s.id}
                    className="flex h-9 items-center justify-between rounded-lg border border-black/10 bg-[#F1F5F9]/60 px-3 text-xs"
                  >
                    <button type="button" onClick={() => setActiveSession(s)} className="text-left font-medium text-[#0F172A] cursor-pointer">
                      {s.status} · <span className="font-mono text-[#64748B]">{s.model}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void api.deleteTryOnSession(s.id).then(loadHistory)}
                      className="text-[#64748B] transition-colors hover:text-[#DC2626] cursor-pointer"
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

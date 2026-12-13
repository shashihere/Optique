import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowRight, CheckCircle2, Trash2, Upload } from "lucide-react";
import { api } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { useCachedState } from "@/contexts/PageStateContext";
import type { FaceAnalysisResult, Product } from "@/types";
import { Badge, Button, Card, Select } from "@/components/ui/primitives";
import { StudioAuthGate } from "@/components/ui/StudioAuthGate";
import { ProductCard } from "@/components/products/ProductCard";

const SHAPES = ["oval", "round", "square", "heart", "diamond", "oblong"];

export function FaceAnalysis() {
  const { user } = useAuth();
  const [file, setFile] = useCachedState<File | null>("face.file", null);
  const [previewSrc, setPreviewSrc] = useCachedState<string | null>("face.previewSrc", null);
  const [saveConsent, setSaveConsent] = useCachedState("face.saveConsent", false);
  const [result, setResult] = useCachedState<FaceAnalysisResult | null>("face.result", null);
  const [history, setHistory] = useCachedState<FaceAnalysisResult[]>("face.history", []);
  const [matchedFrames, setMatchedFrames] = useCachedState<Product[]>("face.matchedFrames", []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = async () => {
    if (!user) return;
    const list = await api.getFaceHistory().catch(() => []);
    setHistory(list);
    if (!result && list.length > 0) setResult(list[0]);
  };

  useEffect(() => {
    if (user && history.length === 0) {
      void loadHistory();
    }
  }, [user]);

  useEffect(() => {
    const primaryShape = result?.suggested_shapes?.[0];
    if (!primaryShape) {
      setMatchedFrames([]);
      return;
    }
    let cancelled = false;
    void api
      .listProducts({ shape: primaryShape, page_size: 4 })
      .then((res) => {
        if (!cancelled) setMatchedFrames(res.items.slice(0, 4));
      })
      .catch(() => {
        if (!cancelled) setMatchedFrames([]);
      });
    return () => {
      cancelled = true;
    };
  }, [result?.face_shape]);

  const handleAnalyze = async () => {
    if (!file) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.analyzeFace({
        file,
        save_result: saveConsent,
        consent_granted: saveConsent,
      });
      setResult(res);
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Face analysis failed");
    } finally {
      setLoading(false);
    }
  };

  const handleCorrection = async (shape: string) => {
    if (!result?.id) return;
    const updated = await api.correctFaceShape(result.id, shape);
    setResult(updated);
    await loadHistory();
  };

  if (!user) {
    return (
      <StudioAuthGate
        eyebrow="Proportion Studio"
        heading="Face Shape Analysis"
        accentWord="balanced geometry"
        description="Upload a front-facing portrait to map jaw, cheekbone, and forehead proportions and discover silhouettes tuned for visual balance."
        highlights={[
          "EXIF metadata stripped automatically on upload",
          "Proportion-mapped silhouette & bridge guidance",
          "Instant matching catalogue picks ready for Virtual Try-On",
        ]}
        previewImage="/images/gripzy-eyewear.jpg"
        previewAlt="Balanced optical frame proportions"
        ctaLabel="Sign in to Analyze"
      />
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="rounded-2xl bg-[#F1F5F9] px-6 py-7 sm:px-8">
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#132D56]">
          Proportion Blueprint
        </p>
        <h1 className="mt-1.5 text-3xl font-medium tracking-tight text-[#0F172A] sm:text-4xl">
          Face Shape Studio{" "}
          <span className="font-cursive text-[1.14em] font-normal text-[#132D56]">
            balanced to you
          </span>
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[#64748B]">
          Upload a front-facing portrait. Results assist frame styling rather than calibrated
          anatomical measurement and are retained only with your opt-in consent.
        </p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <Card className="space-y-4 rounded-2xl p-5 lg:col-span-5">
          <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#CBD5E1] bg-[#F1F5F9]">
            {previewSrc ? (
              <>
                <img src={previewSrc} alt="Uploaded portrait" className="h-full w-full object-contain" />
                {result && (
                  <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full">
                    <line
                      x1={result.measurements.left_eye_x * 100}
                      y1={result.measurements.left_eye_y * 100}
                      x2={result.measurements.right_eye_x * 100}
                      y2={result.measurements.right_eye_y * 100}
                      stroke="#132D56"
                      strokeWidth="0.6"
                      strokeDasharray="1.8 1.4"
                    />
                    <circle
                      cx={result.measurements.left_eye_x * 100}
                      cy={result.measurements.left_eye_y * 100}
                      r="1.6"
                      fill="#132D56"
                    />
                    <circle
                      cx={result.measurements.right_eye_x * 100}
                      cy={result.measurements.right_eye_y * 100}
                      r="1.6"
                      fill="#132D56"
                    />
                    <circle
                      cx={result.measurements.nose_bridge_x * 100}
                      cy={result.measurements.nose_bridge_y * 100}
                      r="1.4"
                      fill="#0F172A"
                    />
                  </svg>
                )}
              </>
            ) : (
              <div className="p-6 text-center">
                <Upload className="mx-auto h-6 w-6 text-[#132D56]" strokeWidth={1.5} />
                <p className="mt-2 text-sm font-medium text-[#0F172A]">Choose a clear portrait photo</p>
                <p className="mt-1 text-xs text-[#64748B]">JPEG, PNG, or WebP · EXIF stripped automatically</p>
              </div>
            )}
          </div>

          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0] || null;
              setFile(f);
              if (f) setPreviewSrc(URL.createObjectURL(f));
            }}
            className="block w-full text-xs text-[#475569] file:mr-3 file:rounded-lg file:border file:border-[#E2E8F0] file:bg-[#F1F5F9] file:px-4 file:py-2 file:text-xs file:font-medium file:text-[#0F172A] file:cursor-pointer"
          />

          <label className="flex items-start gap-2.5 border-l-2 border-[#132D56] bg-[#F8FAFC] p-3 text-xs text-[#475569]">
            <input
              type="checkbox"
              checked={saveConsent}
              onChange={(e) => setSaveConsent(e.target.checked)}
              className="mt-0.5 accent-[#132D56]"
            />
            <span>
              I consent to saving my face shape styling summary to personalize frame recommendations (deletable anytime).
            </span>
          </label>

          {error && (
            <p className="flex items-center gap-1.5 text-xs text-[#DC2626]">
              <AlertCircle className="h-4 w-4" strokeWidth={1.5} /> {error}
            </p>
          )}

          <Button onClick={handleAnalyze} disabled={!file || loading} className="w-full" size="lg">
            {loading ? "Analyzing proportions" : "Analyze Face Shape"}
          </Button>
        </Card>

        <div className="space-y-6 lg:col-span-7">
          {result ? (
            <Card className="space-y-5 rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                <div>
                  <p className="text-xs font-medium text-[#132D56]">
                    Estimated shape · {result.detector_backend}
                  </p>
                  <h2 className="mt-1 text-3xl font-medium capitalize text-[#0F172A]">{result.face_shape}</h2>
                </div>
                <Badge tone="terracotta" className="font-mono tabular-nums">
                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} /> {Math.round(result.confidence * 100)}% confidence
                </Badge>
              </div>

              <p className="max-w-2xl text-sm leading-relaxed text-[#475569]">{result.styling_notes}</p>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["Length Ratio", result.measurements.face_length_ratio],
                  ["Forehead Ratio", result.measurements.forehead_width_ratio],
                  ["Cheekbone Ratio", result.measurements.cheekbone_width_ratio],
                  ["Jaw Ratio", result.measurements.jaw_width_ratio],
                ].map(([label, val]) => (
                  <div key={String(label)} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <p className="text-xs text-[#64748B]">{label}</p>
                    <p className="mt-1 font-mono text-base font-medium tabular-nums text-[#0F172A]">{val}</p>
                  </div>
                ))}
              </div>

              <div>
                <p className="text-xs font-medium text-[#0F172A]">Suggested Frame Silhouettes</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {result.suggested_shapes.map((s) => (
                    <Link
                      key={s}
                      to={`/shop?shape=${s}`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F1F5F9] px-3 py-1.5 text-xs font-medium capitalize text-[#0F172A] transition-colors hover:border-[#0F172A]"
                    >
                      {s} <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </Link>
                  ))}
                </div>
              </div>

              {result.id && (
                <div className="flex flex-wrap items-center gap-3 border-t border-[#E2E8F0] pt-4 text-xs">
                  <span className="text-[#475569]">Adjust estimated shape:</span>
                  <Select
                    aria-label="Override face shape"
                    value={result.face_shape}
                    onChange={(e) => void handleCorrection(e.target.value)}
                    wrapperClassName="w-36"
                    className="h-9 capitalize"
                  >
                    {SHAPES.map((s) => (
                      <option key={s} value={s} className="capitalize">{s}</option>
                    ))}
                  </Select>
                </div>
              )}

              <p className="text-xs text-[#64748B]">{result.disclaimer}</p>
            </Card>
          ) : (
            <Card className="p-8 text-center text-sm text-[#64748B]">
              Upload a portrait on the left to inspect facial proportions and get frame shape guidance.
            </Card>
          )}

          {history.length > 0 && (
            <Card className="rounded-2xl p-5">
              <h3 className="text-base font-medium text-[#0F172A]">Saved Analyses</h3>
              <div className="mt-3 space-y-2">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="flex h-10 items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setResult(item)}
                      className="text-left font-medium capitalize text-[#0F172A] cursor-pointer"
                    >
                      {item.face_shape} · <span className="font-mono tabular-nums text-[#64748B]">{new Date(item.created_at).toLocaleDateString()}</span>
                    </button>
                    {item.id && (
                      <button
                        type="button"
                        onClick={() => void api.deleteFaceAnalysis(item.id!).then(loadHistory)}
                        className="text-[#64748B] transition-colors hover:text-[#DC2626] cursor-pointer"
                        aria-label="Delete face analysis"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      {result && matchedFrames.length > 0 && (
        <section className="mt-10">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#132D56]">
                Curated For {result.face_shape} Proportions
              </p>
              <h2 className="mt-1 text-2xl font-medium text-[#0F172A]">
                Recommended Silhouettes
              </h2>
            </div>
            <Link
              to={`/shop?shape=${result.suggested_shapes[0] || ""}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#132D56] hover:underline"
            >
              Browse All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {matchedFrames.map((prod) => (
              <ProductCard key={prod.id} product={prod} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

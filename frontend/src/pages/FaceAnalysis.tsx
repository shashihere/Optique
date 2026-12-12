import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowRight, CheckCircle2, ScanFace, Trash2, Upload } from "lucide-react";
import { api } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { useCachedState } from "@/contexts/PageStateContext";
import type { FaceAnalysisResult } from "@/types";
import { Badge, Button, Card, Select } from "@/components/ui/primitives";

const SHAPES = ["oval", "round", "square", "heart", "diamond", "oblong"];

export function FaceAnalysis() {
  const { user } = useAuth();
  const [file, setFile] = useCachedState<File | null>("face.file", null);
  const [previewSrc, setPreviewSrc] = useCachedState<string | null>("face.previewSrc", null);
  const [saveConsent, setSaveConsent] = useCachedState("face.saveConsent", false);
  const [result, setResult] = useCachedState<FaceAnalysisResult | null>("face.result", null);
  const [history, setHistory] = useCachedState<FaceAnalysisResult[]>("face.history", []);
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
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <Card className="rounded-2xl p-8">
          <ScanFace className="mx-auto h-6 w-6 text-[#9E6A45]" strokeWidth={1.5} />
          <h1 className="mt-4 text-2xl font-medium text-[#1F1E1C]">Face Shape Analysis</h1>
          <p className="mt-2 text-sm text-[#5C5750]">
            Sign in to analyze facial proportions and save personalized frame shape guidance.
          </p>
          <div className="mt-6">
            <Link to="/auth"><Button size="lg">Sign in</Button></Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-medium text-[#1F1E1C] sm:text-4xl">Face Shape Studio</h1>
        <p className="mt-1.5 text-sm text-[#5C5750]">
          Upload a front-facing portrait. Results are styling heuristics (never calibrated anatomical
          measurements) and are saved only with your opt-in consent.
        </p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <Card className="space-y-4 rounded-2xl p-5 lg:col-span-5">
          <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#C9C1B6] bg-[#F3EFE9]/60">
            {previewSrc ? (
              <>
                <img src={previewSrc} alt="Uploaded portrait" className="h-full w-full object-contain" />
                {result && (
                  <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full">
                    <circle
                      cx={result.measurements.left_eye_x * 100}
                      cy={result.measurements.left_eye_y * 100}
                      r="1.8"
                      fill="#C98E63"
                    />
                    <circle
                      cx={result.measurements.right_eye_x * 100}
                      cy={result.measurements.right_eye_y * 100}
                      r="1.8"
                      fill="#C98E63"
                    />
                    <circle
                      cx={result.measurements.nose_bridge_x * 100}
                      cy={result.measurements.nose_bridge_y * 100}
                      r="1.5"
                      fill="#1F1E1C"
                    />
                  </svg>
                )}
              </>
            ) : (
              <div className="p-6 text-center">
                <Upload className="mx-auto h-6 w-6 text-[#9E6A45]" strokeWidth={1.5} />
                <p className="mt-2 text-sm font-medium text-[#1F1E1C]">Choose a clear portrait photo</p>
                <p className="mt-1 text-xs text-[#78726A]">JPEG, PNG, or WebP · EXIF stripped automatically</p>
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
            className="block w-full text-xs text-[#5C5750] file:mr-3 file:rounded-lg file:border file:border-[#E6E1DA] file:bg-[#F3EFE9] file:px-4 file:py-2 file:text-xs file:font-medium file:text-[#1F1E1C] file:cursor-pointer"
          />

          <label className="flex items-start gap-2.5 border-l-2 border-[#C98E63] bg-[#FAF8F6] p-3 text-xs text-[#5C5750]">
            <input
              type="checkbox"
              checked={saveConsent}
              onChange={(e) => setSaveConsent(e.target.checked)}
              className="mt-0.5 accent-[#C98E63]"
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
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6E1DA] pb-4">
                <div>
                  <p className="text-xs font-medium text-[#9E6A45]">
                    Estimated shape · {result.detector_backend}
                  </p>
                  <h2 className="mt-1 text-3xl font-medium capitalize text-[#1F1E1C]">{result.face_shape}</h2>
                </div>
                <Badge tone="terracotta" className="font-mono tabular-nums">
                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} /> {Math.round(result.confidence * 100)}% confidence
                </Badge>
              </div>

              <p className="max-w-2xl text-sm leading-relaxed text-[#5C5750]">{result.styling_notes}</p>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["Length Ratio", result.measurements.face_length_ratio],
                  ["Forehead Ratio", result.measurements.forehead_width_ratio],
                  ["Cheekbone Ratio", result.measurements.cheekbone_width_ratio],
                  ["Jaw Ratio", result.measurements.jaw_width_ratio],
                ].map(([label, val]) => (
                  <div key={String(label)} className="rounded-lg border border-[#E6E1DA] bg-[#FAF8F6] p-3">
                    <p className="text-xs text-[#78726A]">{label}</p>
                    <p className="mt-1 font-mono text-base font-medium tabular-nums text-[#1F1E1C]">{val}</p>
                  </div>
                ))}
              </div>

              <div>
                <p className="text-xs font-medium text-[#1F1E1C]">Suggested Frame Silhouettes</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {result.suggested_shapes.map((s) => (
                    <Link
                      key={s}
                      to={`/shop?shape=${s}`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E1DA] bg-[#F3EFE9] px-3 py-1.5 text-xs font-medium capitalize text-[#1F1E1C] transition-colors hover:border-[#1F1E1C]"
                    >
                      {s} <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </Link>
                  ))}
                </div>
              </div>

              {result.id && (
                <div className="flex flex-wrap items-center gap-3 border-t border-[#E6E1DA] pt-4 text-xs">
                  <span className="text-[#5C5750]">Adjust estimated shape:</span>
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

              <p className="text-xs text-[#78726A]">{result.disclaimer}</p>
            </Card>
          ) : (
            <Card className="p-8 text-center text-sm text-[#78726A]">
              Upload a portrait on the left to inspect facial proportions and get frame shape guidance.
            </Card>
          )}

          {history.length > 0 && (
            <Card className="rounded-2xl p-5">
              <h3 className="text-base font-medium text-[#1F1E1C]">Saved Analyses</h3>
              <div className="mt-3 space-y-2">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="flex h-10 items-center justify-between rounded-lg border border-[#E6E1DA] bg-[#FAF8F6] px-3 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setResult(item)}
                      className="text-left font-medium capitalize text-[#1F1E1C] cursor-pointer"
                    >
                      {item.face_shape} · <span className="font-mono tabular-nums text-[#78726A]">{new Date(item.created_at).toLocaleDateString()}</span>
                    </button>
                    {item.id && (
                      <button
                        type="button"
                        onClick={() => void api.deleteFaceAnalysis(item.id!).then(loadHistory)}
                        className="text-[#78726A] transition-colors hover:text-[#DC2626] cursor-pointer"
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
    </div>
  );
}

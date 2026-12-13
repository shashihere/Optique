import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, Scale, Star, X } from "lucide-react";
import { api } from "@/services/api";
import { useCompare } from "@/store/CompareContext";
import type { ComparisonResponse } from "@/types";
import { formatINR } from "@/utils/cn";
import { Button, Card } from "@/components/ui/primitives";

export function Compare() {
  const { compareIds, toggleCompare, clearCompare } = useCompare();
  const [data, setData] = useState<ComparisonResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (compareIds.length < 2) {
      setData(null);
      return;
    }
    setLoading(true);
    void api
      .compareProducts(compareIds)
      .then(setData)
      .finally(() => setLoading(false));
  }, [compareIds]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-[#F1F5F9] px-6 py-7 sm:px-8">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#132D56]">
            Spec Comparison
          </p>
          <h1 className="mt-1.5 text-3xl font-medium tracking-tight text-[#0F172A] sm:text-4xl">
            Compare Eyewear{" "}
            <span className="font-cursive text-[1.14em] font-normal text-[#132D56]">
              side by side
            </span>
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Temple proportions, lens widths, bridge fit, and pricing.
          </p>
        </div>
        {compareIds.length > 0 && (
          <Button variant="outline" size="sm" className="rounded-full" onClick={clearCompare}>
            Clear All
          </Button>
        )}
      </div>

      {compareIds.length < 2 ? (
        <Card className="mt-6 p-10 text-center">
          <Scale className="mx-auto h-6 w-6 text-[#132D56]" strokeWidth={1.5} />
          <p className="mt-3 text-sm font-medium text-[#0F172A]">
            Select at least 2 frames ({compareIds.length} currently selected)
          </p>
          <div className="mt-5">
            <Link to="/shop"><Button size="md">Browse Catalogue</Button></Link>
          </div>
        </Card>
      ) : loading ? (
        <div className="mt-6 h-64 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9]/60" />
      ) : data ? (
        <div className="mt-6 space-y-6">
          <Card className="border-l-2 border-l-[#132D56] bg-white p-5">
            <p className="text-xs font-medium text-[#132D56]">Comparison Summary</p>
            <p className="mt-2 max-w-4xl text-sm leading-relaxed text-[#0F172A]">{data.ai_summary}</p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-[#475569]">
              {data.highlights.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </Card>

          <Card className="overflow-x-auto p-5">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0]">
                  <th className="py-3 pr-4 text-xs font-medium text-[#64748B]">Specification</th>
                  {data.products.map((p) => (
                    <th key={p.id} className="min-w-48 px-4 py-3 font-medium">
                      <div className="flex items-start justify-between gap-2">
                        <Link to={`/products/${p.id}`} className="text-[#0F172A] hover:text-[#132D56]">
                          {p.name}
                        </Link>
                        <button
                          type="button"
                          onClick={() => toggleCompare(p.id)}
                          aria-label={`Remove ${p.name}`}
                          className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                        >
                          <X className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                <tr>
                  <td className="py-3 pr-4 text-xs text-[#64748B]">Preview</td>
                  {data.products.map((p) => (
                    <td key={p.id} className="px-4 py-3">
                      <div className="inline-flex h-16 w-32 items-center justify-center rounded-xl bg-[#F1F5F9] p-2">
                        <img
                          src={`/cutouts/${encodeURIComponent(p.id)}.png`}
                          alt={p.name}
                          className="h-full w-full object-contain"
                          onError={(e) => {
                            const target = e.currentTarget;
                            if (target.src !== p.images.primary) {
                              target.src = p.images.primary;
                            } else {
                              target.src = p.images.tryon_asset;
                            }
                          }}
                        />
                      </div>
                    </td>
                  ))}
                </tr>
                {[
                  ["Price", (p: (typeof data.products)[number]) => formatINR(p.price), true],
                  ["Brand", (p: (typeof data.products)[number]) => p.brand, false],
                  ["Shape", (p: (typeof data.products)[number]) => p.specifications.shape, false],
                  ["Material", (p: (typeof data.products)[number]) => p.specifications.material.replace("_", " "), false],
                  ["Colour", (p: (typeof data.products)[number]) => p.specifications.color, false],
                  ["Frame Width", (p: (typeof data.products)[number]) => `${p.specifications.frame_width_mm} mm`, true],
                  ["Lens / Bridge", (p: (typeof data.products)[number]) => `${p.specifications.lens_width_mm} / ${p.specifications.bridge_width_mm} mm`, true],
                ].map(([label, getter, mono]) => (
                  <tr key={String(label)}>
                    <td className="py-3 pr-4 text-xs font-medium text-[#64748B]">{String(label)}</td>
                    {data.products.map((p) => (
                      <td
                        key={p.id}
                        className={`px-4 py-3 capitalize text-[#0F172A] ${mono ? "font-mono text-xs tabular-nums" : "text-sm"}`}
                      >
                        {(getter as (prod: typeof p) => string)(p)}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td className="py-3 pr-4 text-xs font-medium text-[#64748B]">Rating</td>
                  {data.products.map((p) => (
                    <td key={p.id} className="px-4 py-3 font-mono text-xs tabular-nums text-[#0F172A]">
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3.5 w-3.5 fill-[#132D56] text-[#132D56]" strokeWidth={1.5} />
                        {p.rating.toFixed(1)}
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs font-medium text-[#64748B]">Try On</td>
                  {data.products.map((p) => (
                    <td key={p.id} className="px-4 py-3">
                      <Link
                        to={`/try-on?productId=${p.id}`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#0F172A] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#132D56]"
                      >
                        <Camera className="h-3.5 w-3.5" strokeWidth={1.5} /> Try On
                      </Link>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

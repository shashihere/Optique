import { useEffect, useState } from "react";
import { api } from "@/services/api";
import type { SearchHit } from "@/types";
import { ProductCard } from "@/components/products/ProductCard";

export function Recommendations() {
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [faceShape, setFaceShape] = useState<string | null>(null);

  useEffect(() => {
    void api.recommendStylist({ query: "versatile frames tailored to preferences", limit: 12 }).then((res) => {
      setHits(res.results);
      setFaceShape(res.face_shape || null);
    });
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-medium text-[#1F1E1C] sm:text-4xl">Recommended For You</h1>
      <p className="mt-1 text-xs text-[#78726A]">
        {faceShape ? (
          <>
            Ranked using your saved preferences and <span className="font-medium capitalize text-[#1F1E1C]">{faceShape}</span> styling heuristics.
          </>
        ) : (
          "Versatile frames tailored to your saved preferences and fit profile."
        )}
      </p>
      <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {hits.map((h) => (
          <ProductCard key={h.product.id} product={h.product} explanation={h.explanation} />
        ))}
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Camera, Heart, Scale, Star } from "lucide-react";
import { api } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { useCompare } from "@/store/CompareContext";
import type { Product, SearchHit } from "@/types";
import { formatINR } from "@/utils/cn";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { ProductCard } from "@/components/products/ProductCard";

export function ProductDetails() {
  const { id } = useParams<{ id: string }>();
  const { user, wishlistIds, toggleWishlist } = useAuth();
  const { compareIds, toggleCompare } = useCompare();

  const [product, setProduct] = useState<Product | null>(null);
  const [similar, setSimilar] = useState<SearchHit[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setError(null);
    void api
      .getProduct(id)
      .then((prod) => {
        setProduct(prod);
        return api.similarProducts(prod.id).then(setSimilar).catch(() => {});
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Product not found"));
  }, [id]);

  if (error) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-base font-medium text-[#9E6A45]">{error}</p>
        <Link to="/shop" className="mt-4 inline-block text-sm font-medium text-[#1F1E1C] underline">
          Back to Shop
        </Link>
      </div>
    );
  }

  if (!product) {
    return <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-[#78726A] sm:px-6 lg:px-8">Loading frame details...</div>;
  }

  const specs = product.specifications;
  const specRows = [
    ["Shape", specs.shape],
    ["Material", specs.material.replace("_", " ")],
    ["Colour", specs.color],
    ["Frame Type", specs.frame_type.replace("_", " ")],
    ["Frame Size", specs.frame_size],
    ["Frame Width", `${specs.frame_width_mm} mm`],
    ["Lens Width", `${specs.lens_width_mm} mm`],
    ["Bridge Width", `${specs.bridge_width_mm} mm`],
    ["Temple Length", `${specs.temple_length_mm} mm`],
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-12">
        <Card className="rounded-2xl p-4 lg:col-span-6">
          <div className="flex aspect-[4/3] items-center justify-center rounded-xl bg-[#F3EFE9] p-8">
            <img
              src={product.images.primary}
              alt={product.name}
              className="max-h-full w-full object-contain mix-blend-multiply"
              onError={(e) => {
                e.currentTarget.src = product.images.tryon_asset;
              }}
            />
          </div>
          {product.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {product.tags.map((t) => (
                <Badge key={t} tone="neutral">{t}</Badge>
              ))}
            </div>
          )}
        </Card>

        <div className="lg:col-span-6 space-y-6">
          <div>
            <p className="text-xs font-medium text-[#9E6A45]">{product.brand}</p>
            <h1 className="mt-1 text-3xl font-medium text-[#1F1E1C] sm:text-4xl">{product.name}</h1>
            <div className="mt-3 flex items-center gap-3">
              <span className="font-mono text-2xl font-medium tabular-nums text-[#1F1E1C]">
                {formatINR(product.price)}
              </span>
              {product.mrp && product.mrp > product.price && (
                <span className="font-mono text-sm tabular-nums text-[#78726A] line-through">
                  {formatINR(product.mrp)}
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-md border border-[#E6E1DA] bg-[#F3EFE9] px-2.5 py-0.5 font-mono text-xs tabular-nums text-[#1F1E1C]">
                <Star className="h-3.5 w-3.5 fill-[#C98E63] text-[#C98E63]" strokeWidth={1.5} />
                {product.rating.toFixed(1)} ({product.ratings_count})
              </span>
            </div>
          </div>

          <p className="max-w-xl text-sm leading-relaxed text-[#5C5750]">{product.description}</p>

          <div className="flex flex-wrap gap-3">
            <Link to={`/try-on?productId=${product.id}`}>
              <Button size="lg">
                <Camera className="h-4 w-4" strokeWidth={1.5} /> Virtual Try-On
              </Button>
            </Link>
            <Button
              variant={compareIds.includes(product.id) ? "secondary" : "outline"}
              size="lg"
              onClick={() => toggleCompare(product.id)}
            >
              <Scale className="h-4 w-4" strokeWidth={1.5} />
              {compareIds.includes(product.id) ? "In Compare" : "Compare"}
            </Button>
            <Button
              variant="outline"
              size="lg"
              disabled={!user}
              onClick={() => void toggleWishlist(product.id)}
            >
              <Heart className="h-4 w-4" strokeWidth={1.5} />
              {wishlistIds.includes(product.id) ? "Wishlisted" : "Save"}
            </Button>
          </div>

          <Card className="p-5">
            <h2 className="text-lg font-medium text-[#1F1E1C]">Frame Specifications</h2>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
              {specRows.map(([k, v]) => (
                <div key={k} className="border-b border-[#E6E1DA] pb-2">
                  <dt className="text-xs text-[#78726A]">{k}</dt>
                  <dd className="mt-1 font-mono text-xs font-medium capitalize tabular-nums text-[#1F1E1C]">
                    {v}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </div>

      {similar.length > 0 && (
        <section className="mt-16">
          <h2 className="text-2xl font-medium text-[#1F1E1C]">Similar Silhouettes</h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {similar.slice(0, 4).map((hit) => (
              <ProductCard key={hit.product.id} product={hit.product} explanation={hit.explanation} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

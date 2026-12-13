import { useState } from "react";
import { Link } from "react-router-dom";
import { Camera, Heart, Scale, Star } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCompare } from "@/store/CompareContext";
import type { Product } from "@/types";
import { cn, formatINR } from "@/utils/cn";
import { Card } from "@/components/ui/primitives";

interface ProductCardProps {
  product: Product;
  explanation?: string | null;
  compact?: boolean;
}

export function ProductCard({ product, explanation, compact = false }: ProductCardProps) {
  const { user, wishlistIds, toggleWishlist } = useAuth();
  const { compareIds, toggleCompare } = useCompare();
  const [cutoutReady, setCutoutReady] = useState(true);

  const isWished = wishlistIds.includes(product.id);
  const isCompared = compareIds.includes(product.id);
  const specs = product.specifications;

  return (
    <Card className="group flex flex-col justify-between overflow-hidden rounded-2xl bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-14px_rgba(30,30,28,0.16)]">
      <div>
        <div className="relative p-3 pb-0">
          <Link
            to={`/products/${product.id}`}
            className="relative block aspect-[4/3] overflow-hidden rounded-xl bg-[#F4F0E7] p-5 transition-colors duration-200 group-hover:bg-[#EFE9DC]"
          >
            <img
              src={product.images.primary}
              alt={product.name}
              className={cn(
                "h-full w-full object-contain mix-blend-multiply transition-all duration-300 group-hover:scale-[1.03]",
                cutoutReady && "group-hover:opacity-0"
              )}
              onError={(e) => {
                const target = e.currentTarget;
                if (product.images.tryon_asset && target.src !== product.images.tryon_asset) {
                  target.src = product.images.tryon_asset;
                }
              }}
            />
            {cutoutReady && (
              <img
                src={`/cutouts/${encodeURIComponent(product.id)}.png`}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-contain p-7 opacity-0 transition-all duration-300 group-hover:scale-[1.04] group-hover:opacity-100"
                onError={() => setCutoutReady(false)}
              />
            )}
            <span className="absolute left-2.5 top-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-medium capitalize text-[#525049]">
              {specs.shape}
            </span>
            <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#1E1E1C]">
              <Star className="h-3 w-3 fill-[#2F6BFF] text-[#2F6BFF]" strokeWidth={1.5} />
              {product.rating.toFixed(1)}
            </span>
          </Link>

          <button
            type="button"
            onClick={() => {
              if (user) void toggleWishlist(product.id);
            }}
            title={user ? "Save to wishlist" : "Sign in to save"}
            aria-label={user ? "Save to wishlist" : "Sign in to save"}
            className={cn(
              "absolute right-5 top-5 flex h-8 w-8 items-center justify-center rounded-full transition-all duration-150 cursor-pointer",
              isWished
                ? "bg-[#2F6BFF]/10 text-[#2F6BFF]"
                : "bg-white/90 text-[#767268] hover:bg-white hover:text-[#1E1E1C]"
            )}
          >
            <Heart className={cn("h-3.5 w-3.5", isWished && "fill-[#2F6BFF] text-[#2F6BFF]")} strokeWidth={1.75} />
          </button>
        </div>

        <div className="px-4 pb-3 pt-3.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#767268]">
            <span className="truncate font-semibold uppercase tracking-[0.06em] text-[#2F6BFF]">
              {product.brand}
            </span>
            <span className="shrink-0 font-mono tabular-nums text-[#767268]">
              {specs.lens_width_mm}·{specs.bridge_width_mm}·{specs.temple_length_mm}
            </span>
          </div>

          <Link to={`/products/${product.id}`}>
            <h3 className="mt-1 line-clamp-2 text-sm font-medium leading-snug text-[#1E1E1C] transition-colors duration-150 hover:text-[#2F6BFF]">
              {product.name}
            </h3>
          </Link>

          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="font-mono text-base font-semibold tabular-nums text-[#1E1E1C]">
              {formatINR(product.price)}
            </span>
            {product.mrp && product.mrp > product.price && (
              <span className="font-mono text-xs tabular-nums text-[#767268] line-through">
                {formatINR(product.mrp)}
              </span>
            )}
            <span className="ml-auto truncate text-[11px] capitalize text-[#767268]">
              {specs.color} · {specs.material.replace("_", " ")}
            </span>
          </div>

          {explanation && !compact && (
            <p className="mt-3 rounded-xl bg-[#F4F0E7] px-3 py-2 text-xs leading-relaxed text-[#525049]">
              {explanation}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 px-4 pb-3.5 pt-1">
        <Link
          to={`/try-on?productId=${product.id}`}
          className="flex h-8.5 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#2F6BFF] px-3 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#1E58E8]"
        >
          <Camera className="h-3.5 w-3.5" strokeWidth={1.5} />
          Try On
        </Link>

        <button
          type="button"
          onClick={() => toggleCompare(product.id)}
          title="Compare frame"
          aria-label="Compare frame"
          className={cn(
            "flex h-8.5 items-center justify-center gap-1 rounded-full px-3 text-xs font-medium transition-colors duration-150 cursor-pointer",
            isCompared
              ? "bg-[#1E1E1C] text-[#D8CBB3]"
              : "bg-[#EFE9DC] text-[#525049] hover:bg-[#E4DAC5] hover:text-[#1E1E1C]"
          )}
        >
          <Scale className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      </div>
    </Card>
  );
}

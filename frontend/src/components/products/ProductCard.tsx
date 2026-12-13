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
    <Card className="group flex flex-col justify-between overflow-hidden rounded-2xl border-[#E6E1DA] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[#C98E63]/60 hover:shadow-[0_12px_28px_-14px_rgba(26,26,26,0.16)]">
      <div>
        <div className="relative p-3 pb-0">
          <Link
            to={`/products/${product.id}`}
            className="relative block aspect-[4/3] overflow-hidden rounded-xl bg-[#F5F3EE] p-5 transition-colors duration-200 group-hover:bg-[#EFECE4]"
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
            <span className="absolute left-2.5 top-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-medium capitalize text-[#535353] shadow-xs">
              {specs.shape}
            </span>
            <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#1A1A1A] shadow-xs">
              <Star className="h-3 w-3 fill-[#A8724B] text-[#A8724B]" strokeWidth={1.5} />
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
              "absolute right-5 top-5 flex h-8 w-8 items-center justify-center rounded-full border transition-all duration-150 cursor-pointer",
              isWished
                ? "border-[#C98E63] bg-[#F5EFE9] text-[#A8724B]"
                : "border-black/8 bg-white/90 text-[#6B6B6B] hover:bg-white hover:text-[#1A1A1A]"
            )}
          >
            <Heart className={cn("h-3.5 w-3.5", isWished && "fill-[#A8724B] text-[#A8724B]")} strokeWidth={1.75} />
          </button>
        </div>

        <div className="px-4 pb-3 pt-3.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#78726A]">
            <span className="truncate font-medium uppercase tracking-[0.06em] text-[#A8724B]">
              {product.brand}
            </span>
            <span className="shrink-0 font-mono tabular-nums text-[#78726A]">
              {specs.lens_width_mm}·{specs.bridge_width_mm}·{specs.temple_length_mm}
            </span>
          </div>

          <Link to={`/products/${product.id}`}>
            <h3 className="mt-1 line-clamp-2 text-sm font-medium leading-snug text-[#1A1A1A] transition-colors duration-150 hover:text-[#A8724B]">
              {product.name}
            </h3>
          </Link>

          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="font-mono text-base font-semibold tabular-nums text-[#1A1A1A]">
              {formatINR(product.price)}
            </span>
            {product.mrp && product.mrp > product.price && (
              <span className="font-mono text-xs tabular-nums text-[#8C8C8C] line-through">
                {formatINR(product.mrp)}
              </span>
            )}
            <span className="ml-auto truncate text-[11px] capitalize text-[#6B6B6B]">
              {specs.color} · {specs.material.replace("_", " ")}
            </span>
          </div>

          {explanation && !compact && (
            <p className="mt-3 rounded-lg border-l-2 border-[#A8724B] bg-[#FAF8F6] px-3 py-2 text-xs leading-relaxed text-[#5C5750]">
              {explanation}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 border-t border-[#EFECE6] px-4 py-2.5">
        <Link
          to={`/try-on?productId=${product.id}`}
          className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1A1A1A] px-3 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#A8724B]"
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
            "flex h-8 items-center justify-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors duration-150 cursor-pointer",
            isCompared
              ? "border-[#1A1A1A] bg-[#F5F4F0] text-[#1A1A1A]"
              : "border-[#E6E1DA] bg-white text-[#6B6B6B] hover:border-[#1A1A1A]/30 hover:text-[#1A1A1A]"
          )}
        >
          <Scale className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      </div>
    </Card>
  );
}

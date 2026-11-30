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

  const isWished = wishlistIds.includes(product.id);
  const isCompared = compareIds.includes(product.id);
  const specs = product.specifications;

  return (
    <Card className="group flex flex-col justify-between overflow-hidden transition-[border-color] duration-150 hover:border-[#C9C1B6]">
      <div>
        <div className="p-3 pb-0">
          <Link
            to={`/products/${product.id}`}
            className="relative block aspect-[16/10] rounded-lg bg-[#F3EFE9]/75 p-5 transition-colors duration-150 group-hover:bg-[#F3EFE9]"
          >
            <img
              src={product.images.primary}
              alt={product.name}
              className="h-full w-full object-contain mix-blend-multiply"
              onError={(e) => {
                const target = e.currentTarget;
                if (product.images.tryon_asset && target.src !== product.images.tryon_asset) {
                  target.src = product.images.tryon_asset;
                }
              }}
            />
            <span className="absolute left-2.5 top-2.5 rounded-md border border-[#E6E1DA] bg-white/95 px-2 py-0.5 text-xs font-medium capitalize text-[#5C5750]">
              {specs.shape}
            </span>
            <span className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-md border border-[#E6E1DA] bg-white/95 px-2 py-0.5 font-mono text-xs tabular-nums text-[#1F1E1C]">
              <Star className="h-3.5 w-3.5 fill-[#C98E63] text-[#C98E63]" strokeWidth={1.5} />
              {product.rating.toFixed(1)}
            </span>
          </Link>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[#78726A]">
            <span className="truncate capitalize">
              {product.brand} · {specs.material.replace("_", " ")}
            </span>
            <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#78726A]">
              {specs.lens_width_mm}·{specs.bridge_width_mm}·{specs.temple_length_mm}
            </span>
          </div>

          <Link to={`/products/${product.id}`}>
            <h3 className="mt-1.5 line-clamp-2 text-sm font-medium leading-snug text-[#1F1E1C] transition-colors duration-150 hover:text-[#9E6A45]">
              {product.name}
            </h3>
          </Link>

          <div className="mt-3 flex items-baseline gap-2 border-t border-[#E6E1DA]/70 pt-3">
            <span className="font-mono text-base font-medium tabular-nums text-[#1F1E1C]">
              {formatINR(product.price)}
            </span>
            {product.mrp && product.mrp > product.price && (
              <span className="font-mono text-xs tabular-nums text-[#78726A] line-through">
                {formatINR(product.mrp)}
              </span>
            )}
            <span className="ml-auto text-xs capitalize text-[#5C5750]">
              {specs.color}
            </span>
          </div>

          {explanation && !compact && (
            <p className="mt-3 border-l-2 border-[#C98E63] bg-[#FAF8F6] px-3 py-2 text-xs leading-relaxed text-[#5C5750]">
              {explanation}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 border-t border-[#E6E1DA] px-4 py-3">
        <Link
          to={`/try-on?productId=${product.id}`}
          className="flex h-8 flex-1 items-center justify-center gap-2 rounded-md border border-[#E6E1DA] bg-[#F3EFE9]/70 px-3 text-xs font-medium text-[#1F1E1C] transition-colors duration-150 hover:border-[#1F1E1C] hover:bg-[#1F1E1C] hover:text-white"
        >
          <Camera className="h-4 w-4" strokeWidth={1.5} />
          Try On
        </Link>

        <button
          type="button"
          onClick={() => toggleCompare(product.id)}
          title="Compare frame"
          aria-label="Compare frame"
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-md border transition-colors duration-150 cursor-pointer",
            isCompared
              ? "border-[#1F1E1C] bg-[#1F1E1C] text-[#E4B492]"
              : "border-[#E6E1DA] bg-white text-[#78726A] hover:bg-[#F3EFE9] hover:text-[#1F1E1C]"
          )}
        >
          <Scale className="h-4 w-4" strokeWidth={1.5} />
        </button>

        <button
          type="button"
          onClick={() => {
            if (user) void toggleWishlist(product.id);
          }}
          title={user ? "Save to wishlist" : "Sign in to save"}
          aria-label={user ? "Save to wishlist" : "Sign in to save"}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-md border transition-colors duration-150 cursor-pointer",
            isWished
              ? "border-[#C98E63] bg-[#F3EFE9] text-[#9E6A45]"
              : "border-[#E6E1DA] bg-white text-[#78726A] hover:bg-[#F3EFE9] hover:text-[#1F1E1C]"
          )}
        >
          <Heart className={cn("h-4 w-4", isWished && "fill-[#E4B492] text-[#9E6A45]")} strokeWidth={1.5} />
        </button>
      </div>
    </Card>
  );
}

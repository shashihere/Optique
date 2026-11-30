import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Heart } from "lucide-react";
import { api } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import type { Product } from "@/types";
import { Button, Card } from "@/components/ui/primitives";
import { ProductCard } from "@/components/products/ProductCard";

export function Wishlist() {
  const { user, wishlistIds } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    if (!user) return;
    void api.getWishlist().then((res) => setProducts(res.products));
  }, [user, wishlistIds]);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <Card className="rounded-2xl p-8">
          <Heart className="mx-auto h-6 w-6 text-[#9E6A45]" strokeWidth={1.5} />
          <h1 className="mt-4 text-2xl font-medium text-[#1F1E1C]">Saved Frames</h1>
          <p className="mt-2 text-sm text-[#78726A]">Sign in to view your saved eyewear tray.</p>
          <div className="mt-6"><Link to="/auth"><Button>Sign in</Button></Link></div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-medium text-[#1F1E1C] sm:text-4xl">Your Wishlist</h1>
      {products.length === 0 ? (
        <Card className="mt-6 p-8 text-center text-sm text-[#78726A]">
          No saved frames yet. Explore the <Link to="/shop" className="font-medium text-[#9E6A45] underline">catalogue</Link>.
        </Card>
      ) : (
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Camera, Compass, ScanFace, ShieldCheck } from "lucide-react";
import { api } from "@/services/api";
import type { Product, SearchHit } from "@/types";
import { Button } from "@/components/ui/primitives";
import { ProductCard } from "@/components/products/ProductCard";

const FRAME_SHAPES = [
  { name: "Round", slug: "round", asset: "/frames/round-black.svg" },
  { name: "Rectangular", slug: "rectangular", asset: "/frames/rectangular-black.svg" },
  { name: "Square", slug: "square", asset: "/frames/square-tortoise.svg" },
  { name: "Aviator", slug: "aviator", asset: "/frames/aviator-gold.svg" },
  { name: "Cat-Eye", slug: "cat-eye", asset: "/frames/cateye-rose.svg" },
  { name: "Clubmaster", slug: "clubmaster", asset: "/frames/clubmaster-brown.svg" },
  { name: "Wayfarer", slug: "wayfarer", asset: "/frames/wayfarer-navy.svg" },
  { name: "Geometric", slug: "geometric", asset: "/frames/geometric-silver.svg" },
];

const COLLECTIONS = [
  {
    title: "Screen & Office",
    subtitle: "Blue-light frames",
    image: "/images/digi-eyewear.jpg",
    to: "/shop?category=computer_glasses",
  },
  {
    title: "Everyday Acetate",
    subtitle: "Lightweight daily fits",
    image: "/images/flexi-eyewear.jpg",
    to: "/shop?category=eyeglasses",
  },
  {
    title: "Signature Rounds",
    subtitle: "Balanced silhouettes",
    image: "/images/gripzy-eyewear.jpg",
    to: "/shop?shape=round",
  },
  {
    title: "Studio Minimal",
    subtitle: "Titanium & wire frames",
    image: "/images/stello-eyewear.jpg",
    to: "/shop?material=titanium",
  },
];

const SERVICE_PILLARS = [
  {
    icon: Compass,
    title: "Curated Frame Discovery",
    desc: "Filter and search silhouettes by bridge width, frame material, and colour with catalog-verified specifications.",
  },
  {
    icon: ShieldCheck,
    title: "Private Face Proportions",
    desc: "Landmark proportion ratios help narrow frame shapes with EXIF stripping, opt-in saving, and one-click deletion.",
  },
  {
    icon: ScanFace,
    title: "Two-Stage Virtual Try-On",
    desc: "Position transparent frame assets directly on canvas first, then generate a studio portrait preview when you opt in.",
  },
];

export function Home() {
  const [featured, setFeatured] = useState<Product[]>([]);
  const [recs, setRecs] = useState<SearchHit[]>([]);
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  useEffect(() => {
    void api.featuredProducts().then(setFeatured).catch(() => {});
    void api
      .recommendStylist({ query: "lightweight everyday frames", limit: 4 })
      .then((res) => setRecs(res.results))
      .catch(() => {});
  }, []);

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail("");
  };

  return (
    <div className="pb-16">
      {/* Split Optical Hero */}
      <section className="border-b border-[#E6E1DA] bg-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-16">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-xs font-medium text-[#78726A]">
              Optique · From conversation to curation
            </p>
            <h1 className="text-4xl font-medium leading-[1.06] tracking-[-0.03em] text-[#1F1E1C] sm:text-5xl lg:text-6xl">
              Find frames that feel like you.
            </h1>
            <p className="max-w-lg text-sm leading-relaxed text-[#5C5750] sm:text-base">
              Guided eyewear fitting combining catalog-grounded frame recommendations, facial
              proportion heuristics, and canvas virtual try-on.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link to="/stylist">
                <Button size="lg">
                  Discover Your Style <ArrowRight className="h-4 w-4 text-[#E4B492]" strokeWidth={1.5} />
                </Button>
              </Link>
              <Link to="/shop">
                <Button variant="outline" size="lg">
                  Browse Catalogue
                </Button>
              </Link>
            </div>
            <div className="flex items-center gap-6 pt-2 text-xs font-medium text-[#5C5750]">
              <Link to="/face-analysis" className="inline-flex items-center gap-2 transition-colors hover:text-[#1F1E1C]">
                <ScanFace className="h-4 w-4 text-[#9E6A45]" strokeWidth={1.5} /> Face Shape Scan
              </Link>
              <Link to="/try-on" className="inline-flex items-center gap-2 transition-colors hover:text-[#1F1E1C]">
                <Camera className="h-4 w-4 text-[#9E6A45]" strokeWidth={1.5} /> Virtual Try-On
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-[#E6E1DA] bg-[#F3EFE9]">
              <img
                src="/images/hero-eyewear.jpg"
                alt="Matte black and tortoise optical frames arranged on warm stone"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Hairline Service Strip */}
      <section className="border-b border-[#E6E1DA] bg-white">
        <div className="mx-auto grid max-w-7xl divide-y divide-[#E6E1DA] md:grid-cols-3 md:divide-x md:divide-y-0">
          {SERVICE_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="flex items-start gap-4 px-4 py-8 sm:px-6 lg:px-8">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E6E1DA] bg-[#F3EFE9] text-[#1F1E1C]">
                  <Icon className="h-4 w-4" strokeWidth={1.5} />
                </span>
                <div>
                  <h3 className="text-sm font-medium text-[#1F1E1C]">{item.title}</h3>
                  <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#78726A]">
                    {item.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Browse by Frame Shape */}
      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8">
        <div className="flex items-baseline justify-between">
          <h2 className="text-2xl font-medium text-[#1F1E1C] sm:text-3xl">Browse by Frame Shape</h2>
          <Link to="/shop" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C5750] transition-colors hover:text-[#1F1E1C]">
            View all <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {FRAME_SHAPES.map((shape) => (
            <Link
              key={shape.slug}
              to={`/shop?shape=${shape.slug}`}
              className="group rounded-xl border border-[#E6E1DA] bg-white p-4 text-center transition-[border-color,background-color] duration-150 hover:border-[#1F1E1C] hover:bg-[#F3EFE9]/45"
            >
              <img
                src={shape.asset}
                alt={shape.name}
                className="mx-auto h-10 w-full object-contain"
              />
              <p className="mt-3 text-xs font-medium text-[#1F1E1C]">{shape.name}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Collections Lookbook Grid */}
      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {COLLECTIONS.map((col) => (
            <Link
              key={col.title}
              to={col.to}
              className="group overflow-hidden rounded-xl border border-[#E6E1DA] bg-white transition-[border-color] duration-150 hover:border-[#C9C1B6]"
            >
              <div className="aspect-square overflow-hidden bg-[#F3EFE9]">
                <img
                  src={col.image}
                  alt={col.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="border-t border-[#E6E1DA] p-4">
                <p className="text-sm font-medium text-[#1F1E1C]">{col.title}</p>
                <p className="mt-0.5 text-xs text-[#78726A]">{col.subtitle}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Eyewear */}
      {featured.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8">
          <div className="flex items-baseline justify-between">
            <h2 className="text-2xl font-medium text-[#1F1E1C] sm:text-3xl">Featured Eyewear</h2>
            <Link to="/shop" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C5750] transition-colors hover:text-[#1F1E1C]">
              Shop collection <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
          </div>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {featured.slice(0, 4).map((prod) => (
              <ProductCard key={prod.id} product={prod} />
            ))}
          </div>
        </section>
      )}

      {/* Personalized Recommendations */}
      {recs.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8">
          <div className="flex items-baseline justify-between">
            <h2 className="text-2xl font-medium text-[#1F1E1C] sm:text-3xl">Personalized Recommendations</h2>
            <Link to="/recommendations" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C5750] transition-colors hover:text-[#1F1E1C]">
              Explore all picks <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
          </div>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {recs.slice(0, 4).map((hit) => (
              <ProductCard key={hit.product.id} product={hit.product} explanation={hit.explanation} />
            ))}
          </div>
        </section>
      )}

      {/* Macro Eyewear Subscribe Banner */}
      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl border border-[#E6E1DA] bg-[#1F1E1C]">
          <img
            src="/images/banner-eyewear.jpg"
            alt="Matte black eyeglasses with walnut temples"
            className="h-80 w-full object-cover opacity-80 sm:h-96"
          />
          <div className="absolute inset-0 bg-[#1F1E1C]/50" />

          <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            <h2 className="text-3xl font-medium text-white sm:text-4xl">Subscribe</h2>
            <p className="mt-2 max-w-md text-sm text-white/90">
              Receive eyewear dispatches, new frame releases, and optical fitting notes.
            </p>

            {subscribed ? (
              <p className="mt-6 rounded-lg bg-white px-4 py-2.5 text-xs font-medium text-[#1F1E1C]">
                Subscribed to Optique style dispatches
              </p>
            ) : (
              <form
                onSubmit={handleSubscribe}
                className="mt-6 flex w-full max-w-md overflow-hidden rounded-lg border border-white/20 bg-white"
              >
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="h-11 flex-1 bg-white px-4 text-xs text-[#1F1E1C] placeholder:text-[#78726A] focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-11 bg-[#E4B492] px-5 text-xs font-medium text-[#1F1E1C] transition-colors duration-150 hover:bg-[#D6A17C] cursor-pointer"
                >
                  Subscribe
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

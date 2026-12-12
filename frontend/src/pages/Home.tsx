import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Camera,
  Check,
  Compass,
  Lock,
  Ruler,
  ScanFace,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { api } from "@/services/api";
import { useCachedState } from "@/contexts/PageStateContext";
import type { Product, SearchHit } from "@/types";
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

type StudioTabKey = "stylist" | "proportions" | "tryon";

const STUDIO_TABS: { key: StudioTabKey; label: string }[] = [
  { key: "stylist", label: "AI Stylist" },
  { key: "proportions", label: "Face Proportions" },
  { key: "tryon", label: "Virtual Try-On" },
];

const STUDIO_PANELS: Record<
  StudioTabKey,
  {
    title: string;
    desc: string;
    cta: string;
    to: string;
    image: string;
    alt: string;
    fullBleed?: boolean;
  }[]
> = {
  stylist: [
    {
      title: "Conversational Frame Matching",
      desc: "Describe occasion, budget, frame weight, or colour in plain language and get grounded Lenskart catalog picks.",
      cta: "Open AI Stylist",
      to: "/stylist",
      image: "/images/conversational-matching.jpg",
      alt: "Optique AI Stylist conversation recommending rectangular eyeglasses next to tortoise frames",
      fullBleed: true,
    },
    {
      title: "Bridge & Lens Width Filtering",
      desc: "Filter live silhouettes by millimeter lens width, bridge size, frame material, and price range.",
      cta: "Browse Catalogue",
      to: "/shop",
      image: "/images/bridge-lens-filtering.jpg",
      alt: "Bridge Fit and Lens Type eyewear filter interface",
      fullBleed: true,
    },
    {
      title: "Everyday Acetate Essentials",
      desc: "Explore balanced acetate silhouettes tuned for all-day prescription comfort and clean temple proportions.",
      cta: "Shop Eyeglasses",
      to: "/shop?category=eyeglasses",
      image: "/images/flexi-eyewear.jpg",
      alt: "Everyday lightweight acetate eyewear",
    },
    {
      title: "Side-by-Side Spec Comparison",
      desc: "Stack shortlisted frames next to each other to compare bridge width, temple length, and pricing clearly.",
      cta: "Compare Frames",
      to: "/compare",
      image: "/images/digi-eyewear.jpg",
      alt: "Blue-light and desk eyeglasses collection",
    },
  ],
  proportions: [
    {
      title: "Proportion-Aware Shape Pairing",
      desc: "Analyze jaw-to-forehead and face length ratios to surface complementary round, square, or cat-eye frames.",
      cta: "Analyze Face Shape",
      to: "/face-analysis",
      image: "/images/gripzy-eyewear.jpg",
      alt: "Balanced round eyewear frames",
    },
    {
      title: "Round & Soft Silhouettes",
      desc: "Add definition to angular features or lean into heritage wire rims with balanced round silhouettes.",
      cta: "Explore Round",
      to: "/shop?shape=round",
      image: "/images/stello-eyewear.jpg",
      alt: "Round wire-rim optical frames",
    },
    {
      title: "Structured Rectangular Fit",
      desc: "Clean horizontal browlines and crisp temple geometry built for rounder and oval facial proportions.",
      cta: "Explore Rectangular",
      to: "/shop?shape=rectangular",
      image: "/images/flexi-eyewear.jpg",
      alt: "Rectangular optical frames",
    },
    {
      title: "EXIF-Stripped Portrait Privacy",
      desc: "Uploaded photos strip location metadata automatically and are saved only when you explicitly opt in.",
      cta: "Privacy Controls",
      to: "/face-analysis",
      image: "/images/banner-eyewear.jpg",
      alt: "Macro detail of matte eyeglasses temple",
    },
  ],
  tryon: [
    {
      title: "Two-Stage Interactive Canvas",
      desc: "Align frame width, tilt angle, and bridge height directly on your portrait before opting into studio render.",
      cta: "Launch Try-On",
      to: "/try-on",
      image: "/images/banner-eyewear.jpg",
      alt: "Studio preview of matte black glasses",
    },
    {
      title: "Blue-Light & Desk Frames",
      desc: "Preview anti-glare computer glasses calibrated for extended screen focus and low-glare clarity.",
      cta: "Shop Computer",
      to: "/shop?category=computer_glasses",
      image: "/images/digi-eyewear.jpg",
      alt: "Computer glasses for office and screen wear",
    },
    {
      title: "Titanium & Featherweight Wire",
      desc: "Ultra-thin temples and adjustable nose pads tested side-by-side against your facial bridge.",
      cta: "Shop Titanium",
      to: "/shop?material=titanium",
      image: "/images/stello-eyewear.jpg",
      alt: "Titanium featherweight eyeglasses",
    },
    {
      title: "Personalized Recommendations",
      desc: "Return to curated eyewear picks refined by your saved conversations, wishlist, and fit feedback.",
      cta: "View For You",
      to: "/recommendations",
      image: "/images/hero-eyewear.jpg",
      alt: "Curated eyeglasses recommendations",
    },
  ],
};

const NEED_CARDS = [
  {
    title: "Everyday Optical",
    desc: "Full-rim acetate and lightweight TR90 frames tailored for daily prescription comfort.",
    cta: "Explore Eyeglasses",
    to: "/shop?category=eyeglasses",
    note: "Verified lens, bridge, and temple dimensions on every frame so sizing stays predictable.",
    spec: "48–54 mm lens widths · Daily wear",
    dark: false,
  },
  {
    title: "Screen & Studio",
    desc: "Blue-light filtering silhouettes engineered for long desk hours and balanced temple pressure.",
    cta: "Explore Computer Glasses",
    to: "/shop?category=computer_glasses",
    note: "Lightweight bridge profiles reduce nose fatigue across full workdays without heavy hardware.",
    spec: "Featherweight TR90 & Acetate · Office",
    dark: false,
  },
  {
    title: "Sun & Statement",
    desc: "Classic aviators, sculpted cat-eyes, and bold wayfarers ready for bright outdoor wear.",
    cta: "Explore Sunglasses",
    to: "/shop?category=sunglasses",
    note: "Match tint and browline weight to your proportions with instant canvas placement before choosing.",
    spec: "UV400 & Polarized profiles · Outdoor",
    dark: true,
  },
];

const WORKFLOW_STEPS = [
  {
    number: "01",
    title: "Curated Frame Discovery",
    bullets: [
      "Search 120+ live Lenskart frames with millimeter bridge, lens, and temple specifications.",
      "Combine conversational natural language queries with strict shape, colour, and price filters.",
    ],
    image: "/images/hero-eyewear.jpg",
    alt: "Curated optical eyewear layout",
  },
  {
    number: "02",
    title: "Private Face Proportions",
    bullets: [
      "Compute facial proportion ratios using lightweight heuristics without optometric guesswork.",
      "Every portrait strips EXIF metadata automatically and supports one-click deletion.",
    ],
    image: "/images/gripzy-eyewear.jpg",
    alt: "Proportion-balanced round eyewear",
  },
  {
    number: "03",
    title: "Two-Stage Virtual Try-On",
    bullets: [
      "Position transparent frame overlays manually on canvas with live scale and tilt controls.",
      "Optionally generate a studio portrait render only when you explicitly trigger it.",
    ],
    image: "/images/banner-eyewear.jpg",
    alt: "Matte black eyewear detail for try-on",
  },
  {
    number: "04",
    title: "Side-by-Side Comparison",
    bullets: [
      "Pin shortlisted frames to compare bridge width, total frame width, material, and MRP.",
      "Keep favourites in your synced wishlist across AI Stylist and Shop sessions.",
    ],
    image: "/images/stello-eyewear.jpg",
    alt: "Side-by-side optical frame silhouettes",
  },
];

const TRUST_PILLARS = [
  {
    icon: ShieldCheck,
    title: "EXIF Metadata Stripped",
    desc: "Uploaded portraits strip embedded camera and location metadata before processing.",
  },
  {
    icon: Lock,
    title: "Opt-In Storage Only",
    desc: "No portrait is saved to your profile unless you explicitly opt in, with instant deletion.",
  },
  {
    icon: Ruler,
    title: "Catalog-Grounded Sizing",
    desc: "Every recommendation references verified lens width, bridge, and temple millimeter specs.",
  },
  {
    icon: SlidersHorizontal,
    title: "Honest Heuristic Scope",
    desc: "Face shape scoring guides frame silhouette styling rather than replacing a calibrated optician.",
  },
];

export function Home() {
  const navigate = useNavigate();
  const [featured, setFeatured] = useCachedState<Product[]>("home.featured", []);
  const [recs, setRecs] = useCachedState<SearchHit[]>("home.recs", []);
  const [activeTab, setActiveTab] = useCachedState<StudioTabKey>("home.tab", "stylist");
  const [activeStep, setActiveStep] = useCachedState("home.step", 0);
  const [quickQuery, setQuickQuery] = useCachedState("home.quickQuery", "");
  const [email, setEmail] = useCachedState("home.email", "");
  const [subscribed, setSubscribed] = useCachedState("home.subscribed", false);

  useEffect(() => {
    if (featured.length === 0) {
      void api.featuredProducts().then(setFeatured).catch(() => {});
    }
    if (recs.length === 0) {
      void api
        .recommendStylist({ query: "lightweight everyday frames", limit: 4 })
        .then((res) => setRecs(res.results))
        .catch(() => {});
    }
  }, []);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    navigate(q ? `/shop?q=${encodeURIComponent(q)}` : "/shop");
  };

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail("");
  };

  const activeCards = STUDIO_PANELS[activeTab];

  return (
    <div className="bg-white text-[#1A1A1A]">
      {/* 1. Full-Screen Editorial Banner + Coded Action Buttons */}
      <section className="w-full bg-[#F5F4F0]">
        <div className="relative w-full overflow-hidden bg-[#1A1A1A] aspect-[16/9] lg:aspect-auto lg:h-[calc(100svh-6.75rem)] lg:min-h-[500px] lg:max-h-[920px]">
          <img
            src="/images/optique-hero-banner.jpg"
            alt="From Conversation to curation — AI-powered eyewear recommendations that match your style"
            className="block h-full w-full select-none object-cover object-center"
          />

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent" />

          <Link
            to="/stylist"
            className="group absolute left-[4.4%] top-[75%] inline-flex items-center gap-2 rounded-full border border-white/75 bg-white/10 px-3.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-sm transition-all duration-200 hover:border-white hover:bg-white hover:text-[#1A1A1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:px-5 sm:py-2.5 sm:text-sm"
          >
            <span>Try AI Stylist</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 sm:h-4 sm:w-4"
              strokeWidth={1.75}
            />
          </Link>

          <Link
            to="/shop"
            className="group absolute bottom-[5%] right-[3.4%] inline-flex items-center gap-2 border-b border-white/80 pb-1 text-xs font-medium text-white transition-all duration-200 hover:border-white hover:text-[#E5ED49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:text-sm"
          >
            <span>Shop the Collection</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 sm:h-4 sm:w-4"
              strokeWidth={1.75}
            />
          </Link>
        </div>

        <div className="mx-auto flex max-w-5xl flex-col items-center px-4 py-10 text-center sm:px-8 sm:py-12">
            <p className="text-xs font-medium text-[#A8724B] sm:text-sm">
              Optique · From conversation to{" "}
              <span className="font-cursive text-[1.25em]">curation</span>
            </p>
            <h1 className="mt-2.5 text-3xl font-normal leading-[1.1] tracking-[-0.03em] text-[#1A1A1A] sm:text-5xl lg:text-6xl">
              Find frames that{" "}
              <span className="font-cursive px-1 text-[1.14em] text-[#A8724B]">feel like you.</span>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#474747] sm:text-lg">
              Guided eyewear fitting combining catalog-grounded frame recommendations, facial
              proportion heuristics, and canvas virtual try-on.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/stylist"
                className="inline-flex h-12 items-center gap-2 rounded-[11px] bg-[linear-gradient(to_right,#a66d46,#c98e63)] px-6 text-sm font-medium text-white transition-all hover:bg-[linear-gradient(to_right,#b57b52,#d6a17c)]"
              >
                Discover Your Style
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </Link>
              <Link
                to="/shop"
                className="inline-flex h-12 items-center rounded-[11px] border border-[#D5D5D5] bg-white px-6 text-sm font-medium text-[#1A1A1A] transition-colors hover:bg-[#F1F1F1]"
              >
                Browse Catalogue
              </Link>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-[#535353]">
              <Link to="/face-analysis" className="inline-flex items-center gap-1.5 hover:text-[#1A1A1A]">
                <ScanFace className="h-4 w-4 text-[#A8724B]" strokeWidth={1.75} /> Face Shape Scan
              </Link>
              <Link to="/try-on" className="inline-flex items-center gap-1.5 hover:text-[#1A1A1A]">
                <Camera className="h-4 w-4 text-[#A8724B]" strokeWidth={1.75} /> Virtual Try-On
              </Link>
            </div>
          </div>
      </section>

      {/* 2. Frame Silhouette Showcase Panel */}
      <section className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="flex flex-col-reverse gap-6 overflow-hidden rounded-[10px] bg-[#F5F4F0] p-3 lg:flex-row lg:items-stretch">
          <div className="flex flex-col justify-between gap-4 p-3 lg:w-[320px] lg:shrink-0">
            <div>
              <h2 className="text-2xl font-normal leading-[1.3] text-[#1A1A1A]">
                Browse by{" "}
                <span className="font-cursive text-[1.18em] text-[#A8724B]">Frame Shape</span>{" "}
                across <strong className="font-medium">live Lenskart silhouettes</strong>
              </h2>
            </div>
            <Link
              to="/shop"
              className="inline-flex h-12 w-fit items-center justify-center rounded-[10px] px-5 text-sm font-medium text-[#1A1A1A] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.15)] transition-colors hover:bg-black/5"
            >
              View all frames
            </Link>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
            {FRAME_SHAPES.map((shape) => (
              <Link
                key={shape.slug}
                to={`/shop?shape=${shape.slug}`}
                className="group flex flex-col items-center justify-center rounded-[6px] bg-white p-4 transition-colors hover:bg-[#FFFFFF]/90 hover:shadow-[inset_0_0_0_1px_rgba(181,123,82,0.45)]"
              >
                <img
                  src={shape.asset}
                  alt={shape.name}
                  className="h-10 w-full max-w-[100px] object-contain transition-transform duration-200 group-hover:scale-105"
                />
                <span className="mt-2.5 text-xs font-medium text-[#1A1A1A]">{shape.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Tabbed AI Optical Studio Solution */}
      <section className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-lg font-medium text-[#A8724B] sm:text-xl">Optique AI Studio</p>
          <h2 className="mt-1 text-3xl font-normal leading-[1.1] tracking-[-0.02em] text-[#1A1A1A] sm:text-[42px]">
            Everything you need for{" "}
            <span className="font-cursive text-[1.14em] text-[#A8724B]">the right fit</span>
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-[#6B6B6B] sm:text-xl">
            Curate frames by silhouette, proportion ratio, and live canvas preview — all grounded in
            real frame specs.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Optical studio modes"
          className="mx-auto mt-10 flex max-w-[600px] rounded-[10px] bg-[#F2F2F2] p-0.5"
        >
          {STUDIO_TABS.map((tab) => {
            const selected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.key)}
                className={`min-h-[40px] flex-1 rounded-[9px] px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm cursor-pointer ${
                  selected
                    ? "border border-[#D6D6D6] bg-white text-[#1A1A1A]"
                    : "border border-transparent text-[#6B6B6B] hover:text-[#1A1A1A]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mt-12 space-y-6">
          {[activeCards.slice(0, 2), activeCards.slice(2, 4)].map((row, rowIdx) => (
            <div
              key={rowIdx}
              className={`grid gap-6 ${
                row.every((c) => c.fullBleed)
                  ? "lg:grid-cols-2"
                  : rowIdx === 0
                    ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]"
                    : "lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]"
              }`}
            >
              {row.map((card) =>
                card.fullBleed ? (
                  <div
                    key={card.title}
                    className="group relative flex min-h-[360px] flex-col justify-end overflow-hidden rounded-[10px] bg-[#1A1A1A] lg:min-h-[410px]"
                  >
                    <img
                      src={card.image}
                      alt={card.alt}
                      className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.02]"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,rgba(0,0,0,0.9)_0%,rgba(0,0,0,0.52)_40%,transparent_70%)]" />
                    <div className="relative z-10 flex flex-wrap items-end justify-between gap-4 p-6 sm:p-7">
                      <div className="max-w-[340px] space-y-2">
                        <h3 className="text-xl font-medium text-white sm:text-[22px]">{card.title}</h3>
                        <p className="text-sm leading-relaxed text-white/85">{card.desc}</p>
                      </div>
                      <Link
                        to={card.to}
                        className="inline-flex h-11 shrink-0 items-center justify-center rounded-[10px] border border-white/60 bg-white/15 px-5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:border-white hover:bg-white hover:text-[#1A1A1A]"
                      >
                        {card.cta}
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div
                    key={card.title}
                    className="flex flex-col overflow-hidden rounded-[10px] bg-[#F5F4F0]"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden lg:h-[290px] lg:aspect-auto">
                      <img src={card.image} alt={card.alt} className="h-full w-full object-cover" />
                    </div>
                    <div className="flex flex-1 flex-wrap items-end justify-between gap-6 p-6 sm:p-8">
                      <div className="max-w-md space-y-3">
                        <h3 className="text-xl font-medium text-[#1A1A1A]">{card.title}</h3>
                        <p className="text-sm leading-relaxed text-[#6B6B6B]">{card.desc}</p>
                      </div>
                      <Link
                        to={card.to}
                        className="inline-flex h-12 shrink-0 items-center justify-center rounded-[10px] px-5 text-sm font-medium text-[#1A1A1A] shadow-[inset_0_0_0_1px_#D1D0CD] transition-colors hover:bg-black/5"
                      >
                        {card.cta}
                      </Link>
                    </div>
                  </div>
                )
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 4. Quick Frame Profile Prompt */}
      <section className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <div className="grid items-center gap-8 overflow-hidden rounded-[10px] bg-[#F5F4F0] p-6 sm:p-8 lg:grid-cols-12 lg:px-12">
          <div className="lg:col-span-6">
            <h2 className="text-2xl font-medium leading-[1.15] tracking-[-0.015em] text-[#1A1A1A] sm:text-[35px]">
              Search silhouettes, materials, and sizing in seconds
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[#707070] sm:text-lg">
              Jump directly to live Lenskart eyeglasses, sunglasses, or blue-light frames matching
              your brief.
            </p>
            <form onSubmit={handleQuickSearch} className="mt-6 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="e.g. matte black titanium round"
                aria-label="Search eyewear frames"
                className="h-12 flex-1 rounded-[10px] border border-[#D6D6D6] bg-white px-4 text-sm font-medium text-[#1A1A1A] placeholder:text-[#8C8C8C] focus:border-[#B57B52] focus:outline-none focus:ring-2 focus:ring-[#B57B52]/20"
              />
              <button
                type="submit"
                className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-[10px] bg-[#1A1A1A] px-5 text-sm font-medium text-white transition-colors hover:bg-[#474747] cursor-pointer"
              >
                <span>Find Frames</span>
                <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#1A1A1A]">
                  Live
                </span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-[10px] bg-white">
              <img
                src="/images/banner-eyewear.jpg"
                alt="Matte black eyeglasses with walnut temples"
                className="aspect-[16/10] w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 5. Live Featured & Personalized Eyewear */}
      {featured.length > 0 && (
        <section className="mx-auto max-w-[1280px] px-4 pt-14 sm:px-6 lg:px-8">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#A8724B]">Live Catalogue</p>
              <h2 className="mt-1 text-2xl font-medium text-[#1A1A1A] sm:text-3xl">
                Featured Eyewear
              </h2>
            </div>
            <Link
              to="/shop"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#474747] transition-colors hover:text-[#1A1A1A]"
            >
              Shop collection <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Link>
          </div>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {featured.slice(0, 4).map((prod) => (
              <ProductCard key={prod.id} product={prod} />
            ))}
          </div>
        </section>
      )}

      {recs.length > 0 && (
        <section className="mx-auto max-w-[1280px] px-4 pt-14 sm:px-6 lg:px-8">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#A8724B]">AI Stylist Picks</p>
              <h2 className="mt-1 text-2xl font-medium text-[#1A1A1A] sm:text-3xl">
                Personalized Recommendations
              </h2>
            </div>
            <Link
              to="/recommendations"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#474747] transition-colors hover:text-[#1A1A1A]"
            >
              Explore all picks <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Link>
          </div>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {recs.slice(0, 4).map((hit) => (
              <ProductCard key={hit.product.id} product={hit.product} explanation={hit.explanation} />
            ))}
          </div>
        </section>
      )}

      {/* 6. Solutions by Optical Need */}
      <section className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-lg font-medium text-[#A8724B] sm:text-xl">Curated by Need</p>
          <h2 className="mt-1 text-3xl font-normal leading-[1.1] tracking-[-0.02em] text-[#1A1A1A] sm:text-[42px]">
            Built for how you{" "}
            <span className="font-cursive text-[1.14em] text-[#A8724B]">wear your frames</span>
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-[#6B6B6B] sm:text-xl">
            From daily prescription opticals to blue-light studio lenses and polarized sunwear.
          </p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {NEED_CARDS.map((card) => (
            <div
              key={card.title}
              className="flex flex-col overflow-hidden rounded-[10px] border border-black/15"
            >
              <div
                className={`flex flex-1 flex-col justify-between p-6 ${
                  card.dark ? "bg-[#1A1A1A] text-white" : "bg-[#F5F4F0] text-[#1A1A1A]"
                }`}
              >
                <div className="space-y-3 pb-6">
                  <h3 className="text-xl font-medium">{card.title}</h3>
                  <p
                    className={`text-sm leading-relaxed ${
                      card.dark ? "text-white/80" : "text-[#6B6B6B]"
                    }`}
                  >
                    {card.desc}
                  </p>
                </div>
                <Link
                  to={card.to}
                  className={
                    card.dark
                      ? "inline-flex h-12 w-fit items-center rounded-[10px] bg-[linear-gradient(to_right,#e5ed49,#fdffd5)] px-5 text-sm font-medium text-black transition-all hover:bg-[linear-gradient(to_right,#edf280,#feffea)]"
                      : "inline-flex h-12 w-fit items-center rounded-[10px] bg-[linear-gradient(to_right,#a66d46,#c98e63)] px-5 text-sm font-medium text-white transition-all hover:bg-[linear-gradient(to_right,#b57b52,#d6a17c)]"
                  }
                >
                  {card.cta}
                </Link>
              </div>
              <div className="flex flex-col justify-between gap-4 bg-white p-6">
                <p className="text-sm leading-relaxed text-[#6B6B6B]">{card.note}</p>
                <p className="text-xs font-semibold text-[#1A1A1A]">{card.spec}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 7. 4-Step Optical Fitting Accordion */}
      <section className="mx-auto max-w-[1280px] px-4 pb-20 sm:px-6 lg:px-8 lg:pb-28">
        <div className="max-w-3xl">
          <p className="text-lg font-medium text-[#A8724B] sm:text-xl">How Optique Works</p>
          <h2 className="mt-1 text-3xl font-normal leading-[1.1] tracking-[-0.02em] text-[#1A1A1A] sm:text-[42px]">
            From first prompt to{" "}
            <span className="font-cursive text-[1.14em] text-[#A8724B]">confident fit</span>{" "}
            in four clear steps
          </h2>
        </div>

        <div className="mt-12 grid items-start gap-8 lg:grid-cols-2">
          <div className="space-y-4">
            {WORKFLOW_STEPS.map((step, idx) => {
              const selected = activeStep === idx;
              return (
                <div
                  key={step.number}
                  className={`relative rounded-[10px] transition-colors ${
                    selected ? "bg-[#F5F4F0]/60" : ""
                  }`}
                >
                  <span
                    className={`absolute bottom-0 left-0 top-0 w-[2px] bg-[#B57B52] transition-opacity ${
                      selected ? "opacity-100" : "opacity-0"
                    }`}
                  />
                  <button
                    type="button"
                    aria-expanded={selected}
                    onClick={() => setActiveStep(idx)}
                    className={`flex w-full items-start gap-3 rounded-[10px] py-3.5 pl-7 pr-4 text-left text-lg font-medium transition-colors cursor-pointer sm:text-xl ${
                      selected ? "text-[#1A1A1A]" : "text-[#6B6B6B] hover:bg-black/5 hover:text-[#1A1A1A]"
                    }`}
                  >
                    <span className={selected ? "text-[#A8724B]" : "text-[#8A8A8A]"}>
                      {step.number}
                    </span>
                    <span>{step.title}</span>
                  </button>
                  {selected && (
                    <ul className="space-y-2 pb-4 pl-12 pr-4 text-sm leading-relaxed text-[#6B6B6B]">
                      {step.bullets.map((bullet) => (
                        <li key={bullet} className="flex items-start gap-2">
                          <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-[#A8724B]" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>

          <div className="aspect-square overflow-hidden rounded-[10px] bg-[#F5F4F0]">
            <img
              src={WORKFLOW_STEPS[activeStep].image}
              alt={WORKFLOW_STEPS[activeStep].alt}
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* 8. Dark Optical Privacy & Transparency Section */}
      <section className="bg-black px-4 py-20 text-white sm:px-6 lg:px-8 lg:py-28">
        <div className="mx-auto max-w-[1280px]">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="text-lg font-medium text-[#D6A17C] sm:text-xl">
                Privacy & Transparency
              </p>
              <h2 className="mt-1 text-3xl font-normal leading-[1.1] tracking-[-0.02em] sm:text-[42px]">
                Optical fitting that respects your data and explains every match
              </h2>
              <p className="mt-4 text-base leading-relaxed text-white/80 sm:text-xl">
                Built around verifiable catalog specs, transparent facial heuristics, and strict
                portrait privacy.
              </p>
            </div>
            <Link
              to="/face-analysis"
              className="inline-flex h-12 w-fit shrink-0 items-center justify-center rounded-[10px] bg-[linear-gradient(to_right,#e5ed49,#fdffd5)] px-5 text-sm font-medium text-black transition-all hover:bg-[linear-gradient(to_right,#edf280,#feffea)]"
            >
              Try Face Analysis
            </Link>
          </div>

          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex min-h-[260px] flex-col justify-between rounded-[10px] bg-white/12 p-6"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-[10px] bg-white/10 text-[#E5ED49]">
                    <Icon className="h-5 w-5" strokeWidth={1.75} />
                  </span>
                  <div className="mt-10 space-y-2.5">
                    <h3 className="text-lg font-normal text-white">{item.title}</h3>
                    <p className="text-sm leading-relaxed text-white/80">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 9. Gradient Final CTA + Dispatches Subscribe */}
      <section className="px-0 pt-12 pb-16 sm:px-4">
        <div className="mx-auto flex min-h-[520px] max-w-[1512px] flex-col items-center justify-center overflow-hidden bg-[linear-gradient(180deg,#1A1410_0%,#2E2118_18%,#5C3F2B_44%,#8F6243_68%,#C99974_88%,#F2E4D7_100%)] px-4 py-16 text-center text-white sm:rounded-[10px] sm:px-8">
          <Compass className="mb-4 h-7 w-7 text-[#E5ED49]" strokeWidth={1.5} />
          <h2 className="max-w-3xl text-3xl font-normal leading-[1.1] tracking-[-0.02em] sm:text-[50px]">
            Start fitting frames built for{" "}
            <span className="font-cursive text-[1.14em] text-[#E5ED49]">your proportions</span>
          </h2>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-white/85 sm:text-xl">
            Ask the AI Stylist for tailored matches or receive dispatches when new silhouettes join
            the catalogue.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/stylist"
              className="inline-flex h-12 items-center gap-2 rounded-[10px] bg-[linear-gradient(to_right,#e5ed49,#fdffd5)] px-5 text-sm font-medium text-black transition-all hover:bg-[linear-gradient(to_right,#edf280,#feffea)]"
            >
              Launch AI Stylist
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </Link>
            <Link
              to="/shop"
              className="inline-flex h-12 items-center rounded-[10px] bg-white/15 px-5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/25"
            >
              Browse Catalogue
            </Link>
          </div>

          <div className="mt-8 w-full max-w-md">
            {subscribed ? (
              <p className="rounded-[10px] bg-white px-4 py-3 text-xs font-medium text-[#1A1A1A]">
                Subscribed to Optique style dispatches
              </p>
            ) : (
              <form
                onSubmit={handleSubscribe}
                className="flex overflow-hidden rounded-[10px] bg-white p-1 shadow-lg"
              >
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="h-10 flex-1 bg-transparent px-3 text-xs text-[#1A1A1A] placeholder:text-[#707070] focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-10 rounded-[8px] bg-[#1A1A1A] px-4 text-xs font-medium text-white transition-colors hover:bg-[#333333] cursor-pointer"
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

export default Home;

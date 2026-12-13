import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Camera, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { api } from "@/services/api";
import { useCachedState } from "@/contexts/PageStateContext";
import type { Product, SearchHit } from "@/types";
import { Button, Card, Select } from "@/components/ui/primitives";
import { ProductCard } from "@/components/products/ProductCard";

const SHAPES = ["round", "rectangular", "square", "aviator", "cat-eye", "clubmaster", "wayfarer", "geometric"];
const MATERIALS = ["acetate", "titanium", "tr90", "metal", "stainless_steel"];
const COLORS = ["black", "tortoise", "brown", "gold", "silver", "rose", "navy", "green", "transparent"];

export function Shop() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useCachedState("shop.query", searchParams.get("q") || "");
  const [category, setCategory] = useCachedState("shop.category", searchParams.get("category") || "");
  const [shape, setShape] = useCachedState("shop.shape", searchParams.get("shape") || "");
  const [material, setMaterial] = useCachedState("shop.material", searchParams.get("material") || "");
  const [color, setColor] = useCachedState("shop.color", searchParams.get("color") || "");
  const [priceMax, setPriceMax] = useCachedState("shop.priceMax", searchParams.get("price_max") || "");
  const [sort, setSort] = useCachedState("shop.sort", searchParams.get("sort") || "featured");
  const [filtersOpen, setFiltersOpen] = useCachedState("shop.filtersOpen", false);

  const [products, setProducts] = useCachedState<Product[]>("shop.products", []);
  const [searchHits, setSearchHits] = useCachedState<SearchHit[] | null>("shop.searchHits", null);
  const [total, setTotal] = useCachedState("shop.total", 0);
  const [loading, setLoading] = useState(false);
  const [modeLabel, setModeLabel] = useCachedState<string | null>("shop.modeLabel", null);

  const urlKey = searchParams.toString();
  const initialSigRef = useRef(`${category}|${shape}|${material}|${color}|${priceMax}|${sort}`);

  useEffect(() => {
    if (!urlKey) return;
    const uq = searchParams.get("q") || "";
    const ucat = searchParams.get("category") || "";
    const ushape = searchParams.get("shape") || "";
    const umat = searchParams.get("material") || "";
    const ucol = searchParams.get("color") || "";
    const umax = searchParams.get("price_max") || "";
    const usort = searchParams.get("sort") || "featured";
    if (
      uq !== query ||
      ucat !== category ||
      ushape !== shape ||
      umat !== material ||
      ucol !== color ||
      umax !== priceMax ||
      usort !== sort
    ) {
      setQuery(uq);
      setCategory(ucat);
      setShape(ushape);
      setMaterial(umat);
      setColor(ucol);
      setPriceMax(umax);
      setSort(usort);
      initialSigRef.current = "__force_reload__";
    }
  }, [urlKey]);

  const loadCatalogue = async (overrideQuery?: string) => {
    const activeQuery = overrideQuery !== undefined ? overrideQuery : query;
    setLoading(true);
    setSearchHits(null);
    setModeLabel(null);
    try {
      const res = await api.listProducts({
        q: activeQuery || undefined,
        category: category || undefined,
        shape: shape || undefined,
        material: material || undefined,
        color: color || undefined,
        price_max: priceMax ? Number(priceMax) : undefined,
        sort,
        page_size: 36,
      });
      setProducts(res.items);
      setTotal(res.total);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const sig = `${category}|${shape}|${material}|${color}|${priceMax}|${sort}`;
    if (sig === initialSigRef.current && (products.length > 0 || searchHits !== null)) {
      return;
    }
    initialSigRef.current = sig;
    void loadCatalogue();
  }, [category, shape, material, color, priceMax, sort]);

  const handleSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      await loadCatalogue("");
      return;
    }
    setLoading(true);
    try {
      setSearchParams({ q: query });
      const res = await api.searchProducts(query, {
        category: category || undefined,
        shape: shape || undefined,
        color: color || undefined,
        price_max: priceMax ? Number(priceMax) : undefined,
      });
      setSearchHits(res.results);
      setModeLabel(`Hybrid RAG search (${res.results.length} matches)`);
    } finally {
      setLoading(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
      const res = await api.imageSearch(file);
      setSearchHits(res.results);
      setModeLabel(`Visual similarity matches for "${file.name}"`);
    } finally {
      setLoading(false);
    }
  };

  const hasActiveFilters = Boolean(
    query || category || shape || material || color || priceMax || sort !== "featured" || searchHits
  );

  const handleResetAll = () => {
    setQuery("");
    setCategory("");
    setShape("");
    setMaterial("");
    setColor("");
    setPriceMax("");
    setSort("featured");
    setSearchParams({});
    void loadCatalogue("");
  };

  const activeFilterCount = [category, shape, material, color, priceMax].filter(Boolean).length;

  const pillSelectClass =
    "h-9 rounded-full border-[#E6E1DA] bg-white px-4 text-xs text-[#1A1A1A] hover:border-[#C9C1B6]";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Row 1: Editorial Heading + Minimalist Pill Search Bar */}
      <div className="flex flex-col gap-5 pb-6 md:flex-row md:items-center md:justify-between">
        <h1 className="text-3xl font-medium tracking-tight text-[#1A1A1A] sm:text-4xl">
          Explore Eyewear{" "}
          <span className="font-cursive text-[1.14em] font-normal text-[#A8724B]">
            milled to fit
          </span>
        </h1>

        <form
          onSubmit={handleSemanticSearch}
          className="flex h-11 w-full items-center gap-2 rounded-xl border border-[#E6E1DA] bg-[#FAF8F6] px-3.5 transition-colors focus-within:border-[#1A1A1A] focus-within:bg-white md:w-[400px]"
        >
          <button
            type="submit"
            aria-label="Hybrid Search"
            className="shrink-0 text-[#78726A] transition-colors hover:text-[#1A1A1A] cursor-pointer"
          >
            <Search className="h-4 w-4" strokeWidth={1.5} />
          </button>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search frames, material, or price..."
            className="min-w-0 flex-1 bg-transparent text-sm text-[#1A1A1A] placeholder:text-[#78726A] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search query"
              onClick={() => {
                setQuery("");
                if (searchHits) void loadCatalogue("");
              }}
              className="rounded-full p-1 text-[#78726A] hover:text-[#1A1A1A] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          )}
          <span className="h-4 w-px bg-[#E6E1DA]" aria-hidden="true" />
          <label
            title="Visual Search by photo"
            aria-label="Visual Search"
            className="flex shrink-0 cursor-pointer items-center justify-center p-1 text-[#535353] transition-colors hover:text-[#A8724B]"
          >
            <Camera className="h-4 w-4" strokeWidth={1.5} />
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleImageUpload}
            />
          </label>
        </form>
      </div>

      {/* Row 2: Hairline Underline Shape Navigation */}
      <div className="flex items-center gap-6 overflow-x-auto border-y border-[#E6E1DA]">
        <button
          type="button"
          onClick={() => setShape("")}
          className={`shrink-0 border-b-2 py-3.5 text-sm transition-colors cursor-pointer ${
            !shape
              ? "border-[#1A1A1A] font-medium text-[#1A1A1A]"
              : "border-transparent text-[#6B6B6B] hover:text-[#1A1A1A]"
          }`}
        >
          All
        </button>
        {SHAPES.map((s) => (
          <button
            key={s}
            type="button"
            aria-label={`Filter shape ${s}`}
            aria-pressed={shape === s}
            onClick={() => setShape(shape === s ? "" : s)}
            className={`shrink-0 border-b-2 py-3.5 text-sm capitalize transition-colors cursor-pointer ${
              shape === s
                ? "border-[#1A1A1A] font-medium text-[#1A1A1A]"
                : "border-transparent text-[#6B6B6B] hover:text-[#1A1A1A]"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Row 3: Minimal Filters Toggle, Live Count & Right Sort Control */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E1DA] py-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#1A1A1A] transition-colors hover:text-[#A8724B] cursor-pointer"
          >
            <SlidersHorizontal className="h-4 w-4" strokeWidth={1.5} />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#A8724B] px-1 font-mono text-[10px] text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          <span className="hidden h-4 w-px bg-[#E6E1DA] sm:inline-block" aria-hidden="true" />
          <span className="text-xs text-[#78726A]">
            {modeLabel || `Showing ${products.length} of ${total} frames`}
          </span>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#A8724B] hover:underline cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" strokeWidth={1.5} /> Reset
            </button>
          )}
        </div>

        <Select
          aria-label="Sort"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="h-8 border-transparent bg-transparent px-2 text-xs text-[#535353] hover:border-transparent focus-visible:border-transparent"
        >
          <option value="featured">Sort: Featured</option>
          <option value="price_asc">Sort: Price Low to High</option>
          <option value="price_desc">Sort: Price High to Low</option>
          <option value="rating">Sort: Top Rated</option>
        </Select>
      </div>

      {/* Expandable Filter Tray */}
      {filtersOpen && (
        <div className="border-b border-[#E6E1DA] bg-[#FAF8F6] px-4 py-4">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { label: "Under ₹2,000", apply: () => setPriceMax(priceMax === "2000" ? "" : "2000"), active: priceMax === "2000" },
              { label: "Titanium", apply: () => setMaterial(material === "titanium" ? "" : "titanium"), active: material === "titanium" },
              { label: "Polarized Sun", apply: () => setCategory(category === "sunglasses" ? "" : "sunglasses"), active: category === "sunglasses" },
              { label: "Blue-Light Desk", apply: () => setCategory(category === "computer_glasses" ? "" : "computer_glasses"), active: category === "computer_glasses" },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={chip.apply}
                className={`h-8 rounded-full border px-3.5 text-xs font-medium transition-colors cursor-pointer ${
                  chip.active
                    ? "border-[#1A1A1A] bg-[#1A1A1A] text-white"
                    : "border-[#E6E1DA] bg-white text-[#474747] hover:border-[#A8724B] hover:text-[#1A1A1A]"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Select
              aria-label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={pillSelectClass}
            >
              <option value="">All Categories</option>
              <option value="eyeglasses">Eyeglasses</option>
              <option value="sunglasses">Sunglasses</option>
              <option value="computer_glasses">Computer Glasses</option>
              <option value="reading_glasses">Reading Glasses</option>
            </Select>

            <Select
              aria-label="Shape"
              value={shape}
              onChange={(e) => setShape(e.target.value)}
              className={`${pillSelectClass} capitalize`}
            >
              <option value="">All Shapes</option>
              {SHAPES.map((s) => (
                <option key={s} value={s} className="capitalize">
                  {s}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Material"
              value={material}
              onChange={(e) => setMaterial(e.target.value)}
              className={`${pillSelectClass} capitalize`}
            >
              <option value="">All Materials</option>
              {MATERIALS.map((m) => (
                <option key={m} value={m} className="capitalize">
                  {m.replace("_", " ")}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className={`${pillSelectClass} capitalize`}
            >
              <option value="">All Colors</option>
              {COLORS.map((c) => (
                <option key={c} value={c} className="capitalize">
                  {c}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Max Price"
              value={priceMax}
              onChange={(e) => setPriceMax(e.target.value)}
              className={pillSelectClass}
            >
              <option value="">Any Price</option>
              <option value="1500">Under ₹1,500</option>
              <option value="2000">Under ₹2,000</option>
              <option value="3000">Under ₹3,000</option>
              <option value="4500">Under ₹4,500</option>
            </Select>
          </div>
        </div>
      )}

      {loading ? (
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-72 rounded-xl border border-[#E6E1DA] bg-[#F3EFE9]/60" />
          ))}
        </div>
      ) : searchHits ? (
        searchHits.length === 0 ? (
          <Card className="mt-8 p-8 text-center">
            <p className="text-sm font-medium text-[#1F1E1C]">No matching frames found for that query</p>
            <Button variant="outline" size="sm" onClick={handleResetAll} className="mt-4">
              Reset Filters
            </Button>
          </Card>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {searchHits.map((hit) => (
              <ProductCard key={hit.product.id} product={hit.product} explanation={hit.explanation} />
            ))}
          </div>
        )
      ) : products.length === 0 ? (
        <Card className="mt-8 p-8 text-center">
          <p className="text-sm font-medium text-[#1F1E1C]">No frames match the selected filters</p>
          <Button variant="outline" size="sm" onClick={handleResetAll} className="mt-4">
            Clear All Filters
          </Button>
        </Card>
      ) : (
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((prod) => (
            <ProductCard key={prod.id} product={prod} />
          ))}
        </div>
      )}
    </div>
  );
}

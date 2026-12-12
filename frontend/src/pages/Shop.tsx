import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Image as ImageIcon, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { api } from "@/services/api";
import { useCachedState } from "@/contexts/PageStateContext";
import type { Product, SearchHit } from "@/types";
import { Button, Card, Input, Select } from "@/components/ui/primitives";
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-medium text-[#1F1E1C] sm:text-4xl">Explore Eyewear</h1>
          <p className="mt-1 text-xs text-[#78726A]">
            Search by fit description, upload a frame photo, or filter optical specifications.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#E6E1DA] bg-white px-4 text-xs font-medium text-[#1F1E1C] transition-colors duration-150 hover:bg-[#F3EFE9]">
            <ImageIcon className="h-4 w-4 text-[#9E6A45]" strokeWidth={1.5} />
            Visual Search
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleImageUpload}
            />
          </label>
        </div>
      </div>

      {/* Search & Filters Tray */}
      <Card className="mt-6 rounded-2xl p-4 sm:p-5">
        <form onSubmit={handleSemanticSearch} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78726A]" strokeWidth={1.5} />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Search by shape, material, or price (e.g. lightweight black rectangular under ₹2000)'
              className="bg-[#FAF8F6] pl-9 pr-9 focus:bg-white"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search query"
                onClick={() => {
                  setQuery("");
                  if (searchHits) void loadCatalogue("");
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#78726A] hover:text-[#1F1E1C] cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            )}
          </div>
          <Button type="submit" size="md" className="shrink-0">
            <Search className="h-4 w-4 text-[#E4B492]" strokeWidth={1.5} /> Hybrid Search
          </Button>
          {hasActiveFilters && (
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={handleResetAll}
              className="shrink-0"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={1.5} /> Reset
            </Button>
          )}
        </form>

        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#E6E1DA] pt-4 sm:grid-cols-3 lg:grid-cols-6">
          <Select
            label="Category"
            aria-label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All Categories</option>
            <option value="eyeglasses">Eyeglasses</option>
            <option value="sunglasses">Sunglasses</option>
            <option value="computer_glasses">Computer Glasses</option>
            <option value="reading_glasses">Reading Glasses</option>
          </Select>

          <Select
            label="Shape"
            aria-label="Shape"
            value={shape}
            onChange={(e) => setShape(e.target.value)}
            className="capitalize"
          >
            <option value="">All Shapes</option>
            {SHAPES.map((s) => (
              <option key={s} value={s} className="capitalize">
                {s}
              </option>
            ))}
          </Select>

          <Select
            label="Material"
            aria-label="Material"
            value={material}
            onChange={(e) => setMaterial(e.target.value)}
            className="capitalize"
          >
            <option value="">All Materials</option>
            {MATERIALS.map((m) => (
              <option key={m} value={m} className="capitalize">
                {m.replace("_", " ")}
              </option>
            ))}
          </Select>

          <Select
            label="Color"
            aria-label="Color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="capitalize"
          >
            <option value="">All Colors</option>
            {COLORS.map((c) => (
              <option key={c} value={c} className="capitalize">
                {c}
              </option>
            ))}
          </Select>

          <Select
            label="Budget"
            aria-label="Max Price"
            value={priceMax}
            onChange={(e) => setPriceMax(e.target.value)}
          >
            <option value="">Any Price</option>
            <option value="1500">Under ₹1,500</option>
            <option value="2000">Under ₹2,000</option>
            <option value="3000">Under ₹3,000</option>
            <option value="4500">Under ₹4,500</option>
          </Select>

          <Select
            label="Sort"
            aria-label="Sort"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="featured">Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Top Rated</option>
          </Select>
        </div>
      </Card>

      <div className="mt-6 flex items-center justify-between text-xs text-[#78726A]">
        <span className="inline-flex items-center gap-2 font-mono tabular-nums">
          <SlidersHorizontal className="h-4 w-4 text-[#9E6A45]" strokeWidth={1.5} />
          {modeLabel || `Showing ${products.length} of ${total} frames`}
        </span>
      </div>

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

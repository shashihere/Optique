import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";

const mockProduct = {
  id: "prod_001",
  source: "curated:lenskart_schema",
  name: "Vincent Chase Classic Black Round Eyeglasses",
  brand: "Vincent Chase",
  category: "eyeglasses",
  price: 1499,
  mrp: 1999,
  currency: "INR",
  rating: 4.8,
  ratings_count: 150,
  description: "Black acetate round eyeglasses.",
  specifications: {
    shape: "round",
    material: "acetate",
    color: "black",
    frame_type: "full_rim",
    frame_size: "Medium",
    frame_width_mm: 138,
    lens_width_mm: 48,
    bridge_width_mm: 20,
    temple_length_mm: 144,
  },
  images: {
    primary: "/frames/round-black.svg",
    gallery: ["/frames/round-black.svg"],
    tryon_asset: "/frames/round-black.svg",
  },
  tags: ["round", "black", "lightweight"],
  stock: 20,
  is_active: true,
  is_featured: true,
};

describe("Optique App", () => {
  const fetchSpy = vi.fn(async (url: string | URL) => {
    const s = String(url);
    if (s.includes("/products/featured")) {
      return new Response(JSON.stringify([mockProduct]), { status: 200 });
    }
    if (s.includes("/stylist/recommend")) {
      return new Response(
        JSON.stringify({ results: [{ product: mockProduct, score: 0.9, explanation: "Great round fit." }] }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ items: [mockProduct], total: 1, page: 1, page_size: 24 }), {
      status: 200,
    });
  });

  beforeEach(() => {
    fetchSpy.mockClear();
    window.history.pushState({}, "", "/");
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubGlobal("scrollTo", vi.fn());
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
  });

  it("renders all 13 captured landing sections in order on homepage", async () => {
    const { container } = render(<App />);
    expect(await screen.findByText("Sell at first sight")).toBeInTheDocument();
    const expectedRoots = [
      "announcement-and-navigation-root",
      "customer-brand-showcase-root",
      "ai-photo-and-video-solution-root",
      "product-page-conversion-root",
      "solutions-by-business-stage-root",
      "customer-testimonials-root",
      "visual-production-at-scale-root",
      "video-template-gallery-root",
      "e-commerce-image-tools-root",
      "enterprise-security-root",
      "resources-for-e-commerce-root",
      "start-selling-call-to-action-root",
      "footer-root",
    ];
    for (const cls of expectedRoots) {
      expect(container.querySelector(`.${cls}`)).not.toBeNull();
    }
  });

  it("renders Shop page with custom filter dropdowns and triggers shape filtering", async () => {
    window.history.pushState({}, "", "/shop");
    render(<App />);
    expect(await screen.findByText("Explore Eyewear")).toBeInTheDocument();
    expect(await screen.findByText(mockProduct.name)).toBeInTheDocument();
    expect(screen.getByLabelText("Category")).toBeInTheDocument();

    const shapeBtn = screen.getByRole("button", { name: "Shape" });
    fireEvent.click(shapeBtn);
    const roundOpt = await screen.findByRole("button", { name: "round" });
    fireEvent.click(roundOpt);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(expect.stringContaining("shape=round"), expect.anything());
    });
  });

  it("renders Auth sign-in view cleanly", async () => {
    window.history.pushState({}, "", "/auth");
    render(<App />);
    expect(await screen.findByText("Welcome back")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });

  it("triggers clip reveal transition only when navigating to another page", async () => {
    window.history.pushState({}, "", "/shop");
    const { container } = render(<App />);
    expect(await screen.findByText("Explore Eyewear")).toBeInTheDocument();
    expect(container.querySelector('[data-transition="clip-reveal"]')).toBeNull();

    fireEvent.click(screen.getAllByRole("link", { name: "AI Stylist" })[0]);
    expect(await screen.findByText("Optique Eyewear Stylist")).toBeInTheDocument();
    expect(container.querySelector('[data-transition="clip-reveal"]')).toHaveClass("optique-clip-curtain");
  });
});

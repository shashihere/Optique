import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { pickFrontProductImageUrl } from "@/pages/VirtualTryOn";
import { resolveApiUrl } from "@/services/api";

const mockProduct = {
  id: "prod_001",
  source: "api.sh:lenskart",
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
    window.localStorage.clear();
    window.history.pushState({}, "", "/");
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubGlobal("scrollTo", vi.fn());
  });

  it("renders Optique homepage hero, studio tabs, frame silhouettes, and subscribe banner", async () => {
    render(<App />);
    expect(await screen.findByRole("heading", { name: /Find frames that feel like you\./i })).toBeInTheDocument();
    expect(screen.getAllByText("Optique").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("heading", { name: /Browse by Frame Shape/i })).toBeInTheDocument();
    expect(screen.getByText("Optique AI Studio")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Subscribe" })).toBeInTheDocument();
    expect(await screen.findAllByText(mockProduct.name)).not.toHaveLength(0);
    const stylistLinks = screen.getAllByRole("link", { name: "Try AI Stylist" });
    expect(stylistLinks.length).toBeGreaterThanOrEqual(2);
    stylistLinks.forEach((link) => expect(link).toHaveAttribute("href", "/stylist"));
    expect(screen.getByRole("link", { name: "Shop the Collection" })).toHaveAttribute("href", "/shop");
    expect(screen.getByRole("link", { name: /Discover Your Style/i })).toHaveAttribute("href", "/stylist");

    fireEvent.click(screen.getByRole("tab", { name: "Face Proportions" }));
    expect(screen.getByText("Proportion-Aware Shape Pairing")).toBeInTheDocument();
  });

  it("renders Shop page with custom filter dropdowns and triggers shape filtering", async () => {
    window.history.pushState({}, "", "/shop");
    render(<App />);
    expect(await screen.findByText("Explore Eyewear")).toBeInTheDocument();
    expect(await screen.findByText(mockProduct.name)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Filters/i }));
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
    const { container } = render(<App />);
    expect(await screen.findByRole("heading", { name: /Find frames that feel like you\./i })).toBeInTheDocument();
    expect(container.querySelector('[data-transition="clip-reveal"]')).toBeNull();

    fireEvent.click(screen.getAllByRole("link", { name: "Shop" })[0]);
    expect(await screen.findByText("Explore Eyewear")).toBeInTheDocument();
    expect(container.querySelector('[data-transition="clip-reveal"]')).toHaveClass("optique-clip-curtain");
  });

  it("preserves targeted productId on Virtual Try-On even when absent from initial catalog slice", async () => {
    const targetedProduct = {
      ...mockProduct,
      id: "prod_099",
      name: "Titanium Emerald Round Spec",
      brand: "John Jacobs",
      price: 3200,
      images: {
        primary: "https://static5.lenskart.com/targeted-frame.jpg",
        gallery: ["https://static5.lenskart.com/targeted-frame.jpg"],
        tryon_asset: "/frames/round-black.svg",
      },
    };

    window.localStorage.setItem("lensly_access_token", "test-token");
    window.localStorage.setItem("lensly_refresh_token", "test-refresh");
    fetchSpy.mockImplementation(async (url: string | URL) => {
      const s = String(url);
      if (s.includes("/auth/me")) {
        return new Response(
          JSON.stringify({ id: "u1", name: "Shashi", email: "shashi@example.com", role: "customer", preferences: {} }),
          { status: 200 }
        );
      }
      if (s.includes("/products/prod_099")) {
        return new Response(JSON.stringify(targetedProduct), { status: 200 });
      }
      if (s.includes("/tryon/history")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (s.includes("/wishlist")) {
        return new Response(JSON.stringify({ product_ids: [], products: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ items: [mockProduct], total: 1, page: 1, page_size: 100 }), {
        status: 200,
      });
    });

    window.history.pushState({}, "", "/try-on?productId=prod_099");
    render(<App />);

    expect(await screen.findByText("Active Selected Frame")).toBeInTheDocument();
    expect((await screen.findAllByText("Titanium Emerald Round Spec")).length).toBeGreaterThanOrEqual(1);
    const activeThumb = screen.getAllByAltText("Titanium Emerald Round Spec")[0] as HTMLImageElement;
    expect(activeThumb.src).toBe("https://static5.lenskart.com/targeted-frame.jpg");

    // Front photo helper prioritizes straight-on front view over angled primary image
    const orderedUrl = pickFrontProductImageUrl({
      ...targetedProduct,
      images: {
        primary: "https://static5.lenskart.com/jj_002_angle.png",
        gallery: [
          "https://static5.lenskart.com/jj_003_back.png",
          "https://static5.lenskart.com/jj_001_front.png",
        ],
        tryon_asset: "/frames/square-tortoise.svg",
      },
    });
    expect(orderedUrl).toBe("https://static5.lenskart.com/jj_001_front.png");
    expect(
      resolveApiUrl(
        "/api/v1/tryon/assets/u1/tryon_1.png?exp=123&sig=abc",
        "https://optique-xyw0.onrender.com/api/v1"
      )
    ).toBe("https://optique-xyw0.onrender.com/api/v1/tryon/assets/u1/tryon_1.png?exp=123&sig=abc");
  });

  it("holds page state across SPA navigation until full refresh", async () => {
    window.history.pushState({}, "", "/shop");
    render(<App />);
    expect(await screen.findByText("Explore Eyewear")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Filters/i }));
    fireEvent.click(screen.getByRole("button", { name: "Shape" }));
    fireEvent.click(await screen.findByRole("button", { name: "round" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Shape" })).toHaveTextContent("round");
    });

    // Navigate to AI Stylist and back to Shop via navbar links
    fireEvent.click(screen.getAllByRole("link", { name: "AI Stylist" })[0]);
    expect(await screen.findByText("Optique Eyewear Stylist")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("link", { name: "Shop" })[0]);
    expect(await screen.findByText("Explore Eyewear")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Shape" })).toHaveTextContent("round");
  });
});

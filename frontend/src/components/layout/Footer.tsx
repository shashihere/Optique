import { Link } from "react-router-dom";
import { Glasses } from "lucide-react";

const FOOTER_GROUPS = [
  {
    title: "Studio Tools",
    links: [
      { label: "AI Eyewear Stylist", to: "/stylist", badge: "AI" },
      { label: "Face Shape Analysis", to: "/face-analysis" },
      { label: "Virtual Try-On", to: "/try-on" },
      { label: "Side-by-Side Compare", to: "/compare" },
    ],
  },
  {
    title: "Catalogue",
    links: [
      { label: "All Frames", to: "/shop" },
      { label: "Everyday Eyeglasses", to: "/shop?category=eyeglasses" },
      { label: "Computer Glasses", to: "/shop?category=computer_glasses" },
      { label: "Sunglasses", to: "/shop?category=sunglasses" },
    ],
  },
  {
    title: "Silhouettes",
    links: [
      { label: "Round Frames", to: "/shop?shape=round" },
      { label: "Rectangular Frames", to: "/shop?shape=rectangular" },
      { label: "Aviator Frames", to: "/shop?shape=aviator" },
      { label: "Cat-Eye & Geometric", to: "/shop?shape=cat-eye" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "For You Picks", to: "/recommendations" },
      { label: "Saved Wishlist", to: "/wishlist" },
      { label: "Profile & Fit Notes", to: "/profile" },
      { label: "Sign in", to: "/auth" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="border-t border-black/10 bg-white">
      <div className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex flex-col justify-between gap-12 lg:flex-row lg:items-start">
          <div className="grid flex-1 grid-cols-2 gap-8 sm:grid-cols-4">
            {FOOTER_GROUPS.map((group) => (
              <div key={group.title}>
                <h3 className="text-sm font-medium text-[#1A1A1A]">{group.title}</h3>
                <ul className="mt-5 space-y-3.5 text-sm text-[#474747]">
                  {group.links.map((item) => (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        className="inline-flex items-center gap-1.5 transition-colors hover:text-[#1A1A1A]"
                      >
                        <span>{item.label}</span>
                        {item.badge && (
                          <span className="rounded bg-[#A8724B] px-1.5 py-0.5 text-[10px] font-medium leading-none text-white">
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="shrink-0 space-y-4 lg:w-44">
            <h3 className="text-sm font-medium text-[#1A1A1A]">Quick Launch</h3>
            <div className="flex flex-wrap gap-2 lg:flex-col">
              <Link
                to="/stylist"
                className="inline-flex h-10 items-center justify-center rounded-[10px] bg-[#1A1A1A] px-4 text-xs font-medium text-white transition-colors hover:bg-[#333333]"
              >
                Open AI Stylist
              </Link>
              <Link
                to="/try-on"
                className="inline-flex h-10 items-center justify-center rounded-[10px] border border-black/15 bg-white px-4 text-xs font-medium text-[#1A1A1A] transition-colors hover:bg-[#F5F4F0]"
              >
                Try On Canvas
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-16 flex flex-col justify-between gap-4 border-t border-black/10 pt-8 text-xs text-[#707070] sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5 text-[#1A1A1A]">
            <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#1A1A1A] text-white">
              <Glasses className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
            <span className="font-semibold">Optique</span>
            <span className="text-[#707070]">
              · From conversation to{" "}
              <span className="font-cursive text-[15px] text-[#A8724B]">curation</span>
            </span>
          </div>
          <p className="max-w-xl leading-relaxed">
            Face proportion heuristics assist frame styling rather than calibrated optometric measurement.
            Portraits are EXIF-stripped and retained only when you explicitly opt in.
          </p>
        </div>
      </div>
    </footer>
  );
}

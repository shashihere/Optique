import { Link } from "react-router-dom";
import { Glasses } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-[#E6E1DA] bg-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1F1E1C] text-[#E4B492]">
              <Glasses className="h-4 w-4" strokeWidth={1.5} />
            </span>
            <span className="text-lg font-semibold tracking-tight text-[#1F1E1C]">Optique</span>
          </div>
          <p className="mt-3 max-w-sm text-xs leading-relaxed text-[#78726A]">
            From conversation to curation — independent optical frame discovery, facial proportion
            analysis, and virtual try-on studio. Not an official Lenskart product.
          </p>
        </div>
        <div className="text-xs">
          <h3 className="text-xs font-medium text-[#1F1E1C]">Discover</h3>
          <ul className="mt-3 space-y-2 text-[#5C5750]">
            <li><Link to="/shop" className="transition-colors hover:text-[#1F1E1C]">Browse Catalogue</Link></li>
            <li><Link to="/stylist" className="transition-colors hover:text-[#1F1E1C]">AI Eyewear Stylist</Link></li>
            <li><Link to="/face-analysis" className="transition-colors hover:text-[#1F1E1C]">Face Shape Analysis</Link></li>
            <li><Link to="/try-on" className="transition-colors hover:text-[#1F1E1C]">Virtual Try-On</Link></li>
          </ul>
        </div>
        <div className="text-xs">
          <h3 className="text-xs font-medium text-[#1F1E1C]">Privacy & transparency</h3>
          <p className="mt-3 max-w-sm leading-relaxed text-[#78726A]">
            Face analysis uses styling heuristics rather than calibrated optometric measurements.
            Uploaded portraits are EXIF-stripped and retained only with explicit consent.
          </p>
        </div>
      </div>
    </footer>
  );
}

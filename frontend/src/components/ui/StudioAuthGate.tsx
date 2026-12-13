import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/primitives";

interface StudioAuthGateProps {
  eyebrow: string;
  heading: string;
  accentWord?: string;
  description: string;
  highlights: string[];
  previewImage: string;
  previewAlt: string;
  ctaLabel: string;
}

export function StudioAuthGate({
  eyebrow,
  heading,
  accentWord,
  description,
  highlights,
  previewImage,
  previewAlt,
  ctaLabel,
}: StudioAuthGateProps) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="grid overflow-hidden rounded-3xl bg-white shadow-[0_12px_36px_-14px_rgba(30,30,28,0.1)] lg:grid-cols-12">
        <div className="flex flex-col justify-between p-8 sm:p-10 lg:col-span-7">
          <div>
            <div className="flex items-center gap-3">
              <img src="/images/optique-logo.png" alt="Optique" className="h-8 w-auto object-contain" />
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2F6BFF]">
                {eyebrow}
              </span>
            </div>
            <h1 className="mt-6 text-3xl font-medium tracking-tight text-[#1E1E1C] sm:text-[34px]">
              {heading}
            </h1>
            {accentWord && (
              <p className="mt-1 font-cursive text-3xl text-[#2F6BFF]">{accentWord}</p>
            )}
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[#525049]">{description}</p>
            <ul className="mt-6 space-y-2.5 text-xs text-[#525049]">
              {highlights.map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#2F6BFF]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8">
            <Link to="/auth">
              <Button size="lg" className="rounded-full px-6">
                {ctaLabel}
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </Button>
            </Link>
          </div>
        </div>

        <div className="relative min-h-64 bg-[#EFE9DC] lg:col-span-5">
          <img src={previewImage} alt={previewAlt} className="h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent" />
        </div>
      </div>
    </div>
  );
}

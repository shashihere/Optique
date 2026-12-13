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
      <div className="grid overflow-hidden rounded-2xl bg-white shadow-[0_6px_28px_-8px_rgba(26,26,26,0.07)] lg:grid-cols-12">
        <div className="flex flex-col justify-between p-8 sm:p-10 lg:col-span-7">
          <div>
            <div className="flex items-center gap-3">
              <img src="/images/optique-logo.png" alt="Optique" className="h-8 w-auto object-contain" />
              <span className="text-xs font-medium uppercase tracking-[0.14em] text-[#A8724B]">
                {eyebrow}
              </span>
            </div>
            <h1 className="mt-6 text-3xl font-medium tracking-tight text-[#1A1A1A] sm:text-[34px]">
              {heading}
            </h1>
            {accentWord && (
              <p className="mt-1 font-cursive text-3xl text-[#A8724B]">{accentWord}</p>
            )}
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[#5C5750]">{description}</p>
            <ul className="mt-6 space-y-2.5 text-xs text-[#474747]">
              {highlights.map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#A8724B]" />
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

        <div className="relative min-h-64 bg-[#F5F4F0] lg:col-span-5">
          <img src={previewImage} alt={previewAlt} className="h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent" />
        </div>
      </div>
    </div>
  );
}

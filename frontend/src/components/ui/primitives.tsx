import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/utils/cn";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost";
  size?: "sm" | "md" | "lg";
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: ButtonProps) {
  const variants = {
    primary:
      "bg-[#1F1E1C] text-white hover:bg-[#32302D] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]",
    secondary:
      "bg-[#E4B492] text-[#1F1E1C] hover:bg-[#D6A17C]",
    outline:
      "border border-[#E6E1DA] bg-white text-[#1F1E1C] hover:bg-[#F3EFE9]",
    ghost:
      "bg-transparent text-[#5C5750] hover:bg-[#F3EFE9] hover:text-[#1F1E1C]",
  };
  const sizes = {
    sm: "h-8 px-3 text-xs rounded-md",
    md: "h-10 px-4 text-sm rounded-lg",
    lg: "h-11 px-5 text-sm rounded-lg",
  };
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 font-medium transition-[color,background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C98E63]/50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-xl bg-white border border-[#E6E1DA]",
        className
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = "peach",
  className,
}: {
  children: React.ReactNode;
  tone?: "peach" | "terracotta" | "neutral";
  className?: string;
}) {
  const tones = {
    peach: "bg-[#F3EFE9] text-[#5C5750] border border-[#E6E1DA]",
    terracotta: "bg-[#1F1E1C] text-[#E4B492]",
    neutral: "bg-[#F3EFE9] text-[#5C5750]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-10 w-full rounded-lg border border-[#E6E1DA] bg-white px-3 text-sm text-[#1F1E1C] placeholder:text-[#78726A] transition-[border-color,background-color] duration-150 focus:border-[#1F1E1C] focus:outline-none focus:ring-2 focus:ring-[#C98E63]/35",
        className
      )}
      {...props}
    />
  );
}

interface SelectOptionItem {
  value: string;
  label: string;
  className?: string;
}

interface SelectProps {
  label?: string;
  value?: string;
  onChange?: (event: { target: { value: string } }) => void;
  className?: string;
  wrapperClassName?: string;
  "aria-label"?: string;
  disabled?: boolean;
  children: React.ReactNode;
}

export function Select({
  label,
  value = "",
  onChange,
  className,
  wrapperClassName,
  "aria-label": ariaLabel,
  disabled = false,
  children,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const options = useMemo<SelectOptionItem[]>(() => {
    const items: SelectOptionItem[] = [];
    React.Children.forEach(children, (child) => {
      if (React.isValidElement<{ value?: string | number; children?: React.ReactNode; className?: string }>(child)) {
        const optVal = child.props.value !== undefined ? String(child.props.value) : "";
        const optLabel =
          typeof child.props.children === "string" || typeof child.props.children === "number"
            ? String(child.props.children)
            : optVal;
        items.push({ value: optVal, label: optLabel, className: child.props.className });
      }
    });
    return items;
  }, [children]);

  const activeOption = options.find((opt) => opt.value === String(value)) || options[0];

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn("relative flex flex-col gap-1.5", wrapperClassName)}>
      {label && (
        <span className="text-xs font-medium text-[#5C5750]">
          {label}
        </span>
      )}
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-[#E6E1DA] bg-[#F3EFE9]/60 px-3 text-left text-xs font-medium text-[#1F1E1C] transition-[border-color,background-color] duration-150 hover:border-[#C9C1B6] focus-visible:border-[#1F1E1C] focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C98E63]/35 disabled:opacity-50 cursor-pointer",
          open && "border-[#1F1E1C] bg-white",
          className
        )}
      >
        <span className="truncate">{activeOption?.label ?? "Select"}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-[#78726A] transition-transform duration-150",
            open && "rotate-180 text-[#1F1E1C]"
          )}
          strokeWidth={1.5}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={ariaLabel || label}
          className="absolute left-0 top-full z-50 mt-1.5 max-h-60 min-w-full w-max max-w-60 overflow-y-auto rounded-xl border border-[#E6E1DA] bg-white py-1 shadow-[0_8px_24px_rgba(31,30,28,0.08)]"
        >
          {options.map((opt) => {
            const isSelected = opt.value === String(value);
            return (
              <li key={opt.value || "__all__"} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange?.({ target: { value: opt.value } });
                    setOpen(false);
                  }}
                  className={cn(
                    "flex h-9 w-full items-center justify-between px-3 text-left text-xs transition-colors duration-150 cursor-pointer",
                    isSelected
                      ? "bg-[#F3EFE9] font-medium text-[#1F1E1C]"
                      : "text-[#5C5750] hover:bg-[#FAF8F6] hover:text-[#1F1E1C]",
                    opt.className
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="h-4 w-4 shrink-0 text-[#1F1E1C]" strokeWidth={1.5} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

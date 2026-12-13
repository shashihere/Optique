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
      "bg-[#2F6BFF] text-white hover:bg-[#1E58E8] shadow-[0_6px_18px_-6px_rgba(47,107,255,0.45)]",
    secondary:
      "bg-[#D8CBB3] text-[#1E1E1C] hover:bg-[#CBBC9F]",
    outline:
      "bg-[#EFE9DC] text-[#1E1E1C] hover:bg-[#E4DAC5]",
    ghost:
      "bg-transparent text-[#525049] hover:bg-[#EFE9DC] hover:text-[#1E1E1C]",
  };
  const sizes = {
    sm: "h-8 px-3 text-xs rounded-md",
    md: "h-10 px-4 text-sm rounded-lg",
    lg: "h-11 px-5 text-sm rounded-lg",
  };
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 font-medium transition-[color,background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6BFF]/45 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer",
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
        "rounded-2xl bg-white shadow-[0_6px_28px_-10px_rgba(30,30,28,0.08)]",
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
    peach: "bg-[#EFE9DC] text-[#525049]",
    terracotta: "bg-[#1E1E1C] text-[#D8CBB3]",
    neutral: "bg-[#EFE9DC] text-[#525049]",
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
        "h-10 w-full rounded-xl bg-[#F4F0E7] px-3.5 text-sm text-[#1E1E1C] placeholder:text-[#767268] transition-[background-color,box-shadow] duration-150 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2F6BFF]/35",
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
        <span className="text-xs font-medium text-[#525049]">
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
          "flex h-10 w-full items-center justify-between gap-2 rounded-xl bg-[#EFE9DC]/85 px-3.5 text-left text-xs font-medium text-[#1E1E1C] transition-[background-color,box-shadow] duration-150 hover:bg-[#E7DEC9] focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6BFF]/35 disabled:opacity-50 cursor-pointer",
          open && "bg-white ring-2 ring-[#2F6BFF]/35",
          className
        )}
      >
        <span className="truncate">{activeOption?.label ?? "Select"}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-[#767268] transition-transform duration-150",
            open && "rotate-180 text-[#2F6BFF]"
          )}
          strokeWidth={1.5}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={ariaLabel || label}
          className="absolute left-0 top-full z-50 mt-1.5 max-h-60 min-w-full w-max max-w-60 overflow-y-auto rounded-2xl bg-white py-1.5 shadow-[0_14px_34px_rgba(30,30,28,0.12)]"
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
                      ? "bg-[#EFE9DC] font-medium text-[#1E1E1C]"
                      : "text-[#525049] hover:bg-[#FAF7F0] hover:text-[#1E1E1C]",
                    opt.className
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="h-4 w-4 shrink-0 text-[#2F6BFF]" strokeWidth={1.75} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

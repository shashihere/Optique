import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Glasses, Heart, Menu, Scale, Shield, User as UserIcon, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCompare } from "@/store/CompareContext";
import { cn } from "@/utils/cn";

export function Navbar() {
  const { user, wishlistIds, logout } = useAuth();
  const { compareIds } = useCompare();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { to: "/shop", label: "Shop" },
    { to: "/stylist", label: "AI Stylist" },
    { to: "/face-analysis", label: "Face Analysis" },
    { to: "/try-on", label: "Virtual Try-On" },
    { to: "/recommendations", label: "For You" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#E6E1DA] bg-[#FAF8F6]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E1DA] bg-white text-[#5C5750] hover:text-[#1F1E1C] md:hidden cursor-pointer"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" strokeWidth={1.5} />
            ) : (
              <Menu className="h-4 w-4" strokeWidth={1.5} />
            )}
          </button>

          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1F1E1C] text-[#E4B492]">
              <Glasses className="h-4 w-4" strokeWidth={1.5} />
            </span>
            <span className="text-lg font-semibold tracking-tight text-[#1F1E1C]">
              Optique
            </span>
            <span className="hidden text-xs font-normal text-[#78726A] xl:inline-block">
              From conversation to curation
            </span>
          </Link>
        </div>

        <nav className="hidden items-center gap-1 md:flex">
          {navLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "flex h-9 items-center rounded-lg px-3 text-sm font-medium transition-[color,background-color] duration-150",
                  isActive
                    ? "bg-[#F3EFE9] text-[#1F1E1C]"
                    : "text-[#5C5750] hover:bg-[#F3EFE9]/60 hover:text-[#1F1E1C]"
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            to="/compare"
            aria-label="Compare frames"
            className="flex h-9 items-center gap-2 rounded-lg border border-[#E6E1DA] bg-white px-3 text-xs font-medium text-[#1F1E1C] transition-colors duration-150 hover:bg-[#F3EFE9]"
          >
            <Scale className="h-4 w-4 text-[#78726A]" strokeWidth={1.5} />
            <span className="hidden sm:inline">Compare</span>
            {compareIds.length > 0 && (
              <span className="font-mono text-xs tabular-nums text-[#9E6A45]">
                {compareIds.length}
              </span>
            )}
          </Link>

          <Link
            to="/wishlist"
            aria-label="Wishlist"
            className="flex h-9 items-center gap-2 rounded-lg border border-[#E6E1DA] bg-white px-3 text-xs font-medium text-[#1F1E1C] transition-colors duration-150 hover:bg-[#F3EFE9]"
          >
            <Heart className="h-4 w-4 text-[#78726A]" strokeWidth={1.5} />
            {wishlistIds.length > 0 && (
              <span className="font-mono text-xs tabular-nums text-[#9E6A45]">
                {wishlistIds.length}
              </span>
            )}
          </Link>

          {user?.role === "admin" && (
            <Link
              to="/admin"
              className="flex h-9 items-center gap-1.5 rounded-lg border border-[#E6E1DA] bg-[#1F1E1C] px-3 text-xs font-medium text-[#E4B492] transition-colors duration-150 hover:bg-[#32302D]"
            >
              <Shield className="h-4 w-4" strokeWidth={1.5} />
              <span className="hidden lg:inline">Admin</span>
            </Link>
          )}

          {user ? (
            <div className="flex items-center gap-2">
              <Link
                to="/profile"
                className="flex h-9 items-center gap-2 rounded-lg border border-[#E6E1DA] bg-[#F3EFE9] px-3 text-xs font-medium text-[#1F1E1C] transition-colors duration-150 hover:bg-[#EAE3DA]"
              >
                <UserIcon className="h-4 w-4 text-[#5C5750]" strokeWidth={1.5} />
                <span className="max-w-24 truncate">{user.name.split(" ")[0]}</span>
              </Link>
              <button
                type="button"
                onClick={logout}
                className="hidden h-9 items-center px-2 text-xs font-medium text-[#78726A] transition-colors duration-150 hover:text-[#1F1E1C] sm:inline-flex cursor-pointer"
              >
                Sign out
              </button>
            </div>
          ) : (
            <Link
              to="/auth"
              className="flex h-9 items-center rounded-lg bg-[#1F1E1C] px-4 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#32302D]"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>

      {mobileOpen && (
        <nav className="border-t border-[#E6E1DA] bg-white px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    "flex h-9 items-center rounded-lg px-3 text-sm font-medium transition-colors duration-150",
                    isActive
                      ? "bg-[#F3EFE9] text-[#1F1E1C]"
                      : "text-[#5C5750] hover:bg-[#FAF8F6] hover:text-[#1F1E1C]"
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
            {user && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  logout();
                }}
                className="mt-1 flex h-9 items-center rounded-lg px-3 text-left text-sm font-medium text-[#78726A] hover:bg-[#FAF8F6] hover:text-[#1F1E1C] cursor-pointer"
              >
                Sign out
              </button>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}

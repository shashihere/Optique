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
  const [showAnnouncement, setShowAnnouncement] = useState(() => {
    try {
      return typeof sessionStorage !== "undefined" && sessionStorage.getItem("optique_banner_dismissed") !== "1";
    } catch {
      return true;
    }
  });

  const dismissAnnouncement = () => {
    setShowAnnouncement(false);
    try {
      sessionStorage.setItem("optique_banner_dismissed", "1");
    } catch {
      // Ignore unavailable sessionStorage
    }
  };

  const navLinks = [
    { to: "/shop", label: "Shop" },
    { to: "/stylist", label: "AI Stylist" },
    { to: "/face-analysis", label: "Face Analysis" },
    { to: "/try-on", label: "Virtual Try-On" },
    { to: "/recommendations", label: "For You" },
  ];

  return (
    <div className="sticky top-0 z-40">
      {showAnnouncement && (
        <div className="relative flex min-h-[44px] items-center justify-center bg-[#1A1A1A] px-10 py-2 text-xs text-white sm:text-sm">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-center">
            <span className="inline-flex items-center gap-2 font-medium">
              <span className="h-2.5 w-2.5 rounded-full bg-[linear-gradient(135deg,#d6a17c,#a8724b)]" />
              New
            </span>
            <span className="text-white/90">
              Turn your face shape and style notes into curated eyewear picks in seconds.
            </span>
            <Link
              to="/stylist"
              className="rounded-[9px] bg-[#333333] px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-[#474747]"
            >
              Try AI Stylist
            </Link>
          </div>
          <button
            type="button"
            onClick={dismissAnnouncement}
            aria-label="Dismiss announcement"
            className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-white/75 transition-colors hover:bg-[#333333] hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      )}

      <header className="border-b border-black/10 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-black/15 bg-white text-[#535353] hover:bg-[#F5F4F0] hover:text-[#1A1A1A] md:hidden cursor-pointer"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <Menu className="h-4 w-4" strokeWidth={1.5} />
              )}
            </button>

            <Link to="/" className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#1A1A1A] text-white">
                <Glasses className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <span className="text-lg font-semibold tracking-tight text-[#1A1A1A]">
                Optique
              </span>
              <span className="hidden text-xs font-normal text-[#6B6B6B] xl:inline-block">
                From conversation to{" "}
                <span className="font-cursive text-[15px] text-[#A8724B]">curation</span>
              </span>
            </Link>

            <nav className="hidden items-center gap-1 pl-2 md:flex">
              {navLinks.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      "flex h-10 items-center rounded-[11px] px-3.5 text-sm font-medium transition-colors duration-150",
                      isActive
                        ? "bg-[#F2F2F2] text-[#1A1A1A]"
                        : "text-[#474747] hover:bg-[#F2F2F2] hover:text-[#1A1A1A]"
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/compare"
              aria-label="Compare frames"
              className="flex h-10 items-center gap-2 rounded-[11px] border border-[#D5D5D5] bg-white px-3 text-xs font-medium text-[#1A1A1A] transition-colors duration-150 hover:bg-[#F1F1F1]"
            >
              <Scale className="h-4 w-4 text-[#6B6B6B]" strokeWidth={1.5} />
              <span className="hidden sm:inline">Compare</span>
              {compareIds.length > 0 && (
                <span className="font-mono text-xs tabular-nums text-[#A8724B]">
                  {compareIds.length}
                </span>
              )}
            </Link>

            <Link
              to="/wishlist"
              aria-label="Wishlist"
              className="flex h-10 items-center gap-2 rounded-[11px] border border-[#D5D5D5] bg-white px-3 text-xs font-medium text-[#1A1A1A] transition-colors duration-150 hover:bg-[#F1F1F1]"
            >
              <Heart className="h-4 w-4 text-[#6B6B6B]" strokeWidth={1.5} />
              {wishlistIds.length > 0 && (
                <span className="font-mono text-xs tabular-nums text-[#A8724B]">
                  {wishlistIds.length}
                </span>
              )}
            </Link>

            {user?.role === "admin" && (
              <Link
                to="/admin"
                className="flex h-10 items-center gap-1.5 rounded-[11px] bg-[#1A1A1A] px-3 text-xs font-medium text-[#E5ED49] transition-colors duration-150 hover:bg-[#333333]"
              >
                <Shield className="h-4 w-4" strokeWidth={1.5} />
                <span className="hidden lg:inline">Admin</span>
              </Link>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <Link
                  to="/profile"
                  className="flex h-10 items-center gap-2 rounded-[11px] bg-[#F5F4F0] px-3 text-xs font-medium text-[#1A1A1A] transition-colors duration-150 hover:bg-[#EAE8E1]"
                >
                  <UserIcon className="h-4 w-4 text-[#535353]" strokeWidth={1.5} />
                  <span className="max-w-24 truncate">{user.name.split(" ")[0]}</span>
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="hidden h-10 items-center rounded-[11px] px-2.5 text-xs font-medium text-[#6B6B6B] transition-colors duration-150 hover:bg-[#F1F1F1] hover:text-[#1A1A1A] sm:inline-flex cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <Link
                to="/auth"
                className="flex h-10 items-center rounded-[11px] bg-[#1A1A1A] px-4 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#333333]"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>

        {mobileOpen && (
          <nav className="border-t border-black/10 bg-white px-4 py-3 md:hidden">
            <div className="flex flex-col gap-1">
              {navLinks.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      "flex h-11 items-center rounded-[10px] px-3 text-sm font-medium transition-colors duration-150",
                      isActive
                        ? "bg-[#F2F2F2] text-[#1A1A1A]"
                        : "text-[#474747] hover:bg-[#F5F4F0] hover:text-[#1A1A1A]"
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
                  className="mt-1 flex h-11 items-center rounded-[10px] px-3 text-left text-sm font-medium text-[#6B6B6B] hover:bg-[#F5F4F0] hover:text-[#1A1A1A] cursor-pointer"
                >
                  Sign out
                </button>
              )}
            </div>
          </nav>
        )}
      </header>
    </div>
  );
}

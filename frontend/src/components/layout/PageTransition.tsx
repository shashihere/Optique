import { useEffect, useRef, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

interface PageTransitionProps {
  children: ReactNode;
  hasNavbar?: boolean;
}

/**
 * Unmasks newly navigated pages with a viewport-calibrated top-down clip reveal
 * while preserving immediate initial paint and skipping intra-page query changes.
 */
export function PageTransition({ children, hasNavbar = true }: PageTransitionProps) {
  const { pathname } = useLocation();
  const initialPathRef = useRef(pathname);
  const hasNavigatedRef = useRef(false);

  if (pathname !== initialPathRef.current) {
    hasNavigatedRef.current = true;
  }

  const animate = hasNavigatedRef.current;

  useEffect(() => {
    if (!animate || typeof window === "undefined" || typeof window.scrollTo !== "function") {
      return;
    }
    try {
      window.scrollTo(0, 0);
    } catch {
      // Ignore unimplemented window.scrollTo in test environments.
    }
  }, [animate, pathname]);

  return (
    <>
      {animate && (
        <div
          key={`curtain-${pathname}`}
          aria-hidden="true"
          data-transition="clip-reveal"
          className={`optique-clip-curtain pointer-events-none fixed inset-x-0 bottom-0 ${hasNavbar ? "top-16" : "top-0"} z-30 bg-white`}
        />
      )}
      <div
        key={pathname}
        className={animate ? "w-full min-w-0 optique-page-settle" : "w-full min-w-0"}
      >
        {children}
      </div>
    </>
  );
}

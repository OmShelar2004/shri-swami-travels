"use client";

import { useEffect, useRef } from "react";

/** Thin gold line along the top of the window that fills as the page is read. */
export function ScrollProgress() {
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const scrollable = document.documentElement.scrollHeight - window.innerHeight;
        const progress = scrollable > 0 ? Math.min(1, window.scrollY / scrollable) : 0;
        bar.current?.style.setProperty("transform", `scaleX(${progress.toFixed(4)})`);
        // Short pages have nothing to track: keep the line hidden.
        bar.current?.style.setProperty("opacity", scrollable > window.innerHeight * 0.5 ? "1" : "0");
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[3px]">
      <div ref={bar} className="h-full origin-left bg-gradient-to-r from-amber-500 via-amber-300 to-amber-500 opacity-0 shadow-[0_0_10px_rgba(251,191,36,.7)] transition-opacity duration-300 [transform:scaleX(0)]" />
    </div>
  );
}

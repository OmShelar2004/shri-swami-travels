"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const TARGETS = "main section, main article, main form, footer > div, main > div > div";

/**
 * Adds progressive visual polish (fade-in on scroll) without changing the document structure.
 *
 * - Runs again on every page change (pathname), so pages reached by an in-app link animate too.
 * - Waits one frame before tagging elements, so React finishes hydrating the page first.
 *   Tagging earlier causes a "tree hydrated but some attributes ... didn't match" warning.
 */
export function VisualEnhancements() {
  const pathname = usePathname();

  useEffect(() => {
    let observer: IntersectionObserver | undefined;

    const frame = requestAnimationFrame(() => {
      const targets = [...document.querySelectorAll<HTMLElement>(TARGETS)].filter(
        // Skip carousel slides and anything already shown (e.g. the shared footer on a later page).
        (element) => !element.closest("[aria-roledescription='carousel']") && !("revealed" in element.dataset),
      );
      targets.forEach((element, index) => {
        if ("reveal" in element.dataset) return; // tagged on an earlier page but not shown yet: just observe again
        element.dataset.reveal = "";
        element.style.setProperty("--reveal-delay", `${Math.min(index % 5, 4) * 55}ms`);
      });
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      observer = new IntersectionObserver(
        (entries) => entries.forEach(({ target, isIntersecting }) => {
          if (isIntersecting) {
            target.setAttribute("data-revealed", "");
            observer?.unobserve(target);
          }
        }),
        { threshold: 0.08, rootMargin: "0px 0px -36px" },
      );
      targets.forEach((target) => observer?.observe(target));
    });

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [pathname]);

  return null;
}

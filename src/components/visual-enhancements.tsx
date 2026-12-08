"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const TARGETS = "main section, main article, main form, main .grid > *, footer > div, main > div > div";

/**
 * Adds progressive visual polish (reveal on scroll) without changing the document structure.
 *
 * - Sections and blocks fade and rise into view.
 * - Items of a grid (tour cards, service cards…) are "cards": they rise in one after another and
 *   their photos settle from a slight zoom. A grid itself is not animated, only its items.
 * - Runs again on every page change (pathname), so pages reached by an in-app link animate too.
 * - Waits one frame before tagging elements, so React finishes hydrating the page first.
 *   Tagging earlier causes a "tree hydrated but some attributes ... didn't match" warning.
 * - Anything inside `[data-no-reveal]` (for example the home hero, which has its own intro) or a
 *   carousel is left alone.
 */
export function VisualEnhancements() {
  const pathname = usePathname();

  useEffect(() => {
    let observer: IntersectionObserver | undefined;

    const frame = requestAnimationFrame(() => {
      const isGrid = (element: Element | null) => !!element && getComputedStyle(element).display === "grid";
      const candidates = [...new Set(document.querySelectorAll<HTMLElement>(TARGETS))].filter(
        (element) => element instanceof HTMLElement
          && !element.closest("[aria-roledescription='carousel'], [data-no-reveal]") && !isGrid(element)
          // Small grid items (icons, badges) are not cards and do not move on their own.
          && !(isGrid(element.parentElement) && element.matches("main .grid > *") && (element.offsetWidth < 140 || element.offsetHeight < 60)
            && !element.matches("main section, main article, main form, main > div > div"))
          // Form fields laid out in a grid stay still; the form as a whole is revealed.
          && !(isGrid(element.parentElement) && element.parentElement?.closest("form")),
      );
      // Only real cards: skips small grid items such as an icon inside a grid-centred badge.
      const cards = candidates.filter((element) => isGrid(element.parentElement) && element.closest("main")
        && element instanceof HTMLElement && element.offsetWidth >= 140 && element.offsetHeight >= 60);
      // Something inside a card moves with its card, never on its own.
      const targets = candidates.filter((element) => !cards.some((card) => card !== element && card.contains(element)))
        .filter((element) => !("revealed" in element.dataset));

      let blockIndex = 0;
      targets.forEach((element) => {
        if ("reveal" in element.dataset) return; // tagged on an earlier page but not shown yet: just observe again
        if (cards.includes(element)) {
          const position = [...element.parentElement!.children].indexOf(element);
          // A grid can ask for another entrance, e.g. data-reveal-style="drive" on the fleet page.
          const style = element.parentElement!.closest<HTMLElement>("[data-reveal-style]")?.dataset.revealStyle;
          element.dataset.reveal = style === "drive" ? "drive" : "card";
          element.style.setProperty("--reveal-delay", `${(position % (style === "drive" ? 3 : 4)) * (style === "drive" ? 140 : 90)}ms`);
        } else {
          element.dataset.reveal = "";
          element.style.setProperty("--reveal-delay", `${Math.min(blockIndex++ % 5, 4) * 55}ms`);
        }
      });
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      observer = new IntersectionObserver(
        (entries) => entries.forEach(({ target, isIntersecting }) => {
          if (isIntersecting) {
            target.setAttribute("data-revealed", "");
            observer?.unobserve(target);
          }
        }),
        // Threshold 0: a block taller than the screen could never show 8% of itself at once.
        { threshold: 0, rootMargin: "0px 0px -36px" },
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

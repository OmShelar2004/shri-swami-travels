"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A number that counts up from 0 when it scrolls into view. The real number is rendered on the
 * server (search engines and visitors without JavaScript see it), and "reduce motion" users see
 * it straight away.
 */
export function CountUp({ value, suffix = "", durationMs = 1600 }: { value: number; suffix?: string; durationMs?: number }) {
  const [shown, setShown] = useState(value);
  const element = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const target = element.current;
    if (!target || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Only animate numbers that start below the fold; one already on screen just stays put.
    if (target.getBoundingClientRect().top < window.innerHeight) return;
    setShown(0);
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / durationMs);
        const eased = 1 - Math.pow(1 - progress, 3);
        setShown(Math.round(value * eased));
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, { threshold: 0.6 });
    observer.observe(target);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value, durationMs]);

  return <span ref={element} className="tabular-nums">{shown}{suffix}</span>;
}

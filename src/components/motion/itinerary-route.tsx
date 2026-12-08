"use client";

import { useEffect, useRef, useState } from "react";
import { BusIcon } from "@/components/icons";
import type { ItineraryDay } from "@/config/content";
import styles from "./itinerary-route.module.css";

/**
 * The day-by-day plan drawn as a route: when it scrolls into view a dotted line draws down the
 * left side, a small bus travels along it, and each day's stop lights up as the bus reaches it.
 * Everything is visible from the start for "reduce motion" users and without JavaScript.
 */
export function ItineraryRoute({ items }: { items: ItineraryDay[] }) {
  const list = useRef<HTMLOListElement>(null);
  const [state, setState] = useState<"static" | "waiting" | "running">("static");

  useEffect(() => {
    const element = list.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setState("waiting");
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      setState("running");
    }, { threshold: 0.25 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <ol ref={list} className={styles.route} data-state={state} data-stops={Math.min(items.length, 8)}>
      <li className={styles.track} aria-hidden="true">
        <span className={styles.line} />
        <span className={styles.bus}><BusIcon className="h-3.5 w-3.5" /></span>
      </li>
      {items.map((item) => (
        <li key={item.day} className={styles.stop}>
          <span className={styles.dot} aria-hidden="true" />
          <div className="flex flex-1 gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
            <span className="flex h-8 w-14 shrink-0 items-center justify-center rounded-lg bg-blue-950 text-[11px] font-bold text-amber-400">
              {item.day}
            </span>
            <div>
              <h3 className="text-sm font-bold text-blue-950">{item.title}</h3>
              <p className="mt-1 text-xs leading-5 text-slate-600">{item.desc}</p>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

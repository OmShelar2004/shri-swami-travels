"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import styles from "./tilt-card.module.css";

/**
 * Tilts its content slightly toward the mouse in 3D, with a soft light following the pointer.
 * Mouse only (touch scrolling is never affected) and switched off for "reduce motion" users.
 * The outer div is what the page's scroll-reveal animates; the inner div does the tilting, so the
 * two movements never fight over the same `transform`.
 */
export function TiltCard({ children, className = "", maxDegrees = 6 }: { children: ReactNode; className?: string; maxDegrees?: number }) {
  const surface = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const element = surface.current;
    if (!element || event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = element.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      element.style.setProperty("--tilt-x", `${((0.5 - y) * maxDegrees).toFixed(2)}deg`);
      element.style.setProperty("--tilt-y", `${((x - 0.5) * maxDegrees).toFixed(2)}deg`);
      element.style.setProperty("--shine-x", `${(x * 100).toFixed(1)}%`);
      element.style.setProperty("--shine-y", `${(y * 100).toFixed(1)}%`);
      element.dataset.tilting = "";
    });
  }

  function onPointerLeave() {
    const element = surface.current;
    if (!element) return;
    cancelAnimationFrame(frame.current);
    element.style.setProperty("--tilt-x", "0deg");
    element.style.setProperty("--tilt-y", "0deg");
    delete element.dataset.tilting;
  }

  return (
    <div className={`${styles.stage} ${className}`}>
      <div ref={surface} className={styles.surface} onPointerMove={onPointerMove} onPointerLeave={onPointerLeave}>
        {children}
        <span className={styles.shine} aria-hidden="true" />
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { siteConfig } from "@/config/site";
import { useContent, useLanguage, useMessages } from "@/context/language-context";
import { activeStopIndex, buildJourneyStops, journeyMessages, journeyStops as englishStops, sectionProgress, type JourneyStop } from "@/features/journey/journey-stops";
import type { JourneyScene } from "./scene/create-journey-scene";
import styles from "./ghat-journey.module.css";

type Mode = "list" | "immersive";
type Quality = "high" | "lite";

/**
 * Decides whether this device should get the 3D road. Anything that asks for reduced motion or
 * data, lacks WebGL, or looks low powered gets the plain list instead.
 */
function chooseExperience(): { mode: Mode; quality: Quality } {
  const list = { mode: "list" as const, quality: "lite" as const };
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return list;
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  if (nav.connection?.saveData) return list;
  if ((nav.deviceMemory && nav.deviceMemory < 2) || (nav.hardwareConcurrency && nav.hardwareConcurrency < 4)) return list;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return list;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    return list;
  }
  const small = window.matchMedia("(max-width: 820px), (pointer: coarse)").matches;
  return { mode: "immersive", quality: small || (nav.deviceMemory !== undefined && nav.deviceMemory < 4) ? "lite" : "high" };
}

const lastStop = englishStops.length - 1;

/** The full text of a hoarding as list items (services include their description). */
const stopDetails = (stop: JourneyStop) => (stop.items ? stop.items.map((item) => `${item.title}: ${item.text}`) : stop.lines);

export function GhatJourney() {
  const { language } = useLanguage();
  const content = useContent();
  const text = useMessages(journeyMessages);
  const journeyStops = useMemo(() => buildJourneyStops(language, content, text), [language, content, text]);
  const ui = text.ui;
  const sectionRef = useRef<HTMLElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const introRef = useRef<HTMLDivElement>(null);
  const [experience, setExperience] = useState<{ mode: Mode; quality: Quality }>({ mode: "list", quality: "lite" });
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(-1);
  // Where each stop really is once the 3D scene has placed its hoardings.
  const stopsRef = useRef<JourneyStop[]>(englishStops);

  useEffect(() => {
    const chosen = chooseExperience();
    if (chosen.mode === "list") return;
    const frame = requestAnimationFrame(() => setExperience(chosen));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    const host = hostRef.current;
    if (experience.mode !== "immersive" || !section || !host) return;

    let journey: JourneyScene | null = null;
    let loading = false;
    let disposed = false;
    let visible = false;
    let shownStop = -1;
    let scrollFrame = 0;

    const progressNow = () => {
      const rect = section.getBoundingClientRect();
      return sectionProgress(rect.top, rect.height, window.innerHeight);
    };

    const onFrame = (progress: number) => {
      const stop = activeStopIndex(progress, stopsRef.current);
      if (stop !== shownStop) {
        shownStop = stop;
        setActive(stop);
      }
      const intro = introRef.current;
      if (intro) {
        const fade = Math.max(0, 1 - progress / 0.045);
        intro.style.setProperty("opacity", fade.toFixed(3));
        intro.style.setProperty("transform", `translate3d(0, ${((1 - fade) * -24).toFixed(1)}px, 0)`);
        intro.style.setProperty("visibility", fade === 0 ? "hidden" : "visible");
      }
    };

    const load = () => {
      if (loading) return;
      loading = true;
      import("./scene/create-journey-scene")
        .then(({ createJourneyScene }) => {
          if (disposed) return;
          journey = createJourneyScene({
            container: host,
            stops: journeyStops,
            quality: experience.quality,
            onFrame,
            onContextLost: () => setExperience({ mode: "list", quality: "lite" }),
          });
          const placed = journey.stopProgress;
          stopsRef.current = journeyStops.map((stop, index) => ({ ...stop, progress: placed[index] ?? stop.progress }));
          journey.setActive(visible);
          journey.setTarget(progressNow());
          setReady(true);
        })
        .catch(() => {
          if (!disposed) setExperience({ mode: "list", quality: "lite" });
        });
    };

    // Load the 3D code only when the visitor is within a screen of the section; pause it when off screen.
    const nearObserver = new IntersectionObserver(([entry]) => entry.isIntersecting && load(), { rootMargin: "100% 0px" });
    const visibleObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      journey?.setActive(visible);
      if (visible) journey?.setTarget(progressNow());
    });
    nearObserver.observe(section);
    visibleObserver.observe(section);

    // Normal page scrolling drives the coach; nothing intercepts the wheel or touch.
    const onScroll = () => {
      if (scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        if (visible) journey?.setTarget(progressNow());
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      disposed = true;
      nearObserver.disconnect();
      visibleObserver.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(scrollFrame);
      journey?.dispose();
      setReady(false);
    };
    // The hoardings are drawn with the page's language, so the scene is rebuilt when it changes.
  }, [experience, journeyStops]);

  const goToStop = (index: number) => {
    const section = sectionRef.current;
    if (!section) return;
    const top = section.getBoundingClientRect().top + window.scrollY;
    const travel = section.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + stopsRef.current[index].progress * travel + 2, behavior: "smooth" });
  };

  if (experience.mode === "list") {
    return (
      <section ref={sectionRef} id="journey" data-no-reveal aria-labelledby="journey-title" className={styles.list}>
        <div className={styles.listInner}>
          <p className={styles.eyebrow}>{ui.road}</p>
          <h2 id="journey-title" className={styles.listTitle}>{ui.title}</h2>
          <ol className={styles.listStops}>
            {journeyStops.map((stop, index) => (
              <li key={stop.id} className={styles.listStop}>
                <span className={styles.listMarker} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                <div className={styles.listCard}>
                  <p className={styles.stopEyebrow}>{stop.eyebrow}</p>
                  <h3 className={styles.stopTitle}>{stop.title}</h3>
                  <ul className={stop.items ? styles.stopItems : styles.stopLines}>{stopDetails(stop).map((line) => <li key={line}>{line}</li>)}</ul>
                  <Link href={stop.href} className={index === lastStop ? styles.primaryLink : styles.stopLink}>{stop.linkLabel} <span aria-hidden="true">→</span></Link>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    );
  }

  const current = active >= 0 ? journeyStops[active] : null;
  return (
    <section ref={sectionRef} id="journey" data-no-reveal aria-labelledby="journey-title" className={experience.quality === "lite" ? `${styles.immersive} ${styles.immersiveLite}` : styles.immersive}>
      <div className={styles.stage}>
        <div ref={hostRef} className={styles.canvas} />
        <div className={styles.vignette} aria-hidden="true" />
        {!ready && <div className={`${styles.loading} skeleton-shimmer`} role="status">{ui.loading}</div>}

        <div ref={introRef} className={styles.intro}>
          <p className={styles.eyebrow}>{ui.road}</p>
          <h2 id="journey-title" className={styles.introTitle}>{ui.title}</h2>
          <p className={styles.introHint}><i aria-hidden="true" /> {ui.hint}</p>
        </div>

        <div className={styles.caption} aria-live="polite">
          {current && (
            <div key={current.id} className={active === lastStop ? `${styles.captionCard} ${styles.captionFinal}` : styles.captionCard}>
              <p className={styles.stopEyebrow}>{current.eyebrow}</p>
              <h3 className={styles.captionTitle}>{current.title}</h3>
              {active === lastStop && <p className={styles.captionText}>{current.lines[0]}</p>}
              <div className={styles.captionActions}>
                <Link href={current.href} className={active === lastStop ? styles.primaryLink : styles.stopLink}>{current.linkLabel} <span aria-hidden="true">→</span></Link>
                {active === lastStop && <a href={`tel:${siteConfig.primaryContactNumber}`} className={styles.stopLink}>{ui.call(siteConfig.primaryContactNumber)}</a>}
              </div>
            </div>
          )}
        </div>

        <nav className={styles.stops} aria-label={ui.stopsNav}>
          <ol>
            {journeyStops.map((stop, index) => (
              <li key={stop.id}>
                <button type="button" onClick={() => goToStop(index)} aria-current={index === active ? "step" : undefined} className={index <= active ? `${styles.stopButton} ${styles.stopPassed}` : styles.stopButton}>
                  <span className={styles.stopLabel}>{stop.eyebrow}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </div>

      {/* The hoardings are drawn in 3D; this keeps their full text available to screen readers. */}
      <ol className="sr-only">
        {journeyStops.map((stop) => (
          <li key={stop.id}>
            <h3>{stop.title}</h3>
            <ul>{stopDetails(stop).map((line) => <li key={line}>{line}</li>)}</ul>
            <Link href={stop.href}>{stop.linkLabel}</Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

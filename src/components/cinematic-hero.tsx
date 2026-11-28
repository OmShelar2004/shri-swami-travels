"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { useLanguage } from "@/context/language-context";
import styles from "./cinematic-hero.module.css";

export function CinematicHero() {
  const { t } = useLanguage();
  const heroRef = useRef<HTMLElement>(null);
  const imageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hero = heroRef.current;
    const image = imageRef.current;
    if (!hero || !image || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const context = gsap.context(() => {
      const timeline = gsap.timeline({ defaults: { ease: "power3.out" } });
      timeline
        .fromTo(image, { scale: 1.14 }, { scale: 1.03, duration: 1.8, ease: "power2.out" })
        .fromTo("[data-hero-eyebrow]", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.55 }, "<0.15")
        .fromTo("[data-hero-title]", { opacity: 0, y: 54 }, { opacity: 1, y: 0, duration: 0.9 }, "<0.1")
        .fromTo("[data-hero-subtitle]", { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: 0.65 }, "<0.16")
        .fromTo("[data-hero-actions]", { opacity: 0, y: 20, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 0.65, ease: "back.out(1.35)" }, "<0.1")
        .fromTo("[data-hero-scroll]", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.55 }, "<0.12");
    }, hero);

    const canParallax = window.matchMedia("(min-width: 768px)").matches;
    const onPointerMove = (event: PointerEvent) => {
      if (!canParallax) return;
      const x = (event.clientX / window.innerWidth - 0.5) * 14;
      const y = (event.clientY / window.innerHeight - 0.5) * 10;
      gsap.to(image, { x, y, duration: 1.1, ease: "power2.out", overwrite: "auto" });
    };
    const onPointerLeave = () => gsap.to(image, { x: 0, y: 0, duration: 1.15, ease: "power2.out", overwrite: "auto" });

    hero.addEventListener("pointermove", onPointerMove);
    hero.addEventListener("pointerleave", onPointerLeave);
    return () => {
      hero.removeEventListener("pointermove", onPointerMove);
      hero.removeEventListener("pointerleave", onPointerLeave);
      context.revert();
    };
  }, []);

  return (
    <section ref={heroRef} className={styles.hero} aria-label="Shri Swami Travels introduction">
      <div ref={imageRef} className={styles.backdrop} aria-hidden="true">
        <Image src="/images/destinations/mahabaleshwar.png" alt="" fill priority sizes="100vw" className={styles.image} />
      </div>
      <div className={styles.overlay} aria-hidden="true" />
      <div className={styles.grain} aria-hidden="true" />

      <div className={styles.content}>
        <div className={styles.copy}>
          <p data-hero-eyebrow className={styles.eyebrow}>{t.hero.eyebrow}</p>
          <h1 data-hero-title className={styles.title}>{t.hero.title}</h1>
          <p data-hero-subtitle className={styles.subtitle}>{t.hero.subtitle}</p>
          <div data-hero-actions className={styles.actions}>
            <Link href="/destinations" className={styles.primaryCta}>Explore Destinations <span aria-hidden="true">↗</span></Link>
            <Link href="/contact" className={styles.secondaryCta}>Plan Your Trip <span aria-hidden="true">→</span></Link>
          </div>
        </div>
        <a data-hero-scroll className={styles.scroll} href="#services" aria-label="Scroll to services">
          <span>Scroll to discover</span><i aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}

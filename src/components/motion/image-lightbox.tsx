"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, ViewTransition, type MouseEvent } from "react";
import { useLanguage } from "@/context/language-context";
import styles from "./image-lightbox.module.css";

export type LightboxImage = { src: string; alt: string; caption: string };

/**
 * A photo that opens full screen when tapped. In the viewer: previous/next (buttons, arrow keys or
 * swipe), tap the photo to zoom in where you tapped, Esc or the close button to leave.
 * Uses the native <dialog>, so focus stays inside and the page behind cannot be used meanwhile.
 *
 * The trigger fills its (positioned) parent. `transitionName` lets a card on another page grow
 * into this photo during navigation.
 */
export function ImageLightbox({ images, startIndex = 0, transitionName, sizes, priority = false, imageClassName = "" }: {
  images: LightboxImage[];
  startIndex?: number;
  transitionName?: string;
  sizes: string;
  priority?: boolean;
  imageClassName?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(startIndex);
  const { t } = useLanguage();
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const touchStart = useRef<number | null>(null);
  const current = images[index] ?? images[0];
  const trigger = images[startIndex] ?? images[0];

  const go = useCallback((step: number) => {
    setZoom(null);
    setIndex((value) => (value + step + images.length) % images.length);
  }, [images.length]);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const onKey = (event: KeyboardEvent) => {
      if (!element.open) return;
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  function open() {
    setIndex(startIndex);
    setZoom(null);
    dialog.current?.showModal();
  }

  function toggleZoom(event: MouseEvent<HTMLButtonElement>) {
    if (zoom) return setZoom(null);
    const box = event.currentTarget.getBoundingClientRect();
    setZoom({ x: ((event.clientX - box.left) / box.width) * 100, y: ((event.clientY - box.top) / box.height) * 100 });
  }

  if (!trigger) return null;
  const triggerImage = (
    <Image src={trigger.src} alt={trigger.alt} fill priority={priority} sizes={sizes} className={`object-cover ${imageClassName}`} />
  );

  return (
    <>
      <button type="button" onClick={open} className={styles.trigger} aria-label={t.header.openPhoto(trigger.caption)}>
        {transitionName
          ? <ViewTransition name={transitionName} share="morph" default="none"><div className="absolute inset-0">{triggerImage}</div></ViewTransition>
          : triggerImage}
        <span className={styles.expandHint} aria-hidden="true">⤢ {t.header.viewFullScreen}</span>
      </button>

      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-label={t.header.photoPosition(current.caption, index + 1, images.length)}
        onClick={(event) => { if (event.target === dialog.current) dialog.current?.close(); }}
        onTouchStart={(event) => { touchStart.current = event.changedTouches[0]?.clientX ?? null; }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          const end = event.changedTouches[0]?.clientX;
          touchStart.current = null;
          if (!zoom && start !== null && end !== undefined && Math.abs(start - end) > 50) go(start > end ? 1 : -1);
        }}
      >
        <figure className={styles.figure}>
          <button type="button" className={`${styles.stage} ${zoom ? styles.zoomed : ""}`} onClick={toggleZoom}
            aria-label={zoom ? t.header.zoomOut : t.header.zoomIn}
            style={zoom ? { transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}>
            <Image key={current.src} src={current.src} alt={current.alt} fill sizes="100vw" className={styles.photo} />
          </button>
          <figcaption className={styles.caption}>
            <span>{current.caption}</span>
            {images.length > 1 && <span className={styles.count}>{index + 1} / {images.length}</span>}
          </figcaption>
        </figure>
        {images.length > 1 && (
          <>
            <button type="button" className={`${styles.nav} ${styles.previous}`} onClick={() => go(-1)} aria-label={t.header.previousPhoto}>←</button>
            <button type="button" className={`${styles.nav} ${styles.next}`} onClick={() => go(1)} aria-label={t.header.nextPhoto}>→</button>
          </>
        )}
        <button type="button" className={styles.close} onClick={() => dialog.current?.close()} aria-label={t.header.close}>✕</button>
      </dialog>
    </>
  );
}

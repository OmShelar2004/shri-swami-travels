"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { siteConfig } from "@/config/site";
import { HomeIcon, PhoneIcon, TicketIcon, UserCircleIcon, WhatsAppIcon } from "@/components/icons";
import { useLanguage } from "@/context/language-context";


const navigation = [
  { key: "tours", href: "/packages" },
  { key: "destinations", href: "/destinations" },
  { key: "fleet", href: "/fleet" },
  { key: "about", href: "/about" },
  { key: "contact", href: "/contact" },
] as const;

const accountLinks = [
  { key: "home", href: "/", Icon: HomeIcon },
  { key: "bookings", href: "/account/bookings", Icon: TicketIcon },
  { key: "account", href: "/login", Icon: UserCircleIcon },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const { language, setLanguage, t } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  // Close the menu when the page changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMenuOpen(false);
  }

  // Close the menu on Escape or a click outside the header.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [menuOpen]);

  const isActive = (href: string) => {
    if (href === "/packages") {
      return pathname === "/packages" || pathname.startsWith("/packages/");
    }
    return pathname === href;
  };

  return (
    <header ref={headerRef} className="sticky top-0 z-50 border-b border-slate-200 bg-white/95 shadow-xs backdrop-blur-md">
      {/* Top phone & info strip for tablets & desktops */}
      <div className="hidden border-b border-slate-100 bg-blue-950 px-5 py-1.5 text-xs text-white sm:block lg:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <p className="font-medium text-slate-200">{t.topStrip.message}</p>
          <div className="flex items-center gap-4 text-xs">
            <span className="text-slate-300">{t.topStrip.callLabel}</span>
            {siteConfig.contactNumbers.map((num) => (
              <a
                key={num}
                href={`tel:${num}`}
                className="font-bold tracking-wide text-amber-300 hover:underline"
              >
                {num}
              </a>
            ))}
            <a
              href={`https://wa.me/91${siteConfig.primaryContactNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white transition hover:bg-emerald-500"
            >
              <WhatsAppIcon className="h-3 w-3" /> {t.contactCta.whatsappBtn}
            </a>
          </div>
        </div>
      </div>

      {/* Main navigation */}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-5 lg:px-8">
        {/* Logo */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 whitespace-nowrap leading-none transition hover:opacity-90 sm:gap-2.5"
          onClick={() => setMenuOpen(false)}
        >
          <span className="grid h-9 w-9 place-items-center rounded-full bg-amber-400 text-base font-black sm:h-10 sm:w-10 sm:text-lg text-blue-950 shadow-xs">
            ✦
          </span>
          {/* The wordmark is the brand logo, so it stays in English in every language. */}
          <div lang="en">
            <span className="block text-[15px] font-black tracking-tight text-blue-950 sm:text-xl">
              SHRI SWAMI
            </span>
            <span className="mt-0.5 block text-[9px] font-bold tracking-[.32em] text-slate-700 sm:text-[10px]">
              TRAVELS
            </span>
          </div>
        </Link>

        {/* Desktop Navigation Links */}
        <nav aria-label={t.header.primaryNav} className="hidden items-center gap-3 whitespace-nowrap text-[13px] font-bold md:flex lg:gap-6 lg:text-sm">
          {navigation.map(({ key, href }) => {
            const display = t.nav[key];
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                className={`rounded-md px-2 py-1 transition ${
                  active
                    ? "text-blue-950 underline decoration-amber-400 decoration-2 underline-offset-6"
                    : "text-slate-700 hover:text-blue-950"
                }`}
              >
                {display}
              </Link>
            );
          })}

        </nav>

        {/* Desktop CTA / Mobile buttons */}
        {/* On phones the call button lives inside the menu, so this row fits small screens. */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          {/* Enquire button */}
          <Link
            href="/booking"
            className="hidden whitespace-nowrap rounded-md bg-amber-400 px-3 py-2 text-xs font-bold min-[360px]:inline-block sm:px-4 md:hidden lg:inline-block text-blue-950 shadow-xs transition hover:bg-amber-300 sm:text-sm"
          >
            {t.nav.enquireNow}
          </Link>
          {/* Language selector dropdown */}
          <select
            aria-label={t.header.selectLanguage}
            value={language}
            onChange={(e) => setLanguage(e.target.value as "en" | "hi" | "mr")}
            className="h-9 rounded-md border border-slate-300 bg-white px-1.5 text-xs font-bold text-blue-950 focus:outline-none focus:ring-2 focus:ring-amber-400 sm:px-2 sm:text-sm"
          >
            <option value="en">EN</option>
            <option value="hi">हिन्दी</option>
            <option value="mr">मराठी</option>
          </select>

          {/* Menu button (all screen sizes) */}
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            onClick={() => setMenuOpen((open) => !open)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 px-2.5 text-blue-950 transition hover:bg-slate-50"
          >
            <span aria-hidden="true" className="text-lg leading-none">{menuOpen ? "×" : "☰"}</span>
            {/* The word "Menu" shows where there is room; on phones and tablets only the icon shows. */}
            <span className="sr-only text-sm font-bold sm:not-sr-only md:sr-only lg:not-sr-only">{t.nav.menu}</span>
          </button>
        </div>
      </div>

      {/* Menu panel: a dropdown on desktop, a full-width drawer on phones */}
      {menuOpen && (
        <nav
          id="site-menu"
          aria-label={t.header.siteMenu}
          className="max-h-[calc(100svh-4.5rem)] overflow-y-auto overscroll-contain border-t border-slate-200 bg-white px-4 py-4 shadow-lg sm:px-5 md:absolute md:right-5 md:top-full md:mt-2 md:w-72 md:rounded-xl md:border md:px-3 md:py-3 lg:right-8"
        >
          <div className="grid gap-1">
            {accountLinks.map(({ key, href, Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMenuOpen(false)}
                  className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-bold transition ${
                    active ? "bg-amber-50 text-blue-950" : "text-slate-700 hover:bg-slate-50 hover:text-blue-950"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`grid h-9 w-9 place-items-center rounded-xl bg-linear-to-br shadow-xs ring-1 transition group-hover:scale-105 ${
                      active
                        ? "from-amber-300 to-amber-500 text-blue-950 ring-amber-400/60"
                        : "from-blue-900 to-blue-950 text-amber-300 ring-blue-950/10"
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  {t.nav[key]}
                </Link>
              );
            })}
          </div>

          {/* Shown only where the header has no room for the Enquire button: very small phones and tablets. */}
          <Link
            href="/booking"
            onClick={() => setMenuOpen(false)}
            className="mt-3 flex items-center justify-center rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-bold text-blue-950 min-[360px]:hidden md:flex lg:hidden"
          >
            {t.nav.enquireNow}
          </Link>

          <div className="mt-3 grid gap-1 border-t border-slate-100 pt-3 md:hidden">
            {navigation.map(({ key, href }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMenuOpen(false)}
                  className={`rounded-lg px-3 py-2 text-sm font-bold transition ${
                    active
                      ? "bg-amber-50 text-blue-950 border-l-4 border-amber-400"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {t.nav[key]}
                </Link>
              );
            })}
          </div>

          <div className="mt-4 border-t border-slate-100 pt-3 md:hidden">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              {t.nav.quickAssistance}
            </p>
            <div className="mt-2 flex flex-col gap-2">
              <a
                href={`tel:${siteConfig.primaryContactNumber}`}
                className="flex items-center justify-center gap-2 rounded-lg bg-blue-950 px-4 py-2.5 text-xs font-bold text-white"
              >
                <PhoneIcon className="h-3.5 w-3.5" /> {t.header.callNumber(siteConfig.primaryContactNumber)}
              </a>
              <a
                href={`https://wa.me/91${siteConfig.primaryContactNumber}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
              >
                <WhatsAppIcon className="h-3.5 w-3.5" /> {t.header.whatsappSupport}
              </a>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}

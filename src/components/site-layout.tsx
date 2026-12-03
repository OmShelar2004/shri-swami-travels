import { ViewTransition, type ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { FloatingWhatsApp } from "@/components/motion/floating-whatsapp";
import { ScrollProgress } from "@/components/motion/scroll-progress";

export function SiteLayout({ children }: { children: ReactNode }) {
  return <><ScrollProgress /><SiteHeader /><ViewTransition default="page">{children}</ViewTransition><SiteFooter /><FloatingWhatsApp /></>;
}

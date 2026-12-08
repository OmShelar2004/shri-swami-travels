"use client";

import { useLanguage } from "@/context/language-context";
import { WhatsAppIcon } from "@/components/icons";
import { siteConfig } from "@/config/site";
import styles from "./floating-whatsapp.module.css";

/** Round WhatsApp button fixed in the corner, with a gentle pulse every few seconds. */
export function FloatingWhatsApp() {
  const { t } = useLanguage();
  return (
    <a
      className={styles.button}
      href={`https://wa.me/91${siteConfig.primaryContactNumber}?text=${encodeURIComponent(t.header.whatsappMessage)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t.header.whatsappChat}
    >
      <span className={styles.pulse} aria-hidden="true" />
      <WhatsAppIcon className={styles.icon} />
      <span className={styles.label} aria-hidden="true">{t.header.whatsappShort}</span>
    </a>
  );
}

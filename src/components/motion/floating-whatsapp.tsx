import { WhatsAppIcon } from "@/components/icons";
import { siteConfig } from "@/config/site";
import styles from "./floating-whatsapp.module.css";

const message = "Hello Shri Swami Travels, I would like to enquire about a tour.";

/** Round WhatsApp button fixed in the corner, with a gentle pulse every few seconds. */
export function FloatingWhatsApp() {
  return (
    <a
      className={styles.button}
      href={`https://wa.me/91${siteConfig.primaryContactNumber}?text=${encodeURIComponent(message)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
    >
      <span className={styles.pulse} aria-hidden="true" />
      <WhatsAppIcon className={styles.icon} />
      <span className={styles.label} aria-hidden="true">Chat with us</span>
    </a>
  );
}

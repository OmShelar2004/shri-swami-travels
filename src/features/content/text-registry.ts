import { journeyMessages } from "@/features/journey/journey-stops";
import { listTextEntries, type TextEntry } from "@/i18n/editable";
import type { Localized } from "@/i18n/language";
import { bookingPageMessages } from "@/i18n/messages/booking-page";
import { contactMessages } from "@/i18n/messages/contact";
import { enquiryFormMessages } from "@/i18n/messages/enquiry-form";
import { faqMessages } from "@/i18n/messages/faq";
import { fleetMessages } from "@/i18n/messages/fleet";
import { homeMessages } from "@/i18n/messages/home";
import { legalMessages } from "@/i18n/messages/legal";
import { metaMessages } from "@/i18n/messages/meta";
import { packagesMessages } from "@/i18n/messages/packages";
import { translations } from "@/i18n/translations";

/**
 * Server-only (admin). The page text admins can reword, grouped as the admin sees it. Each id
 * matches the `editable("id", ...)` wrapper on the messages, which is what applies the edits.
 */
export const TEXT_GROUPS: { id: string; label: string; description: string; messages: Localized<unknown> }[] = [
  { id: "site", label: "Header, footer, home banner & About page", description: "Menu, footer, the big home page banner, services and the About page.", messages: translations },
  { id: "home", label: "Home page", description: "Sections on the home page below the banner.", messages: homeMessages },
  { id: "journey", label: "3D road boards (home page)", description: "The boards beside the road in the 3D journey.", messages: journeyMessages },
  { id: "tours", label: "Tours pages", description: "Headings and labels on the Tours list and each tour page (not the tours themselves).", messages: packagesMessages },
  { id: "fleet", label: "Fleet page", description: "Headings and labels on the Fleet page.", messages: fleetMessages },
  { id: "contact", label: "Contact page", description: "Contact page headings and text.", messages: contactMessages },
  { id: "enquiryPage", label: "Enquiry page", description: "The Enquire Now page around the form.", messages: bookingPageMessages },
  { id: "enquiryForm", label: "Enquiry form", description: "Labels, hints and messages in the enquiry form.", messages: enquiryFormMessages },
  { id: "faq", label: "FAQ page", description: "Questions and answers.", messages: faqMessages },
  { id: "legal", label: "Terms, privacy & policy pages", description: "Wording of the terms, privacy, cancellation and payment pages (not the published booking policy).", messages: legalMessages },
  { id: "meta", label: "Search engine titles", description: "Page titles and descriptions shown by Google and in browser tabs.", messages: metaMessages },
];

const KEY_PATTERN = /^[a-zA-Z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+$/;

export function textGroup(id: string) {
  return TEXT_GROUPS.find((group) => group.id === id) ?? null;
}

/** Every editable piece of text in a group (keys the database cannot store are left out). */
export function groupEntries(id: string): TextEntry[] {
  const group = textGroup(id);
  return group ? listTextEntries(group.id, group.messages).filter((entry) => KEY_PATTERN.test(entry.key)) : [];
}

/** The original wording for a key, or null if the key is not editable. */
export function findTextEntry(key: string): TextEntry | null {
  const group = textGroup(key.split(".")[0]);
  return group ? (groupEntries(group.id).find((entry) => entry.key === key) ?? null) : null;
}

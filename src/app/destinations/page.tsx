import type { Metadata } from "next";
import { DestinationSlider } from "@/components/destination-slider";
import { SiteLayout } from "@/components/site-layout";
import { defineMessages } from "@/i18n/language";
import { getLanguage, getMessages, getSiteContent } from "@/i18n/server";

const meta = defineMessages(
  {
    title: "Destinations",
    description: "Explore popular travel destinations across India, including hill stations, coastal escapes, pilgrimage tours, and city sightseeing.",
  },
  {
    title: "गंतव्य",
    description: "भारत के लोकप्रिय यात्रा गंतव्य देखें: हिल स्टेशन, समुद्री सैर, तीर्थयात्राएँ और शहर दर्शन।",
  },
  {
    title: "पर्यटनस्थळे",
    description: "भारतातील लोकप्रिय पर्यटनस्थळे पहा: हिल स्टेशन, समुद्रकिनारी सहली, तीर्थयात्रा आणि शहर दर्शन.",
  },
);

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages(meta);
  return { title: m.title, description: m.description, alternates: { canonical: "/destinations" } };
}

export default async function DestinationsPage() {
  const { destinationSlides } = await getSiteContent(await getLanguage());
  return (
    <SiteLayout>
      <main>
        <DestinationSlider slides={destinationSlides} />
      </main>
    </SiteLayout>
  );
}

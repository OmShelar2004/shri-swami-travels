import { DestinationSlider } from "@/components/destination-slider";
import { SiteLayout } from "@/components/site-layout";
import { destinationSlides } from "@/config/content";

export const metadata: Metadata = {
  title: "Destinations",
  description: "Explore popular travel destinations across India, including hill stations, coastal escapes, pilgrimage tours, and city sightseeing.",
  alternates: { canonical: "/destinations" },
};

export default function DestinationsPage() {
  return (
    <SiteLayout>
      <main>
        <DestinationSlider slides={destinationSlides} />
      </main>
    </SiteLayout>
  );
}
import type { Metadata } from "next";

import { EnquiryPageView } from "@/components/booking/enquiry-page-view";
import { findSiteTour } from "@/features/bookings/site-tours";

/** The Enquire Now page. /booking?tour=goa opens it with that tour already chosen. */
export default async function BookingPage({ searchParams }: { searchParams: Promise<{ tour?: string | string[] }> }) {
  const { tour } = await searchParams;
  const slug = typeof tour === "string" && /^[a-z0-9-]{2,80}$/.test(tour) ? tour : null;
  const selected = slug ? await findSiteTour(slug) : null;
  return <EnquiryPageView initialSelection={selected?.title ?? ""} />;
}

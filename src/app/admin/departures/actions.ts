"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminAction, type AdminSession } from "@/features/admin/admin-session";
import { departureErrorMessage, parseDepartureForm } from "@/features/admin/departure-form";
import { formatIstDateTime } from "@/features/bookings/format";
import { findSiteTour } from "@/features/bookings/site-tours";
import type { ActionState } from "@/features/policies/policy-model";

/** Group departure dates. Any admin may use these, like tour prices; the database checks again. */

const failed = (message: string, errors?: string[]): ActionState => ({ status: "error", message, errors });

async function adminOrNull(): Promise<AdminSession | null> {
  try {
    return await requireAdminAction("STAFF");
  } catch {
    return null;
  }
}

const signInAgain = "Your admin session has ended. Please sign in again.";

function refresh() {
  revalidatePath("/admin/departures");
  revalidatePath("/admin");
}

export async function addDepartureAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const session = await adminOrNull();
  if (!session) return failed(signInAgain);
  const parsed = parseDepartureForm(formData, new Date());
  if ("errors" in parsed) return failed("Some details need fixing before the date can be added:", parsed.errors);
  const { departure } = parsed;
  const tour = await findSiteTour(departure.slug);
  if (!tour) return failed("This tour is hidden or no longer on the website. Choose another tour.");

  const { error } = await session.supabase.rpc("admin_add_group_departure", {
    p_package: tour,
    p_departure_at: departure.departureAt,
    p_return_at: departure.returnAt,
    p_booking_cutoff_at: departure.bookingCutoffAt,
    p_total_seats: departure.totalSeats,
    p_adult_price_paise: departure.adultPricePaise,
    p_child_price_paise: departure.childPricePaise,
    p_pickup_information: departure.pickupInformation,
  });
  if (error) return failed(departureErrorMessage(error));
  refresh();
  return { status: "success", message: `Added: ${tour.title}, ${formatIstDateTime(departure.departureAt)}, ${departure.totalSeats} seats.` };
}

export async function setDepartureOpenAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const session = await adminOrNull();
  if (!session) return failed(signInAgain);
  const id = z.uuid().safeParse(formData.get("departureId"));
  const open = formData.get("open");
  if (!id.success || (open !== "true" && open !== "false")) return failed("This date could not be identified. Reload the page.");

  const { error } = await session.supabase.rpc("admin_set_departure_open", { p_departure_id: id.data, p_open: open === "true" });
  if (error) return failed(departureErrorMessage(error));
  refresh();
  return { status: "success", message: open === "true" ? "Open for booking." : "Closed for new bookings." };
}

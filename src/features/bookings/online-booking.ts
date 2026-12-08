/**
 * Online booking stays off until payment collection (Milestone 4) is live, because an
 * unpaid booking only holds seats for a few minutes (set in the policy). Set NEXT_PUBLIC_ONLINE_BOOKING_ENABLED=true
 * in a development or test environment to try the booking flow. The booking API enforces
 * this flag too, so seats cannot be held through the API while it is off.
 */
export function isOnlineBookingEnabled() {
  return process.env.NEXT_PUBLIC_ONLINE_BOOKING_ENABLED === "true";
}

-- Admin dashboard (read-only): let active admins read seat counts per departure.
-- Seats still change only through the booking and cancellation database functions;
-- this adds no write access. Every other table the dashboard reads already allows admins.
create policy "admins can read departure inventory" on public.departure_inventory
  for select using (public.is_admin());

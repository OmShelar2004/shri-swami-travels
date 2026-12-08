-- Policy management: versioned, admin-configurable payment, cancellation and refund policies.
-- Apply after 20261203010000_policy_management_statuses.sql.
--
-- Design (see docs/policy-management.md):
-- * A policy version is a complete bundle (payment + cancellation + refund rules) for one scope:
--   GLOBAL, one PACKAGE, or one DEPARTURE. Precedence: departure > package > global.
-- * Versions start as DRAFT, are published by an OWNER admin, and are then frozen. Changes always
--   create a new version. Published versions in the same scope can never overlap in time.
-- * Every new booking stores a copy of the exact policy the customer accepted
--   (booking_policy_snapshots). Existing bookings never read the latest policy.
-- * All writes go through SECURITY DEFINER functions that check the caller's admin role.
--   Browser roles have no direct write access to any policy, cancellation or refund table.
begin;

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

-- 1. Admin roles ------------------------------------------------------------------
-- STAFF: create and edit drafts, review cancellations, record refund processing.
-- OWNER: everything STAFF can do, plus publish/archive policies, approve or reject
--        cancellation refunds and start company-initiated cancellations.
create type public.admin_role as enum ('STAFF', 'OWNER');
alter table public.admin_users add column role public.admin_role not null default 'STAFF';

create or replace function public.is_owner_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid() and is_active and role = 'OWNER');
$$;

-- 2. Policy versions --------------------------------------------------------------
create type public.policy_scope as enum ('GLOBAL', 'PACKAGE', 'DEPARTURE');
create type public.policy_version_status as enum ('DRAFT', 'PUBLISHED', 'ARCHIVED');
create type public.cancellation_rule_outcome as enum ('REFUND_PERCENT', 'MANUAL_REVIEW');
create type public.cancellation_initiator as enum ('CUSTOMER', 'COMPANY');

create table public.policy_versions (
  id uuid primary key default gen_random_uuid(),
  scope public.policy_scope not null,
  package_id uuid references public.tour_packages(id) on delete restrict,
  departure_id uuid references public.package_departures(id) on delete restrict,
  version_number integer not null check (version_number > 0),
  status public.policy_version_status not null default 'DRAFT',
  title text not null check (char_length(title) between 3 and 160),
  change_summary text not null default '' check (char_length(change_summary) <= 4000),
  additional_terms text check (additional_terms is null or char_length(additional_terms) <= 20000),
  effective_from timestamptz,
  effective_until timestamptz,
  approval_note text check (approval_note is null or char_length(approval_note) <= 2000),
  published_document jsonb check (published_document is null or jsonb_typeof(published_document) = 'object'),
  document_sha256 text check (document_sha256 is null or document_sha256 ~ '^[a-f0-9]{64}$'),
  based_on_version_id uuid references public.policy_versions(id) on delete restrict,
  created_by uuid references public.profiles(id) on delete set null,
  published_by uuid references public.profiles(id) on delete set null,
  published_at timestamptz,
  archived_by uuid references public.profiles(id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((scope = 'GLOBAL' and package_id is null and departure_id is null)
      or (scope = 'PACKAGE' and package_id is not null and departure_id is null)
      or (scope = 'DEPARTURE' and departure_id is not null and package_id is null)),
  check (effective_until is null or effective_from is null or effective_until >= effective_from),
  check (status <> 'PUBLISHED' or (effective_from is not null and published_at is not null
                                   and published_document is not null and document_sha256 is not null)),
  check (status <> 'ARCHIVED' or archived_at is not null),
  -- Two published versions of the same scope can never be in force at the same moment.
  constraint policy_versions_no_overlap exclude using gist (
    (coalesce(departure_id, package_id, '00000000-0000-0000-0000-000000000000'::uuid)) with =,
    (tstzrange(effective_from, effective_until, '[)')) with &&
  ) where (status = 'PUBLISHED')
);
create unique index policy_versions_scope_number_idx on public.policy_versions
  (scope, (coalesce(departure_id, package_id, '00000000-0000-0000-0000-000000000000'::uuid)), version_number);
create index policy_versions_status_scope_idx on public.policy_versions (status, scope);

-- 3. Rules (one bundle per version) ---------------------------------------------------
create table public.payment_policy_rules (
  policy_version_id uuid primary key references public.policy_versions(id) on delete restrict,
  full_payment_enabled boolean not null default true,
  advance_payment_enabled boolean not null default true,
  advance_payment_percent smallint not null default 30 check (advance_payment_percent between 1 and 99),
  balance_due_days_before_departure smallint not null default 7 check (balance_due_days_before_departure between 0 and 365),
  -- Bookings made this close to departure (or closer) must pay in full.
  full_payment_required_within_days smallint not null default 7 check (full_payment_required_within_days between 0 and 365),
  hold_duration_minutes smallint not null default 10 check (hold_duration_minutes between 1 and 60),
  -- Only behaviour the system actually implements is allowed.
  hold_expiry_behavior text not null default 'RELEASE_SEATS_AND_EXPIRE_BOOKING'
    check (hold_expiry_behavior = 'RELEASE_SEATS_AND_EXPIRE_BOOKING'),
  payment_timeout_behavior text not null default 'EXPIRE_UNPAID_BOOKING'
    check (payment_timeout_behavior = 'EXPIRE_UNPAID_BOOKING'),
  currency char(3) not null default 'INR' check (currency = 'INR'),
  business_timezone text not null default 'Asia/Kolkata' check (business_timezone = 'Asia/Kolkata'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (full_payment_enabled or advance_payment_enabled),
  -- The balance can never fall due before the point where advance payment stops being offered.
  check (full_payment_required_within_days >= balance_due_days_before_departure)
);

create table public.cancellation_policy_rules (
  id uuid primary key default gen_random_uuid(),
  policy_version_id uuid not null references public.policy_versions(id) on delete restrict,
  min_days_before_departure smallint not null check (min_days_before_departure between 0 and 3650),
  max_days_before_departure smallint check (max_days_before_departure is null or max_days_before_departure >= min_days_before_departure),
  outcome public.cancellation_rule_outcome not null,
  -- Manual review never carries a percentage: no refund amount is invented for it.
  refund_percent smallint check (refund_percent between 0 and 100),
  created_at timestamptz not null default now(),
  check ((outcome = 'REFUND_PERCENT') = (refund_percent is not null)),
  unique (policy_version_id, min_days_before_departure)
);

-- The checks marked "protection" apply to every scope, so no package or departure
-- override can remove them.
create table public.refund_policy_rules (
  policy_version_id uuid primary key references public.policy_versions(id) on delete restrict,
  admin_approval_required boolean not null default true check (admin_approval_required),            -- protection
  -- Informational estimate shown to customers; never a guaranteed banking timeline. Null = not stated.
  processing_target_business_days smallint check (processing_target_business_days between 1 and 90),
  prefer_original_payment_method boolean not null default true check (prefer_original_payment_method), -- protection
  company_cancellation_full_refund_option boolean not null default true
    check (company_cancellation_full_refund_option),                                                    -- protection
  company_cancellation_alternative_offer_allowed boolean not null default true,
  customer_notes text check (customer_notes is null or char_length(customer_notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Booking policy snapshots (what the customer accepted) ----------------------------
create table public.booking_policy_snapshots (
  booking_id uuid primary key references public.bookings(id) on delete restrict,
  policy_version_id uuid not null references public.policy_versions(id) on delete restrict,
  policy_scope public.policy_scope not null,
  policy_version_number integer not null,
  payment_policy jsonb not null check (jsonb_typeof(payment_policy) = 'object'),
  cancellation_policy jsonb not null check (jsonb_typeof(cancellation_policy) = 'object'),
  refund_policy jsonb not null check (jsonb_typeof(refund_policy) = 'object'),
  policy_document jsonb not null check (jsonb_typeof(policy_document) = 'object'),
  policy_document_sha256 text not null check (policy_document_sha256 ~ '^[a-f0-9]{64}$'),
  accepted_at timestamptz not null,
  accepted_by uuid not null,  -- customer id; no foreign key so the record outlives profile deletion
  acceptance_method text not null check (acceptance_method = 'CHECKOUT_CHECKBOX'),
  created_at timestamptz not null default now()
);
create index booking_policy_snapshots_version_idx on public.booking_policy_snapshots (policy_version_id);

-- 5. Audit log for policy changes -----------------------------------------------------
create table public.policy_change_logs (
  id bigint generated always as identity primary key,
  policy_version_id uuid not null references public.policy_versions(id) on delete restrict,
  action text not null check (action in ('DRAFT_CREATED', 'DRAFT_UPDATED', 'PUBLISHED', 'SUPERSEDED', 'ARCHIVED')),
  actor_id uuid,  -- no foreign key: audit rows are never rewritten
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now()
);
create index policy_change_logs_version_idx on public.policy_change_logs (policy_version_id, created_at desc);

-- 6. Cancellation requests and refunds: extend the existing tables ------------------------
alter table public.cancellation_requests
  add column initiated_by public.cancellation_initiator not null default 'CUSTOMER',
  add column request_received_at timestamptz not null default now(),
  add column booking_status_before public.booking_status,
  add column policy_version_id uuid references public.policy_versions(id) on delete restrict,
  add column calculation jsonb not null default '{}'::jsonb check (jsonb_typeof(calculation) = 'object'),
  add column proposed_refund_amount_paise bigint check (proposed_refund_amount_paise >= 0),
  add column requires_manual_review boolean not null default false,
  add column alternative_departure_id uuid references public.package_departures(id) on delete restrict,
  add column customer_decision text check (customer_decision in ('FULL_REFUND', 'ACCEPT_ALTERNATIVE')),
  add column customer_decision_note text check (customer_decision_note is null or char_length(customer_decision_note) <= 2000),
  add column customer_decided_at timestamptz,
  add column customer_decision_recorded_by uuid,
  add constraint cancellation_manual_review_has_no_proposal
    check (not requires_manual_review or proposed_refund_amount_paise is null),
  add constraint cancellation_alternative_only_for_company
    check (alternative_departure_id is null or initiated_by = 'COMPANY');
create unique index cancellation_requests_one_open_per_booking_idx on public.cancellation_requests (booking_id)
  where status in ('REQUESTED', 'AWAITING_CUSTOMER_DECISION', 'APPROVED', 'PROCESSING');

-- Security fix: this policy let a customer insert a request with any status or refund amount.
-- Customers now request cancellations only through request_booking_cancellation().
drop policy if exists "customers can request their own cancellation" on public.cancellation_requests;

alter table public.refunds
  add column created_by uuid,
  add column completed_at timestamptz,
  add constraint refunds_status_allowed check (status in ('PENDING', 'REFUNDED', 'FAILED')),
  add constraint refunds_completed_has_reference check (status <> 'REFUNDED' or (provider_refund_id is not null and completed_at is not null)),
  add constraint refunds_failed_has_reason check (status <> 'FAILED' or failure_reason is not null);
create index refunds_cancellation_request_idx on public.refunds (cancellation_request_id);

-- 7. Immutability guards ----------------------------------------------------------------
-- Published versions are frozen. The only changes allowed are closing a version in the
-- future (when a newer version supersedes it) and archiving it.
create or replace function public.guard_policy_version_changes()
returns trigger language plpgsql set search_path = public as $$
declare movable constant text[] := array['status', 'effective_until', 'archived_at', 'archived_by', 'updated_at',
                                         'created_by', 'published_by'];
begin
  if tg_op = 'DELETE' then
    raise exception 'SST_POLICY_IMMUTABLE: policy versions are never deleted; archive a draft instead';
  end if;
  if old.status = 'DRAFT' then return new; end if;
  if old.status = 'ARCHIVED' then raise exception 'SST_POLICY_IMMUTABLE: archived versions cannot change'; end if;

  -- old.status = 'PUBLISHED'
  if (to_jsonb(new) - movable) is distinct from (to_jsonb(old) - movable)
     or new.status not in ('PUBLISHED', 'ARCHIVED')
     or (new.created_by is distinct from old.created_by and new.created_by is not null)
     or (new.published_by is distinct from old.published_by and new.published_by is not null) then
    raise exception 'SST_POLICY_IMMUTABLE: published versions cannot be edited; create a new version';
  end if;
  if new.effective_until is distinct from old.effective_until
     and (new.effective_until is null or new.effective_until < now()
          or (old.effective_until is not null and new.effective_until >= old.effective_until)) then
    raise exception 'SST_POLICY_IMMUTABLE: a published version can only be closed from now on, never reopened or backdated';
  end if;
  if new.status = 'ARCHIVED' and new.archived_at is null then
    raise exception 'SST_POLICY_IMMUTABLE: archiving needs a timestamp';
  end if;
  return new;
end;
$$;
create trigger policy_versions_guard before update or delete on public.policy_versions
  for each row execute function public.guard_policy_version_changes();
create trigger policy_versions_updated_at before update on public.policy_versions
  for each row execute function public.set_updated_at();

-- Rules can only be added, changed or removed while their version is a draft.
create or replace function public.guard_policy_rule_changes()
returns trigger language plpgsql set search_path = public as $$
declare version_id uuid; version_status public.policy_version_status;
begin
  if tg_op = 'DELETE' then version_id := old.policy_version_id; else version_id := new.policy_version_id; end if;
  if tg_op = 'UPDATE' and new.policy_version_id is distinct from old.policy_version_id then
    raise exception 'SST_POLICY_IMMUTABLE: rules cannot move between versions';
  end if;
  select status into version_status from public.policy_versions where id = version_id;
  if version_status is distinct from 'DRAFT' then
    raise exception 'SST_POLICY_IMMUTABLE: rules of a published or archived version cannot change';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger payment_policy_rules_guard before insert or update or delete on public.payment_policy_rules
  for each row execute function public.guard_policy_rule_changes();
create trigger cancellation_policy_rules_guard before insert or update or delete on public.cancellation_policy_rules
  for each row execute function public.guard_policy_rule_changes();
create trigger refund_policy_rules_guard before insert or update or delete on public.refund_policy_rules
  for each row execute function public.guard_policy_rule_changes();
create trigger payment_policy_rules_updated_at before update on public.payment_policy_rules
  for each row execute function public.set_updated_at();
create trigger refund_policy_rules_updated_at before update on public.refund_policy_rules
  for each row execute function public.set_updated_at();

-- Append-only tables. TG_ARGV[0] optionally names one column that may be cleared to null
-- (an "on delete set null" foreign key) without touching anything else.
create or replace function public.prevent_audit_changes()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and tg_nargs = 1
     and (to_jsonb(new) - tg_argv[0]) = (to_jsonb(old) - tg_argv[0])
     and to_jsonb(new) -> tg_argv[0] = 'null'::jsonb then
    return new;
  end if;
  raise exception 'SST_APPEND_ONLY: % rows cannot be changed or deleted', tg_table_name;
end;
$$;
create trigger booking_policy_snapshots_append_only before update or delete on public.booking_policy_snapshots
  for each row execute function public.prevent_audit_changes();
create trigger policy_change_logs_append_only before update or delete on public.policy_change_logs
  for each row execute function public.prevent_audit_changes();
create trigger admin_activity_logs_append_only before update or delete on public.admin_activity_logs
  for each row execute function public.prevent_audit_changes('actor_id');

-- The calculation, and the admin decision once made, are permanent.
create or replace function public.guard_cancellation_request_changes()
returns trigger language plpgsql set search_path = public as $$
declare frozen constant text[] := array['booking_id', 'initiated_by', 'request_received_at', 'booking_status_before',
  'policy_version_id', 'calculation', 'proposed_refund_amount_paise', 'requires_manual_review', 'request_reason',
  'alternative_departure_id'];
  col text;
begin
  if tg_op = 'DELETE' then raise exception 'SST_APPEND_ONLY: cancellation requests are never deleted'; end if;
  foreach col in array frozen loop
    if to_jsonb(new) -> col is distinct from to_jsonb(old) -> col then
      raise exception 'SST_CANCELLATION_IMMUTABLE: % cannot change after the request is recorded', col;
    end if;
  end loop;
  if old.reviewed_at is not null and (new.reviewed_at is distinct from old.reviewed_at
      or new.approved_refund_amount_paise is distinct from old.approved_refund_amount_paise
      or new.review_reason is distinct from old.review_reason) then
    raise exception 'SST_CANCELLATION_IMMUTABLE: the admin decision cannot change';
  end if;
  if old.customer_decided_at is not null and (new.customer_decision is distinct from old.customer_decision
      or new.customer_decided_at is distinct from old.customer_decided_at) then
    raise exception 'SST_CANCELLATION_IMMUTABLE: the customer decision cannot change';
  end if;
  if old.status in ('REJECTED', 'COMPLETED') and new.status is distinct from old.status then
    raise exception 'SST_CANCELLATION_IMMUTABLE: the request is closed';
  end if;
  return new;
end;
$$;
create trigger cancellation_requests_guard before update or delete on public.cancellation_requests
  for each row execute function public.guard_cancellation_request_changes();

create or replace function public.guard_refund_changes()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then raise exception 'SST_APPEND_ONLY: refunds are never deleted'; end if;
  if new.payment_id is distinct from old.payment_id or new.amount_paise is distinct from old.amount_paise
     or new.cancellation_request_id is distinct from old.cancellation_request_id
     or new.approved_at is distinct from old.approved_at
     or (new.approved_by is distinct from old.approved_by and new.approved_by is not null) then
    raise exception 'SST_REFUND_IMMUTABLE: refund amount and approval cannot change';
  end if;
  if old.status in ('REFUNDED', 'FAILED') and (new.status is distinct from old.status
      or new.provider_refund_id is distinct from old.provider_refund_id or new.completed_at is distinct from old.completed_at) then
    raise exception 'SST_REFUND_IMMUTABLE: the refund is final';
  end if;
  return new;
end;
$$;
create trigger refunds_guard before update or delete on public.refunds
  for each row execute function public.guard_refund_changes();

-- 8. Reading policies -------------------------------------------------------------------
-- Human- and machine-readable copy of a version, frozen into the version when it is published.
create or replace function public.policy_document(p_version_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'policyVersionId', v.id, 'scope', v.scope, 'packageId', v.package_id, 'departureId', v.departure_id,
    'versionNumber', v.version_number, 'title', v.title, 'effectiveFrom', v.effective_from,
    'additionalTerms', v.additional_terms,
    'payment', jsonb_build_object(
      'fullPaymentEnabled', p.full_payment_enabled, 'advancePaymentEnabled', p.advance_payment_enabled,
      'advancePaymentPercent', p.advance_payment_percent,
      'balanceDueDaysBeforeDeparture', p.balance_due_days_before_departure,
      'fullPaymentRequiredWithinDays', p.full_payment_required_within_days,
      'holdDurationMinutes', p.hold_duration_minutes, 'holdExpiryBehavior', p.hold_expiry_behavior,
      'paymentTimeoutBehavior', p.payment_timeout_behavior, 'currency', p.currency,
      'businessTimezone', p.business_timezone, 'roundingRule', 'ADVANCE_CEIL_TO_PAISE_BALANCE_IS_REMAINDER'),
    'cancellation', jsonb_build_object(
      'dayCounting', 'ASIA_KOLKATA_CALENDAR_DAYS_BEFORE_DEPARTURE', 'refundBase', 'AMOUNT_PAID',
      'refundRounding', 'CEIL_TO_PAISE', 'adminReviewRequired', true,
      'tiers', coalesce((select jsonb_agg(jsonb_build_object(
          'minDaysBeforeDeparture', c.min_days_before_departure, 'maxDaysBeforeDeparture', c.max_days_before_departure,
          'outcome', c.outcome, 'refundPercent', c.refund_percent) order by c.min_days_before_departure desc)
        from public.cancellation_policy_rules c where c.policy_version_id = v.id), '[]'::jsonb)),
    'refund', jsonb_build_object(
      'adminApprovalRequired', r.admin_approval_required,
      'processingTargetBusinessDays', r.processing_target_business_days, 'processingTargetIsEstimate', true,
      'preferOriginalPaymentMethod', r.prefer_original_payment_method,
      'companyCancellationFullRefundOption', r.company_cancellation_full_refund_option,
      'companyCancellationAlternativeOfferAllowed', r.company_cancellation_alternative_offer_allowed,
      'travelCreditNeverForced', true, 'customerNotes', r.customer_notes))
  from public.policy_versions v
  left join public.payment_policy_rules p on p.policy_version_id = v.id
  left join public.refund_policy_rules r on r.policy_version_id = v.id
  where v.id = p_version_id;
$$;

-- Reasons a draft cannot be published yet (empty array = ready).
create or replace function public.policy_validation_errors(p_version_id uuid)
returns text[] language plpgsql stable security definer set search_path = public as $$
declare
  errors text[] := '{}';
  tier record;
  expected integer := 0;
  open_ended boolean := false;
  tier_count integer := 0;
begin
  -- Runs with owner rights, so only admins may look at (possibly unpublished) versions.
  if not public.is_admin() then raise exception 'SST_FORBIDDEN'; end if;
  if not exists (select 1 from public.payment_policy_rules where policy_version_id = p_version_id) then
    errors := array_append(errors, 'Payment rules are missing.');
  end if;
  if not exists (select 1 from public.refund_policy_rules where policy_version_id = p_version_id) then
    errors := array_append(errors, 'Refund rules are missing.');
  end if;
  for tier in select * from public.cancellation_policy_rules where policy_version_id = p_version_id
              order by min_days_before_departure loop
    tier_count := tier_count + 1;
    if open_ended or tier.min_days_before_departure <> expected then
      errors := array_append(errors, format(
        'Cancellation windows must start at 0 days and follow on with no gaps or overlaps (expected a window starting at %s days).', expected));
      exit;
    end if;
    if tier.max_days_before_departure is null then open_ended := true;
    else expected := tier.max_days_before_departure + 1; end if;
  end loop;
  if tier_count = 0 then
    errors := array_append(errors, 'Add at least one cancellation window.');
  elsif not open_ended and cardinality(errors) = 0 then
    errors := array_append(errors, 'The last cancellation window must have no upper limit (for example "30 days or more").');
  end if;
  return errors;
end;
$$;

-- The published version that applies to a departure (or package, or the global default) at a moment.
-- Precedence: departure-specific > package-specific > global default.
create or replace function public.resolve_policy_version(p_package_id uuid, p_departure_id uuid, p_at timestamptz default now())
returns table (policy_version_id uuid, scope public.policy_scope, version_number integer,
               effective_from timestamptz, effective_until timestamptz, document jsonb, document_sha256 text)
language sql stable security definer set search_path = public as $$
  with target as (
    select p_departure_id as departure_id,
           case when p_departure_id is not null
                then (select d.package_id from public.package_departures d where d.id = p_departure_id)
                else p_package_id end as package_id
  )
  select v.id, v.scope, v.version_number, v.effective_from, v.effective_until, v.published_document, v.document_sha256
  from public.policy_versions v, target t
  where v.status = 'PUBLISHED' and v.effective_from <= p_at and (v.effective_until is null or v.effective_until > p_at)
    and ((v.scope = 'DEPARTURE' and v.departure_id = t.departure_id)
      or (v.scope = 'PACKAGE' and v.package_id = t.package_id)
      or v.scope = 'GLOBAL')
  order by case v.scope when 'DEPARTURE' then 1 when 'PACKAGE' then 2 else 3 end
  limit 1;
$$;

-- The same lookup for many departures at once (booking page). Server-only (service role).
create or replace function public.resolve_departure_policies(p_departure_ids uuid[], p_at timestamptz default now())
returns table (departure_id uuid, policy_version_id uuid, document jsonb)
language sql stable security definer set search_path = public as $$
  select d.id, r.policy_version_id, r.document
  from unnest(p_departure_ids) as d(id)
  cross join lateral public.resolve_policy_version(null, d.id, p_at) r;
$$;

-- 9. Admin: drafts, publishing, archiving -----------------------------------------------
create or replace function public.admin_create_policy_draft(
  p_scope public.policy_scope, p_package_id uuid, p_departure_id uuid,
  p_title text, p_change_summary text, p_copy_from_version_id uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  new_id uuid := gen_random_uuid();
  scope_key uuid := coalesce(p_departure_id, p_package_id, '00000000-0000-0000-0000-000000000000'::uuid);
  next_number integer;
begin
  if not public.is_admin() then raise exception 'SST_FORBIDDEN'; end if;
  if p_copy_from_version_id is not null
     and not exists (select 1 from public.policy_versions where id = p_copy_from_version_id) then
    raise exception 'SST_POLICY_NOT_FOUND';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('policy-scope:' || scope_key::text, 0));
  select coalesce(max(version_number), 0) + 1 into next_number from public.policy_versions
    where scope = p_scope and coalesce(departure_id, package_id, '00000000-0000-0000-0000-000000000000'::uuid) = scope_key;

  insert into public.policy_versions (id, scope, package_id, departure_id, version_number, title, change_summary,
                                      additional_terms, based_on_version_id, created_by)
  select new_id, p_scope, p_package_id, p_departure_id, next_number, trim(p_title), coalesce(trim(p_change_summary), ''),
         (select additional_terms from public.policy_versions where id = p_copy_from_version_id),
         p_copy_from_version_id, actor;

  if p_copy_from_version_id is not null then
    insert into public.payment_policy_rules (policy_version_id, full_payment_enabled, advance_payment_enabled,
      advance_payment_percent, balance_due_days_before_departure, full_payment_required_within_days, hold_duration_minutes)
    select new_id, full_payment_enabled, advance_payment_enabled, advance_payment_percent,
           balance_due_days_before_departure, full_payment_required_within_days, hold_duration_minutes
    from public.payment_policy_rules where policy_version_id = p_copy_from_version_id;
    insert into public.refund_policy_rules (policy_version_id, processing_target_business_days,
      company_cancellation_alternative_offer_allowed, customer_notes)
    select new_id, processing_target_business_days, company_cancellation_alternative_offer_allowed, customer_notes
    from public.refund_policy_rules where policy_version_id = p_copy_from_version_id;
    insert into public.cancellation_policy_rules (policy_version_id, min_days_before_departure,
      max_days_before_departure, outcome, refund_percent)
    select new_id, min_days_before_departure, max_days_before_departure, outcome, refund_percent
    from public.cancellation_policy_rules where policy_version_id = p_copy_from_version_id;
  end if;
  -- Anything not copied starts from the business-approved defaults (no cancellation windows).
  insert into public.payment_policy_rules (policy_version_id) values (new_id) on conflict do nothing;
  insert into public.refund_policy_rules (policy_version_id) values (new_id) on conflict do nothing;

  insert into public.policy_change_logs (policy_version_id, action, actor_id, details)
    values (new_id, 'DRAFT_CREATED', actor, jsonb_build_object('copiedFrom', p_copy_from_version_id));
  return new_id;
end;
$$;

-- p_changes keys (all optional): title, changeSummary, additionalTerms,
-- payment {fullPaymentEnabled, advancePaymentEnabled, advancePaymentPercent,
--          balanceDueDaysBeforeDeparture, fullPaymentRequiredWithinDays, holdDurationMinutes},
-- refund {processingTargetBusinessDays, companyCancellationAlternativeOfferAllowed, customerNotes},
-- cancellationTiers [{minDaysBeforeDeparture, maxDaysBeforeDeparture, outcome, refundPercent}] (replaces all).
create or replace function public.admin_update_policy_draft(p_version_id uuid, p_changes jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  version_row public.policy_versions%rowtype;
  pay jsonb := p_changes -> 'payment';
  ref jsonb := p_changes -> 'refund';
begin
  if not public.is_admin() then raise exception 'SST_FORBIDDEN'; end if;
  if jsonb_typeof(p_changes) is distinct from 'object' then raise exception 'SST_INVALID_REQUEST'; end if;
  select * into version_row from public.policy_versions where id = p_version_id for update;
  if not found then raise exception 'SST_POLICY_NOT_FOUND'; end if;
  if version_row.status <> 'DRAFT' then raise exception 'SST_POLICY_IMMUTABLE: only drafts can be edited'; end if;

  update public.policy_versions set
    title = coalesce(trim(p_changes ->> 'title'), title),
    change_summary = coalesce(trim(p_changes ->> 'changeSummary'), change_summary),
    additional_terms = case when p_changes ? 'additionalTerms' then nullif(trim(p_changes ->> 'additionalTerms'), '') else additional_terms end
  where id = p_version_id;

  if jsonb_typeof(pay) = 'object' then
    update public.payment_policy_rules set
      full_payment_enabled = coalesce((pay ->> 'fullPaymentEnabled')::boolean, full_payment_enabled),
      advance_payment_enabled = coalesce((pay ->> 'advancePaymentEnabled')::boolean, advance_payment_enabled),
      advance_payment_percent = coalesce((pay ->> 'advancePaymentPercent')::smallint, advance_payment_percent),
      balance_due_days_before_departure = coalesce((pay ->> 'balanceDueDaysBeforeDeparture')::smallint, balance_due_days_before_departure),
      full_payment_required_within_days = coalesce((pay ->> 'fullPaymentRequiredWithinDays')::smallint, full_payment_required_within_days),
      hold_duration_minutes = coalesce((pay ->> 'holdDurationMinutes')::smallint, hold_duration_minutes)
    where policy_version_id = p_version_id;
  end if;

  if jsonb_typeof(ref) = 'object' then
    update public.refund_policy_rules set
      processing_target_business_days = case when ref ? 'processingTargetBusinessDays'
        then (ref ->> 'processingTargetBusinessDays')::smallint else processing_target_business_days end,
      company_cancellation_alternative_offer_allowed = coalesce((ref ->> 'companyCancellationAlternativeOfferAllowed')::boolean,
        company_cancellation_alternative_offer_allowed),
      customer_notes = case when ref ? 'customerNotes' then nullif(trim(ref ->> 'customerNotes'), '') else customer_notes end
    where policy_version_id = p_version_id;
  end if;

  if p_changes ? 'cancellationTiers' then
    if jsonb_typeof(p_changes -> 'cancellationTiers') is distinct from 'array' then raise exception 'SST_INVALID_REQUEST'; end if;
    delete from public.cancellation_policy_rules where policy_version_id = p_version_id;
    insert into public.cancellation_policy_rules (policy_version_id, min_days_before_departure, max_days_before_departure, outcome, refund_percent)
    select p_version_id, (t ->> 'minDaysBeforeDeparture')::smallint, (t ->> 'maxDaysBeforeDeparture')::smallint,
           (t ->> 'outcome')::public.cancellation_rule_outcome, (t ->> 'refundPercent')::smallint
    from jsonb_array_elements(p_changes -> 'cancellationTiers') t;
  end if;

  insert into public.policy_change_logs (policy_version_id, action, actor_id, details)
    values (p_version_id, 'DRAFT_UPDATED', actor, p_changes);
end;
$$;

create or replace function public.admin_publish_policy_version(p_version_id uuid, p_effective_from timestamptz, p_approval_note text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  version_row public.policy_versions%rowtype;
  starts timestamptz := coalesce(p_effective_from, now());
  scope_key uuid;
  errors text[];
  doc jsonb;
  closed record;
begin
  if not public.is_owner_admin() then raise exception 'SST_FORBIDDEN'; end if;
  if p_approval_note is null or char_length(trim(p_approval_note)) < 10 then
    raise exception 'SST_APPROVAL_NOTE_REQUIRED';
  end if;
  select * into version_row from public.policy_versions where id = p_version_id for update;
  if not found then raise exception 'SST_POLICY_NOT_FOUND'; end if;
  if version_row.status <> 'DRAFT' then raise exception 'SST_POLICY_IMMUTABLE: only drafts can be published'; end if;
  if starts < now() then raise exception 'SST_POLICY_BACKDATED'; end if;
  errors := public.policy_validation_errors(p_version_id);
  if cardinality(errors) > 0 then raise exception 'SST_POLICY_INCOMPLETE: %', array_to_string(errors, ' '); end if;

  scope_key := coalesce(version_row.departure_id, version_row.package_id, '00000000-0000-0000-0000-000000000000'::uuid);
  perform pg_advisory_xact_lock(hashtextextended('policy-scope:' || scope_key::text, 0));
  -- A version already scheduled to start at or after this one would be cut off silently: refuse.
  if exists (select 1 from public.policy_versions where status = 'PUBLISHED'
             and coalesce(departure_id, package_id, '00000000-0000-0000-0000-000000000000'::uuid) = scope_key
             and effective_from >= starts) then
    raise exception 'SST_POLICY_OVERLAP';
  end if;
  -- The version in force at the start moment ends exactly when this one starts.
  for closed in
    update public.policy_versions set effective_until = starts
    where status = 'PUBLISHED'
      and coalesce(departure_id, package_id, '00000000-0000-0000-0000-000000000000'::uuid) = scope_key
      and effective_from < starts and (effective_until is null or effective_until > starts)
    returning id
  loop
    insert into public.policy_change_logs (policy_version_id, action, actor_id, details)
      values (closed.id, 'SUPERSEDED', actor, jsonb_build_object('supersededBy', p_version_id, 'effectiveUntil', starts));
  end loop;

  update public.policy_versions set effective_from = starts, effective_until = null where id = p_version_id;
  doc := public.policy_document(p_version_id);
  update public.policy_versions set
    status = 'PUBLISHED', published_document = doc,
    document_sha256 = encode(sha256(convert_to(doc::text, 'UTF8')), 'hex'),
    published_by = actor, published_at = now(), approval_note = trim(p_approval_note)
  where id = p_version_id;

  insert into public.policy_change_logs (policy_version_id, action, actor_id, details)
    values (p_version_id, 'PUBLISHED', actor, jsonb_build_object('effectiveFrom', starts, 'approvalNote', trim(p_approval_note)));
end;
$$;

-- Drafts can be discarded by any admin; published versions only by an owner. Archiving a
-- published version stops it applying to NEW bookings; existing bookings keep their snapshot.
create or replace function public.admin_archive_policy_version(p_version_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare actor uuid := auth.uid(); version_row public.policy_versions%rowtype;
begin
  if not public.is_admin() then raise exception 'SST_FORBIDDEN'; end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then raise exception 'SST_REASON_REQUIRED'; end if;
  select * into version_row from public.policy_versions where id = p_version_id for update;
  if not found then raise exception 'SST_POLICY_NOT_FOUND'; end if;
  if version_row.status = 'ARCHIVED' then raise exception 'SST_POLICY_IMMUTABLE: already archived'; end if;
  if version_row.status = 'PUBLISHED' and not public.is_owner_admin() then raise exception 'SST_FORBIDDEN'; end if;

  update public.policy_versions set
    status = 'ARCHIVED', archived_at = now(), archived_by = actor,
    effective_until = case
      when version_row.status = 'PUBLISHED' and (effective_until is null or effective_until > now())
        then greatest(now(), effective_from)
      else effective_until end
  where id = p_version_id;

  insert into public.policy_change_logs (policy_version_id, action, actor_id, details)
    values (p_version_id, 'ARCHIVED', actor, jsonb_build_object('reason', trim(p_reason), 'previousStatus', version_row.status));
end;
$$;

-- 10. Cancellation calculation engine ---------------------------------------------------
-- Pure function of the booking's own policy snapshot. Days are counted in India calendar days
-- (Asia/Kolkata) between the request receipt and the original departure. Manual-review cases
-- never get an amount; the refund base is what the customer has actually paid.
create or replace function public.calculate_cancellation(
  p_cancellation_policy jsonb, p_departure_at timestamptz, p_received_at timestamptz, p_amount_paid_paise bigint)
returns jsonb language plpgsql stable set search_path = public as $$
declare
  base bigint := greatest(coalesce(p_amount_paid_paise, 0), 0);
  days integer;
  tier jsonb;
  pct integer;
  proposed bigint;
  manual jsonb;
begin
  manual := jsonb_build_object('outcome', 'MANUAL_REVIEW', 'refundPercent', null, 'proposedRefundPaise', null,
                               'refundableBasePaise', base);
  if p_departure_at is null or p_received_at is null then
    return manual || jsonb_build_object('reason', 'MISSING_DATES',
      'explanation', 'The departure or request time is missing, so an administrator must review this cancellation.');
  end if;
  days := (p_departure_at at time zone 'Asia/Kolkata')::date - (p_received_at at time zone 'Asia/Kolkata')::date;
  manual := manual || jsonb_build_object('daysBeforeDeparture', days);
  if p_received_at >= p_departure_at then
    return manual || jsonb_build_object('reason', 'AFTER_DEPARTURE',
      'explanation', 'The request arrived after departure, so an administrator must review it.');
  end if;
  if p_cancellation_policy is null or jsonb_typeof(p_cancellation_policy -> 'tiers') is distinct from 'array'
     or jsonb_array_length(p_cancellation_policy -> 'tiers') = 0 then
    return manual || jsonb_build_object('reason', 'NO_POLICY_SNAPSHOT',
      'explanation', 'This booking has no saved cancellation policy, so an administrator must review it. No deduction is applied automatically.');
  end if;

  select t into tier from jsonb_array_elements(p_cancellation_policy -> 'tiers') t
  where (t ->> 'minDaysBeforeDeparture')::integer <= days
    and (t ->> 'maxDaysBeforeDeparture' is null or (t ->> 'maxDaysBeforeDeparture')::integer >= days)
  limit 1;
  if tier is null then
    return manual || jsonb_build_object('reason', 'NO_MATCHING_WINDOW',
      'explanation', format('No cancellation window covers %s day(s) before departure, so an administrator must review it.', days));
  end if;
  if tier ->> 'outcome' = 'MANUAL_REVIEW' then
    return manual || jsonb_build_object('reason', 'POLICY_MANUAL_REVIEW', 'matchedTier', tier,
      'explanation', format('Cancelled %s day(s) before departure (India time). For this window the policy says an administrator reviews the case, so no refund amount is calculated automatically.', days));
  end if;

  pct := (tier ->> 'refundPercent')::integer;
  proposed := (base * pct + 99) / 100;
  return jsonb_build_object('outcome', 'REFUND_PERCENT', 'reason', 'POLICY_WINDOW', 'daysBeforeDeparture', days,
    'matchedTier', tier, 'refundPercent', pct, 'refundableBasePaise', base, 'proposedRefundPaise', proposed,
    'explanation', format('Cancelled %s day(s) before departure (India time). The policy window gives a %s%% refund of the Rs %s paid = Rs %s (rounded up to the paisa). An administrator must approve it.',
      days, pct, to_char(base / 100.0, 'FM999999999990.00'), to_char(proposed / 100.0, 'FM999999999990.00')));
end;
$$;

-- 11. Cancellation workflows -----------------------------------------------------------
-- Customer asks to cancel their own paid booking. Nothing is refunded here.
create or replace function public.request_booking_cancellation(p_booking_code text, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  booking_row public.bookings%rowtype;
  snapshot_row public.booking_policy_snapshots%rowtype;
  received timestamptz := now();
  calc jsonb;
  request_id uuid := gen_random_uuid();
begin
  if actor is null then raise exception 'SST_UNAUTHENTICATED'; end if;
  if p_reason is null or char_length(trim(p_reason)) not between 3 and 4000 then raise exception 'SST_INVALID_REQUEST'; end if;
  select * into booking_row from public.bookings where booking_code = p_booking_code and customer_id = actor for update;
  if not found then raise exception 'SST_BOOKING_NOT_FOUND'; end if;
  if booking_row.status not in ('CONFIRMED', 'BALANCE_PENDING') then raise exception 'SST_CANCELLATION_NOT_AVAILABLE'; end if;
  if exists (select 1 from public.cancellation_requests where booking_id = booking_row.id
             and status in ('REQUESTED', 'AWAITING_CUSTOMER_DECISION', 'APPROVED', 'PROCESSING')) then
    raise exception 'SST_CANCELLATION_ALREADY_REQUESTED';
  end if;

  select * into snapshot_row from public.booking_policy_snapshots where booking_id = booking_row.id;
  calc := public.calculate_cancellation(snapshot_row.cancellation_policy,
    coalesce((booking_row.departure_snapshot ->> 'departureAt')::timestamptz,
             (select departure_at from public.package_departures where id = booking_row.departure_id)),
    received, booking_row.amount_paid_paise);

  insert into public.cancellation_requests (id, booking_id, requested_by, request_reason, status, initiated_by,
    request_received_at, booking_status_before, policy_version_id, calculation, proposed_refund_amount_paise, requires_manual_review)
  values (request_id, booking_row.id, actor, trim(p_reason), 'REQUESTED', 'CUSTOMER', received, booking_row.status,
    snapshot_row.policy_version_id, calc, (calc ->> 'proposedRefundPaise')::bigint, calc ->> 'outcome' = 'MANUAL_REVIEW');
  update public.bookings set status = 'CANCELLATION_REQUESTED' where id = booking_row.id;
  insert into public.booking_status_history (booking_id, previous_status, next_status, changed_by, reason)
    values (booking_row.id, booking_row.status, 'CANCELLATION_REQUESTED', actor, 'CUSTOMER_CANCELLATION_REQUESTED');
  return request_id;
end;
$$;

-- Company cancels a booking (for example a cancelled departure). Customer deductions never apply:
-- the customer is offered a full refund of what they paid and, optionally, an alternative departure.
create or replace function public.admin_start_company_cancellation(p_booking_id uuid, p_reason text, p_alternative_departure_id uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  booking_row public.bookings%rowtype;
  snapshot_row public.booking_policy_snapshots%rowtype;
  request_id uuid := gen_random_uuid();
  calc jsonb;
begin
  if not public.is_owner_admin() then raise exception 'SST_FORBIDDEN'; end if;
  if p_reason is null or char_length(trim(p_reason)) not between 3 and 4000 then raise exception 'SST_INVALID_REQUEST'; end if;
  select * into booking_row from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'SST_BOOKING_NOT_FOUND'; end if;
  if booking_row.status not in ('CONFIRMED', 'BALANCE_PENDING') then raise exception 'SST_CANCELLATION_NOT_AVAILABLE'; end if;
  if exists (select 1 from public.cancellation_requests where booking_id = booking_row.id
             and status in ('REQUESTED', 'AWAITING_CUSTOMER_DECISION', 'APPROVED', 'PROCESSING')) then
    raise exception 'SST_CANCELLATION_ALREADY_REQUESTED';
  end if;
  select * into snapshot_row from public.booking_policy_snapshots where booking_id = booking_row.id;
  if p_alternative_departure_id is not null then
    if coalesce((snapshot_row.refund_policy ->> 'companyCancellationAlternativeOfferAllowed')::boolean, true) is false
       or not exists (select 1 from public.package_departures d where d.id = p_alternative_departure_id
                      and d.id <> booking_row.departure_id and d.departure_status = 'OPEN' and d.is_bookable
                      and d.departure_at > now()) then
      raise exception 'SST_ALTERNATIVE_NOT_AVAILABLE';
    end if;
  end if;

  calc := jsonb_build_object('outcome', 'COMPANY_FULL_REFUND', 'reason', 'COMPANY_INITIATED', 'refundPercent', 100,
    'refundableBasePaise', booking_row.amount_paid_paise, 'proposedRefundPaise', booking_row.amount_paid_paise,
    'alternativeDepartureId', p_alternative_departure_id,
    'explanation', format('Shri Swami Travels cancelled this booking, so customer cancellation deductions do not apply. The customer can choose a full refund of the Rs %s paid%s. Travel credit is never forced.',
      to_char(booking_row.amount_paid_paise / 100.0, 'FM999999999990.00'),
      case when p_alternative_departure_id is not null then ' or move to the alternative departure offered' else '' end));

  insert into public.cancellation_requests (id, booking_id, requested_by, request_reason, status, initiated_by,
    request_received_at, booking_status_before, policy_version_id, calculation, proposed_refund_amount_paise,
    requires_manual_review, alternative_departure_id)
  values (request_id, booking_row.id, actor, trim(p_reason),
    case when p_alternative_departure_id is null then 'REQUESTED' else 'AWAITING_CUSTOMER_DECISION' end::public.cancellation_request_status,
    'COMPANY', now(), booking_row.status, snapshot_row.policy_version_id, calc, booking_row.amount_paid_paise, false,
    p_alternative_departure_id);
  update public.bookings set status = 'CANCELLATION_REQUESTED' where id = booking_row.id;
  insert into public.booking_status_history (booking_id, previous_status, next_status, changed_by, reason)
    values (booking_row.id, booking_row.status, 'CANCELLATION_REQUESTED', actor, 'COMPANY_CANCELLATION_STARTED');
  insert into public.admin_activity_logs (actor_id, action, entity_type, entity_id, metadata)
    values (actor, 'COMPANY_CANCELLATION_STARTED', 'cancellation_request', request_id,
            jsonb_build_object('bookingId', booking_row.id, 'alternativeDepartureId', p_alternative_departure_id));
  return request_id;
end;
$$;

-- The customer's choice after a company cancellation, recorded by the customer or by an admin
-- on the customer's instruction. Accepting the alternative refunds nothing; staff then move
-- the booking to the new departure (not automated yet).
create or replace function public.record_company_cancellation_decision(p_request_id uuid, p_decision text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  request_row public.cancellation_requests%rowtype;
  booking_row public.bookings%rowtype;
  acting_admin boolean := public.is_admin();
begin
  if actor is null then raise exception 'SST_UNAUTHENTICATED'; end if;
  if p_decision is null or p_decision not in ('FULL_REFUND', 'ACCEPT_ALTERNATIVE') then raise exception 'SST_INVALID_REQUEST'; end if;
  select * into request_row from public.cancellation_requests where id = p_request_id for update;
  if not found then raise exception 'SST_CANCELLATION_NOT_FOUND'; end if;
  select * into booking_row from public.bookings where id = request_row.booking_id for update;
  if booking_row.customer_id is distinct from actor and not acting_admin then raise exception 'SST_CANCELLATION_NOT_FOUND'; end if;
  if request_row.initiated_by <> 'COMPANY' or request_row.status <> 'AWAITING_CUSTOMER_DECISION' then
    raise exception 'SST_DECISION_NOT_AVAILABLE';
  end if;
  if p_decision = 'ACCEPT_ALTERNATIVE' and request_row.alternative_departure_id is null then
    raise exception 'SST_DECISION_NOT_AVAILABLE';
  end if;

  if p_decision = 'FULL_REFUND' then
    update public.cancellation_requests set customer_decision = p_decision, customer_decided_at = now(),
      customer_decision_recorded_by = actor, customer_decision_note = nullif(trim(p_note), ''), status = 'REQUESTED'
    where id = p_request_id;
  else
    update public.cancellation_requests set customer_decision = p_decision, customer_decided_at = now(),
      customer_decision_recorded_by = actor, customer_decision_note = nullif(trim(p_note), ''),
      approved_refund_amount_paise = 0, status = 'COMPLETED', completed_at = now()
    where id = p_request_id;
    update public.bookings set status = request_row.booking_status_before where id = booking_row.id;
    insert into public.booking_status_history (booking_id, previous_status, next_status, changed_by, reason, metadata)
      values (booking_row.id, booking_row.status, request_row.booking_status_before, actor, 'ALTERNATIVE_DEPARTURE_ACCEPTED',
              jsonb_build_object('alternativeDepartureId', request_row.alternative_departure_id));
  end if;
  if acting_admin then
    insert into public.admin_activity_logs (actor_id, action, entity_type, entity_id, metadata)
      values (actor, 'CUSTOMER_DECISION_RECORDED', 'cancellation_request', p_request_id,
              jsonb_build_object('decision', p_decision, 'note', nullif(trim(p_note), '')));
  end if;
end;
$$;

-- Owner approves or rejects a cancellation and the refund amount. Approval cancels the booking and
-- frees its seats; the money itself is handled later by the separate refund functions.
create or replace function public.admin_decide_cancellation(p_request_id uuid, p_approve boolean, p_approved_refund_paise bigint, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  request_row public.cancellation_requests%rowtype;
  booking_row public.bookings%rowtype;
  next_status public.booking_status;
begin
  if not public.is_owner_admin() then raise exception 'SST_FORBIDDEN'; end if;
  if p_approve is null or p_reason is null or char_length(trim(p_reason)) < 3 then raise exception 'SST_REASON_REQUIRED'; end if;
  select * into request_row from public.cancellation_requests where id = p_request_id for update;
  if not found then raise exception 'SST_CANCELLATION_NOT_FOUND'; end if;
  if request_row.status <> 'REQUESTED' then raise exception 'SST_ALREADY_DECIDED'; end if;
  select * into booking_row from public.bookings where id = request_row.booking_id for update;

  if p_approve then
    if p_approved_refund_paise is null or p_approved_refund_paise < 0 or p_approved_refund_paise > booking_row.amount_paid_paise then
      raise exception 'SST_INVALID_REFUND_AMOUNT';
    end if;
    if request_row.initiated_by = 'COMPANY' and p_approved_refund_paise <> booking_row.amount_paid_paise then
      raise exception 'SST_COMPANY_CANCELLATION_REQUIRES_FULL_REFUND';
    end if;
    if request_row.booking_status_before in ('CONFIRMED', 'BALANCE_PENDING') then
      update public.departure_inventory set confirmed_seats = confirmed_seats - booking_row.traveller_count
        where departure_id = booking_row.departure_id and confirmed_seats >= booking_row.traveller_count;
      if not found then raise exception 'inventory confirmed counter is inconsistent'; end if;
    end if;
    next_status := case when p_approved_refund_paise > 0 then 'REFUND_PENDING' else 'CANCELLED' end;
    update public.bookings set status = next_status, cancelled_at = now() where id = booking_row.id;
    update public.cancellation_requests set
      status = case when p_approved_refund_paise > 0 then 'APPROVED' else 'COMPLETED' end::public.cancellation_request_status,
      reviewed_by = actor, reviewed_at = now(), review_reason = trim(p_reason),
      approved_refund_amount_paise = p_approved_refund_paise,
      completed_at = case when p_approved_refund_paise = 0 then now() end
    where id = p_request_id;
  else
    next_status := request_row.booking_status_before;
    update public.bookings set status = next_status where id = booking_row.id;
    update public.cancellation_requests set status = 'REJECTED', reviewed_by = actor, reviewed_at = now(),
      review_reason = trim(p_reason)
    where id = p_request_id;
  end if;

  insert into public.booking_status_history (booking_id, previous_status, next_status, changed_by, reason)
    values (booking_row.id, booking_row.status, next_status, actor,
            case when p_approve then 'CANCELLATION_APPROVED' else 'CANCELLATION_REJECTED' end);
  insert into public.admin_activity_logs (actor_id, action, entity_type, entity_id, metadata)
    values (actor, case when p_approve then 'CANCELLATION_APPROVED' else 'CANCELLATION_REJECTED' end,
            'cancellation_request', p_request_id,
            jsonb_build_object('approvedRefundPaise', p_approved_refund_paise, 'proposedRefundPaise', request_row.proposed_refund_amount_paise,
                               'reason', trim(p_reason)));
end;
$$;

-- 12. Refund processing (separate from the cancellation decision) ------------------------
-- Records a refund against a captured payment of the booking. The total can never exceed the
-- approved amount or the payment, so a repeated click cannot create a duplicate refund.
create or replace function public.admin_create_refund(p_cancellation_request_id uuid, p_payment_id uuid, p_amount_paise bigint)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  request_row public.cancellation_requests%rowtype;
  payment_row public.payments%rowtype;
  refund_id uuid := gen_random_uuid();
  already_for_request bigint;
  already_for_payment bigint;
begin
  if not public.is_admin() then raise exception 'SST_FORBIDDEN'; end if;
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'SST_INVALID_REFUND_AMOUNT'; end if;
  select * into request_row from public.cancellation_requests where id = p_cancellation_request_id for update;
  if not found then raise exception 'SST_CANCELLATION_NOT_FOUND'; end if;
  if request_row.status not in ('APPROVED', 'PROCESSING') then raise exception 'SST_REFUND_NOT_APPROVED'; end if;
  select * into payment_row from public.payments where id = p_payment_id and booking_id = request_row.booking_id for update;
  if not found or payment_row.status <> 'CAPTURED' then raise exception 'SST_PAYMENT_NOT_REFUNDABLE'; end if;

  select coalesce(sum(amount_paise), 0) into already_for_request from public.refunds
    where cancellation_request_id = request_row.id and status <> 'FAILED';
  if already_for_request + p_amount_paise > request_row.approved_refund_amount_paise then
    raise exception 'SST_REFUND_EXCEEDS_APPROVED';
  end if;
  select coalesce(sum(amount_paise), 0) into already_for_payment from public.refunds
    where payment_id = payment_row.id and status <> 'FAILED';
  if already_for_payment + p_amount_paise > payment_row.amount_paise then raise exception 'SST_REFUND_EXCEEDS_PAYMENT'; end if;

  insert into public.refunds (id, payment_id, amount_paise, status, reason, cancellation_request_id, approved_by, approved_at, created_by)
    values (refund_id, payment_row.id, p_amount_paise, 'PENDING', request_row.review_reason, request_row.id,
            request_row.reviewed_by, request_row.reviewed_at, actor);
  update public.cancellation_requests set status = 'PROCESSING' where id = request_row.id and status = 'APPROVED';
  insert into public.admin_activity_logs (actor_id, action, entity_type, entity_id, metadata)
    values (actor, 'REFUND_CREATED', 'refund', refund_id,
            jsonb_build_object('cancellationRequestId', request_row.id, 'paymentId', payment_row.id, 'amountPaise', p_amount_paise));
  return refund_id;
end;
$$;

create or replace function public.admin_update_refund_status(p_refund_id uuid, p_status text, p_provider_refund_id text, p_failure_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  refund_row public.refunds%rowtype;
  request_row public.cancellation_requests%rowtype;
  booking_row public.bookings%rowtype;
  refunded_total bigint;
begin
  if not public.is_admin() then raise exception 'SST_FORBIDDEN'; end if;
  select * into refund_row from public.refunds where id = p_refund_id for update;
  if not found then raise exception 'SST_REFUND_NOT_FOUND'; end if;
  if refund_row.status <> 'PENDING' then raise exception 'SST_REFUND_ALREADY_FINAL'; end if;

  if p_status = 'REFUNDED' then
    if nullif(trim(p_provider_refund_id), '') is null then raise exception 'SST_PROVIDER_REFERENCE_REQUIRED'; end if;
    update public.refunds set status = 'REFUNDED', provider_refund_id = trim(p_provider_refund_id), completed_at = now()
      where id = p_refund_id;
    select * into request_row from public.cancellation_requests where id = refund_row.cancellation_request_id for update;
    select coalesce(sum(amount_paise), 0) into refunded_total from public.refunds
      where cancellation_request_id = request_row.id and status = 'REFUNDED';
    if refunded_total = request_row.approved_refund_amount_paise then
      update public.cancellation_requests set status = 'COMPLETED', completed_at = now() where id = request_row.id;
      select * into booking_row from public.bookings where id = request_row.booking_id for update;
      update public.bookings set status = 'REFUNDED' where id = booking_row.id;
      insert into public.booking_status_history (booking_id, previous_status, next_status, changed_by, reason)
        values (booking_row.id, booking_row.status, 'REFUNDED', actor, 'REFUND_COMPLETED');
    end if;
  elsif p_status = 'FAILED' then
    if nullif(trim(p_failure_reason), '') is null then raise exception 'SST_REASON_REQUIRED'; end if;
    update public.refunds set status = 'FAILED', failure_reason = trim(p_failure_reason) where id = p_refund_id;
  else
    raise exception 'SST_INVALID_REQUEST';
  end if;
  insert into public.admin_activity_logs (actor_id, action, entity_type, entity_id, metadata)
    values (actor, 'REFUND_' || p_status, 'refund', p_refund_id,
            jsonb_build_object('providerRefundId', nullif(trim(p_provider_refund_id), ''), 'failureReason', nullif(trim(p_failure_reason), '')));
end;
$$;

-- 13. Booking creation now records the accepted policy ------------------------------------
-- Same as Milestone 3, plus: the applicable published policy is resolved, must match the version
-- the customer was shown and accepted (p_quote.policyVersionId + policyAccepted), drives the
-- payment plan, advance and hold rules, and is stored in booking_policy_snapshots. Prices still
-- come from package_pricing_rules; its payment columns are no longer read.
create or replace function public.create_customer_booking(
  p_customer_id uuid,
  p_departure_id uuid,
  p_idempotency_key uuid,
  p_request_fingerprint text,
  p_contact jsonb,
  p_travellers jsonb,
  p_quote jsonb
)
returns table (result_booking_id uuid, result_booking_code text, result_status public.booking_status, result_replayed boolean)
language plpgsql security definer set search_path = public as $$
declare
  existing public.bookings%rowtype;
  dep public.package_departures%rowtype;
  pkg public.tour_packages%rowtype;
  rule public.package_pricing_rules%rowtype;
  policy_row record;
  pay jsonb;
  new_id uuid := gen_random_uuid();
  new_code text;
  random_bytes bytea;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  adult_count integer;
  child_count integer;
  plan public.booking_payment_plan;
  total bigint;
  initial_due bigint;
  balance_due bigint;
  due_at timestamptz;
  attempt integer;
  byte_index integer;
begin
  if p_customer_id is null or p_request_fingerprint is null or p_request_fingerprint !~ '^[a-f0-9]{64}$'
     or jsonb_typeof(p_travellers) is distinct from 'array' or jsonb_typeof(p_contact) is distinct from 'object' then
    raise exception 'SST_INVALID_REQUEST';
  end if;

  -- Serialise duplicate submissions of the same request.
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key::text, 0));
  perform public.expire_stale_bookings();

  select * into existing from public.bookings where idempotency_key = p_idempotency_key;
  if found then
    if existing.customer_id is distinct from p_customer_id or existing.request_fingerprint is distinct from p_request_fingerprint then
      raise exception 'SST_IDEMPOTENCY_CONFLICT';
    end if;
    return query select existing.id, existing.booking_code, existing.status, true;
    return;
  end if;

  select count(*) filter (where t->>'type' = 'ADULT'), count(*) filter (where t->>'type' = 'CHILD')
    into adult_count, child_count from jsonb_array_elements(p_travellers) t;
  if adult_count < 1 or adult_count + child_count <> jsonb_array_length(p_travellers) or adult_count + child_count > 40 then
    raise exception 'SST_INVALID_REQUEST';
  end if;

  select * into dep from public.package_departures where id = p_departure_id for update;
  if not found then raise exception 'SST_DEPARTURE_NOT_FOUND'; end if;
  select * into pkg from public.tour_packages where id = dep.package_id;
  if not pkg.is_published or pkg.archived_at is not null or dep.departure_status <> 'OPEN' or not dep.is_bookable then
    raise exception 'SST_DEPARTURE_NOT_BOOKABLE';
  end if;
  if coalesce(dep.booking_cutoff_at, dep.departure_at) <= now() then raise exception 'SST_BOOKING_CLOSED'; end if;

  -- Policy: the published version in force now must be the one the customer accepted.
  select * into policy_row from public.resolve_policy_version(null, dep.id, now());
  if policy_row.policy_version_id is null then raise exception 'SST_POLICY_UNAVAILABLE'; end if;
  if (p_quote ->> 'policyAccepted') is distinct from 'true' then raise exception 'SST_POLICY_NOT_ACCEPTED'; end if;
  if policy_row.policy_version_id is distinct from (p_quote ->> 'policyVersionId')::uuid then raise exception 'SST_POLICY_CHANGED'; end if;
  pay := policy_row.document -> 'payment';

  select * into rule from public.package_pricing_rules where id = (p_quote->>'pricingRuleId')::uuid;
  if not found or not rule.is_active or rule.package_id <> pkg.id
     or (rule.departure_id is not null and rule.departure_id <> dep.id)
     or rule.valid_from > now() or (rule.valid_to is not null and rule.valid_to <= now())
     or (rule.departure_id is null and exists (
           select 1 from public.package_pricing_rules r where r.departure_id = dep.id and r.is_active
             and r.valid_from <= now() and (r.valid_to is null or r.valid_to > now())))
     or rule.updated_at is distinct from (p_quote->>'pricingRuleUpdatedAt')::timestamptz
     or dep.updated_at is distinct from (p_quote->>'departureUpdatedAt')::timestamptz
     or pkg.updated_at is distinct from (p_quote->>'packageUpdatedAt')::timestamptz then
    raise exception 'SST_QUOTE_STALE';
  end if;
  if child_count > 0 and rule.child_price_paise is null then raise exception 'SST_PRICING_UNAVAILABLE'; end if;

  -- Money is integer paise. Advance = ceil(total * percent / 100); balance = total - advance.
  plan := (p_quote->>'paymentPlan')::public.booking_payment_plan;
  total := adult_count * rule.adult_price_paise + child_count * coalesce(rule.child_price_paise, 0);
  if plan = 'ADVANCE' then
    if not (pay ->> 'advancePaymentEnabled')::boolean then raise exception 'SST_PAYMENT_PLAN_NOT_AVAILABLE'; end if;
    if now() >= dep.departure_at - make_interval(days => (pay ->> 'fullPaymentRequiredWithinDays')::integer) then
      raise exception 'SST_ADVANCE_NOT_AVAILABLE';
    end if;
    due_at := dep.departure_at - make_interval(days => (pay ->> 'balanceDueDaysBeforeDeparture')::integer);
    initial_due := (total * (pay ->> 'advancePaymentPercent')::integer + 99) / 100;
    balance_due := total - initial_due;
  else
    if not (pay ->> 'fullPaymentEnabled')::boolean then raise exception 'SST_PAYMENT_PLAN_NOT_AVAILABLE'; end if;
    due_at := null;
    initial_due := total;
    balance_due := 0;
  end if;
  if total is distinct from (p_quote->>'totalAmountPaise')::bigint
     or initial_due is distinct from (p_quote->>'initialAmountDuePaise')::bigint
     or balance_due is distinct from (p_quote->>'balanceAmountDuePaise')::bigint then
    raise exception 'SST_QUOTE_STALE';
  end if;

  insert into public.profiles (id) values (p_customer_id) on conflict (id) do nothing;

  for attempt in 1..5 loop
    random_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    new_code := 'SST-';
    -- Bytes 6 and 8 of a v4 UUID carry version/variant bits, so use only fully random bytes.
    foreach byte_index in array array[0, 1, 2, 3, 4, 5, 10, 11] loop
      new_code := new_code || substr(alphabet, (get_byte(random_bytes, byte_index) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.bookings b where b.booking_code = new_code);
    if attempt = 5 then raise exception 'SST_REFERENCE_UNAVAILABLE'; end if;
  end loop;

  insert into public.bookings (
    id, booking_code, customer_id, departure_id, status, payment_status,
    full_name, email, mobile_number, adults, children, pickup_location, special_requirements,
    total_amount_paise, payment_plan, initial_amount_due_paise, balance_amount_due_paise, amount_paid_paise, balance_due_at,
    package_snapshot, departure_snapshot, pricing_snapshot, payment_rule_snapshot,
    idempotency_key, request_fingerprint
  ) values (
    new_id, new_code, p_customer_id, dep.id, 'PENDING_PAYMENT', 'UNPAID',
    p_contact->>'fullName', p_contact->>'email', p_contact->>'mobileNumber', adult_count, child_count,
    nullif(p_contact->>'pickupLocation', ''), nullif(p_contact->>'specialRequirements', ''),
    total, plan, initial_due, balance_due, 0, due_at,
    jsonb_build_object('packageId', pkg.id, 'slug', pkg.slug, 'title', pkg.title, 'destination', pkg.destination,
      'durationDays', pkg.duration_days, 'durationNights', pkg.duration_nights, 'inclusions', pkg.inclusions,
      'exclusions', pkg.exclusions, 'cancellationInformation', pkg.cancellation_information, 'capturedFromUpdatedAt', pkg.updated_at),
    jsonb_build_object('departureId', dep.id, 'departureAt', dep.departure_at, 'returnAt', dep.return_at,
      'pickupInformation', dep.pickup_information, 'businessTimezone', dep.business_timezone, 'capturedFromUpdatedAt', dep.updated_at),
    jsonb_build_object('pricingRuleId', rule.id, 'currency', 'INR', 'adultPricePaise', rule.adult_price_paise,
      'childPricePaise', rule.child_price_paise, 'adults', adult_count, 'children', child_count,
      'totalAmountPaise', total, 'taxesPaise', 0, 'discountPaise', 0, 'capturedFromUpdatedAt', rule.updated_at),
    jsonb_build_object('paymentPlan', plan, 'policyVersionId', policy_row.policy_version_id,
      'advancePaymentPercent', (pay ->> 'advancePaymentPercent')::integer,
      'balanceDueDaysBeforeDeparture', (pay ->> 'balanceDueDaysBeforeDeparture')::integer,
      'fullPaymentRequiredWithinDays', (pay ->> 'fullPaymentRequiredWithinDays')::integer,
      'holdDurationMinutes', (pay ->> 'holdDurationMinutes')::integer,
      'initialAmountDuePaise', initial_due, 'balanceAmountDuePaise', balance_due, 'balanceDueAt', due_at,
      'roundingRule', 'ADVANCE_CEIL_TO_PAISE_BALANCE_IS_REMAINDER', 'businessTimezone', 'Asia/Kolkata'),
    p_idempotency_key, p_request_fingerprint
  );

  insert into public.booking_travellers (booking_id, traveller_type, full_name, age)
  select new_id, t->>'type', t->>'fullName', nullif(t->>'age', '')::smallint from jsonb_array_elements(p_travellers) t;

  insert into public.booking_policy_snapshots (booking_id, policy_version_id, policy_scope, policy_version_number,
    payment_policy, cancellation_policy, refund_policy, policy_document, policy_document_sha256,
    accepted_at, accepted_by, acceptance_method)
  values (new_id, policy_row.policy_version_id, policy_row.scope, policy_row.version_number,
    policy_row.document -> 'payment', policy_row.document -> 'cancellation', policy_row.document -> 'refund',
    policy_row.document, policy_row.document_sha256, now(), p_customer_id, 'CHECKOUT_CHECKBOX');

  -- Milestone 2 engine: locks inventory, rejects oversell, and rolls back this whole booking on failure.
  perform public.create_booking_hold(new_id, dep.id, (adult_count + child_count)::smallint,
    (pay ->> 'holdDurationMinutes')::smallint);

  insert into public.booking_status_history (booking_id, previous_status, next_status, changed_by, reason)
    values (new_id, null, 'PENDING_PAYMENT', p_customer_id, 'BOOKING_CREATED');

  return query select new_id, new_code, 'PENDING_PAYMENT'::public.booking_status, false;
end;
$$;

-- 14. Row Level Security ------------------------------------------------------------------
-- Policy tables are readable by admins only. Customers and visitors read published policies
-- through resolve_policy_version() and their own booking's snapshot.
alter table public.policy_versions enable row level security;
alter table public.payment_policy_rules enable row level security;
alter table public.cancellation_policy_rules enable row level security;
alter table public.refund_policy_rules enable row level security;
alter table public.booking_policy_snapshots enable row level security;
alter table public.policy_change_logs enable row level security;

create policy "admins can read policy versions" on public.policy_versions for select using (public.is_admin());
create policy "admins can read payment policy rules" on public.payment_policy_rules for select using (public.is_admin());
create policy "admins can read cancellation policy rules" on public.cancellation_policy_rules for select using (public.is_admin());
create policy "admins can read refund policy rules" on public.refund_policy_rules for select using (public.is_admin());
create policy "customers can read their booking policy" on public.booking_policy_snapshots for select
  using (exists (select 1 from public.bookings b where b.id = booking_id and (b.customer_id = auth.uid() or public.is_admin())));
create policy "admins can read policy change logs" on public.policy_change_logs for select using (public.is_admin());

-- 15. Function permissions ----------------------------------------------------------------
revoke all on function public.is_owner_admin() from public, anon;
revoke all on function public.guard_policy_version_changes() from public, anon, authenticated;
revoke all on function public.guard_policy_rule_changes() from public, anon, authenticated;
revoke all on function public.prevent_audit_changes() from public, anon, authenticated;
revoke all on function public.guard_cancellation_request_changes() from public, anon, authenticated;
revoke all on function public.guard_refund_changes() from public, anon, authenticated;
revoke all on function public.policy_document(uuid) from public, anon, authenticated;
revoke all on function public.policy_validation_errors(uuid) from public, anon;
revoke all on function public.resolve_policy_version(uuid, uuid, timestamptz) from public;
revoke all on function public.admin_create_policy_draft(public.policy_scope, uuid, uuid, text, text, uuid) from public, anon;
revoke all on function public.admin_update_policy_draft(uuid, jsonb) from public, anon;
revoke all on function public.admin_publish_policy_version(uuid, timestamptz, text) from public, anon;
revoke all on function public.admin_archive_policy_version(uuid, text) from public, anon;
revoke all on function public.calculate_cancellation(jsonb, timestamptz, timestamptz, bigint) from public, anon;
revoke all on function public.request_booking_cancellation(text, text) from public, anon;
revoke all on function public.admin_start_company_cancellation(uuid, text, uuid) from public, anon;
revoke all on function public.record_company_cancellation_decision(uuid, text, text) from public, anon;
revoke all on function public.admin_decide_cancellation(uuid, boolean, bigint, text) from public, anon;
revoke all on function public.admin_create_refund(uuid, uuid, bigint) from public, anon;
revoke all on function public.admin_update_refund_status(uuid, text, text, text) from public, anon;
revoke all on function public.create_customer_booking(uuid, uuid, uuid, text, jsonb, jsonb, jsonb) from public, anon, authenticated;

-- Admin functions run as the signed-in user (their JWT) and check the admin role themselves.
grant execute on function public.is_owner_admin(), public.policy_validation_errors(uuid),
  public.admin_create_policy_draft(public.policy_scope, uuid, uuid, text, text, uuid),
  public.admin_update_policy_draft(uuid, jsonb), public.admin_publish_policy_version(uuid, timestamptz, text),
  public.admin_archive_policy_version(uuid, text), public.calculate_cancellation(jsonb, timestamptz, timestamptz, bigint),
  public.request_booking_cancellation(text, text), public.admin_start_company_cancellation(uuid, text, uuid),
  public.record_company_cancellation_decision(uuid, text, text), public.admin_decide_cancellation(uuid, boolean, bigint, text),
  public.admin_create_refund(uuid, uuid, bigint), public.admin_update_refund_status(uuid, text, text, text)
  to authenticated;
revoke all on function public.resolve_departure_policies(uuid[], timestamptz) from public, anon, authenticated;
grant execute on function public.resolve_policy_version(uuid, uuid, timestamptz) to anon, authenticated, service_role;
grant execute on function public.resolve_departure_policies(uuid[], timestamptz) to service_role;
grant execute on function public.policy_document(uuid), public.policy_validation_errors(uuid),
  public.calculate_cancellation(jsonb, timestamptz, timestamptz, bigint),
  public.create_customer_booking(uuid, uuid, uuid, text, jsonb, jsonb, jsonb) to service_role;

-- Same reason as Milestone 3: pin to UTC so nothing depends on the session time zone.
alter function public.admin_create_policy_draft(public.policy_scope, uuid, uuid, text, text, uuid) set timezone = 'UTC';
alter function public.admin_update_policy_draft(uuid, jsonb) set timezone = 'UTC';
alter function public.admin_publish_policy_version(uuid, timestamptz, text) set timezone = 'UTC';
alter function public.admin_archive_policy_version(uuid, text) set timezone = 'UTC';
alter function public.request_booking_cancellation(text, text) set timezone = 'UTC';
alter function public.admin_start_company_cancellation(uuid, text, uuid) set timezone = 'UTC';
alter function public.admin_decide_cancellation(uuid, boolean, bigint, text) set timezone = 'UTC';
alter function public.create_customer_booking(uuid, uuid, uuid, text, jsonb, jsonb, jsonb) set timezone = 'UTC';

-- 16. Initial draft (NOT published) ---------------------------------------------------------
-- Payment and seat-hold values are business-approved. The cancellation percentages are only
-- PROPOSED and must be approved by the owner (and legal review where needed) before an owner
-- admin publishes this version. Until a version is published, online booking is refused with
-- SST_POLICY_UNAVAILABLE.
do $$
declare draft_id uuid := gen_random_uuid();
begin
  insert into public.policy_versions (id, scope, version_number, title, change_summary)
  values (draft_id, 'GLOBAL', 1, 'Booking policy (initial draft)',
    'Initial draft. Approved: full payment, 30% advance, balance due 7 days before departure, full payment required within 7 days of departure, 10-minute seat hold, INR, Asia/Kolkata, admin review of cancellations and explicit admin approval of refunds. PENDING OWNER/LEGAL APPROVAL: the cancellation refund percentages (90% / 75% / 50% / manual review). Refund processing target not yet set. Do not publish until these are approved.');
  insert into public.payment_policy_rules (policy_version_id) values (draft_id);
  insert into public.refund_policy_rules (policy_version_id) values (draft_id);
  insert into public.cancellation_policy_rules (policy_version_id, min_days_before_departure, max_days_before_departure, outcome, refund_percent)
  values (draft_id, 30, null, 'REFUND_PERCENT', 90),
         (draft_id, 15, 29, 'REFUND_PERCENT', 75),
         (draft_id, 7, 14, 'REFUND_PERCENT', 50),
         (draft_id, 0, 6, 'MANUAL_REVIEW', null);
  insert into public.policy_change_logs (policy_version_id, action, actor_id, details)
  values (draft_id, 'DRAFT_CREATED', null, jsonb_build_object('source', 'migration 20261203020000_policy_management'));
end $$;

commit;

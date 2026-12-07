"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMessages } from "@/context/language-context";
import { formatInr } from "@/features/bookings/format";
import { paymentErrorText, paymentMessages } from "@/i18n/messages/payment";

const CHECKOUT_SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

type CheckoutOrder = {
  keyId: string;
  orderId: string;
  amountPaise: number;
  currency: "INR";
  reference: string;
  description: string;
  prefill: { name: string; email: string; contact: string };
  timeoutSeconds: number | null;
};

type CheckoutSuccess = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayInstance = { open(): void; on(event: "payment.failed", handler: () => void): void };
type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

let checkoutScript: Promise<RazorpayConstructor> | null = null;

/** Loads Razorpay Checkout once per page. */
function loadCheckout(): Promise<RazorpayConstructor> {
  const existing = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
  if (existing) return Promise.resolve(existing);
  checkoutScript ??= new Promise<RazorpayConstructor>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = CHECKOUT_SCRIPT;
    script.async = true;
    script.onload = () => {
      const loaded = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
      if (loaded) resolve(loaded);
      else reject(new Error("Razorpay unavailable"));
    };
    script.onerror = () => reject(new Error("Razorpay unavailable"));
    document.head.appendChild(script);
  }).catch((error) => {
    checkoutScript = null;
    throw error;
  });
  return checkoutScript;
}

/**
 * Pays what a booking owes right now. The amount shown here is only a label: the
 * server decides the real amount from the stored booking and creates the order.
 */
export function PayButton({
  reference,
  amountPaise,
  kind,
  className = "",
}: {
  reference: string;
  amountPaise: number;
  kind: "initial" | "balance";
  className?: string;
}) {
  const m = useMessages(paymentMessages);
  const router = useRouter();
  const [state, setState] = useState<"idle" | "opening" | "open" | "verifying">("idle");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [testMode, setTestMode] = useState(false);

  async function confirm(result: CheckoutSuccess) {
    setState("verifying");
    setNote("");
    try {
      const response = await fetch(`/api/bookings/${encodeURIComponent(reference)}/payment`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          orderId: result.razorpay_order_id,
          paymentId: result.razorpay_payment_id,
          signature: result.razorpay_signature,
        }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(paymentErrorText(m.errors, json.error?.code, m.errors.PAYMENT_NOT_VERIFIED));
        setState("idle");
        return;
      }
      router.push(`/payment/success?booking=${encodeURIComponent(reference)}`);
    } catch {
      setError(m.network);
      setState("idle");
    }
  }

  async function pay() {
    if (state !== "idle") return;
    setState("opening");
    setError("");
    setNote("");
    try {
      const [orderResponse, Razorpay] = await Promise.all([
        fetch(`/api/bookings/${encodeURIComponent(reference)}/payment-order`, { method: "POST" }),
        loadCheckout(),
      ]);
      const json = await orderResponse.json().catch(() => ({}));
      if (!orderResponse.ok || !json.order) {
        setError(paymentErrorText(m.errors, json.error?.code, m.errors.PAYMENTS_UNAVAILABLE));
        setState("idle");
        return;
      }
      const order = json.order as CheckoutOrder;
      setTestMode(order.keyId.startsWith("rzp_test_"));

      const checkout = new Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amountPaise,
        currency: order.currency,
        name: "Shri Swami Travels",
        description: m.checkoutDescription(order.reference),
        prefill: order.prefill,
        notes: { booking_reference: order.reference },
        theme: { color: "#08214a" },
        ...(order.timeoutSeconds ? { timeout: order.timeoutSeconds } : {}),
        retry: { enabled: true },
        handler: (result: CheckoutSuccess) => void confirm(result),
        modal: {
          confirm_close: true,
          ondismiss: () => {
            setState((current) => (current === "verifying" ? current : "idle"));
            setNote(m.closed);
          },
        },
      });
      checkout.on("payment.failed", () => setNote(m.attemptFailed));
      setState("open");
      checkout.open();
    } catch {
      setError(m.checkoutUnavailable);
      setState("idle");
    }
  }

  const label = kind === "balance" ? m.payBalance(formatInr(amountPaise)) : m.payNow(formatInr(amountPaise));

  return (
    <div className={className}>
      <button
        type="button"
        onClick={pay}
        disabled={state !== "idle"}
        className="inline-flex min-h-11 items-center justify-center rounded-lg bg-amber-400 px-5 py-3 text-sm font-bold text-blue-950 shadow-sm transition hover:bg-amber-300 disabled:cursor-wait disabled:opacity-70"
      >
        {state === "opening" ? m.opening : state === "verifying" ? m.verifying : label}
      </button>
      <p className="mt-2 text-xs text-slate-500">{m.secureNote}</p>
      {testMode && <p className="mt-1 text-xs font-semibold text-amber-700">{m.testMode}</p>}
      {note && <p role="status" className="mt-2 text-xs text-slate-700">{note}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}

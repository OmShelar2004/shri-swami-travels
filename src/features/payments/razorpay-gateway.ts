import { PaymentError } from "./payment-errors";
import type { RazorpayConfig } from "./razorpay-config";

const API_BASE = "https://api.razorpay.com/v1";
const REQUEST_TIMEOUT_MS = 15_000;

export type RazorpayOrder = { id: string; amount: number; currency: string; status: string };
export type RazorpayPayment = { id: string; order_id: string | null; amount: number; currency: string; status: string };

/** The few Razorpay API calls this site needs. Tests replace it with a fake. */
export interface RazorpayGateway {
  createOrder(input: { amountPaise: number; receipt: string; notes: Record<string, string> }): Promise<RazorpayOrder>;
  fetchPayment(paymentId: string): Promise<RazorpayPayment>;
  capturePayment(paymentId: string, amountPaise: number): Promise<RazorpayPayment>;
}

/** Server-only Razorpay REST client (Basic auth with the key id and secret). */
export function createRazorpayGateway(config: RazorpayConfig): RazorpayGateway {
  const authorization = `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64")}`;

  async function call<T>(path: string, init: { method: "GET" | "POST"; body?: object }): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        method: init.method,
        headers: { Authorization: authorization, "Content-Type": "application/json" },
        body: init.body ? JSON.stringify(init.body) : undefined,
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new PaymentError("PAYMENTS_UNAVAILABLE");
    }
    if (!response.ok) {
      // Razorpay error bodies can echo request details; log only the status code.
      console.error(`Razorpay ${init.method} ${path.split("/")[1]} failed with HTTP ${response.status}`);
      throw new PaymentError("PAYMENTS_UNAVAILABLE");
    }
    return (await response.json()) as T;
  }

  return {
    createOrder: ({ amountPaise, receipt, notes }) =>
      call<RazorpayOrder>("/orders", { method: "POST", body: { amount: amountPaise, currency: "INR", receipt, notes } }),
    fetchPayment: (paymentId) => call<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}`, { method: "GET" }),
    capturePayment: (paymentId, amountPaise) =>
      call<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}/capture`, {
        method: "POST",
        body: { amount: amountPaise, currency: "INR" },
      }),
  };
}

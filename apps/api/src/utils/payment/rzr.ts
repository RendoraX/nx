import Razorpay from "razorpay";
import { ConfigMissingError, razorpayConfig, razorpayWebhookSecret } from "../../config/runtime";
import { HttpError } from "../../middleware/error.middleware";

/**
 * Razorpay client, created lazily from environment variables.
 * No credentials are ever hardcoded: if RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET /
 * RAZORPAY_WEBHOOK_SECRET are missing, payment calls fail loudly instead of using a fallback key.
 */
let client: any | null = null;

export interface PaymentGateway {
  orders: {
    create(params: { amount: number; currency: string; receipt: string; notes?: Record<string, string> }): Promise<{ id: string; amount: number | string }>;
    fetchPayments(orderId: string): Promise<{ items: Array<{ id: string; status: string; amount: number | string }> }>;
  };
  payments: {
    refund(paymentId: string, params: { amount?: number; notes?: Record<string, string> }): Promise<{ id: string }>;
  };
}

let override: PaymentGateway | null = null;
/** Test hook: replace the gateway with a fake. */
export function setPaymentGatewayForTests(gateway: PaymentGateway | null) {
  override = gateway;
}

// A server without Razorpay keys answers with a clear 503 instead of a generic error.
function config() {
  try {
    return razorpayConfig();
  } catch (e) {
    if (e instanceof ConfigMissingError) {
      console.error(JSON.stringify({ level: "error", message: "payments_not_configured", missing: e.variables }));
      throw new HttpError(503, "Online payment is not available right now. Please choose Cash on delivery.", "PAYMENTS_NOT_CONFIGURED");
    }
    throw e;
  }
}

export function getGateway(): PaymentGateway {
  if (override) return override;
  if (!client) {
    const { keyId, keySecret } = config();
    client = new Razorpay({ key_id: keyId, key_secret: keySecret });
  }
  return client as PaymentGateway;
}

export function getKeySecret() {
  return config().keySecret;
}

export function getWebhookSecret() {
  return razorpayWebhookSecret();
}

export function getPublicKeyId() {
  return config().keyId;
}

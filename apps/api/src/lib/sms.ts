/**
 * SMS via Fast2SMS — sends OTP to Indian mobile numbers.
 * Uses the Quick SMS (route q) — no DLT registration needed.
 *
 * Env var required:  FAST2SMS_API_KEY=<your key from fast2sms.com Dev API>
 * Falls back to console.log in dev when key is missing.
 */

export interface SmsResult {
  sent: boolean;
  provider: string;
  error?: string;
}

export async function sendSms(phone: string, message: string): Promise<SmsResult> {
  const digits = phone.replace(/\D/g, "").slice(-10);
  if (digits.length !== 10) {
    return { sent: false, provider: "none", error: `Invalid phone: ${phone}` };
  }

  const apiKey = process.env.FAST2SMS_API_KEY?.trim();

  if (!apiKey) {
    console.log(JSON.stringify({ level: "info", message: "sms_dev_mode", phone: digits, body: message }));
    return { sent: true, provider: "console" };
  }

  try {
    // Fast2SMS Quick SMS — works without DLT
    // Docs: https://docs.fast2sms.com/#quick-send
    const url = new URL("https://www.fast2sms.com/dev/bulkV2");
    url.searchParams.set("authorization", apiKey);
    url.searchParams.set("route", "q");
    url.searchParams.set("message", message);
    url.searchParams.set("language", "english");
    url.searchParams.set("flash", "0");
    url.searchParams.set("numbers", digits);

    const res = await fetch(url.toString(), {
      method: "GET",           // Fast2SMS Quick SMS uses GET
      signal: AbortSignal.timeout(10_000),
    });

    const text = await res.text();
    let data: any = {};
    try { data = JSON.parse(text); } catch { data = { raw: text }; }

    if (!res.ok || data?.return === false) {
      const errMsg = Array.isArray(data?.message)
        ? data.message.join(", ")
        : data?.message ?? text.slice(0, 200);
      console.error(JSON.stringify({ level: "error", message: "sms_failed", phone: digits, status: res.status, error: errMsg }));
      return { sent: false, provider: "fast2sms", error: errMsg };
    }

    console.log(JSON.stringify({ level: "info", message: "sms_sent", phone: digits, requestId: data?.request_id }));
    return { sent: true, provider: "fast2sms" };

  } catch (err: any) {
    const errMsg = String(err?.message ?? err);
    console.error(JSON.stringify({ level: "error", message: "sms_error", phone: digits, error: errMsg }));
    return { sent: false, provider: "fast2sms", error: errMsg };
  }
}

export async function sendDeliveryOtp(phone: string, otp: string, orderId: string): Promise<void> {
  const shortId = orderId.slice(-8).toUpperCase();
  const message =
    `${otp} is your Shri Vishwanath delivery OTP for order #${shortId}. ` +
    `Valid for 10 minutes. Share only with your delivery partner.`;

  const result = await sendSms(phone, message);
  if (!result.sent) {
    console.warn(JSON.stringify({ level: "warn", message: "otp_sms_failed", phone, error: result.error }));
  }
}

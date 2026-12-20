import { sendMail } from "../config/service";
import { button, esc, layout, note, paragraph, siteUrl, textVersion } from "./layout";

export type OrderEmailData = {
  id: string;
  customerName: string;
  email: string;
  status: string;
  paymentMethod: string; // COD | RAZORPAY
  items: Array<{ name: string; size?: string | null; quantity: number; price: number }>;
  subtotal: number;
  shipping: number;
  discount: number;
  total: number;
  couponCode?: string | null;
  address?: { fullName: string; phone: string; line1: string; line2?: string | null; postalCode: string } | null;
};

const inr = (n: number) => `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const shortId = (id: string) => `#${id.slice(-8).toUpperCase()}`;
const orderUrl = (id: string) => `${siteUrl()}/account/order/${encodeURIComponent(id)}`;

function itemsTable(o: OrderEmailData): string {
  const rows = o.items
    .map(
      (i) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #F0EBE1;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1F2933;">
          ${esc(i.name)}${i.size ? ` <span style="color:#6B7280;">(${esc(i.size)})</span>` : ""}<br>
          <span style="font-size:12px;color:#6B7280;">Qty ${i.quantity} × ${inr(i.price)}</span>
        </td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #F0EBE1;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1F2933;white-space:nowrap;">
          ${inr(i.price * i.quantity)}
        </td>
      </tr>`,
    )
    .join("");
  const line = (label: string, value: string, bold = false) => `
      <tr>
        <td style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:${bold ? "#16442A" : "#6B7280"};${bold ? "font-weight:bold;" : ""}">${label}</td>
        <td align="right" style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:${bold ? "#16442A" : "#1F2933"};${bold ? "font-weight:bold;" : ""}">${value}</td>
      </tr>`;
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px;">
    ${rows}
    ${line("Subtotal", inr(o.subtotal))}
    ${o.discount > 0 ? line(`Discount${o.couponCode ? ` (${esc(o.couponCode)})` : ""}`, `− ${inr(o.discount)}`) : ""}
    ${line("Shipping", o.shipping > 0 ? inr(o.shipping) : "Free")}
    ${line("Total", inr(o.total), true)}
  </table>`;
}

function addressBlock(o: OrderEmailData): string {
  if (!o.address) return "";
  const a = o.address;
  return note(
    `<strong style="color:#1F2933;">Delivering to</strong><br>${esc(a.fullName)} · ${esc(a.phone)}<br>${esc(a.line1)}${a.line2 ? `, ${esc(a.line2)}` : ""}<br>PIN ${esc(a.postalCode)}`,
  );
}

const paymentLine = (o: OrderEmailData) =>
  o.paymentMethod === "COD" ? `Pay <strong>${inr(o.total)}</strong> in cash when your order arrives.` : `Paid online: <strong>${inr(o.total)}</strong>.`;

/** Sent once when an order is placed (COD) or its online payment succeeds. */
export async function orderPlacedEmail(o: OrderEmailData) {
  const html = layout({
    preheader: `Order ${shortId(o.id)} confirmed — ${inr(o.total)}`,
    title: "Thank you for your order!",
    body: [
      paragraph(`Hi ${esc(o.customerName || "there")}, we've received your order <strong>${shortId(o.id)}</strong> and are getting it ready.`),
      itemsTable(o),
      paragraph(paymentLine(o)),
      addressBlock(o),
      button("Track your order", orderUrl(o.id)),
      note("We'll email you again when your order is on its way."),
    ].join(""),
  });
  return sendMail({
    to: o.email,
    subject: `Order ${shortId(o.id)} confirmed`,
    html,
    text: textVersion([
      `Hi ${o.customerName || "there"}, thank you for your order ${shortId(o.id)}.`,
      "",
      ...o.items.map((i) => `${i.name}${i.size ? ` (${i.size})` : ""} × ${i.quantity} — ${inr(i.price * i.quantity)}`),
      `Total: ${inr(o.total)} (${o.paymentMethod === "COD" ? "cash on delivery" : "paid online"})`,
      "",
      `Track your order: ${orderUrl(o.id)}`,
    ]),
  });
}

const STATUS_COPY: Record<string, { subject: string; title: string; text: string } | undefined> = {
  SHIPPED: {
    subject: "is on its way",
    title: "Your order has been picked up",
    text: "Our delivery partner has picked up your order and it's on its way to you.",
  },
  OUT_FOR_DELIVERY: {
    subject: "is out for delivery",
    title: "Arriving today",
    text: "Your order is out for delivery and will reach you soon. Please keep your phone handy.",
  },
  DELIVERED: {
    subject: "has been delivered",
    title: "Delivered — enjoy!",
    text: "Your order has been delivered. We hope you love it! If anything isn't right, just reply to this email.",
  },
  CANCELLED: {
    subject: "has been cancelled",
    title: "Your order was cancelled",
    text: "Your order has been cancelled. If you paid online, the amount will be refunded to your original payment method within 5–7 business days.",
  },
};

export const ORDER_STATUSES_WITH_EMAIL = Object.keys(STATUS_COPY);

/** Sent when an order reaches a status the customer cares about. */
export async function orderStatusEmail(o: OrderEmailData) {
  const copy = STATUS_COPY[o.status];
  if (!copy) return { messageId: "skipped" };
  const extra = o.status === "OUT_FOR_DELIVERY" && o.paymentMethod === "COD" ? paragraph(paymentLine(o)) : "";
  const html = layout({
    preheader: `Order ${shortId(o.id)} ${copy.subject}`,
    title: copy.title,
    body: [
      paragraph(`Hi ${esc(o.customerName || "there")},`),
      paragraph(`${copy.text}`),
      paragraph(`Order <strong>${shortId(o.id)}</strong> · ${inr(o.total)}`),
      extra,
      button("View order", orderUrl(o.id)),
    ].join(""),
  });
  return sendMail({
    to: o.email,
    subject: `Order ${shortId(o.id)} ${copy.subject}`,
    html,
    text: textVersion([`Hi ${o.customerName || "there"},`, "", copy.text, `Order ${shortId(o.id)} · ${inr(o.total)}`, "", `View order: ${orderUrl(o.id)}`]),
  });
}

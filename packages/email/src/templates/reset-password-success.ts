import { sendMail } from "../config/service";
import { button, esc, layout, note, paragraph, siteUrl, textVersion } from "./layout";

/** Confirms a password change. Throws if the email could not be sent. */
export const resetPasswordSuccessEmail = async (name: string, email: string) => {
  const when = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
  const html = layout({
    preheader: "Your password was changed.",
    title: "Your password was changed",
    body: [
      paragraph(`Hi ${esc(name || "there")},`),
      paragraph(`The password for your account was changed on <strong>${esc(when)} IST</strong>. For your security you have been signed out on all devices.`),
      button("Sign in", `${siteUrl()}/login`),
      note("<strong>Wasn't you?</strong> Reset your password right away from the sign-in page and reply to this email so we can help secure your account."),
    ].join(""),
  });
  return sendMail({
    to: email,
    subject: "Your password was changed",
    html,
    text: textVersion([
      `Hi ${name || "there"},`,
      "",
      `Your password was changed on ${when} IST. You have been signed out on all devices.`,
      `Sign in: ${siteUrl()}/login`,
      "",
      "Wasn't you? Reset your password right away and reply to this email.",
    ]),
  });
};

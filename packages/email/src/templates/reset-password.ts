import { sendMail } from "../config/service";
import { button, esc, layout, note, paragraph, textVersion } from "./layout";

/** Sends the password-reset link. Throws if the email could not be sent. */
export const resetPasswordEmail = async (url: string, name: string, email: string) => {
  const html = layout({
    preheader: "Use this link to choose a new password. It expires in 30 minutes.",
    title: "Reset your password",
    body: [
      paragraph(`Hi ${esc(name || "there")},`),
      paragraph("We received a request to reset the password for your account. Click the button below to choose a new one:"),
      button("Choose a new password", url),
      paragraph("This link works <strong>once</strong> and expires in <strong>30 minutes</strong>. Resetting your password signs you out on all devices."),
      note(`Button not working? Copy this link into your browser:<br><a href="${esc(url)}" style="color:#1F5E3B;word-break:break-all;">${esc(url)}</a>`),
      note("Didn't ask for this? Ignore this email — your password stays the same."),
    ].join(""),
  });
  return sendMail({
    to: email,
    subject: "Reset your password",
    html,
    text: textVersion([
      `Hi ${name || "there"},`,
      "",
      "Open this link to choose a new password (works once, expires in 30 minutes):",
      url,
      "",
      "Didn't ask for this? Ignore this email — your password stays the same.",
    ]),
  });
};

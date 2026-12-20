import { sendMail } from "../config/service";
import { codeBox, layout, note, paragraph, textVersion } from "./layout";


export const verifyEmail = async (otp: string, email: string) => {
  const html = layout({
    preheader: `Your verification code is ${otp}. It expires in 15 minutes.`,
    title: "Verify your email",
    body: [
      paragraph("Welcome! Enter this code on the verification screen to activate your account:"),
      codeBox(otp),
      paragraph("The code expires in <strong>15 minutes</strong>. If it runs out, tap <em>Resend code</em> to get a new one."),
      note("Didn't create an account? You can safely ignore this email — nothing will happen."),
    ].join(""),
  });
  return sendMail({
    to: email,
    subject: `${otp} is your verification code`,
    html,
    text: textVersion([
      "Verify your email",
      "",
      `Your verification code is: ${otp}`,
      "It expires in 15 minutes.",
      "",
      "Didn't create an account? Ignore this email.",
    ]),
  });
};

export { sendMail, verifyMailTransport } from "./config/service";
export { verifyEmail } from "./templates/verify-email";
export { resetPasswordEmail } from "./templates/reset-password";
export { resetPasswordSuccessEmail } from "./templates/reset-password-success";
export { orderPlacedEmail, orderStatusEmail, ORDER_STATUSES_WITH_EMAIL, type OrderEmailData } from "./templates/order-emails";

/**
 * Email notifications.
 *
 * With SMTP_HOST / SMTP_USER / SMTP_PASS set (for example a Gmail app password or
 * any SMTP provider), emails are really sent. Without them, each email is written to
 * the server log, so nothing breaks in development. Sending never blocks or fails a request.
 */
import nodemailer from "nodemailer";
import { config } from "../config.js";

const transport = config.smtp.host
  ? nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    })
  : null;

export const mailEnabled = () => Boolean(transport);

/** Sends one plain-text email in the background. */
export function sendMail(to, subject, text) {
  if (!to) return;
  if (!transport) {
    if (!process.env.NODE_TEST_CONTEXT) console.log(`[email] (SMTP not configured) to ${to}: ${subject}`);
    return;
  }
  transport
    .sendMail({ from: config.smtp.from, to, subject, text: `${text}\n\nLebanese International University\n${config.siteUrl}` })
    .catch((error) => console.error(`[email] could not send "${subject}" to ${to}: ${error.message}`));
}

// ── Message templates ──

export const mail = {
  applicationReceived: (user, programName) =>
    sendMail(
      user.email,
      "We received your application",
      `Dear ${user.first_name},\n\nThank you for applying to ${programName}. The admissions office will review your application and email you the decision.\nYou can follow its status any time by signing in to the portal.`,
    ),

  applicationDecision: (user, accepted, { programName, studentNo, note }) =>
    sendMail(
      user.email,
      accepted ? "Congratulations, you have been admitted" : "Your application decision",
      accepted
        ? `Dear ${user.first_name},\n\nYou have been admitted to ${programName}. Your student ID is ${studentNo}.\nSign in to the portal with the same email and password to register for courses.${note ? `\n\nNote from admissions: ${note}` : ""}`
        : `Dear ${user.first_name},\n\nAfter review, we are unable to offer you admission to ${programName} at this time.${note ? `\n\nNote from admissions: ${note}` : ""}`,
    ),

  requestDecision: (user, label, status, note) =>
    sendMail(
      user.email,
      `Your ${label.toLowerCase()} request was ${status}`,
      `Dear ${user.first_name},\n\nYour ${label.toLowerCase()} request was ${status}.${note ? `\n\nNote: ${note}` : ""}\nSee the Requests page in the portal for details.`,
    ),

  gradePublished: (user, course) =>
    sendMail(
      user.email,
      `Your ${course} grade is available`,
      `Dear ${user.first_name},\n\nYour final grade for ${course} has been published. Sign in to the portal to view it on the Grades page.`,
    ),

  paymentReceived: (user, amount, receipt) =>
    sendMail(
      user.email,
      `Payment received (${receipt})`,
      `Dear ${user.first_name},\n\nWe received your payment of $${amount}. Receipt number: ${receipt}.`,
    ),
};

import nodemailer from "nodemailer";
import { generateReceiptPdfBuffer, formatPaiseInr, formatIstDateTime } from "./pdf.mjs";

export function isSmtpConfigured() {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS
  );
}

function createTransporter() {
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

function getFromAddress() {
  if (process.env.SMTP_FROM) return process.env.SMTP_FROM;
  if (process.env.SMTP_USER) return `ASCENT Eco Resorts <${process.env.SMTP_USER}>`;
  return "ASCENT Eco Resorts <ascentecoresorts@gmail.com>";
}

/**
 * Sends a branded Booking Confirmation email with the immutable PDF receipt attached.
 * Returns { sent: boolean, status: string, error?: string }.
 */
export async function sendBookingConfirmationEmail({ booking, receipt }) {
  if (!isSmtpConfigured()) {
    return { sent: false, status: "smtp_not_configured" };
  }

  try {
    const transporter = createTransporter();
    const pdfBuf = receipt ? await generateReceiptPdfBuffer(receipt) : null;
    const totalPaid = formatPaiseInr(
      booking.amount_paid_paise || booking.total_payable * 100
    );
    const eventName = booking.event_name_snapshot || booking.event_name || "ASCENT NEW YEAR EVE 2027";
    const origin = (process.env.FRONTEND_ORIGIN || "https://www.ascentecoresorts.in").replace(/\/+$/, "");
    const receiptUrl = `${origin}/events/new-year-eve-2027/confirmation?booking=${encodeURIComponent(
      booking.booking_ref
    )}`;

    const html = `
      <div style="font-family: Arial, sans-serif; color: #141c19; max-width: 600px; margin: 0 auto; border: 1px solid #dfd9cd; border-radius: 8px; overflow: hidden;">
        <div style="background: #071a14; color: #ffffff; padding: 24px 28px;">
          <h1 style="margin: 0; font-size: 20px; letter-spacing: -0.01em;">ASCENT ECO RESORTS &amp; CONVENTIONS</h1>
          <p style="margin: 6px 0 0; color: #e3c474; font-size: 13px;">Booking Confirmation &amp; Official Receipt</p>
        </div>
        <div style="padding: 26px 28px; background: #ffffff;">
          <p style="margin: 0 0 14px; font-size: 15px;">Dear <strong>${booking.customer_name}</strong>,</p>
          <p style="margin: 0 0 18px; font-size: 14.5px; line-height: 1.55;">
            Thank you for booking <strong>${eventName}</strong>. Your payment has been verified successfully.
            Please present your booking reference at the resort entry desk on <strong>31 December 2026</strong>.
          </p>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 18px;">
            <tr><td style="padding: 8px 0; color: #46504b; border-bottom: 1px solid #eee;">Booking Reference</td><td style="padding: 8px 0; text-align: right; font-weight: bold; border-bottom: 1px solid #eee;">${booking.booking_ref}</td></tr>
            ${receipt ? `<tr><td style="padding: 8px 0; color: #46504b; border-bottom: 1px solid #eee;">Receipt Number</td><td style="padding: 8px 0; text-align: right; font-weight: bold; color: #015440; border-bottom: 1px solid #eee;">${receipt.receipt_number}</td></tr>` : ""}
            <tr><td style="padding: 8px 0; color: #46504b; border-bottom: 1px solid #eee;">Total Attendees</td><td style="padding: 8px 0; text-align: right; border-bottom: 1px solid #eee;">${booking.total_attendees} (${booking.paid_tickets} Paid + ${booking.complimentary_tickets} Free)</td></tr>
            <tr><td style="padding: 8px 0; color: #46504b; border-bottom: 1px solid #eee;">Amount Paid</td><td style="padding: 8px 0; text-align: right; font-weight: bold; border-bottom: 1px solid #eee;">${totalPaid}</td></tr>
            <tr><td style="padding: 8px 0; color: #46504b;">Verified Time</td><td style="padding: 8px 0; text-align: right;">${formatIstDateTime(new Date().toISOString())}</td></tr>
          </table>
          <p style="margin: 0 0 18px;">
            <a href="${receiptUrl}" style="display: inline-block; background: #071a14; color: #ffffff; text-decoration: none; padding: 11px 18px; border-radius: 6px; font-weight: bold; font-size: 14px;">View Booking Confirmation</a>
          </p>
          <p style="margin: 0; font-size: 12.5px; color: #46504b; line-height: 1.5;">
            Note: Entry passes cover event admission only. Food &amp; beverages (50% OFF offer) are billed separately at the venue.<br/>
            Helpdesk: +91 99661 30202 | ascentecoresorts@gmail.com
          </p>
        </div>
      </div>
    `;

    const text = [
      `ASCENT ECO RESORTS & CONVENTIONS — BOOKING CONFIRMED`,
      `Event: ${eventName}`,
      `Booking Reference: ${booking.booking_ref}`,
      receipt ? `Receipt Number: ${receipt.receipt_number}` : "",
      `Attendees: ${booking.total_attendees} (${booking.paid_tickets} Paid + ${booking.complimentary_tickets} Free)`,
      `Amount Paid: ${totalPaid}`,
      `View Confirmation: ${receiptUrl}`,
      `Helpdesk: +91 99661 30202 | ascentecoresorts@gmail.com`,
    ]
      .filter(Boolean)
      .join("\n");

    await transporter.sendMail({
      from: getFromAddress(),
      to: booking.email,
      subject: `Booking Confirmed: ${eventName} (${booking.booking_ref})`,
      text,
      html,
      attachments: pdfBuf && receipt
        ? [{ filename: `${receipt.receipt_number}.pdf`, content: pdfBuf, contentType: "application/pdf" }]
        : [],
    });

    return { sent: true, status: "sent" };
  } catch (err) {
    return {
      sent: false,
      status: "send_failed",
      error: err instanceof Error ? err.message : "SMTP send failed",
    };
  }
}

/**
 * Sends an Administrator Password Reset email containing the one-time reset token.
 */
export async function sendAdminPasswordResetEmail({ email, resetToken }) {
  if (!isSmtpConfigured()) {
    return { sent: false, status: "smtp_not_configured" };
  }

  try {
    const transporter = createTransporter();
    const origin = (process.env.FRONTEND_ORIGIN || "https://www.ascentecoresorts.in").replace(/\/+$/, "");
    await transporter.sendMail({
      from: getFromAddress(),
      to: email,
      subject: "ASCENT Admin — Password Reset Request",
      text: [
        "A password reset was requested for your ASCENT Admin account.",
        `One-time Reset Token (valid for 30 minutes): ${resetToken}`,
        `Complete reset at: ${origin}/admin/login`,
        "If you did not request this reset, you can safely ignore this email.",
      ].join("\n\n"),
    });
    return { sent: true, status: "sent" };
  } catch (err) {
    return {
      sent: false,
      status: "send_failed",
      error: err instanceof Error ? err.message : "SMTP send failed",
    };
  }
}

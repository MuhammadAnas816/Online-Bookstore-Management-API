const nodemailer = require('nodemailer');

/**
 * Reads SMTP configuration from environment variables.
 * Supports generic SMTP servers and Gmail App Passwords out of the box.
 */
const getSmtpConfig = () => {
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  const pass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').trim();
  const isGmail = user.toLowerCase().endsWith('@gmail.com');

  const host = (process.env.SMTP_HOST || (isGmail ? 'smtp.gmail.com' : '')).trim();
  const port = Number(process.env.SMTP_PORT || (isGmail ? 465 : 587));
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === 'true'
      : port === 465;
  const from = (process.env.SMTP_FROM || (user ? `BookVault Security <${user}>` : '')).trim();

  const configured = Boolean(host && user && pass);
  return { configured, host, port, secure, user, pass, from };
};

let cachedTransporter = null;
let cachedKey = '';

const getTransporter = () => {
  const cfg = getSmtpConfig();
  if (!cfg.configured) {
    return null;
  }

  const key = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}`;
  if (!cachedTransporter || cachedKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
    cachedKey = key;
  }

  return { transporter: cachedTransporter, from: cfg.from };
};

/**
 * Sends a 6-digit login OTP email to the store owner.
 */
const sendOtpEmail = async ({ to, otp, ownerName = 'Store Owner', ttlMinutes = 5 }) => {
  const mailClient = getTransporter();
  if (!mailClient) {
    const err = new Error(
      'Email OTP service is not configured. Set SMTP_USER (your Gmail) and SMTP_PASS (Gmail App Password) in environment variables.'
    );
    err.statusCode = 503;
    err.error = 'Service Unavailable';
    throw err;
  }

  const subject = `${otp} is your BookVault Owner Login Code`;

  const text = [
    `Hello ${ownerName},`,
    '',
    `Your BookVault one-time verification code is: ${otp}`,
    '',
    `This code expires in ${ttlMinutes} minutes. Do not share it with anyone.`,
    'If you did not request this login, you can safely ignore this email.',
    '',
    '— BookVault Security',
  ].join('\n');

  const html = `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:24px;background:#f4f6f9;font-family:'Segoe UI',Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="padding:20px 24px;background:linear-gradient(135deg,#059669,#0284c7);color:#ffffff;">
        <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;">BookVault</div>
        <div style="font-size:12px;opacity:0.9;margin-top:2px;">Owner Login Verification</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        <p style="margin:0 0 12px;font-size:14px;color:#334155;">Hello <strong>${ownerName}</strong>,</p>
        <p style="margin:0 0 18px;font-size:14px;color:#334155;line-height:1.5;">
          Use the one-time password (OTP) below to sign in to your BookVault Owner Dashboard:
        </p>
        <div style="margin:0 0 18px;padding:16px;text-align:center;background:#f1f5f9;border:1px dashed #059669;border-radius:10px;font-family:Consolas,'Courier New',monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#0f172a;">
          ${otp}
        </div>
        <p style="margin:0 0 10px;font-size:13px;color:#475569;">
          This code expires in <strong>${ttlMinutes} minutes</strong> and can only be used once.
        </p>
        <p style="margin:0;font-size:12px;color:#64748b;">
          If you did not request this sign-in, please ignore this email — your account remains secure.
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:12px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;text-align:center;">
        Automated security message from BookVault &bull; Do not share this code.
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  const info = await mailClient.transporter.sendMail({
    from: mailClient.from,
    to,
    subject,
    text,
    html,
  });

  return {
    messageId: info.messageId,
    accepted: info.accepted,
  };
};

module.exports = {
  getSmtpConfig,
  sendOtpEmail,
};

import nodemailer from 'nodemailer';

let _transporter = null;

function hasSmtpConfig() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter() {
  if (_transporter) return _transporter;
  if (hasSmtpConfig()) {
    _transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  } else {
    // Dev JSON stream fallback so mailer works cleanly without crashing when SMTP isn't configured
    _transporter = nodemailer.createTransport({ jsonTransport: true });
  }
  return _transporter;
}

export async function sendMail({ to, subject, html, text }) {
  const from = process.env.SMTP_FROM || 'BBlog <no-reply@bblog.dev>';
  const transporter = getTransporter();
  const info = await transporter.sendMail({ from, to, subject, html, text });

  if (!hasSmtpConfig()) {
    console.log(`[Dev Mailer] To: ${to} | Subject: ${subject}`);
  }
  return { sent: true, messageId: info.messageId, smtpConfigured: hasSmtpConfig() };
}

export async function sendWelcomeEmail(user) {
  return sendMail({
    to: user.email,
    subject: 'Welcome to BBlog — Independent Publishing',
    html: `
      <div style="font-family: Georgia, serif; max-width: 560px; margin: 0 auto; color: #141413;">
        <h2>Welcome to BBlog, ${user.name}.</h2>
        <p>Your account (<strong>@${user.username}</strong>) is ready. You can publish essays, track readership analytics, and explore AI-assisted research tools.</p>
        <p style="margin-top: 24px; font-size: 13px; color: #5C5A55;">— The BBlog Team</p>
      </div>
    `,
    text: `Welcome to BBlog, ${user.name}! Your account (@${user.username}) is ready.`,
  });
}

export async function sendPasswordResetEmail(user, resetUrl) {
  return sendMail({
    to: user.email,
    subject: 'Reset your BBlog password',
    html: `
      <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto; color: #141413;">
        <h2>Password Reset Request</h2>
        <p>Hi ${user.name}, click the button below to set a new password. This link expires in 30 minutes.</p>
        <p style="margin: 24px 0;">
          <a href="${resetUrl}" style="background:#141413;color:#FAF8F5;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">
            Reset Password
          </a>
        </p>
        <p style="font-size: 12px; color: #5C5A55;">Or copy this link: ${resetUrl}</p>
      </div>
    `,
    text: `Reset your BBlog password using this link (expires in 30 mins): ${resetUrl}`,
  });
}

export async function sendSubscriptionEmail(user, planName) {
  return sendMail({
    to: user.email,
    subject: `BBlog Membership Activated — ${planName}`,
    html: `
      <div style="font-family: Georgia, serif; max-width: 560px; margin: 0 auto; color: #141413;">
        <h2>Thank you for upgrading, ${user.name}!</h2>
        <p>Your <strong>${planName}</strong> membership is now active. Enjoy full access to member essays, LangGraph Co-Writer, audio editions, and deep analytics.</p>
      </div>
    `,
    text: `Your BBlog ${planName} membership is now active.`,
  });
}

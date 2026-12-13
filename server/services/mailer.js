import nodemailer from 'nodemailer';

function createGmailTransporter(gmailUser, gmailAppPassword) {
  if (!gmailUser || !gmailAppPassword) {
    throw new Error(
      'Gmail address and App Password must be configured in Settings before using Gmail SMTP.'
    );
  }
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: gmailUser.trim(),
      pass: gmailAppPassword.replace(/[\s-]+/g, ''),
    },
  });
}

function formatGmailAuthError(err) {
  const msg = String(err?.message || err || '');
  if (err?.code === 'EAUTH' || msg.includes('535') || msg.includes('BadCredentials')) {
    return new Error(
      'Gmail rejected login (535 BadCredentials). Regular Gmail passwords do not work for SMTP — enable 2-Step Verification on your Google account, generate a 16-character App Password at https://myaccount.google.com/apppasswords, and paste it in Settings.'
    );
  }
  return err instanceof Error ? err : new Error(msg);
}

export async function verifyGmailSmtp({ gmailUser, gmailAppPassword }) {
  const transporter = createGmailTransporter(gmailUser, gmailAppPassword);
  try {
    await transporter.verify();
    return { ok: true, user: gmailUser.trim() };
  } catch (err) {
    throw formatGmailAuthError(err);
  }
}

export async function sendViaGmailSmtp({
  gmailUser,
  gmailAppPassword,
  to,
  subject,
  body,
  senderName,
}) {
  if (!to) {
    throw new Error('Lead does not have an email address.');
  }
  if (!subject || !body) {
    throw new Error('Email subject and body are required.');
  }

  const transporter = createGmailTransporter(gmailUser, gmailAppPassword);
  const fromLabel = senderName ? `"${senderName}" <${gmailUser.trim()}>` : gmailUser.trim();

  try {
    const info = await transporter.sendMail({
      from: fromLabel,
      to: to.trim(),
      subject: subject.trim(),
      text: body,
    });

    return {
      messageId: info.messageId,
      accepted: info.accepted,
    };
  } catch (err) {
    throw formatGmailAuthError(err);
  }
}

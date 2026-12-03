import nodemailer from 'nodemailer';
import { Resend } from 'resend';

function createSmtpTransporter() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

async function dispatchEmail({ to, subject, html, text }) {
  const transporter = createSmtpTransporter();
  if (transporter) {
    try {
      const fromAddress = process.env.SMTP_USER
        ? `Job Hunter <${process.env.SMTP_USER}>`
        : process.env.SMTP_FROM;
      await transporter.sendMail({
        from: fromAddress,
        to,
        subject,
        text,
        html,
      });
      return { delivered: true, provider: 'smtp' };
    } catch (smtpError) {
      console.warn('SMTP email dispatch failed, trying Resend fallback:', smtpError.message);
    }
  }

  if (process.env.RESEND_API_KEY) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY);
      const { error } = await resend.emails.send({
        from: process.env.RESEND_FROM || 'Job Hunter <onboarding@resend.dev>',
        to: [to],
        subject,
        html,
        text,
      });
      if (error) {
        throw new Error(error.message || 'Resend delivery error');
      }
      return { delivered: true, provider: 'resend' };
    } catch (resendError) {
      console.error('Resend fallback failed:', resendError.message);
      throw new Error('Failed to send email via SMTP and Resend');
    }
  }

  throw new Error('No email transport configured');
}

function buildOtpHtml({ name, otp, heading, intro }) {
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px; background: #0f172a; color: #f8fafc; border-radius: 16px;">
      <div style="margin-bottom: 24px;">
        <span style="display: inline-block; padding: 6px 12px; background: #10b981; color: #052e16; font-weight: 800; border-radius: 8px; font-size: 14px; letter-spacing: 0.04em;">JOB HUNTER</span>
      </div>
      <h1 style="font-size: 22px; font-weight: 700; margin: 0 0 12px; color: #ffffff;">${heading}</h1>
      <p style="font-size: 15px; line-height: 1.6; color: #cbd5e1; margin: 0 0 24px;">
        Hi ${name || 'there'}, ${intro} This code expires in <strong>10 minutes</strong>.
      </p>
      <div style="background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 20px; text-align: center; margin-bottom: 24px;">
        <span style="font-size: 34px; font-weight: 800; letter-spacing: 0.3em; color: #34d399; font-family: monospace;">${otp}</span>
      </div>
      <p style="font-size: 13px; color: #94a3b8; margin: 0;">
        If you didn't request this code, you can safely ignore this email.
      </p>
    </div>
  `;
}

export async function sendOtpEmail({ to, name, otp }) {
  const subject = `${otp} is your Job Hunter verification code`;
  const html = buildOtpHtml({
    name,
    otp,
    heading: 'Verify your email address',
    intro: 'use the 6-digit verification code below to complete your Job Hunter sign-up.',
  });
  const text = `Hi ${name || 'there'}, your Job Hunter verification code is ${otp}. It expires in 10 minutes.`;
  return dispatchEmail({ to, subject, html, text });
}

export async function sendPasswordResetOtpEmail({ to, name, otp }) {
  const subject = `${otp} is your Job Hunter password reset code`;
  const html = buildOtpHtml({
    name,
    otp,
    heading: 'Reset your password',
    intro: 'use the 6-digit OTP below to set a new password for your Job Hunter account.',
  });
  const text = `Hi ${name || 'there'}, your Job Hunter password reset code is ${otp}. It expires in 10 minutes.`;
  return dispatchEmail({ to, subject, html, text });
}

export async function sendDeadlineReminderEmail({ to, name, jobs }) {
  const rows = jobs
    .map((j) => {
      const deadlineStr = new Date(j.deadline).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      return `
        <li style="margin-bottom: 14px; padding: 12px 14px; background: #1e293b; border-radius: 10px; border: 1px solid #334155;">
          <div style="font-weight: 700; color: #ffffff; font-size: 15px;">${j.title} — ${j.company}</div>
          <div style="color: #34d399; font-size: 13px; margin-top: 4px;">Package: ${j.packageDisplay} · Deadline: ${deadlineStr}</div>
          ${j.applyUrl ? `<a href="${j.applyUrl}" style="display: inline-block; margin-top: 8px; color: #38bdf8; font-size: 13px;">Open Application Portal →</a>` : ''}
        </li>
      `;
    })
    .join('');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px; background: #0f172a; color: #f8fafc; border-radius: 16px;">
      <div style="margin-bottom: 20px;">
        <span style="display: inline-block; padding: 6px 12px; background: #f59e0b; color: #451a03; font-weight: 800; border-radius: 8px; font-size: 13px;">DEADLINE ALERT</span>
      </div>
      <h1 style="font-size: 21px; font-weight: 700; margin: 0 0 10px;">Applications closing soon!</h1>
      <p style="font-size: 14px; color: #cbd5e1; margin: 0 0 18px;">
        Hi ${name || 'there'}, the following saved roles in your Job Hunter tracker are closing within 48 hours:
      </p>
      <ul style="list-style: none; padding: 0; margin: 0 0 20px;">${rows}</ul>
      <p style="font-size: 12px; color: #94a3b8; margin: 0;">You received this because you saved these jobs in Job Hunter.</p>
    </div>
  `;

  const text = `Job Hunter Deadline Alert: ${jobs.map((j) => `${j.title} at ${j.company} (Deadline: ${new Date(j.deadline).toDateString()})`).join('; ')}`;
  return dispatchEmail({
    to,
    subject: `Deadline Alert: ${jobs.length} saved job${jobs.length > 1 ? 's' : ''} closing soon`,
    html,
    text,
  });
}

export async function sendSavedSearchDigestEmail({ to, name, searchName, jobs }) {
  const rows = jobs
    .slice(0, 8)
    .map((j) => {
      const deadlineStr = new Date(j.deadline).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
      });
      return `
        <li style="margin-bottom: 12px; padding: 12px 14px; background: #1e293b; border-radius: 10px; border: 1px solid #334155;">
          <div style="font-weight: 700; color: #ffffff; font-size: 15px;">${j.title} — ${j.company}</div>
          <div style="color: #a5b4fc; font-size: 13px; margin-top: 4px;">${j.location} · ${j.packageDisplay} · Closes ${deadlineStr}</div>
        </li>
      `;
    })
    .join('');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px; background: #0f172a; color: #f8fafc; border-radius: 16px;">
      <div style="margin-bottom: 18px;">
        <span style="display: inline-block; padding: 6px 12px; background: #4f46e5; color: #ffffff; font-weight: 700; border-radius: 8px; font-size: 12px;">SAVED SEARCH ALERT</span>
      </div>
      <h1 style="font-size: 20px; margin: 0 0 10px;">Matches for "${searchName}"</h1>
      <p style="font-size: 14px; color: #cbd5e1; margin: 0 0 18px;">Hi ${name || 'there'}, here are the latest live jobs matching your saved search:</p>
      <ul style="list-style: none; padding: 0; margin: 0;">${rows}</ul>
    </div>
  `;
  const text = `Job Hunter Matches for ${searchName}: ${jobs.slice(0, 8).map((j) => `${j.title} at ${j.company} (${j.packageDisplay})`).join('; ')}`;
  return dispatchEmail({
    to,
    subject: `Job Hunter Alert: ${jobs.length} matches for "${searchName}"`,
    html,
    text,
  });
}

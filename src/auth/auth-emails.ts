import type { MailMessage } from '../mail/mailer';

export function buildVerificationCodeEmail(
  to: string,
  code: string,
  validForMinutes: number,
): MailMessage {
  return {
    to,
    subject: `${code} is your Avelliq verification code`,
    text: `Your Avelliq verification code is ${code}. It expires in ${validForMinutes} minutes. If you did not request it, you can ignore this email.`,
    html: `<p>Your Avelliq verification code is:</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p>
<p>It expires in ${validForMinutes} minutes. If you did not request it, you can ignore this email.</p>`,
  };
}

export function buildPasswordResetEmail(
  to: string,
  resetUrl: string,
  validForMinutes: number,
): MailMessage {
  return {
    to,
    subject: 'Reset your Avelliq password',
    text: `Reset your Avelliq password here: ${resetUrl}\nThe link expires in ${validForMinutes} minutes. If you did not ask to reset your password, you can ignore this email.`,
    html: `<p>We received a request to reset your Avelliq password.</p>
<p><a href="${resetUrl}">Reset your password</a></p>
<p>The link expires in ${validForMinutes} minutes. If you did not ask to reset your password, you can ignore this email.</p>`,
  };
}

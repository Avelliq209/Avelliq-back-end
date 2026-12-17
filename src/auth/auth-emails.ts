import {
  EMAIL_BRAND,
  emailButton,
  emailParagraph,
  escapeHtml,
  renderEmailLayout,
} from '../mail/email-layout';
import type { MailMessage } from '../mail/mailer';

export function buildVerificationCodeEmail(
  to: string,
  code: string,
  validForMinutes: number,
  clientUrl: string,
): MailMessage {
  const codeBlock = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px">
<tr><td align="center" style="background-color:${EMAIL_BRAND.sand};border-radius:12px;padding:20px 12px;font-family:${EMAIL_BRAND.bodyFont};font-size:34px;font-weight:700;line-height:40px;letter-spacing:10px;color:${EMAIL_BRAND.primary}">${escapeHtml(code)}</td></tr>
</table>`;

  return {
    to,
    subject: `${code} is your Avelliq verification code`,
    text: `Your Avelliq verification code is ${code}. It expires in ${validForMinutes} minutes. If you did not request it, you can ignore this email.`,
    html: renderEmailLayout({
      clientUrl,
      preheader: `Your code expires in ${validForMinutes} minutes.`,
      heading: 'Verify your email',
      content: [
        emailParagraph(
          'Enter this code on the Avelliq sign up page to confirm your email address.',
        ),
        codeBlock,
        emailParagraph(
          `The code expires in ${validForMinutes} minutes. If you did not try to create an Avelliq account, you can safely ignore this email.`,
        ),
      ].join('\n'),
    }),
  };
}

export function buildPasswordResetEmail(
  to: string,
  resetUrl: string,
  validForMinutes: number,
  clientUrl: string,
): MailMessage {
  return {
    to,
    subject: 'Reset your Avelliq password',
    text: `Reset your Avelliq password here: ${resetUrl}\nThe link expires in ${validForMinutes} minutes. If you did not ask to reset your password, you can ignore this email.`,
    html: renderEmailLayout({
      clientUrl,
      preheader: `This link expires in ${validForMinutes} minutes.`,
      heading: 'Reset your password',
      content: [
        emailParagraph(
          'We received a request to reset the password for your Avelliq account. Choose a new one with the button below.',
        ),
        emailButton(resetUrl, 'Reset Password'),
        emailParagraph(
          `The link expires in ${validForMinutes} minutes and can be used once. If you did not ask to reset your password, you can ignore this email and your password will stay the same.`,
        ),
        `<p style="margin:0;font-family:${EMAIL_BRAND.bodyFont};font-size:13px;line-height:20px;color:${EMAIL_BRAND.muted}">If the button does not work, paste this link into your browser:<br><a href="${escapeHtml(resetUrl)}" style="color:${EMAIL_BRAND.primary};word-break:break-all">${escapeHtml(resetUrl)}</a></p>`,
      ].join('\n'),
    }),
  };
}

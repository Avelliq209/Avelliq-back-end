// Email clients ignore stylesheets and web fonts unevenly, so the layout uses
// tables, inline styles and system font fallbacks for the brand typefaces.
export const EMAIL_BRAND = {
  primary: '#4C5A3D',
  page: '#F5F2E8',
  card: '#FFFFFF',
  sand: '#F5EFE6',
  ink: '#17201E',
  body: '#374151',
  muted: '#5F6B67',
  border: '#E6E1D6',
  headingFont: "'Playfair Display', Georgia, 'Times New Roman', serif",
  bodyFont: "Montserrat, 'Helvetica Neue', Helvetica, Arial, sans-serif",
} as const;

interface EmailLayoutOptions {
  preheader: string;
  heading: string;
  content: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function emailParagraph(html: string): string {
  return `<p style="margin:0 0 16px;font-family:${EMAIL_BRAND.bodyFont};font-size:15px;line-height:24px;color:${EMAIL_BRAND.body}">${html}</p>`;
}

export function emailButton(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px">
<tr><td align="center" bgcolor="${EMAIL_BRAND.primary}" style="border-radius:999px">
<a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:14px 32px;font-family:${EMAIL_BRAND.bodyFont};font-size:15px;font-weight:600;line-height:20px;color:#FFFFFF;text-decoration:none;border-radius:999px">${escapeHtml(label)}</a>
</td></tr>
</table>`;
}

export function renderEmailLayout({
  preheader,
  heading,
  content,
}: EmailLayoutOptions): string {
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:${EMAIL_BRAND.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${EMAIL_BRAND.page}">
<tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
<tr><td style="padding:0 8px 24px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="36" height="36" align="center" valign="middle" bgcolor="${EMAIL_BRAND.primary}" style="width:36px;height:36px;border-radius:6px;font-family:${EMAIL_BRAND.headingFont};font-size:20px;line-height:36px;color:#FFFFFF">A</td>
<td style="padding-left:10px;font-family:${EMAIL_BRAND.headingFont};font-size:24px;line-height:36px;color:${EMAIL_BRAND.primary}">Avelliq</td>
</tr></table>
</td></tr>
<tr><td style="background-color:${EMAIL_BRAND.card};border:1px solid ${EMAIL_BRAND.border};border-radius:16px;padding:40px 36px">
<h1 style="margin:0 0 16px;font-family:${EMAIL_BRAND.headingFont};font-size:26px;font-weight:600;line-height:34px;color:${EMAIL_BRAND.ink}">${escapeHtml(heading)}</h1>
${content}
</td></tr>
<tr><td style="padding:24px 8px 0;font-family:${EMAIL_BRAND.bodyFont};font-size:12px;line-height:18px;color:${EMAIL_BRAND.muted}">
Avelliq connects families with vetted care professionals across the US.<br>
This is an automated message about your account, so replies are not monitored.<br>
&copy; ${year} Avelliq. All rights reserved.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

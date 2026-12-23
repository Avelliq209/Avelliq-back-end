import PDFDocument from 'pdfkit';

import { WORDMARK } from '../common/branding/wordmark';
import { EMAIL_BRAND } from '../mail/email-layout';

/** PDFs' built-in fonts have no accented letters beyond Western Europe, so names need a real font. */
const FONT_FILES = {
  regular:
    require.resolve('@expo-google-fonts/montserrat/400Regular/Montserrat_400Regular.ttf'),
  bold: require.resolve('@expo-google-fonts/montserrat/600SemiBold/Montserrat_600SemiBold.ttf'),
};

const MARGIN = 56;
const LOGO_WIDTH = 120;
const COLUMN_GAP = 24;

export interface ReceiptRow {
  label: string;
  value: string;
}

export interface ReceiptContent {
  reference: string;
  /** e.g. "Paid" or "Refunded". */
  status: string;
  total: string;
  summary: string;
  details: ReceiptRow[];
  charges: ReceiptRow[];
  /** Printed in bold under the charges. */
  totals: ReceiptRow[];
  footer: string;
}

type Document = PDFKit.PDFDocument;

const contentWidth = (doc: Document) => doc.page.width - MARGIN * 2;

function drawLogo(doc: Document) {
  doc.save().translate(MARGIN, MARGIN);
  doc.scale(LOGO_WIDTH / WORDMARK.width);
  WORDMARK.paths.forEach((path) =>
    doc.path(path).fill(EMAIL_BRAND.primary, 'even-odd'),
  );
  doc.restore();
}

function drawRule(doc: Document) {
  doc
    .moveTo(MARGIN, doc.y)
    .lineTo(doc.page.width - MARGIN, doc.y)
    .lineWidth(0.75)
    .stroke(EMAIL_BRAND.border);
  doc.y += 16;
}

function drawHeading(doc: Document, text: string) {
  doc
    .font('bold')
    .fontSize(11)
    .fillColor(EMAIL_BRAND.primary)
    .text(text, MARGIN, doc.y);
  doc.y += 10;
}

/** Intl puts narrow spaces in times, which the font cannot draw. */
const toPlainSpaces = (text: string) => text.replace(/\s/g, ' ');

/** The label sits on the left and the value on the right; long values wrap within their column. */
function drawRow(doc: Document, { label, value }: ReceiptRow, isBold: boolean) {
  const columnWidth = (contentWidth(doc) - COLUMN_GAP) / 2;
  const valueX = MARGIN + columnWidth + COLUMN_GAP;
  const top = doc.y;

  doc
    .font(isBold ? 'bold' : 'regular')
    .fontSize(isBold ? 11 : 10)
    .fillColor(isBold ? EMAIL_BRAND.ink : EMAIL_BRAND.muted)
    .text(label, MARGIN, top, { width: columnWidth });
  const labelBottom = doc.y;

  doc.fillColor(EMAIL_BRAND.ink).text(toPlainSpaces(value), valueX, top, {
    width: columnWidth,
    align: 'right',
  });
  doc.y = Math.max(labelBottom, doc.y) + 8;
}

function drawSection(
  doc: Document,
  heading: string,
  rows: ReceiptRow[],
  totals: ReceiptRow[] = [],
) {
  drawRule(doc);
  drawHeading(doc, heading);
  rows.forEach((row) => drawRow(doc, row, false));
  totals.forEach((row) => drawRow(doc, row, true));
  doc.y += 8;
}

function drawReceipt(doc: Document, receipt: ReceiptContent) {
  drawLogo(doc);
  doc
    .font('regular')
    .fontSize(10)
    .fillColor(EMAIL_BRAND.muted)
    .text(receipt.reference, MARGIN, MARGIN + 3, {
      width: contentWidth(doc),
      align: 'right',
    });

  doc
    .font('bold')
    .fontSize(22)
    .fillColor(EMAIL_BRAND.ink)
    .text('Receipt', MARGIN, MARGIN + 56);
  doc.y += 12;
  doc
    .fontSize(28)
    .fillColor(EMAIL_BRAND.primary)
    .text(receipt.total, MARGIN, doc.y);
  doc
    .font('regular')
    .fontSize(10)
    .fillColor(EMAIL_BRAND.body)
    .text(`${receipt.status} · ${receipt.summary}`, MARGIN, doc.y + 4);
  doc.y += 24;

  drawSection(doc, 'Details', receipt.details);
  drawSection(doc, 'Charges', receipt.charges, receipt.totals);
  drawRule(doc);
  doc
    .font('regular')
    .fontSize(9)
    .fillColor(EMAIL_BRAND.muted)
    .text(receipt.footer, MARGIN, doc.y, { width: contentWidth(doc) });
}

export function renderReceiptPdf(receipt: ReceiptContent): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER',
      margin: MARGIN,
      lang: 'en-US',
      info: {
        Title: `Avelliq receipt ${receipt.reference}`,
        Author: 'Avelliq',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    Object.entries(FONT_FILES).forEach(([name, file]) =>
      doc.registerFont(name, file),
    );
    drawReceipt(doc, receipt);
    doc.end();
  });
}

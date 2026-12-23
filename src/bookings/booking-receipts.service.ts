import { Injectable, NotFoundException } from '@nestjs/common';

import { getCategoryLabelFor } from '../auth/professional-options';
import type { Prisma } from '../generated/prisma/client';
import {
  formatBookingDate,
  formatBookingDateTime,
  formatCents,
} from '../notifications/notification-templates';
import { PrismaService } from '../prisma/prisma.service';
import { professionalName } from '../professionals/professional-name';
import { type ReceiptContent, renderReceiptPdf } from './receipt-pdf';

const HOUR_MS = 60 * 60 * 1000;
const CENTS_PER_DOLLAR = 100;

/** Care addresses and contacts are left out: people forward receipts. */
const RECEIPT_SELECT = {
  reference: true,
  serviceCategory: true,
  serviceDetail: true,
  startsAt: true,
  endsAt: true,
  timeZone: true,
  hourlyRate: true,
  careAmountCents: true,
  serviceFeeCents: true,
  totalCents: true,
  paymentMethodLabel: true,
  paidAt: true,
  refundedAt: true,
  client: {
    select: { email: true, clientProfile: { select: { fullName: true } } },
  },
  professional: {
    select: {
      professionalProfile: { select: { firstName: true, lastName: true } },
    },
  },
} satisfies Prisma.BookingSelect;

type BookingForReceipt = Prisma.BookingGetPayload<{
  select: typeof RECEIPT_SELECT;
}>;

const formatCareTime = ({
  startsAt,
  endsAt,
  timeZone,
}: Pick<BookingForReceipt, 'startsAt' | 'endsAt' | 'timeZone'>) =>
  new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
    timeZone,
  }).formatRange(startsAt, endsAt);

function toReceipt(booking: BookingForReceipt, paidAt: Date): ReceiptContent {
  const { reference, timeZone, refundedAt, client, professional } = booking;
  const pro = professional.professionalProfile;
  const hours =
    (booking.endsAt.getTime() - booking.startsAt.getTime()) / HOUR_MS;
  const total = formatCents(booking.totalCents);
  const rate = formatCents(booking.hourlyRate * CENTS_PER_DOLLAR);

  return {
    reference,
    status: refundedAt ? 'Refunded' : 'Paid',
    total,
    summary: formatBookingDate(refundedAt ?? paidAt, timeZone),
    details: [
      { label: 'Receipt number', value: reference },
      {
        label: 'Billed to',
        value: client.clientProfile?.fullName ?? client.email,
      },
      {
        label: 'Service',
        value: `${getCategoryLabelFor(booking.serviceCategory)} · ${booking.serviceDetail}`,
      },
      ...(pro
        ? [{ label: 'Care professional', value: professionalName(pro) }]
        : []),
      { label: 'Date of care', value: formatCareTime(booking) },
      { label: 'Payment method', value: booking.paymentMethodLabel },
      {
        label: 'Payment date',
        value: formatBookingDateTime(paidAt, timeZone),
      },
      ...(refundedAt
        ? [
            {
              label: 'Refund date',
              value: formatBookingDateTime(refundedAt, timeZone),
            },
          ]
        : []),
    ],
    charges: [
      {
        label: `Care, ${hours} ${hours === 1 ? 'hour' : 'hours'} at ${rate} per hour`,
        value: formatCents(booking.careAmountCents),
      },
      { label: 'Service fee', value: formatCents(booking.serviceFeeCents) },
    ],
    totals: refundedAt
      ? [
          { label: 'Total paid', value: total },
          { label: 'Refunded', value: `-${total}` },
          { label: 'Balance', value: formatCents(0) },
        ]
      : [{ label: 'Total paid', value: total }],
    footer:
      'All amounts are in US dollars. Questions about this receipt? Open Help & Support in your Avelliq dashboard.',
  };
}

@Injectable()
export class BookingReceiptsService {
  constructor(private readonly prisma: PrismaService) {}

  async getReceiptPdf(clientId: string, reference: string): Promise<Buffer> {
    const booking = await this.prisma.booking.findFirst({
      where: { clientId, reference, paidAt: { not: null } },
      select: RECEIPT_SELECT,
    });
    if (!booking?.paidAt) throw new NotFoundException('Receipt not found.');
    return renderReceiptPdf(toReceipt(booking, booking.paidAt));
  }
}

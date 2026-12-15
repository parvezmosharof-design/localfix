import React from 'react';
import { notFound, redirect } from 'next/navigation';
import { BookingDetailClient } from '@/components/BookingDetailClient';
import { dashboardPathForRole, getVerifiedActiveUser } from '@/lib/auth';
import { fetchBookingDetail } from '@/lib/booking-detail-data';
import { parsePositiveIntId } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export default async function BookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getVerifiedActiveUser();
  if (!user) {
    redirect('/login');
  }

  const { id: rawId } = await params;
  const bookingId = parsePositiveIntId(rawId);
  if (!bookingId) {
    notFound();
  }

  const res = await fetchBookingDetail(bookingId, user, { includeMessages: true });
  if (res.kind === 'not_found') {
    notFound();
  }
  if (res.kind === 'forbidden') {
    redirect(dashboardPathForRole(user.role));
  }

  return (
    <BookingDetailClient
      currentUserId={user.id}
      viewerRole={user.role}
      initialBooking={res.booking}
      initialMessages={res.messages}
    />
  );
}

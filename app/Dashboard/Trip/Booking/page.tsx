import { redirect } from 'next/navigation';

export default function BookingTripsRedirect() {
  redirect('/Dashboard/Trip');
}

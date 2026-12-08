import { paymentPage } from './_page.js';
export function onRequestGet() {
  return paymentPage('Payment submitted', 'Your payment return has been received. Your booking is not confirmed until payment is independently verified. Check your bookings for updates.');
}

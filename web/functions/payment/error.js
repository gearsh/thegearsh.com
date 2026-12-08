import { paymentPage } from './_page.js';
export function onRequestGet() {
  return paymentPage('Payment not confirmed', 'Your payment may have been cancelled or interrupted. Check your booking before attempting another payment to avoid duplicate charges.');
}

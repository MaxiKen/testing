import { StorageService } from "./storage-service.js";
import { DEMO_BOOKINGS } from "../data/bookings.js";
/* DEMO booking service. Later: POST /api/bookings etc. */
export const BookingService = {
  create(data) {
    const reference = data.reference || "MA-" + Math.random().toString(36).slice(2, 8).toUpperCase();
    const booking = { ...data, reference, status: "pending", createdAt: new Date().toISOString().slice(0, 10), demo: true };
    StorageService.saveBooking(booking);
    return booking;
  },
  getByReference(reference, email = "") {
    const ref = String(reference).trim().toUpperCase();
    const all = [...StorageService.getBookings(), ...DEMO_BOOKINGS];
    return all.find(b => b.reference.toUpperCase() === ref &&
      (!email || b.guest.email.toLowerCase() === email.trim().toLowerCase())) || null;
  },
  getGuestBookings() {
    return [...StorageService.getBookings(), ...DEMO_BOOKINGS];
  },
  cancel(reference) { StorageService.updateBooking(reference, { status: "cancelled" }); }
};

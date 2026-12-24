/* One clearly-labelled demo booking so Booking Lookup and
   My Bookings can be tried immediately.
   Try reference DEMO-123456 with email guest@example.com */
export const DEMO_BOOKINGS = [
  {
    reference: "DEMO-123456", apartmentId: "apt-001", status: "confirmed",
    checkIn: "2027-01-15", checkOut: "2027-01-18", adults: 2, children: 0,
    guest: { firstName: "Demo", lastName: "Guest", email: "guest@example.com", phone: "+234 800 000 0000", country: "Nigeria" },
    nights: 3, total: 265000, createdAt: "2026-12-20", demo: true
  }
];

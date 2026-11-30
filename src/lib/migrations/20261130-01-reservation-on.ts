import type { Db } from "mongodb";
import type { Celebration } from "../celebrations";
import type { Migration } from "./index";

// "Show Reservation" (Celebration Info tab) used to be ignored by the public
// site, which always showed the Reservation page. Now that it hides the page,
// turn it on for every existing celebration so no live site loses its RSVP —
// an admin unticks it where reservations aren't wanted.
export const reservationOn: Migration = {
  id: "20261130-01-reservation-on",
  description: "Turn on Show Reservation for existing celebrations (the public site now honours it)",
  async up(db: Db) {
    const result = await db
      .collection<Celebration>("Celebrations")
      .updateMany({ showReservation: { $ne: true } }, { $set: { showReservation: true } });
    return result.modifiedCount ? `turned on for ${result.modifiedCount} celebration(s)` : "skipped — already on everywhere";
  },
};

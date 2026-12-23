import { and, asc, gte, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";

export async function roomBookingsBetween(from: string, to: string) {
  const db = await getDb();
  return db.select().from(schema.roomBookings).where(and(gte(schema.roomBookings.date, from), lte(schema.roomBookings.date, to))).orderBy(asc(schema.roomBookings.date), asc(schema.roomBookings.startMin));
}

import { SplitText } from "@/components/motion";
import { MeetingRoom } from "@/components/MeetingRoom";
import { requireUser } from "@/lib/auth";
import { getSettings, usersById } from "@/lib/data";
import { runsDesk } from "@/lib/desk";
import { roomBookingsBetween } from "@/lib/room";
import { ROOM_DAYS, roomHours } from "@/lib/room-shared";
import { addDays, cairoDate, cairoMinutes, fmtDate, isWorkingDay } from "@/lib/time";

/** Meeting room: is it free now, what's booked, and a quick way to book it. */
export default async function RoomPage() {
  const u = await requireUser();
  const now = new Date(), today = cairoDate(now);
  const days = Array.from({ length: ROOM_DAYS }, (_, i) => addDays(today, i));
  const [s, people, bookings] = await Promise.all([getSettings(), usersById(), roomBookingsBetween(today, days[days.length - 1])]);
  return (
    <div className="stack-lg">
      <div className="view-head"><div className="titles"><span className="label">Book it, use it, free it</span><SplitText text="Meeting room" /></div></div>
      <MeetingRoom
        key={today}
        days={days.map((d, i) => ({ date: d, top: i === 0 ? "Today" : fmtDate(d, { day: undefined, month: undefined }), num: Number(d.slice(8)), label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : fmtDate(d, { weekday: "long", month: "long" }), off: !isWorkingDay(d, s) }))}
        bookings={bookings.map((b) => ({ id: b.id, date: b.date, startMin: b.startMin, endMin: b.endMin, title: b.title, who: people.get(b.userId)?.name ?? "Someone", mine: b.userId === u.id }))}
        hours={roomHours(s)}
        minute={cairoMinutes(now)}
        canCancelAll={runsDesk(u)}
      />
    </div>
  );
}

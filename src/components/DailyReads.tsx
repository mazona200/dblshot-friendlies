import { dailyReads } from "@/lib/reads";
import { cairoDate, fmtDate } from "@/lib/time";
import { ReadsView } from "./ReadsView";

/** Today's marketing and software stories. Shows nothing if no source answers. */
export async function DailyReads() {
  const reads = await dailyReads();
  if (!reads.length) return null;
  return <ReadsView items={reads.map(({ at, ...r }) => ({ ...r, date: fmtDate(cairoDate(new Date(at)), { year: undefined }) }))} />;
}

export function DailyReadsLoading() {
  return <section className="card block reads" aria-hidden="true"><div className="block-head"><h2>Daily reads</h2></div><div className="reads-wait" /></section>;
}

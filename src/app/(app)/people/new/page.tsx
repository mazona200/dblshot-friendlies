import Link from "next/link";
import { redirect } from "next/navigation";
import { SplitText } from "@/components/motion";
import { requireUser } from "@/lib/auth";
import { allUsers, getSettings } from "@/lib/data";
import { createPerson } from "@/app/actions";
import { ActionForm, Submit } from "@/components/forms";
import { CcSelect, ManagerSelect, TeamsList } from "../shared";

export default async function NewPersonPage() {
  const me = await requireUser();
  if (!me.isAdmin) redirect("/");
  const [people, s] = await Promise.all([allUsers(), getSettings()]);
  const active = people.filter((p) => p.active);
  return (
    <div className="stack-lg person-page">
      <Link prefetch={false} href="/people" transitionTypes={["nav-back"]} className="back-link">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m15 6-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        People
      </Link>
      <div className="view-head"><div className="titles"><span className="label">New account</span><SplitText text="Add a person" /></div></div>
      <ActionForm action={createPerson} className="card block person-form" resetOnOk>
        <TeamsList people={people} />
        <section>
          <h2>Profile</h2>
          <div className="grid2">
            <label className="field"><span>Full name</span><input type="text" name="name" required placeholder="e.g. Nour Ahmed" /></label>
            <label className="field"><span>Job title <span className="opt">(optional)</span></span><input type="text" name="title" placeholder="e.g. Designer" /></label>
          </div>
          <label className="field"><span>Work email</span><input type="email" name="email" required autoCapitalize="none" spellCheck={false} placeholder="e.g. nour@dblshot.co" /></label>
        </section>
        <section>
          <h2>Team and approvals</h2>
          <div className="grid2">
            <label className="field"><span>Team <span className="opt">(optional)</span></span><input type="text" name="team" list="teams" placeholder="e.g. Software" /></label>
            <label className="field"><span>Manager (first approval)</span><ManagerSelect people={active} value={null} /></label>
          </div>
          <label className="field"><span>Also tell <span className="opt">(FYI only, can&apos;t approve)</span></span><CcSelect people={active} value={null} /></label>
        </section>
        <section>
          <h2>Leave</h2>
          <div className="grid2">
            <label className="field"><span>Started at Dblshot</span><input type="date" name="startDate" /></label>
            <label className="field"><span>Birthday <span className="opt">(optional)</span></span><input type="date" name="birthday" /></label>
            <label className="field"><span>Yearly annual days <span className="opt">(only to override)</span></span><input type="number" name="annualDays" min={0} max={60} step={0.5} placeholder="Automatic" /></label>
          </div>
          <p className="hint">With a start date: {s.firstYearDays} days in the first year (shared by months worked), {s.annualDays} from their 1-year anniversary.</p>
        </section>
        <section>
          <h2>Access</h2>
          <div className="toggles">
            <label className="toggle"><input type="checkbox" name="isHr" /><span><b>HR</b><small>Sees everyone&apos;s requests, attendance and Leek wa el 3aleek</small></span></label>
            <label className="toggle"><input type="checkbox" name="isCeo" /><span><b>CEO</b><small>Gives final approval</small></span></label>
            <label className="toggle"><input type="checkbox" name="isIntern" /><span><b>Intern</b><small>Annual leave only after 6 months, per Egyptian law</small></span></label>
            <label className="toggle"><input type="checkbox" name="noAttendance" /><span><b>No attendance</b><small>Doesn&apos;t punch in, not counted (e.g. freelancers)</small></span></label>
            <label className="toggle"><input type="checkbox" name="isAdmin" /><span><b>Admin</b><small>Adds people and edits settings</small></span></label>
          </div>
        </section>
        <div className="form-foot"><Submit pendingText="Creating…">Create account <span className="arr" aria-hidden="true">→</span></Submit></div>
      </ActionForm>
    </div>
  );
}

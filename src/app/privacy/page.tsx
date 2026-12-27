import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/Brand";

export const metadata: Metadata = { title: "Privacy policy · Dblshot Friendlies" };

const UPDATED = "23 December 2026";

/** Public privacy policy (required by Google Play and the App Store). */
export default function PrivacyPage() {
  return (
    <div className="legal-wrap">
      <article className="legal">
        <Brand />
        <h1>Privacy policy</h1>
        <p className="muted">Last updated {UPDATED}</p>

        <p>Dblshot Friendlies (&ldquo;the app&rdquo;) is an internal tool run by Dblshot for its employees to record attendance and manage time off. This policy explains what the app collects and how it is used.</p>

        <h2>What we collect</h2>
        <ul>
          <li><b>Account details:</b> your name, work email (@dblshot.co), job title and an encrypted password.</li>
          <li><b>Attendance:</b> the times you punch in and out, and whether a punch came from the office QR code.</li>
          <li><b>Location (optional):</b> if you allow it when punching from the app, your location at that moment, used only to record whether you were at the office. While the Home page is open, your phone also uses your location to show you on the map and, if auto punch-in is on, to notice when you enter the office zone. That stays on your phone: only the location of a punch is sent and saved. The app doesn&apos;t follow you while it&apos;s closed or in the background. The map pictures of the office area come from OpenStreetMap.</li>
          <li><b>Requests:</b> leave and work-from-home requests, notes you add, and approval decisions.</li>
          <li><b>Notifications:</b> if you turn them on, a device token used to send you notifications.</li>
          <li><b>Mobile number (optional):</b> if you add it, it is shown to teammates in the team directory so they can call or WhatsApp you.</li>
          <li><b>Mood check-in (optional):</b> the emoji you pick each day. HR and the CEO see each person&rsquo;s answer; everyone else sees only the team average.</li>
          <li><b>Team fun:</b> quotes you add or vote for, and birthday wishes you send.</li>
          <li><b>Meeting room:</b> when you book it and what for. Everyone on the team can see it.</li>
          <li><b>Break room:</b> game scores and office-hunt points.</li>
          <li><b>Preferences:</b> your chosen theme and home layout.</li>
        </ul>

        <h2>How it is used</h2>
        <p>Only to run attendance, time off and approvals at Dblshot, and to show you your own information. We do not sell your data, show ads, or share it with advertisers.</p>

        <h2>Who can see it</h2>
        <p>You see your own data. Your manager and the CEO see your requests to approve them. HR and admins see attendance and requests for everyone. Teammates only see that you are off or working from home, never the reason.</p>

        <h2>Where it is stored</h2>
        <p>Data is stored securely with our hosting providers (Vercel and Neon) and is sent over encrypted connections. Passwords are stored as one-way hashes.</p>

        <h2>How long we keep it</h2>
        <p>For as long as you work at Dblshot and as required for HR and legal records. Deleting your account removes your profile and your linked data from the app.</p>

        <h2>Deleting your account</h2>
        <p>You can delete your account at any time from the app (account menu → Delete my account) or at <Link prefetch={false} href="/account/delete">dblshot-friendlies.vercel.app/account/delete</Link>. You can also ask HR to do it for you.</p>

        <h2>Contact</h2>
        <p>Questions about this policy: hr@dblshot.co</p>
      </article>
    </div>
  );
}

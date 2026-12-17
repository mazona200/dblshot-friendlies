/* eslint-disable @next/next/no-img-element */
import Link from "next/link";

export function Brand() {
  return (
    <Link prefetch={false} href="/" className="brand" aria-label="Dblshot Friendlies home">
      <img className="mark" src="/brand/mark.png" alt="" width={34} height={34} />
      <img className="word word-light" src="/brand/word-navy.png" alt="Dblshot" height={22} />
      <img className="word word-dark" src="/brand/word-white.png" alt="" height={22} />
      <span className="sep" aria-hidden="true" />
      <span className="prod">Friendlies</span>
    </Link>
  );
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

/** A round profile photo, or the person's initials when they haven't added one. */
export function Avatar({ name, photo, className = "" }: { name: string; photo?: string | null; className?: string }) {
  return photo
    ? <img className={"initials photo " + className} src={photo} alt="" loading="lazy" decoding="async" />
    : <span className={"initials " + className} aria-hidden="true">{initials(name)}</span>;
}

export function Person({ name, sub, small, photo }: { name: string; sub?: string; small?: boolean; photo?: string | null }) {
  return (
    <span className="person">
      <Avatar name={name} photo={photo} className={small ? "sm" : ""} />
      <span style={{ display: "grid", minWidth: 0 }}>
        <span className="nm">{name}</span>
        {sub ? <small>{sub}</small> : null}
      </span>
    </span>
  );
}

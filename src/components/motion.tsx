import { Fragment } from "react";

/** Page title whose words rise in one after another; the last word gets a gold highlight. */
export function SplitText({ text, as: Tag = "h1", className }: { text: string; as?: "h1" | "h2"; className?: string }) {
  const words = text.split(" ");
  return (
    <Tag className={["splitx", className].filter(Boolean).join(" ")} aria-label={text}>
      {words.map((w, i) => (
        <Fragment key={i}>
          <span className="split-w" aria-hidden="true">
            <span className="split-i" style={{ "--wi": i } as React.CSSProperties}>{w}</span>
          </span>
          {i < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </Tag>
  );
}

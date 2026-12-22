// Shared by server and browser code: no database imports here.

export const EQUIPMENT = {
  laptop: { emoji: "💻", label: "Laptop" },
  screen: { emoji: "🖥️", label: "Screen" },
  camera: { emoji: "📷", label: "Camera" },
  phone: { emoji: "📱", label: "Phone" },
  accessory: { emoji: "🎧", label: "Accessory" },
  key: { emoji: "🔑", label: "Key or card" },
  other: { emoji: "📦", label: "Other" },
} as const;
export type EquipmentKind = keyof typeof EQUIPMENT;
export const equipmentKind = (k: string): EquipmentKind => (k in EQUIPMENT ? (k as EquipmentKind) : "other");

export const DESK_TABS = ["letters", "handbook", "equipment"] as const;
export type DeskTab = (typeof DESK_TABS)[number];

/** The PDF's built-in fonts cover English and western European letters only, not Arabic or emoji. */
export const printable = (s: string) => /^[\x20-\x7e\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\n]*$/.test(s);
export const letterRef = (l: { id: number; content: { issuedOn: string } | null }) => `HR-${l.content?.issuedOn.slice(0, 4) ?? "0000"}-${String(l.id).padStart(4, "0")}`;

// Client-safe (no DB imports): which celebrations a service applies to. Used
// by the Services form/table and lib/services.ts.
export const SERVICE_APPLIES_TO = ["Both", "Marriage", "Christening"] as const;
export type ServiceAppliesTo = (typeof SERVICE_APPLIES_TO)[number];

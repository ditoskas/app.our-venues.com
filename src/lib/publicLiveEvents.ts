import { liveEventStatus, type Celebration, type LiveEventItem } from "./celebrations";

// Public shape of a Live Events photo (PUBLIC-API.md). Never says who posted
// it — the guest list is never exposed publicly.
export interface PublicLiveEventItem {
  id: string;
  eventId: string;
  title: string;
  description: string | null;
  uploadedAt: string;
  imageUrl: string;
  // "pending" only ever reaches the guest who posted it (the POST response);
  // the feed lists published photos only (CLAUDE.md "Live photo moderation").
  status: "pending" | "published";
}

// Only these reach the public feed and the public image route.
export function isPublicLiveEvent(item: Pick<LiveEventItem, "status">): boolean {
  return liveEventStatus(item) === "published";
}

export function toPublicLiveEvent(
  celebration: Pick<Celebration, "guid">,
  item: LiveEventItem
): PublicLiveEventItem {
  return {
    id: item.id,
    eventId: item.eventId,
    title: item.title,
    description: item.description ?? null,
    uploadedAt: item.uploadedAt.toISOString(),
    imageUrl: `/api/public/celebration/${celebration.guid}/live-events/${item.id}/image`,
    status: liveEventStatus(item) === "published" ? "published" : "pending",
  };
}

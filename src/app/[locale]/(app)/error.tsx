"use client";

import ErrorScreen from "@/components/ErrorScreen";

// Inside the app shell, so the navbar stays and the user can move on.
export default function Error(props: { error: Error & { digest?: string }; retry: () => void }) {
  return <ErrorScreen {...props} />;
}

"use client";

import ErrorScreen from "@/components/ErrorScreen";

// Login and the standalone pages outside the app shell (e.g. /todos/{id}).
export default function Error(props: { error: Error & { digest?: string }; retry: () => void }) {
  return <main className="flex flex-1 items-center px-4 py-10"><ErrorScreen {...props} /></main>;
}

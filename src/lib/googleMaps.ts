"use client";

// Lazily injects the Google Maps JavaScript API <script> tag once and caches
// the loading promise, so repeatedly opening/closing a dialog that renders
// <GoogleMapPicker /> never re-injects the script or re-requests the API.
// Same fix as the public site's copy (frontend.our-venues.com
// src/lib/googleMaps.ts).
let loadPromise: Promise<typeof google> | null = null;

// The classes are what we use — `google.maps` alone can exist before they do.
const isReady = () => typeof window.google?.maps?.Map === "function";

export function loadGoogleMaps(apiKey: string): Promise<typeof google> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("loadGoogleMaps() called outside the browser"));
  }
  if (isReady()) {
    return Promise.resolve(window.google);
  }
  if (loadPromise) {
    return loadPromise;
  }

  const script = document.createElement("script");
  loadPromise = new Promise<typeof google>((resolve, reject) => {
    // Deliberately NOT `&loading=async`: with it, `onload` fires once Google's
    // small bootstrap has run but before google.maps.Map/Marker/Geocoder
    // exist, so the check below raced it and the picker randomly showed
    // "Google Maps could not load". Without it the full namespace is there by
    // the time `onload` fires (Google just logs a performance suggestion).
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.onload = () => {
      if (isReady()) {
        resolve(window.google);
      } else {
        reject(new Error("Google Maps script loaded but google.maps is unavailable"));
      }
    };
    script.onerror = () => reject(new Error("Failed to load the Google Maps script"));
    document.head.appendChild(script);
  }).catch((err: unknown) => {
    // Don't cache a failure (e.g. a network blip): the next dialog that opens
    // tries again instead of showing the error until a full page reload.
    loadPromise = null;
    script.remove();
    throw err;
  });

  return loadPromise;
}

"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

// Sign-in and password reset links carry login tokens after "?" or "#", and
// searches carry what people typed. Only the page's path is reported.
function pathOnly(event: BeforeSendEvent): BeforeSendEvent {
  return { ...event, url: event.url.split(/[?#]/)[0] };
}

/** Counts visitors and page views with Vercel Web Analytics. */
export function SiteAnalytics() {
  return <Analytics beforeSend={pathOnly} />;
}

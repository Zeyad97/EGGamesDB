import { createElement, type ComponentProps } from "react";
import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

const navigation = createNavigation(routing);
export const { redirect, usePathname, useRouter, getPathname } = navigation;

// Pages rendered per request. Preloading them would run the server for links nobody clicks.
const PER_REQUEST = /^\/(login|register|forgot-password|submit|profile|dashboard|claim|admin|preview)(\/|\?|$)|\?/;

/** The site's link: saved pages are preloaded, pages rendered per request are not. */
export function Link(props: ComponentProps<typeof navigation.Link>) {
  const { href, prefetch } = props;
  const perRequest = typeof href === "string" && PER_REQUEST.test(href);
  return createElement(navigation.Link, { ...props, prefetch: prefetch ?? (perRequest ? false : undefined) });
}

/**
 * Asks the server to refresh saved public pages after the browser wrote to the
 * database directly. Best effort: the pages also refresh on their own schedule.
 */
export function refreshPage(target: { game: string } | { studio: string } | { developer: string } | { catalog: true }): void {
  void fetch("/api/revalidate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(target),
    keepalive: true,
  }).catch(() => {});
}

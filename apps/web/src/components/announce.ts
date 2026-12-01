/** ID of the page's single polite status region (rendered in page.tsx). */
export const STATUS_REGION_ID = "status-region";

/** Announce an explicit replay or copy action. Passive text never goes through here. */
export function announce(message: string): void {
  const region = document.getElementById(STATUS_REGION_ID);
  if (!region) return;
  region.textContent = "";
  window.setTimeout(() => {
    region.textContent = message;
  }, 50);
}

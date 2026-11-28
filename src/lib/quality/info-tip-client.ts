/**
 * The Data quality tab's only client code (website#625): the (i) tips open on hover and focus by CSS
 * and stay while hovered; Escape closes the open one (WCAG 1.4.13) by marking its button
 * `data-dismissed` until the pointer leaves its tip or focus moves on. Delegated listeners, bound
 * once per document.
 */

const BUTTON = ".dq .dq-i";
const BOUND = "dqTipsBound";

export function bindInfoTips(doc: Document): void {
  const root = doc.documentElement;
  if (root.dataset[BOUND]) return;
  root.dataset[BOUND] = "1";
  doc.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    for (const button of doc.querySelectorAll<HTMLElement>(BUTTON)) {
      if (button.matches(":focus") || button.parentElement?.matches(":hover")) {
        button.setAttribute("data-dismissed", "");
      }
    }
  });
  const clear = (event: Event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    target.closest(".dq-tipwrap")?.querySelector(".dq-i")?.removeAttribute("data-dismissed");
  };
  doc.addEventListener("pointerleave", clear, true);
  doc.addEventListener("focusout", clear);
}

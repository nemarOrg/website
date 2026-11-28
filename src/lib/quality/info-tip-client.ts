/**
 * The Data quality tab's only client code (website#625): the (i) tips open on hover and focus by CSS
 * and stay while hovered; Escape closes the open one (WCAG 1.4.13) by marking its button
 * `data-dismissed` until the pointer leaves the button and its tip together, or focus moves on. Delegated listeners, bound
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
  // A dismissed tip stays closed while the pointer moves between its button and its tip (both
  // inside the wrap); it rearms when focus leaves the button, or when the pointer leaves the whole
  // wrap of a button that is not focused.
  doc.addEventListener(
    "pointerleave",
    (event) => {
      const target = event.target;
      if (!(target instanceof Element) || !target.matches(".dq-tipwrap")) return;
      const button = target.querySelector(".dq-i");
      // A focused button keeps its tip closed until focus moves on.
      if (button && !button.matches(":focus")) button.removeAttribute("data-dismissed");
    },
    true,
  );
  doc.addEventListener("focusout", (event) => {
    const target = event.target;
    if (!(target instanceof Element) || !target.matches(".dq-i")) return;
    const next = (event as FocusEvent).relatedTarget;
    if (next instanceof Node && target.parentElement?.contains(next)) return;
    target.removeAttribute("data-dismissed");
  });
}

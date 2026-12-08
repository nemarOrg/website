/**
 * Whether a form submit is a person searching, for the `discover_search` analytics event.
 *
 * On /discover the search box and the filter sidebar are ONE form (`discover-filters`), so a
 * `submit` there is also a filter Apply, an auto-apply after a filter change, a Sort, or the AI Mode
 * toggle. Only two of the ways of submitting are a search: pressing the Search button
 * (`.searchbar__submit`, the submitter) and pressing Enter in the search box (no submitter that
 * names the box, but the box is the focused element). Nothing here reads the query.
 */

/** The part of an element the check reads, so it can be tested without a DOM. */
export interface SearchSubmitElement {
  classList?: { contains(token: string): boolean };
  hasAttribute?(name: string): boolean;
}

export const SEARCH_SUBMIT_CLASS = "searchbar__submit";
export const SEARCH_INPUT_ATTRIBUTE = "data-searchbar-input";

export function isSearchSubmit(
  submitter: SearchSubmitElement | null | undefined,
  activeElement: SearchSubmitElement | null | undefined,
): boolean {
  if (submitter?.classList?.contains(SEARCH_SUBMIT_CLASS)) return true;
  return activeElement?.hasAttribute?.(SEARCH_INPUT_ATTRIBUTE) === true;
}

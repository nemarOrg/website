import { describe, expect, it } from "vitest";
import { SEARCH_INPUT_ATTRIBUTE, SEARCH_SUBMIT_CLASS, isSearchSubmit } from "./search-submit";

// The unit-test project has no DOM, so these are plain objects with the shape the helper reads
// (a class list and an attribute check), which is all a real element contributes to it.
const element = (classes: string[] = [], attributes: string[] = []) => ({
  classList: { contains: (token: string) => classes.includes(token) },
  hasAttribute: (name: string) => attributes.includes(name),
});

const searchButton = element([SEARCH_SUBMIT_CLASS]);
const searchBox = element([], [SEARCH_INPUT_ATTRIBUTE]);
const applyButton = element(["filters__apply"]);
const sortButton = element(["discover__sort-go"]);
const aiToggle = element(["ai-toggle"]);
const filterCheckbox = element();

describe("isSearchSubmit", () => {
  it("counts the Search button as the submitter", () => {
    expect(isSearchSubmit(searchButton, searchButton)).toBe(true);
    expect(isSearchSubmit(searchButton, null)).toBe(true);
  });

  it("counts Enter in the search box, whatever default button the browser names as submitter", () => {
    expect(isSearchSubmit(null, searchBox)).toBe(true);
    expect(isSearchSubmit(applyButton, searchBox)).toBe(true);
  });

  it("does not count Apply, Sort or the AI toggle", () => {
    expect(isSearchSubmit(applyButton, applyButton)).toBe(false);
    expect(isSearchSubmit(sortButton, sortButton)).toBe(false);
    expect(isSearchSubmit(aiToggle, aiToggle)).toBe(false);
  });

  it("does not count an auto-apply after a filter change", () => {
    expect(isSearchSubmit(null, filterCheckbox)).toBe(false);
    expect(isSearchSubmit(undefined, null)).toBe(false);
  });
});

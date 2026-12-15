// Managed from /admin → "Blocked lists". Names in these lists stay hidden on
// the site: places disappear from maps and lists, articles disappear from topic
// pages, and blocked pages send visitors back to the home page.

export const blockedPlaces = [
];

export const blockedArticles = [
];

export const blockedPages = [
];

export function isPlaceBlocked(name) {
  return blockedPlaces.includes(name);
}

export function isArticleBlocked(title) {
  return blockedArticles.includes(title);
}

export function isPageBlocked(path) {
  return blockedPages.includes(path);
}

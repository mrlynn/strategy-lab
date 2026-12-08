/** The element id of a news item in a list, so citations can link to it. */
export const newsAnchor = (id: string) => `news-${id.replace(/[^a-zA-Z0-9-]/g, "-")}`;

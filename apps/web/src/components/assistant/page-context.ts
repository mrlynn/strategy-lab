/** Capture rendered page copy without form values, hidden sections or assistant replies. */
export function readPageContext() {
  const root = document.getElementById("assistant-page-content");
  const title = root?.querySelector("h1")?.textContent?.trim() || document.title;
  const parts: string[] = [];
  if (root) {
    const visit = (node: Node) => {
      if (node instanceof HTMLElement) {
        if (
          node.matches(
            'input, textarea, select, script, style, svg, canvas, [contenteditable], [data-assistant-exclude], [hidden], [aria-hidden="true"]',
          )
        )
          return;
        const style = getComputedStyle(node);
        if (style.display === "none" || style.visibility === "hidden") return;
      }
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent?.replace(/\s+/g, " ").trim();
        if (text) parts.push(text);
      } else {
        node.childNodes.forEach(visit);
      }
    };
    visit(root);
  }
  return {
    path: window.location.pathname.slice(0, 500),
    title: title.slice(0, 200),
    content: parts.join("\n").slice(0, 12000),
  };
}

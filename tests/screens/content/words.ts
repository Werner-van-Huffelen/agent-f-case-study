/** The text a person can see in a part of the page: no hidden elements, nothing inside a closed disclosure. */
export function visibleText(root: Element): string {
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.textContent ?? '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return;
    if (['SCRIPT', 'STYLE', 'SVG', 'svg'].includes(el.tagName)) return;
    if (el.tagName === 'DETAILS' && !(el as HTMLDetailsElement).open) {
      for (const child of Array.from(el.children)) if (child.tagName === 'SUMMARY') walk(child);
      return;
    }
    // Words that are only for screen readers aren't seen.
    if (/(^|\s)(sr-only|ds-sr-only)(\s|$)/.test(el.getAttribute('class') ?? '')) return;
    for (const child of Array.from(el.childNodes)) walk(child);
    if (['P', 'LI', 'DIV', 'SECTION', 'H1', 'H2', 'H3', 'H4', 'DT', 'DD', 'TR', 'TD', 'TH', 'BUTTON', 'ARTICLE', 'HEADER'].includes(el.tagName)) parts.push(' ');
  };
  walk(root);
  return parts.join('').replace(/\s+/g, ' ').trim();
}

export const wordCount = (text: string): number => (text === '' ? 0 : text.split(' ').length);
export const visibleWords = (root: Element): number => wordCount(visibleText(root));

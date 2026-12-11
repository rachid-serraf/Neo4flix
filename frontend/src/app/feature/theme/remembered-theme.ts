const storageKey = 'neo4flix.poster-color';

export function rememberPosterColor(doc: Document, color: string): void {
  const style = doc.documentElement.style;
  if (style.getPropertyValue('--poster') === color) return;
  style.setProperty('--poster', color);
  try {
    doc.defaultView?.sessionStorage.setItem(storageKey, color);
  } catch {
    // The document still keeps its theme across navigation when storage is unavailable.
  }
}

export function restorePosterColor(doc: Document): void {
  const view = doc.defaultView;
  try {
    const color = view?.sessionStorage.getItem(storageKey);
    if (color && view?.CSS.supports('color', color)) doc.documentElement.style.setProperty('--poster', color);
  } catch {
    // With no stored color, the stylesheet supplies the default.
  }
}

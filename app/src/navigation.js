// Injected by webview.ts into every page a peek window loads, including external sites,
// after window.peek is set. Adds history keys, and turns new-window gestures into
// peekOpenWindow() calls, since the webview itself ignores them.
(() => {
  const { serverUrl, role } = window.peek;

  function isEditable(el) {
    return el instanceof HTMLElement &&
      (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
  }

  addEventListener('keydown', (event) => {
    if (!event.altKey || event.ctrlKey || event.metaKey || isEditable(document.activeElement)) return;

    if (event.key === 'ArrowLeft') history.back();
    else if (event.key === 'ArrowRight') history.forward();
    else if (event.key === 'Home' && role === 'main') location.href = `http://${serverUrl}/`;
    else return;

    event.preventDefault();
  }, true);

  // Mouse side buttons.
  addEventListener('mouseup', (event) => {
    if (event.button === 3) history.back();
    else if (event.button === 4) history.forward();
    else return;

    event.preventDefault();
  }, true);

  // The preview page routes its own links (client/src/script.ts).
  if (location.host === serverUrl) return;

  function openWindow(href) {
    const url = new URL(href, location.href);
    if (url.protocol === 'http:' || url.protocol === 'https:') peekOpenWindow(url.href);
  }

  function onClick(event) {
    if (event.button !== 0 && event.button !== 1) return;

    const anchor = event.target instanceof Element && event.target.closest('a[href]');
    if (!anchor) return;

    const newWindow = event.ctrlKey || event.metaKey || event.button === 1 ||
      (anchor.target !== '' && !['_self', '_top', '_parent'].includes(anchor.target));
    if (!newWindow) return;

    event.preventDefault();
    event.stopPropagation();
    openWindow(anchor.href);
  }

  addEventListener('click', onClick, true);
  addEventListener('auxclick', onClick, true);

  window.open = (href) => {
    if (href) openWindow(String(href));
    return null;
  };
})();

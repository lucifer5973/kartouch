// V140 — En plein écran, seul l'élément #game est affiché : les fenêtres (triche, graphismes,
// menu manette, réglages, messages) rangées dans <body> deviennent invisibles.
// On les déplace dans l'élément plein écran le temps du plein écran, puis on les remet à leur place.
(function () {
  const moved = [];
  let obs = null;
  const isLayer = el => el && el.nodeType === 1 && el.parentElement === document.body &&
    !/^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(el.tagName) && !el.querySelector('iframe,video') &&
    getComputedStyle(el).position === 'fixed';
  function take(el, fs) {
    if (!isLayer(el) || el.contains(fs)) return;
    const mark = document.createComment('kt-fs');
    el.parentNode.insertBefore(mark, el);
    moved.push([el, mark]);
    fs.appendChild(el);
  }
  function restore() {
    if (obs) { obs.disconnect(); obs = null; }
    while (moved.length) {
      const [el, mark] = moved.pop();
      if (mark.parentNode) { mark.parentNode.insertBefore(el, mark); mark.remove(); }
      else document.body.appendChild(el);
    }
  }
  function sync() {
    const fs = document.fullscreenElement || document.webkitFullscreenElement;
    restore();
    if (!fs || fs === document.documentElement || fs === document.body) return;
    [...document.body.children].forEach(el => take(el, fs));
    obs = new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(n => {
      // une fenêtre créée à la volée (menu manette, bulle…) : on attend son style puis on la déplace
      requestAnimationFrame(() => take(n, fs));
    })));
    obs.observe(document.body, { childList: true });
  }
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  window.KARTOUCH_FS_LAYERS = { sync, moved: () => moved.map(([el]) => el.id || el.className) };
})();

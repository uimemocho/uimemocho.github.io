// This function is serialized into the assembled game or tool entry point only.
// Do not listen to link clicks in the catalog: shared links count the same way.
function listenForPlay(slug, endpoint) {
  if (window !== window.top || window.location.origin !== endpoint.site) return;
  const events = ['pointerdown', 'click', 'keydown'];
  function play(event) {
    if (!event.isTrusted || event.ctrlKey || event.metaKey || event.altKey ||
        (event.type === 'keydown' && ['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'Escape'].includes(event.key)) ||
        (event.button != null && event.button !== 0)) return;
    for (const type of events) window.removeEventListener(type, play, true);
    // Simple CORS request, no cookies. Never delay or cancel the game's input.
    fetch(endpoint.url, {
      method: 'POST', body: slug, keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer',
    }).catch(() => {});
    window.gtag?.('event', endpoint.event, { [endpoint.parameter]: slug });
  }
  for (const type of events) window.addEventListener(type, play, { capture: true, passive: true });
}

export function addPlayTracking(html, slug, site, counter, kind = 'game') {
  if (kind !== 'game' && kind !== 'tool') throw new Error('Unknown project kind');
  const tool = kind === 'tool';
  const url = new URL(tool ? '/uses' : '/plays', counter).href;
  const event = tool ? 'tool_use' : 'game_play';
  const parameter = tool ? 'tool_slug' : 'game_slug';
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error('Invalid slug');
  if (html.includes('data-uimemocho-play')) return html;
  if (!/<\/head>/i.test(html)) throw new Error('Missing </head> for ' + slug);
  const args = JSON.stringify({ site, url, event, parameter }).replaceAll('<', '\\u003c');
  const script = '<script data-uimemocho-play>(' + listenForPlay + ')("' + slug + '",' + args + ')</script>\n';
  return html.replace(/<\/head>/i, match => script + match);
}

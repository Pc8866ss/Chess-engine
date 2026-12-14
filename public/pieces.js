// Clean Chess.com Neo-style vector SVG pieces
// White: warm off-white fill (#f9f9f9) with subtle shade (#dcdcdc) & bold dark stroke (#262421)
// Black: charcoal fill (#4a4947) with highlight (#666462) & dark stroke (#1e1d1b)

function makeSvg(inner) {
  return `<svg viewBox="0 0 45 45" class="piece-svg" aria-hidden="true">${inner}</svg>`;
}

function palette(isWhite) {
  return isWhite
    ? { fill: '#f8f8f6', shade: '#dcdad5', stroke: '#262421', detail: '#262421' }
    : { fill: '#4b4a47', shade: '#363532', stroke: '#1c1b19', detail: '#c9c7c3' };
}

function pawnSvg(isWhite) {
  const c = palette(isWhite);
  return makeSvg(`
    <path d="M22.5 9c-2.9 0-5.2 2.3-5.2 5.2 0 1.6.7 3 1.9 4-2.5 1.3-4.2 3.9-4.2 6.9 0 1.9.7 3.7 1.9 5H13c-1.1 0-2 .9-2 2v3.5h23v-3.5c0-1.1-.9-2-2-2h-3.9c1.2-1.3 1.9-3.1 1.9-5 0-3-1.7-5.6-4.2-6.9 1.2-1 1.9-2.4 1.9-4C27.7 11.3 25.4 9 22.5 9z"
      fill="${c.fill}" stroke="${c.stroke}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M13 32.5h19v2.5H13z" fill="${c.shade}"/>
  `);
}

function rookSvg(isWhite) {
  const c = palette(isWhite);
  return makeSvg(`
    <g fill="${c.fill}" stroke="${c.stroke}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round">
      <path d="M11 36.5h23v-3.5H11v3.5z"/>
      <path d="M13.5 33l1.5-15h15l1.5 15h-18z"/>
      <path d="M11.5 18h22l-2.5-3.5H14L11.5 18z"/>
      <path d="M11.5 14.5V8.5h4.5v2.8h3.8V8.5h5.4v2.8H29V8.5h4.5v6h-22z"/>
    </g>
    <path d="M14.5 32.5h16" stroke="${c.stroke}" stroke-width="1.3" opacity="0.5"/>
  `);
}

function knightSvg(isWhite) {
  const c = palette(isWhite);
  return makeSvg(`
    <path d="M13.5 36.5h20v-3.5c0-1.1-.8-2-2-2-1.2-6.2-1.2-13.5-5.5-17.8-1-1-2.5-1.7-4-2l-1.5-3.2-2.2 2.8c-3.5.7-6.5 3.6-8.3 7.5-.7 1.5-.3 3.2 1 4 1.4.8 3.2.5 4.4-.5l3.1-2.2c.5 1.8-.3 4.1-2.2 6.1-2 2.1-3.3 4.8-2.8 8.3z"
      fill="${c.fill}" stroke="${c.stroke}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="17.5" cy="15.5" r="1.3" fill="${c.detail}"/>
    <path d="M13.5 33.5h20" stroke="${c.stroke}" stroke-width="1.5"/>
  `);
}

function bishopSvg(isWhite) {
  const c = palette(isWhite);
  return makeSvg(`
    <g fill="${c.fill}" stroke="${c.stroke}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round">
      <circle cx="22.5" cy="7.5" r="2.3"/>
      <path d="M15.5 31c-2.5-3-3.2-7.5-1.5-11.5 1.6-3.7 5-6.8 8.5-9 3.5 2.2 6.9 5.3 8.5 9 1.7 4 1 8.5-1.5 11.5h-14z"/>
      <path d="M12 36.5h21v-3c0-1.4-1.2-2.5-2.6-2.5H14.6c-1.4 0-2.6 1.1-2.6 2.5v3z"/>
    </g>
    <path d="M22.5 16v6M19.5 19h6" stroke="${c.detail}" stroke-width="2" stroke-linecap="round"/>
  `);
}

function queenSvg(isWhite) {
  const c = palette(isWhite);
  return makeSvg(`
    <g fill="${c.fill}" stroke="${c.stroke}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
      <circle cx="8.5" cy="13.5" r="2.1"/>
      <circle cx="15" cy="9.5" r="2.1"/>
      <circle cx="22.5" cy="8" r="2.2"/>
      <circle cx="30" cy="9.5" r="2.1"/>
      <circle cx="36.5" cy="13.5" r="2.1"/>
      <path d="M9.5 15.5l4.2 14.5h17.6l4.2-14.5-6.5 7.2-2.2-11-4.3 9.8-4.3-9.8-2.2 11-6.5-7.2z"/>
      <path d="M12.5 36.5h20v-3.2c0-1.3-1-2.3-2.3-2.3H14.8c-1.3 0-2.3 1-2.3 2.3v3.2z"/>
    </g>
    <path d="M14.5 33.2h16" stroke="${c.detail}" stroke-width="1.3" opacity="0.6"/>
  `);
}

function kingSvg(isWhite) {
  const c = palette(isWhite);
  return makeSvg(`
    <g fill="${c.fill}" stroke="${c.stroke}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round">
      <path d="M22.5 11.5V6M19.8 8.5h5.4"/>
      <path d="M22.5 12c-3.5 0-5.5 2.5-5.5 5 0 2 1 3.5 2.5 4.5-3.8-.8-7.5 1.2-8.2 4.8-.6 3 1 5.7 3.7 6.7h15c2.7-1 4.3-3.7 3.7-6.7-.7-3.6-4.4-5.6-8.2-4.8 1.5-1 2.5-2.5 2.5-4.5 0-2.5-2-5-5.5-5z"/>
      <path d="M12.5 36.5h20v-3.5H12.5v3.5z"/>
    </g>
    <path d="M22.5 16.5v10" stroke="${c.detail}" stroke-width="1.6" stroke-linecap="round" opacity="0.5"/>
  `);
}

export const PIECE_SVGS = {
  P: pawnSvg(true),
  N: knightSvg(true),
  B: bishopSvg(true),
  R: rookSvg(true),
  Q: queenSvg(true),
  K: kingSvg(true),
  p: pawnSvg(false),
  n: knightSvg(false),
  b: bishopSvg(false),
  r: rookSvg(false),
  q: queenSvg(false),
  k: kingSvg(false),
};

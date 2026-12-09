/**
 * Schlichte Linien-Icons (24×24, 1,5 px Strich, currentColor).
 * Bewusst einheitlich und reduziert – keine Emojis.
 */
const PATHS = {
  // Navigation
  system: '<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(-20 12 12)"/>',
  center: '<path d="M4 20h16"/><path d="M6 20V10l6-4 6 4v10"/><path d="M10 20v-5h4v5"/>',
  finance: '<path d="M4 20h16"/><path d="M7 16v-4"/><path d="M12 16V8"/><path d="M17 16v-6"/>',
  menu: '<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/>',
  close: '<path d="M6 6l12 12"/><path d="M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  arrowRight: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
  back: '<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4"/><path d="M8 20v-6h8v6"/>',
  follow: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.5"/><path d="M12 2.5v3"/><path d="M12 18.5v3"/><path d="M2.5 12h3"/><path d="M18.5 12h3"/>',
  milestone: '<path d="M6 21V3.5"/><path d="M6 4.5h11.5l-2.5 4 2.5 4H6"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5z"/>',

  // Zeit
  pause: '<path d="M9 6v12"/><path d="M15 6v12"/>',
  play1: '<path d="M8 6l9 6-9 6z"/>',
  play2: '<path d="M5 6l7 6-7 6z"/><path d="M12 6l7 6-7 6z"/>',
  play3: '<path d="M3 6l6 6-6 6z"/><path d="M9 6l6 6-6 6z"/><path d="M15 6l6 6-6 6z"/>',
  play4: '<path d="M3 6l6 6-6 6z"/><path d="M9 6l6 6-6 6z"/><path d="M16 6v12"/><path d="M20 6v12"/>',

  // Ressourcen
  funds: '<circle cx="12" cy="12" r="8.5"/><path d="M14.5 9.2c-.6-.8-1.5-1.2-2.5-1.2-1.4 0-2.5.8-2.5 2s1.1 1.6 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1 0-1.9-.4-2.5-1.2"/><path d="M12 6.5V8"/><path d="M12 16v1.5"/>',
  prestige: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  research: '<path d="M10 3.5h4"/><path d="M10.5 3.5v6L5 19a1.2 1.2 0 0 0 1 1.8h12a1.2 1.2 0 0 0 1-1.8l-5.5-9.5v-6"/><path d="M7.5 15h9"/>',

  // Anlagen
  hq: '<path d="M3.5 20h17"/><path d="M4.5 9h15"/><path d="M12 3.5L4.5 9h15z"/><path d="M7 9v9"/><path d="M12 9v9"/><path d="M17 9v9"/>',
  lab: '<path d="M10 3.5h4"/><path d="M10.5 3.5v6L5 19a1.2 1.2 0 0 0 1 1.8h12a1.2 1.2 0 0 0 1-1.8l-5.5-9.5v-6"/><path d="M7.5 15h9"/>',
  launchpad: '<path d="M12 3c2.5 2 3.5 5 3.5 8.5V16h-7v-4.5C8.5 8 9.5 5 12 3z"/><path d="M8.5 13L6 16v2h2.5"/><path d="M15.5 13l2.5 3v2h-2.5"/><path d="M10.5 18.5L12 21l1.5-2.5"/>',
  assembly: '<path d="M4 20V8l8-4 8 4v12"/><path d="M4 20h16"/><path d="M9 20v-7h6v7"/><path d="M12 13v7"/>',
  tracking: '<path d="M6.5 8.5a8 8 0 0 0 9 9z"/><path d="M11 13l4-4"/><path d="M15 9l1.5-1.5"/><path d="M9 20h6"/><path d="M12 17.5V20"/>',
  astronauts: '<circle cx="12" cy="10" r="6"/><path d="M8.5 10a3.5 3 0 0 1 7 0"/><path d="M6 20c1-2.5 3.3-4 6-4s5 1.5 6 4"/>',
  press: '<path d="M4 9v6h3l6 4V5L7 9z"/><path d="M16.5 9a4 4 0 0 1 0 6"/><path d="M19 6.5a7.5 7.5 0 0 1 0 11"/>',
} as const;

export type IconName = keyof typeof PATHS;

export function icon(name: IconName, cls = 'ico'): SVGSVGElement {
  const wrap = document.createElement('span');
  wrap.innerHTML =
    `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" ` +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;
  return wrap.firstElementChild as SVGSVGElement;
}

export function iconButton(name: IconName, label: string, cls: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.setAttribute('aria-label', label);
  b.title = label;
  b.append(icon(name));
  b.addEventListener('click', onClick);
  return b;
}

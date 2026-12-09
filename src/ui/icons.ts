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

  // Außenposten
  core: '<path d="M12 3.5l7.5 4.25v8.5L12 20.5l-7.5-4.25v-8.5z"/><circle cx="12" cy="12" r="2.5"/>',
  corridor: '<path d="M3.5 9.5h9v-6"/><path d="M3.5 14.5h14v6"/><path d="M17.5 3.5v6h3"/>',
  quarters: '<path d="M3.5 18V8"/><path d="M3.5 14h17v4"/><path d="M3.5 11h6.5a2 2 0 0 1 2 2v1"/><circle cx="7" cy="9" r="1.5"/>',
  lifesupport: '<path d="M4 9h11a3 3 0 1 0-3-3"/><path d="M4 13h15a3 3 0 1 1-3 3"/><path d="M4 17h6"/>',
  solar: '<path d="M4 15l2-8h12l2 8z"/><path d="M5 11h14"/><path d="M10 7l-1 8"/><path d="M14 7l1 8"/><path d="M12 15v5"/><path d="M8.5 20h7"/>',
  greenhouse: '<path d="M4 19.5a8 8 0 0 1 16 0z"/><path d="M12 19.5v-5"/><path d="M12 15.5c-2.5 0-3.5-1.5-3.5-3.5 2.5 0 3.5 1.5 3.5 3.5z"/><path d="M12 14.5c2.5 0 3.5-1.5 3.5-3.5-2.5 0-3.5 1.5-3.5 3.5z"/>',
  storage: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4"/><path d="M12 12v8"/>',
  mine: '<path d="M4 20l8-8"/><path d="M8.5 5.5c3-2 7.5-2 10 1.5-3.5-1-6.5-.5-8.5 1.5z"/><path d="M14 10l-2-2"/>',
  workshop: '<path d="M14.5 6.5a4 4 0 0 0-5 5l-6 6 2 2 6-6a4 4 0 0 0 5-5l-2.5 2.5-2-2z"/>',
  airlock: '<rect x="6" y="3.5" width="12" height="17" rx="6"/><path d="M12 3.5v17"/><path d="M9.5 12h0.01"/><path d="M14.5 12h0.01"/>',
  landing_pad: '<circle cx="12" cy="12" r="8.5"/><path d="M9 8v8"/><path d="M15 8v8"/><path d="M9 12h6"/>',
  rover: '<path d="M4 14h16l-2-5H8z"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M12 9V5.5h3"/>',
  select: '<path d="M6 4l12 7-5.5 1.5L10 18z"/>',
  demolish: '<path d="M4.5 7h15"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10.5 11v5"/><path d="M13.5 11v5"/>',
  rotate: '<path d="M19 12a7 7 0 1 1-2.05-4.95"/><path d="M19 4.5v4h-4"/>',
  outpost: '<path d="M3.5 19.5h17"/><path d="M5.5 19.5a6.5 6.5 0 0 1 13 0"/><path d="M12 13V9.5"/><path d="M12 9.5l3-1.5"/>',
  air: '<path d="M4 9h11a3 3 0 1 0-3-3"/><path d="M4 13h15a3 3 0 1 1-3 3"/>',
  water: '<path d="M12 3.5c3.5 4.5 6 7.5 6 10.5a6 6 0 0 1-12 0c0-3 2.5-6 6-10.5z"/>',
  food: '<path d="M12 20.5v-9"/><path d="M12 13.5c-3.5 0-5-2-5-5 3.5 0 5 2 5 5z"/><path d="M12 11.5c3.5 0 5-2 5-5-3.5 0-5 2-5 5z"/>',
  power: '<path d="M13 3.5L6 13.5h5.5l-1 7 7-10H12z"/>',
  crew: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.8-3 2.9-4.5 5.5-4.5s4.7 1.5 5.5 4.5"/><circle cx="16.5" cy="9.5" r="2.3"/><path d="M15.5 14.6c2.3-.2 4.2 1.2 5 4"/>',
  parts: '<rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/><rect x="8.5" y="4" width="7" height="7"/>',
  propellant: '<circle cx="8" cy="10" r="4"/><circle cx="16" cy="10" r="4"/><path d="M5 20l2-6.5"/><path d="M19 20l-2-6.5"/><path d="M4 20h16"/>',
  factory: '<path d="M3.5 20V10l5 3v-3l5 3v-3l5 3V4.5h2V20z"/><path d="M3.5 20h17"/>',
  fuel: '<path d="M5 20.5V5a1.5 1.5 0 0 1 1.5-1.5h6A1.5 1.5 0 0 1 14 5v15.5"/><path d="M3.5 20.5h12"/><path d="M5 10h9"/><path d="M14 8l3 3v6.5a1.5 1.5 0 0 0 3 0V9l-2.5-2.5"/>',
  regolith: '<path d="M3.5 18.5l4-6 3 3 4-7 6 10z"/><circle cx="17" cy="6" r="1"/>',
  he3: '<circle cx="12" cy="12" r="2.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(-60 12 12)"/>',
  route: '<circle cx="5.5" cy="18" r="2"/><circle cx="18.5" cy="6" r="2"/><path d="M7.5 18H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7.5"/>',
  chevronUp: '<path d="M6 15l6-6 6 6"/>',
  chevronDown: '<path d="M6 9l6 6 6-6"/>',
  // Stadt
  city: '<path d="M3.5 20.5h17"/><path d="M5 20.5V11h5v9.5"/><path d="M10 20.5V5h5.5v15.5"/><path d="M15.5 20.5V9H19v11.5"/><path d="M12 8h1.5M12 11h1.5M12 14h1.5"/>',
  road: '<path d="M7 3.5L4 20.5"/><path d="M17 3.5l3 17"/><path d="M12 4v3M12 10.5v3M12 17v3"/>',
  admin: '<path d="M3.5 9.5L12 4l8.5 5.5"/><path d="M4.5 20.5h15"/><path d="M6.5 10v8M10 10v8M14 10v8M17.5 10v8"/><path d="M4.5 9.5h15"/>',
  dome: '<path d="M3 19.5a9 9 0 0 1 18 0z"/><path d="M12 10.5v9"/><path d="M7 12.5c1.4 1.8 2 4.2 2 7M17 12.5c-1.4 1.8-2 4.2-2 7"/>',
  clinic: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 8v8M8 12h8"/>',
  school: '<path d="M2.5 9.5L12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4.5c3 2.2 8 2.2 11 0v-4.5"/><path d="M21.5 9.5v5"/>',
  park: '<circle cx="12" cy="9" r="5"/><path d="M12 14v6.5"/><path d="M5 20.5h14"/><path d="M12 16.5l-2.5-2"/>',
  spaceport: '<path d="M12 3c2 2 3 4.5 3 8v4H9v-4c0-3.5 1-6 3-8z"/><path d="M9 13l-2.5 2.5V18L9 16.5M15 13l2.5 2.5V18L15 16.5"/><path d="M3.5 20.5h17"/>',
  residential: '<path d="M4 11l8-6.5 8 6.5"/><path d="M6 9.5v10h12v-10"/><path d="M10 19.5v-5h4v5"/>',
  industry: '<path d="M3.5 20V10l5 3v-3l5 3v-3l5 3V4.5h2V20z"/><path d="M3.5 20h17"/>',
  commerce: '<path d="M4 9l1.5-4.5h13L20 9"/><path d="M4 9c0 1.5 1.3 2.5 2.7 2.5S9.3 10.5 9.3 9c0 1.5 1.3 2.5 2.7 2.5s2.7-1 2.7-2.5c0 1.5 1.2 2.5 2.6 2.5S20 10.5 20 9"/><path d="M5.5 11.5v8.5h13v-8.5"/><path d="M10 20v-4.5h4V20"/>',
  zoneResearch: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/><path d="M8 10.5h5M10.5 8v5"/>',
  medbay: '<rect x="3.5" y="6.5" width="17" height="13" rx="1.5"/><path d="M9 6.5V4h6v2.5"/><path d="M12 10v6M9 13h6"/>',
  lounge: '<path d="M4 18.5v-6a2 2 0 0 1 4 0v2h8v-2a2 2 0 0 1 4 0v6z"/><path d="M8 14.5V10a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4.5"/><path d="M5.5 18.5v2M18.5 18.5v2"/>',
  shelter: '<path d="M3 20.5h18"/><path d="M5.5 20.5v-6a6.5 6.5 0 0 1 13 0v6"/><path d="M9.5 20.5v-4h5v4"/><path d="M3 11l3 1.5M21 11l-3 1.5M12 3v3"/>',
  health: '<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.3 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/><path d="M12 10.5v5M9.5 13h5"/>',
  flare: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  telescope: '<path d="M4.5 13.5l13-6.5 2 4-13 6.5z"/><path d="M17.5 7l1.2-.6 2 4-1.2.6"/><path d="M10 14.5l-3 6.5M12 13.5l3 7"/>',
  reactor: '<circle cx="12" cy="12" r="2"/><path d="M12 10a5 5 0 0 0-2.6-4.3L7 3.5a9 9 0 0 0-3 6.5h5.5"/><path d="M14 12a5 5 0 0 0 4.9.3l1.1-3.3"/><path d="M10.5 13.7a5 5 0 0 0-1.9 4.5h3.3"/><circle cx="12" cy="12" r="9"/>',
  fusion: '<circle cx="12" cy="12" r="2.5"/><ellipse cx="12" cy="12" rx="9.5" ry="4"/><ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(-60 12 12)"/>',
  world: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5z"/>',
  storm: '<path d="M3.5 9h11a3 3 0 1 0-3-3"/><path d="M3.5 13h15a3 3 0 1 1-3 3"/><path d="M3.5 17h7"/>',
  unzone: '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="3 2.5"/><path d="M9 9l6 6M15 9l-6 6"/>',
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

# A Star Named Sun

Ein 3D-Weltraum-RTS mit City-Builder-Elementen für den Browser. Du startest 1957 mit einer
Nation zu Beginn des Raumfahrtzeitalters und erschließt über Jahrzehnte das Sonnensystem:
forschen, Missionen starten, Außenposten Raum für Raum bauen und sie schließlich zu Städten
mit Zonen ausbauen. Gegner sind Ressourcenknappheit und die Bedürfnisse deiner Bewohner –
und der Wettlauf mit anderen Nationen um historische Meilensteine.

Das vollständige Spielkonzept und die Bau-Reihenfolge stehen in [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

## Stand

- **M0 – Fundament** ✅ Game-Loop, Ingame-Kalender ab 1. Oktober 1957, Pause und Tempostufen
  (1/2/5/20 Tage pro Sekunde), Event-Bus, Speichern/Laden (localStorage, Autosave zum Jahreswechsel)
- **M1 – Sonnensystem** ✅ 3D-Systemkarte mit Sonne, 8 Planeten, Ceres, Pluto und 10 Monden
  auf echten Bahnen (JPL-Näherungselemente), Kamera mit Verfolgen, Auswahl und Infopanel
- **M2 – Nation & Wirtschaft** ✅ Nationswahl auf einem 3D-Globus (7 Nationen mit eigenen Stärken),
  Kontostand, Prestige und Forschung, Monatsabrechnung mit Haushaltswachstum und Schuldzinsen,
  Raumfahrtzentrum mit 7 ausbaubaren Anlagen (Bauzeit, Unterhalt, Wirkung)
- **iPad-Bedienung** ✅ Touch-Gesten, große Tipp-Flächen, Tab-Leiste, Hoch- und Querformat,
  Safe Areas, als App auf dem Home-Bildschirm installierbar (Vollbild)
- **M3 – Forschung** ✅ Forschungsbaum als Zeitachse 1955–1977 mit 38 Technologien in 6 Zweigen,
  weiches Zeit-Gating (früher forschen kostet mehr: Basis × (1 + 0,15 × Jahre zu früh)²),
  Warteschlange mit automatischen Voraussetzungen, Boni auf Forschung, Haushalt, Bau und Unterhalt,
  Anlagenstufen benötigen passende Technologien
- **M4 – Missionen & Meilenstein-Wettlauf** ✅ 8 Missionstypen (Satellit, Mondsonde, bemannter Orbit,
  Planetensonde, Kopplung, Landesonde, Mondlandung, Raumstation); Montage, Startfenster und
  Hohmann-Transfers; Raumfahrzeuge fliegen sichtbar auf der Karte zu ihrem Ziel; Erkundung vor
  bemannten Flügen (autoritäre Nationen dürfen ohne, mit höherem Risiko); 15 Landestellen auf
  Mond, Mars und Venus mit eigenen Eigenschaften; 14 Meilensteine mit Prestige und dauerhafter
  Haushaltserhöhung; drei andere Nationen im Wettlauf
- **M5 – Außenposten-Bau** ✅ Mission „Außenposten gründen“ an einer selbst gewählten Landestelle,
  3D-Lokalansicht mit Bauraster: Kernmodul, Gänge (L-förmig ziehen) und 10 Modultypen (Wohnquartier,
  Lebenserhaltung, Solarfeld, Gewächshaus, Labor, Lager, Bergbau, Werkstatt, Luftschleuse, Landeplatz);
  nur mit dem Kern verbundene Module bekommen Luft und Strom; Bilanz für Strom, Atemluft, Wasser,
  Nahrung und Bauteile; Crew baut, Moral sinkt bei Mangel bis zur Evakuierung; Versorgungsflüge mit
  frei zusammengestellter Fracht und Crew; Rover fahren sichtbar über die Oberfläche und finden
  Eis- und Metall-Lagerstätten, die den Bergbau ergiebiger machen
- **Testmodus** (Menü → Entwicklung): Forschung und Bau sofort, unbegrenzt Geld, Forschungspunkte,
  Vorräte, Bauteile und Module; ein Knopf erforscht den ganzen Baum
- **M6 – Ressourcen & Logistik** ✅ Neue Rohstoffe Regolith, Treibstoff und Helium-3; Treibstoffanlage
  (Wasser → Treibstoff), Fertigung vor Ort (Module aus Bauteilen und Regolith); wiederverwendbare
  Lander tanken am Außenposten, fliegen 30 % günstiger und bringen Helium-3 zum Verkauf zur Erde;
  Frachtrouten beauftragen Versorgungsflüge automatisch in festem Abstand; 4 neue Technologien bis 1986
- **M7 – Stadt-Phase** ✅ Technologien „Planetare Siedlungen“ und „Druckkuppeln“; ab 50 Bewohnern
  und mit Kolonieverwaltung wird der Außenposten zur Hauptstadt (Meilenstein „Erste Stadt“). Größerer
  Bauplatz (64×64), Straßen, gemalte Zonen (Wohnen, Industrie, Gewerbe, Forschung) mit Nachfrage;
  Gebäude wachsen unter Kuppeln nahe Straßen von selbst und steigen mit Klinik, Schule und Park auf
  bis Stufe 3. Raumhafen (+8 t Nutzlast), Siedlerflüge mit 12 Plätzen, Steuern, Abwanderung bei Mangel
- **M8 – Bedürfnisse vertiefen** ✅ Gesundheit, Freizeit und (in Städten) Bildung als Versorgungsgrad je
  Person; neue Module Gemeinschaftsraum, Krankenstation und Strahlenschutzbunker. Moral aus sichtbaren
  Faktoren („drückt: Enge“), kranke Crews arbeiten langsamer, Unzufriedene kehren zur Erde zurück.
  Krisen: Sonneneruptionen, Staubstürme (Mars), Mondbeben und Ausfälle der Lebenserhaltung, die die Crew
  repariert; Werkstatt und die Technologie „Redundante Systeme“ senken die Ausfallrate
- **M9 – Weitere Welten** ✅ Außenposten auf Mars, Venus (schwebende Wolkenstadt), Ceres, Phobos, Deimos,
  Europa, Ganymed, Kallisto, Titan und Enceladus – jede Welt mit eigenen Regeln: weniger Sonnenlicht,
  Kälte (Heizstrom), Strahlung, Mikrogravitation (keine Stadt, leichter Abbau), Methan als Treibstoff,
  Wasser aus der Atmosphäre. Reaktor und Fusionskraftwerk für das dunkle äußere System, Monde fremder
  Planeten über deren Startfenster, schnellere Antriebe. Planetenorbiter und Weltraumteleskope mit
  Beobachtungsaufträgen (Exoplanet, Schwarzes Loch, Erdzwilling) als Meilensteine; 23 neue Technologien
  bis 2140, verdichtete Zeitachse im Technologiebaum ab 1990
- **M10 – Grafik & Karte** ✅ Systemkarte mit deutlich größeren Planetenabständen und Nahzoom bis auf
  einzelne Raumfahrzeuge: 3D-Modelle für Rakete (mit Triebwerksflamme beim Start), Satellit, Sonde,
  Kapsel, Lander, Frachter, Teleskop und Bergbausonde; „Verfolgen“ fliegt direkt heran. Prozedurale
  Planetentexturen, Atmosphärenschimmer, Saturnring, Sonnenkorona, Milchstraße. Asteroidengürtel und
  die Asteroiden Vesta, Psyche, Eros und Bennu als Außenposten; neue unbemannte Bergbausonde mit
  monatlichen Einnahmen je nach Erzgehalt. Basen in neuer Optik: Paneel-Texturen, beleuchtete Fenster,
  Antennen, Tanks, Radiatoren, Gelände mit Kratern und Bergen, Sternenhimmel mit Mutterplanet.
  Menüeinstellung Grafik „Hoch / Ausgewogen“
- Als Nächstes: **M11 – Politur**

## Entwicklung

```bash
npm install
npm run dev        # Dev-Server auf http://localhost:5173
npm test           # Unit-Tests (Vitest)
npm run build      # Typecheck + Produktions-Build nach dist/
```

**Online spielen:** Jeder Push auf `main` wird per GitHub Actions getestet, gebaut und in den
Branch `gh-pages` geschrieben, den GitHub Pages ausliefert
(https://shadowghost22417.github.io/A-star-named-sun/).
Einmalig nötig: *Settings → Pages → Deploy from a branch → `gh-pages` / `(root)`*.

**Auf dem iPad:** Seite in Safari öffnen → Teilen → „Zum Home-Bildschirm“. Dann startet das Spiel
im Vollbild wie eine App.

**Steuerung (iPad):** 1 Finger drehen · 2 Finger zoomen und verschieben · Tippen auswählen

**Steuerung (Maus/Tastatur):** Linke Maus drehen · Rechte Maus verschieben · Mausrad zoomen ·
Klick auswählen · Leertaste Pause · 1–4 Tempo · Esc schließen/abwählen

Kartendaten: Natural Earth über [world-atlas](https://github.com/topojson/world-atlas) (gemeinfrei).

## Aufbau

```
src/
  core/    Kalender, Game-Loop, Event-Bus, Speichern
  data/    Spieldaten (Himmelskörper, später Techs, Nationen, Gebäude …)
  sim/     Simulation ohne Darstellung (Bahnmechanik …)
  render/  Three.js-Ansichten
  ui/      HTML-Overlay
tests/     Vitest-Tests der Simulation
```

Simulation und Darstellung sind strikt getrennt: `sim/` und `core/` laufen ohne Browser und
sind vollständig testbar; der Renderer liest nur den Spielzustand.

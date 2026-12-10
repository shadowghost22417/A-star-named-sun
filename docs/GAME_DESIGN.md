# A Star Named Sun – Spielkonzept & Bauplan

## Kontext
Das Repo `A-star-named-sun` ist leer (nur README). Ziel: ein Browser-3D-RTS mit City-Builder-Elementen, in dem der Spieler ab ca. 1957 mit einer gewählten Nation das Sonnensystem über Jahrzehnte erschließt. Entscheidungen des Users: kein Konflikt – Gegner sind Ressourcen & Bewohnerbedürfnisse, andere Nationen nur als Wettlauf um Meilensteine; weiche Zeit-Grenze für Technologien, Echtzeit mit Pause/Geschwindigkeitsstufen.

---

## Teil 1 – Spezifiziertes Gameplay-Konzept

### 1. Kern-Loop
Forschen → Raketen/Sonden starten → neue Himmelskörper erkunden → Außenposten von Hand bauen → zu einer Stadt ausbauen (Zonen) → Ressourcen/Wissen/Prestige erzeugen → mehr forschen. Darüber liegt der friedliche Wettlauf um Meilensteine mit anderen Nationen.

### 2. Zeit
- Start: 1. Okt. 1957. Echtzeit, Stufen: Pause, 1x (1 Tag/s), 2x, 5x, 20x (für lange Transfers).
- Monatliche Abrechnung (Budget, Bevölkerung, Forschung), jährliche Ereignisse/Wahlen der Nationen.
- Bahnmechanik vereinfacht: Planeten bewegen sich auf echten Umlaufbahnen; **Startfenster** (Hohmann-Transfers) ergeben sich daraus → Timing ist strategisch.

### 3. Startnation
- Auswahl auf 3D-Erdglobus: USA, UdSSR, Europa (ESA-Vorläufer), China, Indien, Japan, Brasilien – fiktiv benannte Behörden, keine echten Logos.
- Jede Nation hat Boni (z. B. Startplatz nahe Äquator = günstigere Starts, höheres Budget, schnellere Forschung in bestimmten Zweigen).

### 4. Ressourcen
| Ressource | Herkunft | Verwendung |
|---|---|---|
| Budget (Geld) | Staatshaushalt, Steuern der Städte, Handel | Bau, Starts, Gehälter |
| Forschungspunkte | Labore, Universitäten, Missionen | Tech-Baum |
| Prestige | Meilensteine (erster Satellit, erster Mensch…) | Budget-Boni, Einwanderung, Freischaltungen |
| Metalle, Eis/Wasser, Regolith, Helium‑3, seltene Erden | Abbau auf Himmelskörpern | Bau vor Ort, Treibstoff, Export |
| Treibstoff | Raffinerie (später ISRU vor Ort) | Starts & Transfers |
| Lebenserhaltung: Luft, Wasser, Nahrung, Energie | Module/Gebäude | Bevölkerung überlebt/wächst |

Transport zwischen Himmelskörpern via **Frachtrouten** (automatisierte Raketenlinien, ähnlich Linienverkehr), begrenzt durch Startfenster und Kapazität.

### 5. Technologie (weiches Zeit-Gating)
- Zweige: Antrieb, Raumfahrzeuge, Lebenserhaltung, Bau/Habitate, Energie, Bergbau/ISRU, Informatik, Gesellschaft/Verwaltung, Medizin & Wohlbefinden.
- Jede Tech hat ein **historisches Jahr**. Kosten = Basis × (1 + 0,15 × Jahre vor diesem Jahr)², d. h. frühes Erforschen ist möglich, aber teuer.
- Beispiele: Satellit (1957), bemannter Orbit (1961), Mondlandung (1969), Raumstation (1971), wiederverwendbare Stufen (2015), Nuklearthermischer Antrieb (2035), Fusion (2070+), Orbitalaufzug (2100+).

### 6. Herausforderung & Wettlauf um Meilensteine
- **Kein militärischer oder politischer Gegner.** Die eigentlichen „Gegner“ sind **Ressourcenknappheit** und die **Bedürfnisse der Bewohner** (Luft, Wasser, Nahrung, Energie, Gesundheit, Moral, Platz). Mangel führt zu Unzufriedenheit, Abwanderung, Ausfällen bis hin zum Verlust eines Außenpostens.
- **Wettlauf um Meilensteine**: 2–4 andere Nationen laufen als simple Hintergrund-Simulation mit (keine Interaktion, keine Diplomatie/Spionage). Sie erreichen Meilensteine nach einem Zeitplan, der sich am Fortschritt des Spielers orientiert.
- **Meilensteine** (z. B. erster Satellit, erster Mensch im Orbit, erste Mondlandung, erste dauerhafte Mondbasis, erster Mensch auf dem Mars, erste Stadt mit 10.000 Einwohnern, erste interstellare Sonde): Wer zuerst kommt, erhält vollen Prestige-/Budgetbonus; spätere Nationen nur einen reduzierten.
- **Meilenstein-Zeitleiste** im UI zeigt, wer welchen Meilenstein wann erreicht hat und welche als nächstes anstehen.
- **Budget-Erhöhung durch Meilensteine**: Jeder erreichte Meilenstein erhöht dauerhaft den monatlichen Staatshaushalt des eigenen Landes (zusätzlich zum einmaligen Prestige). Erstleistung = volle Erhöhung, Zweiter = halbe, danach ein kleiner Rest.

### 6a. Expeditionen, Erkundung & Landestellen
- **Sichtbare Fahrzeuge**: Alles, was auf Expedition geht – Raketen, Satelliten, Sonden, Weltraumteleskope, Lander und Rover – ist in der 3D-Ansicht sichtbar und bewegt sich zu seinem Einsatzort: Raketen steigen vom Startplatz auf, Sonden folgen ihrer Transferbahn durch das System, Satelliten kreisen um ihren Zielkörper, Rover fahren auf der Oberfläche zu ihrem Ziel.
- **Weltraumteleskope**: werden in eine Umlaufbahn gebracht und erfüllen Beobachtungsaufträge über Monate/Jahre. Sie liefern Forschungspunkte und eigene Meilensteine, z. B. „Tiefes Feld“, „erster Exoplanet“, „erstes Bild eines Schwarzen Lochs“ (späte Tech, eher Teleskopverbund).
- **Erkundung vor bemannten Missionen**: Bevor Menschen zu einem Himmelskörper fliegen dürfen, muss er zuerst mit Satelliten/Sonden untersucht werden (Kartierung → Landestellen werden sichtbar, Risiken bekannt).
  - Ausnahme: Nationen mit **autoritärer Führung** (Nationseigenschaft) dürfen ohne Erkundung starten. Dafür ist das Risiko hoch: unbekannte Landestellen, höhere Ausfallwahrscheinlichkeit, bei Verlust einer Crew großer Prestigeverlust.
- **Landestellen wählen**: Auf der Planetenansicht wählt der Spieler die Landestelle selbst. Jede Stelle hat eigene Eigenschaften, z. B. Gelände/Neigung (Landerisiko), Sonnenlicht (Energie), Wassereis, Metalle/Regolith/Helium‑3, Strahlung, Temperatur, wissenschaftlicher Wert. Ohne Erkundung sind die Eigenschaften nur grob geschätzt. Die Landestelle eines Außenpostens bestimmt später, was dort gut gebaut werden kann.

### 7. Außenposten-Phase (manueller Bau)
- Auf neuem Himmelskörper: Lander bringt ein **Kernmodul**. Danach baut der Spieler auf einem Raster (Rasterzelle ≈ 5 m) per Hand:
  - **Gänge** (gerade, Kurve, T, Kreuz) verbinden Räume,
  - **Räume**: Wohnquartier, Lebenserhaltung, Solar-/Reaktorraum, Labor, Lager, Bergbau-Zugang, Gewächshaus, Werkstatt, Landeplattform, Luftschleuse.
- Regeln: Räume müssen über Gänge mit dem Kern verbunden sein, sonst keine Luft/Strom. Simulation von Luft, Strom, Wasser, Nahrung pro Raum; Crew mit Bedürfnissen (Moral).
- Jedes Modul muss per Fracht geliefert oder (später) vor Ort aus Ressourcen gefertigt werden.
- **Aufstieg zur Stadt**: Bei ≥ 50 Einwohnern + Tech „Planetare Siedlungen“ + Hauptgebäude „Kolonieverwaltung“ wird der Außenposten zur **Hauptstadt** → Zonenmodus wird freigeschaltet. Der handgebaute Außenposten bleibt als Altstadt-Kern bestehen.

### 8. Stadt-Phase (Cities-Skylines-artig)
- **Straßen/Tunnel/Kuppel-Wege** ziehen; entlang davon Zonen malen:
  - Wohnen (niedrig/hoch), Industrie (Verarbeitung), Bergbau, Gewerbe/Dienstleistung, Forschung.
- Gebäude wachsen automatisch in Zonen, wenn: Nachfrage vorhanden (Nachfragebalken RCI-artig), genug Einwohner/Arbeiter, Versorgung (Luft, Strom, Wasser) angeschlossen, Kuppel-/Druckabdeckung vorhanden.
- Gebäude leveln auf (Stufe 1–3) je nach Versorgung, Dienste, Bodenwert.
- **Dienstgebäude** (einzeln platziert, Wirkradius): Klinik, Schule, Sicherheit, Freizeit, Verwaltung.
- **Spezialgebäude** (einzeln platziert): Raketenstartrampe, Raumhafen, Massebeschleuniger, Teleskop, Kommunikations-/Deep-Space-Antenne, Fusionskraftwerk, Wunder (z. B. Orbitalaufzug).
- Umgebung je Himmelskörper: Mond (keine Atmosphäre, Kuppeln nötig, Strahlung), Mars (dünne Atmosphäre, Staubstürme), Venus (Wolkenstädte), Jupiter-/Saturnmonde (Eis, Kälte, wenig Sonne), Asteroiden (Mikrogravitation, nur Außenposten/Bergbau).
- Eine Hauptstadt pro Himmelskörper; weitere Orte nur als Außenposten/Bergbaustationen.

### 9. Kamera & Ansichten (3D)
1. **Systemkarte**: ganzes Sonnensystem, Bahnen, Missionen, Frachtrouten.
2. **Planetenansicht**: drehbarer Globus mit Landestellen und Ressourcenvorkommen.
3. **Lokalansicht**: RTS-Kamera (Zoom, Rotation, Kippen) über Außenposten/Stadt.
Nahtloser Zoom ist ein Stretch-Goal; anfangs Wechsel per Klick.

### 10. Siegbedingungen / Ziel
- Kein festes Ende (Sandbox ab 2150 weiterspielbar), aber Wertung über:
  - **Meilenstein-Punkte** (Erstleistungen zählen am meisten),
  - **Expansion**: Hauptstädte auf X Himmelskörpern, Gesamtbevölkerung,
  - **Finale**: interstellare Sonde gestartet („A Star Named Sun“ – Blick zu einem anderen Stern).
- Niederlage: Staatsbankrott oder Verlust aller Kolonien durch Versorgungskollaps.

---

## Teil 2 – Technik

- **Stack**: TypeScript + Vite + **Three.js** (3D), UI als HTML/CSS-Overlay (ohne schweres Framework, evtl. Preact später), Vitest für Logik-Tests.
- **Architektur**: strikte Trennung **Simulation ↔ Darstellung**. Simulation in reinen TS-Modulen (deterministisch, tick-basiert, testbar ohne Browser); Renderer liest nur den Zustand.
- **Daten-getrieben**: Techs, Gebäude, Module, Himmelskörper, Nationen als JSON/TS-Datentabellen.
- **Speichern**: Zustand serialisierbar → localStorage/IndexedDB.
- Später ggf. Simulation in Web Worker auslagern.

Geplante Struktur:
```
src/
  main.ts
  core/        (GameLoop, Zeit/Kalender, EventBus, Save/Load)
  sim/         (economy, research, orbits, missions, outpost, city, needs, milestones)
  data/        (techs.ts, bodies.ts, nations.ts, modules.ts, buildings.ts)
  render/      (SystemView, PlanetView, LocalView, Kamera, Gitter, Modelle)
  ui/          (HUD, Zeitleiste, Panels, Tooltips)
tests/
```

---

## Teil 3 – Bau-Reihenfolge (Meilensteine)

Jeder Meilenstein ist spielbar/testbar und wird einzeln committet auf `claude/star-named-sun-game-v51ove`.

1. **M0 – Fundament**: Vite+TS+Three.js-Projekt, Game-Loop mit Kalender (1957), Pause/Speed-UI, EventBus, Save/Load-Gerüst, Vitest.
2. **M1 – Sonnensystem**: 3D-Systemkarte mit Sonne, Planeten, wichtigen Monden auf vereinfachten Kepler-Bahnen, Kamera, Auswahl/Infopanel.
3. **M2 – Nation & Wirtschaft**: Nationswahl auf Erdglobus, Budget/Prestige, monatliche Abrechnung, Raumfahrtzentrum auf der Erde.
4. **M3 – Forschung**: Tech-Baum (Daten + UI), weiches Zeit-Gating, erste ~30 Techs bis ~1975.
5. **M4 – Missionen & Meilenstein-Wettlauf** ✅: Raketen/Sonden/Satelliten starten, Startfenster, Transferdauer; Fahrzeuge fliegen sichtbar auf der Systemkarte zu ihrem Ziel; Erkundung von Himmelskörpern durch Satelliten als Voraussetzung für bemannte Missionen (Ausnahme: autoritäre Nationen mit höherem Risiko); Landestellen-Wahl mit Eigenschaften; Meilensteine (erster Satellit, Mond-Vorbeiflug, Landung) → Prestige **und dauerhafte Budget-Erhöhung**; andere Nationen als Hintergrund-Simulation, Meilenstein-Zeitleiste.
6. **M5 – Außenposten-Bau** ✅: Lokalansicht auf dem Mond (an der gewählten Landestelle), Rover fahren sichtbar über die Oberfläche, Rasterbau von Kern, Gängen, Räumen; Verbindungsprüfung; Luft/Strom/Wasser/Nahrung; Crew & Moral; Lieferung per Fracht.
7. **M6 – Ressourcen & Logistik** ✅: Abbau, Lager, Frachtrouten zwischen Körpern, ISRU-Treibstoff.
8. **M7 – Stadt-Phase** ✅: Aufstieg zur Hauptstadt, Straßen, Zonen malen, Nachfrage, automatisches Gebäudewachstum, Dienste, einzeln platzierte Spezialgebäude (Raumhafen).
9. **M8 – Bedürfnisse vertiefen** ✅: Gesundheit, Bildung, Freizeit, Moral, Abwanderung, Krisenereignisse (Staubsturm, Sonneneruption, Ausfall der Lebenserhaltung).
10. **M9 – Weitere Welten** ✅: Mars, Venus, Asteroiden, Jupiter-/Saturnmonde mit eigenen Umweltregeln; Weltraumteleskope mit Beobachtungsaufträgen (Exoplaneten, Schwarzes Loch); Techs bis 2150.
11. **M10 – Grafik & Karte** ✅: größere Abstände auf der Systemkarte, Nahzoom auf 3D-Raumfahrzeuge, Planetentexturen und Atmosphären, Asteroidengürtel mit Asteroiden-Außenposten und Bergbausonden, überarbeitete Basen-Optik, Grafikqualität-Einstellung.
12. **M11 – Politur**: Ziele/Wertung, Tutorial, Ereignisse, Balancing, Sound, Performance.

Begründung der Reihenfolge: zuerst Zeit & Raum (Loop + Karte), weil alles darauf aufbaut; dann Wirtschaft/Forschung, damit Missionen eine Kostenbasis haben; Außenposten vor Stadt (Spielablauf-Reihenfolge und das Rastersystem wird für Zonen wiederverwendet); der Meilenstein-Wettlauf kommt mit den Missionen, weil Meilensteine dort entstehen.

**Erster Arbeitsschritt nach Freigabe**: M0 + M1 umsetzen.

---

## Verifikation
- `npm run build` und `npm test` (Vitest) für Sim-Logik (Kalender, Bahnen, Tech-Kosten, Verbindungsprüfung im Außenposten, Zonenwachstum).
- `npm run dev` starten und mit vorinstalliertem Playwright/Chromium Screenshots der jeweiligen Ansicht erstellen, Konsolenfehler prüfen.
- Pro Meilenstein: kurze manuelle Checkliste (z. B. M1: Planeten bewegen sich, Speed-Stufen wirken, Pause hält Zeit an).

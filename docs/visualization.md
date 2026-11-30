# Visualisering på Træningsmesters site

Standarden gælder diagrammer, illustrationer med fagligt indhold og informationsvisualiseringer på sitet og i projektdokumentationen. Den bygger på [Designhæfte · Visuel informationsarkitektur og diagramdesign, version 1.0](https://app.notion.com/p/42476bcd2f6c81c096dee66da26e661d?pvs=204).

## Vælg form efter indholdet

- Vis arkitektur med indlejrede systemgrænser og navngivne ansvarsområder. Vis databaser med entiteter, relationer og lagringsniveauer, og datastrømme med navngivne endepunkter og tydelig retning.
- Brug en ordnet liste til en enkel proces. Brug grene, når en beslutning fører til forskellige forløb. Vis kø, kvittering og genforsøg ved synkronisering, når de har betydning for læseren. Vis årsag og konsekvens i fejlanalyser.
- Giv sammenlignelige værdier samme struktur og enhed. Brug fælles skala til varigheder, og vis kun afstanden mellem faser proportionalt, når den repræsenterer en tidsforskel.
- Byg med React og semantisk HTML. Brug skalerbar SVG til forbindelser, proportioner og specialgrafik. Brug relevante Lucide-ikoner konsekvent, og giv kontrolelementer læsbare navne. Hold diagramkilden i TSX, CSS og SVG. Undlad Mermaid, ImageGen og statiske billeder som diagramformat. [Lucide](https://lucide.dev/icons/).
- Genbrug eksisterende typografi, temavariabler og komponenter. Gruppér indhold med luft, diskrete kanter og overskrifter. Indfør kun fælles komponenter, når flere faktiske brugssituationer har samme struktur. Tilføj interaktion, når den hjælper brugeren med at læse eller handle.

## Giv farver og forbindelser betydning

| Semantik | Vejledende farve | Anvendelse på sitet |
| --- | --- | --- |
| Klient, læsning, information | Blå | Brug `--tm-blue` til handlinger og den eksisterende blå markering af næste sæt. |
| Lokal lagring, behandling, afventning | Orange | Resttidens dæmpede orange signalerer en igangværende pause. |
| Server, bekræftelse, gennemført | Grøn | En udført række i eksemplet har et flueben. Lokal registrering og serverbekræftelse navngives efter deres faktiske betydning. |
| Fejl, blokering, konflikt | Rød | Vis en konkret fejltekst ved feltet eller den berørte handling. |
| AI, automatisering | Lilla | Brug kun farven, hvor visualiseringen faktisk skelner AI eller automatisering fra andre trin. |
| Neutral kontekst | Grå | Brug dæmpede labels og neutrale forbindelser, når farve ikke bærer en faglig betydning. |

Supplér farve med tekst, ikon, linjemønster eller form. Brug eksempelvis pil til retning, stiplet linje til afventning og endestop til blokering, når tilstandene findes i kilden. Forankr linjerne i de komponenter, de forbinder. Navngiv relationen i grafikken eller i en kort tekst, så også læsere uden grafik kan følge den. [W3C om brug af farve](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html).

## Bind visningen til kilden

- Følg data og tilstande fra visningen til modellen eller handleren. Del varigheder og grænser mellem logik, tekst og grafik. Bevar eksisterende datasemantik, når visningen ændres.
- Mærk iscenesatte værdier og rekonstruerede appvisninger dér, hvor læseren møder dem. Angiv, om en fremstilling viser eksisterende adfærd, et dokumenteret problem, en hypotese, et forslag eller en målarkitektur. Kontrollér pile og påstande om adgang, gemning og synkronisering mod koden og den relevante produktkilde.
- De to sæt i forsidens filmsammenligning følger filmens egne tal. Den interaktive bænkpresdemo er et selvstændigt eksempel med fanens sessionslager. Den planlagte pause og den proportionale bjælke læser samme varighed fra `src/benchSession.ts`. En række følger sin gemte tilstand, mens »Næste« følger det første åbne sæt. [Produktgrundlag](product-basis.md) · [Filmens klippeplan og appkilder](../marketing/launch/source/bench-film/README.md).

## Kontrollér i den normale visning

Kontrollér rækkefølge, labels, enheder og tilstandsskift mod data. Prøv desktop og smal mobil, forstørret tekst, tastatur og reduceret bevægelse. Kontrollér kontrast og at tekst, grafer, forbindelser og knapper får plads uden klip eller vandret rul. Sørg for, at væsentlige oplysninger har et tekstligt eller semantisk modstykke. Labels og værdier skal kunne læses uden animation.

Sitet bruger en fast lys grundpalet fra `src/site.css`. Kontrollér dens læsbarhed også med mørk systemindstilling, og brug farver med tilstrækkelig kontrast på den faktiske flade. På flader med et mørkt tema skal både baggrund, tekst, grafik og tilstande følge temaets tokens og kontrolleres i begge varianter.

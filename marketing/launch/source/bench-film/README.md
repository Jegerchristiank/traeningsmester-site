# Hvad løftede jeg sidst?

Bænkpresfilmen har to kamerabeskæringer, 1440 × 810 og 720 × 1280. Begge varer 35 sekunder med 840 billeder ved 24 billeder i sekundet. Billede, dansk fortællerstemme, musik, håndlyde og undertekster følger `timeline.py`. De otte undertekster vises som standard på hjemmesiden og kan slås fra under afspilningen. [Færdige film og undertekster](../../README.md) · [Lydkilder og stemmekreditering](audio/README.md).

## Genbyg billederne

Kør fra projektets rod. Brug macOS med Menlo, projektets Playwright Chromium, ffmpeg og Python med `numpy`, `opencv-python-headless`, `Pillow` og `fonttools[woff]`. Læg de tre originalklip i en mappe ved siden af projektet. Brug en ny outputmappe ved en fuld genbygning, så rendereren afkoder billedkilderne til en frisk frame-cache.

```sh
node marketing/launch/source/bench-film/capture-ui.cjs output/bench-film/ui
python scripts/media-unpack-bench.py output/bench-film/bench
python -B scripts/media-bench-film.py \
  --grip ../source-clips/pexels5320004.mp4 \
  --press ../source-clips/pexels5320001.mp4 \
  --chalk ../source-clips/pexels31794153.mp4 \
  --bench output/bench-film/bench \
  --output output/bench-film
```

Brug `--preview-only` for at sammenligne seks nøglebilleder fra hver beskæring. `--format landscape` og `--format portrait` kan gengive ét format ad gangen. Rendereren afkoder webprojektets Cabinet Grotesk 800 og Satoshi 400 til midlertidige skrifter. Appvisningerne bruger systemskriften.

## Saml billede og lyd

Genskab lydmasteren og VTT-sporet med afhængighederne i lydopskriften. Ffmpeg kopierer de færdige billed- og lydspor ind i hver MP4. [Lydopskrift](audio/README.md).

```sh
python -B marketing/launch/source/bench-film/audio/render.py output/bench-film/audio

mux_film() {
  ffmpeg -i "output/bench-film/bench-film-$1-silent.mp4" \
    -i output/bench-film/audio/mix.m4a \
    -map 0:v:0 -map 1:a:0 -c copy -movflags +faststart \
    -metadata title="Hvad løftede jeg sidst? – Træningsmester" \
    -metadata artist="Træningsmester" \
    -metadata description="Bænkpres med eksempeldata og rekonstruerede appvisninger. Dansk AI-stemme og original musik." \
    -metadata:s:a:0 language=dan -metadata:s:a:0 handler_name="Dansk tale og musik" \
    "output/bench-film/baenkpres-$2.mp4"
}
mux_film landscape bred
mux_film portrait hoej
cp output/bench-film/audio/baenkpres-da.vtt output/bench-film/baenkpres-da.vtt
```

Kopiér de to færdige MP4-filer og VTT-filen samlet til [public/product/film](../../../../public/product/film). Originalklip og arbejdsfiler bliver i den lokale produktionsmappe.

## Billedkilder

Tima Miroshnichenko har filmet løftet og vægtskiven. K (@kelly) har filmet hænderne med magnesium. Optagelserne bruges som træningsmiljø. [Løft](https://www.pexels.com/video/a-person-doing-bench-press-exercise-5320004/) · [Vægtskive](https://www.pexels.com/video/a-person-doing-bench-press-exercise-5320001/) · [Magnesium](https://www.pexels.com/video/chalk-dust-clouds-from-clapping-hands-31794153/) · [Pexels’ licens](https://www.pexels.com/license/).

| Lokalt filnavn | Pexels-udgave anvendt til 35-sekundersklippet |
| --- | --- |
| `pexels5320004.mp4` | [Løft · 3840 × 2160 ved 25 fps](https://videos.pexels.com/video-files/5320004/5320004-uhd_3840_2160_25fps.mp4) |
| `pexels5320001.mp4` | [Vægtskive · 2560 × 1440 ved 25 fps](https://videos.pexels.com/video-files/5320001/5320001-uhd_3840_2160_25fps.mp4) |
| `pexels31794153.mp4` | [Magnesium · 3840 × 2160 ved 23,976 fps](https://videos.pexels.com/video-files/31794153/13544757_3840_2160_24fps.mp4) |

Telefonen på bænken genbruger kampagnens iscenesatte ImageGen-billede. Programbilledet bruger den eksisterende rekonstruktion af den officielle apps programdetalje med »Mit styrkeprogram«, »Overkrop A« og Bænkpres Med Stang. Sætregistreringen følger `workout-session-screen.tsx`. Filmens appbilleder er mærket med eksempeldata. Øvelsen er scrollet i position på det fysiske glas. Den tomme ring, uret under gemning, det grønne flueben og historikken er kontrolleret i appkilden. Taltypografien er forstørret i filmens skærmrekonstruktion, så vægt og gentagelser kan læses i den indlejrede mobilafspiller. Pausens illustration, bænkpresmotivet og logoet kommer fra Træningsmester. [Telefonmaster](../magnesium/baenk.webp) · [Øvelse](../bench-start.png) · [Produktgrundlag](../../../../docs/product-basis.md).

## Klipning

| Tid | På skærmen |
| --- | --- |
| 0–3,50 sek. | Grebet om stangen. »Hvad løftede jeg sidst?« En anden vinkel følger vægtskiven. |
| 3,50–4,92 sek. | Et fast nærbillede viser det aktive program på telefonen under »Jeg åbner mit program«. |
| 4,92–8,90 sek. | Håndklappet frigiver magnesium. Kornene samler sig til »62,5«, hvorefter de lander i appens vægtfelt. |
| 8,90–15,64 sek. | Kameraet går tæt på samme telefon og står stille fra 10,04 sekunder. Sidste gang var det 60 kg × 8. Første sæt i dag er 62,5 kg × 8. |
| 15,64–17,73 sek. | Første ring viser et ur under gemningen og skifter til grønt flueben ved 16,08 sekunder. Anden række bliver aktiv. |
| 17,73–24,08 sek. | Den grønne ring åbner billedet af hænderne. Pauseuret tæller fra 01:58 til 01:51 før klippet til næste træning. |
| 24,08–29,42 sek. | »Næste træning.« På samme telefon viser »Tidligere« det gemte sæt på 62,5 kg × 8. Datoerne 12. og 15. november 2026 er eksempeldata. |
| 29,42–35 sek. | Vægtskive, logo og »Få besked om adgang«. |

Partikler, optisk blanding og talform kommer fra `scripts/media-cover-motion.py`. Filmens magnesiumklip følger coverets billedfase gennem samlingen af tallet. Ved overgangen til telefonen lander kornene i de målte hjørner af vægtteksten i den aktuelle apprekonstruktion. Kameraet fortsætter til et fast udsnit omkring det tidligere sæt, dagens vægt, gentagelser og gemmestatus. »Tidligere« har en selvstændig, fast beskæring af den nye historikrække.

I højformat ligger eksempeloplysningen over telefonudsnittet i programbilledet. Efter kridtlandingen åbner et tilsvarende felt over arbejdssættet. Sætrækken flyttes lodret i sin eksisterende målestok. Historikbilledet samler »Næste træning.« og eksempeloplysningen i det samme felt. Portrættets historikkamera bruger de målte tekstgrænser fra det øverste sidste sæt til begge datoers sætantal og giver kortet margen ved begge kanter. Det holder værdierne fri af de native undertekster. Bredformat lægger konteksten i fotografiets frie venstreside.

Magnesiumtallet, overgangen fra ringen og den store pausetid over hænderne er filmgrafik. Underteksterne viser de talte vægte som 60 kg og 62,5 kg og står under de centrale appværdier. Replikkernes lyd og tider er bevaret.

import { useEffect, useRef, useState } from "react";
import AccessForm, { focusAccessForm } from "./components/AccessForm";
import AnalyticsConsent from "./components/AnalyticsConsent";
import SiteBrand from "./components/SiteBrand";
import WorkoutStory from "./components/WorkoutStory";
import WorkoutFilm, {
  type FilmControl,
  workoutFilmDurationLabel,
} from "./components/WorkoutFilm";
import TrainingInformation from "./components/TrainingInformation";
import CoverMotion from "./components/CoverMotion";
import { recordMarketingVisit } from "./marketingAnalytics";
import "./training-story.css";

function Arrow() {
  return (
    <span className="edition-arrow" aria-hidden="true">
      →
    </span>
  );
}

function AccessLink({ className }: { className: string }) {
  return (
    <a
      className={className}
      href="#adgang"
      aria-haspopup="dialog"
      aria-controls="access-dialog"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
          return;
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        focusAccessForm();
      }}
    >
      Få besked om adgang <Arrow />
    </a>
  );
}

const navigation = [
  ["traeningsforloeb", "Sådan virker appen"],
  ["funktioner", "Funktioner"],
  ["faq", "Spørgsmål"],
] as const;

function SiteNavigation() {
  return (
    <nav aria-label="Hovednavigation">
      <div className="header-links">
        {navigation.map(([id, label]) => (
          <a key={id} href={`#${id}`}>
            {label}
          </a>
        ))}
      </div>
      <details
        className="contents-menu"
        onKeyDown={(event) => {
          if (event.key === "Escape" && event.currentTarget.open) {
            event.currentTarget.open = false;
            event.currentTarget.querySelector("summary")?.focus();
          }
        }}
        onBlur={(event) => {
          if (
            event.relatedTarget &&
            !event.currentTarget.contains(event.relatedTarget)
          )
            event.currentTarget.open = false;
        }}
      >
        <summary>
          Menu <span aria-hidden="true" className="menu-chevron" />
        </summary>
        <div className="contents-links">
          {navigation.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              onClick={(event) => {
                const disclosure = event.currentTarget.closest("details");
                if (disclosure) disclosure.open = false;
              }}
            >
              {label}
            </a>
          ))}
        </div>
      </details>
      <a className="header-login" href="/app">
        Log ind
      </a>
    </nav>
  );
}

const practiceAnchor = "#dit-saet";
const practiceOriginKey = "tmPracticeOrigin";

function readPracticeOrigin(): string | null {
  const origin: unknown = window.history.state?.[practiceOriginKey];
  return typeof origin === "string" ? origin : null;
}

function focusPractice(desk: HTMLElement | null) {
  desk
    ?.querySelector<HTMLElement>("h3[tabindex='-1']")
    ?.focus({ preventScroll: true });
}

function FilmTransition() {
  const shortcut = useRef<HTMLAnchorElement>(null);
  const pendingOrigin = useRef<string | null>(null);

  useEffect(() => {
    let source = readPracticeOrigin();

    function followHistory(event: HashChangeEvent) {
      const link = shortcut.current;
      if (!link || event.newURL !== window.location.href) return;

      const previous = new URL(event.oldURL).hash;
      const next = new URL(event.newURL).hash;
      const desk = document.getElementById(practiceAnchor.slice(1));
      const disclosure = desk?.closest("details");
      const active = document.activeElement;
      if (next === practiceAnchor) {
        if (previous === pendingOrigin.current) {
          // Keep the native fragment entry and remember its source across reloads.
          window.history.replaceState(
            { ...window.history.state, [practiceOriginKey]: previous },
            "",
          );
        }
        pendingOrigin.current = null;
        source = readPracticeOrigin();
        if (previous === source && (active === link || active === document.body)) {
          requestAnimationFrame(() => {
            if (window.location.hash === practiceAnchor) focusPractice(desk);
          });
        }
      } else if (previous === practiceAnchor) {
        if (
          next === source &&
          (disclosure?.contains(active) || active === document.body)
        ) {
          link.focus({ preventScroll: true });
        }
        source = null;
      }
    }

    window.addEventListener("hashchange", followHistory);
    return () => window.removeEventListener("hashchange", followHistory);
  }, []);

  return (
    <section
      className="film-transition"
      aria-labelledby="film-transition-title"
      aria-describedby="film-transition-source"
    >
      <div>
        <h2 id="film-transition-title">Bænkpres i filmen</h2>
        <p className="film-transition-source" id="film-transition-source">
          Eksempeldata
        </p>
      </div>
      <dl className="film-transition-log">
        <div>
          <dt>Sidste gang</dt>
          <dd>60 kg × 8</dd>
        </div>
        <div>
          <dt>Dagens sæt</dt>
          <dd>62,5 kg × 8</dd>
        </div>
      </dl>
      <a
        ref={shortcut}
        className="film-transition-link"
        href={practiceAnchor}
        onClick={(event) => {
          if (
            event.button ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey
          )
            return;
          const desk = document.getElementById(practiceAnchor.slice(1));
          // A visitor can close the details and follow the same fragment again.
          const disclosure = desk?.closest("details");
          if (disclosure) disclosure.open = true;
          if (window.location.hash === practiceAnchor) {
            requestAnimationFrame(() => {
              if (window.location.hash === practiceAnchor) focusPractice(desk);
            });
          } else {
            pendingOrigin.current = window.location.hash;
          }
        }}
      >
        <span>Prøv sættet selv</span>
        <span aria-hidden="true">↓</span>
      </a>
    </section>
  );
}

export default function MarketingHome() {
  const topMarker = useRef<HTMLSpanElement>(null);
  const film = useRef<FilmControl>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    document.title = "Træningsmester — Træn videre fra sidste gang.";
    recordMarketingVisit();
    if (!topMarker.current || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      setScrolled(entry.boundingClientRect.bottom <= 0);
    });
    observer.observe(topMarker.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="edition-home" id="top">
      <a className="story-skip" href="#main-content">
        Gå til indhold
      </a>
      <span className="cover-origin" ref={topMarker} aria-hidden="true" />
      <header className="cover-header" data-scrolled={scrolled || undefined}>
        <div className="edition-shell header-inner">
          <SiteBrand />
          <SiteNavigation />
        </div>
      </header>
      <main id="main-content">
        <section className="story-hero" aria-labelledby="hero-title">
          <div className="cover-content">
            <div className="hero-copy">
              <h1 id="hero-title">
                Træn videre <span>fra sidste gang.</span>
              </h1>
              <p className="hero-lead">
                Se, hvad du løftede sidst. Registrér dit næste sæt, og lad appen
                holde styr på pausen.
              </p>
            </div>
            <div className="hero-access" id="adgang">
              <AccessLink className="hero-access-link" />
              <p>Under udvikling til iPhone og Android.</p>
              <noscript>
                <p>
                  Aktivér JavaScript for at skrive dig op, eller{" "}
                  <a href="/support">kontakt support</a>.
                </p>
              </noscript>
            </div>
            <a
              className="bench-link"
              href="#traeningsforloeb"
              aria-controls="workout-film"
              onClick={(event) => {
                if (
                  event.button === 0 &&
                  !event.ctrlKey &&
                  !event.metaKey &&
                  !event.shiftKey &&
                  !event.altKey
                )
                  film.current?.play();
              }}
            >
              <span className="bench-link-icon" aria-hidden="true">
                <span className="cinema-play-shape" />
              </span>
              <span className="bench-link-text">
                <strong>Se bænkpresfilmen</strong>
                <span>{workoutFilmDurationLabel} · Dansk tale og undertekster</span>
              </span>
            </a>
          </div>
          <CoverMotion />
        </section>
        <FilmTransition />
        <WorkoutFilm
          control={film}
          accessLink={<AccessLink className="cinema-access" />}
        >
          <WorkoutStory accessLink={<AccessLink className="bench-access" />} />
        </WorkoutFilm>
        <TrainingInformation />
        <div className="closing">
          <div className="closing-inner">
            <p>Vil du prøve Træningsmester?</p>
            <AccessLink className="closing-action" />
          </div>
        </div>
      </main>
      <footer className="story-footer">
        <div className="edition-shell">
          <div className="footer-directory">
            <div className="footer-maker">
              <SiteBrand />
              <p>
                Træningsmester udvikles af Christian Kristensen i Næstved. Har
                du en idé fra din træning, kan du{" "}
                <a href="/support">skrive til Christian</a>.
              </p>
            </div>
            <nav aria-label="Konto og hjælp">
              <h2>Konto og hjælp</h2>
              <a href="/app">Log ind</a>
              <a href="/ai/help">Forbind en AI-assistent</a>
              <a href="/support">Support</a>
              <a href="/slet-konto">Slet konto</a>
            </nav>
            <nav aria-label="Praktiske og juridiske links">
              <h2>Praktisk</h2>
              <a href="/privatliv">Privatliv</a>
              <a href="/vilkaar">Vilkår</a>
              <a href="/cookies">Cookies</a>
              <a href="/tilgaengelighed">Tilgængelighed</a>
              <a href="/afmeld">Afmelding</a>
            </nav>
          </div>
          <div className="footer-base">
            <p>
              KRISTENSON · CVR 40679456
              <br />
              Blomstergården 13, 4700 Næstved
            </p>
            <AnalyticsConsent />
            <a href="#top">Til toppen ↑</a>
          </div>
        </div>
      </footer>
      <AccessForm />
    </div>
  );
}

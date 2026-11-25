import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import "../workout-film.css";

const asset = "/product/film/";
const captionsSource = asset + "baenkpres-da.vtt";
const portraitQuery = "(max-aspect-ratio: 4/5)";
const durationSeconds = 35;
export const workoutFilmDurationLabel = `0:${durationSeconds}`;
const demoAnchors = new Set([
  "#baenkpres-log",
  "#dit-program",
  "#dit-saet",
  "#din-pause",
  "#din-historik",
]);

export type FilmControl = { play: () => void };

export default function WorkoutFilm({
  control,
  children,
  accessLink,
}: {
  control: Ref<FilmControl>;
  children: ReactNode;
  accessLink: ReactNode;
}) {
  const player = useRef<HTMLVideoElement>(null);
  const playLink = useRef<HTMLAnchorElement>(null);
  const credits = useRef<HTMLDivElement>(null);
  const lostPlaybackFocus = useRef<Element | null>(null);
  const practice = useRef<HTMLDetailsElement>(null);
  const captionTrack = useRef<HTMLTrackElement>(null);
  const captionToggle = useRef<HTMLButtonElement>(null);
  const captionsWanted = useRef(true);
  const [state, setState] = useState<"poster" | "player" | "error">("poster");
  const [ended, setEnded] = useState(false);
  const [format, setFormat] = useState<"bred" | "hoej">("bred");
  const [captionsEnabled, setCaptionsEnabled] = useState(true);
  const [captionStatus, setCaptionStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [captionRetry, setCaptionRetry] = useState<number | null>(null);

  const syncCaptionResult = useCallback((element: HTMLTrackElement) => {
    if (element !== captionTrack.current) return;
    const { track, readyState } = element;
    if (
      readyState !== HTMLTrackElement.LOADED &&
      readyState !== HTMLTrackElement.ERROR
    )
      return;
    if (track.mode === "hidden") track.mode = "disabled";
    setCaptionStatus(readyState === HTMLTrackElement.LOADED ? "ready" : "error");
  }, []);

  const bindCaptionTrack = useCallback(
    (element: HTMLTrackElement | null) => {
      captionTrack.current = element;
      if (!element) return;
      const onResult = () => syncCaptionResult(element);
      // Listen on the track itself, including for non-bubbling load failures.
      element.addEventListener("load", onResult);
      element.addEventListener("error", onResult);
      // An opted-out track can download in hidden mode without drawing any cues.
      if (captionRetry !== null)
        element.track.mode = captionsWanted.current ? "showing" : "hidden";
      onResult();
      return () => {
        element.removeEventListener("load", onResult);
        element.removeEventListener("error", onResult);
        if (captionTrack.current === element) captionTrack.current = null;
      };
    },
    [captionRetry, syncCaptionResult],
  );

  function retryCaptions() {
    setCaptionStatus("loading");
    setCaptionRetry((attempt) => (attempt ?? 0) + 1);
  }

  function toggleCaptions() {
    const track = captionTrack.current?.track;
    if (!track) return;
    const enabled = track.mode !== "showing";
    captionsWanted.current = enabled;
    setCaptionsEnabled(enabled);
    if (enabled && captionStatus === "error") {
      retryCaptions();
      return;
    }
    if (enabled) track.mode = "showing";
    else
      track.mode =
        captionRetry !== null && captionStatus === "loading" ? "hidden" : "disabled";
  }

  function showPlaybackError(video: HTMLVideoElement) {
    if (!video.error) return;
    const active = document.activeElement;
    if (active === video || credits.current?.contains(active)) {
      lostPlaybackFocus.current = active;
    }
    setState("error");
  }

  useLayoutEffect(() => {
    if (state !== "error") return;
    const previous = lostPlaybackFocus.current;
    lostPlaybackFocus.current = null;
    if (!previous) return;
    // A hidden video can retain focus. Removed actions leave it on the body.
    // Preserve any new focus the visitor reached outside these controls.
    const active = document.activeElement;
    if (active === previous || active === document.body)
      playLink.current?.focus();
  }, [state]);

  function play() {
    const video = player.current;
    if (!video) return;
    const chosen = window.matchMedia(portraitQuery).matches ? "hoej" : "bred";
    if (
      !video.getAttribute("src") ||
      video.error ||
      (video.ended && chosen !== format)
    ) {
      setFormat(chosen);
      video.poster = asset + "kridt-" + chosen + ".webp";
      video.src = asset + "baenkpres-" + chosen + ".mp4";
    } else if (video.ended) {
      video.currentTime = 0;
    }
    // Keep play inside the initiating tap so iOS can start the voice track.
    video.hidden = false;
    setEnded(false);
    setState("player");
    void video.play().catch(() => {
      // Browsers that require a second tap display their own accessible controls.
      showPlaybackError(video);
    });
  }

  useImperativeHandle(control, () => ({ play }));

  useEffect(() => {
    const video = player.current;
    if (!video) return;
    const tracks = video.textTracks;
    const syncCaptions = () => {
      const track = captionTrack.current?.track;
      if (!track) return;
      captionsWanted.current = track.mode === "showing";
      setCaptionsEnabled(captionsWanted.current);
    };
    syncCaptions();
    tracks.addEventListener("change", syncCaptions);
    let seen = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) seen = true;
        else if (seen) {
          video.pause();
          seen = false;
        }
      },
      { threshold: 0.02 },
    );
    observer.observe(video.parentElement!);
    const onHidden = () => {
      if (document.hidden) video.pause();
    };
    const followFragment = () => {
      if (!demoAnchors.has(window.location.hash) || !practice.current) return;
      practice.current.open = true;
      requestAnimationFrame(() =>
        document
          .getElementById(window.location.hash.slice(1))
          ?.scrollIntoView(),
      );
    };
    followFragment();
    window.addEventListener("hashchange", followFragment);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      observer.disconnect();
      tracks.removeEventListener("change", syncCaptions);
      window.removeEventListener("hashchange", followFragment);
      document.removeEventListener("visibilitychange", onHidden);
      video.pause();
    };
  }, []);

  const captionLabel = captionsEnabled
    ? { loading: "Henter", ready: "Til", error: "Fejl" }[captionStatus]
    : "Fra";

  return (
    <>
      <section
        id="traeningsforloeb"
        className="workout-cinema"
        data-player={state === "player" || undefined}
        tabIndex={-1}
        aria-labelledby="onsite-film-title"
      >
        <div
          className="cinema-frame"
          data-state={state}
          data-format={state === "player" ? format : undefined}
        >
          <picture className="cinema-poster" aria-hidden="true">
            <source
              media={portraitQuery}
              srcSet={asset + "kridt-hoej.webp"}
              width="720"
              height="1280"
            />
            <img
              src={asset + "kridt-bred.webp"}
              width="1600"
              height="900"
              alt=""
              loading="lazy"
              decoding="async"
            />
          </picture>
          <div className="cinema-intro">
            <p>Overkrop A · Bænkpres med stang</p>
            <h2 id="onsite-film-title">
              Hvad løftede <span>jeg sidst?</span>
            </h2>
            <a
              ref={playLink}
              className="cinema-start"
              href={asset + "baenkpres-bred.mp4"}
              aria-controls="workout-film"
              onClick={(event) => {
                if (
                  event.button ||
                  event.metaKey ||
                  event.altKey ||
                  event.ctrlKey ||
                  event.shiftKey
                )
                  return;
                event.preventDefault();
                play();
                player.current?.focus({ preventScroll: true });
              }}
            >
              <span className="cinema-play-shape" aria-hidden="true" />
              {state === "error" ? "Prøv at afspille igen" : "Afspil filmen"}
              <span aria-hidden="true" className="cinema-length">
                {workoutFilmDurationLabel}
              </span>
            </a>
            {state === "error" && (
              <p className="cinema-error" role="alert">
                Filmen kunne ikke indlæses. Du kan også prøve sættet nedenfor.
              </p>
            )}
          </div>
          <video
            ref={player}
            id="workout-film"
            controls
            playsInline
            preload="none"
            hidden={state !== "player"}
            tabIndex={0}
            aria-label={`Bænkpres i Træningsmester, ${durationSeconds} sekunder med dansk tale`}
            aria-describedby="onsite-film-info"
            onError={(event) => showPlaybackError(event.currentTarget)}
            onEnded={() => setEnded(true)}
            onPlay={() => setEnded(false)}
          >
            <track
              key={captionRetry ?? "initial"}
              ref={bindCaptionTrack}
              kind="captions"
              srcLang="da"
              label="Dansk"
              src={
                captionRetry === null
                  ? captionsSource
                  : `${captionsSource}?retry=${captionRetry}`
              }
              default={captionRetry === null}
            />
          </video>
        </div>
        <div ref={credits} className="cinema-credits">
          <span id="onsite-film-info">
            {durationSeconds} sek. <i>·</i> Dansk AI-stemme
            {state !== "player" && (
              <> <i>·</i> Danske undertekster</>
            )}
          </span>
          {state === "player" && (
            <div className="cinema-actions">
              <button
                ref={captionToggle}
                type="button"
                className="cinema-captions"
                aria-label="Danske undertekster"
                aria-controls="workout-film"
                aria-pressed={captionsEnabled}
                aria-describedby={
                  captionStatus === "error" ? "film-caption-error" : "film-caption-state"
                }
                onClick={toggleCaptions}
              >
                Undertekster{" "}
                <span id="film-caption-state" data-status={captionStatus}>
                  {captionLabel}
                </span>
              </button>
              {ended && accessLink}
            </div>
          )}
          {!ended && (
            <span className="cinema-example">Træningsmester · Eksempeltræning</span>
          )}
          {state === "player" && captionStatus === "error" && (
            <div className="cinema-caption-feedback">
              <p id="film-caption-error" role="alert">
                Danske undertekster kunne ikke indlæses.
              </p>
              <button
                type="button"
                className="cinema-captions"
                aria-label="Hent igen – danske undertekster"
                onClick={(event) => {
                  if (document.activeElement === event.currentTarget)
                    captionToggle.current?.focus({ preventScroll: true });
                  retryCaptions();
                }}
              >
                Hent igen
              </button>
            </div>
          )}
        </div>
      </section>
      <details
        ref={practice}
        className="bench-disclosure"
        onToggle={(event) => {
          if (event.currentTarget.open) player.current?.pause();
        }}
      >
        <summary>
          <span>Prøv sættet selv</span>
          <span className="bench-expand" aria-hidden="true">
            +
          </span>
        </summary>
        {children}
      </details>
    </>
  );
}

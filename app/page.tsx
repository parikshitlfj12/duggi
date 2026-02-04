"use client";

import { useState, useCallback, useRef, useEffect, useLayoutEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";

// #region agent log
const DEBUG_LOG = (msg: string, data: Record<string, unknown>, hypothesisId: string) => {
  fetch("http://127.0.0.1:7243/ingest/590bc2f1-8cd3-43a3-9922-cced268bbef9", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: msg,
      data,
      hypothesisId,
      timestamp: Date.now(),
      sessionId: "debug-session",
      location: "page.tsx",
    }),
  }).catch(() => {});
};
// #endregion

const MOVE_COOLDOWN_MS = 220;
const VIEWPORT_MARGIN_PX = 12;

// Local GIF: penguins on scooter with heart balloons (valentine theme)
const SUCCESS_GIF_URL = "/giphy.gif";

// Valentine background music
const VALENTINE_MUSIC_URL = "/music_for_video-valentine-137763.mp3";

// Random pickup lines – beauty, loyalty, kindness, etc.
const PICKUP_LINES = [
  "Duggi, your smile could light up the darkest room. I'm so lucky to have you.",
  "You're not just beautiful on the outside – your loyalty and kindness make you truly rare.",
  "Every day with you feels like a gift. Thank you for being you, Duggi.",
  "Your beauty isn't just in how you look; it's in how you love and care. That's what I fall for.",
  "I don't need a map – I get lost in your eyes every time, Duggi.",
  "You make loyalty look easy. You're the kind of person everyone hopes to find.",
  "Your laugh is my favourite sound. Your presence is my favourite place.",
  "Duggi, you're the kind of beautiful that doesn't fade – because it comes from your heart.",
  "You're proof that the best things in life aren't things – they're people like you.",
  "Your strength, your grace, your kindness – you're the whole package, and I'm so grateful.",
  "I could search the whole world and still not find anyone who compares to you.",
  "You don't just look amazing – you make everyone around you feel amazing too.",
  "Duggi, being with you feels like home. Thank you for saying yes.",
  "Your loyalty means more to me than you'll ever know. You're one in a million.",
  "You're the reason I believe in love. Happy Valentine's, my love.",
];

function getRandomPickupLine() {
  return PICKUP_LINES[Math.floor(Math.random() * PICKUP_LINES.length)];
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function clampToViewport(
  pos: { x: number; y: number },
  halfSize: { x: number; y: number },
  margin = VIEWPORT_MARGIN_PX,
) {
  const w = globalThis.window;
  if (!w) return pos;
  const vv = w.visualViewport;
  const viewportWidth = vv?.width ?? w.innerWidth;
  const viewportHeight = vv?.height ?? w.innerHeight;
  const minX = margin + halfSize.x;
  const maxX = viewportWidth - margin - halfSize.x;
  const minY = margin + halfSize.y;
  const maxY = viewportHeight - margin - halfSize.y;
  const x = clamp(pos.x, minX, maxX);
  const y = clamp(pos.y, minY, maxY);
  return { x, y };
}

function getMoveStepPx() {
  const w = globalThis.window;
  if (!w) return 140;
  const vv = w.visualViewport;
  const viewportWidth = vv?.width ?? w.innerWidth;
  return Math.min(200, Math.max(120, Math.round(viewportWidth * 0.18)));
}

function getButtonHalfSize(btn: HTMLButtonElement | null) {
  const rect = btn?.getBoundingClientRect();
  return {
    x: rect?.width ? rect.width / 2 : 52,
    y: rect?.height ? rect.height / 2 : 28,
  };
}

export default function Home() {
  const [answered, setAnswered] = useState(false);
  const [pickupLine, setPickupLine] = useState("");
  const [noPosition, setNoPosition] = useState<{ x: number; y: number } | null>(null);
  const [gifSrc] = useState(SUCCESS_GIF_URL);
  const [gifError, setGifError] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [showStartMusicHint, setShowStartMusicHint] = useState(true);
  const prefersReducedMotion = useReducedMotion();
  const noButtonRef = useRef<HTMLButtonElement>(null);
  const noAnchorRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const musicStarted = useRef(false);
  const lastMoveAt = useRef(0);
  const moveDirIndex = useRef(0);

  const startMusic = useCallback(() => {
    const audio = audioRef.current;
    // #region agent log
    DEBUG_LOG("startMusic called", { musicStarted: musicStarted.current, hasAudio: !!audio }, "H3");
    // #endregion
    if (musicStarted.current || !audio) return;
    audio.loop = true;
    // #region agent log
    DEBUG_LOG("startMusic calling play()", {}, "H3");
    // #endregion
    audio
      .play()
      .then(() => {
        // #region agent log
        DEBUG_LOG("startMusic play() resolved", {}, "H3");
        // #endregion
        musicStarted.current = true;
      })
      .catch((err: unknown) => {
        // #region agent log
        DEBUG_LOG("startMusic play() rejected", { err: String(err) }, "H3");
        // #endregion
        musicStarted.current = false;
      });
  }, []);

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    // If music never started (e.g. autoplay blocked): only start when user is clicking "unmute"
    if (!musicStarted.current) {
      if (isMuted) {
        startMusic();
        setIsMuted(false);
      } else {
        setIsMuted(true);
      }
      return;
    }
    // Normal toggle: isMuted true = sound off → turn on; isMuted false = sound on → turn off
    if (isMuted) {
      audio.play().catch(() => {});
      setIsMuted(false);
    } else {
      audio.pause();
      setIsMuted(true);
    }
  }, [isMuted, startMusic]);

  const syncNoToAnchor = useCallback(() => {
    const w = globalThis.window;
    const anchor = noAnchorRef.current;
    if (!w || !anchor) return;
    const rect = anchor.getBoundingClientRect();
    const half = getButtonHalfSize(noButtonRef.current);
    const pos = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    setNoPosition(clampToViewport(pos, half));
  }, []);

  useLayoutEffect(() => {
    // Place the fixed "No" over its anchor before paint when possible.
    syncNoToAnchor();
    const onResize = () => {
      const w = globalThis.window;
      if (!w) return;
      const half = getButtonHalfSize(noButtonRef.current);
      setNoPosition((prev) => {
        if (prev) return clampToViewport(prev, half);
        const anchor = noAnchorRef.current;
        if (!anchor) return prev;
        const rect = anchor.getBoundingClientRect();
        return clampToViewport(
          { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
          half,
        );
      });
    };
    globalThis.window?.addEventListener("resize", onResize);
    globalThis.window?.visualViewport?.addEventListener("resize", onResize);
    globalThis.window?.visualViewport?.addEventListener("scroll", onResize);
    return () => {
      globalThis.window?.removeEventListener("resize", onResize);
      globalThis.window?.visualViewport?.removeEventListener("resize", onResize);
      globalThis.window?.visualViewport?.removeEventListener("scroll", onResize);
    };
  }, [syncNoToAnchor]);

  const moveNoButton = useCallback(() => {
    if (answered) return;
    const now = Date.now();
    if (now - lastMoveAt.current < MOVE_COOLDOWN_MS) return;
    lastMoveAt.current = now;

    const w = globalThis.window;
    if (!w) return;

    const step = getMoveStepPx();
    const dirs = [
      { dx: 0, dy: -step }, // up
      { dx: step, dy: 0 }, // right
      { dx: 0, dy: step }, // down
      { dx: -step, dy: 0 }, // left
    ];
    const dir = dirs[moveDirIndex.current % dirs.length];
    moveDirIndex.current += 1;

    const half = getButtonHalfSize(noButtonRef.current);
    setNoPosition((prev) => {
      let base = prev;
      if (!base) {
        const anchor = noAnchorRef.current;
        if (anchor) {
          const rect = anchor.getBoundingClientRect();
          base = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        } else {
          base = { x: w.innerWidth / 2, y: w.innerHeight / 2 };
        }
      }
      const next = { x: base.x + dir.dx, y: base.y + dir.dy };
      return clampToViewport(next, half);
    });
  }, [answered]);

  // Try to start romantic music on page load (browsers often block until user interacts)
  useEffect(() => {
    const audio = audioRef.current;
    // #region agent log
    DEBUG_LOG("load effect: mount", { hasAudio: !!audio }, "H1");
    // #endregion
    if (!audio) return;
    audio.loop = true;
    const id = setTimeout(() => {
      const a = audioRef.current;
      if (!a) return;
      // #region agent log
      DEBUG_LOG("load effect: attempting play()", {}, "H1");
      // #endregion
      a.play()
        .then(() => {
          // #region agent log
          DEBUG_LOG("load effect: play() succeeded, hiding hint", {}, "H1");
          // #endregion
          musicStarted.current = true;
          setShowStartMusicHint(false);
        })
        .catch((err: unknown) => {
          // #region agent log
          DEBUG_LOG("load effect: play() failed", { err: String(err) }, "H1");
          // #endregion
        });
    }, 200);
    return () => clearTimeout(id);
  }, []);

  // Start music on first click/tap/key only (desktop browsers allow audio only after click, not mousemove)
  useEffect(() => {
    const handleFirstInteraction = (e: Event) => {
      const eventType = e?.type ?? "unknown";
      // #region agent log
      DEBUG_LOG("firstInteraction fired", { eventType }, "H2");
      // #endregion
      setShowStartMusicHint(false);
      startMusic();
      document.removeEventListener("click", handleFirstInteraction);
      document.removeEventListener("touchstart", handleFirstInteraction);
      document.removeEventListener("keydown", handleFirstInteraction);
    };
    document.addEventListener("click", handleFirstInteraction, { once: true });
    document.addEventListener("touchstart", handleFirstInteraction, { once: true });
    document.addEventListener("keydown", handleFirstInteraction, { once: true });
    return () => {
      document.removeEventListener("click", handleFirstInteraction);
      document.removeEventListener("touchstart", handleFirstInteraction);
      document.removeEventListener("keydown", handleFirstInteraction);
    };
  }, [startMusic]);

  // (Removed the "run away when cursor gets near" behavior. Movement is now only on hover/click.)

  return (
    <div className="valentine-bg relative flex min-h-screen w-full flex-col overflow-hidden">
      {/* Romantic background music – plays on load or first interaction */}
      <audio
        ref={audioRef}
        src={VALENTINE_MUSIC_URL}
        loop
        preload="auto"
        muted={false}
        className="hidden"
        aria-label="Romantic background music"
      />
      {/* Hint when autoplay is blocked – hide once music starts or user interacts */}
      {showStartMusicHint && (
        <div
          className="fixed top-4 left-1/2 z-30 -translate-x-1/2 rounded-full bg-white/95 px-4 py-2 text-sm font-medium text-rose-700 shadow-lg ring-2 ring-rose-200"
          role="status"
          aria-live="polite"
        >
          Click or tap anywhere to start music
        </div>
      )}
      {/* Sound on/off button – bottom left: icon shows current state, click toggles */}
      <button
        type="button"
        onClick={toggleMute}
        className="fixed bottom-4 left-4 z-30 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-rose-200 bg-white shadow-md transition hover:scale-105 hover:border-rose-300 hover:bg-rose-50 active:scale-100 sm:bottom-5 sm:left-5 sm:h-12 sm:w-12"
        aria-label={isMuted ? "Sound off – click to turn on" : "Sound on – click to turn off"}
        title={isMuted ? "Sound off (click to turn on)" : "Sound on (click to turn off)"}
      >
        {isMuted ? (
          /* Sound OFF icon – click to turn on */
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6 text-rose-500" aria-hidden>
            <path d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
            <line x1="2" y1="2" x2="22" y2="22" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        ) : (
          /* Sound ON icon – click to turn off */
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6 text-rose-600" aria-hidden>
            <path d="M11 5L6 9H2v6h4l5 4V5zm8.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05a4.97 4.97 0 002.5-4.02z" />
          </svg>
        )}
      </button>
      {/* Decorative layer: balloons */}
      <div className="pointer-events-none absolute inset-0">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={`balloon-${i}`}
            className="absolute animate-float-up"
            style={{
              animationDelay: `${i * 2}s`,
              left: `${10 + i * 15}%`,
              width: 24,
              height: 30,
              borderRadius: "50% 50% 50% 50% / 60% 60% 40% 40%",
              background:
                i % 3 === 0
                  ? "#e11d48"
                  : i % 3 === 1
                    ? "#f472b6"
                    : "#fff",
              boxShadow: "inset -4px -4px 8px rgba(0,0,0,0.1)",
            }}
          />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <div
            key={`balloon-r-${i}`}
            className="absolute animate-float-up"
            style={{
              animationDelay: `${(i + 1) * 2}s`,
              right: `${5 + i * 12}%`,
              left: "auto",
              width: 22,
              height: 28,
              borderRadius: "50% 50% 50% 50% / 60% 60% 40% 40%",
              background:
                i % 2 === 0 ? "#f472b6" : "#e11d48",
              boxShadow: "inset -4px -4px 8px rgba(0,0,0,0.1)",
            }}
          />
        ))}
      </div>

      {/* Roses */}
      <div className="pointer-events-none absolute inset-0">
        {["🌹", "🌷", "🌸"].map((emoji, i) => (
          <span
            key={`rose-${i}`}
            className="absolute text-2xl animate-rose-float"
            style={{
              animationDelay: `${(i + 1) * 0.5}s`,
              top: `${15 + i * 25}%`,
              left: `${5 + i * 8}%`,
            }}
          >
            {emoji}
          </span>
        ))}
        {["🌹", "🌷"].map((emoji, i) => (
          <span
            key={`rose-r-${i}`}
            className="absolute text-2xl animate-rose-float"
            style={{
              animationDelay: `${(i + 2) * 0.5}s`,
              top: `${20 + i * 30}%`,
              right: `${8 + i * 10}%`,
              left: "auto",
            }}
          >
            {emoji}
          </span>
        ))}
      </div>

      {/* Falling hearts */}
      <div className="pointer-events-none absolute inset-0">
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={`heart-${i}`}
            className="absolute text-xl opacity-70 animate-heart-fall"
            style={{
              left: `${15 + i * 18}%`,
              animationDelay: `${i * 1.5}s`,
            }}
          >
            ❤️
          </span>
        ))}
      </div>

      {/* Main content */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6 sm:py-12">
        {answered ? (
          <div className="animate-success-pop flex flex-col items-center gap-6 text-center">
            <h2 className="text-2xl font-bold text-rose-700 sm:text-3xl md:text-4xl">
              Yes! Thank you! 💕
            </h2>
            {!gifError ? (
              <img
                src={gifSrc}
                alt="Penguins on scooter with heart balloons"
                className="max-h-[260px] w-auto rounded-lg shadow-xl sm:max-h-[320px] md:max-h-[400px]"
                width={400}
                height={300}
                onError={() => setGifError(true)}
              />
            ) : (
              <div className="flex max-h-[260px] min-h-[220px] w-full max-w-md flex-col items-center justify-center rounded-lg bg-rose-100/80 px-6 py-10 shadow-xl sm:max-h-[320px] sm:px-8 sm:py-12 md:max-h-[400px]">
                <span className="text-6xl sm:text-7xl md:text-8xl">💐</span>
                <span className="mt-4 text-5xl sm:text-6xl md:text-7xl">🌹</span>
                <p className="mt-4 text-lg font-medium text-rose-800">
                  For you, Duggi! 💕
                </p>
              </div>
            )}
            {pickupLine && (
              <div className="animate-hang-sway flex flex-col items-center">
                {/* Love balloons – round + heart */}
                <div className="mb-1 flex items-end justify-center gap-3">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="animate-balloon-bob flex flex-col items-center"
                      style={{ animationDelay: `${i * 0.2}s` }}
                    >
                      <div
                        className="h-8 w-8 rounded-full shadow-md"
                        style={{
                          background:
                            i % 3 === 0
                              ? "radial-gradient(circle at 30% 30%, #fda4af, #e11d48)"
                              : i % 3 === 1
                                ? "radial-gradient(circle at 30% 30%, #fbcfe8, #ec4899)"
                                : "radial-gradient(circle at 30% 30%, #fecdd3, #f43f5e)",
                          boxShadow: "inset -3px -3px 6px rgba(0,0,0,0.15)",
                        }}
                      />
                      <div
                        className="mt-0.5 w-px bg-gradient-to-b from-rose-400 to-rose-600"
                        style={{ height: 12 }}
                      />
                    </div>
                  ))}
                  <div
                    className="animate-balloon-bob flex flex-col items-center"
                    style={{ animationDelay: "0.3s" }}
                  >
                    <span className="text-2xl drop-shadow-sm" aria-hidden>
                      ❤️
                    </span>
                    <div
                      className="mt-0.5 w-px bg-gradient-to-b from-rose-400 to-rose-600"
                      style={{ height: 12 }}
                    />
                  </div>
                </div>
                {/* Strings meeting at center */}
                <div
                  className="h-4 w-px bg-gradient-to-b from-rose-300 to-rose-400"
                  style={{ marginTop: -2 }}
                />
                {/* Highlighted pickup line card */}
                <div className="mt-2 rounded-xl border-2 border-rose-200 bg-gradient-to-b from-rose-50 to-white px-6 py-4 shadow-lg ring-2 ring-rose-100">
                  <p className="max-w-lg text-center text-lg font-medium italic leading-relaxed text-rose-800 md:text-xl">
                    &ldquo;{pickupLine}&rdquo;
                  </p>
                </div>
              </div>
            )}
            <p className="text-base text-rose-800 sm:text-lg">
              You made my day! Happy Valentine&apos;s Day! 🌹
            </p>
          </div>
        ) : (
          <>
            <h1 className="mb-8 max-w-xl text-center text-2xl font-bold leading-snug text-rose-800 drop-shadow-sm sm:mb-10 sm:text-3xl md:text-4xl md:leading-tight">
              Duggi, you&apos;re the one who makes my world brighter 💕
              <br />
              <span className="mt-2 block text-rose-600">
                Will you be my valentine? 🌹❤️
              </span>
            </h1>
            <div className="flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4">
              <button
                type="button"
                onClick={() => {
                  setPickupLine(getRandomPickupLine());
                  setAnswered(true);
                }}
                className="cursor-pointer min-h-[48px] rounded-full bg-rose-500 px-10 py-4 text-lg font-bold text-white shadow-lg transition hover:scale-105 hover:bg-rose-600 hover:shadow-xl active:scale-100 sm:px-12 sm:text-xl md:px-14 md:py-5 md:text-2xl"
              >
                Yes
              </button>
              <div ref={noAnchorRef} className="relative">
                {!noPosition ? (
                  <button
                    type="button"
                    onMouseEnter={moveNoButton}
                    onClick={moveNoButton}
                    className="min-h-[32px] rounded-full border border-rose-300 bg-white/95 px-4 py-1.5 text-sm font-semibold text-rose-700 shadow-lg transition hover:bg-rose-50 active:scale-100 sm:px-6 sm:text-base"
                  >
                    No
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-hidden
                    tabIndex={-1}
                    className="min-h-[32px] rounded-full border border-rose-300 bg-white/95 px-4 py-1.5 text-sm font-semibold text-rose-700 opacity-0 pointer-events-none select-none shadow-lg sm:px-6 sm:text-base"
                  >
                    No
                  </button>
                )}
              </div>
            </div>
            {noPosition && (
              <motion.button
                ref={noButtonRef}
                type="button"
                className="no-runaway-btn fixed z-20 min-h-[32px] rounded-full border border-rose-300 bg-white/90 px-4 py-1.5 text-sm font-semibold text-rose-700 shadow hover:bg-rose-100 sm:px-6 sm:text-base"
                style={{
                  transform: "translate(-50%, -50%)",
                }}
                animate={{
                  left: noPosition.x,
                  top: noPosition.y,
                }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : {
                        type: "tween",
                        duration: 1,
                        ease: "easeInOut",
                      }
                }
                onMouseEnter={moveNoButton}
                onClick={moveNoButton}
              >
                No
              </motion.button>
            )}
          </>
        )}
      </div>
      {/* Footer credit – bottom of page */}
      <footer className="relative z-10 py-4 text-center">
        <p className="text-sm text-rose-600/90">
          Developed by Bubu with Love ❤️
        </p>
      </footer>
    </div>
  );
}

// Thumbnail grid + click-to-fullscreen lightbox. No external library —
// just a portal-y absolute overlay div with Esc + click-outside-to-close.
"use client";
import * as React from "react";
import { X, ChevronLeft, ChevronRight } from "lucide-react";

export function FeedbackScreenshots({ urls }: { urls: string[] }) {
  const [activeIdx, setActiveIdx] = React.useState<number | null>(null);

  const close = React.useCallback(() => setActiveIdx(null), []);

  const next = React.useCallback(() => {
    setActiveIdx((cur) => {
      if (cur == null) return cur;
      return (cur + 1) % urls.length;
    });
  }, [urls.length]);

  const prev = React.useCallback(() => {
    setActiveIdx((cur) => {
      if (cur == null) return cur;
      return (cur - 1 + urls.length) % urls.length;
    });
  }, [urls.length]);

  React.useEffect(() => {
    if (activeIdx == null) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIdx, close, next, prev]);

  if (urls.length === 0) return null;

  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {urls.map((url, i) => (
          <button
            key={`${url}-${i}`}
            type="button"
            onClick={() => setActiveIdx(i)}
            className="group relative aspect-square overflow-hidden rounded-lg ring-1 ring-admin transition hover:ring-primary-400"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={`Screenshot ${i + 1}`}
              className="size-full object-cover transition-transform group-hover:scale-105"
            />
          </button>
        ))}
      </div>

      {activeIdx != null && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-6"
          onClick={close}
          role="dialog"
          aria-modal="true"
          aria-label="Screenshot viewer"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              close();
            }}
            aria-label="Close"
            className="absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-white/10 text-white outline-none ring-1 ring-white/20 transition hover:bg-white/20"
          >
            <X className="size-5" />
          </button>

          {urls.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  prev();
                }}
                aria-label="Previous"
                className="absolute left-4 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white outline-none ring-1 ring-white/20 transition hover:bg-white/20"
              >
                <ChevronLeft className="size-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  next();
                }}
                aria-label="Next"
                className="absolute right-4 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white outline-none ring-1 ring-white/20 transition hover:bg-white/20"
              >
                <ChevronRight className="size-5" />
              </button>
              <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white ring-1 ring-white/20">
                {activeIdx + 1} / {urls.length}
              </span>
            </>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={urls[activeIdx]}
            alt=""
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain shadow-2xl"
          />
        </div>
      )}
    </>
  );
}

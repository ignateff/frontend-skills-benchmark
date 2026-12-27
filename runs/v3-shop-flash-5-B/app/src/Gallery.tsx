import { useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, TouchEvent as ReactTouchEvent } from "react";

export function assetUrl(path: string) {
  return `${import.meta.env.BASE_URL}${path}`;
}

type PointerDrag = {
  pointerId: number;
  startX: number;
  startY: number;
  dx: number;
  axis: "x" | "y" | null;
};

type TouchDrag = {
  id: number;
  startX: number;
  startY: number;
  dx: number;
  axis: "x" | "y" | null;
};

type ProductGalleryProps = {
  name: string;
  images: string[];
};

export function ProductGallery({ name, images }: ProductGalleryProps) {
  const count = images.length;
  const [index, setIndex] = useState(0);
  const [dragX, setDragX] = useState(0);
  const viewportRef = useRef<HTMLDivElement>(null);
  const pointerDrag = useRef<PointerDrag | null>(null);
  const touchDrag = useRef<TouchDrag | null>(null);
  const pointerSeen = useRef(false);

  if (count === 0) return null;

  const step = (delta: number) => {
    setIndex((current) => (current + delta + count) % count);
  };

  const threshold = () => {
    const width = viewportRef.current?.clientWidth ?? 320;
    return Math.max(36, width * 0.14);
  };

  const finishPointer = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = pointerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    pointerDrag.current = null;
    pointerSeen.current = false;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {}

    const shouldStep = !cancelled && drag.axis === "x" && Math.abs(drag.dx) > threshold();
    const direction = drag.dx < 0 ? 1 : -1;
    setDragX(0);
    if (shouldStep) step(direction);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (count < 2 || touchDrag.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    pointerSeen.current = true;
    pointerDrag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      axis: null,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {}
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = pointerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;

    if (!drag.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }

    if (drag.axis === "x") {
      drag.dx = dx;
      setDragX(dx);
    }
  };

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (count < 2 || pointerSeen.current || pointerDrag.current) return;
    const touch = event.changedTouches?.[0] ?? event.touches?.[0];
    if (!touch) return;

    touchDrag.current = {
      id: touch.identifier,
      startX: touch.clientX,
      startY: touch.clientY,
      dx: 0,
      axis: null,
    };
  };

  const handleTouchMove = (event: ReactTouchEvent<HTMLDivElement>) => {
    const drag = touchDrag.current;
    if (!drag) return;

    const touch =
      Array.from(event.changedTouches ?? []).find((item) => item.identifier === drag.id) ??
      Array.from(event.touches ?? []).find((item) => item.identifier === drag.id);
    if (!touch) return;

    const dx = touch.clientX - drag.startX;
    const dy = touch.clientY - drag.startY;

    if (!drag.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }

    if (drag.axis === "x") {
      drag.dx = dx;
      setDragX(dx);
    }
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = touchDrag.current;
    if (!drag) return;

    const changed = Array.from(event.changedTouches ?? []);
    if (changed.length > 0 && !changed.some((item) => item.identifier === drag.id)) return;

    touchDrag.current = null;
    const shouldStep = !cancelled && drag.axis === "x" && Math.abs(drag.dx) > threshold();
    const direction = drag.dx < 0 ? 1 : -1;
    setDragX(0);
    if (shouldStep) step(direction);
  };

  return (
    <section
      className="gallery"
      role="region"
      aria-roledescription="carousel"
      aria-label={`${name} images`}
    >
      <div
        ref={viewportRef}
        className="gallery-viewport"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishPointer(event, false)}
        onPointerCancel={(event) => finishPointer(event, true)}
        onDragStart={(event) => event.preventDefault()}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={(event) => handleTouchEnd(event, false)}
        onTouchCancel={(event) => handleTouchEnd(event, true)}
      >
        <div
          className="gallery-track"
          style={{
            transform: `translate3d(${-index * 100}%, 0, 0) translate3d(${dragX}px, 0, 0)`,
          }}
        >
          {images.map((image, imageIndex) => {
            const isCurrent = imageIndex === index;
            return (
              <figure
                className="gallery-slide"
                key={image}
                role="group"
                aria-roledescription="slide"
                aria-label={`${imageIndex + 1} of ${count}`}
                aria-hidden={isCurrent ? undefined : true}
              >
                <img
                  src={assetUrl(image)}
                  alt={`${name}, image ${imageIndex + 1} of ${count}`}
                  width={400}
                  height={360}
                  draggable={false}
                  data-testid={isCurrent ? "photo" : undefined}
                />
              </figure>
            );
          })}
        </div>
      </div>

      <div className="gallery-controls">
        <button
          type="button"
          className="gallery-button"
          data-testid="prev"
          onClick={() => step(-1)}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
            <path d="M12.25 4.25 6.5 10l5.75 5.75" />
          </svg>
          <span>Previous</span>
        </button>

        <p className="gallery-count" aria-hidden="true">
          {index + 1} <span>/</span> {count}
        </p>

        <button
          type="button"
          className="gallery-button"
          data-testid="next"
          onClick={() => step(1)}
        >
          <span>Next</span>
          <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
            <path d="M7.75 4.25 13.5 10l-5.75 5.75" />
          </svg>
        </button>
      </div>

      <p className="visually-hidden" role="status" aria-live="polite">
        Image {index + 1} of {count}: {name}
      </p>
    </section>
  );
}

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatMoney } from "./format";
import type { Product } from "./products";

type ProductDialogProps = {
  product: Product | null;
  onClose: () => void;
  onAdd: (product: Product) => void;
};

type TouchStartState = { x: number; y: number; index: number };
type DragState = { x: number; left: number; moved: boolean; pointerId: number };

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function ProductDialog({ product, onClose, onAdd }: ProductDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const prevRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const pendingRef = useRef<number | null>(null);
  const pendingTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const touchRef = useRef<TouchStartState | null>(null);
  const touchActiveRef = useRef(false);
  const dragRef = useRef<DragState | null>(null);

  const clearPending = useCallback(() => {
    pendingRef.current = null;
    if (pendingTimerRef.current !== null) {
      window.clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
  }, []);

  const scrollToSlide = useCallback((slideIndex: number, smooth: boolean) => {
    const track = trackRef.current;
    if (!track) return;
    const slide = track.children[slideIndex] as HTMLElement | undefined;
    if (!slide) return;
    track.scrollTo({
      left: slide.offsetLeft,
      behavior: smooth && !prefersReducedMotion() ? "smooth" : "auto",
    });
  }, []);

  const goTo = useCallback(
    (nextIndex: number) => {
      const total = product?.images.length ?? 0;
      if (total === 0) return;
      const clamped = Math.max(0, Math.min(total - 1, nextIndex));
      if (clamped === indexRef.current) return;

      const wasNext = document.activeElement === nextRef.current;
      const wasPrev = document.activeElement === prevRef.current;

      indexRef.current = clamped;
      setIndex(clamped);
      pendingRef.current = clamped;
      scrollToSlide(clamped, true);

      if (pendingTimerRef.current !== null) {
        window.clearTimeout(pendingTimerRef.current);
      }
      pendingTimerRef.current = window.setTimeout(() => {
        pendingRef.current = null;
        pendingTimerRef.current = null;
      }, 800);

      // A disabled button cannot keep focus. Hand it to the opposite control.
      if (clamped === total - 1 && wasNext) {
        window.setTimeout(() => prevRef.current?.focus(), 0);
      } else if (clamped === 0 && wasPrev) {
        window.setTimeout(() => nextRef.current?.focus(), 0);
      }
    },
    [product, scrollToSlide],
  );

  // Open the native modal when a product is selected and reset the gallery.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (product) {
      indexRef.current = 0;
      setIndex(0);
      clearPending();
      touchRef.current = null;
      touchActiveRef.current = false;
      dragRef.current = null;
      if (!dialog.open) dialog.showModal();
      const track = trackRef.current;
      if (track) track.scrollLeft = 0;
    }
  }, [product, clearPending]);

  useEffect(
    () => () => {
      clearPending();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    },
    [clearPending],
  );

  // Keep the active slide in sync with native scrolling (touch, trackpad, keys).
  useEffect(() => {
    const track = trackRef.current;
    if (!track || !product) return;

    const nearestIndex = () => {
      const first = track.children[0] as HTMLElement | undefined;
      const width = first?.offsetWidth || track.clientWidth || 1;
      const near = Math.round(track.scrollLeft / width);
      return Math.max(0, Math.min(track.children.length - 1, near));
    };

    const handleScroll = () => {
      if (touchActiveRef.current || dragRef.current?.moved) return;
      if (pendingRef.current !== null) {
        const slide = track.children[pendingRef.current] as HTMLElement | undefined;
        if (slide && Math.abs(track.scrollLeft - slide.offsetLeft) < 2) {
          clearPending();
        }
        return;
      }
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        const near = nearestIndex();
        if (near !== indexRef.current) {
          indexRef.current = near;
          setIndex(near);
        }
      });
    };

    const handleScrollEnd = () => {
      clearPending();
      if (touchActiveRef.current) return;
      const near = nearestIndex();
      if (near !== indexRef.current) {
        indexRef.current = near;
        setIndex(near);
      }
    };

    track.addEventListener("scroll", handleScroll, { passive: true });
    track.addEventListener("scrollend", handleScrollEnd);
    return () => {
      track.removeEventListener("scroll", handleScroll);
      track.removeEventListener("scrollend", handleScrollEnd);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [product, clearPending]);

  const closeDialog = () => {
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
    onClose();
  };

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    clearPending();
    const touch = event.touches?.[0];
    if (event.touches?.length !== 1 || !touch) {
      touchRef.current = null;
      touchActiveRef.current = false;
      return;
    }
    touchRef.current = { x: touch.clientX, y: touch.clientY, index: indexRef.current };
    touchActiveRef.current = true;
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const start = touchRef.current;
    touchRef.current = null;
    touchActiveRef.current = false;
    if (!start) return;
    const touch = event.changedTouches?.[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(dy)) {
      const total = product?.images.length ?? 0;
      const target = Math.max(0, Math.min(total - 1, start.index + (dx < 0 ? 1 : -1)));
      if (target !== start.index) goTo(target);
    }
  };

  const handleTouchCancel = () => {
    touchRef.current = null;
    touchActiveRef.current = false;
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const track = trackRef.current;
    if (!track) return;
    clearPending();
    dragRef.current = {
      x: event.clientX,
      left: track.scrollLeft,
      moved: false,
      pointerId: event.pointerId,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const track = trackRef.current;
    if (!drag || !track || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    if (!drag.moved) {
      if (Math.abs(dx) < 8) return;
      drag.moved = true;
      track.classList.add("is-dragging");
      try {
        track.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is an enhancement only.
      }
    }
    track.scrollLeft = drag.left - dx;
  };

  const finishPointerDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const track = trackRef.current;
    if (!drag || !track || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    track.classList.remove("is-dragging");
    try {
      if (track.hasPointerCapture(event.pointerId)) {
        track.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore capture cleanup failures.
    }
    if (!drag.moved) return;
    const first = track.children[0] as HTMLElement | undefined;
    const width = first?.offsetWidth || track.clientWidth || 1;
    const near = Math.max(
      0,
      Math.min(track.children.length - 1, Math.round(track.scrollLeft / width)),
    );
    if (near === indexRef.current) {
      scrollToSlide(near, true);
    } else {
      goTo(near);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="product-dialog"
      data-testid="dialog"
      aria-labelledby="product-dialog-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeDialog();
      }}
    >
      {product && (
        <div className="dialog-card">
          <header className="dialog-header">
            <div>
              <p className="eyebrow">{product.category}</p>
              <h1 id="product-dialog-title" className="dialog-title">
                {product.name}
              </h1>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={closeDialog}
              aria-label="Close details"
              autoFocus
            >
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M6 6l12 12M18 6 6 18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </header>

          <div
            className="carousel"
            role="region"
            aria-roledescription="carousel"
            aria-label={`${product.name} photos`}
          >
            <div
              className="carousel-track"
              ref={trackRef}
              tabIndex={0}
              role="group"
              aria-label="Product photos. Swipe or use the arrow keys to browse."
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              onTouchCancel={handleTouchCancel}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishPointerDrag}
              onPointerCancel={finishPointerDrag}
              onWheel={clearPending}
            >
              {product.images.map((src, i) => (
                <div
                  className="carousel-slide"
                  key={src}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`Image ${i + 1} of ${product.images.length}`}
                >
                  <img
                    src={src}
                    alt={`${product.name} — view ${i + 1}`}
                    width={400}
                    height={360}
                    draggable={false}
                    data-testid={i === index ? "photo" : undefined}
                  />
                </div>
              ))}
            </div>

            <button
              ref={prevRef}
              type="button"
              className="carousel-btn carousel-prev"
              data-testid="prev"
              onClick={() => goTo(indexRef.current - 1)}
              disabled={index === 0}
              aria-label="Previous image"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M15 5 8 12l7 7"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              ref={nextRef}
              type="button"
              className="carousel-btn carousel-next"
              data-testid="next"
              onClick={() => goTo(indexRef.current + 1)}
              disabled={index === product.images.length - 1}
              aria-label="Next image"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="m9 5 7 7-7 7"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>

          <div className="carousel-dots" role="group" aria-label="Choose a photo">
            {product.images.map((src, i) => (
              <button
                key={src}
                type="button"
                className="carousel-dot"
                aria-label={`Show image ${i + 1} of ${product.images.length}`}
                aria-current={i === index ? "true" : undefined}
                onClick={() => goTo(i)}
              />
            ))}
          </div>

          <p className="visually-hidden" role="status" aria-live="polite">
            {`Image ${index + 1} of ${product.images.length}: ${product.name}`}
          </p>

          <footer className="dialog-footer">
            <p className="dialog-price-wrap">
              <span className="visually-hidden">Price</span>
              <strong className="price dialog-price">{formatMoney(product.price)}</strong>
              <span className="price-note">USD</span>
            </p>
            <button
              type="button"
              className="btn btn-primary"
              data-testid="add"
              onClick={() => {
                onAdd(product);
                closeDialog();
              }}
            >
              Add to cart
            </button>
          </footer>
        </div>
      )}
    </dialog>
  );
}

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { createRoot } from "react-dom/client";
import productsData from "./products.json";
import "./styles.css";

type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  images: string[];
};

type CartLine = { id: string; qty: number };
type Theme = "system" | "light" | "dark";
type SortOption = "" | "asc" | "desc";
type View = "catalog" | "cart";
type Order = { name: string; email: string; address: string; total: number };
type FieldErrors = { name?: string; email?: string; address?: string };

const PRODUCTS: Product[] = productsData;
const PRODUCT_BY_ID = new Map(PRODUCTS.map((product) => [product.id, product]));
const FILE_ORDER = new Map(PRODUCTS.map((product, index) => [product.id, index]));
const THEME_KEY = "field-supply-theme";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)*\.[A-Za-z]{2,}$/;

const asset = (path: string) => path.replace(/^\/+/, "");
const money = (amount: number) => `$${amount}`;

function getStoredTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

function validateCheckout(values: {
  name: string;
  email: string;
  address: string;
}): FieldErrors {
  const errors: FieldErrors = {};
  const name = values.name.trim();
  const email = values.email.trim();
  const address = values.address.trim();

  if (!name) errors.name = "Enter your name.";
  if (!email) errors.email = "Enter your email address.";
  else if (!EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address, like you@example.com.";
  }
  if (!address) errors.address = "Enter your shipping address.";

  return errors;
}

function CartIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3 4h2l2.2 10.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 1.9-1.4L20.5 8H6.2" />
      <circle cx="9.5" cy="19.5" r="1.2" />
      <circle cx="17" cy="19.5" r="1.2" />
    </svg>
  );
}

function ChevronIcon({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={direction === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="28"
      height="28"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  );
}

function MagnifierIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="26"
      height="26"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="10.5" cy="10.5" r="6.25" />
      <path d="M15.25 15.25L21 21" />
    </svg>
  );
}

function CheckoutForm({
  total,
  onPlaceOrder,
}: {
  total: number;
  onPlaceOrder: (order: Order) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [attempted, setAttempted] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);

  const revalidate = (values: {
    name: string;
    email: string;
    address: string;
  }) => {
    if (!attempted) return;
    const nextErrors = validateCheckout(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length === 0) setAnnouncement("");
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = { name, email, address };
    const nextErrors = validateCheckout(values);
    setAttempted(true);
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      const fields = [
        nextErrors.name ? "name" : "",
        nextErrors.email ? "email" : "",
        nextErrors.address ? "address" : "",
      ]
        .filter(Boolean)
        .join(", ");
      setAnnouncement(`Please check the highlighted fields: ${fields}.`);

      window.requestAnimationFrame(() => {
        if (nextErrors.name) nameRef.current?.focus();
        else if (nextErrors.email) emailRef.current?.focus();
        else if (nextErrors.address) addressRef.current?.focus();
      });
      return;
    }

    setAnnouncement("");
    onPlaceOrder({
      name: values.name.trim(),
      email: values.email.trim(),
      address: values.address.trim(),
      total,
    });
    setName("");
    setEmail("");
    setAddress("");
    setErrors({});
    setAttempted(false);
  };

  const nameDescribedBy = errors.name ? "hint-name name-error" : "hint-name";
  const emailDescribedBy = errors.email
    ? "hint-email email-error"
    : "hint-email";
  const addressDescribedBy = errors.address
    ? "hint-address address-error"
    : "hint-address";

  return (
    <form
      className="checkout"
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="checkout-heading"
    >
      <h2 id="checkout-heading" className="section-title">
        Checkout
      </h2>
      <p className="checkout-note">
        All fields are required. This is a simulated order — no payment is
        collected.
      </p>

      <div className="field">
        <label className="field-label" htmlFor="checkout-name">
          Name <span aria-hidden="true">*</span>
        </label>
        <p id="hint-name" className="hint" data-testid="hint-name">
          Required. The full name for this order.
        </p>
        <input
          ref={nameRef}
          id="checkout-name"
          data-testid="name"
          name="name"
          type="text"
          autoComplete="name"
          maxLength={100}
          value={name}
          onChange={(event) => {
            const value = event.target.value;
            setName(value);
            revalidate({ name: value, email, address });
          }}
          required
          aria-required="true"
          aria-invalid={errors.name ? "true" : "false"}
          aria-describedby={nameDescribedBy}
        />
        {errors.name ? (
          <p id="name-error" className="error-msg">
            <span className="error-icon" aria-hidden="true">
              !
            </span>
            {errors.name}
          </p>
        ) : null}
      </div>

      <div className="field">
        <label className="field-label" htmlFor="checkout-email">
          Email <span aria-hidden="true">*</span>
        </label>
        <p id="hint-email" className="hint" data-testid="hint-email">
          Required. Your receipt goes here, like you@example.com.
        </p>
        <input
          ref={emailRef}
          id="checkout-email"
          data-testid="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={254}
          value={email}
          onChange={(event) => {
            const value = event.target.value;
            setEmail(value);
            revalidate({ name, email: value, address });
          }}
          required
          aria-required="true"
          aria-invalid={errors.email ? "true" : "false"}
          aria-describedby={emailDescribedBy}
        />
        {errors.email ? (
          <p id="email-error" className="error-msg">
            <span className="error-icon" aria-hidden="true">
              !
            </span>
            {errors.email}
          </p>
        ) : null}
      </div>

      <div className="field">
        <label className="field-label" htmlFor="checkout-address">
          Address <span aria-hidden="true">*</span>
        </label>
        <p id="hint-address" className="hint" data-testid="hint-address">
          Required. Street, city, postal code, and country.
        </p>
        <input
          ref={addressRef}
          id="checkout-address"
          data-testid="address"
          name="address"
          type="text"
          autoComplete="street-address"
          maxLength={300}
          value={address}
          onChange={(event) => {
            const value = event.target.value;
            setAddress(value);
            revalidate({ name, email, address: value });
          }}
          required
          aria-required="true"
          aria-invalid={errors.address ? "true" : "false"}
          aria-describedby={addressDescribedBy}
        />
        {errors.address ? (
          <p id="address-error" className="error-msg">
            <span className="error-icon" aria-hidden="true">
              !
            </span>
            {errors.address}
          </p>
        ) : null}
      </div>

      <button type="submit" className="btn btn-primary btn-wide" data-testid="submit">
        Place order
      </button>
      <p className="checkout-foot">
        Whole-dollar prices. No fees or tax.
      </p>
      <p className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </p>
    </form>
  );
}

function App() {
  const [theme, setTheme] = useState<Theme>(getStoredTheme);
  const [view, setView] = useState<View>("catalog");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState<SortOption>("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [order, setOrder] = useState<Order | null>(null);

  const [detail, setDetail] = useState<Product | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0);
  const photoIndexRef = useRef(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    pointerId: number;
  } | null>(null);
  const pressedOutsideRef = useRef(false);
  const successHeadingRef = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute("content", theme === "system" ? "light dark" : theme);
    try {
      if (theme === "system") window.localStorage.removeItem(THEME_KEY);
      else window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Storage can be unavailable; the chosen theme still applies on this page.
    }
  }, [theme]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== THEME_KEY) return;
      let stored: string | null = null;
      try {
        stored = window.localStorage.getItem(THEME_KEY);
      } catch {
        return;
      }
      setTheme(stored === "light" || stored === "dark" ? stored : "system");
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  useEffect(() => {
    if (!order) return;
    window.scrollTo(0, 0);
    successHeadingRef.current?.focus({ preventScroll: true });
  }, [order]);

  const normalizedSearch = search.trim().toLowerCase();
  const parsedMax = maxPrice.trim() === "" ? null : Number(maxPrice);
  const maxFilter =
    parsedMax !== null && Number.isFinite(parsedMax) ? parsedMax : null;

  const visibleProducts = useMemo(() => {
    const matched = PRODUCTS.filter((product) => {
      if (
        normalizedSearch &&
        !product.name.toLowerCase().includes(normalizedSearch)
      ) {
        return false;
      }
      if (category && product.category !== category) return false;
      if (maxFilter !== null && product.price > maxFilter) return false;
      return true;
    });

    if (sort === "asc" || sort === "desc") {
      matched.sort((a, b) => {
        const priceDifference =
          sort === "asc" ? a.price - b.price : b.price - a.price;
        if (priceDifference !== 0) return priceDifference;
        return (FILE_ORDER.get(a.id) ?? 0) - (FILE_ORDER.get(b.id) ?? 0);
      });
    }

    return matched;
  }, [normalizedSearch, category, maxFilter, sort]);

  const cartCount = cart.reduce((sum, line) => sum + line.qty, 0);
  const cartTotal = cart.reduce((sum, line) => {
    const product = PRODUCT_BY_ID.get(line.id);
    return sum + (product ? product.price * line.qty : 0);
  }, 0);
  const filtersActive =
    normalizedSearch !== "" ||
    category !== "" ||
    maxFilter !== null ||
    sort !== "";

  const resetCatalog = () => {
    setSearch("");
    setCategory("");
    setMaxPrice("");
    setSort("");
  };

  const goToCatalog = () => {
    setOrder(null);
    setView("catalog");
  };

  const openCart = () => {
    setOrder(null);
    setView("cart");
  };

  const addToCart = (id: string) => {
    setCart((previous) => {
      const existing = previous.find((line) => line.id === id);
      if (existing) {
        return previous.map((line) =>
          line.id === id ? { ...line, qty: line.qty + 1 } : line,
        );
      }
      return [...previous, { id, qty: 1 }];
    });
  };

  const increaseQuantity = (id: string) => {
    setCart((previous) =>
      previous.map((line) =>
        line.id === id ? { ...line, qty: line.qty + 1 } : line,
      ),
    );
  };

  const decreaseQuantity = (id: string) => {
    setCart((previous) =>
      previous.flatMap((line) => {
        if (line.id !== id) return [line];
        return line.qty > 1 ? [{ ...line, qty: line.qty - 1 }] : [];
      }),
    );
  };

  const removeLine = (id: string) => {
    setCart((previous) => previous.filter((line) => line.id !== id));
  };

  const handlePlaceOrder = (placedOrder: Order) => {
    setOrder(placedOrder);
    setCart([]);
    setView("cart");
  };

  const openDetails = (product: Product, invoker?: HTMLElement | null) => {
    invoker?.focus();
    photoIndexRef.current = 0;
    setPhotoIndex(0);
    setDetail(product);
  };

  const closeDetails = () => {
    dialogRef.current?.close();
    setDetail(null);
  };

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!detail || !dialog) return;
    if (!dialog.open) {
      dialog.showModal();
      const track = trackRef.current;
      if (track) track.scrollLeft = photoIndexRef.current * track.clientWidth;
      closeButtonRef.current?.focus();
    }
  }, [detail]);

  const applyPhotoIndex = (next: number) => {
    photoIndexRef.current = next;
    setPhotoIndex(next);
    const track = trackRef.current;
    if (track) track.scrollLeft = next * track.clientWidth;
  };

  const stepPhoto = (delta: number) => {
    const count = detail?.images.length ?? 0;
    if (count < 2) return;
    const next = (photoIndexRef.current + delta + count) % count;
    applyPhotoIndex(next);
  };

  const handleGalleryScroll = () => {
    const track = trackRef.current;
    const count = detail?.images.length ?? 0;
    if (!track || count === 0) return;
    const width = track.clientWidth;
    if (!width) return;
    const nearest = Math.max(
      0,
      Math.min(count - 1, Math.round(track.scrollLeft / width)),
    );
    if (nearest !== photoIndexRef.current) {
      photoIndexRef.current = nearest;
      setPhotoIndex(nearest);
    }
  };

  const handleGalleryTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0] ?? event.changedTouches[0];
    touchStartRef.current = touch
      ? { x: touch.clientX, y: touch.clientY }
      : null;
  };

  const handleGalleryTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches[0] ?? event.touches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      stepPhoto(dx < 0 ? 1 : -1);
    }
  };

  const handleGalleryPointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    dragStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is optional for the drag gesture.
    }
  };

  const endGalleryPointerDrag = (
    event: ReactPointerEvent<HTMLDivElement>,
    cancelled: boolean,
  ) => {
    const start = dragStartRef.current;
    dragStartRef.current = null;
    if (!start || event.pointerType !== "mouse") return;
    try {
      if (event.currentTarget.hasPointerCapture(start.pointerId)) {
        event.currentTarget.releasePointerCapture(start.pointerId);
      }
    } catch {
      // Ignore release failures from synthetic or interrupted pointers.
    }
    if (cancelled) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      stepPhoto(dx < 0 ? 1 : -1);
    }
  };

  const handleAddFromDialog = () => {
    if (!detail) return;
    addToCart(detail.id);
    dialogRef.current?.close();
    setDetail(null);
  };

  const supportsClosedBy = () => "closedBy" in HTMLDialogElement.prototype;

  const pointerIsOutsideDialog = (
    event: ReactPointerEvent<HTMLDialogElement>,
  ) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };

  const handleDialogPointerDown = (
    event: ReactPointerEvent<HTMLDialogElement>,
  ) => {
    if (supportsClosedBy()) return;
    pressedOutsideRef.current =
      event.target === event.currentTarget && pointerIsOutsideDialog(event);
  };

  const handleDialogPointerUp = (
    event: ReactPointerEvent<HTMLDialogElement>,
  ) => {
    if (supportsClosedBy()) return;
    if (
      pressedOutsideRef.current &&
      event.target === event.currentTarget &&
      pointerIsOutsideDialog(event)
    ) {
      dialogRef.current?.close();
    }
    pressedOutsideRef.current = false;
  };

  return (
    <div className="app">
      <header className="site-header">
        <div className="header-inner">
          <button
            type="button"
            className="brand"
            onClick={goToCatalog}
            aria-label="Field Supply"
          >
            <span className="brand-mark" aria-hidden="true" />
            <span className="brand-name">Field Supply</span>
          </button>

          <div className="header-controls">
            <div className="theme-control">
              <label className="field-label" htmlFor="theme">
                Theme
              </label>
              <select
                id="theme"
                data-testid="theme"
                name="theme"
                value={theme}
                onChange={(event) => setTheme(event.target.value as Theme)}
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-cart"
              data-testid="cart"
              onClick={openCart}
              aria-label={`Cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}`}
            >
              <CartIcon />
              <span>Cart</span>
              <span className="cart-count" aria-hidden="true">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {view === "catalog" ? (
        <main className="page">
          <div className="catalog-intro">
            <p className="eyebrow">Trail-tested, table-ready</p>
            <h1 className="page-title">Gear for the long way round</h1>
            <p className="lede">
              Mugs, bottles, and packs built for slow mornings, long trails,
              and everything in between.
            </p>
          </div>

          <search className="filters" aria-label="Product filters">
            <div className="filter-field filter-search">
              <label className="field-label" htmlFor="search">
                Search
              </label>
              <input
                id="search"
                data-testid="search"
                name="search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="search"
              />
            </div>

            <div className="filter-field filter-category">
              <label className="field-label" htmlFor="category">
                Category
              </label>
              <select
                id="category"
                data-testid="category"
                name="category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                <option value="">All</option>
                <option value="Mug">Mug</option>
                <option value="Bottle">Bottle</option>
                <option value="Pack">Pack</option>
              </select>
            </div>

            <div className="filter-field filter-max">
              <label className="field-label" htmlFor="max">
                Max USD
              </label>
              <input
                id="max"
                data-testid="max"
                name="max"
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                value={maxPrice}
                onChange={(event) => setMaxPrice(event.target.value)}
                placeholder="Any"
              />
            </div>

            <div className="filter-field filter-sort">
              <label className="field-label" htmlFor="sort">
                Sort
              </label>
              <select
                id="sort"
                data-testid="sort"
                name="sort"
                value={sort}
                onChange={(event) =>
                  setSort(event.target.value as SortOption)
                }
              >
                <option value="">Featured</option>
                <option value="asc">Price: low to high</option>
                <option value="desc">Price: high to low</option>
              </select>
            </div>
          </search>

          <div className="results-bar">
            <p
              className="result-count"
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              {visibleProducts.length} of {PRODUCTS.length} products
            </p>
            {filtersActive ? (
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={resetCatalog}
              >
                Clear filters
              </button>
            ) : null}
          </div>

          {visibleProducts.length === 0 ? (
            <div className="empty-state" data-testid="empty">
              <div className="empty-icon" aria-hidden="true">
                <MagnifierIcon />
              </div>
              <h2>No products found</h2>
              <p>
                Try a different search, another category, or a higher max
                price. Clearing the filters brings back the full catalog.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={resetCatalog}
              >
                Clear all filters
              </button>
            </div>
          ) : (
            <ul className="product-grid">
              {visibleProducts.map((product) => (
                <li key={product.id}>
                  <article
                    className="product-card"
                    data-testid={`card-${product.id}`}
                    aria-labelledby={`name-${product.id}`}
                  >
                    <div className="product-media">
                      <img
                        src={asset(product.images[0])}
                        alt={product.name}
                        width={400}
                        height={360}
                        draggable={false}
                      />
                    </div>
                    <div className="product-body">
                      <p className="product-category">{product.category}</p>
                      <h2 className="product-name" id={`name-${product.id}`}>
                        {product.name}
                      </h2>
                      <div className="product-meta">
                        <span className="price" data-testid="price">
                          {money(product.price)}
                        </span>
                        <button
                          type="button"
                          className="btn btn-primary btn-small"
                          data-testid="details"
                          aria-haspopup="dialog"
                          onClick={(event) =>
                            openDetails(product, event.currentTarget)
                          }
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </main>
      ) : (
        <main className="page cart-page">
          <button
            type="button"
            className="btn btn-ghost btn-small back-link"
            onClick={goToCatalog}
          >
            <span aria-hidden="true">←</span> Back to catalog
          </button>

          <h1 className="page-title">
            {order ? "Order complete" : "Your cart"}
          </h1>

          {order ? (
            <section
              className="confirmation"
              data-testid="success"
              aria-labelledby="confirmation-title"
            >
              <div className="confirm-mark" aria-hidden="true">
                <CheckIcon />
              </div>
              <p className="eyebrow">Thanks for your order</p>
              <h2
                id="confirmation-title"
                className="confirmation-title"
                ref={successHeadingRef}
                tabIndex={-1}
              >
                Order confirmed
              </h2>
              <p className="confirmation-copy">
                We&apos;ve got it, {order.name}. A receipt will be sent to{" "}
                {order.email}.
              </p>
              <dl className="confirm-details">
                <div>
                  <dt>Total</dt>
                  <dd>{money(order.total)}</dd>
                </div>
                <div>
                  <dt>Ship to</dt>
                  <dd>{order.address}</dd>
                </div>
              </dl>
              <button
                type="button"
                className="btn btn-primary"
                onClick={goToCatalog}
              >
                Continue shopping
              </button>
            </section>
          ) : cart.length === 0 ? (
            <div className="empty-state" data-testid="cart-empty">
              <div className="empty-icon" aria-hidden="true">
                <CartIcon />
              </div>
              <h2>Your cart is empty</h2>
              <p>
                Add a mug, bottle, or pack from the catalog and it will show up
                here.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={goToCatalog}
              >
                Browse products
              </button>
            </div>
          ) : (
            <div className="cart-layout">
              <section
                className="cart-items-panel"
                aria-labelledby="cart-items-heading"
              >
                <h2 id="cart-items-heading" className="section-title">
                  Items
                </h2>
                <ul className="cart-lines">
                  {cart.map((line) => {
                    const product = PRODUCT_BY_ID.get(line.id);
                    if (!product) return null;
                    return (
                      <li
                        key={line.id}
                        className="cart-line"
                        data-testid={`line-${line.id}`}
                      >
                        <img
                          className="cart-thumb"
                          src={asset(product.images[0])}
                          alt=""
                          width={64}
                          height={58}
                          draggable={false}
                        />
                        <div className="cart-line-info">
                          <h3 className="cart-line-name">{product.name}</h3>
                          <p className="cart-line-unit">
                            {money(product.price)} each
                          </p>
                        </div>
                        <div
                          className="qty-box"
                          role="group"
                          aria-label={`Quantity for ${product.name}`}
                        >
                          <button
                            type="button"
                            className="qty-btn"
                            data-testid="minus"
                            onClick={() => decreaseQuantity(product.id)}
                            aria-label={`Decrease quantity of ${product.name}${
                              line.qty === 1
                                ? ", removing it from the cart"
                                : ""
                            }`}
                          >
                            <span aria-hidden="true">−</span>
                          </button>
                          <span
                            className="qty-value"
                            data-testid="qty"
                            aria-live="polite"
                            aria-atomic="true"
                          >
                            {line.qty}
                          </span>
                          <button
                            type="button"
                            className="qty-btn"
                            data-testid="plus"
                            onClick={() => increaseQuantity(product.id)}
                            aria-label={`Increase quantity of ${product.name}`}
                          >
                            <span aria-hidden="true">+</span>
                          </button>
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-small remove-btn"
                          data-testid="remove"
                          aria-label={`Remove ${product.name} from cart`}
                          onClick={() => removeLine(product.id)}
                        >
                          Remove
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <div className="cart-side">
                <aside
                  className="cart-summary"
                  aria-labelledby="summary-heading"
                >
                  <h2 id="summary-heading" className="section-title">
                    Summary
                  </h2>
                  <div className="total-row">
                    <span>Total</span>
                    <strong className="total-amount" data-testid="total">
                      {money(cartTotal)}
                    </strong>
                  </div>
                  <p className="summary-note">
                    Whole-dollar prices. No fees or tax.
                  </p>
                </aside>

                <CheckoutForm total={cartTotal} onPlaceOrder={handlePlaceOrder} />
              </div>
            </div>
          )}
        </main>
      )}

      <dialog
        ref={dialogRef}
        className="details-dialog"
        data-testid="dialog"
        aria-labelledby={detail ? "details-title" : undefined}
        {...({ closedby: "any" } as any)}
        onClose={() => setDetail(null)}
        onPointerDown={handleDialogPointerDown}
        onPointerUp={handleDialogPointerUp}
      >
        {detail ? (
          <div className="dialog-panel">
            <div className="dialog-head">
              <div className="dialog-heading">
                <p className="eyebrow">{detail.category}</p>
                <h1 id="details-title" className="dialog-title">
                  {detail.name}
                </h1>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                className="close-btn"
                onClick={closeDetails}
                aria-label="Close details"
              >
                <CloseIcon />
              </button>
            </div>

            <div
              className="gallery"
              role="region"
              aria-roledescription="carousel"
              aria-label={`${detail.name} photos`}
            >
              <button
                type="button"
                className="gallery-btn prev"
                data-testid="prev"
                aria-label="Previous photo"
                onClick={() => stepPhoto(-1)}
              >
                <ChevronIcon direction="left" />
              </button>
              <button
                type="button"
                className="gallery-btn next"
                data-testid="next"
                aria-label="Next photo"
                onClick={() => stepPhoto(1)}
              >
                <ChevronIcon direction="right" />
              </button>

              <div
                ref={trackRef}
                className="gallery-track"
                role="group"
                aria-label={`${detail.name} photo slides`}
                tabIndex={0}
                onScroll={handleGalleryScroll}
                onTouchStart={handleGalleryTouchStart}
                onTouchEnd={handleGalleryTouchEnd}
                onTouchCancel={() => {
                  touchStartRef.current = null;
                }}
                onPointerDown={handleGalleryPointerDown}
                onPointerUp={(event) => endGalleryPointerDrag(event, false)}
                onPointerCancel={(event) => endGalleryPointerDrag(event, true)}
                onDragStart={(event) => event.preventDefault()}
              >
                {detail.images.map((image, index) => (
                  <div
                    key={image}
                    className="gallery-slide"
                    role="group"
                    aria-roledescription="slide"
                    aria-label={`${index + 1} of ${detail.images.length}`}
                  >
                    <img
                      src={asset(image)}
                      alt={`${detail.name} — photo ${index + 1} of ${detail.images.length}`}
                      width={400}
                      height={360}
                      draggable={false}
                      data-testid={index === photoIndex ? "photo" : undefined}
                    />
                  </div>
                ))}
              </div>

              <div className="gallery-dots" aria-hidden="true">
                {detail.images.map((image, index) => (
                  <span
                    key={image}
                    className={
                      index === photoIndex
                        ? "gallery-dot is-active"
                        : "gallery-dot"
                    }
                  />
                ))}
              </div>
            </div>

            <p className="visually-hidden" role="status" aria-live="polite">
              {detail.images.length > 1
                ? `Photo ${photoIndex + 1} of ${detail.images.length}`
                : ""}
            </p>

            <div className="dialog-info">
              <p className="dialog-price">{money(detail.price)}</p>
              <p className="dialog-desc">
                A sturdy {detail.category.toLowerCase()} from the Field Supply
                collection. Whole-dollar price, no fees or tax.
              </p>
            </div>

            <div className="dialog-actions">
              <button
                type="button"
                className="btn btn-primary add-btn"
                data-testid="add"
                onClick={handleAddFromDialog}
              >
                Add to cart
              </button>
            </div>
          </div>
        ) : null}
      </dialog>

      <footer className="site-footer">
        <p>Field Supply · Sturdy goods for the trail and the table.</p>
      </footer>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);

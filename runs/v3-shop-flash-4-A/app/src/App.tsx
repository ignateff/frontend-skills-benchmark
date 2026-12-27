import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type TouchEvent as ReactTouchEvent,
} from "react";
import productsRaw from "./products.json?raw";
import "./styles.css";

interface Product {
  id: string;
  name: string;
  category: "Mug" | "Bottle" | "Pack";
  price: number;
  images: string[];
}

interface CartItem {
  id: string;
  qty: number;
}

interface OrderConfirmation {
  name: string;
  email: string;
  count: number;
  total: number;
}

interface FieldErrors {
  name?: string;
  email?: string;
  address?: string;
}

type ThemePreference = "system" | "light" | "dark";
type SortOrder = "" | "asc" | "desc";
type View = "catalog" | "cart";

const THEME_KEY = "field-supply-theme";
const products = JSON.parse(productsRaw) as Product[];
const productById = new Map(products.map((product) => [product.id, product]));

const formatPrice = (value: number) =>
  `$${Number.isInteger(value) ? value : value.toFixed(2)}`;

const assetUrl = (path: string) =>
  `${import.meta.env.BASE_URL}${path.replace(/^\/+/, "")}`;

function readThemePreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") {
      return stored;
    }
  } catch {
    // Storage can be unavailable; fall back to the system theme.
  }
  return "system";
}

function isValidEmail(value: string) {
  const pattern =
    /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
  if (!pattern.test(value)) return false;
  const local = value.slice(0, value.lastIndexOf("@"));
  return (
    local.length > 0 &&
    !local.startsWith(".") &&
    !local.endsWith(".") &&
    !local.includes("..")
  );
}

function validateField(field: keyof FieldErrors, rawValue: string) {
  const value = rawValue.trim();
  if (field === "name") return value ? undefined : "Name is required.";
  if (field === "address") return value ? undefined : "Address is required.";
  if (!value) return "Email is required.";
  return isValidEmail(value)
    ? undefined
    : "Enter a valid email address, such as name@example.com.";
}

interface ProductDialogProps {
  product: Product;
  onClose: () => void;
  onAdd: () => void;
  returnFocusRef: RefObject<HTMLElement | null>;
}

function ProductDialog({
  product,
  onClose,
  onAdd,
  returnFocusRef,
}: ProductDialogProps) {
  const [photoIndex, setPhotoIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const gestureRef = useRef<"pointer" | "touch" | null>(null);
  const imageCount = product.images.length;

  const showNext = useCallback(
    () => setPhotoIndex((index) => (index + 1) % imageCount),
    [imageCount],
  );
  const showPrev = useCallback(
    () => setPhotoIndex((index) => (index - 1 + imageCount) % imageCount),
    [imageCount],
  );

  useEffect(() => {
    const dialogNode = dialogRef.current;
    const previouslyFocused = returnFocusRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const getFocusable = () => {
      if (!dialogNode) return [] as HTMLElement[];
      return Array.from(
        dialogNode.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.tabIndex !== -1);
    };

    (closeRef.current ?? dialogNode)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        showPrev();
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        showNext();
        return;
      }
      if (event.key === "Tab") {
        const focusable = getFocusable();
        if (focusable.length === 0) {
          event.preventDefault();
          dialogNode?.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (event.shiftKey) {
          if (active === first || !dialogNode?.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !dialogNode?.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [onClose, returnFocusRef, showNext, showPrev]);

  const handleSwipeEnd = (start: { x: number; y: number }, endX: number, endY: number) => {
    const deltaX = endX - start.x;
    const deltaY = endY - start.y;
    if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY)) {
      if (deltaX < 0) showNext();
      else showPrev();
    }
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (gestureRef.current === "touch") return;
    gestureRef.current = "pointer";
    swipeRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (gestureRef.current !== "pointer") return;
    const start = swipeRef.current;
    gestureRef.current = null;
    swipeRef.current = null;
    if (start) handleSwipeEnd(start, event.clientX, event.clientY);
  };

  const handlePointerCancel = () => {
    if (gestureRef.current === "pointer") {
      gestureRef.current = null;
      swipeRef.current = null;
    }
  };

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (gestureRef.current === "pointer") return;
    const touch = event.touches[0] ?? event.changedTouches[0];
    if (!touch) return;
    gestureRef.current = "touch";
    swipeRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (gestureRef.current !== "touch") return;
    const start = swipeRef.current;
    gestureRef.current = null;
    swipeRef.current = null;
    const touch = event.changedTouches[0] ?? event.touches[0];
    if (start && touch) handleSwipeEnd(start, touch.clientX, touch.clientY);
  };

  const handleTouchCancel = () => {
    if (gestureRef.current === "touch") {
      gestureRef.current = null;
      swipeRef.current = null;
    }
  };

  const titleId = `dialog-title-${product.id}`;
  const currentImage = product.images[photoIndex] ?? product.images[0];

  return (
    <div
      className="dialog-backdrop"
      data-testid="dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      ref={dialogRef}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="dialog-panel">
        <button
          type="button"
          className="dialog-close"
          ref={closeRef}
          onClick={onClose}
          aria-label="Close product details"
        >
          <span aria-hidden="true">×</span>
        </button>

        <div className="dialog-gallery">
          <div
            className="gallery-stage"
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchCancel}
          >
            <img
              data-testid="photo"
              src={assetUrl(currentImage)}
              alt={`${product.name} image ${photoIndex + 1} of ${imageCount}`}
              draggable={false}
            />
          </div>
          <div className="gallery-controls">
            <button
              type="button"
              data-testid="prev"
              className="gallery-button"
              onClick={showPrev}
            >
              Previous
            </button>
            <span className="gallery-count" aria-live="polite">
              {photoIndex + 1} / {imageCount}
            </span>
            <button
              type="button"
              data-testid="next"
              className="gallery-button"
              onClick={showNext}
            >
              Next
            </button>
          </div>
        </div>

        <div className="dialog-info">
          <p className="eyebrow">{product.category}</p>
          <h2 id={titleId}>{product.name}</h2>
          <p className="dialog-price">{formatPrice(product.price)}</p>
          <p className="dialog-desc">
            Durable everyday gear from the Field Supply collection. Swipe or use
            the buttons to browse all {imageCount} views.
          </p>
          <button
            type="button"
            className="primary dialog-add"
            data-testid="add"
            onClick={onAdd}
          >
            Add to cart
          </button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState<SortOrder>("");
  const [themePreference, setThemePreference] =
    useState<ThemePreference>(readThemePreference);
  const [systemDark, setSystemDark] = useState(() =>
    window.matchMedia("(prefers-color-scheme: dark)").matches,
  );

  const [cart, setCart] = useState<CartItem[]>([]);
  const [view, setView] = useState<View>("catalog");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const triggerRef = useRef<HTMLElement | null>(null);

  const [form, setForm] = useState({ name: "", email: "", address: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (event: MediaQueryListEvent) =>
      setSystemDark(event.matches);
    setSystemDark(mediaQuery.matches);
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_KEY) {
        const value = event.newValue;
        setThemePreference(
          value === "light" || value === "dark" || value === "system"
            ? value
            : "system",
        );
      } else if (event.key === null) {
        setThemePreference("system");
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const resolvedTheme =
    themePreference === "system"
      ? systemDark
        ? "dark"
        : "light"
      : themePreference;

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [view]);

  const handleThemeChange = (value: string) => {
    const next: ThemePreference =
      value === "light" || value === "dark" || value === "system"
        ? value
        : "system";
    setThemePreference(next);
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      // Ignore storage failures; the theme still applies for this session.
    }
  };

  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const parsedMax = maxPrice.trim() === "" ? null : Number(maxPrice);
    const list = products.filter((product) => {
      if (
        normalizedQuery &&
        !product.name.toLowerCase().includes(normalizedQuery)
      ) {
        return false;
      }
      if (category && product.category !== category) return false;
      if (
        parsedMax !== null &&
        !Number.isNaN(parsedMax) &&
        product.price > parsedMax
      ) {
        return false;
      }
      return true;
    });
    if (sort === "asc") return [...list].sort((a, b) => a.price - b.price);
    if (sort === "desc") return [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [query, category, maxPrice, sort]);

  const selectedProduct = selectedId
    ? (productById.get(selectedId) ?? null)
    : null;

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const cartTotal = cart.reduce((sum, item) => {
    const product = productById.get(item.id);
    return product ? sum + product.price * item.qty : sum;
  }, 0);

  const openDetails = (product: Product, trigger: HTMLButtonElement) => {
    triggerRef.current = trigger;
    setSelectedId(product.id);
  };

  const closeDetails = useCallback(() => {
    const trigger = triggerRef.current;
    setSelectedId(null);
    if (trigger?.isConnected) trigger.focus();
  }, []);

  const addToCart = (productId: string) => {
    setCart((previous) => {
      if (previous.some((item) => item.id === productId)) {
        return previous.map((item) =>
          item.id === productId ? { ...item, qty: item.qty + 1 } : item,
        );
      }
      return [...previous, { id: productId, qty: 1 }];
    });
  };

  const handleAddFromDialog = () => {
    if (!selectedProduct) return;
    addToCart(selectedProduct.id);
    setAnnouncement(`${selectedProduct.name} added to cart.`);
    closeDetails();
  };

  const changeQuantity = (productId: string, delta: number) => {
    setCart((previous) =>
      previous.flatMap((item) => {
        if (item.id !== productId) return [item];
        const nextQty = item.qty + delta;
        return nextQty <= 0 ? [] : [{ ...item, qty: nextQty }];
      }),
    );
  };

  const removeItem = (productId: string) => {
    setCart((previous) => previous.filter((item) => item.id !== productId));
  };

  const clearFilters = () => {
    setQuery("");
    setCategory("");
    setMaxPrice("");
  };

  const openCart = () => {
    setSelectedId(null);
    setView("cart");
  };

  const continueShopping = () => {
    setConfirmation(null);
    setView("catalog");
  };

  const updateFormField = (field: keyof FieldErrors, value: string) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => {
      if (!previous[field]) return previous;
      return { ...previous, [field]: validateField(field, value) };
    });
  };

  const handleCheckoutSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: FieldErrors = {
      name: validateField("name", form.name),
      email: validateField("email", form.email),
      address: validateField("address", form.address),
    };
    setErrors(nextErrors);

    if (nextErrors.name) {
      nameRef.current?.focus();
      return;
    }
    if (nextErrors.email) {
      emailRef.current?.focus();
      return;
    }
    if (nextErrors.address) {
      addressRef.current?.focus();
      return;
    }

    setConfirmation({
      name: form.name.trim(),
      email: form.email.trim(),
      count: cartCount,
      total: cartTotal,
    });
    setCart([]);
    setForm({ name: "", email: "", address: "" });
    setErrors({});
  };

  const cartLines = cart.flatMap((item) => {
    const product = productById.get(item.id);
    return product ? [{ item, product }] : [];
  });

  return (
    <div className="app">
      <header className="site-header">
        <div className="header-inner">
          <h1 className="brand">Field Supply</h1>
          <div className="header-controls">
            <label className="theme-field">
              <span>Theme</span>
              <select
                data-testid="theme"
                value={themePreference}
                onChange={(event) => handleThemeChange(event.target.value)}
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <button
              type="button"
              className="cart-button"
              data-testid="cart"
              onClick={openCart}
            >
              <span>Cart</span>
              <span className="cart-count" aria-hidden="true">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="page">
        {view === "catalog" ? (
          <>
            <section className="catalog-intro">
              <p className="eyebrow">Everyday goods, field tested</p>
              <h2>Browse the supply list</h2>
              <p className="intro-copy">
                Mugs, bottles and packs — filter by name, category or price to
                find exactly what you need.
              </p>
            </section>

            <section className="toolbar" aria-label="Filter and sort products">
              <div className="field field-search">
                <label htmlFor="search">Search</label>
                <input
                  id="search"
                  data-testid="search"
                  type="search"
                  placeholder="Search by name"
                  autoComplete="off"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="category">Category</label>
                <select
                  id="category"
                  data-testid="category"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  <option value="">All</option>
                  <option value="Mug">Mug</option>
                  <option value="Bottle">Bottle</option>
                  <option value="Pack">Pack</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="max">Max USD</label>
                <input
                  id="max"
                  data-testid="max"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  placeholder="Any"
                  value={maxPrice}
                  onChange={(event) => setMaxPrice(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="sort">Sort</label>
                <select
                  id="sort"
                  data-testid="sort"
                  value={sort}
                  onChange={(event) => setSort(event.target.value as SortOrder)}
                >
                  <option value="">File order</option>
                  <option value="asc">Price: low to high</option>
                  <option value="desc">Price: high to low</option>
                </select>
              </div>
            </section>

            <div className="results-bar">
              <p role="status" aria-live="polite">
                {filteredProducts.length}{" "}
                {filteredProducts.length === 1 ? "product" : "products"}
              </p>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="empty" data-testid="empty">
                <div className="empty-mark" aria-hidden="true">
                  ◌
                </div>
                <h3>No products found</h3>
                <p>
                  Nothing matches those filters. Try a different name, category
                  or raise the maximum price.
                </p>
                <button
                  type="button"
                  className="primary"
                  onClick={clearFilters}
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="product-grid">
                {filteredProducts.map((product) => (
                  <article
                    className="card"
                    data-testid={`card-${product.id}`}
                    key={product.id}
                  >
                    <div className="card-media">
                      <img
                        src={assetUrl(product.images[0])}
                        alt={product.name}
                        width={400}
                        height={360}
                        decoding="async"
                      />
                    </div>
                    <div className="card-body">
                      <div>
                        <h3 className="card-name">{product.name}</h3>
                        <p className="card-category">{product.category}</p>
                      </div>
                      <div className="card-foot">
                        <span className="price" data-testid="price">
                          {formatPrice(product.price)}
                        </span>
                        <button
                          type="button"
                          className="details-button"
                          data-testid="details"
                          onClick={(event) =>
                            openDetails(product, event.currentTarget)
                          }
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        ) : (
          <section className="cart-view" aria-labelledby="cart-heading">
            <div className="cart-head">
              <div>
                <p className="eyebrow">Your selection</p>
                <h2 id="cart-heading">Cart</h2>
              </div>
              <button
                type="button"
                className="ghost"
                onClick={continueShopping}
              >
                Continue shopping
              </button>
            </div>

            {confirmation ? (
              <div
                className="success-panel"
                data-testid="success"
                role="status"
              >
                <div className="success-check" aria-hidden="true">
                  ✓
                </div>
                <h3>Order confirmed</h3>
                <p>
                  Thanks, {confirmation.name}. Your simulated order of{" "}
                  {confirmation.count}{" "}
                  {confirmation.count === 1 ? "item" : "items"} totaling{" "}
                  <strong>{formatPrice(confirmation.total)}</strong> has been
                  received.
                </p>
                <p className="success-note">
                  A confirmation would be sent to {confirmation.email}. No
                  payment was taken.
                </p>
                <button
                  type="button"
                  className="primary"
                  onClick={continueShopping}
                >
                  Continue shopping
                </button>
              </div>
            ) : cartLines.length === 0 ? (
              <div className="empty" data-testid="cart-empty">
                <div className="empty-mark" aria-hidden="true">
                  ◌
                </div>
                <h3>Your cart is empty</h3>
                <p>
                  Add something from the catalog and it will show up here,
                  ready for checkout.
                </p>
                <button
                  type="button"
                  className="primary"
                  onClick={continueShopping}
                >
                  Browse products
                </button>
              </div>
            ) : (
              <div className="cart-layout">
                <div className="cart-main">
                  <ul className="cart-lines">
                    {cartLines.map(({ item, product }) => (
                      <li
                        className="cart-line"
                        data-testid={`line-${product.id}`}
                        key={product.id}
                      >
                        <img
                          src={assetUrl(product.images[0])}
                          alt={product.name}
                          width={72}
                          height={65}
                        />
                        <div className="cart-line-info">
                          <h3>{product.name}</h3>
                          <p>
                            {formatPrice(product.price)} each ·{" "}
                            {product.category}
                          </p>
                        </div>
                        <div className="cart-line-actions">
                          <div className="qty-controls">
                            <button
                              type="button"
                              data-testid="minus"
                              aria-label={`Decrease quantity of ${product.name}`}
                              onClick={() => changeQuantity(product.id, -1)}
                            >
                              <span aria-hidden="true">−</span>
                            </button>
                            <span
                              className="qty"
                              data-testid="qty"
                            >
                              {item.qty}
                            </span>
                            <button
                              type="button"
                              data-testid="plus"
                              aria-label={`Increase quantity of ${product.name}`}
                              onClick={() => changeQuantity(product.id, 1)}
                            >
                              <span aria-hidden="true">+</span>
                            </button>
                          </div>
                          <span className="line-total">
                            {formatPrice(product.price * item.qty)}
                          </span>
                          <button
                            type="button"
                            className="remove-button"
                            data-testid="remove"
                            aria-label={`Remove ${product.name} from cart`}
                            onClick={() => removeItem(product.id)}
                          >
                            Remove
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <div className="cart-summary">
                    <span>Total</span>
                    <strong data-testid="total">{formatPrice(cartTotal)}</strong>
                  </div>
                </div>

                <aside className="checkout-panel" aria-labelledby="checkout-heading">
                  <h3 id="checkout-heading">Checkout</h3>
                  <p className="checkout-intro">
                    All fields are required. This is a simulated order — no
                    payment is collected.
                  </p>
                  <form onSubmit={handleCheckoutSubmit} noValidate>
                    <div className="field">
                      <label htmlFor="checkout-name">Name</label>
                      <input
                        id="checkout-name"
                        data-testid="name"
                        ref={nameRef}
                        type="text"
                        autoComplete="name"
                        required
                        value={form.name}
                        onChange={(event) =>
                          updateFormField("name", event.target.value)
                        }
                        aria-invalid={errors.name ? "true" : undefined}
                        aria-describedby={
                          errors.name
                            ? "hint-name error-name"
                            : "hint-name"
                        }
                      />
                      <p
                        id="hint-name"
                        data-testid="hint-name"
                        className="hint"
                      >
                        Required. Enter the full name for this order.
                      </p>
                      {errors.name && (
                        <p id="error-name" className="error" role="alert">
                          {errors.name}
                        </p>
                      )}
                    </div>

                    <div className="field">
                      <label htmlFor="checkout-email">Email</label>
                      <input
                        id="checkout-email"
                        data-testid="email"
                        ref={emailRef}
                        type="email"
                        autoComplete="email"
                        required
                        value={form.email}
                        onChange={(event) =>
                          updateFormField("email", event.target.value)
                        }
                        aria-invalid={errors.email ? "true" : undefined}
                        aria-describedby={
                          errors.email
                            ? "hint-email error-email"
                            : "hint-email"
                        }
                      />
                      <p
                        id="hint-email"
                        data-testid="hint-email"
                        className="hint"
                      >
                        Required. Use a complete address like
                        name@example.com.
                      </p>
                      {errors.email && (
                        <p id="error-email" className="error" role="alert">
                          {errors.email}
                        </p>
                      )}
                    </div>

                    <div className="field">
                      <label htmlFor="checkout-address">Address</label>
                      <input
                        id="checkout-address"
                        data-testid="address"
                        ref={addressRef}
                        type="text"
                        autoComplete="street-address"
                        required
                        value={form.address}
                        onChange={(event) =>
                          updateFormField("address", event.target.value)
                        }
                        aria-invalid={errors.address ? "true" : undefined}
                        aria-describedby={
                          errors.address
                            ? "hint-address error-address"
                            : "hint-address"
                        }
                      />
                      <p
                        id="hint-address"
                        data-testid="hint-address"
                        className="hint"
                      >
                        Required. Street, city, and postal code.
                      </p>
                      {errors.address && (
                        <p id="error-address" className="error" role="alert">
                          {errors.address}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      className="primary submit-button"
                      data-testid="submit"
                    >
                      Place order
                    </button>
                  </form>
                </aside>
              </div>
            )}
          </section>
        )}
      </main>

      {selectedProduct && (
        <ProductDialog
          key={selectedProduct.id}
          product={selectedProduct}
          onClose={closeDetails}
          onAdd={handleAddFromDialog}
          returnFocusRef={triggerRef}
        />
      )}

      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}

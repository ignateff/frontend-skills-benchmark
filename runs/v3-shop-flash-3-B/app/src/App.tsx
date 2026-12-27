import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from "react";
import productsData from "./products.json";

type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  images: string[];
};

type CartLine = {
  id: string;
  qty: number;
};

type ThemePreference = "system" | "light" | "dark";

type CheckoutField = "name" | "email" | "address";
type CheckoutValues = Record<CheckoutField, string>;
type CheckoutErrors = Partial<Record<CheckoutField, string>>;

type PlacedOrder = {
  id: string;
  name: string;
  email: string;
  total: number;
  itemCount: number;
};

const products = productsData as Product[];
const productById = new Map(products.map((product) => [product.id, product]));

const THEME_KEY = "field-supply-theme";
const CHECKOUT_FIELDS: CheckoutField[] = ["name", "email", "address"];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SWIPE_THRESHOLD = 40;

const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path}`;
const formatMoney = (amount: number) => `$${amount.toFixed(2)}`;

function readStoredTheme(): ThemePreference {
  try {
    const value = window.localStorage.getItem(THEME_KEY);
    if (value === "light" || value === "dark") return value;
  } catch {
    // Storage can be unavailable when site data is blocked.
  }
  return "system";
}

function applyTheme(preference: ThemePreference) {
  const content = preference === "system" ? "light dark" : preference;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute("content", content);
  document.documentElement.style.colorScheme = content;
}

function validateCheckoutField(field: CheckoutField, raw: string): string | undefined {
  const value = raw.trim();
  if (!value) {
    if (field === "name") return "Error: Enter your full name.";
    if (field === "email") return "Error: Enter your email address.";
    return "Error: Enter your shipping address.";
  }
  if (field === "email" && !EMAIL_PATTERN.test(value)) {
    return "Error: Enter an email address in the format you@example.com.";
  }
  return undefined;
}

function ProductCard({
  product,
  index,
  onOpenDetails,
}: {
  product: Product;
  index: number;
  onOpenDetails: (id: string, opener: HTMLButtonElement) => void;
}) {
  return (
    <li>
      <article className="card" data-testid={`card-${product.id}`}>
        <div className="card-media">
          <img
            src={assetUrl(product.images[0])}
            alt={product.name}
            width={400}
            height={360}
            loading={index < 12 ? "eager" : "lazy"}
            decoding="async"
          />
        </div>
        <div className="card-body">
          <p className="card-category">{product.category}</p>
          <h3 className="card-name">{product.name}</h3>
          <div className="card-foot">
            <span className="price" data-testid="price">
              {formatMoney(product.price)}
            </span>
            <button
              type="button"
              className="btn btn-details"
              data-testid="details"
              aria-label={`Details for ${product.name}`}
              onClick={(event) => onOpenDetails(product.id, event.currentTarget)}
            >
              Details
            </button>
          </div>
        </div>
      </article>
    </li>
  );
}

export default function App() {
  const [view, setView] = useState<"catalog" | "cart">("catalog");

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [max, setMax] = useState("");
  const [sort, setSort] = useState("");

  const [theme, setTheme] = useState<ThemePreference>(readStoredTheme);
  const [cart, setCart] = useState<CartLine[]>([]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialogRequest, setDialogRequest] = useState(0);
  const [imageIndex, setImageIndex] = useState(0);

  const [checkout, setCheckout] = useState<CheckoutValues>({
    name: "",
    email: "",
    address: "",
  });
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [order, setOrder] = useState<PlacedOrder | null>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const cartButtonRef = useRef<HTMLButtonElement>(null);
  const cartHeadingRef = useRef<HTMLHeadingElement>(null);
  const emptyHeadingRef = useRef<HTMLHeadingElement>(null);
  const successHeadingRef = useRef<HTMLHeadingElement>(null);
  const fieldRefs = useRef<Record<CheckoutField, HTMLInputElement | null>>({
    name: null,
    email: null,
    address: null,
  });

  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastSwipeAtRef = useRef(0);

  const selected = selectedId ? productById.get(selectedId) ?? null : null;
  const hasActiveFilters = Boolean(search || category || max || sort);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const parsedMax = max.trim() === "" ? null : Math.floor(Number(max));
    const maxPrice = parsedMax !== null && Number.isFinite(parsedMax) ? parsedMax : null;

    const matched = products.filter((product) => {
      if (query && !product.name.toLowerCase().includes(query)) return false;
      if (category && product.category !== category) return false;
      if (maxPrice !== null && product.price > maxPrice) return false;
      return true;
    });

    if (sort === "asc") return [...matched].sort((a, b) => a.price - b.price);
    if (sort === "desc") return [...matched].sort((a, b) => b.price - a.price);
    return matched;
  }, [search, category, max, sort]);

  const cartCount = cart.reduce((sum, line) => sum + line.qty, 0);
  const cartTotal = cart.reduce(
    (sum, line) => sum + (productById.get(line.id)?.price ?? 0) * line.qty,
    0,
  );

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== THEME_KEY) return;
      const next: ThemePreference =
        event.newValue === "light" || event.newValue === "dark" ? event.newValue : "system";
      setTheme(next);
      applyTheme(next);
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => {
    if (view === "cart") window.scrollTo(0, 0);
  }, [view, order]);

  useEffect(() => {
    if (view !== "cart") return;
    if (order) {
      successHeadingRef.current?.focus();
    } else {
      cartHeadingRef.current?.focus();
    }
  }, [view, order]);

  useEffect(() => {
    if (view === "cart" && !order && cart.length === 0) {
      emptyHeadingRef.current?.focus();
    }
  }, [cart.length, view, order]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (selectedId && dialog && !dialog.open) {
      dialog.showModal();
    }
  }, [selectedId, dialogRequest]);

  const handleThemeChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const value = event.target.value;
    const next: ThemePreference =
      value === "light" || value === "dark" ? value : "system";
    setTheme(next);
    applyTheme(next);
    try {
      if (next === "system") window.localStorage.removeItem(THEME_KEY);
      else window.localStorage.setItem(THEME_KEY, next);
    } catch {
      // The theme still applies for this visit if storage is blocked.
    }
  };

  const resetFilters = () => {
    setSearch("");
    setCategory("");
    setMax("");
    setSort("");
  };

  const openDetails = useCallback((id: string, opener: HTMLButtonElement) => {
    openerRef.current = opener;
    setImageIndex(0);
    setSelectedId(id);
    setDialogRequest((request) => request + 1);
  }, []);

  const handleDialogClose = useCallback(() => {
    setSelectedId(null);
    setImageIndex(0);
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener && opener.isConnected) {
      opener.focus();
      requestAnimationFrame(() => {
        if (opener.isConnected && !dialogRef.current?.open) opener.focus();
      });
    }
  }, []);

  const closeDialog = () => {
    dialogRef.current?.close();
  };

  const showNextImage = () => {
    if (!selected) return;
    setImageIndex((index) => (index + 1) % selected.images.length);
  };

  const showPrevImage = () => {
    if (!selected) return;
    setImageIndex((index) => (index - 1 + selected.images.length) % selected.images.length);
  };

  const triggerSwipe = (dx: number, dy: number) => {
    if (Math.abs(dx) < SWIPE_THRESHOLD || Math.abs(dx) <= Math.abs(dy)) return;
    const now = Date.now();
    if (now - lastSwipeAtRef.current < 80) return;
    lastSwipeAtRef.current = now;
    if (dx < 0) showNextImage();
    else showPrevImage();
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("button")) return;
    pointerStartRef.current = { x: event.clientX, y: event.clientY };
    if (event.pointerType === "mouse") {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Capturing is an enhancement for drags that end outside the gallery.
      }
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start) return;
    triggerSwipe(event.clientX - start.x, event.clientY - start.y);
  };

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    const touch = event.changedTouches[0] ?? event.touches[0];
    if (touch) touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const touch = event.changedTouches[0] ?? event.touches[0];
    if (!touch) return;
    triggerSwipe(touch.clientX - start.x, touch.clientY - start.y);
  };

  const addSelectedToCart = () => {
    if (!selectedId) return;
    setCart((previous) => {
      const existing = previous.find((line) => line.id === selectedId);
      if (existing) {
        return previous.map((line) =>
          line.id === selectedId ? { ...line, qty: line.qty + 1 } : line,
        );
      }
      return [...previous, { id: selectedId, qty: 1 }];
    });
    dialogRef.current?.close();
  };

  const incrementLine = (id: string) => {
    setCart((previous) =>
      previous.map((line) => (line.id === id ? { ...line, qty: line.qty + 1 } : line)),
    );
  };

  const decrementLine = (id: string) => {
    setCart((previous) =>
      previous.map((line) =>
        line.id === id ? { ...line, qty: Math.max(1, line.qty - 1) } : line,
      ),
    );
  };

  const removeLine = (id: string) => {
    setCart((previous) => previous.filter((line) => line.id !== id));
  };

  const openCart = () => {
    setOrder(null);
    setView("cart");
  };

  const continueShopping = () => {
    setOrder(null);
    setView("catalog");
    window.scrollTo(0, 0);
    cartButtonRef.current?.focus();
  };

  const handleCheckoutChange =
    (field: CheckoutField) => (event: ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value;
      setCheckout((previous) => ({ ...previous, [field]: value }));
      setErrors((previous) => {
        if (!previous[field]) return previous;
        const nextErrors = { ...previous };
        const message = validateCheckoutField(field, value);
        if (message) nextErrors[field] = message;
        else delete nextErrors[field];
        return nextErrors;
      });
    };

  const handleCheckoutSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: CheckoutErrors = {};
    for (const field of CHECKOUT_FIELDS) {
      const message = validateCheckoutField(field, checkout[field]);
      if (message) nextErrors[field] = message;
    }
    setErrors(nextErrors);

    const firstInvalid = CHECKOUT_FIELDS.find((field) => nextErrors[field]);
    if (firstInvalid) {
      fieldRefs.current[firstInvalid]?.focus();
      return;
    }

    setOrder({
      id: `FS-${Date.now().toString().slice(-6)}`,
      name: checkout.name.trim(),
      email: checkout.email.trim(),
      total: cartTotal,
      itemCount: cartCount,
    });
    setCart([]);
    setCheckout({ name: "", email: "", address: "" });
    setErrors({});
  };

  const dialogImage = selected
    ? selected.images[imageIndex % selected.images.length] ?? selected.images[0]
    : "";

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to main content
      </a>

      <header className="site-header">
        <div className="container header-inner">
          <h1 className="brand">Field Supply</h1>
          <div className="header-actions">
            <div className="theme-field">
              <label htmlFor="theme-select">Theme</label>
              <select
                id="theme-select"
                data-testid="theme"
                className="theme-select"
                value={theme}
                onChange={handleThemeChange}
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </div>
            <button
              type="button"
              className="cart-button"
              data-testid="cart"
              ref={cartButtonRef}
              onClick={openCart}
            >
              Cart
              <span className="cart-count" aria-hidden="true">
                {cartCount}
              </span>
              <span className="visually-hidden">
                , {cartCount} {cartCount === 1 ? "item" : "items"}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        {view === "catalog" ? (
          <div className="container catalog">
            <section className="hero" aria-labelledby="catalog-title">
              <p className="eyebrow">Field-tested essentials</p>
              <h2 id="catalog-title" className="hero-title">
                Goods that earn their place in your pack.
              </h2>
              <p className="hero-copy">
                Mugs, bottles, and packs for everyday use. 300 pieces, plainly priced in whole
                US dollars — no fees, no tax.
              </p>
            </section>

            <search className="filter-panel" aria-label="Product filters">
              <form className="filters" onSubmit={(event) => event.preventDefault()}>
                <div className="field filter-search">
                  <label htmlFor="search-input">Search</label>
                  <input
                    id="search-input"
                    data-testid="search"
                    className="control"
                    type="search"
                    placeholder="Search by name"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>
                <div className="field">
                  <label htmlFor="category-select">Category</label>
                  <select
                    id="category-select"
                    data-testid="category"
                    className="control"
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                  >
                    <option value="">All categories</option>
                    <option value="Mug">Mug</option>
                    <option value="Bottle">Bottle</option>
                    <option value="Pack">Pack</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="max-input">Max USD</label>
                  <input
                    id="max-input"
                    data-testid="max"
                    className="control"
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    placeholder="Any price"
                    value={max}
                    onChange={(event) => setMax(event.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="sort-select">Sort</label>
                  <select
                    id="sort-select"
                    data-testid="sort"
                    className="control"
                    value={sort}
                    onChange={(event) => setSort(event.target.value)}
                  >
                    <option value="">Featured</option>
                    <option value="asc">Low to high</option>
                    <option value="desc">High to low</option>
                  </select>
                </div>
                <div className="filter-action">
                  <button
                    type="button"
                    className="btn btn-ghost filter-clear"
                    data-testid="clear-filters"
                    onClick={resetFilters}
                  >
                    Clear filters
                  </button>
                </div>
              </form>
            </search>

            <div className="results-bar">
              <p className="result-count">
                {filteredProducts.length === products.length
                  ? `Showing all ${products.length} products`
                  : `Showing ${filteredProducts.length} of ${products.length} products`}
              </p>
              {hasActiveFilters && (
                <p className="result-note">Search, category, price, and sort update instantly.</p>
              )}
            </div>

            {filteredProducts.length > 0 ? (
              <ul className="product-grid">
                {filteredProducts.map((product, index) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    index={index}
                    onOpenDetails={openDetails}
                  />
                ))}
              </ul>
            ) : (
              <div className="empty-state" data-testid="empty" role="status">
                <h3>No products match those filters</h3>
                <p>
                  Try a different name, another category, or a higher maximum price. Every price
                  is a whole US dollar amount.
                </p>
                <button type="button" className="btn btn-primary" onClick={resetFilters}>
                  Show all products
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="container cart-view">
            <div className="cart-head">
              <h2
                id="cart-heading"
                className="page-title"
                ref={cartHeadingRef}
                tabIndex={-1}
              >
                {order ? "Order confirmed" : "Your cart"}
              </h2>
              {!order && cart.length > 0 && (
                <button type="button" className="btn btn-ghost" onClick={continueShopping}>
                  Continue shopping
                </button>
              )}
            </div>

            {order ? (
              <section
                className="confirmation"
                data-testid="success"
                aria-labelledby="confirmation-title"
              >
                <p className="eyebrow">Order {order.id}</p>
                <h2 id="confirmation-title" ref={successHeadingRef} tabIndex={-1}>
                  Thank you, {order.name}!
                </h2>
                <p className="confirmation-copy">
                  Your simulated order of {order.itemCount}{" "}
                  {order.itemCount === 1 ? "item" : "items"} is confirmed for{" "}
                  <strong>{formatMoney(order.total)}</strong>. A receipt would be sent to{" "}
                  <strong>{order.email}</strong>. No payment was collected.
                </p>
                <button type="button" className="btn btn-primary" onClick={continueShopping}>
                  Continue shopping
                </button>
              </section>
            ) : cart.length === 0 ? (
              <div className="empty-state cart-empty" data-testid="cart-empty" role="status">
                <h3 ref={emptyHeadingRef} tabIndex={-1}>
                  Your cart is empty
                </h3>
                <p>
                  Add a mug, bottle, or pack from the catalog and it will show up here with
                  quantities and a running total.
                </p>
                <button type="button" className="btn btn-primary" onClick={continueShopping}>
                  Browse products
                </button>
              </div>
            ) : (
              <div className="cart-layout">
                <section className="cart-panel" aria-labelledby="cart-items-heading">
                  <h3 id="cart-items-heading" className="panel-title">
                    Items <span className="count-pill">{cartCount}</span>
                  </h3>
                  <ul className="cart-lines">
                    {cart.map((line) => {
                      const product = productById.get(line.id);
                      if (!product) return null;
                      return (
                        <li
                          key={line.id}
                          className="cart-line"
                          data-testid={`line-${product.id}`}
                        >
                          <img
                            className="line-thumb"
                            src={assetUrl(product.images[0])}
                            alt=""
                            width={400}
                            height={360}
                          />
                          <div className="line-info">
                            <p className="line-name">{product.name}</p>
                            <p className="line-meta">
                              {product.category} · {formatMoney(product.price)} each
                            </p>
                            <div className="qty-controls" role="group" aria-label={`Quantity for ${product.name}`}>
                              <button
                                type="button"
                                className="qty-btn"
                                data-testid="minus"
                                aria-label={`Decrease quantity of ${product.name}`}
                                onClick={() => decrementLine(product.id)}
                              >
                                −
                              </button>
                              <span className="qty" data-testid="qty">
                                {line.qty}
                              </span>
                              <button
                                type="button"
                                className="qty-btn"
                                data-testid="plus"
                                aria-label={`Increase quantity of ${product.name}`}
                                onClick={() => incrementLine(product.id)}
                              >
                                +
                              </button>
                            </div>
                          </div>
                          <div className="line-end">
                            <p className="line-total">{formatMoney(product.price * line.qty)}</p>
                            <button
                              type="button"
                              className="remove-btn"
                              data-testid="remove"
                              aria-label={`Remove ${product.name} from cart`}
                              onClick={() => removeLine(product.id)}
                            >
                              Remove
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="cart-total-row">
                    <span className="total-label">Total</span>
                    <strong className="total-value" data-testid="total">
                      {formatMoney(cartTotal)}
                    </strong>
                  </div>
                </section>

                <section className="checkout-panel" aria-labelledby="checkout-heading">
                  <h3 id="checkout-heading" className="panel-title">
                    Checkout
                  </h3>
                  <p className="checkout-note">
                    This is a simulated shop. No payment is collected and no fees or tax are
                    added.
                  </p>
                  <form className="checkout-form" noValidate onSubmit={handleCheckoutSubmit}>
                    <div className="field">
                      <label htmlFor="checkout-name">Name</label>
                      <p className="hint" id="hint-name" data-testid="hint-name">
                        The name we will put on this order.
                      </p>
                      <input
                        id="checkout-name"
                        data-testid="name"
                        className="control"
                        type="text"
                        name="name"
                        autoComplete="name"
                        required
                        value={checkout.name}
                        onChange={handleCheckoutChange("name")}
                        aria-invalid={errors.name ? "true" : "false"}
                        aria-describedby={errors.name ? "hint-name error-name" : "hint-name"}
                        ref={(element) => {
                          fieldRefs.current.name = element;
                        }}
                      />
                      {errors.name && (
                        <p className="field-error" id="error-name" role="alert">
                          {errors.name}
                        </p>
                      )}
                    </div>

                    <div className="field">
                      <label htmlFor="checkout-email">Email</label>
                      <p className="hint" id="hint-email" data-testid="hint-email">
                        Format: you@example.com
                      </p>
                      <input
                        id="checkout-email"
                        data-testid="email"
                        className="control"
                        type="email"
                        name="email"
                        inputMode="email"
                        autoComplete="email"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        value={checkout.email}
                        onChange={handleCheckoutChange("email")}
                        aria-invalid={errors.email ? "true" : "false"}
                        aria-describedby={errors.email ? "hint-email error-email" : "hint-email"}
                        ref={(element) => {
                          fieldRefs.current.email = element;
                        }}
                      />
                      {errors.email && (
                        <p className="field-error" id="error-email" role="alert">
                          {errors.email}
                        </p>
                      )}
                    </div>

                    <div className="field">
                      <label htmlFor="checkout-address">Address</label>
                      <p className="hint" id="hint-address" data-testid="hint-address">
                        Street, city, state, and ZIP.
                      </p>
                      <input
                        id="checkout-address"
                        data-testid="address"
                        className="control"
                        type="text"
                        name="address"
                        autoComplete="street-address"
                        required
                        value={checkout.address}
                        onChange={handleCheckoutChange("address")}
                        aria-invalid={errors.address ? "true" : "false"}
                        aria-describedby={
                          errors.address ? "hint-address error-address" : "hint-address"
                        }
                        ref={(element) => {
                          fieldRefs.current.address = element;
                        }}
                      />
                      {errors.address && (
                        <p className="field-error" id="error-address" role="alert">
                          {errors.address}
                        </p>
                      )}
                    </div>

                    <button type="submit" className="btn btn-primary btn-block" data-testid="submit">
                      Place order · {formatMoney(cartTotal)}
                    </button>
                  </form>
                </section>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <p>Field Supply · Demo shop</p>
          <p>All prices in USD. No fees or tax.</p>
        </div>
      </footer>

      <dialog
        ref={dialogRef}
        className="product-dialog"
        data-testid="dialog"
        aria-labelledby={selected ? "product-dialog-title" : undefined}
        onClose={handleDialogClose}
      >
        {selected && (
          <div className="dialog-content">
            <div className="dialog-header">
              <div>
                <p className="eyebrow">{selected.category}</p>
                <h2 id="product-dialog-title" className="dialog-title">
                  {selected.name}
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-ghost dialog-close"
                autoFocus
                onClick={closeDialog}
              >
                Close
              </button>
            </div>

            <div
              className="gallery"
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              onPointerCancel={() => {
                pointerStartRef.current = null;
              }}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              onTouchCancel={() => {
                touchStartRef.current = null;
              }}
            >
              <div className="gallery-stage">
                <img
                  data-testid="photo"
                  className="gallery-photo"
                  src={assetUrl(dialogImage)}
                  alt={`${selected.name}, view ${imageIndex + 1} of ${selected.images.length}`}
                  width={400}
                  height={360}
                  draggable={false}
                />
              </div>
              <div className="gallery-controls">
                <button
                  type="button"
                  className="btn btn-ghost"
                  data-testid="prev"
                  aria-label={`Previous image of ${selected.name}`}
                  onClick={showPrevImage}
                >
                  Previous
                </button>
                <p className="gallery-status" aria-live="polite">
                  Image {imageIndex + 1} of {selected.images.length}
                </p>
                <button
                  type="button"
                  className="btn btn-ghost"
                  data-testid="next"
                  aria-label={`Next image of ${selected.name}`}
                  onClick={showNextImage}
                >
                  Next
                </button>
              </div>
            </div>

            <div className="dialog-details">
              <p className="dialog-price">
                {formatMoney(selected.price)} <span className="price-unit">USD</span>
              </p>
              <p className="dialog-copy">
                Small-batch {selected.category.toLowerCase()} from the Field Supply collection.
                Whole-dollar pricing, no fees, no tax.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-block"
                data-testid="add"
                onClick={addSelectedToCart}
              >
                Add to cart
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

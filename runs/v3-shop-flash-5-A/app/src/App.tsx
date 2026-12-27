import { useEffect, useMemo, useRef, useState } from "react";
import rawProducts from "./products.json";

type Category = "Mug" | "Bottle" | "Pack";
type Product = {
  id: string;
  name: string;
  category: Category;
  price: number;
  images: string[];
};
type ThemeMode = "system" | "light" | "dark";
type SortMode = "" | "asc" | "desc";
type CartLine = { id: string; qty: number };
type CheckoutErrors = { name?: string; email?: string; address?: string };
type Confirmation = { name: string; total: number; count: number };

const products = rawProducts as unknown as Product[];
const PRODUCT_BY_ID = new Map(products.map((product) => [product.id, product]));
const THEME_KEY = "field-supply-theme";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function asset(path: string) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, "")}`;
}

function readStoredTheme(): ThemeMode {
  try {
    const value = window.localStorage.getItem(THEME_KEY);
    if (value === "system" || value === "light" || value === "dark") {
      return value;
    }
  } catch {
    // Storage can be unavailable in private or restricted contexts.
  }
  return "system";
}

function validateName(value: string) {
  return value.trim() ? "" : "Enter your name.";
}

function validateEmail(value: string) {
  const email = value.trim();
  if (!email) return "Enter your email address.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return "Enter a valid email address, like name@example.com.";
  }
  return "";
}

function validateAddress(value: string) {
  return value.trim() ? "" : "Enter your shipping address.";
}

function getFocusable(container: HTMLElement | null) {
  if (!container) return [] as HTMLElement[];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      !element.hasAttribute("disabled") &&
      element.getAttribute("aria-hidden") !== "true" &&
      element.getClientRects().length > 0,
  );
}

export default function App() {
  const [themeMode, setThemeMode] = useState<ThemeMode>(readStoredTheme);
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : false,
  );

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState<SortMode>("");

  const [detailId, setDetailId] = useState<string | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0);

  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const detailOpenerRef = useRef<HTMLElement | null>(null);
  const detailCloseRef = useRef<HTMLButtonElement | null>(null);
  const detailDialogRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  const cartOpenerRef = useRef<HTMLElement | null>(null);
  const cartCloseRef = useRef<HTMLButtonElement | null>(null);
  const cartDialogRef = useRef<HTMLElement | null>(null);
  const successRef = useRef<HTMLDivElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const addressInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applySystem = () => setSystemDark(media.matches);
    applySystem();
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    if (media.addEventListener) {
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    }
    media.addListener(onChange);
    return () => media.removeListener(onChange);
  }, []);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== THEME_KEY) return;
      if (event.key === null) {
        setThemeMode("system");
        return;
      }
      const value = event.newValue;
      if (value === "system" || value === "light" || value === "dark") {
        setThemeMode(value);
      } else if (value === null) {
        setThemeMode("system");
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const effective = themeMode === "system" ? (systemDark ? "dark" : "light") : themeMode;
    document.documentElement.dataset.theme = effective;
    document.documentElement.style.colorScheme = effective;
  }, [themeMode, systemDark]);

  const detailProduct = detailId ? PRODUCT_BY_ID.get(detailId) ?? null : null;
  const anyOverlay = Boolean(detailProduct) || cartOpen;

  useEffect(() => {
    if (!anyOverlay) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [anyOverlay]);

  const filteredProducts = useMemo(() => {
    const query = search.toLowerCase();
    const maximum = maxPrice.trim() === "" ? null : Number(maxPrice);
    let list = products.filter((product) => {
      const matchesSearch = !query || product.name.toLowerCase().includes(query);
      const matchesCategory = !category || product.category === category;
      const matchesMax =
        maximum === null || (Number.isFinite(maximum) && product.price <= maximum);
      return matchesSearch && matchesCategory && matchesMax;
    });

    if (sort === "asc") {
      list = [...list].sort((a, b) => a.price - b.price);
    } else if (sort === "desc") {
      list = [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [search, category, maxPrice, sort]);

  const cartCount = cart.reduce((sum, line) => sum + line.qty, 0);
  const cartTotal = cart.reduce((sum, line) => {
    const product = PRODUCT_BY_ID.get(line.id);
    return sum + (product ? product.price * line.qty : 0);
  }, 0);

  function handleThemeChange(value: ThemeMode) {
    setThemeMode(value);
    try {
      window.localStorage.setItem(THEME_KEY, value);
    } catch {
      // Ignore storage failures and still apply the chosen theme.
    }
  }

  function resetFilters() {
    setSearch("");
    setCategory("");
    setMaxPrice("");
    setSort("");
  }

  function openDetails(id: string, trigger: HTMLElement) {
    detailOpenerRef.current = trigger;
    setPhotoIndex(0);
    setDetailId(id);
  }

  function closeDetails() {
    setDetailId(null);
  }

  function showNextPhoto() {
    if (!detailProduct) return;
    setPhotoIndex((index) => (index + 1) % detailProduct.images.length);
  }

  function showPrevPhoto() {
    if (!detailProduct) return;
    const count = detailProduct.images.length;
    setPhotoIndex((index) => (index - 1 + count) % count);
  }

  function handleSwipe(deltaX: number, deltaY: number) {
    if (Math.abs(deltaX) < 36 || Math.abs(deltaX) <= Math.abs(deltaY)) return;
    if (deltaX < 0) showNextPhoto();
    else showPrevPhoto();
  }

  useEffect(() => {
    if (!detailProduct) return;
    const opener = detailOpenerRef.current;
    detailCloseRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setDetailId(null);
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = detailDialogRef.current;
      if (!dialog) return;
      const focusable = getFocusable(dialog);
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const activeIndex = active ? focusable.indexOf(active) : -1;
      if (event.shiftKey) {
        if (activeIndex <= 0) {
          event.preventDefault();
          last.focus();
        }
      } else if (activeIndex === -1 || activeIndex === focusable.length - 1) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [detailProduct?.id]);

  function addToCart(id: string) {
    setCart((current) => {
      const existing = current.find((line) => line.id === id);
      if (existing) {
        return current.map((line) =>
          line.id === id ? { ...line, qty: line.qty + 1 } : line,
        );
      }
      return [...current, { id, qty: 1 }];
    });
    setConfirmation(null);
  }

  function addFromDetails(id: string) {
    addToCart(id);
    closeDetails();
  }

  function increaseLine(id: string) {
    setCart((current) =>
      current.map((line) => (line.id === id ? { ...line, qty: line.qty + 1 } : line)),
    );
  }

  function decreaseLine(id: string) {
    setCart((current) =>
      current.flatMap((line) => {
        if (line.id !== id) return [line];
        if (line.qty <= 1) return [];
        return [{ ...line, qty: line.qty - 1 }];
      }),
    );
  }

  function removeLine(id: string) {
    setCart((current) => current.filter((line) => line.id !== id));
  }

  function openCart(trigger: HTMLElement) {
    cartOpenerRef.current = trigger;
    setDetailId(null);
    setCartOpen(true);
  }

  function closeCart() {
    setCartOpen(false);
    setConfirmation(null);
  }

  useEffect(() => {
    if (!cartOpen) return;
    const opener = cartOpenerRef.current;
    cartCloseRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setCartOpen(false);
        setConfirmation(null);
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = cartDialogRef.current;
      if (!dialog) return;
      const focusable = getFocusable(dialog);
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const activeIndex = active ? focusable.indexOf(active) : -1;
      if (event.shiftKey) {
        if (activeIndex <= 0) {
          event.preventDefault();
          last.focus();
        }
      } else if (activeIndex === -1 || activeIndex === focusable.length - 1) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [cartOpen]);

  useEffect(() => {
    if (confirmation) successRef.current?.focus();
  }, [confirmation]);

  function handleNameChange(value: string) {
    setName(value);
    if (submitted) {
      setErrors((current) => ({ ...current, name: validateName(value) || undefined }));
    }
  }

  function handleEmailChange(value: string) {
    setEmail(value);
    if (submitted) {
      setErrors((current) => ({ ...current, email: validateEmail(value) || undefined }));
    }
  }

  function handleAddressChange(value: string) {
    setAddress(value);
    if (submitted) {
      setErrors((current) => ({ ...current, address: validateAddress(value) || undefined }));
    }
  }

  function handleCheckoutSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: CheckoutErrors = {
      name: validateName(name) || undefined,
      email: validateEmail(email) || undefined,
      address: validateAddress(address) || undefined,
    };
    setErrors(nextErrors);
    setSubmitted(true);

    if (nextErrors.name) {
      nameInputRef.current?.focus();
      return;
    }
    if (nextErrors.email) {
      emailInputRef.current?.focus();
      return;
    }
    if (nextErrors.address) {
      addressInputRef.current?.focus();
      return;
    }

    const orderName = name.trim();
    const orderTotal = cartTotal;
    const orderCount = cartCount;
    setConfirmation({ name: orderName, total: orderTotal, count: orderCount });
    setCart([]);
    setName("");
    setEmail("");
    setAddress("");
    setErrors({});
    setSubmitted(false);
  }

  return (
    <div className="app">
      <header className="site-header">
        <div className="brand-wrap">
          <span className="brand-mark" aria-hidden="true">
            F
          </span>
          <h1 className="brand">Field Supply</h1>
        </div>
        <div className="header-actions">
          <label className="theme-field" htmlFor="theme-select">
            <span>Theme</span>
            <select
              id="theme-select"
              className="select theme-select"
              data-testid="theme"
              value={themeMode}
              onChange={(event) => handleThemeChange(event.target.value as ThemeMode)}
            >
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          <button
            type="button"
            className="btn btn-primary cart-button"
            data-testid="cart"
            onClick={(event) => openCart(event.currentTarget)}
            aria-haspopup="dialog"
            aria-expanded={cartOpen}
          >
            <span>Cart</span>
            <span className="cart-count" aria-label={`${cartCount} items in cart`}>
              {cartCount}
            </span>
          </button>
        </div>
      </header>

      <main>
        <section className="intro" aria-labelledby="catalog-heading">
          <h2 id="catalog-heading">Gear for the everyday trail.</h2>
          <p>
            Simple, dependable mugs, bottles and packs. Every price is in whole US
            dollars, with no fees or tax.
          </p>
        </section>

        <form className="filters" role="search" onSubmit={(event) => event.preventDefault()}>
          <div className="field field-search">
            <label htmlFor="filter-search">Search</label>
            <input
              id="filter-search"
              className="input"
              data-testid="search"
              type="search"
              placeholder="Search by name"
              autoComplete="off"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="filter-category">Category</label>
            <select
              id="filter-category"
              className="select"
              data-testid="category"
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
            <label htmlFor="filter-max">Max USD</label>
            <input
              id="filter-max"
              className="input"
              data-testid="max"
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              placeholder="Any price"
              value={maxPrice}
              onChange={(event) => setMaxPrice(event.target.value)}
            />
          </div>
          <div className="field field-sort">
            <label htmlFor="filter-sort">Sort</label>
            <select
              id="filter-sort"
              className="select"
              data-testid="sort"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortMode)}
            >
              <option value="">File order</option>
              <option value="asc">Price: low to high</option>
              <option value="desc">Price: high to low</option>
            </select>
          </div>
        </form>

        <div className="results-bar">
          <p className="result-count" role="status" aria-live="polite">
            Showing <strong>{filteredProducts.length}</strong> of {products.length} products
          </p>
          <button type="button" className="reset-button" onClick={resetFilters}>
            Clear filters
          </button>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="empty-state" data-testid="empty" role="status">
            <h2>No products match these filters</h2>
            <p>Try a different search, category, or maximum whole-dollar price.</p>
            <button type="button" className="btn btn-secondary" onClick={resetFilters}>
              Reset search
            </button>
          </div>
        ) : (
          <div className="product-grid">
            {filteredProducts.map((product) => (
              <article
                className="product-card"
                data-testid={`card-${product.id}`}
                key={product.id}
              >
                <div className="card-media">
                  <img
                    src={asset(product.images[0])}
                    alt={product.name}
                    loading="lazy"
                    decoding="async"
                    width="400"
                    height="360"
                  />
                </div>
                <div className="card-body">
                  <h3 className="card-name">{product.name}</h3>
                  <p className="card-price" data-testid="price">
                    ${product.price}
                  </p>
                  <button
                    type="button"
                    className="details-button"
                    data-testid="details"
                    onClick={(event) => openDetails(product.id, event.currentTarget)}
                    aria-haspopup="dialog"
                  >
                    Details
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <footer className="site-footer">
        <p>Field Supply · A small demonstration shop · Prices in USD</p>
      </footer>

      {detailProduct && (
        <div
          className="overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDetails();
          }}
        >
          <div
            className="detail-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-title"
            data-testid="dialog"
            ref={detailDialogRef}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") {
                event.preventDefault();
                showNextPhoto();
              } else if (event.key === "ArrowLeft") {
                event.preventDefault();
                showPrevPhoto();
              }
            }}
          >
            <button
              type="button"
              className="icon-button detail-close"
              aria-label="Close product details"
              ref={detailCloseRef}
              onClick={closeDetails}
            >
              &times;
            </button>
            <div className="gallery">
              <div
                className="photo-frame"
                onTouchStart={(event) => {
                  const touch = event.touches[0] ?? event.changedTouches[0];
                  if (touch) touchStartRef.current = { x: touch.clientX, y: touch.clientY };
                }}
                onTouchEnd={(event) => {
                  const start = touchStartRef.current;
                  if (!start) return;
                  touchStartRef.current = null;
                  const touch = event.changedTouches[0] ?? event.touches[0];
                  if (touch) handleSwipe(touch.clientX - start.x, touch.clientY - start.y);
                }}
                onTouchCancel={() => {
                  touchStartRef.current = null;
                }}
                onPointerDown={(event) => {
                  if (event.pointerType === "touch") return;
                  dragStartRef.current = { x: event.clientX, y: event.clientY };
                  try {
                    event.currentTarget.setPointerCapture(event.pointerId);
                  } catch {
                    // Synthetic pointer events may not support capture.
                  }
                }}
                onPointerUp={(event) => {
                  if (event.pointerType === "touch") return;
                  const start = dragStartRef.current;
                  dragStartRef.current = null;
                  if (start) handleSwipe(event.clientX - start.x, event.clientY - start.y);
                }}
                onPointerCancel={() => {
                  dragStartRef.current = null;
                }}
              >
                <img
                  data-testid="photo"
                  src={asset(detailProduct.images[photoIndex])}
                  alt={`${detailProduct.name}, view ${photoIndex + 1} of ${detailProduct.images.length}`}
                  draggable={false}
                />
                <button
                  type="button"
                  className="icon-button photo-nav prev"
                  data-testid="prev"
                  aria-label="Previous image"
                  onClick={showPrevPhoto}
                >
                  &#8592;
                </button>
                <button
                  type="button"
                  className="icon-button photo-nav next"
                  data-testid="next"
                  aria-label="Next image"
                  onClick={showNextPhoto}
                >
                  &#8594;
                </button>
                <span className="photo-counter" aria-hidden="true">
                  {photoIndex + 1} / {detailProduct.images.length}
                </span>
              </div>
              <div className="dots" aria-label="Product image choices">
                {detailProduct.images.map((image, index) => (
                  <button
                    type="button"
                    className="dot"
                    key={image}
                    aria-label={`Show image ${index + 1}`}
                    aria-current={index === photoIndex ? "true" : undefined}
                    onClick={() => setPhotoIndex(index)}
                  />
                ))}
              </div>
            </div>
            <div className="detail-info">
              <p className="detail-category">{detailProduct.category}</p>
              <h2 className="detail-name" id="detail-title">
                {detailProduct.name}
              </h2>
              <p className="detail-price">${detailProduct.price}</p>
              <p className="detail-description">
                A considered everyday essential from Field Supply. Made for simple
                routines, honest materials, and years of steady use.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                data-testid="add"
                onClick={() => addFromDetails(detailProduct.id)}
              >
                Add to cart
              </button>
            </div>
          </div>
        </div>
      )}

      {cartOpen && (
        <div
          className="overlay overlay-cart"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeCart();
          }}
        >
          <aside
            className="cart-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-title"
            ref={cartDialogRef}
            tabIndex={-1}
          >
            <div className="cart-header">
              <h2 id="cart-title">Your cart</h2>
              <button
                type="button"
                className="icon-button"
                aria-label="Close cart"
                ref={cartCloseRef}
                onClick={closeCart}
              >
                &times;
              </button>
            </div>
            <div className="cart-body">
              {confirmation ? (
                <div
                  className="success-panel"
                  data-testid="success"
                  role="status"
                  aria-live="polite"
                  ref={successRef}
                  tabIndex={-1}
                >
                  <h3>Order confirmed</h3>
                  <p>
                    Thanks, {confirmation.name}. Your simulated order of{" "}
                    {confirmation.count} {confirmation.count === 1 ? "item" : "items"} for{" "}
                    {`$${confirmation.total}`} is confirmed.
                  </p>
                  <button type="button" className="btn btn-primary" onClick={closeCart}>
                    Continue shopping
                  </button>
                </div>
              ) : cart.length === 0 ? (
                <div className="cart-empty" data-testid="cart-empty">
                  <h3>Your cart is empty</h3>
                  <p>Add something from the catalog and it will show up here.</p>
                  <button type="button" className="btn btn-secondary" onClick={closeCart}>
                    Browse products
                  </button>
                </div>
              ) : (
                <>
                  <ul className="cart-lines">
                    {cart.map((line) => {
                      const product = PRODUCT_BY_ID.get(line.id);
                      if (!product) return null;
                      return (
                        <li
                          className="cart-line"
                          data-testid={`line-${product.id}`}
                          key={product.id}
                        >
                          <img
                            className="cart-thumb"
                            src={asset(product.images[0])}
                            alt=""
                          />
                          <div className="line-main">
                            <div className="line-top">
                              <span className="line-name">{product.name}</span>
                              <span className="line-price">
                                ${product.price * line.qty}
                              </span>
                            </div>
                            <div className="line-controls">
                              <button
                                type="button"
                                className="qty-button"
                                data-testid="minus"
                                aria-label={`Decrease quantity of ${product.name}`}
                                onClick={() => decreaseLine(product.id)}
                              >
                                &minus;
                              </button>
                              <span
                                className="qty-value"
                                data-testid="qty"
                                aria-label={`Quantity of ${product.name}`}
                              >
                                {line.qty}
                              </span>
                              <button
                                type="button"
                                className="qty-button"
                                data-testid="plus"
                                aria-label={`Increase quantity of ${product.name}`}
                                onClick={() => increaseLine(product.id)}
                              >
                                +
                              </button>
                              <button
                                type="button"
                                className="remove-button"
                                data-testid="remove"
                                onClick={() => removeLine(product.id)}
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="cart-summary">
                    <span>Total</span>
                    <strong data-testid="total">${cartTotal}</strong>
                  </div>

                  <form className="checkout" noValidate onSubmit={handleCheckoutSubmit}>
                    <h3>Checkout</h3>
                    <div className="checkout-field">
                      <label htmlFor="checkout-name">Name</label>
                      <input
                        id="checkout-name"
                        className="input"
                        data-testid="name"
                        type="text"
                        autoComplete="name"
                        required
                        ref={nameInputRef}
                        value={name}
                        onChange={(event) => handleNameChange(event.target.value)}
                        aria-invalid={errors.name ? "true" : "false"}
                        aria-describedby={
                          errors.name ? "hint-name name-error" : "hint-name"
                        }
                      />
                      <p className="hint" id="hint-name" data-testid="hint-name">
                        Enter the full name for the order.
                      </p>
                      {errors.name && (
                        <p className="error" id="name-error" role="alert">
                          {errors.name}
                        </p>
                      )}
                    </div>
                    <div className="checkout-field">
                      <label htmlFor="checkout-email">Email</label>
                      <input
                        id="checkout-email"
                        className="input"
                        data-testid="email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        required
                        ref={emailInputRef}
                        value={email}
                        onChange={(event) => handleEmailChange(event.target.value)}
                        aria-invalid={errors.email ? "true" : "false"}
                        aria-describedby={
                          errors.email ? "hint-email email-error" : "hint-email"
                        }
                      />
                      <p className="hint" id="hint-email" data-testid="hint-email">
                        Use an address like name@example.com for your receipt.
                      </p>
                      {errors.email && (
                        <p className="error" id="email-error" role="alert">
                          {errors.email}
                        </p>
                      )}
                    </div>
                    <div className="checkout-field">
                      <label htmlFor="checkout-address">Address</label>
                      <input
                        id="checkout-address"
                        className="input"
                        data-testid="address"
                        type="text"
                        autoComplete="street-address"
                        required
                        ref={addressInputRef}
                        value={address}
                        onChange={(event) => handleAddressChange(event.target.value)}
                        aria-invalid={errors.address ? "true" : "false"}
                        aria-describedby={
                          errors.address ? "hint-address address-error" : "hint-address"
                        }
                      />
                      <p className="hint" id="hint-address" data-testid="hint-address">
                        Street address, city, postal code, and country.
                      </p>
                      {errors.address && (
                        <p className="error" id="address-error" role="alert">
                          {errors.address}
                        </p>
                      )}
                    </div>
                    <button type="submit" className="btn btn-primary" data-testid="submit">
                      Place order
                    </button>
                  </form>
                </>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

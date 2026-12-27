import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ProductDialog } from "./ProductDialog";
import { formatMoney } from "./format";
import { CATEGORIES, PRODUCTS } from "./products";
import type { Product } from "./products";
import { THEME_STORAGE_KEY, applyTheme, readStoredTheme, storeTheme } from "./theme";
import type { ThemeChoice } from "./theme";

type View = "catalog" | "cart" | "confirmation";

type CartLine = {
  product: Product;
  qty: number;
};

type FieldErrors = {
  name?: string;
  email?: string;
  address?: string;
};

type Confirmation = {
  orderId: string;
  name: string;
  email: string;
  itemCount: number;
  total: number;
};

const EMAIL_PATTERN = /^[^\s@.]+(?:\.[^\s@.]+)*@[^\s@.]+(?:\.[^\s@.]+)+$/;

function validateCheckout(values: { name: string; email: string; address: string }): FieldErrors {
  const errors: FieldErrors = {};
  const name = values.name.trim();
  const email = values.email.trim();
  const address = values.address.trim();

  if (!name) {
    errors.name = "Enter your name.";
  }
  if (!email) {
    errors.email = "Enter your email address.";
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address, like you@example.com.";
  }
  if (!address) {
    errors.address = "Enter your shipping address.";
  }
  return errors;
}

const ProductCard = memo(function ProductCard({
  product,
  onOpen,
}: {
  product: Product;
  onOpen: (product: Product, invoker: HTMLButtonElement) => void;
}) {
  return (
    <li className="product-card" data-testid={`card-${product.id}`}>
      <div className="product-card-media">
        <img
          src={product.images[0]}
          alt={product.name}
          width={400}
          height={360}
          loading="lazy"
          decoding="async"
        />
      </div>
      <div className="product-card-body">
        <p className="product-cat">{product.category}</p>
        <h3 className="product-name">{product.name}</h3>
        <div className="product-foot">
          <span className="price product-price" data-testid="price">
            {formatMoney(product.price)}
          </span>
          <button
            type="button"
            className="details-btn"
            data-testid="details"
            onClick={(event) => onOpen(product, event.currentTarget)}
          >
            Details
          </button>
        </div>
      </div>
    </li>
  );
});

export function App() {
  const [theme, setTheme] = useState<ThemeChoice>(() => readStoredTheme());

  const [view, setView] = useState<View>("catalog");
  const [selected, setSelected] = useState<Product | null>(null);
  const invokerRef = useRef<HTMLButtonElement | null>(null);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState("");

  const [cart, setCart] = useState<CartLine[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const addressRef = useRef<HTMLTextAreaElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const firstViewRender = useRef(true);

  // Keep the <meta name="color-scheme"> hint, the CSS cascade, and other tabs
  // in sync with the selected theme.
  useEffect(() => {
    applyTheme(theme);

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== THEME_STORAGE_KEY) return;
      const next = readStoredTheme();
      applyTheme(next);
      setTheme(next);
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [theme]);

  const changeTheme = (next: ThemeChoice) => {
    storeTheme(next);
    applyTheme(next);
    setTheme(next);
  };

  useEffect(() => {
    if (firstViewRender.current) {
      firstViewRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [view]);

  // If the cart is emptied while on the cart screen, announce the new screen
  // state from the top and clear any stale checkout errors.
  useEffect(() => {
    if (cart.length !== 0) return;
    setAttempted(false);
    setErrors((previous) => {
      const stale = Boolean(previous.name || previous.email || previous.address);
      return stale ? {} : previous;
    });
    if (view === "cart") {
      mainRef.current?.focus({ preventScroll: true });
    }
  }, [cart.length, view]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const parsedMax = maxPrice.trim() === "" ? null : Number(maxPrice);
    const cap = parsedMax !== null && Number.isFinite(parsedMax) ? parsedMax : null;

    const rows = PRODUCTS.map((product, order) => ({ product, order })).filter(({ product }) => {
      if (query && !product.name.toLowerCase().includes(query)) return false;
      if (category && product.category !== category) return false;
      if (cap !== null && product.price > cap) return false;
      return true;
    });

    if (sort === "asc") {
      rows.sort((a, b) => a.product.price - b.product.price || a.order - b.order);
    } else if (sort === "desc") {
      rows.sort((a, b) => b.product.price - a.product.price || a.order - b.order);
    }

    return rows.map((row) => row.product);
  }, [search, category, maxPrice, sort]);

  const resetFilters = () => {
    setSearch("");
    setCategory("");
    setMaxPrice("");
    setSort("");
  };

  const cartCount = useMemo(() => cart.reduce((sum, line) => sum + line.qty, 0), [cart]);
  const cartTotal = useMemo(
    () => cart.reduce((sum, line) => sum + line.product.price * line.qty, 0),
    [cart],
  );

  const openDetails = useCallback((product: Product, invoker: HTMLButtonElement) => {
    invokerRef.current = invoker;
    setSelected(product);
  }, []);

  const handleDialogClose = useCallback(() => {
    setSelected(null);
    const invoker = invokerRef.current;
    if (invoker && invoker.isConnected) {
      invoker.focus({ preventScroll: true });
    }
  }, []);

  const addToCart = useCallback((product: Product) => {
    setCart((previous) => {
      const existing = previous.find((line) => line.product.id === product.id);
      if (existing) {
        return previous.map((line) =>
          line.product.id === product.id ? { ...line, qty: line.qty + 1 } : line,
        );
      }
      return [...previous, { product, qty: 1 }];
    });
  }, []);

  const increaseQty = (id: string) => {
    setCart((previous) =>
      previous.map((line) =>
        line.product.id === id ? { ...line, qty: line.qty + 1 } : line,
      ),
    );
  };

  const decreaseQty = (id: string) => {
    setCart((previous) =>
      previous.flatMap((line) => {
        if (line.product.id !== id) return [line];
        if (line.qty <= 1) return [];
        return [{ ...line, qty: line.qty - 1 }];
      }),
    );
  };

  const removeLine = (id: string) => {
    setCart((previous) => previous.filter((line) => line.product.id !== id));
  };

  const handleFieldChange = (field: "name" | "email" | "address", value: string) => {
    const next = { name, email, address };
    next[field] = value;
    if (field === "name") setName(value);
    else if (field === "email") setEmail(value);
    else setAddress(value);

    if (attempted) {
      setErrors(validateCheckout(next));
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAttempted(true);
    const nextErrors = validateCheckout({ name, email, address });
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

    const orderId = `FS-${Math.floor(100000 + Math.random() * 900000)}`;
    setConfirmation({
      orderId,
      name: name.trim(),
      email: email.trim(),
      itemCount: cartCount,
      total: cartTotal,
    });
    setCart([]);
    setName("");
    setEmail("");
    setAddress("");
    setAttempted(false);
    setErrors({});
    setView("confirmation");
  };

  const showCatalog = () => setView("catalog");
  const showCart = () => setView("cart");
  const hasErrors = Boolean(errors.name || errors.email || errors.address);

  return (
    <div className="app">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <header className="site-header">
        <div className="header-inner">
          <button type="button" className="brand" onClick={showCatalog}>
            <span className="brand-mark" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24">
                <path d="M3 19 9.5 7l3.2 5.6L15 9l6 10H3Z" fill="currentColor" />
                <circle cx="18.2" cy="5.6" r="2" fill="currentColor" />
              </svg>
            </span>
            <span>Field Supply</span>
          </button>

          <div className="header-controls">
            <div className="theme-field">
              <label className="theme-label" htmlFor="theme-select">
                Theme
              </label>
              <select
                id="theme-select"
                className="input select theme-select"
                data-testid="theme"
                value={theme}
                onChange={(event) => changeTheme(event.target.value as ThemeChoice)}
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </div>

            <button type="button" className="cart-btn" data-testid="cart" onClick={showCart}>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M6 8h12l1 12H5L6 8Zm3 0V6a3 3 0 0 1 6 0v2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>Cart</span>
              <span
                className="cart-count"
                aria-label={`${cartCount} ${cartCount === 1 ? "item" : "items"} in cart`}
              >
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="site-main" ref={mainRef} tabIndex={-1}>
        {view === "catalog" && (
          <>
            <section className="hero" aria-labelledby="hero-title">
              <p className="eyebrow">Practical goods for the long way round</p>
              <h1 id="hero-title">Gear that earns its place in the pack.</h1>
              <p className="lede">
                Mugs, bottles and packs built for early starts and slow trails. Browse all{" "}
                {PRODUCTS.length} pieces, or narrow the field with search and filters.
              </p>
            </section>

            <search className="filter-panel" aria-label="Filter and sort products">
              <div className="filters">
                <div className="field filter-search">
                  <label className="field-label" htmlFor="filter-search">
                    Search
                  </label>
                  <input
                    id="filter-search"
                    className="input"
                    data-testid="search"
                    type="search"
                    placeholder="Search by product name"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="filter-category">
                    Category
                  </label>
                  <select
                    id="filter-category"
                    className="input select"
                    data-testid="category"
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                  >
                    <option value="">All categories</option>
                    {CATEGORIES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="filter-max">
                    Max USD
                  </label>
                  <input
                    id="filter-max"
                    className="input"
                    data-testid="max"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    placeholder="Any price"
                    value={maxPrice}
                    onChange={(event) => setMaxPrice(event.target.value)}
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="filter-sort">
                    Sort
                  </label>
                  <select
                    id="filter-sort"
                    className="input select"
                    data-testid="sort"
                    value={sort}
                    onChange={(event) => setSort(event.target.value)}
                  >
                    <option value="">Catalog order</option>
                    <option value="asc">Price: low to high</option>
                    <option value="desc">Price: high to low</option>
                  </select>
                </div>

                <button type="button" className="btn btn-ghost filter-clear" onClick={resetFilters}>
                  Clear filters
                </button>
              </div>
            </search>

            <section className="catalog" aria-labelledby="catalog-title">
              <div className="results-bar">
                <h2 id="catalog-title" className="section-title">
                  The catalog
                </h2>
                <p className="results-count" role="status" aria-live="polite">
                  Showing <strong>{filteredProducts.length}</strong> of {PRODUCTS.length} items
                </p>
              </div>

              {filteredProducts.length > 0 ? (
                <ul className="product-grid" aria-label="Products">
                  {filteredProducts.map((product) => (
                    <ProductCard key={product.id} product={product} onOpen={openDetails} />
                  ))}
                </ul>
              ) : (
                <div className="empty-state" data-testid="empty" role="status">
                  <p className="eyebrow">No matches</p>
                  <h3>Nothing in the field matches those filters.</h3>
                  <p>Try a different name, category, or raise the maximum price.</p>
                  <button type="button" className="btn btn-primary" onClick={resetFilters}>
                    Clear all filters
                  </button>
                </div>
              )}
            </section>
          </>
        )}

        {view === "cart" && (
          <section className="cart-view" aria-labelledby="cart-title">
            <div className="view-head">
              <div>
                <p className="eyebrow">Your camp kit</p>
                <h1 id="cart-title">Cart</h1>
              </div>
              <button type="button" className="btn btn-ghost" onClick={showCatalog}>
                ← Continue shopping
              </button>
            </div>

            {cart.length === 0 ? (
              <div className="empty-state" data-testid="cart-empty" role="status">
                <p className="eyebrow">Nothing packed yet</p>
                <h2>Your cart is empty.</h2>
                <p>Add a few essentials from the catalog and they will show up here.</p>
                <button type="button" className="btn btn-primary" onClick={showCatalog}>
                  Browse the catalog
                </button>
              </div>
            ) : (
              <div className="cart-layout">
                <div className="cart-lines-col">
                  <ul className="cart-lines" aria-label="Cart items">
                    {cart.map((line) => (
                      <li
                        className="cart-line"
                        key={line.product.id}
                        data-testid={`line-${line.product.id}`}
                      >
                        <img
                          className="line-img"
                          src={line.product.images[0]}
                          alt={line.product.name}
                          width={400}
                          height={360}
                        />
                        <div className="line-main">
                          <p className="product-cat">{line.product.category}</p>
                          <h2 className="line-name">{line.product.name}</h2>
                          <p className="line-unit">{formatMoney(line.product.price)} each</p>
                        </div>
                        <div className="line-controls">
                          <div className="qty-stepper" role="group" aria-label={`Quantity of ${line.product.name}`}>
                            <button
                              type="button"
                              className="step-btn"
                              data-testid="minus"
                              aria-label={`Decrease quantity of ${line.product.name}`}
                              onClick={() => decreaseQty(line.product.id)}
                            >
                              −
                            </button>
                            <span className="qty" data-testid="qty" aria-live="polite">
                              {line.qty}
                            </span>
                            <button
                              type="button"
                              className="step-btn"
                              data-testid="plus"
                              aria-label={`Increase quantity of ${line.product.name}`}
                              onClick={() => increaseQty(line.product.id)}
                            >
                              +
                            </button>
                          </div>
                          <button
                            type="button"
                            className="remove-btn"
                            data-testid="remove"
                            aria-label={`Remove ${line.product.name} from cart`}
                            onClick={() => removeLine(line.product.id)}
                          >
                            Remove
                          </button>
                        </div>
                        <p className="line-total">
                          <span className="visually-hidden">Line total </span>
                          {formatMoney(line.product.price * line.qty)}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>

                <aside className="checkout-col" aria-label="Order summary and checkout">
                  <div className="summary-card">
                    <div className="summary-row">
                      <span>Total</span>
                      <strong className="total-amount" data-testid="total">
                        {formatMoney(cartTotal)}
                      </strong>
                    </div>
                    <p className="summary-note">
                      {cartCount} {cartCount === 1 ? "item" : "items"} · USD · No fees or tax
                    </p>
                  </div>

                  <section className="checkout-card" aria-labelledby="checkout-title">
                    <h2 id="checkout-title">Checkout</h2>
                    <p className="checkout-lede">All fields are required. This is a simulated order.</p>

                    <form noValidate onSubmit={handleSubmit} aria-labelledby="checkout-title">
                      {attempted && hasErrors && (
                        <p className="form-alert" role="alert">
                          Please fix the highlighted fields and try again.
                        </p>
                      )}

                      <div className="field">
                        <label className="field-label" htmlFor="checkout-name">
                          Name <span className="req" aria-hidden="true">*</span>
                        </label>
                        <p className="hint" id="hint-name" data-testid="hint-name">
                          Who should we address the parcel to?
                        </p>
                        <input
                          ref={nameRef}
                          id="checkout-name"
                          className={`input${errors.name ? " is-invalid" : ""}`}
                          data-testid="name"
                          name="name"
                          type="text"
                          autoComplete="name"
                          required
                          value={name}
                          onChange={(event) => handleFieldChange("name", event.target.value)}
                          aria-invalid={errors.name ? "true" : "false"}
                          aria-describedby={errors.name ? "hint-name name-error" : "hint-name"}
                        />
                        {errors.name && (
                          <p className="field-error" id="name-error">
                            {errors.name}
                          </p>
                        )}
                      </div>

                      <div className="field">
                        <label className="field-label" htmlFor="checkout-email">
                          Email <span className="req" aria-hidden="true">*</span>
                        </label>
                        <p className="hint" id="hint-email" data-testid="hint-email">
                          Format: you@example.com — your receipt goes here.
                        </p>
                        <input
                          ref={emailRef}
                          id="checkout-email"
                          className={`input${errors.email ? " is-invalid" : ""}`}
                          data-testid="email"
                          name="email"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          required
                          value={email}
                          onChange={(event) => handleFieldChange("email", event.target.value)}
                          aria-invalid={errors.email ? "true" : "false"}
                          aria-describedby={errors.email ? "hint-email email-error" : "hint-email"}
                        />
                        {errors.email && (
                          <p className="field-error" id="email-error">
                            {errors.email}
                          </p>
                        )}
                      </div>

                      <div className="field">
                        <label className="field-label" htmlFor="checkout-address">
                          Address <span className="req" aria-hidden="true">*</span>
                        </label>
                        <p className="hint" id="hint-address" data-testid="hint-address">
                          Street, city, postal code and country.
                        </p>
                        <textarea
                          ref={addressRef}
                          id="checkout-address"
                          className={`input textarea${errors.address ? " is-invalid" : ""}`}
                          data-testid="address"
                          name="address"
                          rows={3}
                          autoComplete="street-address"
                          required
                          value={address}
                          onChange={(event) => handleFieldChange("address", event.target.value)}
                          aria-invalid={errors.address ? "true" : "false"}
                          aria-describedby={
                            errors.address ? "hint-address address-error" : "hint-address"
                          }
                        />
                        {errors.address && (
                          <p className="field-error" id="address-error">
                            {errors.address}
                          </p>
                        )}
                      </div>

                      <button type="submit" className="btn btn-primary btn-block" data-testid="submit">
                        Place order · {formatMoney(cartTotal)}
                      </button>
                    </form>
                  </section>
                </aside>
              </div>
            )}
          </section>
        )}

        {view === "confirmation" && confirmation && (
          <section className="confirmation" aria-labelledby="confirmation-title">
            <div className="confirmation-card" data-testid="success" role="status">
              <div className="confirmation-badge" aria-hidden="true">
                <svg width="30" height="30" viewBox="0 0 24 24">
                  <path
                    d="m5 12.5 4.5 4.5L19 7.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <p className="eyebrow">Order confirmed</p>
              <h1 id="confirmation-title">Thanks, {confirmation.name.split(/\s+/)[0]}!</h1>
              <p className="confirmation-lede">
                Your order <strong>#{confirmation.orderId}</strong> has been placed. A confirmation
                has been sent to <strong>{confirmation.email}</strong>.
              </p>
              <dl className="order-summary">
                <div>
                  <dt>Items</dt>
                  <dd>
                    {confirmation.itemCount} {confirmation.itemCount === 1 ? "piece" : "pieces"}
                  </dd>
                </div>
                <div>
                  <dt>Total paid</dt>
                  <dd>{formatMoney(confirmation.total)}</dd>
                </div>
                <div>
                  <dt>Ship to</dt>
                  <dd>{confirmation.name}</dd>
                </div>
              </dl>
              <p className="fine-print">This is a simulated order — no payment was taken.</p>
              <button type="button" className="btn btn-primary" onClick={showCatalog}>
                Continue shopping
              </button>
            </div>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <p>Field Supply — practical goods for the long way round.</p>
          <p>All prices in USD.</p>
        </div>
      </footer>

      <ProductDialog product={selected} onClose={handleDialogClose} onAdd={addToCart} />
    </div>
  );
}

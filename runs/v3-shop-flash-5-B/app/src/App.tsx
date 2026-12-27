import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent, RefObject } from "react";
import rawProducts from "./products.json";
import { ProductGallery, assetUrl } from "./Gallery";
import "./styles.css";

type Category = "Mug" | "Bottle" | "Pack";
type Product = {
  id: string;
  name: string;
  category: Category;
  price: number;
  images: string[];
};

type CategoryFilter = "" | Category;
type SortOption = "" | "asc" | "desc";
type Theme = "system" | "light" | "dark";
type CartItem = { id: string; quantity: number };
type FormField = "name" | "email" | "address";
type CheckoutValues = Record<FormField, string>;
type TouchedMap = Record<FormField, boolean>;

type Order = {
  id: string;
  name: string;
  email: string;
  address: string;
  total: number;
  quantity: number;
};

const PRODUCTS = rawProducts as Product[];
const PRODUCT_BY_ID = new Map(PRODUCTS.map((product) => [product.id, product] as const));
const THEME_STORAGE_KEY = "field-supply-theme";
const EMAIL_PATTERN = /^(?!.*\.\.)[^\s@]+@(?:[^\s@.]+\.)+[^\s@.]{2,}$/;
const FIELD_ORDER: FormField[] = ["name", "email", "address"];
const EMPTY_FORM: CheckoutValues = { name: "", email: "", address: "" };
const EMPTY_TOUCHED: TouchedMap = { name: false, email: false, address: false };

let orderSequence = 0;

function createOrderId() {
  orderSequence += 1;
  return `FS-${String(1000 + orderSequence).padStart(4, "0")}`;
}

function formatUSD(value: number) {
  return `$${value.toFixed(2)}`;
}

function isCategory(value: string): value is Category {
  return value === "Mug" || value === "Bottle" || value === "Pack";
}

function isTheme(value: string | null): value is Theme {
  return value === "system" || value === "light" || value === "dark";
}

function readStoredTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") return stored;
  } catch {}
  return "system";
}

function applyThemeMeta(theme: Theme) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) meta.content = theme === "system" ? "light dark" : theme;
}

function getFieldError(field: FormField, values: CheckoutValues): string | null {
  if (field === "name") {
    return values.name.trim() ? null : "Enter your full name.";
  }
  if (field === "email") {
    const email = values.email.trim();
    if (!email) return "Enter your email address.";
    return EMAIL_PATTERN.test(email) ? null : "Enter a valid email address, like you@example.com.";
  }
  return values.address.trim() ? null : "Enter your shipping address.";
}

function validateCheckout(values: CheckoutValues): Record<FormField, string | null> {
  return {
    name: getFieldError("name", values),
    email: getFieldError("email", values),
    address: getFieldError("address", values),
  };
}

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="42" height="42" rx="11" fill="currentColor" />
      <circle cx="31.5" cy="13" r="4" fill="var(--surface)" />
      <path
        d="M8 31 17.5 18l6 7.5L27 21l9 10"
        fill="none"
        stroke="var(--surface)"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M8 34.5h28" fill="none" stroke="var(--surface)" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg className="cart-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M4.25 7.25h15.5l-1.4 11.1a2 2 0 0 1-2 1.75H7.65a2 2 0 0 1-2-1.75L4.25 7.25Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 7.5V6a3.5 3.5 0 0 1 7 0v1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function BagIcon() {
  return (
    <svg className="empty-bag" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path
        d="M14 21h36l-3 30a5 5 0 0 1-5 4.5H22a5 5 0 0 1-5-4.5L14 21Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M23 24v-5a9 9 0 0 1 18 0v5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path d="M25 36h14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg className="search-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle cx="8.75" cy="8.75" r="5.25" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="m12.75 12.75 3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function SelectArrow() {
  return (
    <svg className="select-arrow" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="m3.5 6 4.5 4.5L12.5 6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function App() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState<SortOption>("");
  const [theme, setTheme] = useState<Theme>(() => readStoredTheme());

  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  const [form, setForm] = useState<CheckoutValues>(EMPTY_FORM);
  const [touched, setTouched] = useState<TouchedMap>(EMPTY_TOUCHED);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [focusRequest, setFocusRequest] = useState<FormField | null>(null);
  const [removeFocus, setRemoveFocus] = useState<
    { kind: "empty" } | { kind: "line"; id: string } | null
  >(null);

  const detailsDialogRef = useRef<HTMLDialogElement>(null);
  const cartDialogRef = useRef<HTMLDialogElement>(null);
  const successHeadingRef = useRef<HTMLHeadingElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const addressInputRef = useRef<HTMLInputElement>(null);

  const query = search.trim().toLowerCase();
  const maxLimit = useMemo(() => {
    const trimmed = maxPrice.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }, [maxPrice]);

  const visibleProducts = useMemo(() => {
    const filtered = PRODUCTS.filter((product) => {
      const matchesSearch = !query || product.name.toLowerCase().includes(query);
      const matchesCategory = !category || product.category === category;
      const matchesMax = maxLimit === null || product.price <= maxLimit;
      return matchesSearch && matchesCategory && matchesMax;
    });

    if (sort === "asc") return filtered.sort((a, b) => a.price - b.price);
    if (sort === "desc") return filtered.sort((a, b) => b.price - a.price);
    return filtered;
  }, [query, category, maxLimit, sort]);

  const hasActiveFilters =
    search !== "" || category !== "" || maxPrice !== "" || sort !== "";

  const cartLines = useMemo(
    () =>
      cart.flatMap((item) => {
        const product = PRODUCT_BY_ID.get(item.id);
        return product ? [{ item, product }] : [];
      }),
    [cart],
  );
  const totalQuantity = cartLines.reduce((sum, line) => sum + line.item.quantity, 0);
  const total = cartLines.reduce((sum, line) => sum + line.item.quantity * line.product.price, 0);

  const fieldErrors = validateCheckout(form);
  const visibleErrors: Record<FormField, string | null> = {
    name: touched.name || submitAttempted ? fieldErrors.name : null,
    email: touched.email || submitAttempted ? fieldErrors.email : null,
    address: touched.address || submitAttempted ? fieldErrors.address : null,
  };
  const showErrorSummary = submitAttempted && FIELD_ORDER.some((field) => fieldErrors[field]);

  useEffect(() => {
    applyThemeMeta(theme);
  }, [theme]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== THEME_STORAGE_KEY) return;
      const nextTheme =
        event.key === THEME_STORAGE_KEY
          ? isTheme(event.newValue)
            ? event.newValue
            : "system"
          : readStoredTheme();
      applyThemeMeta(nextTheme);
      setTheme(nextTheme);
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => {
    const dialog = detailsDialogRef.current;
    if (!dialog) return;
    const handleClosed = () => setActiveProduct(null);
    dialog.addEventListener("close", handleClosed);
    return () => dialog.removeEventListener("close", handleClosed);
  }, []);

  useEffect(() => {
    const dialog = detailsDialogRef.current;
    if (!dialog) return;
    if (activeProduct && !dialog.open) {
      dialog.showModal();
    } else if (!activeProduct && dialog.open) {
      dialog.close();
    }
  }, [activeProduct]);

  useEffect(() => {
    const dialog = cartDialogRef.current;
    if (!dialog) return;
    const handleClosed = () => {
      setCartOpen(false);
      setOrder(null);
    };
    dialog.addEventListener("close", handleClosed);
    return () => dialog.removeEventListener("close", handleClosed);
  }, []);

  useEffect(() => {
    const dialog = cartDialogRef.current;
    if (!dialog) return;
    if (cartOpen && !dialog.open) {
      dialog.showModal();
    } else if (!cartOpen && dialog.open) {
      dialog.close();
    }
  }, [cartOpen]);

  useLayoutEffect(() => {
    if (!focusRequest) return;
    const refs: Record<FormField, RefObject<HTMLInputElement | null>> = {
      name: nameInputRef,
      email: emailInputRef,
      address: addressInputRef,
    };
    refs[focusRequest].current?.focus();
    setFocusRequest(null);
  }, [focusRequest]);

  useLayoutEffect(() => {
    if (order) successHeadingRef.current?.focus();
  }, [order]);

  useLayoutEffect(() => {
    if (!removeFocus) return;
    if (cartOpen) {
      const dialog = cartDialogRef.current;
      const selector =
        removeFocus.kind === "empty"
          ? ".cart-empty .secondary-button"
          : `[data-testid="line-${removeFocus.id}"] [data-testid="remove"]`;
      dialog?.querySelector<HTMLButtonElement>(selector)?.focus();
    }
    setRemoveFocus(null);
  }, [removeFocus, cartOpen]);

  const resetFilters = () => {
    setSearch("");
    setCategory("");
    setMaxPrice("");
    setSort("");
  };

  const handleThemeChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value;
    if (!isTheme(next)) return;
    applyThemeMeta(next);
    setTheme(next);
    try {
      if (next === "system") window.localStorage.removeItem(THEME_STORAGE_KEY);
      else window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {}
  };

  const handleCategoryChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value;
    setCategory(isCategory(next) ? next : "");
  };

  const handleSortChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value;
    if (next === "" || next === "asc" || next === "desc") setSort(next);
  };

  const openDetails = (product: Product) => {
    setActiveProduct(product);
  };

  const closeDetails = () => {
    const dialog = detailsDialogRef.current;
    if (dialog?.open) dialog.close();
    else setActiveProduct(null);
  };

  const addToCart = (productId: string) => {
    setCart((current) => {
      const existing = current.find((item) => item.id === productId);
      if (existing) {
        return current.map((item) =>
          item.id === productId ? { ...item, quantity: item.quantity + 1 } : item,
        );
      }
      return [...current, { id: productId, quantity: 1 }];
    });

    const dialog = detailsDialogRef.current;
    if (dialog?.open) dialog.close();
    else setActiveProduct(null);
  };

  const openCart = () => setCartOpen(true);

  const closeCart = () => {
    const dialog = cartDialogRef.current;
    if (dialog?.open) dialog.close();
    else {
      setCartOpen(false);
      setOrder(null);
    }
  };

  const increaseQuantity = (productId: string) => {
    setCart((current) =>
      current.map((item) =>
        item.id === productId ? { ...item, quantity: item.quantity + 1 } : item,
      ),
    );
  };

  const decreaseQuantity = (productId: string) => {
    setCart((current) =>
      current.map((item) =>
        item.id === productId
          ? { ...item, quantity: Math.max(1, item.quantity - 1) }
          : item,
      ),
    );
  };

  const removeItem = (productId: string) => {
    const remaining = cartLines.filter((line) => line.product.id !== productId);
    setCart((current) => current.filter((item) => item.id !== productId));
    if (remaining.length === 0) {
      setForm(EMPTY_FORM);
      setTouched(EMPTY_TOUCHED);
      setSubmitAttempted(false);
    }
    setRemoveFocus(
      remaining.length === 0
        ? { kind: "empty" }
        : { kind: "line", id: remaining[0].product.id },
    );
  };

  const handleFieldChange = (field: FormField, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleFieldBlur = (field: FormField) => {
    setTouched((current) => ({ ...current, [field]: true }));
  };

  const handlePlaceOrder = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitAttempted(true);

    const errors = validateCheckout(form);
    const firstInvalid = FIELD_ORDER.find((field) => errors[field]);
    if (firstInvalid) {
      setFocusRequest(firstInvalid);
      return;
    }

    if (totalQuantity === 0) return;

    setOrder({
      id: createOrderId(),
      name: form.name.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      total,
      quantity: totalQuantity,
    });
    setCart([]);
    setForm(EMPTY_FORM);
    setTouched(EMPTY_TOUCHED);
    setSubmitAttempted(false);
  };

  const renderField = (
    field: FormField,
    label: string,
    type: "text" | "email",
    hint: string,
    autoComplete: string,
    inputRef: RefObject<HTMLInputElement | null>,
    placeholder: string,
  ) => {
    const error = visibleErrors[field];
    const errorId = `checkout-${field}-error`;
    const hintId = `hint-${field}`;
    return (
      <div className="form-field">
        <label htmlFor={`checkout-${field}`}>{label}</label>
        <p className="field-hint" id={hintId} data-testid={hintId}>
          {hint}
        </p>
        <input
          ref={inputRef}
          id={`checkout-${field}`}
          name={field}
          type={type}
          className="text-input"
          data-testid={field}
          value={form[field]}
          onChange={(event) => handleFieldChange(field, event.target.value)}
          onBlur={() => handleFieldBlur(field)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          required
          aria-invalid={error ? "true" : "false"}
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        />
        {error && (
          <p className="field-error" id={errorId}>
            <span className="field-error-mark" aria-hidden="true">!</span>
            <span>{error}</span>
          </p>
        )}
      </div>
    );
  };

  return (
    <>
      <a className="skip-link" href="#catalog">
        Skip to catalog
      </a>

      <header className="site-header">
        <div className="page-shell header-inner">
          <div className="brand">
            <BrandMark />
            <div>
              <h1 className="brand-name">Field Supply</h1>
              <p className="brand-tag">Goods for the long way round</p>
            </div>
          </div>

          <div className="header-actions">
            <div className="theme-control">
              <label htmlFor="theme-select">Theme</label>
              <div className="select-control select-compact">
                <select
                  id="theme-select"
                  name="theme"
                  data-testid="theme"
                  value={theme}
                  onChange={handleThemeChange}
                >
                  <option value="system">System</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
                <SelectArrow />
              </div>
            </div>

            <button
              type="button"
              className="cart-button"
              data-testid="cart"
              onClick={openCart}
              aria-haspopup="dialog"
              aria-controls="cart-dialog"
              aria-describedby="cart-count-description"
            >
              <CartIcon />
              <span>Cart</span>
              <span className="cart-badge" data-testid="cart-count" aria-hidden="true">
                {totalQuantity}
              </span>
            </button>
            <span className="visually-hidden" id="cart-count-description">
              {totalQuantity} {totalQuantity === 1 ? "item" : "items"} in cart
            </span>
          </div>
        </div>
      </header>

      <main id="catalog">
        <div className="page-shell">
          <section className="intro" aria-labelledby="intro-title">
            <div>
              <p className="eyebrow">The field catalog · Issue 01</p>
              <h2 id="intro-title">Provisions for the long way round.</h2>
            </div>
            <p className="intro-copy">
              A working catalog of mugs, bottles, and packs. Every price is shown in whole
              US dollars, with no fees and no tax.
            </p>
          </section>

          <search className="filter-panel" aria-label="Product filters">
            <div className="filter-field filter-search">
              <label htmlFor="product-search">Search</label>
              <div className="search-control">
                <SearchIcon />
                <input
                  id="product-search"
                  name="search"
                  type="search"
                  data-testid="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by name"
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
            </div>

            <div className="filter-field">
              <label htmlFor="category-filter">Category</label>
              <div className="select-control">
                <select
                  id="category-filter"
                  name="category"
                  data-testid="category"
                  value={category}
                  onChange={handleCategoryChange}
                >
                  <option value="">All goods</option>
                  <option value="Mug">Mug</option>
                  <option value="Bottle">Bottle</option>
                  <option value="Pack">Pack</option>
                </select>
                <SelectArrow />
              </div>
            </div>

            <div className="filter-field">
              <label htmlFor="max-price">Max USD</label>
              <div className="money-control">
                <span className="money-prefix" aria-hidden="true">$</span>
                <input
                  id="max-price"
                  name="max"
                  type="number"
                  data-testid="max"
                  value={maxPrice}
                  onChange={(event) => setMaxPrice(event.target.value)}
                  placeholder="Any"
                  min="0"
                  step="1"
                  inputMode="numeric"
                />
              </div>
            </div>

            <div className="filter-field filter-sort">
              <label htmlFor="sort-order">Sort</label>
              <div className="select-control">
                <select
                  id="sort-order"
                  name="sort"
                  data-testid="sort"
                  value={sort}
                  onChange={handleSortChange}
                >
                  <option value="">File order</option>
                  <option value="asc">Low to high</option>
                  <option value="desc">High to low</option>
                </select>
                <SelectArrow />
              </div>
            </div>
          </search>

          <div className="results-bar">
            <p className="results-count" role="status" aria-live="polite">
              Showing <strong>{visibleProducts.length}</strong> of {PRODUCTS.length} goods
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                className="text-button"
                data-testid="clear-filters"
                onClick={resetFilters}
              >
                Reset filters
              </button>
            )}
          </div>

          {visibleProducts.length === 0 ? (
            <div className="empty-state" data-testid="empty">
              <div className="empty-mark" aria-hidden="true">
                <SearchIcon />
              </div>
              <h3>No goods in this clearing.</h3>
              <p>
                Try a shorter name, a wider category, or a higher maximum price. Clearing the
                filters brings all 300 goods back.
              </p>
              <button
                type="button"
                className="secondary-button"
                data-testid="empty-clear"
                onClick={resetFilters}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="product-grid">
              {visibleProducts.map((product) => (
                <article
                  key={product.id}
                  className="product-card"
                  data-testid={`card-${product.id}`}
                >
                  <img
                    className="card-media"
                    src={assetUrl(product.images[0])}
                    alt={`${product.name} — ${product.category}`}
                    width={400}
                    height={360}
                  />
                  <header className="card-header">
                    <p className="card-category">
                      {product.category} <span aria-hidden="true">·</span> No. {product.id}
                    </p>
                    <h3 id={`product-name-${product.id}`}>{product.name}</h3>
                  </header>
                  <footer className="card-footer">
                    <span className="card-price" data-testid="price">
                      {formatUSD(product.price)}
                    </span>
                    <button
                      type="button"
                      className="details-button"
                      data-testid="details"
                      onClick={() => openDetails(product)}
                      aria-describedby={`product-name-${product.id}`}
                    >
                      Details
                      <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                        <path d="M5 10h10M11 6l4 4-4 4" />
                      </svg>
                    </button>
                  </footer>
                </article>
              ))}
            </div>
          )}
        </div>
      </main>

      <footer className="site-footer">
        <div className="page-shell footer-inner">
          <p>
            <strong>Field Supply</strong> · A small catalog of sturdy goods.
          </p>
          <p>Whole-dollar prices in USD. No fees or tax.</p>
        </div>
      </footer>

      <dialog
        ref={detailsDialogRef}
        className="modal details-modal"
        data-testid="dialog"
        aria-labelledby={activeProduct ? "details-title" : undefined}
      >
        {activeProduct && (
          <div className="modal-card">
            <div className="modal-topbar">
              <p className="eyebrow">
                {activeProduct.category} <span aria-hidden="true">·</span> No. {activeProduct.id}
              </p>
              <button
                type="button"
                className="close-button"
                onClick={closeDetails}
              >
                Close
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <div className="details-layout">
              <ProductGallery
                key={activeProduct.id}
                name={activeProduct.name}
                images={activeProduct.images}
              />

              <div className="details-info">
                <p className="details-kicker">Field Supply goods</p>
                <h1 id="details-title">{activeProduct.name}</h1>
                <p className="details-price">{formatUSD(activeProduct.price)}</p>
                <p className="details-copy">
                  A dependable {activeProduct.category.toLowerCase()} for camp, commute, and
                  the long way round. Numbered {activeProduct.id} in the Field Supply catalog.
                </p>

                <dl className="details-facts">
                  <div>
                    <dt>Category</dt>
                    <dd>{activeProduct.category}</dd>
                  </div>
                  <div>
                    <dt>Item no.</dt>
                    <dd>{activeProduct.id}</dd>
                  </div>
                  <div>
                    <dt>Price</dt>
                    <dd>{formatUSD(activeProduct.price)} USD</dd>
                  </div>
                </dl>

                <button
                  type="button"
                  className="primary-button add-button"
                  data-testid="add"
                  onClick={() => addToCart(activeProduct.id)}
                >
                  Add to cart
                  <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                    <path d="M5 10h10M11 6l4 4-4 4" />
                  </svg>
                </button>
                <p className="fine-print">Adds one item. Adjust quantities any time in the cart.</p>
              </div>
            </div>
          </div>
        )}
      </dialog>

      <dialog
        ref={cartDialogRef}
        id="cart-dialog"
        className="modal cart-modal"
        aria-labelledby={cartOpen ? "cart-title" : undefined}
      >
        {cartOpen && (
        <div className="modal-card">
          <div className="modal-topbar cart-topbar">
            <div>
              <p className="eyebrow">Field Supply</p>
              <h1 id="cart-title">
                Your cart
                {!order && totalQuantity > 0 && (
                  <span className="cart-title-count"> ({totalQuantity})</span>
                )}
              </h1>
            </div>
            <button
              type="button"
              className="close-button"
              onClick={closeCart}
            >
              Close
              <span aria-hidden="true">×</span>
            </button>
          </div>

          <div className="cart-content">
            {order ? (
              <section className="order-success" data-testid="success" aria-labelledby="success-title">
                <div className="success-mark" aria-hidden="true">
                  <svg viewBox="0 0 24 24" focusable="false">
                    <path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <p className="eyebrow">Order {order.id}</p>
                <h2 id="success-title" ref={successHeadingRef} tabIndex={-1}>
                  Order confirmed
                </h2>
                <p className="success-lead">
                  Thanks, {order.name}. Your order is confirmed.
                </p>
                <dl className="success-details">
                  <div>
                    <dt>Items</dt>
                    <dd>{order.quantity}</dd>
                  </div>
                  <div>
                    <dt>Total</dt>
                    <dd>{formatUSD(order.total)} USD</dd>
                  </div>
                  <div>
                    <dt>Email</dt>
                    <dd>{order.email}</dd>
                  </div>
                  <div>
                    <dt>Ship to</dt>
                    <dd>{order.address}</dd>
                  </div>
                </dl>
                <p className="fine-print">
                  This is a simulated order confirmation. No payment was taken.
                </p>
                <button type="button" className="primary-button" onClick={closeCart}>
                  Continue shopping
                </button>
              </section>
            ) : cartLines.length === 0 ? (
              <div className="cart-empty" data-testid="cart-empty">
                <div className="empty-mark" aria-hidden="true">
                  <BagIcon />
                </div>
                <h2>Your cart is empty</h2>
                <p>Add a mug, bottle, or pack from the catalog and it will wait for you here.</p>
                <button type="button" className="secondary-button" onClick={closeCart}>
                  Continue shopping
                </button>
              </div>
            ) : (
              <div className="cart-layout">
                <section className="cart-items" aria-labelledby="cart-items-title">
                  <div className="cart-section-head">
                    <h2 id="cart-items-title">Items</h2>
                    <p>
                      {totalQuantity} {totalQuantity === 1 ? "item" : "items"}
                    </p>
                  </div>

                  <ul className="cart-lines">
                    {cartLines.map(({ item, product }) => {
                      const lineTotal = product.price * item.quantity;
                      return (
                        <li
                          key={product.id}
                          className="cart-line"
                          data-testid={`line-${product.id}`}
                        >
                          <img
                            className="cart-thumb"
                            src={assetUrl(product.images[0])}
                            alt=""
                            width={64}
                            height={58}
                          />
                          <div className="cart-line-body">
                            <div className="cart-line-head">
                              <div>
                                <h3 id={`cart-line-name-${product.id}`}>{product.name}</h3>
                                <p className="cart-unit">{formatUSD(product.price)} each</p>
                              </div>
                              <p className="cart-line-total">{formatUSD(lineTotal)}</p>
                            </div>
                            <div className="cart-line-actions">
                              <div className="qty-stepper" role="group" aria-label={`Quantity for ${product.name}`}>
                                <button
                                  type="button"
                                  className="qty-button"
                                  data-testid="minus"
                                  onClick={() => decreaseQuantity(product.id)}
                                  data-at-min={item.quantity <= 1 ? "true" : undefined}
                                  title={item.quantity <= 1 ? "Minimum quantity is 1" : undefined}
                                  aria-label={`Decrease quantity of ${product.name}`}
                                >
                                  <span aria-hidden="true">−</span>
                                </button>
                                <span className="qty-value" data-testid="qty">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  className="qty-button"
                                  data-testid="plus"
                                  onClick={() => increaseQuantity(product.id)}
                                  aria-label={`Increase quantity of ${product.name}`}
                                >
                                  <span aria-hidden="true">+</span>
                                </button>
                              </div>
                              <button
                                type="button"
                                className="remove-button"
                                data-testid="remove"
                                onClick={() => removeItem(product.id)}
                                aria-describedby={`cart-line-name-${product.id}`}
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="cart-total-row">
                    <div>
                      <p className="cart-total-label">Total</p>
                      <p className="cart-total-note">USD · no fees or tax</p>
                    </div>
                    <strong className="cart-total-value" data-testid="total">
                      {formatUSD(total)}
                    </strong>
                  </div>
                </section>

                <section className="checkout-panel" aria-labelledby="checkout-title">
                  <p className="eyebrow">Checkout</p>
                  <h2 id="checkout-title">Where should it go?</h2>
                  <p className="checkout-intro">
                    All three fields are required. This is a simulated checkout and no payment
                    details are collected.
                  </p>

                  <form
                    className="checkout-form"
                    noValidate
                    onSubmit={handlePlaceOrder}
                    aria-labelledby="checkout-title"
                  >
                    {showErrorSummary && (
                      <p className="form-alert" role="alert">
                        <span className="field-error-mark" aria-hidden="true">!</span>
                        <span>Please fix the highlighted fields before placing your order.</span>
                      </p>
                    )}

                    {renderField(
                      "name",
                      "Name",
                      "text",
                      "Use the name you want on the order.",
                      "name",
                      nameInputRef,
                      "e.g. Alex Rivera",
                    )}
                    {renderField(
                      "email",
                      "Email",
                      "email",
                      "For the order confirmation. Format: you@example.com.",
                      "email",
                      emailInputRef,
                      "you@example.com",
                    )}
                    {renderField(
                      "address",
                      "Address",
                      "text",
                      "Street, city, and postal code — wherever it should go.",
                      "street-address",
                      addressInputRef,
                      "e.g. 18 Field Road, Portland, OR 97205",
                    )}

                    <button type="submit" className="primary-button place-order-button" data-testid="submit">
                      <span>Place order</span>
                      <span className="button-amount" aria-hidden="true">{formatUSD(total)}</span>
                    </button>
                    <p className="fine-print">
                      Simulated order only. No payment is taken and nothing is shipped.
                    </p>
                  </form>
                </section>
              </div>
            )}
          </div>
        </div>
        )}
      </dialog>
    </>
  );
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, MouseEvent as ReactMouseEvent, TouchEvent as ReactTouchEvent } from "react";
import productsData from "./products.json";
import "./styles.css";

type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  images: string[];
};

type ThemePreference = "system" | "light" | "dark";
type SortMode = "featured" | "asc" | "desc";
type View = "shop" | "cart";
type CartItem = { id: string; qty: number };
type CheckoutField = "name" | "email" | "address";
type OrderConfirmation = { name: string; total: number; orderId: string };

const products = productsData as Product[];
const productsById = new Map(products.map((product) => [product.id, product]));
const THEME_STORAGE_KEY = "field-supply-theme";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function formatMoney(amount: number): string {
  return `$${amount}`;
}

function imageUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

function readStoredTheme(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") {
      return stored;
    }
  } catch {
    return "system";
  }
  return "system";
}

function getSystemDark(): boolean {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

function validateCheckout(values: Record<CheckoutField, string>): Partial<Record<CheckoutField, string>> {
  const errors: Partial<Record<CheckoutField, string>> = {};
  if (!values.name.trim()) {
    errors.name = "Name is required.";
  }
  if (!values.email.trim()) {
    errors.email = "Email is required.";
  } else if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = "Enter a valid email address, like name@example.com.";
  }
  if (!values.address.trim()) {
    errors.address = "Address is required.";
  }
  return errors;
}

function ProductCard({
  product,
  onOpen,
}: {
  product: Product;
  onOpen: (product: Product, trigger: HTMLElement | null) => void;
}) {
  const handleCardClick = (event: ReactMouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("button")) {
      return;
    }
    const trigger = event.currentTarget.querySelector<HTMLElement>('[data-testid="details"]');
    onOpen(product, trigger);
  };

  return (
    <article
      className="product-card"
      data-testid={`card-${product.id}`}
      onClick={handleCardClick}
    >
      <div className="card-media">
        <img src={imageUrl(product.images[0])} alt={product.name} width={400} height={360} />
      </div>
      <div className="card-body">
        <h3 className="card-name">{product.name}</h3>
        <p className="card-category">{product.category}</p>
        <div className="card-foot">
          <span className="card-price" data-testid="price">
            {formatMoney(product.price)}
          </span>
          <button
            type="button"
            className="details-btn"
            data-testid="details"
            aria-label={`Details for ${product.name}`}
            onClick={(event) => onOpen(product, event.currentTarget)}
          >
            Details
          </button>
        </div>
      </div>
    </article>
  );
}

function ProductDialog({
  product,
  triggerRef,
  onClose,
  onAdd,
}: {
  product: Product;
  triggerRef: { current: HTMLElement | null };
  onClose: () => void;
  onAdd: (id: string) => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const touchStartX = useRef<number | null>(null);
  const [imageIndex, setImageIndex] = useState(0);
  const imageCount = product.images.length;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = triggerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") {
        return;
      }
      const root = dialogRef.current;
      if (!root) {
        return;
      }
      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);

      if (focusable.length === 0) {
        event.preventDefault();
        root.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || active === root || !root.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || active === root || !root.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus && document.contains(previousFocus)) {
        previousFocus.focus();
      }
    };
  }, []);

  const showPrevious = () => setImageIndex((index) => (index - 1 + imageCount) % imageCount);
  const showNext = () => setImageIndex((index) => (index + 1) % imageCount);

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    const start = touchStartX.current;
    touchStartX.current = null;
    if (start === null) {
      return;
    }
    const end = event.changedTouches[0]?.clientX;
    if (end === undefined) {
      return;
    }
    const delta = end - start;
    if (Math.abs(delta) < 40) {
      return;
    }
    if (delta < 0) {
      showNext();
    } else {
      showPrevious();
    }
  };

  const handleOverlayMouseDown = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onCloseRef.current();
    }
  };

  return (
    <div className="modal-overlay" onMouseDown={handleOverlayMouseDown}>
      <div
        className="product-dialog"
        data-testid="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`dialog-title-${product.id}`}
        tabIndex={-1}
        ref={dialogRef}
      >
        <button
          type="button"
          className="dialog-close"
          aria-label="Close details"
          onClick={onClose}
        >
          ×
        </button>
        <div className="dialog-gallery">
          <div
            className="carousel-media"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={() => {
              touchStartX.current = null;
            }}
          >
            <img
              src={imageUrl(product.images[imageIndex])}
              alt={`${product.name}, image ${imageIndex + 1} of ${imageCount}`}
              data-testid="photo"
              width={400}
              height={360}
              draggable={false}
            />
          </div>
          <div className="carousel-controls">
            <button
              type="button"
              className="carousel-btn"
              data-testid="prev"
              aria-label={`Previous image of ${product.name}`}
              onClick={showPrevious}
            >
              ← Previous
            </button>
            <span className="carousel-count" aria-live="polite">
              {imageIndex + 1} / {imageCount}
            </span>
            <button
              type="button"
              className="carousel-btn"
              data-testid="next"
              aria-label={`Next image of ${product.name}`}
              onClick={showNext}
            >
              Next →
            </button>
          </div>
        </div>
        <div className="dialog-info">
          <span className="dialog-category">{product.category}</span>
          <h2 className="dialog-title" id={`dialog-title-${product.id}`}>
            {product.name}
          </h2>
          <p className="dialog-price">{formatMoney(product.price)}</p>
          <p className="dialog-desc">
            A dependable {product.category.toLowerCase()} for everyday use at home, on the trail, or
            at camp. Whole-dollar price in USD.
          </p>
          <button
            type="button"
            className="add-btn"
            data-testid="add"
            onClick={() => onAdd(product.id)}
          >
            Add to cart
          </button>
        </div>
      </div>
    </div>
  );
}

function CheckoutForm({
  total,
  onSuccess,
}: {
  total: number;
  onSuccess: (name: string, total: number) => void;
}) {
  const [values, setValues] = useState<Record<CheckoutField, string>>({
    name: "",
    email: "",
    address: "",
  });
  const [touched, setTouched] = useState<Record<CheckoutField, boolean>>({
    name: false,
    email: false,
    address: false,
  });
  const [submitted, setSubmitted] = useState(false);
  const fieldRefs = {
    name: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    address: useRef<HTMLInputElement>(null),
  };
  const errors = validateCheckout(values);
  const hasErrors = Object.keys(errors).length > 0;

  const showError = (field: CheckoutField) => (submitted || touched[field]) && errors[field];

  const handleChange = (field: CheckoutField, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
  };

  const handleBlur = (field: CheckoutField) => {
    setTouched((current) => ({ ...current, [field]: true }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateCheckout(values);
    setSubmitted(true);
    setTouched({ name: true, email: true, address: true });
    const firstInvalid = (["name", "email", "address"] as CheckoutField[]).find(
      (field) => nextErrors[field],
    );
    if (firstInvalid) {
      fieldRefs[firstInvalid].current?.focus();
      return;
    }
    onSuccess(values.name.trim(), total);
  };

  return (
    <form className="checkout" noValidate onSubmit={handleSubmit}>
      <h3>Checkout</h3>
      {submitted && hasErrors ? (
        <p className="form-alert" role="alert">
          Please fix the highlighted fields.
        </p>
      ) : null}

      <div className="form-field">
        <label htmlFor="checkout-name">Name</label>
        <input
          id="checkout-name"
          name="name"
          type="text"
          autoComplete="name"
          required
          data-testid="name"
          ref={fieldRefs.name}
          value={values.name}
          aria-invalid={showError("name") ? "true" : "false"}
          aria-describedby="hint-name"
          onChange={(event) => handleChange("name", event.target.value)}
          onBlur={() => handleBlur("name")}
        />
        <p
          id="hint-name"
          data-testid="hint-name"
          className={showError("name") ? "hint hint-error" : "hint"}
        >
          {showError("name") ? errors.name : "Enter your full name as it should appear on the order."}
        </p>
      </div>

      <div className="form-field">
        <label htmlFor="checkout-email">Email</label>
        <input
          id="checkout-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          data-testid="email"
          ref={fieldRefs.email}
          value={values.email}
          aria-invalid={showError("email") ? "true" : "false"}
          aria-describedby="hint-email"
          onChange={(event) => handleChange("email", event.target.value)}
          onBlur={() => handleBlur("email")}
        />
        <p
          id="hint-email"
          data-testid="hint-email"
          className={showError("email") ? "hint hint-error" : "hint"}
        >
          {showError("email")
            ? errors.email
            : "We'll send your confirmation to an address like name@example.com."}
        </p>
      </div>

      <div className="form-field">
        <label htmlFor="checkout-address">Address</label>
        <input
          id="checkout-address"
          name="address"
          type="text"
          autoComplete="street-address"
          required
          data-testid="address"
          ref={fieldRefs.address}
          value={values.address}
          aria-invalid={showError("address") ? "true" : "false"}
          aria-describedby="hint-address"
          onChange={(event) => handleChange("address", event.target.value)}
          onBlur={() => handleBlur("address")}
        />
        <p
          id="hint-address"
          data-testid="hint-address"
          className={showError("address") ? "hint hint-error" : "hint"}
        >
          {showError("address") ? errors.address : "Street, city, and postal code."}
        </p>
      </div>

      <button type="submit" className="checkout-submit" data-testid="submit">
        Place order · {formatMoney(total)}
      </button>
    </form>
  );
}

function SuccessPanel({
  confirmation,
  onContinue,
}: {
  confirmation: OrderConfirmation;
  onContinue: () => void;
}) {
  const panelRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    panelRef.current?.focus();
  }, []);

  return (
    <section
      className="success-panel"
      data-testid="success"
      role="status"
      aria-live="polite"
      tabIndex={-1}
      ref={panelRef}
    >
      <span className="success-badge">Order confirmed</span>
      <h2>Thank you, {confirmation.name}!</h2>
      <p>
        Your order <strong>#{confirmation.orderId}</strong> for{" "}
        <strong>{formatMoney(confirmation.total)}</strong> has been placed.
      </p>
      <p className="success-note">
        This is a simulated order. No payment was taken and nothing will ship.
      </p>
      <button type="button" className="btn btn-primary" onClick={onContinue}>
        Continue shopping
      </button>
    </section>
  );
}

function CartView({
  cart,
  total,
  confirmation,
  onPlus,
  onMinus,
  onRemove,
  onContinue,
  onSuccess,
}: {
  cart: CartItem[];
  total: number;
  confirmation: OrderConfirmation | null;
  onPlus: (id: string) => void;
  onMinus: (id: string) => void;
  onRemove: (id: string) => void;
  onContinue: () => void;
  onSuccess: (name: string, total: number) => void;
}) {
  const isEmpty = cart.length === 0;

  return (
    <section className="cart-view" aria-labelledby="cart-heading">
      <div className="cart-title-row">
        <h2 id="cart-heading">Your cart</h2>
        {!confirmation ? (
          <button type="button" className="btn btn-secondary" onClick={onContinue}>
            Continue shopping
          </button>
        ) : null}
      </div>

      {confirmation ? (
        <SuccessPanel confirmation={confirmation} onContinue={onContinue} />
      ) : isEmpty ? (
        <div className="cart-empty-panel">
          <p data-testid="cart-empty">Your cart is empty.</p>
          <button type="button" className="btn btn-primary" onClick={onContinue}>
            Browse products
          </button>
        </div>
      ) : (
        <div className="cart-layout">
          <div className="cart-items" aria-label="Cart items">
            {cart.map((item) => {
              const product = productsById.get(item.id);
              if (!product) {
                return null;
              }
              const lineTotal = product.price * item.qty;
              return (
                <div className="cart-line" data-testid={`line-${product.id}`} key={product.id}>
                  <img
                    className="cart-thumb"
                    src={imageUrl(product.images[0])}
                    alt={product.name}
                    width={64}
                    height={64}
                  />
                  <div className="line-info">
                    <h3 className="line-name">{product.name}</h3>
                    <p className="line-meta">
                      {product.category} · {formatMoney(product.price)} each
                    </p>
                  </div>
                  <div className="line-actions">
                    <div
                      className="qty-control"
                      role="group"
                      aria-label={`Quantity for ${product.name}`}
                    >
                      <button
                        type="button"
                        className="qty-btn"
                        data-testid="minus"
                        aria-label={`Decrease quantity of ${product.name}`}
                        onClick={() => onMinus(product.id)}
                      >
                        −
                      </button>
                      <span className="qty-value" data-testid="qty">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        className="qty-btn"
                        data-testid="plus"
                        aria-label={`Increase quantity of ${product.name}`}
                        onClick={() => onPlus(product.id)}
                      >
                        +
                      </button>
                    </div>
                    <span className="line-subtotal" aria-label={`Line total ${formatMoney(lineTotal)}`}>
                      {formatMoney(lineTotal)}
                    </span>
                    <button
                      type="button"
                      className="remove-btn"
                      data-testid="remove"
                      aria-label={`Remove ${product.name} from cart`}
                      onClick={() => onRemove(product.id)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <aside className="cart-summary" aria-label="Order summary">
            <div className="total-row">
              <span>Total</span>
              <span className="total-amount" data-testid="total">
                {formatMoney(total)}
              </span>
            </div>
            <p className="summary-note">Whole-dollar prices in USD. No fees or tax.</p>
            <CheckoutForm total={total} onSuccess={onSuccess} />
          </aside>
        </div>
      )}
    </section>
  );
}

export default function App() {
  const [theme, setTheme] = useState<ThemePreference>(readStoredTheme);
  const [systemDark, setSystemDark] = useState<boolean>(getSystemDark);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("featured");
  const [view, setView] = useState<View>("shop");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null>(null);
  const dialogTriggerRef = useRef<HTMLElement | null>(null);
  const orderCounter = useRef(1000);

  const resolvedTheme = theme === "system" ? (systemDark ? "dark" : "light") : theme;

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    let mediaQuery: MediaQueryList;
    try {
      mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    } catch {
      return;
    }
    setSystemDark(mediaQuery.matches);
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemDark(event.matches);
    };
    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", handleChange);
      return () => mediaQuery.removeEventListener("change", handleChange);
    }
    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) {
        return;
      }
      if (event.newValue === "light" || event.newValue === "dark" || event.newValue === "system") {
        setTheme(event.newValue);
      } else if (event.newValue === null) {
        setTheme("system");
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const handleThemeChange = (value: ThemePreference) => {
    setTheme(value);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, value);
    } catch {
      setTheme(value);
    }
  };

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const hasMax = maxPrice.trim() !== "" && Number.isFinite(Number(maxPrice));
    const maxValue = hasMax ? Number(maxPrice) : null;

    const filtered = products.filter((product) => {
      if (query && !product.name.toLowerCase().includes(query)) {
        return false;
      }
      if (category && product.category !== category) {
        return false;
      }
      if (maxValue !== null && product.price > maxValue) {
        return false;
      }
      return true;
    });

    if (sortMode === "asc") {
      return [...filtered].sort((a, b) => a.price - b.price);
    }
    if (sortMode === "desc") {
      return [...filtered].sort((a, b) => b.price - a.price);
    }
    return filtered;
  }, [search, category, maxPrice, sortMode]);

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const total = cart.reduce((sum, item) => {
    const product = productsById.get(item.id);
    return product ? sum + product.price * item.qty : sum;
  }, 0);

  const openDetails = (product: Product, trigger: HTMLElement | null) => {
    dialogTriggerRef.current = trigger;
    setSelectedProduct(product);
  };

  const closeDetails = () => {
    setSelectedProduct(null);
  };

  const addToCart = (id: string) => {
    setConfirmation(null);
    setCart((current) => {
      const existing = current.find((item) => item.id === id);
      if (existing) {
        return current.map((item) =>
          item.id === id ? { ...item, qty: item.qty + 1 } : item,
        );
      }
      return [...current, { id, qty: 1 }];
    });
  };

  const handleDialogAdd = (id: string) => {
    addToCart(id);
    setView("shop");
    setSelectedProduct(null);
  };

  const increaseQty = (id: string) => {
    setCart((current) =>
      current.map((item) => (item.id === id ? { ...item, qty: item.qty + 1 } : item)),
    );
  };

  const decreaseQty = (id: string) => {
    setCart((current) =>
      current
        .map((item) => (item.id === id ? { ...item, qty: item.qty - 1 } : item))
        .filter((item) => item.qty > 0),
    );
  };

  const removeItem = (id: string) => {
    setCart((current) => current.filter((item) => item.id !== id));
  };

  const goToShop = () => {
    setConfirmation(null);
    setView("shop");
  };

  const handleOrderSuccess = (name: string, orderTotal: number) => {
    orderCounter.current += 1;
    setConfirmation({
      name,
      total: orderTotal,
      orderId: `FS-${orderCounter.current}`,
    });
    setCart([]);
  };

  const handleContinueFromConfirmation = () => {
    setConfirmation(null);
    setView("shop");
  };

  const clearFilters = () => {
    setSearch("");
    setCategory("");
    setMaxPrice("");
  };

  return (
    <div className="app">
      <header className="site-header">
        <div className="header-inner">
          <h1 className="brand-heading">
            <button type="button" className="brand" onClick={goToShop}>
              <span className="brand-mark" aria-hidden="true">
                FS
              </span>
              <span className="brand-text">
                <span className="brand-name">Field Supply</span>
                <span className="brand-tag">Goods for the outdoors</span>
              </span>
            </button>
          </h1>
          <div className="header-controls">
            <label className="theme-field" htmlFor="theme-select">
              <span>Theme</span>
              <select
                id="theme-select"
                data-testid="theme"
                value={theme}
                onChange={(event) => handleThemeChange(event.target.value as ThemePreference)}
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <button
              type="button"
              className="cart-btn"
              data-testid="cart"
              aria-label={`Cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}`}
              onClick={() => setView("cart")}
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
        {view === "shop" ? (
          <section className="catalog" aria-label="Product catalog">
            <div className="filters">
              <div className="field filter-search">
                <label className="field-label" htmlFor="search-input">
                  Search
                </label>
                <input
                  id="search-input"
                  type="search"
                  data-testid="search"
                  placeholder="Search by product name"
                  autoComplete="off"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <div className="field filter-category">
                <label className="field-label" htmlFor="category-select">
                  Category
                </label>
                <select
                  id="category-select"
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
              <div className="field filter-max">
                <label className="field-label" htmlFor="max-input">
                  Max USD
                </label>
                <input
                  id="max-input"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  data-testid="max"
                  placeholder="No limit"
                  value={maxPrice}
                  onChange={(event) => setMaxPrice(event.target.value)}
                />
              </div>
              <div className="field filter-sort">
                <label className="field-label" htmlFor="sort-select">
                  Sort
                </label>
                <select
                  id="sort-select"
                  data-testid="sort"
                  value={sortMode}
                  onChange={(event) => setSortMode(event.target.value as SortMode)}
                >
                  <option value="featured">Featured</option>
                  <option value="asc">Price: low to high</option>
                  <option value="desc">Price: high to low</option>
                </select>
              </div>
            </div>

            <div className="catalog-bar">
              <p aria-live="polite">
                Showing {filteredProducts.length} of {products.length} products
              </p>
              {search || category || maxPrice ? (
                <button type="button" className="clear-inline" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : null}
            </div>

            {filteredProducts.length === 0 ? (
              <div className="empty-wrap">
                <div className="empty-state" data-testid="empty">
                  <span className="empty-mark" aria-hidden="true">
                    0
                  </span>
                  <h2>No products found</h2>
                  <p>Try a different name, another category, or a higher max price.</p>
                  <button type="button" className="btn btn-primary" onClick={clearFilters}>
                    Clear filters
                  </button>
                </div>
              </div>
            ) : (
              <div className="product-grid">
                {filteredProducts.map((product) => (
                  <ProductCard key={product.id} product={product} onOpen={openDetails} />
                ))}
              </div>
            )}
          </section>
        ) : (
          <CartView
            cart={cart}
            total={total}
            confirmation={confirmation}
            onPlus={increaseQty}
            onMinus={decreaseQty}
            onRemove={removeItem}
            onContinue={
              confirmation ? handleContinueFromConfirmation : goToShop
            }
            onSuccess={handleOrderSuccess}
          />
        )}
      </main>

      {selectedProduct ? (
        <ProductDialog
          key={selectedProduct.id}
          product={selectedProduct}
          triggerRef={dialogTriggerRef}
          onClose={closeDetails}
          onAdd={handleDialogAdd}
        />
      ) : null}
    </div>
  );
}

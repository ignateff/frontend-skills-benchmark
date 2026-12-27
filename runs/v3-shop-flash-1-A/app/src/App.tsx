import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from "react";
import productsData from "./products.json";
import "./styles.css";

type Category = "Mug" | "Bottle" | "Pack";
type Product = {
  id: string;
  name: string;
  category: Category;
  price: number;
  images: string[];
};
type CartItem = { product: Product; qty: number };
type ThemeChoice = "system" | "light" | "dark";
type SortOrder = "asc" | "desc";
type View = "catalog" | "cart";
type CheckoutField = "name" | "email" | "address";
type CheckoutErrors = Partial<Record<CheckoutField, string>>;

const products = productsData as Product[];
const THEME_STORAGE_KEY = "field-supply-theme";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const asset = (path: string) => path;
const formatMoney = (amount: number) => `$${amount.toFixed(2)}`;

function getStoredTheme(): ThemeChoice {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "system" || stored === "light" || stored === "dark") {
      return stored;
    }
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
  return "system";
}

function getSystemPrefersDark(): boolean {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)").matches
    : false;
}

function useTheme() {
  const [theme, setTheme] = useState<ThemeChoice>(getStoredTheme);
  const [systemDark, setSystemDark] = useState<boolean>(getSystemPrefersDark);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    setSystemDark(mediaQuery.matches);
    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", handleChange);
      return () => mediaQuery.removeEventListener("change", handleChange);
    }
    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const next = event.newValue;
      setTheme(next === "light" || next === "dark" || next === "system" ? next : "system");
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures; the in-memory choice still applies.
    }
  }, [theme]);

  const resolvedTheme = theme === "system" ? (systemDark ? "dark" : "light") : theme;

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);

  return { theme, setTheme };
}

function ProductCard({
  product,
  onOpenDetails,
}: {
  product: Product;
  onOpenDetails: (product: Product, opener: HTMLButtonElement) => void;
}) {
  return (
    <article className="product-card" data-testid={`card-${product.id}`}>
      <div className="product-media">
        <img
          src={asset(product.images[0])}
          alt={product.name}
          width={400}
          height={360}
          draggable={false}
        />
      </div>
      <div className="product-info">
        <p className="product-category">{product.category}</p>
        <h3 className="product-name">{product.name}</h3>
        <p className="product-price" data-testid="price">
          {formatMoney(product.price)}
        </p>
        <button
          type="button"
          className="btn btn-secondary"
          data-testid="details"
          onClick={(event) => onOpenDetails(product, event.currentTarget)}
        >
          Details
        </button>
      </div>
    </article>
  );
}

function Catalog({
  items,
  search,
  category,
  maxPrice,
  sort,
  onSearch,
  onCategory,
  onMaxPrice,
  onSort,
  onClearFilters,
  onOpenDetails,
}: {
  items: Product[];
  search: string;
  category: string;
  maxPrice: string;
  sort: SortOrder;
  onSearch: (value: string) => void;
  onCategory: (value: string) => void;
  onMaxPrice: (value: string) => void;
  onSort: (value: SortOrder) => void;
  onClearFilters: () => void;
  onOpenDetails: (product: Product, opener: HTMLButtonElement) => void;
}) {
  const hasActiveFilters = search !== "" || category !== "" || maxPrice !== "";

  return (
    <section className="catalog" aria-labelledby="catalog-heading">
      <div className="catalog-intro">
        <div>
          <p className="eyebrow">Everyday goods</p>
          <h2 id="catalog-heading" className="section-title">
            Shop the field collection
          </h2>
        </div>
        <p className="catalog-note">Mugs, bottles and packs. Whole-dollar prices, no fees or tax.</p>
      </div>

      <div className="catalog-controls" role="search" aria-label="Filter products">
        <div className="field field-search">
          <label htmlFor="search">Search</label>
          <input
            id="search"
            data-testid="search"
            type="search"
            value={search}
            onChange={(event: ChangeEvent<HTMLInputElement>) => onSearch(event.target.value)}
            placeholder="Search by name"
            autoComplete="off"
          />
        </div>
        <div className="field">
          <label htmlFor="category">Category</label>
          <select
            id="category"
            data-testid="category"
            value={category}
            onChange={(event: ChangeEvent<HTMLSelectElement>) => onCategory(event.target.value)}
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
            min="0"
            step="1"
            inputMode="numeric"
            value={maxPrice}
            onChange={(event: ChangeEvent<HTMLInputElement>) => onMaxPrice(event.target.value)}
            placeholder="Any"
          />
        </div>
        <div className="field">
          <label htmlFor="sort">Sort</label>
          <select
            id="sort"
            data-testid="sort"
            value={sort}
            onChange={(event: ChangeEvent<HTMLSelectElement>) => onSort(event.target.value as SortOrder)}
            onInput={(event) => onSort(event.currentTarget.value as SortOrder)}
          >
            <option value="asc">Price: low to high</option>
            <option value="desc">Price: high to low</option>
          </select>
        </div>
        <button
          type="button"
          className="btn btn-ghost clear-filters"
          onClick={onClearFilters}
          disabled={!hasActiveFilters}
        >
          Clear filters
        </button>
      </div>

      <div className="catalog-meta">
        <p className="result-count" aria-live="polite">
          Showing {items.length} of {products.length} products
        </p>
      </div>

      {items.length === 0 ? (
        <div className="empty-state" data-testid="empty" role="status">
          <h3>No products match those filters</h3>
          <p>Try a different search term, category, or maximum price.</p>
          <button type="button" className="btn btn-primary" onClick={onClearFilters}>
            Reset filters
          </button>
        </div>
      ) : (
        <div className="product-grid">
          {items.map((product) => (
            <ProductCard key={product.id} product={product} onOpenDetails={onOpenDetails} />
          ))}
        </div>
      )}
    </section>
  );
}

function ProductDialog({
  product,
  onClose,
  onAdd,
}: {
  product: Product;
  onClose: () => void;
  onAdd: () => void;
}) {
  const [photoIndex, setPhotoIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number; id: number } | null>(null);
  const gestureHandledRef = useRef(false);
  const imageCount = product.images.length;

  const showNext = useCallback(() => {
    setPhotoIndex((index) => (index + 1) % imageCount);
  }, [imageCount]);

  const showPrevious = useCallback(() => {
    setPhotoIndex((index) => (index - 1 + imageCount) % imageCount);
  }, [imageCount]);

  const handleSwipe = useCallback(
    (deltaX: number, deltaY: number) => {
      if (Math.abs(deltaX) < 30 || Math.abs(deltaX) <= Math.abs(deltaY)) return;
      if (deltaX < 0) showNext();
      else showPrevious();
    },
    [showNext, showPrevious],
  );

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    gestureHandledRef.current = false;
    const touch = event.touches[0];
    if (touch) touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (gestureHandledRef.current) {
      gestureHandledRef.current = false;
      return;
    }
    const touch = event.changedTouches[0];
    if (!start || !touch) return;
    gestureHandledRef.current = true;
    handleSwipe(touch.clientX - start.x, touch.clientY - start.y);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button")) return;
    gestureHandledRef.current = false;
    pointerStartRef.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is a progressive enhancement for swipe handling.
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || start.id !== event.pointerId) return;
    if (gestureHandledRef.current) {
      gestureHandledRef.current = false;
      return;
    }
    gestureHandledRef.current = true;
    handleSwipe(event.clientX - start.x, event.clientY - start.y);
  };

  useEffect(() => {
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        showNext();
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        showPrevious();
        return;
      }
      if (event.key !== "Tab") return;

      const root = dialogRef.current;
      if (!root) return;
      const focusable = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => element.getClientRects().length > 0 && !element.hasAttribute("disabled"),
      );
      if (focusable.length === 0) {
        event.preventDefault();
        root.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const inside = active !== null && active !== root && root.contains(active);

      if (!inside) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown, true);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, showNext, showPrevious]);

  return (
    <div
      className="dialog-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="dialog-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        data-testid="dialog"
        ref={dialogRef}
        tabIndex={-1}
      >
        <div className="dialog-header">
          <div>
            <p className="dialog-category">{product.category}</p>
            <h2 id="dialog-title" className="dialog-title">
              {product.name}
            </h2>
          </div>
          <button
            type="button"
            className="icon-button"
            ref={closeButtonRef}
            onClick={onClose}
            aria-label="Close product details"
          >
            ×
          </button>
        </div>

        <div className="dialog-body">
          <div
            className="gallery"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={() => {
              touchStartRef.current = null;
            }}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => {
              pointerStartRef.current = null;
            }}
          >
            <img
              className="gallery-photo"
              data-testid="photo"
              src={asset(product.images[photoIndex])}
              alt={`${product.name}, image ${photoIndex + 1} of ${imageCount}`}
              draggable={false}
            />
            <div className="gallery-controls">
              <button
                type="button"
                className="btn btn-secondary gallery-button"
                data-testid="prev"
                onClick={showPrevious}
              >
                Previous
              </button>
              <span className="gallery-counter" aria-live="polite">
                {photoIndex + 1} / {imageCount}
              </span>
              <button
                type="button"
                className="btn btn-secondary gallery-button"
                data-testid="next"
                onClick={showNext}
              >
                Next
              </button>
            </div>
          </div>

          <div className="dialog-info">
            <p className="dialog-price">{formatMoney(product.price)}</p>
            <p className="dialog-description">
              A dependable {product.category.toLowerCase()} for everyday use. Whole-dollar pricing with no
              extra fees or tax.
            </p>
            <p className="dialog-hint">Swipe the photo on touch screens, or use Previous and Next.</p>
            <button type="button" className="btn btn-primary btn-add" data-testid="add" onClick={onAdd}>
              Add to cart
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CartView({
  cart,
  total,
  onIncrease,
  onDecrease,
  onRemove,
  onContinue,
  onPlaceOrder,
}: {
  cart: CartItem[];
  total: number;
  onIncrease: (id: string) => void;
  onDecrease: (id: string) => void;
  onRemove: (id: string) => void;
  onContinue: () => void;
  onPlaceOrder: () => void;
}) {
  const [form, setForm] = useState<Record<CheckoutField, string>>({
    name: "",
    email: "",
    address: "",
  });
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [confirmation, setConfirmation] = useState<{ name: string; total: number } | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);

  const updateField = (field: CheckoutField, value: string) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: CheckoutErrors = {};
    const name = form.name.trim();
    const email = form.email.trim();
    const address = form.address.trim();

    if (!name) nextErrors.name = "Enter your full name.";
    if (!email) nextErrors.email = "Enter your email address.";
    else if (!EMAIL_PATTERN.test(email)) nextErrors.email = "Enter a valid email address, like name@example.com.";
    if (!address) nextErrors.address = "Enter your shipping address.";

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

    setConfirmation({ name, total });
    onPlaceOrder();
    setForm({ name: "", email: "", address: "" });
  };

  const describedBy = (field: CheckoutField) =>
    `hint-${field}${errors[field] ? ` error-${field}` : ""}`;

  return (
    <section className="cart-view" aria-labelledby="cart-heading">
      <div className="cart-header">
        <div>
          <p className="eyebrow">Your order</p>
          <h2 id="cart-heading" className="section-title">
            Your cart
          </h2>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onContinue}>
          Continue shopping
        </button>
      </div>

      {confirmation && (
        <div className="success-panel" data-testid="success" role="status" aria-live="polite">
          <h3>Order confirmed</h3>
          <p>
            Thanks, {confirmation.name}. Your simulated order for {formatMoney(confirmation.total)} is
            confirmed. No payment was taken.
          </p>
        </div>
      )}

      {cart.length === 0 ? (
        <>
          <div className="cart-empty" data-testid="cart-empty" role="status">
            <h3>Your cart is empty</h3>
            <p>Add a mug, bottle, or pack from the catalog to get started.</p>
            <button type="button" className="btn btn-primary" onClick={onContinue}>
              Browse products
            </button>
          </div>
          <div className="cart-summary">
            <span>Total</span>
            <span data-testid="total">{formatMoney(0)}</span>
          </div>
        </>
      ) : (
        <div className="cart-layout">
          <div className="cart-items-column">
            <ul className="cart-lines" aria-label="Cart items">
              {cart.map(({ product, qty }) => (
                <li className="cart-line" data-testid={`line-${product.id}`} key={product.id}>
                  <img
                    className="cart-thumb"
                    src={asset(product.images[0])}
                    alt={product.name}
                    width={64}
                    height={58}
                  />
                  <div className="cart-line-info">
                    <h3>{product.name}</h3>
                    <p className="cart-unit">{formatMoney(product.price)} each</p>
                  </div>
                  <div className="qty-controls" role="group" aria-label={`Quantity for ${product.name}`}>
                    <button
                      type="button"
                      className="qty-button"
                      data-testid="minus"
                      onClick={() => onDecrease(product.id)}
                      aria-label={`Decrease quantity of ${product.name}`}
                    >
                      -
                    </button>
                    <span className="qty" data-testid="qty" aria-label={`Quantity: ${qty}`}>
                      {qty}
                    </span>
                    <button
                      type="button"
                      className="qty-button"
                      data-testid="plus"
                      onClick={() => onIncrease(product.id)}
                      aria-label={`Increase quantity of ${product.name}`}
                    >
                      +
                    </button>
                  </div>
                  <p className="line-total">{formatMoney(product.price * qty)}</p>
                  <button
                    type="button"
                    className="remove-button"
                    data-testid="remove"
                    onClick={() => onRemove(product.id)}
                    aria-label={`Remove ${product.name} from cart`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <div className="cart-summary">
              <span>Total</span>
              <span data-testid="total">{formatMoney(total)}</span>
            </div>
          </div>

          <form className="checkout" onSubmit={handleSubmit} noValidate aria-labelledby="checkout-heading">
            <div>
              <p className="eyebrow">Simulated order</p>
              <h3 id="checkout-heading">Checkout</h3>
            </div>

            <div className="checkout-field">
              <label htmlFor="checkout-name">Name</label>
              <input
                id="checkout-name"
                data-testid="name"
                ref={nameRef}
                type="text"
                value={form.name}
                onChange={(event) => updateField("name", event.target.value)}
                aria-required="true"
                aria-invalid={errors.name ? true : undefined}
                aria-describedby={describedBy("name")}
                aria-errormessage={errors.name ? "error-name" : undefined}
                autoComplete="name"
                placeholder="Ada Lovelace"
                required
              />
              <p className="field-hint" id="hint-name" data-testid="hint-name">
                Required. Enter your full name.
              </p>
              {errors.name && (
                <p className="field-error" id="error-name" role="alert">
                  {errors.name}
                </p>
              )}
            </div>

            <div className="checkout-field">
              <label htmlFor="checkout-email">Email</label>
              <input
                id="checkout-email"
                data-testid="email"
                ref={emailRef}
                type="email"
                value={form.email}
                onChange={(event) => updateField("email", event.target.value)}
                aria-required="true"
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={describedBy("email")}
                aria-errormessage={errors.email ? "error-email" : undefined}
                autoComplete="email"
                placeholder="name@example.com"
                required
              />
              <p className="field-hint" id="hint-email" data-testid="hint-email">
                Required. We will send the receipt here, e.g. name@example.com.
              </p>
              {errors.email && (
                <p className="field-error" id="error-email" role="alert">
                  {errors.email}
                </p>
              )}
            </div>

            <div className="checkout-field">
              <label htmlFor="checkout-address">Address</label>
              <input
                id="checkout-address"
                data-testid="address"
                ref={addressRef}
                type="text"
                value={form.address}
                onChange={(event) => updateField("address", event.target.value)}
                aria-required="true"
                aria-invalid={errors.address ? true : undefined}
                aria-describedby={describedBy("address")}
                aria-errormessage={errors.address ? "error-address" : undefined}
                autoComplete="street-address"
                placeholder="Street, city, postal code"
                required
              />
              <p className="field-hint" id="hint-address" data-testid="hint-address">
                Required. Enter your street, city, and postal code.
              </p>
              {errors.address && (
                <p className="field-error" id="error-address" role="alert">
                  {errors.address}
                </p>
              )}
            </div>

            <button type="submit" className="btn btn-primary btn-submit" data-testid="submit">
              Place order
            </button>
          </form>
        </div>
      )}
    </section>
  );
}

export default function App() {
  const { theme, setTheme } = useTheme();
  const [view, setView] = useState<View>("catalog");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState<SortOrder>("asc");
  const [sortActive, setSortActive] = useState(false);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart]);
  const total = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.price * item.qty, 0),
    [cart],
  );

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const max = maxPrice.trim() === "" ? null : Number(maxPrice);
    const hasMax = max !== null && Number.isFinite(max);

    const filtered = products.filter((product) => {
      if (query && !product.name.toLowerCase().includes(query)) return false;
      if (category && product.category !== category) return false;
      if (hasMax && product.price > max) return false;
      return true;
    });

    if (!sortActive) return filtered;
    return [...filtered].sort((a, b) =>
      sort === "asc" ? a.price - b.price : b.price - a.price,
    );
  }, [search, category, maxPrice, sort, sortActive]);

  const openDetails = useCallback((product: Product, opener: HTMLButtonElement) => {
    openerRef.current = opener;
    setSelectedProduct(product);
  }, []);

  const closeDetails = useCallback(() => {
    setSelectedProduct(null);
  }, []);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    if (selectedProduct) shell.setAttribute("inert", "");
    else shell.removeAttribute("inert");
  }, [selectedProduct]);

  useEffect(() => {
    if (!selectedProduct && openerRef.current) {
      const opener = openerRef.current;
      openerRef.current = null;
      if (opener.isConnected) opener.focus();
    }
  }, [selectedProduct]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  const addToCart = useCallback((product: Product) => {
    setCart((previous) => {
      const existing = previous.find((item) => item.product.id === product.id);
      if (existing) {
        return previous.map((item) =>
          item.product.id === product.id ? { ...item, qty: item.qty + 1 } : item,
        );
      }
      return [...previous, { product, qty: 1 }];
    });
  }, []);

  const increaseQuantity = useCallback((id: string) => {
    setCart((previous) =>
      previous.map((item) => (item.product.id === id ? { ...item, qty: item.qty + 1 } : item)),
    );
  }, []);

  const decreaseQuantity = useCallback((id: string) => {
    setCart((previous) =>
      previous.flatMap((item) => {
        if (item.product.id !== id) return [item];
        if (item.qty <= 1) return [];
        return [{ ...item, qty: item.qty - 1 }];
      }),
    );
  }, []);

  const removeFromCart = useCallback((id: string) => {
    setCart((previous) => previous.filter((item) => item.product.id !== id));
  }, []);

  const clearFilters = useCallback(() => {
    setSearch("");
    setCategory("");
    setMaxPrice("");
  }, []);

  const handleSortChange = useCallback((value: SortOrder) => {
    setSort(value);
    setSortActive(true);
  }, []);

  const handlePlaceOrder = useCallback(() => {
    setCart([]);
  }, []);

  return (
    <>
      <div className="app-shell" ref={shellRef}>
        <header className="site-header">
          <div className="container header-inner">
            <h1 className="brand">
              <button type="button" className="brand-button" onClick={() => setView("catalog")}>
                Field Supply
              </button>
            </h1>
            <div className="header-actions">
              <label className="theme-picker">
                <span className="theme-label">Theme</span>
                <select
                  data-testid="theme"
                  value={theme}
                  onChange={(event) => setTheme(event.target.value as ThemeChoice)}
                  aria-label="Theme"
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
                onClick={() => setView("cart")}
              >
                Cart
                <span className="cart-count" aria-hidden="true">
                  {cartCount}
                </span>
              </button>
            </div>
          </div>
        </header>

        <main className="container main-content">
          {view === "catalog" ? (
            <Catalog
              items={filteredProducts}
              search={search}
              category={category}
              maxPrice={maxPrice}
              sort={sort}
              onSearch={setSearch}
              onCategory={setCategory}
              onMaxPrice={setMaxPrice}
              onSort={handleSortChange}
              onClearFilters={clearFilters}
              onOpenDetails={openDetails}
            />
          ) : (
            <CartView
              cart={cart}
              total={total}
              onIncrease={increaseQuantity}
              onDecrease={decreaseQuantity}
              onRemove={removeFromCart}
              onContinue={() => setView("catalog")}
              onPlaceOrder={handlePlaceOrder}
            />
          )}
        </main>

        <footer className="site-footer">
          <div className="container footer-inner">
            <span>Small goods for everyday use.</span>
            <span>Whole-dollar prices, no fees or tax.</span>
          </div>
        </footer>
      </div>

      {selectedProduct && (
        <ProductDialog
          key={selectedProduct.id}
          product={selectedProduct}
          onClose={closeDetails}
          onAdd={() => {
            addToCart(selectedProduct);
            closeDetails();
          }}
        />
      )}
    </>
  );
}

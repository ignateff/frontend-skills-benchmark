import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  ChangeEvent,
  FormEvent,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
  TouchEvent as ReactTouchEvent,
} from "react";
import productsRaw from "./products.json?raw";

type Category = "Mug" | "Bottle" | "Pack";

type BaseProduct = {
  id: string;
  name: string;
  category: Category;
  price: number;
  images: string[];
};

type Product = BaseProduct & { order: number };

type ThemeChoice = "system" | "light" | "dark";
type SortChoice = "" | "asc" | "desc";
type View = "catalog" | "cart";
type CartLine = { product: Product; qty: number };
type CheckoutField = "name" | "email" | "address";
type CheckoutValues = Record<CheckoutField, string>;
type CheckoutErrors = Partial<Record<CheckoutField, string>>;

type OrderConfirmation = {
  orderNumber: string;
  name: string;
  email: string;
  address: string;
  total: number;
  itemCount: number;
};

const PRODUCTS: Product[] = (JSON.parse(productsRaw) as BaseProduct[]).map(
  (product, order) => ({ ...product, order }),
);

const THEME_KEY = "field-supply-theme";
const EMAIL_PATTERN =
  /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;

const CATEGORY_COPY: Record<Category, string> = {
  Mug: "A sturdy mug for slow mornings, camp coffee and long conversations.",
  Bottle: "A reliable bottle for trails, commutes and everything in between.",
  Pack: "A considered pack for keeping the essentials close at hand.",
};

function formatPrice(amount: number) {
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`;
}

function readStoredTheme(): ThemeChoice {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

function applyTheme(theme: ThemeChoice) {
  const root = document.documentElement;
  if (theme === "system") {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = theme;
  }
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]',
  );
  if (meta) meta.content = theme === "system" ? "light dark" : theme;
}

function validateField(field: CheckoutField, rawValue: string) {
  const value = rawValue.trim();
  if (!value) {
    if (field === "name") return "Enter your name.";
    if (field === "email") return "Enter your email address.";
    return "Enter your delivery address.";
  }
  if (field === "email" && !EMAIL_PATTERN.test(value)) {
    return "Enter a valid email address, such as you@example.com.";
  }
  return "";
}

export default function App() {
  const [theme, setTheme] = useState<ThemeChoice>(readStoredTheme);
  const [view, setView] = useState<View>("catalog");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const dialogTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState<SortChoice>("");
  const [announcement, setAnnouncement] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const previousView = useRef<View>(view);

  const itemCount = cart.reduce((sum, line) => sum + line.qty, 0);
  const total = cart.reduce(
    (sum, line) => sum + line.product.price * line.qty,
    0,
  );

  useLayoutEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== THEME_KEY) return;
      const nextTheme = readStoredTheme();
      applyTheme(nextTheme);
      setTheme(nextTheme);
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => {
    if (previousView.current !== view) {
      window.scrollTo(0, 0);
      if (view === "catalog") {
        searchRef.current?.focus({ preventScroll: true });
      }
      previousView.current = view;
    }
  }, [view]);

  useEffect(() => {
    if (!announcement) return;
    const timer = window.setTimeout(() => setAnnouncement(""), 3600);
    return () => window.clearTimeout(timer);
  }, [announcement]);

  const changeTheme = (next: ThemeChoice) => {
    setTheme(next);
    try {
      if (next === "system") {
        window.localStorage.removeItem(THEME_KEY);
      } else {
        window.localStorage.setItem(THEME_KEY, next);
      }
    } catch {
      return;
    }
  };

  const clearFilters = () => {
    setSearch("");
    setCategory("");
    setMaxPrice("");
    setSort("");
    searchRef.current?.focus();
  };

  const openDetails = (product: Product, trigger: HTMLButtonElement) => {
    dialogTriggerRef.current = trigger;
    setSelectedProduct(product);
  };

  const closeDetails = () => {
    const trigger = dialogTriggerRef.current;
    dialogTriggerRef.current = null;
    setSelectedProduct(null);
    if (trigger?.isConnected) {
      trigger.focus({ preventScroll: true });
    }
  };

  const addToCart = (product: Product) => {
    setCart((lines) => {
      const existing = lines.find((line) => line.product.id === product.id);
      if (existing) {
        return lines.map((line) =>
          line.product.id === product.id
            ? { ...line, qty: line.qty + 1 }
            : line,
        );
      }
      return [...lines, { product, qty: 1 }];
    });
    setAnnouncement(
      `${product.name} added to cart. Cart now has ${itemCount + 1} ${
        itemCount + 1 === 1 ? "item" : "items"
      }.`,
    );
  };

  const increaseQty = (id: string) => {
    setCart((lines) =>
      lines.map((line) =>
        line.product.id === id ? { ...line, qty: line.qty + 1 } : line,
      ),
    );
  };

  const decreaseQty = (id: string) => {
    setCart((lines) =>
      lines.flatMap((line) => {
        if (line.product.id !== id) return [line];
        return line.qty > 1 ? [{ ...line, qty: line.qty - 1 }] : [];
      }),
    );
  };

  const removeLine = (id: string) => {
    setCart((lines) => lines.filter((line) => line.product.id !== id));
  };

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <header className="site-header">
        <div className="header-inner">
          <a
            className="brand"
            href="#main-content"
            onClick={(event) => {
              event.preventDefault();
              setView("catalog");
            }}
          >
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 32 32" width="34" height="34">
                <rect width="32" height="32" rx="10" fill="currentColor" />
                <path
                  d="M16 6c6.4 4.7 8.5 11.2 0 20-8.5-8.8-6.4-15.3 0-20Z"
                  fill="var(--brand-mark-leaf)"
                />
                <path
                  d="M16 10v12"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="brand-copy">
              <span className="brand-name">Field Supply</span>
              <span className="brand-tag">Goods for the long way round</span>
            </span>
          </a>

          <div className="header-actions">
            <div className="theme-field">
              <label htmlFor="theme-select">Theme</label>
              <select
                id="theme-select"
                data-testid="theme"
                className="select-pill"
                value={theme}
                onChange={(event) =>
                  changeTheme(event.target.value as ThemeChoice)
                }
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
              aria-describedby={
                itemCount > 0 ? "cart-count-description" : undefined
              }
              aria-current={view === "cart" ? "page" : undefined}
              onClick={() => setView("cart")}
            >
              <svg
                viewBox="0 0 24 24"
                width="19"
                height="19"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M6.5 8.5h11l1 11h-13l1-11Z" />
                <path d="M9 8.5V6.8a3 3 0 0 1 6 0v1.7" />
              </svg>
              <span>Cart</span>
              {itemCount > 0 && (
                <span className="cart-count" aria-hidden="true">
                  {itemCount}
                </span>
              )}
            </button>
            {itemCount > 0 && (
              <span
                id="cart-count-description"
                className="visually-hidden"
              >
                {itemCount} {itemCount === 1 ? "item" : "items"} in cart
              </span>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="page-shell">
        {view === "catalog" ? (
          <Catalog
            search={search}
            category={category}
            maxPrice={maxPrice}
            sort={sort}
            searchInputRef={searchRef}
            onSearchChange={setSearch}
            onCategoryChange={setCategory}
            onMaxPriceChange={setMaxPrice}
            onSortChange={setSort}
            onClearFilters={clearFilters}
            onOpenDetails={openDetails}
          />
        ) : (
          <CartView
            lines={cart}
            total={total}
            itemCount={itemCount}
            onIncrease={increaseQty}
            onDecrease={decreaseQty}
            onRemove={removeLine}
            onContinue={() => setView("catalog")}
            onOrderPlaced={() => setCart([])}
          />
        )}
      </main>

      {selectedProduct && (
        <ProductDialog
          key={selectedProduct.id}
          product={selectedProduct}
          onAdd={addToCart}
          onClose={closeDetails}
        />
      )}

      <div className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </div>
    </>
  );
}

type CatalogProps = {
  search: string;
  category: string;
  maxPrice: string;
  sort: SortChoice;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onMaxPriceChange: (value: string) => void;
  onSortChange: (value: SortChoice) => void;
  onClearFilters: () => void;
  onOpenDetails: (product: Product, trigger: HTMLButtonElement) => void;
};

function Catalog({
  search,
  category,
  maxPrice,
  sort,
  searchInputRef,
  onSearchChange,
  onCategoryChange,
  onMaxPriceChange,
  onSortChange,
  onClearFilters,
  onOpenDetails,
}: CatalogProps) {
  const hasActiveFilters =
    search !== "" || category !== "" || maxPrice.trim() !== "" || sort !== "";

  const filtered = useMemo(() => {
    const query = search.toLowerCase();
    const max = maxPrice.trim() === "" ? null : Number(maxPrice);
    const hasMax = max !== null && Number.isFinite(max);

    return PRODUCTS.filter((product) => {
      if (query && !product.name.toLowerCase().includes(query)) return false;
      if (category && product.category !== category) return false;
      if (hasMax && product.price > max) return false;
      return true;
    });
  }, [search, category, maxPrice]);

  const visible = useMemo(() => {
    if (sort === "asc") {
      return [...filtered].sort(
        (a, b) => a.price - b.price || a.order - b.order,
      );
    }
    if (sort === "desc") {
      return [...filtered].sort(
        (a, b) => b.price - a.price || a.order - b.order,
      );
    }
    return filtered;
  }, [filtered, sort]);

  return (
    <>
      <section className="intro" aria-labelledby="catalog-heading">
        <p className="eyebrow">Small-batch field goods</p>
        <h1 id="catalog-heading">
          Mugs, bottles &amp; packs for the everyday expedition.
        </h1>
        <p className="intro-copy">
          Browse all 300 pieces in the Field Supply range. Filter by name,
          category or budget. Every price is a whole US dollar amount with no
          fees or tax.
        </p>
      </section>

      <search className="filter-shell" aria-label="Filter products">
        <div className="filters">
          <div className="filter-field search-field">
            <label htmlFor="filter-search">Search</label>
            <input
              ref={searchInputRef}
              id="filter-search"
              data-testid="search"
              className="input"
              type="search"
              name="search"
              placeholder="Try “Mug” or “Bottle”"
              autoComplete="off"
              spellCheck={false}
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              aria-controls="product-results"
            />
          </div>

          <div className="filter-field">
            <label htmlFor="filter-category">Category</label>
            <select
              id="filter-category"
              data-testid="category"
              className="input select-control"
              name="category"
              value={category}
              onChange={(event) => onCategoryChange(event.target.value)}
              aria-controls="product-results"
            >
              <option value="">All categories</option>
              <option value="Mug">Mug</option>
              <option value="Bottle">Bottle</option>
              <option value="Pack">Pack</option>
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="filter-max">Max USD</label>
            <input
              id="filter-max"
              data-testid="max"
              className="input"
              type="number"
              name="max"
              min={0}
              step={1}
              inputMode="numeric"
              placeholder="Any price"
              autoComplete="off"
              value={maxPrice}
              onChange={(event) => onMaxPriceChange(event.target.value)}
              aria-controls="product-results"
            />
          </div>

          <div className="filter-field">
            <label htmlFor="filter-sort">Sort</label>
            <select
              id="filter-sort"
              data-testid="sort"
              className="input select-control"
              name="sort"
              value={sort}
              onChange={(event) =>
                onSortChange(event.target.value as SortChoice)
              }
              aria-controls="product-results"
            >
              <option value="">Featured</option>
              <option value="asc">Low to High</option>
              <option value="desc">High to Low</option>
            </select>
          </div>
        </div>

        <div className="filter-footer">
          <p className="result-count" role="status" aria-live="polite">
            {hasActiveFilters
              ? `Showing ${visible.length} of ${PRODUCTS.length} products`
              : `Showing all ${PRODUCTS.length} products`}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              className="text-button"
              onClick={onClearFilters}
            >
              Clear filters
            </button>
          )}
        </div>
      </search>

      <div id="product-results">
        {visible.length > 0 ? (
          <ul className="product-grid" aria-label="Products">
            {visible.map((product, index) => (
              <li key={product.id} className="product-cell">
                <article
                  className="product-card"
                  data-testid={`card-${product.id}`}
                >
                  <div className="card-media">
                    <img
                      src={product.images[0]}
                      alt={product.name}
                      width={400}
                      height={360}
                      loading={index < 12 ? "eager" : "lazy"}
                      fetchPriority={index < 4 ? "high" : "auto"}
                      decoding="async"
                    />
                    <span className="card-tag">{product.category}</span>
                  </div>
                  <div className="card-body">
                    <h2
                      className="card-name"
                      id={`product-name-${product.id}`}
                    >
                      {product.name}
                    </h2>
                    <div className="card-foot">
                      <p className="card-price">
                        <span data-testid="price">
                          {formatPrice(product.price)}
                        </span>
                        <span className="currency">USD</span>
                      </p>
                      <button
                        type="button"
                        className="details-btn"
                        data-testid="details"
                        aria-describedby={`product-name-${product.id}`}
                        onClick={(event) =>
                          onOpenDetails(product, event.currentTarget)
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
        ) : (
          <div className="empty-state" data-testid="empty" role="status">
            <span className="empty-icon" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                width="28"
                height="28"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              >
                <circle cx="10.5" cy="10.5" r="5.5" />
                <path d="m15 15 4.5 4.5" />
              </svg>
            </span>
            <h2>No goods found</h2>
            <p>
              Nothing matches those filters. Try a shorter search, another
              category, or a higher maximum price.
            </p>
            <button
              type="button"
              className="btn primary"
              onClick={onClearFilters}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
    </>
  );
}

type ProductDialogProps = {
  product: Product;
  onAdd: (product: Product) => void;
  onClose: () => void;
};

function ProductDialog({ product, onAdd, onClose }: ProductDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [imageIndex, setImageIndex] = useState(0);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const mouseStart = useRef<{ x: number; y: number } | null>(null);
  const imageCount = Math.max(product.images.length, 1);
  const currentImage = product.images[imageIndex] ?? product.images[0];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const showNext = () => {
    setImageIndex((index) => (index + 1) % imageCount);
  };

  const showPrev = () => {
    setImageIndex((index) => (index - 1 + imageCount) % imageCount);
  };

  const handleDialogKeyDown = (event: ReactKeyboardEvent<HTMLDialogElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      showPrev();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      showNext();
    }
  };

  const isInteractiveTarget = (target: EventTarget | null) =>
    target instanceof Element &&
    target.closest("button, a, input, select, textarea") !== null;

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (isInteractiveTarget(event.target)) return;
    const touch = event.touches[0];
    if (touch) touchStart.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy)) return;
    if (dx < 0) showNext();
    else showPrev();
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    if (isInteractiveTarget(event.target)) return;
    mouseStart.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = mouseStart.current;
    mouseStart.current = null;
    if (!start || event.pointerType !== "mouse") return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy)) return;
    if (dx < 0) showNext();
    else showPrev();
  };

  const handleAdd = () => {
    onAdd(product);
    dialogRef.current?.close("added");
  };

  return (
    <dialog
      ref={dialogRef}
      className="detail-dialog"
      data-testid="dialog"
      aria-labelledby="details-title"
      onClose={onClose}
      onKeyDown={handleDialogKeyDown}
    >
      <div className="detail-panel">
        <header className="detail-head">
          <div className="detail-heading">
            <p className="eyebrow">{product.category}</p>
            <h2 id="details-title" className="detail-title">
              {product.name}
            </h2>
          </div>
          <button
            type="button"
            className="close-btn"
            aria-label="Close details"
            onClick={() => dialogRef.current?.close("close")}
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </header>

        <div className="detail-scroll">
          <div className="detail-body">
            <div
              className="gallery"
              role="region"
              aria-roledescription="carousel"
              aria-label={`${product.name} images`}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              onTouchCancel={() => {
                touchStart.current = null;
              }}
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              onPointerCancel={() => {
                mouseStart.current = null;
              }}
            >
              <div className="gallery-stage">
                <img
                  data-testid="photo"
                  className="gallery-photo"
                  src={currentImage}
                  alt={`${product.name}, image ${imageIndex + 1} of ${imageCount}`}
                  width={400}
                  height={360}
                  draggable={false}
                />
                <span className="gallery-badge" aria-hidden="true">
                  {imageIndex + 1} / {imageCount}
                </span>
              </div>

              <div className="gallery-controls">
                <button
                  type="button"
                  data-testid="prev"
                  className="gallery-btn"
                  aria-label="Previous image"
                  onClick={showPrev}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="18"
                    height="18"
                    aria-hidden="true"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m14.5 6-6 6 6 6" />
                  </svg>
                  <span>Previous</span>
                </button>

                <div
                  className="gallery-dots"
                  role="group"
                  aria-label="Choose image"
                >
                  {product.images.map((image, index) => (
                    <button
                      key={image}
                      type="button"
                      className="gallery-dot"
                      aria-label={`Show image ${index + 1} of ${imageCount}`}
                      aria-current={index === imageIndex ? "true" : undefined}
                      onClick={() => setImageIndex(index)}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  data-testid="next"
                  className="gallery-btn"
                  aria-label="Next image"
                  onClick={showNext}
                >
                  <span>Next</span>
                  <svg
                    viewBox="0 0 24 24"
                    width="18"
                    height="18"
                    aria-hidden="true"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m9.5 6 6 6-6 6" />
                  </svg>
                </button>
              </div>

              <p className="gallery-hint">
                Swipe the photo left or right to browse the gallery.
              </p>

              <p className="visually-hidden" role="status" aria-live="polite">
                Image {imageIndex + 1} of {imageCount}
              </p>
            </div>

            <div className="detail-info">
              <p className="detail-category">{product.category}</p>
              <p className="detail-price">
                {formatPrice(product.price)}{" "}
                <span className="detail-currency">USD</span>
              </p>
              <p className="detail-copy">{CATEGORY_COPY[product.category]}</p>
              <ul className="detail-points">
                <li>Whole-dollar USD price</li>
                <li>No fees or tax added</li>
                <li>{imageCount} product views</li>
              </ul>
              <p className="detail-note">
                This is a simulated shop for demonstration. No payment is
                collected.
              </p>
            </div>
          </div>
        </div>

        <footer className="detail-foot">
          <button
            type="button"
            data-testid="add"
            className="btn primary add-btn"
            onClick={handleAdd}
          >
            Add to cart
          </button>
        </footer>
      </div>
    </dialog>
  );
}

type CartViewProps = {
  lines: CartLine[];
  total: number;
  itemCount: number;
  onIncrease: (id: string) => void;
  onDecrease: (id: string) => void;
  onRemove: (id: string) => void;
  onContinue: () => void;
  onOrderPlaced: () => void;
};

function CartView({
  lines,
  total,
  itemCount,
  onIncrease,
  onDecrease,
  onRemove,
  onContinue,
  onOrderPlaced,
}: CartViewProps) {
  const [values, setValues] = useState<CheckoutValues>({
    name: "",
    email: "",
    address: "",
  });
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [success, setSuccess] = useState<OrderConfirmation | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const successRef = useRef<HTMLHeadingElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);
  const previousLineCount = useRef(lines.length);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (success) {
      window.scrollTo(0, 0);
      successRef.current?.focus({ preventScroll: true });
    }
  }, [success]);

  useEffect(() => {
    if (
      previousLineCount.current > 0 &&
      lines.length === 0 &&
      !success &&
      headingRef.current
    ) {
      headingRef.current.focus({ preventScroll: true });
    }
    previousLineCount.current = lines.length;
  }, [lines.length, success]);

  const fieldRefs = {
    name: nameRef,
    email: emailRef,
    address: addressRef,
  };

  const handleFieldChange =
    (field: CheckoutField) => (event: ChangeEvent<HTMLInputElement>) => {
      const nextValue = event.target.value;
      setValues((previous) => ({ ...previous, [field]: nextValue }));
      setErrors((previous) => {
        if (!previous[field]) return previous;
        if (validateField(field, nextValue)) return previous;
        const next = { ...previous };
        delete next[field];
        return next;
      });
    };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (success) return;

    const nextErrors: CheckoutErrors = {};
    (["name", "email", "address"] as const).forEach((field) => {
      const message = validateField(field, values[field]);
      if (message) nextErrors[field] = message;
    });

    setErrors(nextErrors);
    const firstInvalid = (["name", "email", "address"] as const).find(
      (field) => nextErrors[field],
    );
    if (firstInvalid) {
      fieldRefs[firstInvalid].current?.focus();
      return;
    }

    const order: OrderConfirmation = {
      orderNumber: `FS-${Date.now().toString().slice(-6)}`,
      name: values.name.trim(),
      email: values.email.trim(),
      address: values.address.trim(),
      total,
      itemCount,
    };

    setSuccess(order);
    setValues({ name: "", email: "", address: "" });
    setErrors({});
    onOrderPlaced();
  };

  if (success) {
    return (
      <div className="cart-view">
        <section
          className="confirmation"
          data-testid="success"
          aria-labelledby="success-title"
        >
          <span className="confirm-mark" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              width="32"
              height="32"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
          </span>
          <p className="eyebrow">Order confirmed</p>
          <h1 id="success-title" ref={successRef} tabIndex={-1}>
            Thank you, {success.name}.
          </h1>
          <p>
            Your simulated order has been placed. No payment was taken, and a
            confirmation would be sent to {success.email}.
          </p>

          <dl className="confirm-details">
            <div className="confirm-row">
              <dt>Order</dt>
              <dd>{success.orderNumber}</dd>
            </div>
            <div className="confirm-row">
              <dt>Items</dt>
              <dd>
                {success.itemCount} {success.itemCount === 1 ? "item" : "items"}
              </dd>
            </div>
            <div className="confirm-row">
              <dt>Total</dt>
              <dd data-testid="total">{formatPrice(success.total)}</dd>
            </div>
            <div className="confirm-row">
              <dt>Name</dt>
              <dd>{success.name}</dd>
            </div>
            <div className="confirm-row">
              <dt>Email</dt>
              <dd>{success.email}</dd>
            </div>
            <div className="confirm-row">
              <dt>Ship to</dt>
              <dd>{success.address}</dd>
            </div>
          </dl>

          <button type="button" className="btn primary" onClick={onContinue}>
            Continue shopping
          </button>
        </section>
      </div>
    );
  }

  const errorFields = (["name", "email", "address"] as const).filter(
    (field) => errors[field],
  );

  return (
    <div className="cart-view">
      <div className="view-head">
        <div>
          <p className="eyebrow">Field Supply cart</p>
          <h1 id="cart-title" ref={headingRef} tabIndex={-1}>
            Your cart
          </h1>
        </div>
        <button type="button" className="btn secondary" onClick={onContinue}>
          <span aria-hidden="true">←</span> Continue shopping
        </button>
      </div>

      <div className="cart-layout">
        <section className="cart-items" aria-label="Cart items">
          {lines.length === 0 ? (
            <div className="cart-empty" data-testid="cart-empty" role="status">
              <span className="empty-icon" aria-hidden="true">
                <svg
                  viewBox="0 0 24 24"
                  width="28"
                  height="28"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M6.5 8.5h11l1 11h-13l1-11Z" />
                  <path d="M9 8.5V6.8a3 3 0 0 1 6 0v1.7" />
                </svg>
              </span>
              <h2>Your cart is empty</h2>
              <p>
                Add a mug, bottle or pack from the catalog and it will appear
                here.
              </p>
              <button type="button" className="btn primary" onClick={onContinue}>
                Browse products
              </button>
            </div>
          ) : (
            <ul className="cart-lines">
              {lines.map((line) => (
                <li
                  key={line.product.id}
                  className="cart-line"
                  data-testid={`line-${line.product.id}`}
                >
                  <img
                    className="line-image"
                    src={line.product.images[0]}
                    alt={line.product.name}
                    width={400}
                    height={360}
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="line-main">
                    <div className="line-head">
                      <div>
                        <h3
                          className="line-name"
                          id={`line-name-${line.product.id}`}
                        >
                          {line.product.name}
                        </h3>
                        <p className="line-meta">
                          {line.product.category} ·{" "}
                          {formatPrice(line.product.price)} each
                        </p>
                      </div>
                      <p className="line-total">
                        {formatPrice(line.product.price * line.qty)}
                      </p>
                    </div>
                    <div className="line-actions">
                      <div
                        className="qty-control"
                        role="group"
                        aria-label={`Quantity for ${line.product.name}`}
                      >
                        <button
                          type="button"
                          className="qty-btn"
                          data-testid="minus"
                          aria-label={`Decrease quantity of ${line.product.name}`}
                          onClick={() => onDecrease(line.product.id)}
                        >
                          <span aria-hidden="true">−</span>
                        </button>
                        <span className="qty-value" data-testid="qty">
                          {line.qty}
                        </span>
                        <button
                          type="button"
                          className="qty-btn"
                          data-testid="plus"
                          aria-label={`Increase quantity of ${line.product.name}`}
                          onClick={() => onIncrease(line.product.id)}
                        >
                          <span aria-hidden="true">+</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        className="remove-btn"
                        data-testid="remove"
                        aria-describedby={`line-name-${line.product.id}`}
                        onClick={() => onRemove(line.product.id)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="cart-summary" aria-label="Order summary">
          <h2>Order summary</h2>
          <dl className="summary-list">
            <div className="summary-row">
              <dt>Items ({itemCount})</dt>
              <dd>{formatPrice(total)}</dd>
            </div>
            <div className="summary-row">
              <dt>Shipping</dt>
              <dd>Free</dd>
            </div>
            <div className="summary-row total-row">
              <dt>Total</dt>
              <dd data-testid="total">{formatPrice(total)}</dd>
            </div>
          </dl>
          <p className="summary-note">
            Prices are in USD with no fees or tax.
          </p>

          {lines.length > 0 && (
            <form
              className="checkout-form"
              onSubmit={handleSubmit}
              noValidate
              aria-labelledby="checkout-title"
            >
              <div>
                <h2 id="checkout-title">Checkout</h2>
                <p className="checkout-lede">
                  All fields are required. This is a simulated order, so no
                  payment details are needed.
                </p>
              </div>

              {errorFields.length > 0 && (
                <div className="error-summary" role="alert">
                  <p>
                    Please check the highlighted{" "}
                    {errorFields.length === 1 ? "field" : "fields"} before
                    placing your order.
                  </p>
                  <ul>
                    {errorFields.map((field) => (
                      <li key={field}>{errors[field]}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="field">
                <label htmlFor="checkout-name">
                  Name{" "}
                  <span className="required-mark" aria-hidden="true">
                    *
                  </span>
                </label>
                <p className="hint" id="hint-name" data-testid="hint-name">
                  The name to put on this order.
                </p>
                <input
                  ref={nameRef}
                  id="checkout-name"
                  className="input"
                  data-testid="name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  maxLength={100}
                  required
                  value={values.name}
                  onChange={handleFieldChange("name")}
                  aria-required="true"
                  aria-invalid={errors.name ? "true" : "false"}
                  aria-describedby={
                    errors.name ? "hint-name name-error" : "hint-name"
                  }
                />
                {errors.name && (
                  <p className="error-text" id="name-error">
                    <span className="error-icon" aria-hidden="true">
                      !
                    </span>
                    {errors.name}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor="checkout-email">
                  Email{" "}
                  <span className="required-mark" aria-hidden="true">
                    *
                  </span>
                </label>
                <p className="hint" id="hint-email" data-testid="hint-email">
                  Use the format you@example.com. We would send the order
                  confirmation here.
                </p>
                <input
                  ref={emailRef}
                  id="checkout-email"
                  className="input"
                  data-testid="email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={160}
                  required
                  value={values.email}
                  onChange={handleFieldChange("email")}
                  aria-required="true"
                  aria-invalid={errors.email ? "true" : "false"}
                  aria-describedby={
                    errors.email ? "hint-email email-error" : "hint-email"
                  }
                />
                {errors.email && (
                  <p className="error-text" id="email-error">
                    <span className="error-icon" aria-hidden="true">
                      !
                    </span>
                    {errors.email}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor="checkout-address">
                  Address{" "}
                  <span className="required-mark" aria-hidden="true">
                    *
                  </span>
                </label>
                <p className="hint" id="hint-address" data-testid="hint-address">
                  Street address, city and postal code for delivery.
                </p>
                <input
                  ref={addressRef}
                  id="checkout-address"
                  className="input"
                  data-testid="address"
                  name="address"
                  type="text"
                  autoComplete="street-address"
                  maxLength={220}
                  required
                  value={values.address}
                  onChange={handleFieldChange("address")}
                  aria-required="true"
                  aria-invalid={errors.address ? "true" : "false"}
                  aria-describedby={
                    errors.address
                      ? "hint-address address-error"
                      : "hint-address"
                  }
                />
                {errors.address && (
                  <p className="error-text" id="address-error">
                    <span className="error-icon" aria-hidden="true">
                      !
                    </span>
                    {errors.address}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="btn primary submit-btn"
                data-testid="submit"
              >
                Place order · {formatPrice(total)}
              </button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}

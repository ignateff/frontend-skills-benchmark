import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
  type TouchEvent as ReactTouchEvent,
} from "react";
import productsRaw from "./products.json?raw";
import "./styles.css";

type Category = "Mug" | "Bottle" | "Pack";
type SortOrder = "" | "asc" | "desc";
type ThemeChoice = "system" | "light" | "dark";

interface Product {
  id: string;
  name: string;
  category: Category;
  price: number;
  images: string[];
}

interface OrderSummary {
  name: string;
  email: string;
  address: string;
  total: number;
  count: number;
}

const products = JSON.parse(productsRaw) as Product[];
const productById = new Map(products.map((product) => [product.id, product]));

const THEME_KEY = "field-supply-theme";
const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "a[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path}`;
const money = (amount: number) => `$${amount.toFixed(2)}`;

function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === "system" || value === "light" || value === "dark";
}

function readStoredTheme(): ThemeChoice {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    return isThemeChoice(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

function getFocusable(dialog: HTMLDialogElement) {
  return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) => element.getClientRects().length > 0 && !element.hasAttribute("disabled"),
  );
}

function useModalDialog(
  onClose: () => void,
  openerRef: RefObject<HTMLElement | null>,
  dialogRef: RefObject<HTMLDialogElement | null>,
) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = openerRef.current;
    if (!dialog.open) dialog.showModal();

    return () => {
      if (dialog.open && dialog.isConnected) dialog.close();
      window.requestAnimationFrame(() => {
        if (document.querySelector("dialog[open]")) return;
        if (opener && document.contains(opener)) {
          opener.focus({ preventScroll: true });
        }
      });
    };
  }, []);

  const onCancel = useCallback(
    (event: SyntheticEvent<HTMLDialogElement>) => {
      event.preventDefault();
      onClose();
    },
    [onClose],
  );

  const onDialogClick = useCallback(
    (event: ReactMouseEvent<HTMLDialogElement>) => {
      if (event.target === event.currentTarget) onClose();
    },
    [onClose],
  );

  const trapFocus = useCallback(
    (event: ReactKeyboardEvent<HTMLDialogElement>) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = getFocusable(dialog);
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (active === dialog) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey) {
        if (active === first || !dialog.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialog.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    },
    [dialogRef, onClose],
  );

  return { onCancel, onDialogClick, trapFocus };
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        d="M6 6l12 12M18 6L6 18"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" focusable="false">
      <path
        d="M3 4h2.2l2.1 10.2a2 2 0 0 0 2 1.6h7.5a2 2 0 0 0 2-1.5L20.5 7H6.1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="9.5" cy="19.5" r="1.4" fill="currentColor" />
      <circle cx="17.2" cy="19.5" r="1.4" fill="currentColor" />
    </svg>
  );
}

function CompassMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 40 40" width="36" height="36" aria-hidden="true" focusable="false">
      <circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M20 7l4 13-4 13-4-13z" fill="currentColor" opacity="0.95" />
      <path d="M7 20l13-4 13 4-13 4z" fill="currentColor" opacity="0.45" />
      <circle cx="20" cy="20" r="2.2" fill="var(--header-bg)" />
    </svg>
  );
}

interface DetailsDialogProps {
  product: Product;
  openerRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  onAdd: (product: Product) => void;
}

function DetailsDialog({ product, openerRef, onClose, onAdd }: DetailsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const { onCancel, onDialogClick, trapFocus } = useModalDialog(onClose, openerRef, dialogRef);

  const imageCount = product.images.length;
  const nextImage = useCallback(() => {
    setIndex((current) => (current + 1) % imageCount);
  }, [imageCount]);
  const prevImage = useCallback(() => {
    setIndex((current) => (current - 1 + imageCount) % imageCount);
  }, [imageCount]);

  const handleSwipe = useCallback(
    (dx: number, dy: number) => {
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) nextImage();
        else prevImage();
      }
    },
    [nextImage, prevImage],
  );

  const onTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0] ?? event.changedTouches[0];
    if (touch) touchStart.current = { x: touch.clientX, y: touch.clientY };
  };

  const onTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    const touch = event.changedTouches[0] ?? event.touches[0];
    if (!touch) return;
    handleSwipe(touch.clientX - start.x, touch.clientY - start.y);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    pointerStart.current = { x: event.clientX, y: event.clientY };
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start) return;
    handleSwipe(event.clientX - start.x, event.clientY - start.y);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDialogElement>) => {
    trapFocus(event);
    if (event.key === "ArrowRight" && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const target = event.target as HTMLElement;
      if (target.tagName !== "INPUT" && target.tagName !== "SELECT" && target.tagName !== "TEXTAREA") {
        event.preventDefault();
        nextImage();
      }
    } else if (event.key === "ArrowLeft" && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const target = event.target as HTMLElement;
      if (target.tagName !== "INPUT" && target.tagName !== "SELECT" && target.tagName !== "TEXTAREA") {
        event.preventDefault();
        prevImage();
      }
    }
  };

  const description =
    product.category === "Mug"
      ? "A sturdy stoneware mug with a comfortable handle, glazed for everyday coffee, tea, and campfire mornings."
      : product.category === "Bottle"
        ? "A durable, easy-carry bottle made for long trails and busy days, with a secure screw-top lid."
        : "A practical, well-organized pack for tools, supplies, and the essentials you reach for most.";

  return (
    <dialog
      ref={dialogRef}
      className="modal details-modal"
      data-testid="dialog"
      aria-labelledby="details-title"
      tabIndex={-1}
      onCancel={onCancel}
      onClick={onDialogClick}
      onKeyDown={onKeyDown}
    >
      <div className="modal-shell">
        <div className="modal-bar">
          <span className="modal-label">Product details</span>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close details"
            data-testid="close"
          >
            <CloseIcon />
          </button>
        </div>
        <div className="modal-content details-grid">
          <div className="gallery" aria-roledescription="carousel" aria-label={`${product.name} images`}>
            <div
              className="gallery-stage"
              onTouchStart={onTouchStart}
              onTouchEnd={onTouchEnd}
              onTouchCancel={() => {
                touchStart.current = null;
              }}
              onPointerDown={onPointerDown}
              onPointerUp={onPointerUp}
              onPointerCancel={() => {
                pointerStart.current = null;
              }}
            >
              <img
                data-testid="photo"
                className="gallery-photo"
                src={assetUrl(product.images[index])}
                alt={`${product.name}, view ${index + 1} of ${imageCount}`}
                width={400}
                height={360}
                draggable={false}
              />
            </div>
            <div className="carousel-row">
              <button
                type="button"
                className="btn btn-quiet carousel-btn"
                data-testid="prev"
                onClick={prevImage}
                aria-label="Previous image"
              >
                <span aria-hidden="true">←</span> Previous
              </button>
              <span className="carousel-count" aria-live="polite">
                {index + 1} / {imageCount}
              </span>
              <button
                type="button"
                className="btn btn-quiet carousel-btn"
                data-testid="next"
                onClick={nextImage}
                aria-label="Next image"
              >
                Next <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>
          <div className="details-info">
            <span className="pill">{product.category}</span>
            <h2 id="details-title" className="details-title">
              {product.name}
            </h2>
            <p className="details-price">{money(product.price)}</p>
            <p className="details-copy">{description}</p>
            <ul className="details-notes">
              <li>Price in USD</li>
              <li>In stock and ready to ship</li>
              <li>Easy 30-day returns</li>
            </ul>
            <div className="details-actions">
              <button
                type="button"
                className="btn btn-primary btn-wide"
                data-testid="add"
                onClick={() => onAdd(product)}
              >
                Add to cart
              </button>
              <button type="button" className="btn btn-secondary btn-wide" onClick={onClose}>
                Keep browsing
              </button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}

interface CartDialogProps {
  cart: Record<string, number>;
  total: number;
  openerRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  onIncrease: (id: string) => void;
  onDecrease: (id: string) => void;
  onRemove: (id: string) => void;
  onOrderPlaced: () => void;
}

interface CheckoutFieldProps {
  id: string;
  label: string;
  testId: string;
  hintId: string;
  hint: string;
  errorId: string;
  error: string;
  showError: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
}

function CheckoutField({
  id,
  label,
  testId,
  hintId,
  hint,
  errorId,
  error,
  showError,
  inputRef,
  value,
  onChange,
  type = "text",
  autoComplete,
  placeholder,
}: CheckoutFieldProps) {
  const hasError = showError && Boolean(error);
  const describedBy = hasError ? `${hintId} ${errorId}` : hintId;
  return (
    <div className={`field checkout-field${hasError ? " has-error" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <input
        ref={inputRef}
        id={id}
        name={id}
        type={type}
        data-testid={testId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required
        aria-required="true"
        aria-invalid={hasError}
        aria-describedby={describedBy}
      />
      <p className="field-hint" id={hintId} data-testid={hintId}>
        {hint}
      </p>
      {hasError ? (
        <p className="field-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

function CartDialog({
  cart,
  total,
  openerRef,
  onClose,
  onIncrease,
  onDecrease,
  onRemove,
  onOrderPlaced,
}: CartDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);
  const successRef = useRef<HTMLHeadingElement>(null);
  const { onCancel, onDialogClick, trapFocus } = useModalDialog(onClose, openerRef, dialogRef);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [success, setSuccess] = useState<OrderSummary | null>(null);

  const lines = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, qty]) => ({ product: productById.get(id), qty }))
        .filter((line): line is { product: Product; qty: number } => Boolean(line.product)),
    [cart],
  );
  const itemCount = lines.reduce((sum, line) => sum + line.qty, 0);

  const errors = {
    name: name.trim() ? "" : "Enter your name.",
    email: !email.trim()
      ? "Enter your email address."
      : EMAIL_PATTERN.test(email.trim())
        ? ""
        : "Enter a valid email address, like name@example.com.",
    address: address.trim() ? "" : "Enter your delivery address.",
  };
  const hasErrors = Boolean(errors.name || errors.email || errors.address);

  useEffect(() => {
    if (success) successRef.current?.focus();
  }, [success]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (hasErrors) {
      if (errors.name) nameRef.current?.focus();
      else if (errors.email) emailRef.current?.focus();
      else addressRef.current?.focus();
      return;
    }
    setSuccess({
      name: name.trim(),
      email: email.trim(),
      address: address.trim(),
      total,
      count: itemCount,
    });
    setName("");
    setEmail("");
    setAddress("");
    setSubmitted(false);
    onOrderPlaced();
  };

  const stepButton = (label: string, testId: string, onClick: () => void, ariaLabel: string) => (
    <button
      type="button"
      className="step-btn"
      data-testid={testId}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      {label}
    </button>
  );

  let content: ReactNode;
  if (success) {
    content = (
      <div className="success-panel" data-testid="success" role="status">
        <div className="success-mark" aria-hidden="true">
          <svg viewBox="0 0 48 48" width="46" height="46" focusable="false">
            <circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" strokeWidth="2.4" />
            <path
              d="M14 24.5l6.5 6.5L34 17.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <h3 className="success-title" ref={successRef} tabIndex={-1}>
          Order confirmed
        </h3>
        <p className="success-copy">
          Thanks, {success.name}! Your simulated order of {success.count}{" "}
          {success.count === 1 ? "item" : "items"} totaling {money(success.total)} is confirmed.
        </p>
        <p className="success-note">
          A receipt would be sent to {success.email} for delivery to {success.address}. No payment was
          taken.
        </p>
        <button type="button" className="btn btn-primary btn-wide" onClick={onClose}>
          Continue shopping
        </button>
      </div>
    );
  } else if (lines.length === 0) {
    content = (
      <>
        <div className="cart-empty" data-testid="cart-empty">
          <div className="cart-empty-mark" aria-hidden="true">
            <CartIcon />
          </div>
          <h3>Your cart is empty</h3>
          <p>Add a few field-tested favorites from the catalog and they will show up here.</p>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Browse products
          </button>
        </div>
        <div className="cart-total-row">
          <span>Total</span>
          <strong data-testid="total">{money(0)}</strong>
        </div>
      </>
    );
  } else {
    content = (
      <>
        <ul className="cart-lines" aria-label="Cart items">
          {lines.map(({ product, qty }) => (
            <li className="cart-line" data-testid={`line-${product.id}`} key={product.id}>
              <img
                className="cart-thumb"
                src={assetUrl(product.images[0])}
                alt=""
                width={64}
                height={58}
              />
              <div className="cart-line-main">
                <div className="cart-line-head">
                  <h3>{product.name}</h3>
                  <span className="cart-line-price">{money(product.price * qty)}</span>
                </div>
                <p className="cart-unit">{money(product.price)} each</p>
                <div className="cart-line-controls">
                  <div
                    className="qty-stepper"
                    role="group"
                    aria-label={`Quantity for ${product.name}`}
                  >
                    {stepButton(
                      "−",
                      "minus",
                      () => onDecrease(product.id),
                      `Decrease quantity of ${product.name}`,
                    )}
                    <span className="qty-value" data-testid="qty" aria-live="polite">
                      {qty}
                    </span>
                    {stepButton(
                      "+",
                      "plus",
                      () => onIncrease(product.id),
                      `Increase quantity of ${product.name}`,
                    )}
                  </div>
                  <button
                    type="button"
                    className="link-btn"
                    data-testid="remove"
                    onClick={() => onRemove(product.id)}
                    aria-label={`Remove ${product.name} from cart`}
                  >
                    Remove
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <div className="cart-total-row">
          <span>
            Total <span className="cart-total-count">({itemCount} {itemCount === 1 ? "item" : "items"})</span>
          </span>
          <strong data-testid="total">{money(total)}</strong>
        </div>
        <section className="checkout" aria-labelledby="checkout-title">
          <div className="checkout-head">
            <h3 id="checkout-title">Checkout</h3>
            <p>All fields are required. This is a simulated order.</p>
          </div>
          <form className="checkout-form" onSubmit={handleSubmit} noValidate>
            {submitted && hasErrors ? (
              <div className="form-alert" role="alert">
                Please fix the highlighted fields below.
              </div>
            ) : null}
            <CheckoutField
              id="checkout-name"
              label="Name"
              testId="name"
              hintId="hint-name"
              hint="Enter the full name for the order."
              errorId="error-name"
              error={errors.name}
              showError={submitted}
              inputRef={nameRef}
              value={name}
              onChange={setName}
              autoComplete="name"
              placeholder="Jordan Rivera"
            />
            <CheckoutField
              id="checkout-email"
              label="Email"
              testId="email"
              hintId="hint-email"
              hint="Use a valid address like name@example.com."
              errorId="error-email"
              error={errors.email}
              showError={submitted}
              inputRef={emailRef}
              value={email}
              onChange={setEmail}
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
            />
            <CheckoutField
              id="checkout-address"
              label="Address"
              testId="address"
              hintId="hint-address"
              hint="Include street, city, and postal code."
              errorId="error-address"
              error={errors.address}
              showError={submitted}
              inputRef={addressRef}
              value={address}
              onChange={setAddress}
              autoComplete="street-address"
              placeholder="12 Trailhead Road, Bend, OR 97701"
            />
            <button type="submit" className="btn btn-primary btn-wide" data-testid="submit">
              Place order
            </button>
          </form>
        </section>
      </>
    );
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDialogElement>) => {
    trapFocus(event);
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal cart-modal"
      aria-labelledby="cart-title"
      tabIndex={-1}
      onCancel={onCancel}
      onClick={onDialogClick}
      onKeyDown={onKeyDown}
    >
      <div className="modal-shell">
        <div className="modal-bar">
          <h2 id="cart-title" className="modal-title">
            Your cart
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close cart"
            data-testid="cart-close"
          >
            <CloseIcon />
          </button>
        </div>
        <div className="modal-content cart-content">{content}</div>
      </div>
    </dialog>
  );
}

export default function App() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState<SortOrder>("");
  const [theme, setTheme] = useState<ThemeChoice>(readStoredTheme);
  const [systemDark, setSystemDark] = useState(() => {
    try {
      return window.matchMedia("(prefers-color-scheme: dark)").matches;
    } catch {
      return false;
    }
  });

  const [selected, setSelected] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});

  const detailsOpenerRef = useRef<HTMLElement | null>(null);
  const cartOpenerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    setSystemDark(media.matches);
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", handleChange);
      return () => media.removeEventListener("change", handleChange);
    }
    media.addListener(handleChange);
    return () => media.removeListener(handleChange);
  }, []);

  const resolvedTheme = theme === "system" ? (systemDark ? "dark" : "light") : theme;

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === THEME_KEY) {
        setTheme(readStoredTheme());
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const handleThemeChange = (value: ThemeChoice) => {
    setTheme(value);
    try {
      if (value === "system") window.localStorage.removeItem(THEME_KEY);
      else window.localStorage.setItem(THEME_KEY, value);
    } catch {
      return;
    }
  };

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const max = maxPrice.trim() === "" ? null : Number(maxPrice);
    const hasMax = max !== null && Number.isFinite(max);
    const result = products.filter((product) => {
      if (query && !product.name.toLowerCase().includes(query)) return false;
      if (category && product.category !== category) return false;
      if (hasMax && product.price > max) return false;
      return true;
    });
    if (sort === "asc") return [...result].sort((a, b) => a.price - b.price);
    if (sort === "desc") return [...result].sort((a, b) => b.price - a.price);
    return result;
  }, [search, category, maxPrice, sort]);

  const hasActiveFilters = Boolean(search || category || maxPrice || sort);

  const clearFilters = () => {
    setSearch("");
    setCategory("");
    setMaxPrice("");
    setSort("");
  };

  const cartLines = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, qty]) => ({ product: productById.get(id), qty }))
        .filter((line): line is { product: Product; qty: number } => Boolean(line.product)),
    [cart],
  );
  const itemCount = cartLines.reduce((sum, line) => sum + line.qty, 0);
  const total = cartLines.reduce((sum, line) => sum + line.product.price * line.qty, 0);

  const addToCart = (product: Product) => {
    setCart((current) => ({ ...current, [product.id]: (current[product.id] ?? 0) + 1 }));
  };

  const increase = (id: string) => {
    setCart((current) => ({ ...current, [id]: (current[id] ?? 0) + 1 }));
  };

  const decrease = (id: string) => {
    setCart((current) => {
      const nextQty = (current[id] ?? 0) - 1;
      if (nextQty <= 0) {
        const next = { ...current };
        delete next[id];
        return next;
      }
      return { ...current, [id]: nextQty };
    });
  };

  const remove = (id: string) => {
    setCart((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  };

  const openDetails = (product: Product, opener: HTMLElement) => {
    detailsOpenerRef.current = opener;
    setSelected(product);
  };

  const closeDetails = useCallback(() => setSelected(null), []);
  const closeCart = useCallback(() => setCartOpen(false), []);

  const handleAddFromDetails = (product: Product) => {
    addToCart(product);
    setSelected(null);
  };

  const openCart = (event: ReactMouseEvent<HTMLButtonElement>) => {
    cartOpenerRef.current = event.currentTarget;
    setCartOpen(true);
  };

  return (
    <div className="app">
      <header className="site-header">
        <div className="topbar">
          <div className="brand">
            <CompassMark />
            <div className="brand-text">
              <h1>Field Supply</h1>
              <p>Goods for trail, camp &amp; home</p>
            </div>
          </div>
          <div className="header-controls">
            <label className="theme-field" htmlFor="theme-select">
              <span className="theme-label">Theme</span>
              <select
                id="theme-select"
                data-testid="theme"
                value={theme}
                onChange={(event) => handleThemeChange(event.target.value as ThemeChoice)}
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
              onClick={openCart}
              aria-label={`Open cart, ${itemCount} ${itemCount === 1 ? "item" : "items"}`}
            >
              <CartIcon />
              <span>Cart</span>
              {itemCount > 0 ? (
                <span className="cart-badge" aria-hidden="true">
                  {itemCount}
                </span>
              ) : null}
            </button>
          </div>
        </div>
      </header>

      <main className="page">
        <section className="catalog-intro" aria-labelledby="catalog-heading">
          <div>
            <p className="eyebrow">Everyday essentials, field tested</p>
            <h2 id="catalog-heading">Explore the catalog</h2>
          </div>
          <p className="result-count" role="status" aria-live="polite">
            {filteredProducts.length} of {products.length} products
          </p>
        </section>

        <section className="filters" aria-label="Search, filter, and sort products">
          <div className="field field-search">
            <label htmlFor="search-input">Search</label>
            <input
              id="search-input"
              type="search"
              data-testid="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search products by name"
              autoComplete="off"
            />
          </div>
          <div className="field">
            <label htmlFor="category-select">Category</label>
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
          <div className="field">
            <label htmlFor="max-input">Max USD</label>
            <input
              id="max-input"
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              data-testid="max"
              value={maxPrice}
              onChange={(event) => setMaxPrice(event.target.value)}
              placeholder="Any"
            />
          </div>
          <div className="field">
            <label htmlFor="sort-select">Sort</label>
            <select
              id="sort-select"
              data-testid="sort"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortOrder)}
            >
              <option value="">Featured</option>
              <option value="asc">Low to High</option>
              <option value="desc">High to Low</option>
            </select>
          </div>
          <div className="filter-actions">
            <button
              type="button"
              className="btn btn-secondary clear-btn"
              data-testid="clear"
              onClick={clearFilters}
              disabled={!hasActiveFilters}
            >
              Clear filters
            </button>
          </div>
        </section>

        <section className="catalog" aria-label="Products">
          {filteredProducts.length === 0 ? (
            <div className="empty-state" data-testid="empty" role="status">
              <div className="empty-mark" aria-hidden="true">
                <svg viewBox="0 0 64 64" width="60" height="60" focusable="false">
                  <circle cx="27" cy="27" r="16" fill="none" stroke="currentColor" strokeWidth="3" />
                  <path
                    d="M39 39l14 14"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M20 27h14"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <h3>No products match</h3>
              <p>Try a different name, category, or price limit, or clear the filters to see everything.</p>
              <button type="button" className="btn btn-primary" onClick={clearFilters}>
                Show all products
              </button>
            </div>
          ) : (
            <ul className="product-grid">
              {filteredProducts.map((product) => (
                <li key={product.id}>
                  <article className="card" data-testid={`card-${product.id}`}>
                    <div className="card-media">
                      <img
                        src={assetUrl(product.images[0])}
                        alt={product.name}
                        width={400}
                        height={360}
                      />
                      <span className="card-cat">{product.category}</span>
                    </div>
                    <div className="card-body">
                      <h3 className="card-name">{product.name}</h3>
                      <div className="card-foot">
                        <span className="price" data-testid="price">
                          {money(product.price)}
                        </span>
                        <button
                          type="button"
                          className="btn btn-outline btn-small"
                          data-testid="details"
                          onClick={(event) => openDetails(product, event.currentTarget)}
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
        </section>
      </main>

      <footer className="site-footer">
        <p>
          <strong>Field Supply</strong> · A small simulated shop · Prices in USD
        </p>
      </footer>

      {selected ? (
        <DetailsDialog
          product={selected}
          openerRef={detailsOpenerRef}
          onClose={closeDetails}
          onAdd={handleAddFromDetails}
        />
      ) : null}

      {cartOpen ? (
        <CartDialog
          cart={cart}
          total={total}
          openerRef={cartOpenerRef}
          onClose={closeCart}
          onIncrease={increase}
          onDecrease={decrease}
          onRemove={remove}
          onOrderPlaced={() => setCart({})}
        />
      ) : null}
    </div>
  );
}

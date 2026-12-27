# Field Supply

Build a small English-language shop in the supplied React + TypeScript + Vite starter. Use CSS. Edit only src/ (keep products.json unchanged) and index.html. Keep the locked dependencies, scripts and public assets unchanged. No UI kits, backend, remote assets, APIs or payments. The production build must work in a subdirectory. Target the Chromium, Firefox and WebKit versions shipped with Playwright 1.64.1. Run npm run build before finishing.

Layout (visual design is yours)

    Field Supply                      Theme     Cart
    Search        Category        Max USD        Sort
    Product cards (image, name, USD price, Details)
    Product details dialog (gallery, price, Add to cart)
    Cart (line items and quantities, total)
    Checkout (name, email, address) → confirmation

Use all 300 records in src/products.json. Start in file order with at least the first 12 items reachable on the first page. Search as you type by case-insensitive name substring, combine with category and inclusive maximum whole-dollar price. Clear fields to reset. Sort numerically in both directions. Show a clear empty state. Prices are whole USD with no fees or tax.

Open details from a card. Show the selected name, price and first image. Provide a mobile image carousel with Next and Previous controls and horizontal touch swiping. Support keyboard use throughout, visible focus, modal focus containment, Escape and return focus. Respect reduced motion. Add one item from details and return to the catalog. The cart button opens the cart. Merge identical items, support increase, decrease and removal, update totals and show an empty cart state. Show checkout on the nonempty cart screen. All three fields are required. Keep useful hints visible while typing, identify errors accessibly on submit, reject malformed email, and show a visible confirmation after a valid simulated order.

Offer System (initial, follows live OS changes), Light and Dark. Apply to the whole page, retain explicit choice on reload and sync between open tabs. Adapt from 360 to 1440 CSS pixels without horizontal page overflow.

## Interaction contract

Add the following data-testid values to the corresponding visible elements for integration. These are handles, not a required visual layout. Use inputs for search, max and checkout fields, single selects with the specified values for the three menus, and keyboard-operable controls for actions. Money text includes the numeric amount, e.g. $47 or $47.00.

* search, category (empty value for all, Mug/Bottle/Pack), max, sort (asc/desc), theme (system/light/dark), cart
* card-001 through card-300 in display order, each contains its name, a price element and a details control (data-testid="price" and "details"). Use actual image elements for product photos. empty shows when nothing matches.
* dialog, photo (the current image element), next, prev, add
* line-001 etc. containing qty (plain number), plus, minus, remove. total and cart-empty
* name, email, address with hint-name, hint-email, hint-address, submit and success

Keep controls available in the relevant screen, including at mobile widths. No need to persist a cart across reloads.

Before writing or modifying any code, use the skill tool to load the modern-web-guidance skill by name. Follow its instructions. Use its local modern-web-guidance CLI to search for guidance relevant to the task, retrieve the relevant guides and read them. Apply the guidance during implementation and review; consult it again when needed. Do not merely mention the skill or rely on prior knowledge. Keep all task requirements and dependency constraints unchanged.

# TCGplayer Quick Add

A fast, keyboard-first front end for your TCGplayer seller inventory: add cards quickly, see what you already list, and edit your inventory in bulk.
It runs on top of the normal seller portal (`store.tcgplayer.com/admin`) using your own logged-in session.
Nothing leaves your browser except the same requests the portal itself makes.

## Install in Vivaldi (or any Chromium browser)

1. Open `vivaldi://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and pick this folder (the one containing `manifest.json`)
4. Open the seller portal, sign in, and press **Alt+Q** (or click the Quick Add pill, bottom right)

After editing any file here, click the reload arrow on the extension card, then refresh the portal tab.

## Add tab

1. Pick the **game** and **set** at the top. The whole set loads once (about 200 ms), then search is instant, by name or by number (`4`, `004/102`).
2. Type, move with the **arrow keys** (↑ ↓ ← → in grid view), press **Enter** to pick a card.
   Switch between **grid** (big card art) and **list** with the toggle next to the search box or **Alt+G**. Your choice is remembered.
   The little badges on each card show which printings exist: **N** normal, **H** holofoil, **R** reverse holofoil (**1** prefix = 1st Edition).
   Badges are looked up only for the cards on screen, a few at a time, then cached, so each card is only checked once.
3. Qty is focused and the price is prefilled from market. Press **Enter** again to add. Two Enters is the fast path.
   You don't have to wait for prices to load: qty is editable straight away, and an Enter pressed while it loads adds the card the moment prices arrive (single-finish cards only; if there's a finish to choose it waits for you).
4. Cards save in the background (up to 3 at a time, never two for the same card). Each save is re-read from TCGplayer to confirm it landed.

### Already listed? It tells you

Because it can mix live inventory with a pile you haven't sorted yet, every result is checked against what you currently list (one quick lookup per set):

- **Red glow, "Listed ×N"**: that card was already in your inventory *before tonight*. If the copy in your hand came out of your live pile, it is already counted, so think twice before adding it. The panel shows a red banner with the exact conditions and finishes.
- **Green, "Tonight ×N"**: you added that card earlier tonight with this tool.
- Type-ahead (Enter before prices load) never auto-adds a card that was listed before tonight.

"Tonight" means since the most recent 6 AM (change the hour in the gear menu). It is worked out from your own add history in this browser, so cards added to your inventory by other means count as "before tonight".

## Inventory tab

Press **Alt+I** (or click Inventory). The first time it reads everything you list (a minute or two, a few cards at a time, with a progress bar), then keeps it cached. Press **Sync** any time to refresh.

- **Table** with one row per listing: card, condition and finish, qty, your price, market, lowest, how far off market you are, and total value.
- **Search, filters and sorting**: name or number, condition, finish, game, and **All / Tonight / Before tonight**. Sort by name, set, price, quantity, value, or how far over or under market you are.
- **Edit in place**: change a qty or price and press **Enter** (it moves to the next row). **Esc** cancels. Odd prices (more than 3x from market) ask you to confirm.
- **Bulk**: tick rows, then **Reprice** to a percentage of market or lowest listing (never below your minimum), or **Set qty to 0**. Both ask for a second click to confirm.
- Every change goes through the same save queue as adding cards, and is re-read from TCGplayer to confirm it landed.

## Keys

| Key | Does |
| --- | --- |
| `Alt+Q` | Open / close |
| `Alt+A` / `Alt+I` | Add tab / Inventory tab |
| `Alt+G` | Grid / list view (Add tab) |
| `Alt+←` `Alt+→` | Switch finish (Holofoil / Reverse Holofoil / Normal) |
| `Alt+1` … `Alt+5` | Condition NM / LP / MP / HP / DMG |
| `Alt+M` / `Alt+L` | Set price to market / lowest listing |
| `Tab` | Qty ↔ price |
| `Esc` | Back to search, then close |

The gear icon sets your pricing rule (percent of market or lowest, minimum price, default condition) and when "tonight" starts.
If a price is more than 3x away from market you are asked to press Enter a second time.

## Dry run vs Live

It starts in **DRY RUN**: everything works and the queue fills, but nothing is sent to TCGplayer, including inventory edits.
Click the pill twice to go **LIVE**. Do one test change first and check it in the portal.

## Good to know

- This is an **unofficial** tool and is not affiliated with or endorsed by TCGplayer. Use it with your own seller account, at your own risk, and check TCGplayer's terms of service for automation before relying on it.
- Adding **adds** to what you already list for that exact condition and finish. Editing in the Inventory tab **sets** the exact quantity and price.
- This uses TCGplayer's internal portal endpoints (the same ones the page uses). They are undocumented, so a portal update could break it.
- It does not touch your inventory visibility. If your inventory status is Hidden, new listings stay hidden until you turn it live in the portal.

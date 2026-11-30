# TCGplayer Quick Add

A fast, keyboard-first front end for TCGplayer, in two modes:

- **Seller** (on the seller portal): add cards quickly, see which prices are outdated, and edit your inventory in bulk.
- **Buyer** (on tcgplayer.com product pages): see every listing of a card sorted by type and condition, and find the cheapest Near Mint Reverse Holofoil (or any combination) in one click.

It runs on top of the normal TCGplayer pages using your own browser session.
Nothing leaves your browser except the same requests TCGplayer's own pages make.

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
3. Qty is focused and the price is prefilled from your pricing rule. **Qty shows what you list right now** (1 for a new card) and saving **sets it to exactly the number in the box**, so putting 1 leaves you with 1 no matter what was there. Type `+1` (or `-1`) to mean "one more (or fewer) than I have", or scroll the box. Press **Enter** to save. For a new card, Enter, Enter is still the fast path. If nothing would change (same quantity and price) it says so instead of saving.
   You don't have to wait for prices to load: qty is editable straight away, and an Enter pressed while it loads adds the card the moment prices arrive (single-finish cards only; if there's a finish to choose it waits for you).
4. Cards save in the background (up to 3 at a time, never two for the same card).

### Saves wait a minute before they're checked

TCGplayer's database is slow to show a change, so a save isn't re-read right away. After the send, the item in **This session** shows **Sent. Checking TCGplayer in 0:59** and the app already shows the new quantity and price (search highlights, the quantity box, the Inventory tab), so nothing looks stale and a second change to the same listing starts from the right number. After a minute (**Check now** skips the wait) TCGplayer is asked what it holds:

- It matches: the item turns green, **Saved**.
- It doesn't yet: the item turns amber, **unconfirmed**, with "Its database can lag a few minutes, so press Recheck shortly." Nothing is wrong; press **Recheck** a bit later. The app goes back to showing what TCGplayer reports.
- If you change the same listing again meanwhile, the earlier save is marked replaced and the later one is the one that's confirmed.

Items still being confirmed count toward "Tonight", so a card isn't entered twice while it waits. They survive closing the page, and checking resumes when you reopen it.

### The This session list

- **Check all** (the round refresh icon next to the title) asks TCGplayer about every pending save right now, three at a time, without waiting out the minute: saves still being checked, unconfirmed ones, and ones that couldn't be reached. It spins while it works and says how many are still waiting. It's greyed out when nothing is pending.
- Each item shows a small **timestamp** (the time today, or the date and time for other days).
- The top right shows **cards · copies · value**, for example `34 cards · 41 copies · $212.50` (cards = different cards, copies = total quantity added).
- The session starts at the most recent 6 AM (the "Tonight" hour in settings). The line under the title says when (**Since today 6:00 AM**). Click it to **backdate** the session: pick an earlier date and time and everything saved since then counts in the totals and in the green "Tonight" markers. Older items stay in the list, dimmed. **Auto** goes back to the normal start.
- **Export CSV** (the download icon) saves every price you've entered with this tool, including earlier days, as `tcgplayer-prices-YYYY-MM-DD.csv`: date, time, whether it was this session, action, status, card, set, number, finish, condition, quantity, copies added, the price you entered, the price it replaced, TCGplayer's market price and lowest listing at the time, product ID, SKU and a link. Handy for giving a price list to someone (or something) to review later. It covers the last 1,000 saves kept in the log. Prices saved by older versions have blank "previous / market / lowest" columns.

### What you list now

Every card in the search results carries a line like **you list H NM ×2 · LP ×1** (a letter for the printing when a card has more than one). Opening a card shows a **You list now** box with a pill for each condition and printing you have (**NM ×2 $3.00**); click one to jump to it. The printing chips show **×3 listed** and the condition chips show **· ×2**, and a card you don't list says so.

### The card panel fits your window

The middle panel (card art, finish and condition chips, quantity, price, the save button) scales itself down just enough to fit the window, so you don't scroll. On a tall window it stays full size; on a short one it shrinks (down to about 60%, after which it scrolls instead so the text stays readable). It re-fits when you resize the window or when a banner or hint adds a line.

### Back to a card you just saved

Click any item in the **This session** list (right side, in both the Add and Inventory tabs) to open that card again on the seller side, on the same condition and finish, showing what's listed now. Handy for fixing a quantity or price. (The Retry and Recheck buttons still do their own thing.)

### Send a card to your buyer tab

If you run the seller portal and tcgplayer.com side by side (a split window works well), the **Compare in Buyer ↗** button in the Add tab, the **Open in Buyer ↗** button that appears on a card's page in the seller portal, and the Buyer tab's finder all send the card to the tcgplayer.com tab you have open, and its overlay shows that card's listings. From the Add tab the buyer view opens on the **condition and printing you have selected**, sorted by **price alone** (no shipping), so you see who undercuts you at that exact condition; a type or condition the card doesn't have is ignored. Your tabs talk through the extension's own storage; nothing goes over the network. The buyer tab that's on screen announces itself every few seconds, so if none is open (or it's in a background tab), a new tcgplayer.com tab opens instead.

**Automatic:** tick **Show the card in my buyer tab when I pick it** in the gear menu and every card you pick (and each finish or condition you switch to) is shown in your open tcgplayer.com tab, on that condition and type, sorted by price alone. It only uses a buyer tab that's already open and never opens tabs by itself; with none open it does nothing.

### Finding a card by number

- **In a set** (pick the set first): just type the number, `63`, `#63` or `063/193`. Matching numbers come first.
- **Across all sets**: type a set and a number, like `sv02 63`, `paldea 63/193` or `base 4`. The set is found from its name or code. A bare number (`63`, `063/193`) looks in the sets you've been using lately, and a full `63/193` only keeps cards whose printed total matches.
- **Just a number and total, no set or name** (`073/103`): the cards from the sets you use show first, then, once you stop typing for a moment, every set that could hold it is read (4 at a time, with "Looking through every set… 40 of 280" under the results) and matches appear as they're found. Each set's printed total is remembered, so the next time only sets with that total are read and the answer is nearly instant. A bare number without a total (`63`) still only looks in your recent sets, since it would match something in nearly every set.
- **A card name and its number**, either order: `jangmo-o 073/103` or `073/103 jangmo-o`. When the words aren't a set, the name is searched and only the cards with that number are kept. (A bare `073/103` can only look in the sets you've used lately; add the name and it finds the card in any set.)
- **Buyer search** also takes a full number like `063/193` (it tries the zero-padded form modern sets use, then the plain one older sets use), and a name plus number like `jangmo-o 073/103`.

### Cards you already list come first

When you search, cards you already list jump to the top (with a quiet "you list ×N" note), keeping the usual order inside each group. Browsing a set with an empty search keeps number order. Turn it off in the gear menu ("Cards I list come first in search").

### Price bubbles and the price box

The **Market / Lowest / Last sold** bubbles show the amounts for the condition and finish you've selected (the small label next to them says which), and the bubble you last used is outlined. The price box follows you: pick **Lowest** for Near Mint Reverse Holofoil, switch to Moderately Played, and the box becomes that condition's lowest. Only a price you typed (or nudged with the wheel) stays put. Each condition has its own numbers; for example one card's Near Mint Reverse Holofoil can have a lowest of $0.04 while its Moderately Played is $0.15.

Note that TCGplayer's "Lowest" for a condition is the cheapest listing by **price + shipping**, so it can differ from the cheapest price alone.

### Mouse wheel on the numbers

Hover the **Qty** or **price** box and scroll: up is more, down is less. Quantity steps by 1, price by 1¢ (hold **Shift** for 10¢). In the Inventory table the wheel only works on the cell you've clicked into (so scrolling the table can never change a price by accident), and it saves a moment after you stop; odd prices still ask you to confirm.

### Outdated prices light up (search and inventory)

- **Red glow, "⏱ 52d old"**: one of your listings of that card has a price that was set more than 30 days ago. The panel shows a red banner with each outdated listing (age, your price, market), and the condition chip carries the age. Change the number of days in the gear menu.
- **Green, "Tonight ×N"**: you added that card earlier tonight with this tool. "Tonight" means since the most recent 6 AM (also in the gear menu).
- Type-ahead (Enter before prices load) never auto-adds onto an outdated listing. Adding onto a listing re-prices every copy of it to the price you enter.

**How the age is known.** TCGplayer doesn't record when a price was set, so this tool keeps its own record. The first time it sees a price it dates it to the date you give under "Current prices were set on" (gear menu, or the prompt at the top of the Inventory tab), or to today if you haven't said. The clock restarts whenever it sees the price change, or you add a card or reprice through the tool. A quantity-only edit doesn't restart it. Click a red pill (or use **Mark prices current**) to say you've reviewed a price and want to clear the flag.

The highlights in search rely on the inventory being read, which happens automatically in the background when you open the overlay (and is cached).

## Inventory tab

Press **Alt+I** (or click Inventory). The first time it reads everything you list (a minute or two, a few cards at a time, with a progress bar), then keeps it cached. Press **Sync** any time to refresh.

- **Table** with one row per listing: card, condition and finish, qty, your price, market, lowest, how far off market you are, and total value.
- **Search, filters and sorting**: name or number, condition, finish, game, and **All / Outdated / Tonight**. Outdated rows are tinted red with a clickable "⏱ 52d old" pill, and the red "outdated" count above the table jumps to them. Sort by oldest price, name, set, price, quantity, value, or how far over or under market you are.
- **Edit in place**: change a qty or price and press **Enter** (it moves to the next row). **Esc** cancels. Odd prices (more than 3x from market) ask you to confirm.
- **Bulk**: tick rows, then **Reprice** to a percentage of market or lowest listing (never below your minimum), **Mark prices current**, or **Set qty to 0**. Reprice and removal ask for a second click to confirm.
- Every change goes through the same save queue as adding cards, and is re-read from TCGplayer to confirm it landed.

## Reprice tab

Press **Alt+R** (or click Reprice, next to Add and Inventory). It is a way to let an AI assistant review your prices and then push the ones you agree with, for sellers who don't have TCGplayer's own CSV import. Three steps on one screen:

1. **Export.** **Download CSV** saves your in-stock listings: SKU, card, set, number, finish, condition, qty, your price, **market**, **lowest listing**, last sold, how old the price is, then a **New price** column (starting equal to your price) and a **Reason** column. **Copy prompt** copies instructions to give the assistant with the file: what each column means, a goal, a floor, a biggest allowed move and a "leave it alone if close" band. The prompt is editable. Choose **Re-checked only** (the default: it leaves out listings still flagged outdated, because those are usually cards whose old data you haven't re-entered yet, so their price, quantity and age aren't reliable), **Everything in stock**, or **Outdated prices only**, and a **Goal**: Balanced, Sell faster, Protect margin, or **Tiers** (below). Over 700 listings are split into parts so each fits in one chat message.
2. **Import.** Choose the CSV the assistant gives back, or paste its whole reply (the CSV is picked out of the code block). Only the **SKU** and **New price** (and Reason) columns are read, so the assistant can send back just the rows it changed.
3. **Review.** Every change is shown with the old and new price, change in dollars and percent, the new price as a share of market, and the assistant's reason, plus totals: how many prices change, the value of those listings before and after, raises vs cuts, priced-vs-market before and after, and the value of your whole inventory before and after. Each row has a checkbox; filters show raises, cuts, rows that need a look, and rows switched off.
   - Rows are flagged: **Changed since export** (the price on TCGplayer is no longer the one in the file; switched off), **Below your floor** (switched off), **Big move** (over 40%), **Far from market** (over 3x or under a third), **Condition order** (a worse condition priced above a better one).
   - Rows that aren't in your stock, blank or unreadable prices, and duplicates are skipped and listed.
4. **Apply.** The button asks for a second click. Changes go through the same verified save queue as everything else, in **price-only** mode: the quantity is re-read right before each save and left exactly as it is, and a price you changed by hand since the export is **never overwritten** (that row is skipped and says so). They go out **one at a time with a short pause** (about one a second) instead of in a burst. In **Dry run** nothing is sent. After a live apply there is an **Undo this batch** button that puts the old prices back (again only where the price is still the one the batch set).

**Wide net: market-based (cart optimizer) goal.** Built around how TCGplayer's cart optimizer buys: it rebuilds a cart from as few sellers as it can, and shipping is charged per seller ($1.49 under $5 from one seller, your own rate from $5 up). On cheap cards shipping dwarfs a few cents of price, so being able to fill a whole cart matters more than being the lowest. Prices are based on where sales actually happen, not on what a card cost you:
- **Anchor** is the market price (the average of recent sales). If the last sale is more than 15% under market, the card is cooling off and the anchor is the average of the two. A last sale above market is ignored: TCGplayer counts it as price plus shipping, so it reads high on cheap cards.
- **Target** is the anchor minus your "Under market by %" (5% to start), to the cent, never under your floor ("Never below").
- **Visibility guard:** never more than "At most above lowest" ($0.25 to start) or 10% of the lowest, whichever is larger, over the lowest listing. On cards of $1 or more a lowest under 60% of the anchor is ignored (an outlier or a stale market). The listing page is ordered by price plus shipping, so this keeps you from drifting far out of sight, while the optimizer still finds you.
It is a starting point to tune, and the first pass can move a lot of prices (raise "Biggest single move" or apply in stages).

**Seller level.** Pick your level to see how much of your item limit you use (every copy counts: 100 items at Level 1, 500 at Level 2, 50,000 at Level 3, none at Level 4) and your listed value against its limit.

**Order math.** A table of what one order nets after TCGplayer's fees (10.75% commission, 2.5% plus $0.30 transaction fee) and your postage, from a one-card $0.05 order up to $100, using your own shipping rate and postage figures. It shows the order that just reaches $5 nets less than one just under it, because shipping drops from $1.49 to your rate.

## Buyer mode

Open `www.tcgplayer.com` on **any page** (the home page is fine), press **Alt+Q**, and search for any card right in the overlay. You never need to browse TCGplayer's product pages one by one: pick a card, compare, pick the next. If you happen to be on a card's page, it opens straight to that card. (The extension stays off cart, checkout, account and login pages.)

- **Cheapest by type and condition**: a grid with a row per printing (Normal, Holofoil, Reverse Holofoil…) and a column per condition, each cell showing the cheapest price + shipping and how many listings exist. The overall cheapest is starred, the cheapest in each condition is green. **Click a cell** to see just those listings (click again to clear). That is the "cheapest Near Mint Reverse Holo" answer in one click.
- **Yellow glow = priced under the grade below.** A listing glows yellow on its right edge (the green star is on the left) when it costs less than the **cheapest listing of the condition under it** for the same type, for example a Near Mint at 3¢ when the cheapest Lightly Played is 8¢. The count shows above the list, and a cell in the grid glows when its cheapest is under the cheapest of the next worse condition. It uses the same price as the grid (price + shipping, or price only on a price-only sort) and follows your filters.
- **Back and forward**: the **‹ ›** buttons next to the search box (or your mouse's back and forward buttons) step through the cards you've opened, restoring the filters and sort you had on each.
- **Price only**: when the sort is **Price only** (low to high or high to low), the grid above shows each cell's cheapest price **without shipping**, and the highlighted cheapest follows it. On any other sort it's price + shipping, as before.
- **Filters**: type and condition chips (with counts, pick several), language, Direct only, Gold Star only, minimum quantity.
- **Sorting**: price + shipping, **type then condition then price**, condition then type, price only (either way), most copies, best seller rating. Price and quantity sorts are done by TCGplayer, so you get the true top of the list. **Group by type** splits the list under a header per printing; when you sort or group by type, each type is loaded on its own so cheap Normals never push the Reverse Holos off the list.
- Up to 300 listings load at first (more with **Load more**). Each row has an **Open ↗** link that takes you to that card on TCGplayer with the same type, condition and language already selected. Nothing is ever bought for you.

**Why the listings aren't inside the seller portal view.** TCGplayer only serves its marketplace listings to its own website: the listings service answers anything else with "403 Forbidden", browsers won't let the seller portal read it, and TCGplayer pages can't be embedded. This tool does not try to get around that. So on the seller portal the **Buyer** tab is a card finder, and **Open the Buyer view on TCGplayer** carries your search over to a tcgplayer.com tab where the full comparison lives. Keep that tab open next to the portal tab and flip between them.

## Keys

| Key | Does |
| --- | --- |
| `Alt+Q` | Open / close |
| `Alt+S` / `Alt+B` | Seller mode / Buyer mode |
| `Alt+A` / `Alt+I` / `Alt+R` | Add tab / Inventory tab / Reprice tab (seller) |
| `Alt+G` | Grid / list view (Add tab) |
| `Alt+←` `Alt+→` | Switch finish (Holofoil / Reverse Holofoil / Normal) |
| `Alt+1` … `Alt+5` | Condition NM / LP / MP / HP / DMG |
| `Alt+M` / `Alt+L` | Set price to market / lowest listing |
| `Tab` | Qty ↔ price |
| `Esc` | Back to search, then close |

The gear icon sets your pricing rule (percent of market or lowest, minimum price), the **default finish and condition** a card opens on (say Reverse Holofoil and Near Mint; a card without that finish opens on its first one), an optional **"If the % changes nothing, take 1¢ off"** (so on cheap cards 98% of $0.19, which is still $0.19, becomes $0.18; it never goes below $0.01 and only applies when the percent is under 100), when "tonight" starts, after how many days a price is outdated, and when your current prices were set.
If a price is more than 3x away from market you are asked to press Enter a second time.

## Dry run vs Live

It starts in **DRY RUN**: everything works and the queue fills, but nothing is sent to TCGplayer, including inventory edits.
Click the pill twice to go **LIVE**. Do one test change first and check it in the portal.

## Good to know

- This is an **unofficial** tool and is not affiliated with or endorsed by TCGplayer. Use it with your own seller account, at your own risk, and check TCGplayer's terms of service for automation before relying on it. TCGplayer's Terms of Service say you agree not to "crawl, scrape or spider" its websites without permission, its API terms single out scripts and browser add-ons that collect pricing, and bulk CSV import is an official feature reserved for Level 4 sellers. The Reprice tab saves one listing at a time the way the seller portal does, but whether TCGplayer is comfortable with that is its call, not this tool's. Ask TCGplayer Seller Support if you need to be sure.
- Saving from the Add tab and editing in the Inventory tab both **set** the exact quantity and price for that condition and finish (nothing stacks on top of what's already there). "Added tonight" counts how much the quantity went up.
- This uses TCGplayer's internal endpoints (the same ones its own pages use). They are undocumented, so a TCGplayer update could break it. Buyer mode makes a handful of small requests when you open a card (one per type and condition, plus pages of listings).
- The extension also runs on `www.tcgplayer.com` (except cart, checkout, account, login and orders pages), so your browser may ask you to approve that extra access when you reload it.
- It does not touch your inventory visibility. If your inventory status is Hidden, new listings stay hidden until you turn it live in the portal.

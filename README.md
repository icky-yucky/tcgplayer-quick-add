# TCGplayer Quick Add

A fast, keyboard-first way to add cards to your TCGplayer seller inventory.
It runs on top of the normal seller portal (`store.tcgplayer.com/admin`) using your own logged-in session.
Nothing leaves your browser except the same requests the portal itself makes.

## Install in Vivaldi

1. Open `vivaldi://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and pick this folder (the one containing `manifest.json`)
4. Open the seller portal, sign in, and press **Alt+Q** (or click the Quick Add pill, bottom right)

After editing any file here, click the reload arrow on the extension card, then refresh the portal tab.

## Using it

1. Pick the **game** and **set** at the top. The whole set loads once (about 200 ms), then search is instant, by name or by number (`4`, `004/102`).
2. Type, move with the **arrow keys** (↑ ↓ ← → in grid view), press **Enter** to pick a card.
   Switch between **grid** (big card art) and **list** with the toggle next to the search box or **Alt+G**. Your choice is remembered.
   The little badges on each card show which printings exist: **N** normal, **H** holofoil, **R** reverse holofoil (**1** prefix = 1st Edition).
   Badges are looked up only for the cards on screen, a few at a time, then cached, so each card is only checked once.
3. Qty is focused and the price is prefilled from market. Press **Enter** again to add. Two Enters is the fast path.
   You don't have to wait for prices to load: qty is editable straight away, and an Enter pressed while it loads adds the card the moment prices arrive (single-finish cards only; if there's a finish to choose it waits for you).
4. Cards save in the background (up to 3 at a time, never two for the same card). Each save is re-read from TCGplayer to confirm it landed.

| Key | Does |
| --- | --- |
| `Alt+Q` | Open / close |
| `Alt+G` | Grid / list view |
| `Alt+←` `Alt+→` | Switch finish (Holofoil / Reverse Holofoil / Normal) |
| `Alt+1` … `Alt+5` | Condition NM / LP / MP / HP / DMG |
| `Alt+M` / `Alt+L` | Set price to market / lowest listing |
| `Tab` | Qty ↔ price |
| `Esc` | Back to search, then close |

The gear icon sets your pricing rule (percent of market or lowest, minimum price, default condition).
If a price is more than 3x away from market you are asked to press Enter a second time.

## Dry run vs Live

It starts in **DRY RUN**: everything works and the queue fills, but nothing is sent to TCGplayer.
Click the pill twice to go **LIVE**. Do one test card first and check it in the portal.

## Good to know

- This is an **unofficial** tool and is not affiliated with or endorsed by TCGplayer. Use it with your own seller account, at your own risk, and check TCGplayer's terms of service for automation before relying on it.

- Quantity is **added** to what you already list for that exact condition and finish. Price is set to the one you enter.
- This uses TCGplayer's internal portal endpoints (the same ones the page uses). They are undocumented, so a portal update could break it.
- It does not touch your inventory visibility. If your inventory status is Hidden, new listings stay hidden until you turn it live in the portal.

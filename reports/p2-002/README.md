# P2-002 Desktop mega-menu accessibility

**Status. Fixed and verified locally.**

The desktop header used mouse enter and leave events to control a shared dropdown placed after the header actions. Each Buy, Rent and Resale chevron was part of a direct navigation link, leaving keyboard users without a control to reveal its submenu.

The header now keeps each label as its original link and gives its chevron a native disclosure button with `aria-expanded` and `aria-controls`. Each panel follows its button in DOM order and retains its full-width positioning. Mouse hover opens the panel with a delayed close across the gap. Clicking a hovered chevron keeps the panel open when the pointer moves away, and clicking again closes it. A single state controls the active panel. Escape closes it and restores focus to its button. Focus leaving the disclosure or a click outside closes it. The toggles and submenu links show a blue focus outline. The header reserves the active label's width to prevent a shift when it becomes bold.

## Verification

Chromium ran against isolated local copies with a synthetic API fixture and blocked external browser requests. The preview used a local Arial fallback for Manrope.

- Enter and Space each opened and closed Buy, Rent and Resale at all six desktop sizes.
- Tab and Shift+Tab traversed all 61 submenu links in order. Tab and Shift+Tab out of each disclosure closed it. The toggle and focused submenu link had visible 2px outlines.
- Hover, pointer travel into the panel, click-to-open, click-to-close, outside click, one-open-at-a-time behavior and Escape focus restoration passed at all six desktop sizes.
- All 61 submenu labels and destinations matched the baseline. Each direct route and the first submenu route in each panel were activated successfully.
- Document width matched the viewport. Header geometry stayed stable while opening panels, and every panel fit on screen and matched its baseline dimensions. Reva launcher bounds matched the baseline at all seven sizes, and the launcher remained reachable. The mobile drawer screenshots match pixel for pixel outside the Next.js development indicator.
- TypeScript and `git diff --check` passed. The first 768×1024 run timed out during the preview's initial compile and passed on rerun.

## Screenshots

| Viewport | Result | Before | After |
| --- | --- | --- | --- |
| 768×1024 | Desktop pass | [Buy hover](before-768x1024-buy-hover.png) | [Buy hover](after-768x1024-buy-hover.png) |
| 1024×768 | Desktop pass | [Buy hover](before-1024x768-buy-hover.png) | [Buy hover](after-1024x768-buy-hover.png) |
| 1366×768 | Desktop pass | [Buy hover](before-1366x768-buy-hover.png) | [Buy hover](after-1366x768-buy-hover.png) |
| 1440×900 | Desktop pass | [Buy hover](before-1440x900-buy-hover.png) | [Buy hover](after-1440x900-buy-hover.png) · [Buy keyboard](after-1440x900-buy-keyboard.png) |
| 1920×1080 | Desktop pass | [Buy hover](before-1920x1080-buy-hover.png) | [Buy hover](after-1920x1080-buy-hover.png) |
| 2560×1440 | Desktop pass | [Buy hover](before-2560x1440-buy-hover.png) | [Buy hover](after-2560x1440-buy-hover.png) |
| 390×844 | Mobile drawer and Reva pass | [Drawer](before-390x844-drawer.png) | [Drawer](after-390x844-drawer.png) |

Additional keyboard screenshots show [Rent](after-1440x900-rent-keyboard.png) and [Resale](after-1440x900-resale-keyboard.png). The [baseline](before.json), [patched](after.json) and [layout](layout.json) measurements are included.

# P2-003 Mobile navigation drawer

**Status. Fixed and verified locally.**

The drawer and its backdrop were positioned above the header. Opening the drawer changed the hamburger to a close icon in place, so the visible panel covered the only close button. At the center of that button, `document.elementFromPoint` resolved to drawer content at every tested size.

The drawer now uses a native modal dialog and puts a 44×44 CSS pixel close button with the existing X icon in its sticky, safe-area-aware header. The modal sits above the page and Reva. Opening focuses the close button and Tab stays within the drawer. The button, Escape and backdrop dismiss the drawer and return focus to the hamburger. Selecting a destination closes the drawer before navigation. The drawer locks the page's scroll and restores the previous styles on dismissal or unmount. Its own content can scroll, and a viewport width change dismisses it. A height-only change lets the drawer adapt to the available space. The panel slides and its backdrop fades, with reduced-motion support.

## Local verification

Chromium ran against isolated localhost previews with a synthetic API fixture and external browser requests blocked. The previews used a local Arial fallback for Manrope.

- `elementFromPoint` found the internal close button at its center at all seven sizes, including after scrolling the drawer. Pointer click passed at all sizes, and touch tap passed at all six mobile and tablet sizes.
- Enter opened the drawer. Tab and Shift+Tab wrapped within it, Escape restored hamburger focus, and backdrop dismissal and link navigation passed. The background resisted wheel scrolling while open and scrolled again after closing.
- At a 210px viewport height, the panel had its own scroll range and the close control remained reachable after scrolling to the bottom. Changing width restored focus and removed the scroll lock.
- The drawer caused no header or main-content layout shifts. Reva's closed-state bounds matched the baseline and its launcher remained reachable after dismissal.
- The 320px homepage has a pre-existing 344px document width from cards outside the header. While the drawer was open, scroll locking clipped the existing overflow to 320px without shifting the header or main content. The full 320px zero-overflow check used Contact.
- At 1440×900, the Buy, Rent and Resale menus passed hover, click, keyboard activation, Tab traversal through all 61 submenu links, Escape focus restoration and direct-link destination checks.
- TypeScript and `git diff --check` passed.

## Before and after

| Viewport | Result | Baseline | Patched |
| --- | --- | --- | --- |
| 320×800 | Touch, pointer and keyboard pass on Contact | [Before](before-320x800-drawer.png) | [After](after-320x800-drawer.png) |
| 360×800 | Touch, pointer and keyboard pass | [Before](before-360x800-drawer.png) | [After](after-360x800-drawer.png) |
| 390×844 | Touch, pointer and keyboard pass | [Before](before-390x844-drawer.png) | [After](after-390x844-drawer.png) |
| 430×932 | Touch, pointer and keyboard pass | [Before](before-430x932-drawer.png) | [After](after-430x932-drawer.png) |
| 768×1024 | Touch, pointer and keyboard pass | [Before](before-768x1024-drawer.png) | [After](after-768x1024-drawer.png) |
| 1024×768 | Touch, pointer and keyboard pass | [Before](before-1024x768-drawer.png) | [After](after-1024x768-drawer.png) |
| 1440×900 | Desktop drawer and mega-menus pass | [Before](before-1440x900-drawer.png) | [After](after-1440x900-drawer.png) |

[Baseline measurements](before.json) · [Patched measurements](after.json) · [Playwright test](verify.cjs) · [Scrolled drawer with reachable close control](after-390x844-internal-scroll.png)

The 320px homepage check includes [before](before-320x800-home-drawer.png) and [after](after-320x800-home-drawer.png) screenshots and [patched measurements](after-home320.json).

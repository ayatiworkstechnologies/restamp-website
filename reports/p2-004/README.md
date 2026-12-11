# P2-004 Responsive hero banner cropping

**Status. Fixed and verified locally.**

The homepage hero is a single art-directed `<picture>`. It uses [1440×600 artwork](../../public/images/restamp-web-banner-2.png) through 1440px and selects the [2048×600 artwork](../../public/images/restamp-web-banner-12.png) at 1441px and above. A third banner file, `restamp-web-banner-122.png`, is unreferenced. The hero has no slides, indicators or controls. The Recommended Projects, Recently added properties and Verified properties carousels are separate listing sections.

The container switched to a fixed 600px height at 768px. With `object-fit: cover` and centered positioning, the standard art remained 1440px wide at that height. At 1024px, 208 source pixels were cut from each side, clipping the right-hand feature labels. At 768px, 336 pixels were cut from each side.

The hero now keeps the artwork's 1440:600 aspect ratio up to the 1280px desktop breakpoint. The Search card overlaps the bottom of the artwork by 24px from 768px through 1279px, clearing the badges while keeping the card aligned with the banner. The existing phone layout, desktop height, desktop Search overlap and source selection stay the same. Both original art files were reused.

## Verification

- All six feature badges were visible at 768×1024 and 1024×768. The measured tablet hero heights were 320px and approximately 427px. The image scaled proportionally at both sizes.
- Search input, select and submit hit targets passed at all ten sizes in the patched preview. A search for Anna Nagar submitted to the local Buy route at 1024×768.
- Header and Reva bounds matched the baseline at all ten sizes. The mobile drawer passed touch opening and dismissal with focus restoration at 1024×768. At 1440×900, desktop mega-menu hover, click, keyboard activation, Tab traversal through all 61 links and Escape passed.
- Both arrows scrolled each of the three listing carousels at 1024×768 with synthetic listings. No hero carousel exists in this checkout.
- Hero and Search geometry matched the baseline at the eight phone and desktop sizes. At 2560px, the approved desktop Search overlap still covers a small corner of the bottom-left badge's background. Its icon and text remain visible.
- Holding back the banner image at both tablet widths confirmed that the hero and Search positions stayed fixed after image decode. Document width matched the baseline at every size. The existing 320px locality-card overflow is documented in [P5-001](P5-001.md).
- Chromium ran against isolated local previews with blocked external requests and mocked APIs. The screenshots use an Arial fallback for Manrope. TypeScript and `git diff --check` passed.

## Artwork screenshots

| Viewport | Artwork | Baseline | Patched |
| --- | --- | --- | --- |
| 320×800 | Standard | [Before](before-320x800.png) | [After](after-320x800.png) |
| 360×800 | Standard | [Before](before-360x800.png) | [After](after-360x800.png) |
| 390×844 | Standard | [Before](before-390x844.png) | [After](after-390x844.png) |
| 430×932 | Standard | [Before](before-430x932.png) | [After](after-430x932.png) |
| 768×1024 | Standard | [Before](before-768x1024.png) | [After](after-768x1024.png) |
| 1024×768 | Standard | [Before](before-1024x768.png) | [After](after-1024x768.png) |
| 1366×768 | Standard | [Before](before-1366x768.png) | [After](after-1366x768.png) |
| 1440×900 | Standard | [Before](before-1440x900.png) | [After](after-1440x900.png) |
| 1920×1080 | Wide | [Before](before-1920x1080.png) | [After](after-1920x1080.png) |
| 2560×1440 | Wide | [Before](before-2560x1440.png) | [After](after-2560x1440.png) |

[Baseline measurements](before.json) · [Patched measurements](after.json) · [Image load layout measurements](image-load-layout.json) · [Playwright verification](verify.cjs)

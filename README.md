# UWM Canvas Dark for Chrome on Windows

Load the `build/extension` folder with **Load unpacked** on Chrome’s Extensions
page. Remove older UWM Canvas theme entries before testing this build. The popup
offers Light, Dark, System, and independent full page width. Turning **Enabled**
off disables the stylesheet redirects as well and reloads the current Canvas tab.
Light uses Canvas's light colors even when Windows is set to Dark. System
changes the page palette when Windows changes appearance.

## How colors are applied

The compiler reads the current UWM Canvas index and inventories each file in
`Desktop/UWM Brandable`. Chrome uses a packaged stylesheet for an exact indexed
URL requested by UWM Canvas. Each copy keeps Canvas's rules in their original
order, with the original selectors, pseudo-classes, transitions, and layout.
The compiler changes color values and resolves relative asset URLs against the
original CDN so those assets load in their original location. The original
color is the Light branch of each `light-dark()` expression.
Packaged stylesheet paths derive from the published CSS and any rebased asset
URLs. A palette-only rebuild can replace the file in place while Chrome still
has the same redirect registered. Reload the extension after upgrading from
1.0.9 or earlier to load the redirects that use these paths.

Opaque white surface colors use the page color `#10141A`. For pale stock fills,
the dark palette reverses changes in OKLab lightness. The range is compressed
for very dark source fills to keep the corresponding results dark. The primary
and secondary button families share anchors from the saved UWM brand values
so their hover and pressed lightness changes can stay close to stock. For the
legacy success, warning, danger, published, and unpublished buttons, the compiler reads
the original fills for each family and keeps room for their full interaction
lightness changes. The same rule maps the fallback fills and gradient stops of
the module-link preview's list rows in their resting, hover, and active states.
The UWM
navigation rail and logo backing keep their brand colors. Transparent colors
retain their transparency, and the dark modal curtain and conventional black
shadows retain their role.

The Modules selector's arrow lives inside a CSS-embedded SVG image. The build
keeps the original path and selects the dark copy only while the extension's
Dark palette is active. The original image is also restored on Canvas tabs
that remain open when the main switch is turned off.
The shared date picker uses two external black SVG arrows. Their original
polygons follow the same color scheme without changing direction, placement,
or the surrounding navigation and hover styles. The legacy dropdown caret and
breadcrumb separator also keep their original SVG geometry and follow the active
scheme through the asset fills.
The Canvas footer logo uses a PNG with baked-in blue lettering. Dark mode
brightens the existing image to approximate its original contrast against
white while keeping the original link, position, and image dimensions.

The main-world content script also converts color declarations in style rules
added by Canvas and InstUI. It does this as the rules are inserted or updated
while Dark is active. It can also convert readable, same-origin Canvas
stylesheets loaded after the page opens, including when the URL is absent
from the build index.
When Dark resumes, the extension rechecks the stylesheets that Canvas could
have edited while Light or High Contrast was active. This covers a replacement
rule even when the stylesheet still has the same number of rules.
The page reads no computed colors in production. The Inbox overrides follow two
literal inline states exposed by Canvas's conversation component. The responsive
Dashboard header also has an inline white fill that follows the page color.
The assignment grade graph uses SVG paint attributes, so its guide lines and
score marker receive their own color rules while keeping the Canvas geometry.
The same color conversion handles Canvas's TinyMCE skin when the editor mounts
its stylesheet in the page body. InstUI rules that reset the color scheme now
inherit it, so their recolored labels and inputs work throughout Canvas.
The Calendar's Edit Event dialog reuses the selected calendar color for its
entire surface. In Dark, the dialog mixes that color with the page background
and uses the theme's text color for inherited labels. Calendar markers keep the
same color, including when Canvas changes the selected calendar.
Course Evaluations launches Explorance Blue in a cross-origin iframe. The
extension applies a visual color filter to that specific frame while Dark is
active. It needs no access to the vendor's document or form fields. The filter
affects the frame's rendered colors, including any images inside it.
A change in the
stored mode, the browser's System preference, or the High Contrast style controls
whether the dark branch is active.

## Live stock baseline and checks

The signed-in stock Dashboard, Calendar, Inbox, course Home, Modules, Assignments,
and Grades were inspected with a white body and the previous theme flags absent.
The Dashboard cards, Calendar grid, mini-calendar, Inbox input faces, and sampled
course and grade surfaces used white. Calendar's Today button went from
`#F2F4F4` to `#E4E8E8` on hover in `0.2s ease-in-out`. The Chromium fixture
checks those endpoints against the new colors and verifies the same duration,
easing, and button dimensions. It also checks combined selected-and-hovered CSS,
keyboard tab order, the rendered Modules arrow in both themes, the grade graph,
a late-loaded stylesheet, and the syntax of each distinct recolored declaration.
It also measures focus, hover, and pressed fills for the five stock status
buttons and checks label contrast and transition timing in their dark states.
The module-link fixture measures the fallback fill and both gradient stops,
including when the row enters its active state through a class instead of a
mouse press.
The Calendar and Course Evaluations fixtures exercise a late editor skin,
keyboard interaction, text entry, and the appearance and scope of a cross-origin
iframe launched by a form POST.

The build compares every compiled source tree with its generated copy and
rejects changes to selectors, non-color declarations, or rule order. The
manifest and asset inventory are in `build/coverage.json`. For a given source,
`replacement` identifies the packaged stylesheet. The inventory lists
color-bearing declarations that retained their input, including transparency,
current-color references, asset images, and deliberate visual exceptions.
Each saved CSS file lists its individual selectors with their enclosing scopes.
`publishedMatches` links a capture to indexed inputs that share its filename.
It reports an exact match, a byte-order-mark difference, a match of scoped
selectors and distinct declarations, or the selectors and declarations that
differ. The compiler separately verifies the published rule order, nesting, and
non-color declarations in each generated stylesheet and records the resulting
`structureSha256`.
For image-backed surfaces, `backgroundImages` records resolved asset URLs and
their selectors, `themedBackgroundImages` lists any transformed external SVGs,
and `embeddedImages` counts embedded image references in the source CSS.

The indexed inputs define stylesheet rules and selectors. Their presence alone
does not show that a particular rule appeared in the signed-in student account
or that a state was exercised live. New URL fingerprints, browser-managed
controls beyond CSS, and content inside other origins can require additional
work. Course content and integration code stay under Canvas's control.

## Rebuild on Windows

From the project folder run `npm ci`, `npm test`, and `npm run build`.
The build uses `Desktop/UWM Brandable` and `Desktop/ext icons` by default.
It accepts alternate directories in that order as arguments. It copies all
five PNGs exactly as supplied.

To run the Windows Chromium comparison, run `node chrome-check.mjs` with an
installed Playwright module. The script accepts `PW_PATH` for its module path
and `CHROMIUM_BIN` for the Chromium binary. The comparison intercepts only its
synthetic Canvas requests and uses the saved UWM stylesheets.

# Lightweight Scroll-Driven Vanilla JS Lazy Loader

[![No dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#)
[![Browser support](https://img.shields.io/badge/browsers-evergreen%20%2B%20IE11-blue.svg)](#browser-support)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](#license)

A tiny, dependency-free lazy-loading utility for images, `srcset`, CSS backgrounds, scripts, stylesheets, and anchor links. Driven by scroll/resize events, with per-element thresholds, unit-aware distances, load delays, and CSS-class hooks for fade-in effects.

**[CodePen demo](https://codepen.io/editor/sv-lotos/pen/01a21d4c-7dc5-7c16-8cd1-956f212cdb9a)**

---

## Contents

- [Why](#why)
- [Installation](#installation)
- [How it works](#how-it-works)
- [Attributes](#attributes)
- [Element types](#element-types)
- [Distance attributes](#distance-attributes)
- [Load delays](#load-delays)
- [CSS integration](#css-integration)
- [Configuration](#configuration)
- [Browser support](#browser-support)
- [License](#license)

---

## Why

- **No dependencies.** Plain ES5, works with any framework.
- **Unit-aware.** `data-distance-*` accepts `px`, `vw`, `vh`, `vmin`, `vmax` — negatives included.
- **Fully declarative.** Everything is driven by `data-*` attributes.
- **Accurate.** `_loaded_` is added only after the resource has *actually* loaded — cache hits included.
- **`_error_` on failure.** Style broken assets however you like.
- **Per-element delay.** `data-lazy-delay` in milliseconds.
- **Handles edge cases.** `<script>` / `<link>` above the fold on page refresh, cache hits, sequential siblings, `<picture>`, multiple backgrounds, URL escaping.

---

## Installation

Drop the `onScrollDiv` function into your bundle (or a `<script>` tag). Then hook it up to the events you care about:

```html
<script>
  window.addEventListener('scroll', onScrollDiv, { passive: true });
  window.addEventListener('resize', onScrollDiv);
  window.addEventListener('load',   onScrollDiv);
  document.addEventListener('DOMContentLoaded', onScrollDiv);

  // Optional: re-run after DOM mutations (e.g. dynamically inserted lazy nodes)
  new MutationObserver(onScrollDiv)
    .observe(document.body, { childList: true, subtree: true });
</script>
```

Use `{ passive: true }` on scroll to avoid blocking the main thread.

---

## How it works

On every call, `onScrollDiv` walks the DOM for elements with any of:

```
[data-src] [data-srcset] [data-bg-src] [data-href] .lazy-bg
```

For each candidate it:

1. Reads the element's bounding rectangle (or a **reference** element — see [Scripts](#scripts) and [Stylesheets](#stylesheets)).
2. Computes effective thresholds from `data-distance-top` / `data-distance-bottom`, parsing units against the current viewport.
3. If the element is in range:
   - With `data-lazy-delay` → schedules a timeout, marks `data-lazy-pending`, then **re-checks the position** before loading (so a fast scroll-back doesn't trigger a load).
   - Otherwise → loads immediately.
4. After a resource actually loads, adds `_loaded_` (and `_error_` on failure). Multiple resources on the same element (e.g. `data-src` + `data-bg-src`) are awaited together.

Once an element is loaded, its `data-*` attributes are removed, so subsequent scans automatically skip it.

---

## Attributes

### Source attributes

| Attribute | Applies to | Description |
|---|---|---|
| `data-src` | `<img>`, `<script>`, `<iframe>`, `<audio>`, `<video>`, `<source>` | Deferred `src`. |
| `data-srcset` | `<img>`, `<source>` | Deferred `srcset` for responsive images. |
| `data-bg-src` | any element | Deferred CSS `background-image`. Applied only **after** the image is preloaded, so there's no flash. |
| `data-href` | `<a>`, `<area>`, `<link>` | Deferred `href`. For `<link>`, waits for the stylesheet to load. |

### Behaviour attributes

| Attribute | Default | Description |
|---|---|---|
| `data-distance-top` | `768px` | Trigger distance above the viewport top. Positive = element must be that close to entering the viewport; negative = load only after it has already entered. Units: `px`, `vw`, `vh`, `vmin`, `vmax`. Bare numbers = `px`. |
| `data-distance-bottom` | `-768px` (elements), `-320px` (links) | Trigger distance below the viewport bottom. Negative = the element is allowed to already be above the viewport (i.e. scrolled past). |
| `data-lazy-delay` | `0` | Delay in milliseconds before loading begins. |

### Classes

| Class | Meaning |
|---|---|
| `lazy-bg` | Marks an element for a CSS class swap. Once in range, `lazy-bg` is replaced with `lazy-done`. |
| `lazy-done` | Final state after the swap. |
| `_loaded_` | Added by the loader after **all** resources on the element have finished (success or failure). |
| `_error_` | Added by the loader if **any** resource failed. Comes together with `_loaded_`. |

Internal (do not use): `data-lazy-pending` — set while a delay timer is pending.

---

## Element types

### Images and backgrounds

Standard threshold logic applies.

```html
<img data-src="hero.jpg" alt="">
<img data-src="photo.jpg" data-srcset="photo-1x.jpg 1x, photo-2x.jpg 2x" alt="">
<div data-bg-src="cover.jpg"></div>
```

For images, `_loaded_` is added on the native `load` event. For `data-bg-src`, the loader preloads via `new Image()` and only then assigns `background-image` — so you never see a half-rendered element.

### CSS class swap (`.lazy-bg`)

A pure class swap. No `_loaded_`, no `_error_` — by design. Great for animating from a placeholder to a real background declared in CSS.

```html
<div class="card lazy-bg"></div>

<style>
  .card            { background: #eee; transition: background .3s; }
  .card.lazy-done  { background: url(cover.jpg) center/cover; }
</style>
```

You **can** combine `lazy-bg` with `data-bg-src` — then both happen: the class swap *and* the JS-driven background, and `_loaded_` is set (because `data-bg-src` is a real resource).

### Scripts

Loaded via `data-src`. Position is measured against the nearest **visible** preceding sibling (or the parent, if none). Scripts above the viewport on page refresh **load immediately** — no need to wait for a scroll.

```html
<script data-src="/js/widget.js"></script>
```

`_loaded_` fires on native `load`, or immediately if `document.readyState !== 'loading'` and `src` was already set (cache hit).

> **Note:** async scripts loading *after* `DOMContentLoaded` may receive `_loaded_` a hair earlier than actually executing. For pixel-perfect `_loaded_` on async scripts, wait for `window.load` instead — see [Configuration](#configuration).

### Stylesheets

Loaded via `data-href`. Same "above the fold" rule as scripts.

```html
<link rel="stylesheet" data-href="/css/section.css">
```

`_loaded_` fires on `load`, or immediately if `link.sheet` is already populated.

### Anchor links

Loaded via `data-href`. Uses the **standard** distance thresholds (unlike `<link>`).

```html
<a data-href="/articles/42">Read more</a>
```

The loader also strips the marker `-inner_redirect-` from `data-href` before assignment — useful if you're tracking click-throughs through a redirector.

---

## Distance attributes

Units are parsed against the current viewport each call, so `vh` / `vw` remain responsive.

```html
<!-- load 200px BEFORE the element enters the viewport (both directions) -->
<img data-src="x.jpg"
     data-distance-top="200px"
     data-distance-bottom="-200px">

<!-- load only when the element's top has already passed the bottom of the screen by 50px -->
<img data-src="x.jpg" data-distance-top="-50px">

<!-- responsive: 20% of viewport height -->
<img data-src="x.jpg" data-distance-top="20vh">
```

Negative `data-distance-top` is allowed and is often what you want for "load only after it's entered the viewport".

---

## Load delays

```html
<img data-src="x.jpg" data-lazy-delay="300">
```

The element is *scheduled* to load 300ms after it first enters range. If the user scrolls away before then, the re-check inside `setTimeout` prevents an unnecessary download.

Good for:

- Smooth first-paint budgets (`data-lazy-delay="100"`–`"300"`).
- Throttling bursts of simultaneous loads.
- Staggering animations.

---

## CSS integration

Typical fade-in pattern:

```css
img[data-src],
img[data-srcset],
[data-bg-src] {
  opacity: 0;
  transition: opacity .3s ease;
}

img._loaded_,
[data-bg-src]._loaded_ {
  opacity: 1;
}

/* Broken assets: show a placeholder, keep them visible */
img._error_ {
  background: url(/img/placeholder.svg) center/contain no-repeat;
  opacity: 1;
}
```

That's it. The loader does the class bookkeeping — your CSS does the visuals.

---

## Configuration

Shipped defaults:

| Setting | Default |
|---|---|
| `data-distance-top` (elements) | `768px` |
| `data-distance-bottom` (elements) | `-768px` |
| `data-distance-top` / `_bottom` (links) | `768px` / `-320px` |

To change a default globally, replace the literal in `parseDistance(el.getAttribute(...), 768)` inside `processElement`. All defaults are per-element overridable.



## Browser support

Tested in every evergreen browser (Chrome, Firefox, Safari, Edge). IE11-compatible by design: `documentElement.contains`, guarded `classList`, no arrow functions, no `let` / `const`, no template literals.

---

## License

MIT.

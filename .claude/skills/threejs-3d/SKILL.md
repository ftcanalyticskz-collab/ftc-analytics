---
name: threejs-3d
description: Rules for light, interactive 3D blocks on FTC Analytics (Three.js or React Three Fiber) - geometry budget, lighting, cursor response, reduced motion and a fallback for weak devices. Use before adding or changing any 3D scene, WebGL background or 3D object on the site.
---

# Three.js 3D blocks for FTC Analytics

A 3D block on this site supports the data; it never replaces it. The page must read fully with the 3D switched off. For the API itself, load the global `threejs-*` skills (fundamentals, geometry, lighting, materials, interaction, performance, postprocessing, react-three-fiber, loaders, asset-pipeline).

## 1. Decide first
- One 3D block per page at most, and only where it carries meaning: the season field (BioBuzz), a robot or trophy, a data shape (a sphere of points for 6,351 teams).
- Never decorative glow, floating blobs or a random particle storm. That is AI slop (see `CLAUDE.md`).
- Write down what the block shows and what replaces it when WebGL is off **before** writing code.

## 2. Where the code lives
- The concept pages (`src/concept/template.html`) load three from the import map in the `<!--FIELD-->` block. Reuse that import map and its version; never add a second copy of three.
- React pages: use `@react-three/fiber` + `@react-three/drei` only if a React page needs 3D; mount with `dynamic(() => import(...), { ssr: false })`.
- Never load a model, texture or script from a third-party URL at runtime other than the pinned CDN already in use.

## 3. Budget (hard limits)
| Item | Limit |
|---|---|
| Draw calls | ≤ 60 |
| Triangles on screen | ≤ 150k desktop, ≤ 60k phone |
| Model file | ≤ 2 MB after Draco/Meshopt compression (`gltf-transform optimize`) |
| Textures | ≤ 2048 px, KTX2 or WebP; one shared atlas where possible |
| Lights | 1 ambient/hemisphere + ≤ 2 directional; shadows off unless they explain the scene |
| Post-processing | none by default; at most one pass (e.g. subtle bloom) when it carries meaning |
| `devicePixelRatio` | `Math.min(devicePixelRatio, 1.75)`; 1 on phones |

Use `InstancedMesh` for repeated objects (points, cells, tiles), merge static geometry, reuse materials, `frustumCulled` on.

## 4. Light and colour
- Lighting follows the site palette: neutral key light, red accent rim `#eb6263` (red alliance), blue rim `#338ced` (blue alliance), dark canvas `#08090a`. No rainbow, no neon.
- Tone mapping `ACESFilmic`, `outputColorSpace = SRGBColorSpace`.
- Materials: `MeshStandardMaterial` / `MeshPhysicalMaterial` with restrained roughness; no chrome unless the object is metal.

## 5. Cursor and motion
- Cursor response is small and damped: camera or object eases toward the pointer (lerp factor ≈ 0.05–0.08, max ≈ 6–8°). No snapping, no full orbit by default.
- Pointer only on `pointermove` over the block; no scroll-jacking; the page scroll stays native.
- Idle motion is slow (one loop ≥ 8 s) and stops when the block is off screen (`IntersectionObserver`) or the tab is hidden (`visibilitychange`) — pause `renderer.setAnimationLoop(null)`.
- Choreography with the page (entrance, scroll-linked reveal) goes through GSAP (`gsap-core`, `gsap-timeline`, `gsap-scrolltrigger`), one timeline per block.

## 6. Reduced motion and weak devices (fallback)
- `prefers-reduced-motion: reduce` → render one still frame, no idle loop, no cursor follow.
- No WebGL, `navigator.hardwareConcurrency <= 4` with a phone width, `navigator.connection.saveData`, or the first 30 frames averaging < 40 fps → stop the renderer and show the static fallback: a pre-rendered WebP/AVIF of the scene at the same size (no layout shift).
- The canvas has `aria-hidden="true"`; the meaning is in text next to it.
- Lazy-start: create the renderer only when the block nears the viewport; dispose geometry, materials, textures and the renderer on page leave.

## 7. Check before showing
- 1440, 1024, 375: no overflow, the fallback looks finished, text over the canvas passes contrast.
- Performance panel: no long tasks > 50 ms during idle; CPU near idle when the block is off screen.
- It is shown first as a concept (`?concept`), per the project workflow in `CLAUDE.md`.

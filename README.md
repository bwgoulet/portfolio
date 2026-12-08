# Ben Goulet’s Interactive Portfolio

[Visit the live portfolio at bengoulet.com](https://bengoulet.com/)

I built my portfolio as a point-and-click 3D island. Its landmarks lead to my projects, work experience, personal gallery, and attempt to climb the highest point in all 50 U.S. states.

## Explore the island

- **About Me** is the backpack. Open its luggage tag for my résumé and contact links.
- **Experience** is the wooden board. Select a crew patch to open a role’s details.
- **Projects** is the campfire ring. Pick up a circular metal trail marker and flip it to read the project details and personal write-up.
- **Gallery** is the cabin. Browse the photo wall, play a VHS tape on the CRT, or pick up the GameCube controller to play a *Super Smash Bros. Melee* video.
- **Chasing 50** has a trailhead journal and an interactive U.S. highpoint map. The journal’s **Explore the map** button closes the book and returns you to the map in the same close-up. Select a state to see its highpoint entry.

Projects and Experience each have a yarn timeline for jumping between entries, including while a detail is open.

```text
Island
├── About Me → Backpack → Luggage tag
├── Experience → Wooden board → Crew patches or yarn timeline
├── Projects → Campfire ring → Trail markers or yarn timeline
├── Gallery → Cabin → Photo wall, VHS + CRT, GameCube controller
└── Chasing 50 close-up
    ├── Trailhead journal → Explore the map → Interactive map
    └── Interactive map → State highpoint entry
```

## Accessibility and loading

The scene provides skip navigation, keyboard controls for landmarks and map states, and focus-managed dialogs that can be dismissed with Escape. It respects the system’s reduced-motion setting. The island and cabin show loading status, with a **Retry** action if loading fails or times out. With JavaScript disabled, the page asks visitors to enable it.

## Stack and assets

Next.js, React, and TypeScript power the app. The scene uses Three.js, React Three Fiber, and Drei, with GSAP for animation and custom CSS for styling. The map uses `@svg-maps/usa`, Sharp processes images, and Vercel Analytics tracks site usage.

Once the island is ready, the app schedules cabin preparation during idle time. It loads the interior separately, uploads its textures in stages, compiles shaders, and renders an offscreen pass before visitors enter.

Sharp generates WebP thumbnails up to 256 × 256 pixels for the cabin’s gallery textures. Generation runs after installation and before the dev server or a production build starts. Run it directly with `npm run gallery:thumbs`.

Third-party model credits and license notes are in [`public/models/attributions.txt`](public/models/attributions.txt).

## Run locally

With Node.js and npm installed, install dependencies and start the dev server from your clone.

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. To make a production build, run `npm run build`.

The texture utility writes resized textures separately by default. Use `--dry-run` to preview the changes.

```bash
npm run textures:downscale -- --dry-run
npm run textures:downscale -- --max-color 2048 --max-data 1024
```

## Content files

| Content | File |
| --- | --- |
| About Me, résumé, and contact | [`introductionData.ts`](components/scene/introductionData.ts) |
| Experience | [`experienceData.ts`](components/scene/experienceData.ts) |
| Projects | [`projectNotes.ts`](components/scene/projectNotes.ts) |
| Gallery | [`cabinAssets.ts`](components/scene/cabinAssets.ts) |
| Chasing 50 highpoints | [`stateEntries.ts`](components/scene/stateEntries.ts) |

I directed the island design and landmark interactions, used AI coding tools to help implement them, and reviewed the changes.

# Third-party components and original assets

The application code is MIT licensed. Dependencies retain their own licenses; inspect their package LICENSE files and the lockfile before redistributing a packaged build.

- React / React DOM: UI runtime.
- Three.js: browser 3D rendering.
- Lucide React: interface icons.
- Vite / TypeScript / tsx / Playwright / Prettier: development and verification tools.
- Google Fonts: optional DM Sans and Manrope font stylesheet requests. System fallbacks are provided; self-host appropriately licensed font files for an offline build.

Milo is an original procedural character defined in `apps/web/src/Avatar.tsx`. No downloaded avatar mesh, cloned face, or cloned voice is included. Browser speech synthesis and recognition are browser/platform services; their availability, data processing, and voices are not covered by this repository's license.

TalkingHead, LiveKit, Audio2Face, hosted LLMs, and hosted STT/TTS are research candidates, not bundled integrations in this first slice. Check licenses and model/service terms when adding them.

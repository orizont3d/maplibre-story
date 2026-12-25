# Contributing

Thanks for helping. Questions and security reports: alexa@maptheclouds.com.

- `npm install`, then `npm run build`, `npm test` and `npx tsc --noEmit` must all pass.
- The timeline (`cameraAt`, `stepAt`, `frameTimes`) stays pure: no DOM, no clock, no map. The same story and time give the same camera.
- Between steps the player only changes state (visibility, opacity, filter, camera); it never adds or removes sources or layers.
- A missing value is null, never 0 or invented.
- Every UI change keeps keyboard use, labels, the live region and reduced motion working, with a test.
- Tests use synthetic fixtures only.
- A change to the story format changes `src/types.ts`, `src/validate.ts` and `schema/story.v1.json` together, with tests that check both validators agree.
- Sign off every commit (Developer Certificate of Origin, https://developercertificate.org): `git commit -s` adds `Signed-off-by: Your Name <you@example.com>`.
- Code you contribute is released under the MIT license of this repository.

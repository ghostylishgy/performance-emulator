# SECOND BACKPACK EXPERIENCE SPRINT

## Baseline and scope

V1 RC: `codex/wuhan-smartedu-foundation` at `2b46bf038e290f41d7ae4e14392e80013932d358`.
Work is isolated on `codex/textbook-v1-1-experience`; no merge, push, SmartEdu refresh or production flag changes.
Catalog, Wuhan Profile, grade/target/progression/academic-phase, preference schema 2, share format and official Reader implementation remain unchanged.

## Personal shortcuts

- Recently opened means successful official-link copy, not sheet visibility or observed reading. At most five distinct IDs; another successful copy updates the time and moves the book to the front. Missing IDs are hidden.
- Favorites are separate from Wuhan selection and book ordering. Maximum five stored IDs. Current-page shortcuts filter by the actual current grade/term, not the summer next-grade hero. Off-grade/off-term choices are retained in storage; the corresponding grade/term row can remove them later.
- Shortcut links resolve against catalog-backed ViewModels and reuse the existing same-book Reader and copy-failure handling. Clipboard success is unaffected by experience storage failure.
- My textbook versions consumes current subject groups and existing selectedVariants. Suggested: 推荐版本; manual: 已按你的选择; pending/expired/missing: 需要确认. Subject correction stays in the sheet and calls the existing selection action.
- Share views never load or save experience state, never show favorites/recents, and never serialize them into share links. Explicitly setting one's own grade exits the transient share view as before.

## Storage

Independent key: `assessment-lab:experience:textbook-desk:v1`.

```ts
{ schemaVersion: 1,
  recentlyOpened: [{ bookId, lastOpenedAt }],
  favorites: [bookId] }
```

No copied URL, metadata, profile, user identity or reading-content text is stored. Malformed/future payloads and read failures return empty non-writable state, preserving original bytes. Failed writes leave the previous persisted state and page intact; favorite failures show a small toast. No preference migration or automatic recovery overwrite is performed. Recovering a corrupt/future experience payload is outside this sprint.

## Presentation boundary

`ui/book-presentation.ts` is the single subject/monogram/edition/Join In display source. The textbook-row component no longer carries publisher or edition knowledge. The state adapter derives favorite state, recent relative-time text, shortcut labels, version status, and seasonal copy. Components render and emit events only.

The paper-note Hero uses WXML/WXSS, pale green, a small bookmark motif and no image assets. Favorites occupy a single horizontally scrollable rail above the main book set. Recents sit after that set to avoid displacing the primary task. Existing spacious rows remain; 150ms press/favorite/expansion feedback is used.

## Validation / evidence

- typecheck, validate:config, validate:textbook, npm test and diff check pass.
- 34 files / 313 tests, including 15 experience storage/adapter cases and 3 page event cases.
- Offline responsive diagnostic renders actual WXML/WXSS and real ViewModels in Chromium at 320/375/390/414/430 px. Each width covers grade 6, grade 8 with physics, and grade 9 versions with physics/chemistry; no viewport overflow outside the intentional shortcut scrollers.
- Diagnostic script, JSON and screenshots are under ignored `artifacts/` and are not runtime dependencies or committed assets. The harness approximates native component rendering; it is not a WeChat compiler, tap simulation or real-device acceptance. 320/390 screenshots were visually checked.
- Native WeChat layout, scrolling, favorite catchtap and bottom-sheet usability remain real-device smoke-test items. No new analytics events, backend, network images or dependencies were added.

Status: READY FOR VISUAL REVIEW, not a claim of native-device release approval.

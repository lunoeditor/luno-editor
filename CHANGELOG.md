# Changelog

This project follows [Semantic Versioning](https://semver.org).

## 0.1.3 - 2026-12-26

### Added

- Pasting a web or mail address over selected text links the text.

### Fixed

- Creating the editor on a `<textarea>` now works: it reads the value, keeps it up to date for form submission, follows form reset and gives the field back on `destroy()`. Before, the editor was built inside the textarea, where it could not be seen.
- Submitting the link, image and other dialogs, or pressing Enter in find and replace, no longer reaches a form that surrounds the editor.

## 0.1.2 - 2026-12-26

### Changed

- On phones the toolbar is one row that swipes sideways, instead of wrapping onto several rows. A faded edge shows there is more.

## 0.1.1 - 2026-12-26

### Added

- `getMarkdown()` and `docToMarkdown()` take `{ html: false }` to leave HTML tags out.
- A [demo site](https://lunoeditor.github.io/luno-editor/) with every theme, layout and language.
- Browser tests on Chromium, Firefox, WebKit and two phone profiles, including automated accessibility checks.
- A randomized editing test.

### Changed

- Markdown export keeps underline, subscript, superscript, colors, highlighting, font size and font family as HTML tags. Before, they were dropped. Importing reads those tags back; other raw HTML still stays text. Pass `{ html: false }` for the previous output.

### Fixed

- Typing a shortcut over a selection that covered several blocks could throw `TransformError` or `RangeError`.
- Completing a link with a space now replaces the selected text.
- A destroyed editor stayed in memory if an image, rule or other block had been selected in it.
- Menus, dialogs and to-do checkboxes have accessible names.

### Project

- Project files: this changelog, a contributing guide, a security policy and issue templates.
- The publish workflow stops when the release tag and `package.json` disagree.

## 0.1.0 - 2026-12-26

First release.

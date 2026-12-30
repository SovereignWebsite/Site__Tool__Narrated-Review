# Site__Tool__Narrated-Review
narrated-review.tool.sovereignweb.site: Talk through a screen and press a key at each moment that matters: out come the pictures, each with what was said. Published as fixed versions.

## Versions

- **[v0.1.1](https://narrated-review.tool.sovereignweb.site/v0.1.1/)**: a small window with "Next" that stays on top of the others, in browsers that have Document Picture-in-Picture (Chrome and Edge). The start page says how long the pictures stay.
- **[v0.1.0](https://narrated-review.tool.sovereignweb.site/v0.1.0/)**: a shared screen or a film becomes a list of moments, each with its picture and its sound. The person can type the words, change the order, and save it as a ZIP or as one page. It sends nothing: its policy lets no connection out.

`site/v<version>/` is never changed after its first commit: the build compares it with that commit and with its `files.json`. A correction is a new version, made as a copy; `node tools/files-json.mjs <version>` writes its list.

## Where it comes from

The Narrated Review v0.1.6 of [SGraph-AI__Tools](https://github.com/the-cyber-boardroom/SGraph-AI__Tools) at a905a5c (Apache 2.0). The rules for cutting sound and film come from there, and `engine/live-vad.js` is its file, unchanged. The page is new: the original loads code from four other places, and this one loads none.

Not here yet: speech to words and the tidying of words by a model, the chat, PDF, the vault, and a JavaScript API.

## Tests

`node --test tests/browser/release.test.mjs` makes a screen, a voice and a film of its own in Chromium, and Python reads the ZIP. `AXE=<axe.min.js>` adds accessibility, and `LIVE=https://narrated-review.tool.sovereignweb.site` tests the live site.

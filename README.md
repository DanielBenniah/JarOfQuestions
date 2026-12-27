# Jar of Questions

Run `node server.mjs` from this folder with Node 22.16 or later, then open http://127.0.0.1:8727/. Run `node test.mjs` for integration tests against a disposable database.

## Shared jar

1. Select **Create a shared jar**. Keep that browser profile. Its local storage holds the host and invite links. The address bar on the host page grants control of the draw, so keep it private.
2. Use **Invite Ivanna** and paste the copied link into a private window on this computer. Anyone with that link can add questions as Ivanna and see the current draw.
3. Add questions from each window. Counts refresh every three seconds. Daniel starts the draw and advances it. Both windows see the same current question. A new round reuses the questions.
4. **Back to starter jar** returns to the separate browser-only collection. Bookmarks stay in the browser. Storage is separate per port and browser profile.

## Storage and limits

The database defaults to `%USERPROFILE%\AppData\Local\JarOfQuestions\jar.sqlite` on Windows. Set JAR_DB to override the file location. Keep it outside any web directory. Questions are plain text in SQLite. Someone with filesystem access can read them. Only hashed link tokens are stored in SQLite. There is no account recovery if you lose the browser links.

This is a loopback-only development server. The invite does not work from another device. Before going online, configure persistent hosting with HTTPS, change the origin and listener configuration, restrict jar creation and add rate limits. Do not expose the project with a static file server.

## GitHub Pages and Supabase

The public page serves the browser-only starter jar. Open a private link to use the shared jar. Each link contains a bearer token in the URL fragment. Keep the host link private. Use Invite Ivanna to copy just the guest link. Questions are stored as plain text in the private database schema and are accessible to database administrators.

GitHub Pages serves the static files from main. The Supabase publishable key in shared.js is intended for public clients. The database authorizes every operation using the link digest and serializes draws. No service key is required. The hosted jar starts empty and is independent of local SQLite. Counts refresh every ten seconds while the page is visible.

To initialize or rotate both links, generate a new 32-byte random host token encoded as lowercase hex. The guest token is the lowercase SHA-256 hex digest of the UTF-8 string invite: followed by the host token. Store only the binary SHA-256 digests of the two token strings in jar_private.jar. Never commit the private links or tokens. Rotating both digests revokes the old links without removing questions.

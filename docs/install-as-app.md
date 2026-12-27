# Install as an app

The install pill, the manifest, and what actually happens on iPhone, Android and desktop.

## Install-as-app note (profile page)

`pages/profile.html` shows a calm, optional card below the account details
("Keep Mosphat one tap away"): plain-language steps per device (iPhone/iPad,
Android, Computer), a note when the page is opened inside WhatsApp/Facebook/
Instagram, and an "Add to home screen" button when the browser supports the
one-tap install prompt. It is not a pop-up and never covers content.

- It hides itself when the site is already running as an installed app.
- "Hide tip" remembers the choice for 90 days (`mosphat_install_note_hidden_until`).
- The bottom-left pill in `app.js` and this card share one install state via
  `assets/js/components/install-app.js`, so the prompt is never requested twice.

Styling lives in `assets/css/fixes.css` (`.install-note`), using the editorial
style: serif heading, small-caps labels, numbered steps, one column on phones.

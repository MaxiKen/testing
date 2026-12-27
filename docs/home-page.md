# The home page

What the editorial home page shows, and where each part of it comes from.

## Home page content that now actually appears (group D)

Four things were built but never shown, because the home page had no place to
put them. They are all in place now, and each one stays invisible until it has
something real to show — so nothing on the page reserves empty space.

| Feature | Where it comes from | When it appears |
|---|---|---|
| **Hero photo collage** | Admin → Site Settings → *Home page hero photos* | Only when "Show the photo collage" is ticked **and** at least one photo is set. One photo uses the full width; three make the collage. |
| **Guest reviews** | Real reviews in the database | Only when there is at least one review. |

**Videos:** the Admin video box accepts YouTube and Vimeo links, which cannot
play inside a `<video>` tag. `assets/js/components/video-embed.js` recognises
`youtube.com/watch`, `youtu.be`, `youtube.com/shorts`, `youtube.com/live` and
`vimeo.com/<id>`, and renders the correct embed (YouTube uses the no-cookie
player). Anything else is treated as a normal video file.

**Reviews:** the Admin review form now picks the apartment **from a list of
names**, never a pasted internal id.

**Newsletter:** the footer form used to only show a thank-you message. It now
saves the address (`POST /api/newsletter`, table `newsletter_subscribers`,
duplicates ignored). Admin → Site Settings shows the subscriber count, the list,
a "Copy all emails" button and a Remove button for each address. The same
handler serves every page and survives in-app navigation without duplicating
itself (`assets/js/components/newsletter.js`).

## Design notes

- Contact strip, centred MOSPHAT masthead and sticky uppercase navigation.
- Ivory/terracotta palette, Manrope type and Instrument Serif italic accents.
- Oversized headline and three-photo editorial collage on the homepage.
- Alternating borderless apartment rows; filters stay visible on desktop.
- The layout is driven by the live inventory, so adding or removing an
  apartment never needs an HTML edit.

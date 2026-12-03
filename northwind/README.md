# Northwind Intranet

A company intranet prototype for a fictional company, **Northwind**: dashboard, news, knowledge hub,
AI knowledge assistant, bulletin board, marketing hub and an admin mode. Built with plain HTML, CSS and
JavaScript (no frameworks, no build step), in light and dark mode, in English and Swedish.

> Portfolio version. This project started as an intranet prototype for a real client. The client's name,
> logos, colours and brand material have been replaced, and Northwind, its people, documents and news
> are made up. All data is stored in the browser; nothing is sent anywhere.

## Run it

    cd intranet-portfolio && python3 -m http.server 5178      →  http://localhost:5178

## Features

- **Dashboard**: greeting, AI assistant card, quick access (favorites + recently opened), news slideshow,
  week calendar with event details, onboarding checklist. Boxes can be rearranged (Customize dashboard,
  drag and drop or arrow keys).
- **NorthChat** (simulated AI assistant): answers with source citations, a citation inspector, and saved
  previous chats that can be reopened or deleted.
- **News**: article reader with its own link per article, Share via Email (the email follows the chosen
  language) and Copy link.
- **Knowledge Hub**: document library with search, category filters, sorting and downloads.
- **Bulletin Board**: posts with categories, link cards, likes, threaded comments, pinning and moderation.
- **Marketing**: quick launch tools, a resource library with file previews (thumbnails + full-screen
  viewer with swipe), and a colour palette with click-to-copy HEX / RGB.
- **Admin Mode**: admins browse the normal view and unlock editing with a padlock; a banner shows that
  changes are live, and admin controls appear in context (publish news and events, manage resources,
  moderate posts).
- **Everything else**: command palette (Cmd/Ctrl + K), keyboard shortcuts (D theme, S settings),
  first-time guided tour, settings popover (theme, language), collapsible sidebar and mobile drawer,
  full Swedish translation, keyboard and screen-reader friendly, reduced-motion support.

## Files

```
index.html          Page markup and the SVG icon set
css/
  base.css          Layout + dark mode (colour tokens at the top in :root)
  light.css         Light mode overrides
  topbar.css        Top bar, settings popover, notifications, profile menu
  tour.css          Guided tour: spotlight and tooltip
  features.css      Search, palette, modal, dashboard widgets, AI drawer, Admin Panel, Admin Mode
  knowledge.css     Knowledge Hub
  forum.css         Bulletin Board
  marketing.css     Marketing hub, palette window, file previews
js/
  app.js            Theme, language engine, views, roles, Admin Mode, sidebar, settings
  lang-sv.js        Swedish texts (English → Swedish)
  calendar.js       Calendar card and event popover
  tour.js           Guided tour (edit STEPS)
  features.js       Command palette, modal, quick access, news, Admin Panel, dashboard layout
  knowledge.js      Knowledge Hub library
  forum.js          Bulletin Board
  marketing.js      Marketing hub, palettes, file previews
  chat.js           NorthChat drawer: simulated answers, citations, previous chats
assets/
  brand/northwind/  Northwind logos, icons, banners, brand sheet and colour palette (all fictional)
  news/             News cover photos (Unsplash, free to use)
```

Saved in the browser (localStorage, prefix `nw-`): theme, language, favorites, recent items, chats,
bulletin board, marketing resources, news, events, dashboard order and more. Admin Mode is kept in
sessionStorage, so a new browser session starts locked.

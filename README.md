# Ultimate Tasks CRM

A modern, modular task management and CRM web application built with vanilla JavaScript, HTML, and CSS — no build step required.

## Features

- Task management with statuses, priorities, and assignees
- Role-based user views (Upper Management, etc.)
- Modular architecture split across `state`, `store`, `events`, `ui`, and `utils`
- Dark theme by default
- Clean, responsive sidebar navigation

## Project Structure

```
.
├── index.html          # App shell and markup
├── styles.css          # All styling
├── app.js              # Main application entry
└── modules/
    ├── state.js        # Application state
    ├── store.js        # Persistence layer
    ├── events.js       # Event handlers
    ├── ui.js           # UI helpers
    ├── utils.js        # Utility functions
    ├── domain/         # Domain models
    └── views/          # View rendering
```

## Running Locally

This is a static web app with no build step. Just open `index.html` in a browser, or serve it with any static server:

```bash
# Using Python
python -m http.server 8000

# Using Node (npx)
npx serve .
```

Then visit `http://localhost:8000`.

## License

MIT

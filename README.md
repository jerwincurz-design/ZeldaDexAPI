# ZeldaDex — Zelda Fan API Explorer

ZeldaDex is a web application designed to explore the Zelda Fan APIs. It allows users to search, filter, and view details about various categories such as games, characters, places, monsters, items, bosses, dungeons, and staff from the Zelda universe.

## Features

- **Search by Name**: Quickly find items, characters, or places by their name.
- **Category Filtering**: Narrow down results by selecting a specific category.
- **Pagination**: Control the number of results displayed per page.
- **Sorting**: Sort results alphabetically (A → Z or Z → A).
- **Random Page**: Load a random page of results.
- **Favorites**: Mark and view your favorite entries.
- **Dark Mode**: Toggle between light and dark themes.
- **API Documentation Panel**: View detailed API documentation directly within the app.

## API Details

This application uses the Zelda Fan APIs (REST) to fetch data. Below are the key endpoints:

- `GET /games` — List games
- `GET /games/:id` — Game details
- `GET /characters` — List characters
- `GET /characters/:id` — Character details
- `GET /places` — List places
- `GET /places/:id` — Place details

### Required Parameters

- `limit` (default 20): Maximum items per response.
- `page` (default 0): Page index.
- `name` (optional): Search by name.

Example: `/characters?name=Midna&limit=12&page=0`

## Project Structure

```
index.html   # Main HTML file
script.js    # JavaScript logic for API calls and interactivity
style.css    # Styling for the application
```

## How to Run

1. Clone the repository to your local machine.
2. Open `index.html` in your preferred web browser.
3. Start exploring the Zelda universe!


# staghorn-fern-identification-and-care-website

A plain web page: open `index.html` from any web server. There is no build step.

## Tests

The tests need Node and Playwright, and start their own web server.

```
npm i --no-save playwright && npx playwright install chromium
node tests/run.js
```

`tests/fake-history.js` makes up a year of visits (missed days, repeated visits, two open tabs, clock changes and a move between time zones) and a set of damaged saved data. `tests/run.js` replays them, then stress tests the rest of the page.

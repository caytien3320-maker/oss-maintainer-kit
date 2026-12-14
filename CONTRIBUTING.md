# Contributing

For a data discrepancy, include a public repository URL, the UTC query time, the metric and a link to the corresponding GitHub search. Remove personal notes before attaching a report.

1. Keep the browser flow usable by opening `index.html` with no build step.
2. Put GitHub requests in `evidence.js` and shared Markdown formatting in `report.js`. The browser and command line should agree for a given input.
3. Add a small offline fixture that fails before the change and passes after it. Run `node --test` with Node.js 20 or later.
4. For interface changes, try the offline example, an invalid URL and a live public repository. Check a narrow screen and keyboard navigation. Verify the example stays clearly labeled and cannot be downloaded as a real report.

Describe what changed and how you verified it in your pull request. Keep new features independent of paid services or credentials.

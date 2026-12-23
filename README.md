# SmartDine

A restaurant ordering app that connects diners, kitchen staff and cashiers. A guest orders from a table, the kitchen updates each ticket, and the cashier sees an itemised bill with GST.

[Try the customer menu](https://smartdine-hyderabad-table.simplecreek16.chatgpt.site) · [Watch the 30-second walkthrough](https://www.linkedin.com/feed/update/urn:li:activity:7541560869378400256/) · [Explore the API tests](test.mjs)

![SmartDine menu with table selection, featured biryani and dish cards](docs/menu.jpg)

## Follow an order through the app

1. At Table 05, add Paneer Tikka (₹240) and Chicken Dum Biryani (₹320). With the sample 5% GST, the bill comes to ₹588.
2. In the kitchen, accept the ticket, start cooking, mark it ready and then served.
3. In billing, check the line items and record a test payment. The video shows a simulated order through the unpaid bill.

## Run locally

Use Node.js 24 and npm. The app uses built-in Node modules and bundled browser assets, so no package installation or external database is needed.

```sh
npm test
npm start
```

Open [the menu](http://127.0.0.1:8794/) and [the manager workspace](http://127.0.0.1:8794/manager/) in separate tabs. For first-time local setup, enter the preview code `local-preview-only`, an example email and a unique test password of at least 12 characters. Use the manager workspace to update tickets and review bills.

The local SQLite database resets when the server stops. The preview uses fixed setup and recovery codes for testing. Keep it on localhost and use fictional data only. Use test payments for the demo. The optional manual UPI flow requires a manager to verify receipt independently.

## Engineering decisions

| Problem | Implementation |
| --- | --- |
| A diner taps Place order twice | The server records the request token and returns the earlier result for an identical retry. |
| Two guests try to claim the same table | The server checks occupancy and rejects the conflicting request. |
| Staff edit the same bill | Version checks reject stale changes. The database uses a revision check when saving the restaurant state. |
| Customers should only see their own orders | Guest identifiers scope order history. Staff operations require an authenticated session and role checks. |
| Taxes and totals must agree | Prices use integer paise. The server calculates the bill from the menu and tax settings. |

## Code guide

- [Menu and cart](src/static/menu.js), [staff workspace](src/static/staff.js) and [checkout](src/static/payments.js) use browser JavaScript modules, HTML and CSS.
- [Server](src/server.js) handles requests, order transitions, role checks and settlement. The hosted version uses a Cloudflare D1 binding. [Local preview](preview.mjs) provides a Node.js SQLite adapter.
- [Integration tests](test.mjs) run against an in-memory database and cover duplicate submissions, guest privacy, manager setup and recovery, order progression and payment isolation. GitHub Actions runs them on pushes and pull requests.

## Limits and next steps

This single-restaurant demo stores state in one versioned JSON document inside SQLite. That keeps an order and its bill together, but concurrent updates compete for one row. For higher traffic, the next step is to split visits, orders and payments into indexed tables and measure contention under concurrent checkouts.

Third-party font, icon and QR library notices are in [licenses](licenses/).

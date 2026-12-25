# Changelog

## Unreleased

- New look: each WG is a Berlin apartment house with a window per flatmate, and the light goes out while someone owes money
- Your own balance up front, expenses grouped by month, and spending by category for the current month
- Adding and editing expenses moved into a sheet, with category and payer as one-tap choices
- Fixed the expense form staying busy after saving an expense offline

## 1.0.0 (2026-12-25)

First complete version.

- Accounts with scrypt-hashed passwords and cookie sessions
- WGs with invite links that expire after 7 days
- Expenses split equally, by shares or by exact amounts, with edit, delete and CSV export
- Balances and a "settle up" that suggests the fewest transfers
- Weekly chore rotation
- Real-time updates between phones over WebSockets
- Offline-first PWA: expenses added without signal sync later, never twice
- English and German UI
- Docker image, Compose stack, free hosting on Render + Neon
- 74 unit and integration tests and 6 Playwright end-to-end tests, all in CI

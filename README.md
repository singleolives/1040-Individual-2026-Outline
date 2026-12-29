# 1040 Individual 2026 Outline

> [!CAUTION]
> # ⚠️ DO NOT RELY ON THIS APP TO DO YOUR TAXES
>
> ## This app is NOT 100% accurate.
>
> ## This app will NOT file your taxes for you.
>
> It is only an outline to help you prepare. It can make mistakes, and it does not send anything to the IRS or to any state. You are responsible for your own return: check every number against your tax documents and the official IRS instructions, or have a tax professional do it, and file the return yourself.

A single-page app that asks plain questions for tax year 2026, fills in the official IRS Form 1040 and the schedules it needs, and estimates state income tax for all 50 states and D.C.

## [Open the app](https://singleolives.github.io/1040-Individual-2026-Outline/Form-1040-2026.html)

It runs in your browser, and your answers are not sent anywhere. To use it offline, download `Form-1040-2026.html` and open it.

## Privacy

The app never asks for Social Security, bank routing, bank account or brokerage account numbers. Those boxes stay blank on the PDF, to be written in by hand.

Do not commit answers files saved from the app or filled-in PDFs. They contain personal tax information.

## Limits

- This is not tax advice. Check every number against your own W-2s and 1099s before filing.
- State results are planning estimates for full-year residents. No state forms are filled in.
- Schedule A and Form 8995 were still IRS drafts when this was built. Copy those numbers onto the final versions.
- Schedule 3-A is not included.
- Not covered: rental, partnership or farm income, HealthCare.gov insurance, home sales, stock options and foreign income.
- The app does not e-file.

## Build and test

Needs Node.js. Run these from the project folder:

```
npm install --no-save pdf-lib@1.17.1
node build.js node_modules/pdf-lib/dist/pdf-lib.min.js
node test/tables.test.js
node test/ats.test.js
node test/pdf.test.js out
```

| Path | What it holds |
|---|---|
| `src/engine.js` | Federal tax calculations |
| `src/states.js` | State estimates |
| `src/pdfmap.js` | Which number goes in which PDF box |
| `src/app.js`, `src/index.html` | Questions and screens |
| `src/forms/` | Blank IRS forms |
| `test/` | Checks against IRS tables and sample returns; all people are made up |

The built file includes [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT license).

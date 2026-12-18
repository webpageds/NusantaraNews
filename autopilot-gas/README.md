# Nusantara News AI Autopilot — Apps Script backend

This folder contains the first backend milestone for the Nusantara News AI Autopilot. It is intentionally separate from the existing public news portal application.

## Current scope

- Creates a Google Sheets database with eight tabs.
- Exposes a minimal JSON web app endpoint.
- Supports draft creation, review queue retrieval, and approve/reject/change-request decisions.
- Keeps API credentials in Apps Script Script Properties, not in source control.
- Uses Asia/Jakarta timezone.

## Database tabs

- `NEWS_INBOX`
- `NEWS_REVIEW`
- `CONTENT_QUEUE`
- `CAPTIONS`
- `PUBLICATION_LOG`
- `SOURCES`
- `SETTINGS`
- `ANALYTICS`

## Deploy

1. Open [Google Apps Script](https://script.google.com/).
2. Create a new standalone project named `Nusantara News Autopilot`.
3. Copy `Code.gs` and `appsscript.json` from this folder into the Apps Script project. Enable **Show "appsscript.json" manifest file in editor** in Project Settings before editing the manifest.
4. Run `setupDatabase()` and authorize the requested Google Sheets permissions. The function creates the spreadsheet and stores its ID in Script Properties.
5. Run `generateApiToken()`. Copy the returned token from the execution result/log into the server-only Vercel environment variable `GAS_API_TOKEN`. Never put this token in browser code or commit it to GitHub.
6. Deploy as a Web app. Execute as **Me**. For the initial server-to-server integration, select the broadest access setting available only after confirming the token gate is in place. The endpoint must never expose spreadsheet contents without token validation.
7. Save the Web app URL in Vercel as the server-only environment variable `GAS_WEB_APP_URL`.

## API contract

POST JSON:

```json
{
  "token": "server-only-token",
  "action": "createDraft",
  "data": {
    "headline": "Example headline",
    "summary": "A concise, sourced summary.",
    "source_url": "https://example.com/article",
    "source_name": "Example Source",
    "category": "Nasional"
  }
}
```

Supported actions: `health`, `createDraft`, `getReviewQueue`, `reviewDraft`.

Review decisions: `APPROVED`, `REJECTED`, `CHANGES_REQUESTED`.

## Important limitations

This is a foundation, not the finished autopilot. It does not yet fetch news, call OpenAI, generate Canva designs, schedule posts, or publish to Instagram. Those integrations will be added only after the review workflow is tested.

For production, add request throttling, stronger replay protection, audit logging, and a server-side proxy before exposing administrative actions to the dashboard.

# Google Play Data Safety Declaration — Rise OS

Use these exact answers in **Play Console → Policy → App content → Data safety**.

> Note: Update these answers before publishing if you later add ads, analytics SDKs, Google Sign-In, or crash-reporting SDKs.

## Overview Questions
- **Does your app collect or share any of the required user data types?** `Yes`
- **Is all of the user data collected by your app encrypted in transit?** `Yes` (HTTPS/TLS enforced via `network_security_config.xml` and `usesCleartextTraffic="false"`)
- **Which of the following methods of account creation does your app support?** `Username and password` (email + password)
- **Do you provide a way for users to request that their data is deleted?** `Yes`
  - **Delete account URL:** `https://<YOUR-PRODUCTION-DOMAIN>/account-deletion.html`
  - **In-app deletion path:** `Profile → Account & Security → Delete Account`

## Data Types Collected
| Category | Data type | Collected | Shared | Ephemeral | Required / Optional | Purpose |
|---|---|---|---|---|---|---|
| Personal info | Name | Yes | No | No | Required | App functionality, Account management |
| Personal info | Email address | Yes | No | No | Required | App functionality, Account management |
| Personal info | User IDs (internal UUID) | Yes | No | No | Required | App functionality, Security |
| Personal info | Other info (optional bio & timezone) | Yes | No | No | Optional | App functionality |
| Photos and videos | Photos (optional profile avatar) | Yes | No | No | Optional | App functionality (user-selected only) |
| App activity | Other user-generated content (tasks, routines, habits, goals, notes, study sessions, quizzes) | Yes | No* | No | Required for core features | App functionality |

*\*When a user triggers Gemini-powered features (Smart Daily Quiz, Smart Notes, Progress Analysis, or Home AI Insights), minimal prompt context is forwarded from the Rise OS backend to the Google Gemini API as a service provider (stateless, `store: false`). No data is sold or used for advertising.*

## Data Types NOT Collected
- Location (precise or approximate) — **No**
- Financial info — **No**
- Health & fitness — **No**
- Messages / SMS / Call logs / Contacts — **No**
- Audio / Microphone — **No** (`microphone=()` enforced)
- Files / Docs (general storage) — **No**
- Device or advertising IDs — **No**
- Crash logs / Diagnostics (no third-party crash SDK) — **No**

## Security Practices
- Data encrypted in transit: **Yes** (HTTPS/TLS)
- Users can request data deletion: **Yes** (in-app + external URL)
- Independent security review (MASA): **No** (optional badge, not claimed)

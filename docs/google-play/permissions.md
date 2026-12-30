# Android Permissions Declaration — Rise OS

Only minimal, directly required Android permissions are declared in `AndroidManifest.xml`:

| Permission | Required By | Justification |
|---|---|---|
| `android.permission.INTERNET` | Core app sync & API | Communicates exclusively over HTTPS with the Rise OS backend for authentication, tasks, habits, goals, study data, and server-side Gemini features. |
| `android.permission.ACCESS_NETWORK_STATE` | `@capacitor/network` | Detects online/offline transitions to preserve cached UI and trigger automatic background refetch when connectivity returns. |
| `android.permission.POST_NOTIFICATIONS` | `@capacitor/local-notifications` (Android 13+) | Optional runtime permission requested only when the user enables study/routine reminders. |
| `android.permission.RECEIVE_BOOT_COMPLETED` | `@capacitor/local-notifications` (merged) | Restores user-scheduled local study/routine reminders after a device reboot. |
| `android.permission.WAKE_LOCK` | `@capacitor/local-notifications` (merged) | Briefly wakes the device to display a scheduled local reminder notification. |
| `com.riseos.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | AndroidX Core (merged) | Standard Android signature-level internal permission preventing external apps from spoofing dynamic broadcasts. |

## Permissions Intentionally Omitted
- **No** `READ_EXTERNAL_STORAGE` / `WRITE_EXTERNAL_STORAGE` / `READ_MEDIA_IMAGES` (profile photos use Android's system Photo Picker / `input type="file"` — Play policy compliant!)
- **No** `RECORD_AUDIO` (MAX AI voice input was removed; CSP `Permissions-Policy` enforces `microphone=()`)
- **No** `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION`
- **No** `CAMERA` manifest permission required unless direct WebRTC camera preview is enabled on a device (in-app avatar picker gracefully falls back to the system camera intent without broad permissions; if testing `getUserMedia` directly on-device, only add `CAMERA` if explicitly required)
- **No** `SCHEDULE_EXACT_ALARM` (reminders use `allowWhileIdle: false` to stay battery-friendly and avoid Play Console exact-alarm review)
- **No** `AD_ID` (zero advertising SDKs)

## Manifest Security Flags
- `android:allowBackup="false"` — prevents unencrypted ADB / cloud backups of cached WebView state.
- `android:usesCleartextTraffic="false"` — blocks plaintext HTTP traffic in production.
- `network_security_config.xml` — enforces HTTPS (`cleartextTrafficPermitted="false"`) globally.

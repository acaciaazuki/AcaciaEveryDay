/**
 * 隱私權政策英文版全文（由 ./policy.ts 的 loadPolicy 按需載入，不跟首屏一起下載）。
 * 韓文、法文、德文在 ./policyExtra.ts。改內容時六種語言的章節與段落結構要一致（src/components/PrivacyDialog.test.tsx 會檢查），
 * 並依 src/core/consent.ts 的說明處理 PRIVACY_VERSION。
 */
import type { PolicyDoc } from './policy'

const en: PolicyDoc = {
  title: 'Privacy Policy',
  eyebrow: 'Your data stays with you',
  dates: { effective: 'Effective date: ', updated: 'Last updated: ' },
  toc: 'Contents',
  summaryTitle: 'At a glance',
  summary: [
    'You can use every feature without creating an account. By default, your data is stored only in this device’s browser (IndexedDB).',
    'If you turn on Google sync, your data is stored only in the app-specific folder of your own Google Drive. We run no server or database that holds your data, and we cannot see it.',
    'Location is used only to detect arriving at or leaving a place for “Don’t-forget reminders” and to calculate distances when you sort “Favorite places” by distance. It is processed on your device and never sent to us or any third party.',
    'No ads, no analytics, no trackers. We never sell or share your data.',
    'You can export JSON, expense CSV, or calendar (.ics), restore from an automatic backup, delete only the cloud copy while keeping local data, or delete all local and cloud data from Settings at any time.',
  ],
  sections: [
    {
      id: 'scope',
      heading: '1. Scope',
      blocks: [
        'This Privacy Policy explains how the developer and operator of ACACIA Everyday (“ACACIA”, the “Service”, “we”) handles data when you use the Service. It applies to the web app (https://acaciaeveryday.pages.dev) and to the iOS app we plan to release.',
        'We process personal data in accordance with Taiwan’s Personal Data Protection Act, and this policy is written with reference to the EU General Data Protection Regulation (GDPR), the Apple App Store Review Guidelines and the Google API Services User Data Policy.',
      ],
    },
    {
      id: 'collect',
      heading: '2. Data we process',
      blocks: [
        { sub: '2.1 Account information (only if you choose to sign in with Google)' },
        'Signing in is optional and is used only for cloud sync. When you sign in, the Service asks Google, through Google OAuth, for the following permissions:',
        {
          list: [
            'Basic profile (userinfo.profile): reads only your Google account display name and unique account ID so the app can show a locally rendered initial badge for the signed-in account (no external avatar image is loaded from Google). Your display name stays in browser memory only until you close the tab and is never written to your data file or sent to us.',
            'Google Drive app-specific folder (drive.appdata): ACACIA can read and write only the files it created itself and cannot see any other file in your Drive.',
          ],
        },
        'The Service does not ask for your email address, contacts, calendar or any other Drive files. The access token from sign-in is stored in the browser’s sessionStorage, is valid for about one hour at most, and is deleted when you close the tab or sign out. Signing out also revokes the token with Google. To keep you signed in, localStorage holds only a “signed in on this device” marker (a fixed value with no token, account ID, name or email), which lets the site offer a one-tap “Resume sync” when you reopen it. When the site is open in several tabs, a signed-in tab hands its still-valid token to the site’s other tabs through the browser’s BroadcastChannel (no server is involved). The marker is deleted when you sign out, use “Delete all data” or “Sign out and erase local data”.',
        { sub: '2.2 Location (only if you create Don’t-forget reminders or sort favorite places by distance)' },
        {
          list: [
            'The Service asks the browser (or iOS) for location permission only when you have at least one enabled reminder with coordinates, or when you choose to sort “Favorite places” by distance. Otherwise, location is never used.',
            'While ACACIA is open, the web app uses browser geolocation to get your precise location and check whether you have arrived at or left a reminder’s place. This check runs entirely on your device. Your live location is never sent to us or any third party, and no location history or movement trail is stored.',
            'When you tap “Use current location” while setting up a reminder, the coordinates at that moment are saved as that reminder’s place. They become part of your content (see 2.3), stored on your device and, if sync is on, in your Google Drive.',
            'When you sort “Favorite places” by distance, your current location is read once and used only on your device to calculate the distance to each place. It is never sent to us or any third party and is not saved (it is gone when you reload or leave the page). Next time, it is fetched again automatically only if you have already granted location permission; otherwise the app waits until you tap “Use current location”. A place’s own coordinates are typed in by you, or filled in when a place-search result includes them (see Section 4), and become part of your content (see 2.3).',
            'Location is never used for advertising, marketing, profiling or tracking. You can withdraw location permission at any time in your browser or system settings.',
          ],
        },
        { sub: '2.3 Content you create' },
        'Events, tasks, expenses and shopping lists (including archives and recurring templates), inventory items, subscriptions, favorite places, Don’t-forget reminders, public holidays you import into the calendar, day notes you write in the calendar, the pay settings you enter (monthly salary or hourly wage, working hours, breaks and work-shift marks), babies’ nicknames and birthdays, and settings such as language, text size, default currency, billing cycle start day, monthly budget preferences, sidebar order, and the holiday country. This content is used only to provide the Service’s features.',
        { sub: '2.4 Small preferences on your device' },
        'So that your preferences apply as soon as the app opens, your language, text size, appearance theme, completed-tasks fold state, recently used event icons (up to 6 built-in icon codes), and recent searches (which can be cleared in one tap inside ⌘K search) are stored in the browser’s localStorage. If you click “Decline” on the initial consent screen, temporary localStorage entries are cleared immediately. They never leave your device.',
        { sub: '2.5 Notifications' },
        'Don’t-forget reminders and event reminders can use local browser (or iOS) notifications. They are shown directly by your device and do not go through any push server. Event reminders are timed by your device only while the app is open; the reminder setting is stored with the event on your device (and in your Google Drive if cloud sync is on) and is never sent to any other service.',
        { sub: '2.6 Country / region and public holidays' },
        {
          list: [
            'When you import public holidays into the calendar, the app guesses a default country or region on your device from the time zone and language your browser reports (for example, Asia/Tokyo suggests Japan). This is only the default choice in the drop-down: it does not use geolocation or ask for location permission, and the guess is never sent anywhere.',
            'The country you choose and the holidays you import are saved as part of your data (see 2.3): stored on your device like your other content, included in automatic backups, and saved to your Google Drive when sync is on. You can clear a country’s holidays at any time from the calendar’s “Public holidays” panel.',
            'Holiday data is built into the app (sources in Section 4). Importing or re-syncing never connects to a holiday service and never sends your country, years or any other data.',
          ],
        },
        { sub: '2.7 Data we do not process' },
        'The Service has no account system of its own and does not collect usage analytics, crash reports, advertising identifiers (such as IDFA), device fingerprints, contacts, photos or health data.',
      ],
    },
    {
      id: 'storage',
      heading: '3. Where data is stored and how it is protected',
      blocks: [
        { sub: '3.1 Stored on your device first' },
        {
          list: [
            'Your main data is stored in the browser’s IndexedDB (entry acacia-next in the default keyval-store database).',
            'Automatic backup snapshots are stored in a separate IndexedDB database (acacia-backups). Up to the 7 most recent are kept; older ones are deleted automatically.',
            'Small preferences are stored in localStorage, and the Google access token in sessionStorage (see 2.1). localStorage also stores an irreversible one-way SHA-256 hash of the Google account identifier last synced on this device (never your raw account ID, name, or email), so we can ask you first when a different account signs in and avoid mixing different people’s data. It is deleted by “Delete all data” or “Sign out and erase local data”.',
            'Offline cache: only after you click “Agree and start”, the web version registers a Service Worker, requests persistent storage, and uses Cache Storage to keep program and self-hosted font files (pages, code, styles, fonts, and icons) so the app opens offline. The cache contains none of your personal data, and erasing local data deletes the cache and unregisters the Service Worker.',
          ],
        },
        { sub: '3.2 Cloud sync: only in your own Google Drive' },
        'When you turn on sync with Google sign-in, data is written only to the app-specific folder (appDataFolder) of your own Google Drive. This is a hidden space Google gives each app; it does not appear in the Drive interface, other apps cannot read it, and it counts toward your own Drive storage. The files used are:',
        {
          list: [
            'acacia_data_v2.json: your full data for sync.',
            'acacia_backup_v2.json: the latest automatic backup (overwritten on each automatic backup; it does not affect the sync file).',
            'acacia_spaces_v1.json: the sync file of the former shared calendar feature. Shared calendars have been removed and the app no longer reads or writes this file; if it is still in your Drive, you can remove it anytime via “Clean up legacy cloud files” in Settings, “Delete cloud copy & stop sync”, or “Delete all data”.',
            'acacia_data.json: the sync file of the previous ACACIA website. The Service reads it once on first sign-in to migrate your data without modifying it, and you can remove it afterward via “Clean up legacy cloud files”.',
          ],
        },
        { sub: '3.3 Transmission and encryption' },
        {
          list: [
            'All connections between your browser and Google use HTTPS (TLS) encryption. Data travels directly between your device and Google, never through our servers.',
            'ACACIA itself does not add end-to-end encryption. Local data is stored as JSON in your browser, protected by your operating system and browser; cloud files are stored in your Drive under Google’s security measures. We recommend using a screen lock and not signing in to sync on shared computers.',
          ],
        },
        { sub: '3.4 We do not hold your data' },
        'Apart from the place-search service in Section 4, which receives your search text, we operate no server or database that stores your personal data. We cannot access, view, analyze or recover your data for you, so please use JSON export and automatic backups to protect it.',
      ],
    },
    {
      id: 'third-party',
      heading: '4. Third-party services',
      blocks: [
        'The Service connects to the following services only when needed. Each handles data under its own privacy policy:',
        {
          list: [
            'Google Identity Services (accounts.google.com): loaded only when you tap “Sign in with Google to sync”, for sign-in and authorization.',
            'Google OAuth userinfo API: fetches your display name and unique account ID after sign-in without loading external profile pictures (see 2.1).',
            'Google Drive API: reads and writes ACACIA’s files in your Drive’s app-specific folder (see 3.2).',
            'Place search: when adding a favorite place with “Online search” turned on, searching by keyword sends your search text from your browser to the place-search service configured in the app (bold-cloud-4bb3.s3311453038.workers.dev on Cloudflare Workers, carried over from the previous ACACIA), which queries the Google Places API for place names, addresses and opening hours (and coordinates, when returned). Cloudflare, the operator of that search service, and Google receive only the search text and ordinary connection data (such as IP address) — never your location or other ACACIA data. Pasting a Google Maps URL or coordinates is parsed locally on your device with zero network requests, and you can turn off “Online search” at any time in the Add Place dialog or Settings (or type fields manually) so nothing is ever sent.',
            'Fonts (self-hosted): the interface fonts LINE Seed TW (served as a subset named Acacia Sans TW), LXGW WenKai TC and Noto Sans TC (Source Han Sans TC design) are all under the SIL Open Font License 1.1, bundled with the app and loaded from ACACIA’s own address; Korean and other scripts use your device’s system fonts. Opening ACACIA makes zero connections to Google Fonts (fonts.googleapis.com, fonts.gstatic.com), so your IP address and browser info are never sent for font loading. Font licenses are listed under Third-party licenses.',
            'Cloudflare Pages: hosts the web app. Like any website host, Cloudflare may log connection information (such as IP address and request time) for security and operations.',
            'Google Maps: opened in a new tab only when you tap a place’s map link.',
            'Public holiday data: Taiwan uses the Government Office Calendar published by the Directorate-General of Personnel Administration, Executive Yuan (Government Open Data Platform); China uses State Council notices (compiled by the open-source project holiday-cn); Korea uses the Korea AeroSpace Administration almanac (compiled by the open-source project holidays-kr); other countries use the open-source project date-holidays, calculated from statutory rules. This data is bundled into the app when the site is built, and the app never connects to these sources while you use it, so no data is sent to them. Their licenses are listed under Third-party licenses.',
          ],
        },
        'Google Privacy Policy: https://policies.google.com/privacy',
        'Cloudflare Privacy Policy: https://www.cloudflare.com/privacypolicy/',
        { sub: 'No ads or tracking' },
        'The Service shows no ads and uses no third-party ad trackers, analytics tools (such as Google Analytics) or cross-app / cross-site tracking. We never sell, rent or share your data with anyone.',
        { sub: 'App privacy label: Data Not Collected' },
        'Under the Apple App Store “App Privacy” definitions, ACACIA declares “Data Not Collected”: we have no servers or databases of our own and do not receive, store or access your events, tasks, expenses, places, location, contact info, usage data or diagnostics. The app contains no tracking, advertising or analytics SDKs. Your data lives only on your device and, if you turn on sync, in the app-specific folder of your own Google Drive. The third-party services listed above are used only to complete what you are doing at that moment (such as signing in, reading and writing your Drive, or searching for a place), never to track you or build a profile of you.',
        { sub: 'Google API Limited Use disclosure' },
        'ACACIA’s use and transfer of information received from Google APIs will adhere to the Google API Services User Data Policy (https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements. Data obtained from Google is used only to provide sync and to show the signed-in account within the app; it is not used for advertising, transferred to third parties or read by humans.',
      ],
    },
    {
      id: 'retention',
      heading: '5. Retention',
      blocks: [
        {
          list: [
            'Local data: kept until you delete it in the app, use “Delete all data”, or clear the browser’s site data.',
            'Automatic backups: up to 7 on your device, with the oldest removed automatically; the Drive backup slot keeps only the latest one.',
            'Cloud sync files: kept in your Google Drive until you delete them (see Section 6).',
            'Google access token: about one hour at most; deleted when you close the tab or sign out.',
            'Recently deleted and trash: deleted events stay in “Recently deleted” and deleted tasks stay in the Later page’s “Trash” for 30 days each, and can be restored during that time; after 30 days they are permanently deleted automatically (when the app starts, syncs, or opens “Recently deleted” or the Later page, with no server involved).',
            'Sync deletion markers: deleting something leaves a deletion marker in your local data and, with Google Drive sync on, in the sync file. It records only the item’s ID and the time it was deleted — no content — so your other devices delete it too, and it is cleared automatically after 180 days.',
          ],
        },
      ],
    },
    {
      id: 'rights',
      heading: '6. Your rights and controls',
      blocks: [
        'Under the Personal Data Protection Act and the GDPR, you may request access to, a copy of, correction or deletion of your data, or ask us to stop processing it. Because you keep your own data, you can exercise most of these rights directly in the app:',
        { sub: '6.1 Access and export (data portability)' },
        'Go to “Settings → Backup and moving data” and tap “Export JSON” to download all your data as a JSON file, or tap “Export expenses CSV” to download a spreadsheet report of current and archived billing periods.',
        'In the same place, “Export calendar (.ics)” and “Import calendar (.ics)” let you move standard iCalendar files to and from Apple Calendar, Google Calendar, Outlook and other apps. All files are created and parsed locally on your device and never pass through a server.',
        'You can also import Taiwan e-invoice CSV files from the ledger or the same place. The files are parsed only on your device and never uploaded; each imported entry keeps the store, item, amount, date and invoice number (used to avoid duplicate imports). Carrier numbers and seller tax IDs are never stored.',
        { sub: '6.2 Correction and restore' },
        'You can edit everything directly in the app. If you delete something by mistake, choose a snapshot under “Settings → Backup and moving data → Backup history” and restore it in one tap (a snapshot of your current data is saved first).',
        { sub: '6.3 Delete all local and cloud data' },
        {
          list: [
            '(Recommended) Tap “Export JSON” first to keep a copy.',
            'To delete cloud data too, sign in with Google first.',
            'Go to “Settings → Delete all data”, tap “Delete all data” and confirm.',
            'The Service deletes ACACIA’s files from your Drive’s app-specific folder (acacia_data_v2.json, acacia_backup_v2.json, acacia_spaces_v1.json and the old acacia_data.json), signs you out and revokes access, then erases all data, automatic backups, preferences and the offline cache and unregisters the Service Worker on this device. This cannot be undone.',
          ],
        },
        'You can also delete or revoke from Google’s side: in Google Drive on the web, open “Settings → Manage apps”, find ACACIA and choose “Delete hidden app data”; or remove ACACIA’s access under “Third-party apps & services” in your Google Account (https://myaccount.google.com/connections). Local data on other devices must be deleted on each device, or by clearing that browser’s site data.',
        { sub: '6.4 Withdrawing consent' },
        'You can sign out of Google at any time to stop syncing, or turn off ACACIA’s location and notification permissions in your browser or system settings. When signing out, you can choose to only disconnect the cloud (your data stays on this device) or also erase all local data on this device (useful on shared computers). If you want to return to local-only mode and wipe the cloud copy, use “Delete cloud copy & stop sync (keep local data)” under “Settings → Cloud sync” to remove all ACACIA files from your Google Drive app-specific folder and revoke access while keeping local data on this device.',
      ],
    },
    {
      id: 'children',
      heading: '7. Children’s privacy',
      blocks: ['The Service is not designed for children under 13, and we do not knowingly collect personal data from children. Minors should use the Service with the consent of a parent or legal guardian.', 'Baby age is an optional feature for parents and caregivers: the nickname and birthday you enter are kept only with your other data on your device (and in your own Google Drive when sync is on). We do not receive them, and you can delete them at any time in Settings.'],
    },
    {
      id: 'changes',
      heading: '8. Changes to this policy',
      blocks: ['We may update this policy when features or laws change. We will update the “Last updated” date on this page, and announce material changes (such as new data uses or third-party services) prominently in the app. Continuing to use the Service means you accept the updated policy.'],
    },
    {
      id: 'contact',
      heading: '9. Contact us',
      blocks: ['If you have any questions, comments or requests about this policy or your data, please email {email}. We will reply as soon as we can.'],
    },
  ],
}

export default en

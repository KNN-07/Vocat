# Vocat

Vocat is a browser-based vocabulary learner. Start with 108 words across Japanese, French and Spanish packs, or make your own. The interface supports English and Vietnamese. The starter cards have English meanings. Set both languages independently when creating a pack.

[Open Vocat on GitHub Pages](https://knn-07.github.io/Vocat/)

## Run locally

Use Node.js 24 and npm. Run these commands from the project root.

```sh
npm ci
npm run dev
```

For the installable offline version, build and serve the production files.

```sh
npm run build
npm run preview
```

Open the local URL printed by Vite. Visit **Settings → Offline** and check for **Ready for offline study** once the service worker takes control. Use **Install Vocat** if offered, or your browser's install or Add to Home Screen action. The development server runs without a service worker.

## Deploy to GitHub Pages

1. Push the project to a GitHub repository on the `main` branch.
2. Under **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source.
3. Run **Deploy Vocat to GitHub Pages** from **Actions** or push a new commit to `main`.

[The workflow](.github/workflows/deploy.yml) installs dependencies, runs unit tests, builds, and publishes `dist/`. Relative assets, manifest URLs and service-worker scope let the same build run at the site root or under a repository path such as `/Vocat/`. No backend or deploy-time AI key is required. For manual deployment, serve the contents of `dist/` over HTTPS. Opening the HTML directly from disk will not run the PWA.

### Favicons and social previews

The static HTML includes Open Graph and X card metadata. If you deploy a fork or change domains, update the absolute site and image URLs in `index.html`. The favicon files and [1200 × 630 share card](public/social-preview.png) are committed so deployment needs no browser. To regenerate them from the existing illustrations and [share card layout](scripts/social.html), install Playwright Chromium and run `npm run brand`.

## Study plan

1. **Add words.** Choose **New pack**, select the languages and a cover, then add words or choose **Chat about this pack**. Existing packs can be edited, exported or removed from their three-dot menu.
2. **Review.** Home starts a session with all overdue cards, oldest first. New words fill the remaining daily goal in rotation across packs. The default goal is 20 ratings. The queue can exceed that goal when reviews come due. The day rolls over at local midnight.
3. **Recall and rate.** Tap a card or press Space to reveal the answer. Use 1–4 to choose Again, Hard, Good or Easy. Each rating saves immediately. A session works through a snapshot of the queue. Short retries appear on Home when due. Escape closes an active review.
4. **Track progress.** Progress shows activity over 7, 30 or 90 days and counts distinct studied words per pack. A day with a rating counts toward a streak. Once a pack has no due or new words, **Practice more** allows extra study without changing its schedule.

### Explore progress

- **Study activity** plots daily ratings against your current goal, including repeated ratings of the same word. Hover, drag or use the arrow keys on the chart to inspect a date. The window includes today and follows your local calendar.
- **Vocabulary** counts each word once. Choose a pack to see its unseen, due and scheduled words. The percentage shows the share studied at least once.
- **Upcoming reviews** shows the next due date of each scheduled word. Today includes overdue cards and cards due later today. New words and future repetitions that depend on your next rating are excluded. Select a bar to see the date and count.
- **Progress by pack** opens the selected pack. Removing a pack changes vocabulary and upcoming reviews while historical rating counts remain.

### Scheduling

Settings offers three scheduling methods.

| Method | How Vocat uses it |
| --- | --- |
| FSRS (default) | FSRS-6 via ts-fsrs with 1- and 10-minute learning steps and a 10-minute relearning step. |
| SM-2 | Maps the four grades to qualities 1, 3, 4 and 5. Successful intervals begin at one day and six days. A miss retries after one minute. |
| Leitner | Five boxes with intervals of 1, 2, 4, 8 and 16 days. Hard holds, Good moves up one box and Easy moves up two. Again returns to box one with a one-minute retry. |

Switching methods preserves existing due dates and review totals. Each card starts its new model on its next rating.

### Nerd mode

Open **Settings → Reviews → Review algorithm**, choose an algorithm, then enable **Nerd mode**. The preview shows the four intervals a new card would receive if you select **Good** at each due date. Changing the preview does not log reviews. Select **Save changes** to apply settings to all packs on this device.

| Algorithm | Adjustable settings |
| --- | --- |
| FSRS | Target retention (70–99%, default 90%), two increasing learning steps in minutes, a relearning delay in minutes and a maximum interval in days. Higher retention generally schedules more reviews. |
| SM-2 | Starting and minimum ease (101–500%), first and second intervals in days, retry delay in minutes and maximum interval in days. A starting ease of 250% means a 2.5× multiplier. Cards with existing ease retain it, subject to the new minimum. |
| Leitner | Five increasing box intervals in days, the retry delay in minutes and how many boxes Easy advances (1–4). Cards keep their current box when you edit these values. |

Use whole numbers. Minute fields accept 1–1,439 and day fields accept 1–36,500. Each algorithm has its own saved settings. **Reset defaults** resets the selected algorithm only. Disabling Nerd mode uses the built-in defaults and retains your custom values for later. Changes affect future ratings and leave existing due dates alone.

## Organize word packs

Open **Word packs → New folder**, enter a name and check any packs you want to move into it. Each pack can belong to one folder. Use the pencil next to a folder to rename it, change its contents or delete it. You can also use a pack’s three-dot menu and choose **Move to folder**.

Select a folder on Home or Word packs to filter the list. New packs and imports default to the selected folder. **All packs** clears the filter, and **Unfiled** shows packs without a folder. Search works within the current selection. The daily review queue still draws from the entire library.

Deleting a folder returns its packs to **Unfiled** and keeps their cards and study history. Folders are stored locally in IndexedDB and stay out of individual JSON pack exports.

## Storage, imports and media

Preferences use localStorage. IndexedDB holds packs, attached media, schedules and daily totals in this browser profile. The service worker caches the app shell, fonts, illustrations and scheduling code. A first online load is required. Changing devices, browser profiles or origins creates a separate library. Clearing site data removes local progress and custom content. If another tab changes the library, Vocat blocks stale saves and asks you to reload.

Drop one or more files onto **Home** or **Word packs**, or select **Import** to choose files. Each valid file creates a separate pack in the selected folder. If any files fail, Vocat lists them by name so you can retry just those files.

To create a pack with an AI assistant, choose **Prompt guide** beside **New pack**. Edit the first line to set the topic, level, languages and number of cards. Select **Copy prompt** and paste it into the assistant. Download the resulting JSON file or save the raw reply as `pack.json`. Review the cards for accuracy and import the file.

- **JSON** exports a portable pack with embedded media. Import creates new IDs. Exports exclude review history, preferences and API keys.
- **CSV and TSV** accept the columns below with or without a header. The final two are optional. The importer also recognizes Vietnamese headers `Từ,Nghĩa,Cách đọc,Ví dụ`. Files default to English → Vietnamese. Use **Edit pack** to change the languages.
- **Images** attached in the editor can be up to 15 MiB. Vocat scales them to fit 1024 × 1024 and requests WebP compression. Each embedded image is limited to 5 MiB after compression or on JSON import.
- **Audio** attachments are limited to 10 MiB each in the editor and on JSON import. Limits refer to decoded file sizes before base64 encoding.

### Custom banners

In **New pack** or **Edit pack**, choose **Upload banner** to replace the illustrated cover. Choose **Remove** to return to the built-in covers. For an individual flashcard, attach an **Image** in **Add word** or **Edit word** and select **Use as banner**. Clear that checkbox to show the full image again.

Use **Adjust crop** to frame the picture in the live preview. The slider moves the crop vertically for tall pictures and horizontally for very wide pictures. The compressed image and crop position are stored locally and included in JSON exports. Banners use the same 15 MiB input and 5 MiB embedded limits as other images.

### Pronunciation

Use the speaker in the word editor to preview the browser voice. In a pack or review, **Listen** plays the attached recording first. If it is absent or cannot play, Vocat requests speech in the pack’s word language. **Listen to meaning** on a revealed card uses the meaning language.

Vocat selects a matching regional voice when available and can use another voice for the same language. Offline playback uses locally available voices or supported audio attachments. Available voices and codecs vary by browser and device. Online voices may send the spoken text to the device’s speech provider. Pronunciation works independently of Chat.

```csv
term,meaning,reading,example
flower,hoa,,A yellow flower.
garden,khu vườn,,The garden is quiet.
```

## Chat with a language tutor

Open **Chat** and pick a pack, or choose **Chat about this pack** inside a pack. Select **Connect AI** to configure the provider for this tab.

- **Gemini** uses a personal [Google AI Studio key](https://aistudio.google.com/apikey). Keep the suggested model or enter another Gemini model that supports structured output.
- **OpenAI compatible** uses Chat Completions. Enter the model ID and the provider’s API key. The default base URL is `https://api.openai.com/v1`. A compatible server can use a versioned base like `https://example.org/api/v1` or the full URL ending in `/chat/completions`. Vocat sends the key as a bearer token. Leave it blank for a server that allows unauthenticated requests.

Use a trusted HTTPS endpoint that allows browser requests from your Vocat origin. HTTP is also accepted on localhost, 127.0.0.1 and [::1]. For example, a local server might use `http://localhost:1234/v1`. Browser network policies can still block the connection. Editing the URL clears the key field. Select the provider button above the conversation to change settings.

Try “Teach me how to order coffee”, then “Make five cards from our conversation” or “Quiz me on those words”. The tutor can propose up to 50 cards per reply. Review the meanings, ask for revisions, and choose **Add selected** to save to the current pack. Existing terms are skipped. Quiz answers give immediate feedback and leave the review schedule unchanged. Interactive cards and quizzes depend on the model following the requested JSON format. Plain text replies also work.

### Chat privacy

The browser sends your messages directly to the selected server using your quota. Requests include the language pair, interface language and up to 12 recent exchanges, including draft cards, selections and quiz answers. **Share words and meanings with AI** also includes the first 50 terms and meanings of the selected pack, or all of them for smaller packs. Turning it off stops attaching the list. Words already mentioned in conversation may still appear in history. Vocat excludes media, review schedules and other packs.

Conversations are separate for each pack, language pair and endpoint. **Clear chat** removes the current local conversation and its drafts. Reloading clears all chats, provider settings and keys. Cards you saved remain in the pack. Only enter personal keys on a trusted copy of Vocat. Never bundle shared secrets in the app.

## Development guide

- The UI, storage and navigation start in [src/main.tsx](src/main.tsx). [src/study.ts](src/study.ts) builds the daily queue. [src/scheduling.ts](src/scheduling.ts) calculates future intervals.
- To add a UI language, copy [src/locales/en.ts](src/locales/en.ts), translate the strings and preserve the `{n}` and `{name}` placeholders. Import the dictionary in [src/i18n.ts](src/i18n.ts) and register its code in `locales` and `dictionaries`. Type checking reports missing keys. Pack text stays as authored.
- [src/transfer.ts](src/transfer.ts) validates imports. [src/media.ts](src/media.ts) handles compression and pronunciation. [src/Chat.tsx](src/Chat.tsx) handles conversations and [src/assistant.ts](src/assistant.ts) handles provider requests and validates replies.
- The offline manifest and cache rules are in [vite.config.ts](vite.config.ts). Bundled dependency notices are in [public/third-party-notices.txt](public/third-party-notices.txt).

## Verify

```sh
npm test
npx playwright install chromium
npm run test:browser
```

The browser test builds the app, serves it under `/Vocat/`, and exercises offline reload, language persistence, Nerd mode, folder management, flashcards, banner crops, attachment limits, audio fallback, chat, quiz feedback, card drafts, import, export, editing, deletion and progress in Chromium. It simulates system voices and intercepts Gemini and OpenAI-compatible requests with test fixtures. No credentials are required.

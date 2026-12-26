# SkyMind

Plan a set of phone actions in ChatGPT, review them on the phone and choose which ones to open. The companion apps run the review screen locally and pass each approved step to an operating system interface. You can also build plans manually without an AI account.

## Using the private ChatGPT plugin

In a chat with SkyMind enabled, try this request.

> Use SkyMind to get directions to the Ferry Building in San Francisco and draft a text saying “I'll meet you by the clock tower.”

1. Open the review link on your phone, signed into the same account that owns the SkyMind Site. You can also copy the entire link and choose **Paste a SkyMind plan** in the app.
2. Review recipients, wording, times and destinations. Use **Edit** to make changes or **Remove** to skip a step.
3. Use the web buttons directly or tap **Open in SkyMind app** with the companion installed. The phone opens one action at a time. Return to SkyMind for the next step.

**Plan with ChatGPT** copies a prompt and opens ChatGPT. Paste and submit it in a conversation with the SkyMind plugin enabled. This repository does not include anyone's account credentials or grant access to a private installation.

| Action | Android | iPhone | Mobile web |
| --- | --- | --- | --- |
| Text | SMS composer | Messages composer | SMS link, with a copy fallback |
| Directions | Google Maps link | Apple Maps link | Maps link |
| Event | Calendar insert screen | EventKit editor | Google Calendar draft |
| Call | Dialer | Phone confirmation | Phone link |
| Email | Email composer | Mail composer or mail link | Mail link |
| Share | Share sheet | Share sheet | Web Share or copy |

A compatible app and service are required for each action. SkyMind cannot silently send messages, press buttons in arbitrary apps or confirm that you completed an action.

## Voice

- Tap the microphone beside **Plan with ChatGPT**, or tap **Dictate** while editing a message, destination or event title. Allow microphone and speech recognition if prompted. Review or edit the transcript. To request a plan, use **Copy prompt and open ChatGPT**, paste it into the chat and send it.
- On a plan, tap **Read aloud** to hear its contents, including personal details. Tap **Stop reading** to interrupt.
- Dictation uses the Android speech activity, Apple Speech or a supported browser speech service. Recognition may require network access and the device provider may process audio. SkyMind does not store recordings. On unsupported browsers, use the microphone on the keyboard.
- Voice controls do not place calls, send messages or create events without a tap. There is no background wake word.

## Privacy

The hosted tool validates a plan and returns an HTTPS link. Task data is encoded in the fragment after the # character. **Anyone with the full link can decode the details.** Encoding provides no confidentiality or expiry. Keep links out of public chats, and leave passwords, payment details and verification codes out of tasks. The page removes the fragment from the address bar after loading. A chat, clipboard or browser can retain a copy. The hosted code has no task database.

Custom URL schemes can be registered by other apps. If unsure about the handler for skymind://, open your trusted app directly and paste the HTTPS link. All incoming plans require review before any action. Native code accepts only supported operations from the bundled interface. Opening maps, calendars and other apps shares the selected details with them.

## Build

Use Node.js 24. The companion UI build has no npm dependencies.

- **iPhone, iOS 17 or newer.** Run `node mobile/build.mjs` from the repository root. Open `mobile/ios/SkyMind.xcodeproj` in Xcode on macOS. Select the SkyMind target, set your signing team and a unique bundle identifier, then run on a paired phone. The simulator workflow builds an unsigned simulator target only. A device build needs Apple signing.
- **Android 8 or newer with a current Android System WebView.** Install JDK 17 or 21, the Android 35 platform, build tools 35.0.0 and zip. Set ANDROID_HOME and run `bash mobile/android/build.sh` in a Bash environment. The development APK is written to `mobile/out/SkyMind.apk`. Keep the generated local test key private. Use a separate protected release key for distribution.
- **Tests.** Run `npm ci` and `npm test` to exercise both the hosted MCP handler and the original local demo. The mobile tests cover all six action types, Unicode, time validation and unsupported requests.
- **Hosted worker.** Set SITE_URL to the HTTPS origin of your private Site and run `node mobile/build.mjs`. Use `mobile/out/worker.mjs` as the Worker entry point with the mcp capability enabled. The hosting layer must enforce sign-in and access for the page and /mcp. The handler assumes this check has already happened. Do not expose this worker on an unauthenticated host.

## Local development demo

The original three-action demo is still available via `npm start` on http://127.0.0.1:3000/. It uses a separate in-memory server and ten-minute links. This local demo has no authentication. Keep it on loopback. For the current mobile interface and hosted tool, use the source under `mobile/`.

## Device checks before release

Verify cold and warm link launches, cancel and confirm in each system composer, missing mail or calendar apps, daylight saving transitions, and the return path from ChatGPT. Confirm that simply opening a plan never sends, dials or saves anything. Test with sample details on both platforms.

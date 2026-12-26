# SkyMind

Plan a set of phone actions in ChatGPT, review them on the phone and choose which ones to open. The companion apps run the review screen locally and pass each approved step to an operating system interface. You can also build plans manually without an AI account.

## Install on an iPhone without a computer

1. Open your private SkyMind home page in Safari and sign in with the account that owns the Site.
2. Tap **Share** and choose **Add to Home Screen**. If needed, use **More** to find Share and **Edit Actions** to find the Home Screen option.
3. If **Open as Web App** appears, leave it enabled. Tap **Add**.
4. Launch SkyMind from the Home Screen. The web app requires a connection. If prompted, sign in again. To import a ChatGPT plan, copy its review link and choose **Paste a SkyMind plan**.

This installs the web version. It uses Safari's supported speech features and app links. Use keyboard dictation if microphone recognition is unavailable. The web app has no background access or native iPhone entitlements.

## Move and guide the assistant

- Drag the dotted handle to move the bar inside SkyMind. Tap the handle to minimize or restore it. With a keyboard, use Alt + Space to type, Alt + D to dictate, Escape to stop, and the arrow keys on the handle to reposition it.
- Choose **Show me** for a tour or ask “Where do I add an event?” to highlight a control. **Guide me** highlights each planned action in order. **Stop** ends guidance. Leaving SkyMind means the receiving app controls the next step.
- Use **Settings** to change reading and guidance speed, reset the bar position or add instructions to copied prompts. Remembering preferences is optional and uses local storage when available. It does not change ChatGPT model speed.
- The assistant can highlight SkyMind controls and annotate images you select. Mobile apps and Home Screen web apps cannot use OpenAI Skydive's system-wide desktop cursor to control every other app.

## Quick requests

SkyMind previews supported English requests locally while typing or receiving a transcript. Try “Directions to the station then text I am on my way”, “Schedule lunch tomorrow at 1 pm for 30 minutes” or “Call 5551234”. Local events without a duration default to one hour. Review phone numbers, message recipients and appointment times. The parser cannot look up contacts by name.

Continue with “Move it 30 minutes later”, “Change the message to See you soon” or “Move step 2 to 1”. Use **Up**, **Down** and **Undo** for changes. Up to 15 earlier plans are held in memory. Importing a link or clearing the plan can also be undone. Close the app to discard session data.

For more complex requests, select the ChatGPT option and review what you paste. When editing an existing plan this option copies the current task details too.

## Screenshot guides

For local markup, tap **Screenshot**, select a PNG, JPEG or WebP under 16 MB, and use **Point**, **Draw**, **Note**, **Undo** and **Clear**. Closing the view releases the image. The markup view never sends an image to the server.

To have ChatGPT prepare a guide, remove sensitive information from the image first, then attach it directly in ChatGPT. Ask “Use SkyMind to show me where to tap to change this setting.” The hosted `guide_phone_screen` tool accepts up to eight instructions with optional x and y percentages measured from the upper left. Paste or open the guide link in SkyMind and choose the same screenshot to see the pointers. The link carries the instructions and positions. A new screen needs a new screenshot for accurate pointing.

## Using the private ChatGPT plugin

In a chat with SkyMind enabled, try this request.

> Use SkyMind to get directions to the Ferry Building in San Francisco and draft a text saying “I'll meet you by the clock tower.”

1. Open the review link on your phone, signed into the same account that owns the SkyMind Site. You can also copy the entire link and choose **Paste a SkyMind plan** in the app.
2. Review recipients, wording, times and destinations. Use **Edit** to make changes or **Remove** to skip a step.
3. Use the web buttons directly. On supported devices with the native companion already installed, **Open in installed native app** transfers the plan. The phone opens one action at a time. Return to SkyMind for the next step.

**Ask SkyMind** can prepare a preview locally or copy a prompt and open ChatGPT. Paste and submit it in a conversation with the SkyMind plugin enabled. This repository does not include anyone's account credentials or grant access to a private installation.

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

- Tap the microphone beside **Ask SkyMind**, or tap **Dictate** while editing a message, destination or event title. Allow microphone and speech recognition if prompted. Review or edit the transcript. To request a plan, use **Copy prompt and open ChatGPT**, paste it into the chat and send it.
- On a plan, tap **Read aloud** to hear its contents, including personal details. Tap **Stop reading** to interrupt.
- Dictation uses the Android speech activity, Apple Speech or a supported browser speech service. Recognition may require network access and the device provider may process audio. SkyMind does not store recordings. On unsupported browsers, use the microphone on the keyboard.
- Voice controls do not place calls, send messages or create events without a tap. There is no background wake word.

## Privacy

The hosted tool validates a plan and returns an HTTPS link. Task or guide data is encoded in the fragment after the # character. **Anyone with the full link can decode the details.** Encoding provides no confidentiality or expiry. Keep links out of public chats, and leave passwords, payment details and verification codes out of tasks. The page removes the fragment from the address bar after loading. A chat, clipboard or browser can retain a copy. The hosted code has no task database.

Custom URL schemes can be registered by other apps. If unsure about the handler for skymind://, open your trusted app directly and paste the HTTPS link. All incoming plans require review before any action. Native code accepts only supported operations from the bundled interface. Opening maps, calendars and other apps shares the selected details with them.

## Build

Use Node.js 24. The companion UI build has no npm dependencies.

- **iPhone, iOS 17 or newer.** Run `node mobile/build.mjs` from the repository root. Open `mobile/ios/SkyMind.xcodeproj` in Xcode on macOS. Select the SkyMind target, set your signing team and a unique bundle identifier, then run on a paired phone. The SkyMind phone checks workflow compiles an unsigned arm64 iPhone build on a standard Intel macOS runner. The ZIP is for validation only. Installation of a native build requires signing and provisioning, for example through Xcode or TestFlight.
- **Android 8 or newer with a current Android System WebView.** Install JDK 17 or 21, the Android 35 platform, build tools 35.0.0 and zip. Set ANDROID_HOME and run `bash mobile/android/build.sh` in a Bash environment. The development APK is written to `mobile/out/SkyMind.apk`. Keep the generated local test key private. Use a separate protected release key for distribution.
- **Tests.** Run `npm ci` and `npm test` to exercise both the hosted MCP handler and the original local demo. The mobile tests cover all six action types, Unicode, time validation and unsupported requests.
- **Hosted worker.** Set SITE_URL to the HTTPS origin of your private Site and run `node mobile/build.mjs`. Use `mobile/out/worker.mjs` as the Worker entry point with the mcp capability enabled. The hosting layer must enforce sign-in and access for the page and /mcp. The handler assumes this check has already happened. Do not expose this worker on an unauthenticated host.

## Local development demo

The original three-action demo is still available via `npm start` on http://127.0.0.1:3000/. It uses a separate in-memory server and ten-minute links. This local demo has no authentication. Keep it on loopback. For the current mobile interface and hosted tool, use the source under `mobile/`.

## Device checks before release

Verify cold and warm link launches, cancel and confirm in each system composer, missing mail or calendar apps, daylight saving transitions, and the return path from ChatGPT. Confirm that simply opening a plan never sends, dials or saves anything. Test with sample details on both platforms.

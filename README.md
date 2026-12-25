# SkyMind

Ask ChatGPT for a set of phone tasks in one sentence. Review the proposed actions on your phone and choose which to finish.

> SkyMind, plan lunch with Maya at the Ferry Building in San Francisco on May 4, 2030 from noon to 1 pm Pacific. Give me directions and draft a message saying I'll meet her by the clock tower.

## What works locally

The Model Context Protocol (MCP) tool `prepare_phone_actions` takes a destination, an event, a message, or any combination. It returns one link to a mobile web page. The page can open Apple Maps or Google Maps, prepare an event in Google Calendar, and share or copy a message where the browser supports it. You pick the recipient and send the message. You save the event. The server cannot see whether you completed either action.

Run with Node.js 24 and npm.

```sh
npm ci
npm test
npm start
```

Open http://127.0.0.1:3000/ for a sample plan. The sample uses real external links. A local Streamable HTTP MCP client can use http://127.0.0.1:3000/mcp. The automated test exercises tool discovery, valid and invalid plans, link generation, date conversion and HTML escaping.

## Connecting ChatGPT

This repo is a local prototype. No ChatGPT account is connected. ChatGPT would parse the request and call the tool, so this server needs no model key. A live test requires an account that supports custom apps and a reachable HTTPS endpoint. See the [Apps SDK connection guide](https://developers.openai.com/apps-sdk/deploy/connect-chatgpt/).

For a controlled test with synthetic data, put a temporary HTTPS reverse proxy in front of the loopback server, set PUBLIC_URL to its HTTPS origin, restart and connect the /mcp endpoint. Open the resulting review link on the phone. Confirm local times, calendar details, map destination and share-sheet behavior on both platforms. In-app browsers may require opening in Safari or Chrome.

The development server has no accounts or authentication. Anyone with a review link can read its plan for ten minutes. Plans live in process memory and disappear on restart. Keep link paths out of proxy logs. Before public deployment add OAuth, account-bound plan access, rate limits and device revocation.

## Native companion roadmap

1. Pair a phone with the user's account. Send a notification with an opaque task ID. Fetch and display the pending action only on the paired device.
2. On iOS, expose supported SkyMind actions to Shortcuts with App Intents. Use EventKit for calendar actions and the system message composer for drafts.
3. On Android, use documented intents for calendar insertion, maps and message composition. Check for a compatible app on the device.
4. Track proposed, opened, confirmed and failed steps separately. Report completion only when verified. Require an explicit user action for sending or spending.

Neither platform grants an ordinary app unrestricted control of every other app. Add capabilities through supported APIs and user permissions.

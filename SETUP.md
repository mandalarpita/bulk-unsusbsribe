# Setup guide

There are two ways to set this up. Both end with your own free Google key, which only you have.

- **With an AI assistant** that can run commands on your computer. It installs the app and guides you through the rest.
- **In a terminal**, by following the steps below yourself.

For the first way, paste this into your assistant:

```
Read SETUP.md in https://github.com/mandalarpita/bulk-unsusbsribe and set it up for me.
```

A chat that can't run commands can still explain each step while you do it.

## 1. Install and start the app

1. Check for [Node.js](https://nodejs.org) 20.9 or newer: `node --version`
2. Get the code, and go into its folder:

   ```
   git clone https://github.com/mandalarpita/bulk-unsusbsribe.git
   cd bulk-unsusbsribe
   ```

3. Install it: `npm install`
4. Start it: `npm run app`

   The app opens at <http://127.0.0.1:4870>. It keeps running until you press Control+C.

## 2. Make your Google key

You do this once, in your browser. The app's setup page has the same steps with links. Google may change the wording
of its pages a little.

1. [Create a project](https://console.cloud.google.com/projectcreate). Any name works. Check that it's the one
   selected at the top of the page in every step that follows.
2. Open the [Gmail API page](https://console.cloud.google.com/apis/library/gmail.googleapis.com) and press **Enable**.
3. Open the [Google Auth Platform](https://console.cloud.google.com/auth/overview) and press **Get started**. Enter an
   app name and your email address, and choose **External**.
4. Open [Audience](https://console.cloud.google.com/auth/audience) and press **Publish app**, so it says "In
   production". Only you have the key, so nobody else gets in. In "Testing", Google signs you out every 7 days.
5. Open [Clients](https://console.cloud.google.com/auth/clients) and create one of type **Web application**. Under
   **Authorized redirect URIs**, add the address shown on the app's setup page. It's normally:

   ```
   http://127.0.0.1:4870/api/google/callback
   ```

6. Create it, and download the JSON file before you close the window. Google shows the secret only once.

## 3. Connect Gmail

1. On the app's setup page, choose the file you downloaded and press **Save and continue**.
2. Press **Sign in with Google**. Google will say it hasn't verified the app. That's expected with your own key: check
   that the project name is yours, then continue.
3. Allow the Gmail permission, and start checking your mailbox.

You can delete the downloaded file now. The app has its own copy.

To open it again later, run `npm run app` in the same folder.

## Rules for assistants

The person may never have used a terminal. Run the commands for them, use plain words, and go one step at a time.

- **Part 2 is theirs.** Give them one step at a time with its link, and wait until they say it's done.
- **They sign in, not you.** Never sign in to Google, accept terms or approve Gmail access for them.
- **Keep the key out of the chat.** The client ID and secret go into the app's own page. Never ask for them, print
  them, or open the files they are saved in.
- **Never unsubscribe for them.** They choose the senders and confirm the list in the app.
- Run `npm run app` in the background, because it doesn't end by itself. Add `-- --no-open` if a browser can't open.
- Ask before you install Node.js or anything else on their computer.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| Port 4870 is used by another app | `npm run app -- --port 4871`. The address for Google changes too, so copy it from the setup page again. |
| Google says `redirect_uri_mismatch` | Copy the address from the setup page into your client's Authorized redirect URIs. Changes can take a few minutes. |
| Google didn't accept the client secret | Stop the app, run `npm run app -- setup`, and add the key again. |
| You're signed out every week | In Google Cloud, open Audience and set the project to "In production". |

## Where things are saved

Your Google key is in `.bulk-unsubscribe` in your home folder. Your results are in your browser. Nothing is sent
to us, because there is no server of ours.

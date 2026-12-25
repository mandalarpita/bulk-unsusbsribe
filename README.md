# Bulk Unsubscribe

See every subscription, leave the ones you don't read, and we keep none of your emails.

It runs on your own computer and talks straight to Gmail. There is no server of ours, no account to
make and no tracking.

1. **Connect** your Gmail.
2. **Pick** what to leave. Filter, sort, select many at once, or go one at a time.
3. **Done.** Confirm, and the app asks each sender to take you off their list.

## Start it

Using an AI assistant that can run commands? Point it at [SETUP.md](SETUP.md) and it can do most of this for you.

You need [Node.js](https://nodejs.org) 20.9 or newer.

1. Download this repository (Code, then Download ZIP) or clone it, and open a terminal in its folder.
2. Run `npm install`
3. Run `npm run app`. It opens in your browser.

The first time, the page walks you through making your own free Google key. Then choose the file you downloaded from
Google, and that's it. Two settings matter:

- **Authorized redirect URI:** `http://127.0.0.1:4870/api/google/callback`
- **Audience:** set the project to "In production". In "Testing", Google signs you out every 7 days.

You stay connected, with your results in place, until you press Disconnect or clear your cookies.

### How long does a scan take?

About 4 minutes for 1,000 emails. Gmail limits apps to about five emails a second. You can
see results while it runs, or stop it and start again from the same place. Then check the next 1,000, or all the rest.
You can work in other tabs, but keep this one open. If it closes, the scan carries on when you open the app again.

### Which emails does it check?

Your latest emails in the Promotions, Updates, Forums and Social tabs, not your main inbox. Gmail
doesn't share its own "Manage subscriptions" list with apps, so this one is built from the unsubscribe
details senders include. You can choose to add your main inbox and sent mail.

### What can I do with the stamps?

Every sender is a stamp, and the number on it is how many emails they sent. There are three ways to choose:

- **Stamps:** click one to postmark it, or select all. The three that send the most are printed largest.
- **Pile:** the same senders as a heap, sized by how much they send. Drag or throw them into Leave or Keep.
- **One at a time:** drag each envelope left to leave or right to keep, or press L, K and U to undo.

Sounds are off until you turn them on at the top. If your computer is set to reduce motion, nothing falls or flies.

### How does it choose suggestions?

Simple rules, no AI: at least 3 emails, 70% or more unread, and few signs of interest. It tries never to
suggest banks, health, government, receipts, security alerts, or anyone you've written to (if you let it
check sent mail). The rules are word lists, so look over the selection before you leave anything.

### What happens when I unsubscribe?

- **One click:** if the sender supports it, your computer sends the request. "Request sent" means they
  accepted it. Emails can keep coming for a few days.
- **Needs you:** some senders want you to use their website or send an email. The app gives you the link. Press
  **I've done it** afterwards, so it's followed like the rest.
- **Failed:** you can retry, or open the sender's own page.

Nothing is sent until you confirm the list.

### How do I know they stopped?

The Unsubscribed page follows every request, at each sender's own pace. Silence counts once it lasts twice their
usual gap between emails, or their longest recent gap if that's longer: about a day for someone who writes several
times a day, a month for someone who writes twice a month (at least 1 day, at most 60). Each card shows how often
they usually write, how long they've been quiet, and when you'll know.

A sender only counts as **Stopped** once you've checked your emails up to that moment. If they write again more than
5 days after you asked, they move to **Still emailing**. If the same company writes from an address you never asked,
its card says so. The app has no server, so nothing is checked while it's closed.

### Why do I need my own Google client ID?

Google treats Gmail access as sensitive and reviews any public app that shares one key between many
people. With your own key there's no review to wait for, and nobody else is involved.

When you connect, Google will say it hasn't verified the app. That's expected, because the app is
your own Google Cloud project. Check that the project name is the one you made, then continue.

## Privacy

- Its one Gmail permission, `gmail.metadata`, can't open the text of your emails. It also asks for your name and
  photo, to show which account is connected.
- Your Google connection is kept in an encrypted cookie that page scripts can't read.
- Your results (senders, subjects, dates and unsubscribe details) are saved in your browser. Disconnect deletes them.
- Sender logos come from each sender's own website, so those sites can see your internet address.
- No server of ours, analytics, AI or outside scripts.
- Next.js usage reporting is turned off.

The full policy is in the app, under Privacy.

## Remove it

1. If you want a copy first, press **Download my data** in the menu on your photo. Then press **Disconnect**
   there. This deletes your results and asks Google to remove the app's access. Clearing the site's data in your
   browser removes the last totals and settings.
2. Delete this folder, and `.bulk-unsubscribe` in your home folder, which holds your Google key.
3. If you like, delete the project you made in [Google Cloud](https://console.cloud.google.com/cloud-resource-manager).

You can check which apps have access at <https://myaccount.google.com/connections>.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| Port 4870 is in use | Close the other app, or use `npm run app -- --port 4871`. The setup page shows the new address to give Google. |
| Google says `redirect_uri_mismatch` | Add `http://127.0.0.1:4870/api/google/callback` to your client's Authorized redirect URIs. Changes can take a few minutes. |
| Google says access is blocked | Set the project to "In production" under Audience. |
| You're signed out every week | The same: the project is still in "Testing". |
| Google didn't accept the client secret | Stop the app, run `npm run app -- setup` and add the key again. |
| The Gmail API is turned off | Enable it in your Google Cloud project and wait a minute. |

## For developers

`npm run dev` starts it at <http://localhost:3000>. There the key is kept in `.env.local`, and the address for Google
is `http://localhost:3000/api/google/callback`. `npm run release` makes the npm package in `release/`, without
publishing it.

```
npm run lint
npm run typecheck
npm test
npm run build && npm run test:e2e
```

Colours are at the top of `src/app/globals.css`. The browser tests use your installed Chrome and a stand-in for Google, so they never touch a real
account.

## License

[MIT](LICENSE)

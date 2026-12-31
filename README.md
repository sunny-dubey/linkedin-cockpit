# Feed Cockpit

Your LinkedIn feed, your rules. Not made by or connected to LinkedIn. A Chrome extension and an Android app that hide the posts you don't want. It is the LinkedIn sibling of Social Cockpit. There is no server and no tracking.

## Find hiring posts

Type a role and press **Find hiring posts**. It opens LinkedIn's own search for posts, newest first, and your filters work on the results. This is where the freshest openings are: a feed has few posts from the past hour.

## Filters

They work on your home feed and in searches for posts.

| Filter | What it does |
|---|---|
| Hide ads and suggestions | Promoted posts and "Recommended for you" boxes. On from the start |
| Hide network activity | Posts you only see because someone liked, commented on or follows something |
| Show only hiring posts | Posts that offer a job, whoever wrote them: "we're hiring", "send your resume", the lines of a job ad, or an attached job. English only |
| Show only jobs that fit me | Compares your years of experience, places and skills with what a job post asks for. One job in the post that fits is enough. A post that leaves something out stays, marked "Not stated". English only, and not the words inside a picture |
| Recruiters | Everyone, hide or only: people whose headline says recruiter, talent acquisition, staffing, HR and similar |
| Date posted | From the past 30 minutes to the past week, or any number of minutes, hours or days. For the newest posts, use **Find hiring posts**, or set **Sort by** on your feed to **Recent** |
| Words in the post | Words to hide, or words that must be there |
| Reactions | At least 10, 50, 100 or 500 |
| More filters: headline | The same as words, for what people say they do |
| More filters: post types | Text only, images, videos, documents, links and articles, attached jobs, reposts |

A repost counts as from both the person who shared it and the person who wrote it. The same post with the same filters always gets the same answer.

Your own posts always show in your feed. So does a post whose details can't be read.

## Install

**Chrome:** unzip the `-chrome.zip` file, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the folder. Open LinkedIn, click the icon, then **Turn on filtering**.

**Android 8 or later:** open the `.apk` on the phone and allow the install. Sign in with your LinkedIn email and password, as the Google and passkey buttons don't work inside an app like this. The round button opens the filters.

## Know the limits

- LinkedIn's User Agreement forbids software that changes how its site looks or works. Use this at your own risk: LinkedIn could restrict an account.
- LinkedIn can change its page at any time and break this. `lib/linkedin-adapter.ts` is the place to fix it.
- It never likes, follows, posts or sends requests of its own. Hiding posts does make LinkedIn load more, so it pauses after 60 hidden posts until you press **Look for more**. A search sorted by Latest stops as soon as its posts are older than your date limit.
- Ads are recognised in several languages. "Reposted this" is only recognised in English.
- In the Android app and in narrow windows, LinkedIn ends the feed with a "Load more" button. This presses it for you as you get near, and asks for a refresh before the phone runs out of memory (about 55 posts with 2 GB, a few hundred with 8 GB). The app also hides the news and games boxes, which would sit below the feed.

## Privacy

Nothing leaves your device. See the [privacy policy](PRIVACY.md).

## How it works

LinkedIn sends its feed as 2 to 3 MB batches of screen layout, about five posts at a time, whenever the end of the list comes near. So instead of reading the network, a content script reads each post as it lands on the page and hides it before it is drawn. The Android app shows LinkedIn's full site in a WebView and runs the same script.

## Develop

```bash
npm install
npm run dev               # Chrome, reloading as you save
npm run check             # types, lint, unit tests
npm run test:e2e          # the extension, on a made-up feed
npm run store             # pictures for the Chrome Web Store, in store/pictures
npm run android:release   # the APK, in android/app/build/outputs/apk/release/
npm run android:check     # the debug app on a connected phone or emulator, on a made-up feed
```

The APK is signed with the key in `~/.android/linkedin-cockpit/` if there is one, and otherwise with this computer's debug key.

GitHub runs the checks on every pull request and on `main`. To release, raise the version in `package.json`, then push a tag such as `v0.2.1`: GitHub tests it, builds both files and publishes them. It needs the secrets `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PASSWORD`.

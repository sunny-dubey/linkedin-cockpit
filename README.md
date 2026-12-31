# Feed Cockpit

A short list of the job openings in your LinkedIn posts, and filters for the rest. Not made by or connected to LinkedIn. A Chrome extension and an Android app that list the openings in the posts you see, and hide the posts you don't want. It is the LinkedIn sibling of Social Cockpit. There is no server and no tracking.

## Find openings

Type a role and press **Find openings**. It opens LinkedIn's own search for posts with a LinkedIn job attached, newest first. Searching all posts brought mostly spam and people looking for work. Your filters work on the results, except **Only recruiters**, as these jobs are mostly shared by people who work there.

## Openings

The panel lists each opening in the posts that fit your filters: role, company, place, years of experience, pay, how to apply and who you could ask: the person who shared it, if their headline says they work there, and how many of your connections do. Posts that don't name the employer are counted, not listed. The same job shared twice is one row. You can see the words each detail came from, go to the post, and check openings off. When all are checked, the round is finished. More posts are only looked for when you press **Check more posts**.

The details are read by fixed rules, so the same post always gives the same row. What a post doesn't say clearly is left as "Not stated". English only, not the words inside a picture, and the rules can be wrong, so check the post before you apply. The list is gone when you close or refresh LinkedIn.

## Filters

They work on your home feed and in searches for posts.

| Filter | What it does |
|---|---|
| Hide ads and suggestions | Promoted posts and "Recommended for you" boxes. Off unless you turn it on, as LinkedIn's rules don't allow hiding ads |
| Hide network activity | Posts you only see because someone liked, commented on or follows something |
| Show only hiring posts | Posts that offer a job, whoever wrote them: "we're hiring", "send your resume", the lines of a job ad, or an attached job. English only |
| Show only jobs that fit me | Compares your years of experience, places and skills with what a job post asks for. One job in the post that fits is enough. A post that leaves something out stays, marked "Not stated". English only, and not the words inside a picture |
| Recruiters | Everyone, hide or only: people whose headline says recruiter, talent acquisition, staffing, HR and similar |
| Date posted | From the past 30 minutes to the past week, or any number of minutes, hours or days. For the newest posts, use **Find openings**, or set **Sort by** on your feed to **Recent** |
| Words in the post | Words to hide, or words that must be there |
| Reactions | At least 10, 50, 100 or 500 |
| More filters: headline | The same as words, for what people say they do |
| More filters: post types | Text only, images, videos, documents, links and articles, attached jobs, reposts |

A repost counts as from both the person who shared it and the person who wrote it. The same post with the same filters always gets the same answer.

Your own posts always show in your feed. So does a post whose details can't be read.

## Install

**Chrome:** unzip the `-chrome.zip` file, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the folder. Open LinkedIn, click the icon, then **Turn on Feed Cockpit**.

**Android 8 or later:** open the `.apk` on the phone and allow the install. Sign in with your LinkedIn email and password, as the Google and passkey buttons don't work inside an app like this. The round button opens the filters.

## Know the limits

- LinkedIn's User Agreement forbids software that copies from its site, hides ads, or changes how it looks or works. Use this at your own risk: LinkedIn could restrict an account.
- LinkedIn can change its page at any time and break this. `lib/linkedin-adapter.ts` is the place to fix it.
- It never likes, follows, posts or sends requests of its own. In a wide window, hiding posts makes LinkedIn load more, so it pauses after 25 hidden posts until you press **Check more posts**. A search sorted by Latest stops as soon as its posts are older than your date limit.
- Ads are recognised in several languages. "Reposted this" is only recognised in English.
- In the Android app and in narrow windows, LinkedIn ends the feed with a "Load more" button. It is only pressed when you press it, or **Check more posts**. You are asked for a refresh before the phone runs out of memory (about 55 posts with 2 GB, a few hundred with 8 GB). The app also hides the news and games boxes, which would sit below the feed.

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

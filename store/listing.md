# Chrome Web Store listing

Paste these into the developer dashboard. Pictures: `npm run store`. Package: `npm run zip`.

**Before you submit:** make the privacy policy public, and raise the version.

## Store listing

- **Name:** Feed Cockpit
- **Category:** Social Networking
- **Language:** English
- **Summary:** the `description` in `wxt.config.ts`

**Description**

> See the LinkedIn posts you came for.
>
> Filter your home feed and your searches for posts from a panel beside them:
>
> • Find the newest hiring posts for a role with one button
> • Hide ads and "Recommended for you" boxes
> • Show only posts that offer a job, whoever wrote them
> • Show only jobs that fit your years of experience, places and skills
> • Hide posts by recruiters, or show only those
> • Hide posts you see only because someone liked or commented on them
> • Keep only fresh posts, from the past 30 minutes to the past week, or any time you type
> • Look for words such as golang, or hide words such as webinar
> • Set a minimum number of reactions
> • Filter by headline or type of post
>
> Everything happens on your device. There is no account, tracking or server, and nothing is read until you turn filtering on.
>
> Good to know: finding job posts and recruiters works for English. LinkedIn can change its page at any time, which can stop a filter from working until an update. The panel tells you when that happens. LinkedIn's User Agreement restricts extensions that change its site, so use this at your own risk.
>
> This is an unofficial extension. It is not made by, affiliated with or endorsed by LinkedIn Corporation. LinkedIn is its trademark.

## Privacy

- **Single purpose:** Filters the posts in the user's LinkedIn home feed and post search.
- **storage:** Saves the user's filter settings, and that they agreed to filtering, on their device.
- **sidePanel:** Shows the filters beside the feed.
- **Host access, www.linkedin.com:** Reads the posts in the home feed and in post search results to decide which to show, and hides the others. It runs on no other site.
- **Remote code:** No. All code is in the package.
- **Data used:** Personally identifiable information (names and headlines of post authors) and website content (posts). Both are processed only on the device, and never collected, sent or saved.
- **Certify:** data is not sold, not used for anything but the single purpose, and not used for credit or lending. All three are true.
- **Privacy policy:** the public address of `PRIVACY.md`

## Notes for the reviewer

> A LinkedIn account is needed. Open linkedin.com/feed, click the extension's icon, then "Turn on filtering". Ads disappear at once. "Show only hiring posts" and the other filters change the feed without a reload. The panel shows how many posts are showing.

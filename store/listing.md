# Chrome Web Store listing

Paste these into the developer dashboard. Pictures: `npm run store`. Package: `npm run zip`.

**Before you submit:** make the privacy policy public, and raise the version.

## Store listing

- **Name:** Feed Cockpit
- **Category:** Social Networking
- **Language:** English
- **Summary:** the `description` in `wxt.config.ts`

**Description**

> A short list of job openings, instead of an endless feed.
>
> The panel beside LinkedIn lists the openings in the posts you see, and tells you when you have been through them all:
>
> • Role, company, place, experience, pay and how to apply, in one row
> • The words from the post behind each detail, and "Not stated" when it doesn't say
> • Who you could ask: whether the person who shared it works there, and how many of your connections do
> • The same job in one row, however often it is shared
> • More posts only when you ask for them
>
> It also filters your home feed and your searches for posts:
>
> • Find the newest posts with a real job attached with one button
> • Show only posts that offer a job, whoever wrote them
> • Show only jobs that fit your years of experience, places and skills
> • Hide posts by recruiters, or show only those
> • Hide posts you see only because someone liked or commented on them
> • Keep only fresh posts, from the past 30 minutes to the past week, or any time you type
> • Look for words such as golang, or hide words such as webinar
> • Set a minimum number of reactions
> • Filter by headline or type of post
>
> Everything happens on your device. There is no account, tracking or server, and nothing is read until you turn it on.
>
> Good to know: finding job posts, their details and recruiters works for English, by fixed rules that can be wrong, so check the post before you apply. LinkedIn can change its page at any time, which can stop a filter from working until an update. The panel tells you when that happens. LinkedIn's User Agreement doesn't allow extensions that copy from or change its site, so use this at your own risk.
>
> This is an unofficial extension. It is not made by, affiliated with or endorsed by LinkedIn Corporation. LinkedIn is its trademark.

## Privacy

- **Single purpose:** Helps the user find job openings in the posts of their LinkedIn home feed and post search, by filtering those posts and listing the openings in them.
- **storage:** Saves the user's filter settings, and that they agreed, on their device.
- **sidePanel:** Shows the openings and filters beside the feed.
- **Host access, www.linkedin.com:** Reads the posts in the home feed and in post search results to decide which to show, hides the others, and lists the job openings. It runs on no other site.
- **Remote code:** No. All code is in the package.
- **Data used:** Personally identifiable information (names and headlines of post authors, and email addresses in job posts) and website content (posts). Both are processed only on the device, and never collected, sent or saved.
- **Certify:** data is not sold, not used for anything but the single purpose, and not used for credit or lending. All three are true.
- **Privacy policy:** the public address of `PRIVACY.md`

## Notes for the reviewer

> A LinkedIn account is needed. Open linkedin.com/feed, click the extension's icon, then "Turn on Feed Cockpit". Type a role and press "Find openings": the openings in the results are listed in the panel. Under Filters, "Show only hiring posts" and the other filters change the feed without a reload. The panel shows how many posts are showing.

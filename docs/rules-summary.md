# Rules summary — Open Agentic Web Challenge

Condensed from the official rules page (https://cognizant-agenticweb.devpost.com/rules) and the event page (https://cognizant-agenticweb.devpost.com/), read on 27 December 2026. The official rules control if anything here disagrees with them.

## Who runs it

- **Sponsor and administrator:** Cognizant Technology Solutions Corporation, 300 Frank W. Burr Blvd., Teaneck, NJ 07666. Devpost administers the submission site.
- **Partners:** Cognizant AI Lab, Mozilla (Otari), NANDA (MIT Media Lab), AWS, UT Austin School of Computing, AI Commons.

## Dates

- **Submission period:** Wednesday, November 11, 2026, 8:00 pm Pacific — Monday, January 11, 2027, 8:00 am Pacific.
- **Deadline in UTC:** January 11, 2027, 16:00 UTC.
- **Deadline in Morocco (Africa/Casablanca, UTC+1 in January):** January 11, 2027, 17:00.
- **Judging:** January 11, 2027, 10:00 am Pacific — January 18, 2027, 5:00 pm Pacific.
- **Winners announced:** on or around January 19, 2027, 8:00 am Pacific.
- Draft submissions may be saved until the period ends; after that no changes to the submission, though the portfolio project can keep being updated.

## Eligibility

Open to: individuals at least the age of majority where they reside; teams of such individuals; organizations already formed at entry. One individual may join more than one team or organization, and may also enter alone. A team or organization must appoint one Representative to enter the submission.

Not open to: residents of, or organizations domiciled in, countries where US or local law forbids taking part or receiving a prize, explicitly including Brazil, Quebec, Russia, Crimea, Cuba, Iran and North Korea and any other country comprehensively sanctioned by the US Treasury's OFAC; organizations involved in running the event; employees, representatives and agents of the sponsor, partners and Devpost (except that employees of the sponsor and partners may enter for the employee prize only); judges, people reporting to a judge or on a judge's team; and anyone whose participation would create a conflict of interest in the sponsor's judgment.

Age of majority in Morocco is 18, and Morocco is not on the excluded list.

## Cost

No purchase or payment is necessary to enter or win, and a purchase does not improve the chances of winning. A Devpost account is free. Mozilla Otari accounts and credits are optional and provided to registrants.

## What to build

A working **open agentic website** built with standard open web technologies, conforming to the minimum viable specification published at https://github.com/cognizant-ai-labs/agentic-web as of the start of the submission period. It must be publicly accessible, run consistently in a current browser, and behave as the video and text description say.

Required parts:

- a publicly accessible conforming `.json` file describing an agent network and its capabilities;
- a `runtime` file that runs the agent network in the browser;
- an interface that lets users or agents interact with the agent network;
- an optional interface that lets users configure the LLMs and keys the agents use;
- an agent network that can interact with the website, optionally with other agentic websites, and/or be called by other agentic websites.

The spec's principles: agent networks are described in JSON rather than code, executed in the browser with no required server-side code; users choose the LLM provider and key so the site host does not pay for LLM calls; agent networks can reference other networks by URL and can call MCP and WebMCP tools.

There are **no separate tracks** in the rules. The event page suggests three shapes: agentify a website, build a tool that helps agents find or trust each other, or build a reusable component for the community. All submissions compete for the same prizes.

## Existing projects

A project must be newly created by the entrant, or, if it existed before the submission period, significantly updated after the start of the submission period, with the entrant explaining how it was significantly updated. Multiple submissions are allowed but each must be unique and substantially different.

## What to submit

1. Public URL of the site, containing the parts listed above.
2. Text description of the features and functionality.
3. A demonstration video: under two minutes (judges are not required to watch past two minutes), showing the project running in a browser, with the entrant explaining the project (not AI-generated), uploaded publicly to YouTube with the link on the submission form, and free of third-party trademarks or copyrighted music without permission.
4. One or more screenshots of the site.
5. If Mozilla Otari is used: the email on the Otari account, plus a sentence or two on a problem faced using Otari and how it could improve.
6. Optional but encouraged: links to extra tools or services built and shared with the community, which can count under Potential Impact.

## Ownership and other conditions

- The submission must be the entrant's original work, solely owned by the entrant (or team or organization), and must not violate anyone's IP rights. Open-source components may be used under their licences, with the entrant's own work building on them.
- Third-party SDKs, APIs and data must be used within their terms and licences.
- The project must be available free of charge and without restriction for testing and evaluation by the sponsor, administrator and judges until the judging period ends.
- All materials in English, or with an English translation.
- The project must not have been developed with financial or preferential support from the sponsor or administrator.
- Entrants agree the sponsor may use the entry for judging, and may promote the submission and use entrants' names and likenesses for the event and three years after.
- Winning is subject to verification of identity and role; winners complete an affidavit and tax forms (W-9 for US residents, W-8BEN for others). Prizes are paid within 60 days of the completed forms.

## Judging

- **Stage one:** pass/fail on whether the project is a conforming open agentic website.
- **Stage two:** four equally weighted criteria — Technological Implementation, Design, Potential Impact, Quality of the Idea.
- Ties break by the criteria in that order, then by judge vote.

## Prizes

| Place | Cash | Otari credit | Extras | Winners |
| --- | --- | --- | --- | --- |
| First | $5,000 | $1,500 | Swag, social promotion | 1 |
| Second | $3,000 | $750 | Swag, social promotion | 1 |
| Third | $2,000 | $500 | Swag, social promotion | 1 |
| Employee | — | $250 | Swag, social promotion | 1 (employee entrants only) |

A submission can win at most one prize. Prizes are non-transferable; the sponsor may substitute one of equal or greater value.

## Not stated on the page or in the rules

- **No maximum team size** is given anywhere, only that teams of eligible individuals are allowed and must name a Representative.
- **No named tracks or categories**, so no separate prize pools beyond the three places and the employee prize.
- **No licence requirement** on the project: the page says everything built is open source, but the rules never require a specific licence or a public code repository. What they require is the public site URL, free access for judging.
- **No required tech stack beyond** standard open web technologies and the published spec.
- **No entry fee and no paid tier** mentioned at any point.

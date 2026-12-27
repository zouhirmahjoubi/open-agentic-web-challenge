# Open Agentic Web Challenge (Cognizant) — working repo

Planning repo for Zouhir Mahjoubi's entry to the **Open Agentic Web Challenge**, created 27 December 2026. No product code yet: the idea is still open (see [Plan](#plan-skeleton)).

## What the event is

A free, online, open-source hackathon run by **Cognizant** (sponsor and administrator: Cognizant Technology Solutions Corporation, Teaneck, NJ), with technology contributions from the Cognizant AI Lab, MIT Media Lab's NANDA program, Mozilla (Otari), AWS, UT Austin School of Computing and AI Commons.

The brief: build the open-source building blocks of an "agentic web" — agents that run in the browser on web technology that already exists, so agents can discover and connect with each other and work across platforms. Three shapes are suggested: agentify a website, build a tool that helps agents find or trust each other, or ship a reusable component the whole community can use. There are no named tracks; everyone competes for the same three prizes.

Event page: https://cognizant-agenticweb.devpost.com/ — spec and starter material: https://github.com/cognizant-ai-labs/agentic-web

## Deadline

| | |
| --- | --- |
| Official deadline | **Monday, January 11, 2027, 8:00 am Pacific Time (PST, UTC-8)** |
| Same moment, UTC | 16:00 UTC |
| **Same moment, Morocco (Africa/Casablanca)** | **16:00, Monday, January 11, 2027** |

Morocco has been on GMT (UTC+0) since 20 September 2026, when Decree 2.26.530 repealed the 2018 UTC+1 rule and abolished the Ramadan switch, so the deadline falls at 16:00 local time.

Other dates: submission period opened November 11, 2026 at 8:00 pm Pacific; judging runs January 11, 2027 10:00 am Pacific to January 18, 2027 5:00 pm Pacific; winners announced on or around January 19, 2027.

## Rules that constrain the build

Full summary in [docs/rules-summary.md](docs/rules-summary.md). The parts that shape the code:

- **Must conform to the spec.** A working open agentic website, built with standard open web technologies, conforming to the minimum viable specification published at https://github.com/cognizant-ai-labs/agentic-web as of the start of the submission period (November 11, 2026).
- **Must be publicly accessible** and run consistently in a current web browser, working as the video and text description say it does.
- **Required parts of the site:**
  - a publicly accessible conforming `.json` file that describes the agent network and its capabilities;
  - a `runtime` file that runs the agent network in the browser;
  - an interface for users or agents to interact with the network;
  - an optional interface for users to configure the LLM and keys the agents use;
  - the network should be able to interact with the website, optionally with other agentic websites, and/or be called by other agentic websites.
- **Agent networks are JSON config executed in the browser.** No server-side code is required, and the site host does not pay for LLM calls: each user brings their own provider and key.
- **New or significantly updated.** A project that existed before the submission period is allowed only if it was significantly updated after November 11, 2026, and the entrant explains what changed.
- **Original work, solely owned by the entrant**, with no third-party IP violations; any third-party SDK, API or data used must be authorized by its terms.
- **Free for judging.** The project must stay available free of charge and without restriction for testing by the sponsor and judges until the judging period ends.
- **English** submission materials, or an English translation of them.
- **Not built with sponsor support.** No financial or preferential support from Cognizant or Devpost.

Judging is two stages: a pass/fail conformance check against the spec, then scoring on Technological Implementation, Design, Potential Impact and Quality of the Idea, equally weighted.

## What must be submitted

1. The public URL of the site, with the `.json`, the runtime, the interface and the optional LLM configuration interface.
2. A text description of the features and functionality.
3. A video under two minutes, uploaded publicly to YouTube, showing the project running in a browser and **explaining it in your own voice** (not AI-generated), with the link on the submission form.
4. One or more screenshots of the site.
5. Optional but encouraged: your Otari account email plus a sentence on a problem you hit using Otari (only if you use it), and links to any extra tools you build and share with the community.

## Prizes

- **First:** $5,000 cash + $1,500 Mozilla Otari credit + swag + social promotion.
- **Second:** $3,000 cash + $750 Otari credit + swag + social promotion.
- **Third:** $2,000 cash + $500 Otari credit + swag + social promotion.
- **Employee prize:** $250 Otari credit + swag (employees of the sponsor and partners only).

One prize per submission; taxes and fees on a prize are the winner's.

## Eligibility and cost

Free: the rules state no purchase or payment is necessary, and a Devpost account is free. Open to individuals who are at least the age of majority where they live, to teams of such individuals, and to organizations. Excluded are residents of Brazil, Quebec, Russia, Crimea, Cuba, Iran, North Korea and other comprehensively sanctioned countries, plus anyone involved in running the event. Morocco is not on the excluded list, and the age of majority there is 18.

## Plan skeleton

1. **Idea — placeholder.** Pick one concrete site or problem to agentify (or one tool worth sharing). To be decided; nothing is chosen here.
2. **Read the spec.** `docs/worldwide_agentic_web_mvp_spec.md` and `docs/quickstart.md` in the cognizant-ai-labs/agentic-web repo, plus the agentified pizza example.
3. **Design the agent network** as a JSON config: which operations of the site become agent tools, what each one reads or writes, and which other agentic sites it may call.
4. **Build the site**: static HTML/CSS/JS, the runtime copied unchanged from the spec repo, the site actions registered, the network JSON wired in.
5. **Add the LLM configuration UI** so a visitor can paste their own provider and key, kept in the browser.
6. **Deploy** on public HTTPS hosting.
7. **Verify conformance**: the `.json` is reachable and valid, the runtime runs in a clean browser profile, and another agentic site can call in (or ours can call out).
8. **Record the video** under two minutes, in your own voice, with the browser on screen; upload it public to YouTube.
9. **Screenshots, text description, submit** on Devpost before 16:00 Morocco time on January 11, 2027.
10. **Optional:** an Otari account and one honest sentence of feedback.

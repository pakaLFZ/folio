# Vocabulary bank

The user's words and phrasing on slides, learned from the user's own edits and corrections. Before writing any slide text (title, subtitle, label, caption, note, abstract, legend), read this file; after the user edits a slide's text, compare it with what was written and add what changed here, with the date and the slide (user 2026-10-09: "learn my language, log them into local vocabulary bank").

## Words to use, and their replacements

| Use | Never | Since |
|---|---|---|
| rotation, rotate (a formate's motion) | turn, turning, sense, flip | 2026-10-03 |
| opposite (rotation, direction) | flipped, mirrored | 2026-10-03 |
| formate 1, formate 2; "two formates" | site ids (C44, C46) | 2026-10-03 |
| one step, two steps (a route) | concerted, stepwise | 2026-10-08 |
| out of the page, into the page, in the page | towards / away from the viewer | 2026-10-05 |
| Normalized path = 0.15 (a place on a band) | s/s_end, image number | 2026-10-05 |
| LC: large cavity; SC: small cavity | A1, B3 (cavity ids) on a slide | 2026-10-03 |
| SC at start, LC at end (a guest's cavity) | grows, stays, shrinks | 2026-10-08 |
| type I, type II (two equivalent cavities) | first, second cavity | 2026-10-08 |
| with CO₂; with travelling CO₂ (moving guest) | held | 2026-10-08 |
| cavity swap; cavity swapping barrier | (no other name) | 2026-10-09, slide 347 |
| 1 CO₂ (a count of one) | one CO₂, single CO₂, lone | 2026-10-12, user: "try to consistently use 1 co2" |
| Eb change with CO₂ concentration (Section 2, claim 1) | any other name for it | 2026-10-09 |
| Eb change with closest CO₂ (Section 2, claim 2) | any other name for it | 2026-10-09 |
| energy barrier, Eb (highest CI-NEB image above image 0) | window peak, rotation peak | 2026-10-09, user: "i did not say window peak, u invented it. use energy barrier" |
| higher-energy route, lower-energy route | rigid path, lower path, rigid rotation, flexible rotation | 2026-10-10, user: "I prefer higher-energy route / lower-energy route" |
| Two formates facing each other; Two formates on a diagonal; Two formates sharing one SC | partner, facing / diagonal / pocket-sharing partner | 2026-10-10 |
| the SC the H passes through | pocket | 2026-10-10, user: "consider change pocket to cavity" |

## Phrasing

- Passive voice on every slide: "The formates are rotated ...", "Here it is asked how ..." (2026-10-08, slide 335; 2026-10-09, slide 347).
- A new term is defined in brackets right after what it names: "a large cavity can become a small one (cavity swap)" (2026-10-09, 347).
- Numbers that support a sentence go in brackets at its end: "grows ... with the number of swapped unit cells (0.9 eV per unit cell in one step)" (2026-10-09, 347).
- Two routes or cases side by side: each its own line, opened with "For", no blank line between them (2026-10-09, 347).
- What was tried, then the outcome: "... were attempted, yet only a full layer that spans the cell stays" (2026-10-09, 347).
- The closing sentence of an argument opens with "Thus," (2026-10-09, 347).
- A pointer to a picture element goes in brackets: "(black box)" (2026-10-08, 335).
- A range of counts in running text may be digits: "1 to 8 local unit cells"; a count that names things in a title or label stays a word ("Two formates") (2026-10-03, 2026-10-09).
- Key phrases the user gives are used verbatim, never replaced by a coined keyword (2026-10-09).
- A conclusion states an energy difference and its cause, never a judgement of use: no "is enough", "can be ignored", "negligible", "free"; where the cause is not found, write "the source is not determined" (2026-10-09).
- No undefined term ("end state", "BEP"): define it in the caption where it is used, or do not use it (2026-10-09).
- CO₂ counts are written with digits ("1 CO₂", "2 CO₂") (2026-10-12).
- Titles/subtitles are never composed or rewritten by code (2026-10-12: "i do not allow u to edit titles programmatically").
- A subtitle states the total CO₂ count; values go in a table; a paragraph only explains a concept or a cause, in words (2026-10-09, 2026-10-12).
- No invented quantity or concept on a slide; a new quantity is first proposed to the user in one sentence (2026-10-09).

## Abstract structure

Every abstract has four paragraphs, one blank line between them (user 2026-10-09):

1. Context and question. "<System> has <fact>. When <what changes>, <what can happen> (<term>). Here it is asked <the question>."
2. Main result, case by case, one line per case: "For <case 1>, <what happens> and the barrier is <E> eV." / "For <case 2>, ..."
3. Second result. "<Claim>. In <setting>, <what was tried> were attempted, yet only <what held>."
4. Trend and meaning. "The <quantity> grows <relation> with <variable> (<number per unit>). Thus, <what it means>."

Worked example, slide 347 (the user's text):

> ALF has two large cavities and six small ones in each unit cell. When the formates rotate, a large cavity can become a small one (cavity swap). Here it is asked how the swap happens and how much energy it costs.
>
> For one step, every formate rotates at once and the barrier is 0.913 eV.
> For two steps, one layer of octahedra is moved at a time, through an intermediate only 0.04 eV above the start, and the barrier drops to about half, 0.47 eV.
>
> A local swap is not stable. In a 3x3x3 cell, creating 1 to 8 local unit cells of swapped cavities were attempted, yet only a full layer that spans the cell stays.
>
> The cavity swapping barrier grows in proportion to the number of swapped unit cells (0.9 eV per unit cell in one step). Thus, the swap is expected to go one layer at a time, never as a small local region.

## Content

- A page holding one item that does not fill the page (a code card, a single table) centres it, with its label, vertically between the subtitle and the slide bottom (2026-10-13, user: "this kind of thing always center vertically").
- Every page that pictures a structure carries the element legend (the colour of each element, and of net 1 / net 2 where drawn), placed under the pictures it describes (2026-10-13, user: "always add element legend to all page").
- An abstract states the question, the results and what they mean; checks such as "VASP gives the same picture" stay on their own pages (2026-10-09, 347).
- A figure on a summary page carries a panel title like every other plot ("(a) Barrier against ..."); the text does not point at it with "(right)" (2026-10-09).

## Links

- A slide's text links to another slide or to a URL. A slide link names the slide by id, never by position: `[Results](#s004)` jumps to slide `s004`; `[full paper](https://doi.org/...)` opens a URL. A contents slide lists its sections as links, one per line: `[Two formates](#s003)` · `[Conclusion](#s006)`. The link text may carry the same markup as any text, e.g. `[1 CO_{2}](#s004)`.
- A whole slot (a figure, shape or text box) links with `folio link <deck>/<slide> <slot> --to s004`, cleared with `--clear`; inline links are written with `patch` like any text. A link to a slide that no longer exists is drawn inert and `folio check` reports it (FOLIO-LNK-001) naming the slot and the missing id.

## Status (log of the user's edits)

- 2026-10-09, week-7_co2-movement.pptx: the user retitled a section "UNIT CELL SIZE" (proposed "CELL SIZE SENSITIVITY") and set the deck title in capitals.
- 2026-10-09, slide 735: the user cut ", with no extra hump on the way" (no remark about a curve's shape the plot already shows).
- 2026-10-09, slide 737: "Bands started at 30°, 45° and 60° all relaxed back" became "If bands are allowed to relax at 30°, 45° and 60°, they will all relaxed back" (condition first, then outcome).
- 2026-10-09, slide 739: cases side by side as "For SC to LC, ..." / "For SC to SC, ..." / "Thus, ...".

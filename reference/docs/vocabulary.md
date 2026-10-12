# Vocabulary bank

The user's words and phrasing on slides, learned from the user's own edits and corrections. Before writing any slide
text (title, subtitle, label, caption, note, abstract, legend), read this file; after the user edits a slide's text,
compare it with what was written and add what changed here, with the date and the slide (user 2026-10-09: "learn my
language, log them into local vocabulary bank"). The writing voice in full is `deliverables/spec/deck/voice/Bill Wu - PhD.md`. Rules
that are also tool-enforced stay in `deliverables/CLAUDE.md` Terminology; this file is the one place to look.

## Demand

- "learn my language, log them into local vocabulary bank (do we have such thing? if we dont, create one)" *(user,
  2026-10-09, after rewriting the abstract of slide 347)*. There was none: terms lived in CLAUDE.md and memory, phrasing
  nowhere.

## Behaviour

### Words to use, and their replacements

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
| 1 CO₂ (a count of one) | one CO₂, single CO₂, lone | 2026-10-12, user: "try to consistently use 1 co2"; supersedes the earlier single-CO₂ count wording |
| Eb change with CO₂ concentration (Section 2, claim 1) | any other name for it | 2026-10-09, user: "用我给的 key phrase 原文" |
| Eb change with closest CO₂ (Section 2, claim 2: CO₂ distance's influence on Eb) | any other name for it | 2026-10-09 |
| energy barrier, Eb (highest CI-NEB image above image 0) | window peak, rotation peak (Claude's inventions) | 2026-10-09, user: "i did not say window peak, u invented it. use energy barrier" |
| higher-energy route, lower-energy route (the two converged bands of one formate's full rotation: F6, 0.512 eV empty; F30, 0.396 eV empty) | rigid path, lower path, rigid rotation, flexible rotation (week-6 287/289) | 2026-10-10, user: "I prefer higher-energy route / lower-energy route" |
| Two formates facing each other; Two formates on a diagonal; Two formates sharing one SC (a pair described, no noun for the second formate) | partner, facing / diagonal / pocket-sharing partner | 2026-10-10, user: "不用名词，直接描述两个 formate" |
| the SC the H passes through (the one SC a formate's H sweeps through in a full rotation; face a: B1) | pocket | 2026-10-10, user: "consider change pocket to cavity"; SC because the deck already names cavities SC/LC |

### Phrasing

- Passive voice on every slide: "The formates are rotated ...", "Here it is asked how ..." *(2026-10-08, slide 335;
  2026-10-09, slide 347)*.
- A new term is defined in brackets right after what it names: "a large cavity can become a small one (cavity swap)"
  (not "and this is called the cavity swap") *(2026-10-09, 347)*.
- Numbers that support a sentence go in brackets at its end: "grows ... with the number of swapped unit cells (0.9 eV per
  unit cell in one step)" *(2026-10-09, 347)*.
- Two routes or cases set side by side: each its own line, opened with "For": "For one step, every formate rotates at
  once and the barrier is 0.913 eV." / "For two steps, ..." on the next line, no blank line between them *(2026-10-09, 347)*.
- What was tried, then the outcome: "... were attempted, yet only a full layer that spans the cell stays" *(2026-10-09, 347)*.
- The closing sentence of an argument opens with "Thus," *(2026-10-09, 347)*.
- A pointer to a picture element goes in brackets: "(black box)" *(2026-10-08, 335)*.
- A range of counts in running text may be digits: "1 to 8 local unit cells" *(2026-10-09, 347)*; a count that names
  things in a title or label stays a word ("Two formates") *(2026-10-03)*.

- Key phrases the user gives are used verbatim, never replaced by a coined keyword, in titles, subtitles, panel titles,
  notes and Pi briefs *(2026-10-09: "用我给的 key phrase 原文，不要自己另造关键词")*.
- A conclusion states an energy difference and its cause, never a judgement of use: no "one barrier stands for each hop",
  "is enough", "can be ignored", "negligible", "free", "far dearer"; where the cause is not found, write "the source is not
  determined" *(2026-10-09: "结论只陈述能量差和原因，不写为用途下的结论")*.
- No undefined term ("end state", "BEP"): define it in the caption where it is used, or do not use it *(2026-10-09)*.
- CO₂ counts are consistently written with digits ("1 CO₂", "2 CO₂"), including other or travelling CO₂
  *(user 2026-10-12: "try to consistently use 1 co2")*. The formula remains CO₂.
- Titles/subtitles are never composed or rewritten by code. Pi writes a complete natural subtitle from the supplied
  facts, avoiding repeated counts or a mechanically appended suffix; its reviewed reply is placed unchanged. All
  title/subtitle edits made this session are reviewed *(user 2026-10-12: "i do not allow u to edit titles programmatically";
  "make sure u address all the titles u have changed"; "u can ask pi to do it for u")*.
- A subtitle states the total CO₂ count, including any moving CO₂. Digits are allowed for CO₂ counts only;
  a page covering several systems states their totals. Other numbers remain excluded, and "energy barrier", never
  "Eb", is used *(user 2026-10-12: "we always declare how many co2 in total in the system, including the moving co2 if
  there is any"; amends the 2026-10-09 no-number rule)*. Values go in a table; a paragraph
  only explains a concept or a cause, in words *(2026-10-09: "paragraph is for explaining concepts only")*.
- No invented quantity or concept on a slide: only Eb (highest CI-NEB image above image 0), energy differences and
  geometry. "rotation peak" (a 10° threshold of our own) and "end-state shift" (BEP) were invented, never asked for, and
  were removed; a new quantity is first proposed to the user in one sentence *(2026-10-09: "不要再自己发明新的分析量或新概念")*.

### Abstract structure

Every abstract has the same four paragraphs, one blank line between them, built on the sentence frames below (user
2026-10-09: "I expect abstract to have similar structure in words, thus design such structure and store in voca bank";
the frames are read off the user's own rewrite of slide 347). Fill the <slots>; keep the frame words.

1. **Context and question.** "<System> has <the fact the question rests on>. When <what changes>, <what can happen>
   (<term>). Here it is asked <the question>."
2. **Main result, case by case.** One line per case, no blank line between them:
   "For <case 1>, <what happens> and the barrier is <E> eV."
   "For <case 2>, <what happens>, <the detail that explains it>, and the barrier <compared with case 1>, <E> eV."
3. **Second result.** "<The finding as one short claim>. In <setting>, <what was tried> were attempted, yet only
   <what held>."
4. **Trend and meaning.** "The <quantity> grows <relation> with <variable> (<number per unit>). Thus, <what it means for
   the system>."

How an abstract is written (user 2026-10-09: "long length text u ask pi to give u content as ur writing is shit";
"u just make sure its accurate but dont change the text"; "dont ask it to read or edit file"; "next time u also attach
the example text (that markdown), for deepseek to learn my style of language"; "write this rule of how to write abstract
to local context now"):

1. Claude gathers the facts: every number from the deck's own pages (legends, plot.json, the figure spec), as the pages
   quote them. For a rewrite, the current abstract on the page is the fact source.
2. Claude writes one brief file per text (each abstract, each note, each subtitle its own request; user 2026-10-09:
   "each text should have a separate request"): the task, the hard rules (passive voice, the four paragraphs and their
   frames, "For" lines, "Thus,", brackets for terms and numbers, no validation, no figure pointer, the words of the
   tables above, about 150 to 190 words, a subtitle of at most 65 characters, a caption of one line), and the facts or the current
   text. `.script/pi_brief.py` writes these briefs from one TOML list, with the rules and limits built in. The text of
   this file from "Words to use" to "Status" and the full voice sample `spec/deck/voice/Bill Wu - PhD.md` are attached
   to every request by the pipeline, so the brief does not carry them.
   Add a `# Must include` section (one item per line: the facts and numbers the text exists to say); the worker
   checks the reply against it and against the brief's numbers and redrafts once. Put `length: short` on its own line
   for a subtitle or title.
3. `.script/pi_batch.py BRIEF.md ...` sends every brief at once from Fornax (no tools, no session; the replies come back
   to `.script/out/pi/<run>/out/`). Pi never reads or writes a file. Fallback: local
   `piw.cmd -a -nc -nt --no-session --thinking low -p "@<brief>"` with the vocabulary and voice pasted in.
4. Claude checks the reply against the facts: every number, comparison and claim, and the words of the tables above.
   It does not change Pi's wording. An error, or a text that does not fit its box (`slide_build.py --only text check`
   reports "text N pt tall in a M pt box"), goes back to Pi in a new brief that quotes Pi's text and says what to fix
   (for a fit: about how many words to lose).
5. Claude places the text unchanged in the spec's `note` and `"Subtitle 4"`, with a comment line saying it was drafted
   by Pi and checked, and runs `slide_build.py <spec> --only text check`.

Layout: the abstract text is justified (user 2026-10-09: "in abstract use justify alignement"); a note box the
layout creates is justified, and a rebuild keeps the alignment the box has.

Rules: numbers as the deck's pages quote them (the highest CI-NEB image above image 0); no validation sentence (VASP
checks stay on their pages); no "(right)" pointer, the figure has its own panel title; passive voice; terms from the
tables above. A deck with only one case or no trend keeps the four paragraphs and states what the one case or the
missing trend shows.

Worked example, slide 347 (week-7_cavity-swaping.pptx), the user's text:

> ALF has two large cavities and six small ones in each unit cell. When the formates rotate, a large cavity can become a
> small one (cavity swap). Here it is asked how the swap happens and how much energy it costs.
>
> For one step, every formate rotates at once and the barrier is 0.913 eV.
> For two steps, one layer of octahedra is moved at a time, through an intermediate only 0.04 eV above the start, and
> the barrier drops to about half, 0.47 eV.
>
> A local swap is not stable. In a 3x3x3 cell, creating 1 to 8 local unit cells of swapped cavities were attempted, yet
> only a full layer that spans the cell stays.
>
> The cavity swapping barrier grows in proportion to the number of swapped unit cells (0.9 eV per unit cell in one
> step). Thus, the swap is expected to go one layer at a time, never as a small local region.

### Canterbury collaboration deck (M'FSIX-bpmh-Cu, exp55)

Words the user fixed on 2026-10-10 for `week-7-collaboration/canterbury-collaboration-2.pptx`:

| Use | Never | User's words |
|---|---|---|
| centred, offset (the two phases) | centered | "deck 里统一用 centred" |
| net 1, net 2 (the two interpenetrated nets) | subnet, second net | "net 1 / net 2" |
| pillar (M' = Zr, Ti, Ge) | | "pillar" |
| activated (guest-free after activation) | | "activated is fine" |
| (200) peak at 5.9° | fingerprint peak or any coined name | "(200) peak at 5.9°" |
| net 2 distance from the window centre (Å) in axes and tables; off-centre distance (Å) in text, defined once in a caption | | "use both of them I agree" |
| ISIF = 3 relaxation (atoms and cell free), always with its dispersion tag: "ISIF = 3 relaxation, IVDW = 11 (D3)", "IVDW = 0 (without D3)" | free relaxation, full relaxation; "D3" or "no D3" without the tag | "use INCAR tag + relaxation"; "when we say with or without D3, we always mention IVDW"; "no D3 写 IVDW = 0" |
| shift (net 2 moved as a whole, no relaxation) | rigid shift | "we say shift directly" |
| drift (net 2 moving by itself), always said to happen during relaxation: "drifts during the ISIF = 3 relaxation" | drift without saying when | "use drift ... at least mention explicitly this happened during relaxation" |
| $\Delta E = E_\mathrm{centred}/Z - E_\mathrm{offset}/Z$ (eV fu$^{-1}$), written in full LaTeX, Z = 4 formula units per cell | "energy above offset" without the formula | "u need proper full latex" |

EDIFFG: the vanda runs use -0.03 eV/Å because at -0.01 the largest force oscillated instead of falling (user: "explain
that we use 0.03 because its oscillating"); the measured range is stated on the methods page.

### Content

- An abstract states the question, the results and what they mean; checks such as "VASP gives the same picture" stay on
  their own pages, not in the abstract *(2026-10-09, 347: the user deleted that sentence)*.
- A figure on a summary page carries a panel title like every other plot ("(a) Barrier against ...") *(2026-10-09:
  "plot title like all the other plots are required for the summary page")*; the text does not point at it with "(right)".

## Status

- Since 2026-10-09 the abstract on 347 is Pi's rephrasing of the user's text (user: "replace their abstract as
  well"); the worked example above keeps the user's own words, as the style sample.
- Two slips in the user's 347 text were corrected at the user's word (2026-10-09, "改"): "where attempted" -> "were
  attempted", "grows in proportional with" -> "grows in proportion to". A slip in the user's own edit is asked about,
  never changed silently.
- A "*" on a value (legend or trend point) marks only a band whose CI-NEB did not converge; a converged CI-NEB gets
  no star, whatever its plain NEB did (user 2026-10-09: "只要CI NEB收敛了就不需要*"). So an abstract figure with only
  converged CI-NEB bands carries no star and needs no footnote.

- 2026-10-09, week-7_co2-movement.pptx: the user retitled the cell-length section "UNIT CELL SIZE" (Pi had proposed "CELL SIZE SENSITIVITY") and set the deck title in capitals, "CO₂ MOVEMENT IN ALF".
- 2026-10-09, week-7_co2-movement-2.pptx slide 735: the user cut ", with no extra hump on the way" from the rotation
  note (no remark about the shape of a curve the plot already shows). Slide 737: the user rewrote "Bands started at 30°,
  45° and 60° all relaxed back" as "If bands are allowed to relax at 30°, 45° and 60°, they will all relaxed back" (the
  condition first, then the outcome).
- 2026-10-09, week-7_co2-movement-2.pptx slide 739: the user split the order note into bullets, "For SC to SC ..." and
  "For SC to LC" with one sub-bullet per order, then the closing sentence: cases side by side, one line each, opened with
  "For". The rewrite keeps that shape as three lines ("For SC to LC, ..." / "For SC to SC, ..." / "Thus, ...").

## Where it lives

This file; `deliverables/CLAUDE.md` Terminology (the enforced subset); `deliverables/spec/deck/voice/Bill Wu - PhD.md` (the voice);
memory `terminology-rotation-formate-direction`, `passive-voice-slide-text`, `user-writing-voice`.

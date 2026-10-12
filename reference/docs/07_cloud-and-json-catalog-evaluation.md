# Can the deck pipeline move to Linux, and should it adopt a json-render catalog?

## Summary

**Moving to Linux would not remove most of the friction, because most of it is not caused by Windows.** In the ppt sessions of 25 September to 9 October 2026, the costliest problems were standards copied into many files, layouts found by trial, and repeated redesigns of marks and arrows. None of these depend on the operating system. Windows-specific trouble covers shell quoting, encoding, COM errors and the need for an open deck, and it accounts for roughly 10 to 20 per cent of the friction. If the platform were the cause, the Fornax half of the pipeline would be the calm half. It is not: the standards churn happens in the specs and generators, wherever they run.

**Most of the pipeline already runs on Linux, so a port would only change the last quarter of the build.** Drawing figures on Fornax takes 65 per cent of a build's wall-clock time, and pulling them back takes 14 per cent. These figures are the mean over 178 timed builds, at 32 s per build. Everything that touches PowerPoint takes about 25 per cent: placing pictures, writing text, the checks and lint. The spec, grid, records and text-rule code is plain Python and would port unchanged.

**json-render is the right idea in the wrong library.** It has no PowerPoint output. Its renderers are React and web, PDF, image, video and email. Its useful idea is the catalog. A spec names a component type and gives it props. A schema checks those props. The renderer alone owns how that type looks. Our specs do the opposite: each one stores fully expanded plotting-flag strings. For example, `--no-fog` appears in 58 spec files and `--cell-box-pt` in 57, so changing one standard means regenerating dozens of specs. Adopting the catalog pattern in our own Python would remove the largest cost. Adopting the library would remove nothing.

**The recommended order is catalog first, then a second deck backend, and the live PowerPoint stays.** On 2 October the user said "因为我想要的是你在改ppt的时候我能看到" (I want to see the deck while it is being edited). A Linux-only build cannot give that. A file-writing backend beside the COM backend gives headless builds and keeps the live view.

## What the evidence says about the current approach

**The pipeline is spec-driven already. Its weakness is where each standard lives, not the format the specs are written in.** Each slide has a TOML spec. It holds the Fornax plotting commands, the slide text, a grid layout and a slide id. Week 7 has 77 specs, about 4,300 lines in total. A spec reaches the deck by one of three routes:

| Route | Instances |
|---|---|
| Plan-03 kind, expanded from a short instance at build time | 17 |
| Python generator writing TOML text (`co2_specs.py` and others) | 31 |
| Copied by hand with `slide_new.py --like`, then edited | about 47 |

Only the kind route keeps standards out of the spec. The other two bake them in.

**Standards are still copied, even after the week-7 fix that was meant to stop it.** The retrospective's fix A1 says "no flag string is copied", but the copies remain:

| Copy | Where it still appears |
|---|---|
| `co2_specs.py` keeps its own `LOOK` string | patches `--cell-box-pt` by string replacement in three places |
| `story2_part1_specs.py` | copies the formate border and arrow flags literally |
| Template TOMLs | still carry `--cavity-size-classes`, `--no-fog` and the 433.3 pt profile width |

The CO2 marking rule changed three times on 8 October. Each change had to be re-taught in about nine files.

> 中文定义：catalog（组件目录）是一份登记表，列出每一种页面或组件的名字、参数的格式和含义；规格文件只写"用哪一种、填什么参数"，具体怎么画由目录里对应的渲染代码决定。

**The user messages rank the problems the same way.** The user sent 437 messages in these sessions. Counted by topic:

| Topic | Messages |
|---|---|
| Templates, standards or rules | 65 |
| Terminology | 46 |
| Layout and sizes | 57 |
| Colours, borders and arrows | 56 |
| Text voice and Pi drafting | 32 |

Sessions also sent each other 163 messages, mostly to keep shared files in step. Tool errors were few: 148 in all, of which 103 came from the shell and 28 from pptlive. The real cost was rounds of rework, not crashes.

## Can it run on Linux?

**Every deck operation except two has a Linux equivalent.** python-pptx (MIT; last release 1.0.2, August 2024) can open the NUS template and add a slide from a layout. It can place a picture at an exact box, name shapes, find slides by id, write formatted runs and save the file.[^pptx] Slide duplication and cross-deck import have no public API in python-pptx; they need XML-level cloning of the slide and its relationships. pptx-automizer (MIT; release 0.9.2, August 2026) does template-slide cloning by shape name, but in Node.[^automizer]

**Text fit is the hard part, because the checks currently ask PowerPoint how it laid the text out.** `check.py` counts lines with `TextRange.Lines` and compares `BoundWidth` and `BoundHeight` with the box. Without PowerPoint the options differ by box type:

| Box type | Check without PowerPoint |
|---|---|
| Single-line titles, subtitles, captions | Measure the text with PIL against Liberation Sans. It has the same advance widths as Arial, and the existing 0.5 pt slack covers kerning. |
| Justified note boxes and the abstract | Lay the text out in LibreOffice headless. Its line breaks are known to differ from PowerPoint's,[^lo] so treat it as a conservative proxy with a margin, not as proof. |

python-pptx's own `fit_text()` uses the same PIL measurement.[^fit]

> 中文定义：headless（无界面运行）指程序在没有显示器和图形窗口的服务器上运行，例如在 Linux 集群上直接生成 .pptx 文件或 PNG 预览。

**What a pure Linux build loses is the live view.** Today the build edits the open deck, so the user watches each page change and can hand-edit between builds. A file-based build produces a new .pptx and PNG previews instead. That turns hand edits into a save, read and merge step, which the current `hand_edits.py` diff already half-supports.

## Should the specs become JSON in the json-render style?

**json-render is a React framework, so the library itself is no help for .pptx.** It is made by Vercel Labs, under the Apache-2.0 licence, with release 0.21.0 on 18 September 2026 and 18.6k stars. You define a catalog of components with zod prop schemas, a language model emits a flat JSON tree that the catalog constrains, and a renderer maps each `type` to a component.[^jr] Its output targets are web frameworks, React Native, react-pdf, Satori images, Remotion video, email and terminal UI. The two public "json-render to pptx" repositories have no licence, no README and no users. Taking the library would mean writing a .pptx renderer under a JavaScript stack that nothing else here uses.

**The catalog pattern is worth copying, because it moves every standard to one place.** Under the pattern, a page spec holds only a kind name, its parameters and its text. In TOML or JSON that looks like `kind = "co2-bands"`, `bands = [...]`, `cavities = "SC at start, LC at end"`. The kind's code owns its flags, box sizes, legend style and caption pattern. A JSON Schema per kind checks the parameters before anything is drawn. It can also enforce the text rules: the 65-character subtitle limit and "no digits in a subtitle" become `maxLength` and `pattern` constraints.

The same catalog can generate the instruction text an agent reads, so each rule is written once rather than re-taught across CLAUDE.md, memory files and specs. This is json-render's `catalog.prompt()` idea, implemented with the `jsonschema` library (MIT) or pydantic (MIT). It is this project's own construction, not a tool that can be installed. Plan-03 kinds already are this pattern for 17 pages. The work is to make kinds the only route, and to turn the two other routes into thin callers of kinds.

**JSON or TOML is a minor choice; what matters is that specs carry references, not expansions.** JSON matches json-render, JSON Schema and what a language model emits most reliably. TOML is what the 97 existing specs, the records and the user's hand edits use today. Either works once each spec is 10 to 20 lines of parameters instead of 60 lines of flag strings.

## Recommended order

**Step one is the catalog, on Windows, with no change of platform.** Each live template and generator becomes a kind with a schema and defaults. Each week-7 spec is regenerated as a short instance. The test is mechanical:

| Check | Pass condition |
|---|---|
| Rebuilt figures | The expanded jobs produce the same commands as today, so `plot.json` hashes match |
| Copied flags | `grep -- "--no-fog"` over the specs returns nothing |

**Step two is a deck backend interface with two implementations.** The COM backend is the live one the user watches. The python-pptx backend writes a file and runs on Fornax. The checks then split. Geometry and single-line fit run anywhere. Note-box fit uses PowerPoint when it is present, and otherwise LibreOffice with a margin, flagged as approximate.

**Step three, only if wanted, is a Linux-first build with the PC as viewer.** Fornax would build the .pptx and its PNG previews end to end, and the PC would only open the result. It removes the shell and COM traps, but it trades the live view for a refresh, and that trade is the user's to make.

[^pptx]: Canny, Steve. "python-pptx." GitHub, version 1.0.2, 7 Aug. 2024, https://github.com/scanny/python-pptx.
[^automizer]: Singer, Lukas. "pptx-automizer." GitHub, version 0.9.2, 22 Aug. 2026, https://github.com/singerla/pptx-automizer.
[^lo]: The Document Foundation. "Bug 136231" and related reports on PPTX text layout. LibreOffice Bugzilla, https://bugs.libreoffice.org/show_bug.cgi?id=136231.
[^fit]: Canny, Steve. "Text - Fit text to shape." python-pptx documentation, https://python-pptx.readthedocs.io/en/latest/dev/analysis/txt-fit-text.html.
[^jr]: Vercel Labs. "json-render." GitHub, version 0.21.0, 18 Sept. 2026, https://github.com/vercel-labs/json-render; "json-render," https://json-render.dev/.

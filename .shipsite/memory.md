# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-11-27 · SEO 策略：不硬碰 "voice recorder" 头词（前排是 App/硬件榜单），主战场是 online voice recorder / free voice recorder / record voice online 长尾词族，加课堂、采访、播客录制三个场景页作为一等页面结构。 — owner's words: "SEO 别硬碰 voice recorder 头词（前排全是 App/硬件榜单），主攻 online voice recorder / free voice recorder / record voice online 加课堂、采访、播客这些场景页。" — examples, not rules: online voice recorder; free voice recorder; record voice online; 课堂录制 — why: 所有者判断头词意图错配，调研也证实头词被零售/硬件页占据，因此 PRD 与页面结构以长尾与场景页为主战场。 (from dijiang:turn_5ca8815db6ee451eb6a8)
- 2026-11-27 · 项目定位：浏览器内在线录音机，一页内集成录音 + 免费转写 + 裁剪 + 可分享链接；录音免费，转写按订阅收费；SEO 关键词簇 online voice recorder / free voice recorder / record voice online，外加课堂、采访、播客录制场景页；目标用户是在浏览器里录制讲座、采访和播客的人。 — owner's words: "这是一个浏览器内在线录音机（voice recorder），一页内集成录音 + 免费转写 + 裁剪 + 可分享链接。变现方式：录音免费，转写按订阅收费（参考：Rev 每月 9.99–20.99 美元，HappyScribe 每月 17 美元起）。SEO 策略：关键词簇 online voice recorder / free voice recorder / record voice online，另加场景页（课堂、采访、播客录制）。目标用户是在浏览器里录制讲座、采访和播客的人。" — examples, not rules: 产品形态; 变现方式; SEO 策略; 目标用户 — why: 这是所有者给调研与产品方案定的方向，后续所有调研结论、PRD 与页面必须与之对齐。 (from dijiang:turn_6e6e13fb487541f0ac7c)

## Never do
_(none yet)_

## Product decisions
- 2026-11-28 · The site's look is a teal console band (#0E5A63) over an ink scope lane (#10262B) with one gold waveform (#E8A93C); display face Space Grotesk, text face IBM Plex Sans, pale grey ground #EDEFEC. The scope lane is the sig — why: Chosen from the subject's own world (studio hardware faceplate + live signal) rather than from the category's dark-dashboard/neon defaults; the plan's direction_basis is the vertical cue and the drawn waveform, not a stock photo. (from run_4b41f1ee-a1a-design)
- 2026-11-28 · Voice Recorder has no paid tier: the pricing page is a single Free plan with no price figure, no checkout and no billing toggle, because the PRD's pricing contract has tiers=[] and ad_supported. — why: The plan froze pricing as ad-supported with an empty tier list; inventing tiers or a checkout would contradict the copy and the site facts (ev_091, ev_092 show competitors' charging models that this site deliberately declines). (from run_4b41f1ee-a1a-design)

## Open issues
- 2026-11-28 · The home page's first-screen draft for Voice Recorder is finished and saved in render_draft (four states: ready, recording, result, error, switched by data-state on <html>); it could never be rendered because the platfor — why: Owner Cloudflare browser quota was exhausted platform-wide, not a design defect; the engineer should build the home from visual_recipe.css and design_system rather than waiting for a render, and should not rewrite the saved draft. (from run_4b41f1ee-a1a-design)

## Lessons
- 2026-11-28 · One solid filled button per screen: the recorder card's own Start/Export button is the only filled button; the header action and the hero's two CTA links are quiet underlined links, so no action appears twice. — why: P5/P20 (no redundancy, one path) and the QA rule 'only one solid accent button, and it is the tool spec's primary action'; three filled buttons on the first screen were removed in the home draft. (from run_4b41f1ee-a1a-design)
- 2026-11-28 · Audio bytes must never reach the site server; no upload stage, no share/embed link, no promo bar and no sign-in prompt on the recorder page. — why: The PRD parity table marks T4 (hosted share links) and S1/S7 (promo bar, cross-sell modal) as not done; competitors' promo bars and sign-in funnels were the weakest thing in the teardown (I3, S1, S7). (from run_4b41f1ee-a1a-design)

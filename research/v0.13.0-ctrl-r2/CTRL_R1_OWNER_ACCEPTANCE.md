# CTRL-R1 Owner Acceptance Record

This records the owner's physical CTRL-R1 evaluation exactly as it was given in the CTRL-R2 task. Nothing here was measured or changed by CTRL-R2.

## Scope of the acceptance

| Field | Value |
| --- | --- |
| Evaluated runtime | `79307c4991ec70d72149157ace97eac10f5f34d4` (research branch `research/v0.13.0-ctrl-r0`, CTRL-R0A) |
| Finalized research documentation | `2db466c6c4de474650a7d3be597b9434d11a326b` |
| Evaluated package | `mini-drifters-ctrl-r0-v0.13.0-ctrl-r0a-linux-x64.tar.gz` |
| Package SHA-256 | `a77acb8690398a8aefd8d710024c030191118ee1bd3466dc3f65605a7cd34bf1` |
| Device and mode | Steam Deck, standalone package, Gaming Mode |

## Ratings

### Controller presentation (research names)

| Research variant | Rating |
| --- | --- |
| Baseline | 2/5 |
| A: Minimalist | 3/5 |
| B: Native Console | 5/5 |
| C: Adaptive Arcade | 5/5 |

### Camera (research names)

| Research mode | Rating |
| --- | --- |
| Z0 | 2/5 |
| Z1 | 3/5 |
| Z2 | 4/5 |
| Z3 | 5/5 |
| Z4 | 5/5 |

**Preferred on Steam Deck:** interface B and camera Z4.

## Criteria

| # | Criterion | Result |
| --- | --- | --- |
| 1 | Controller prompts | PASS |
| 2 | Menu navigation | PASS |
| 3 | Analog driving controls | PASS |
| 4 | Vehicle visibility | PASS |
| 5 | Corner anticipation | PASS |
| 6 | Camera stability | PASS |
| 7 | HUD readability | PASS |
| 8 | Performance | PASS |

## Owner comment (verbatim)

> I had different preference on STeam Deck vs Desktop. For Desktop I like Z3. On Steam Deck I liked Z4 most and Z2 second. controller interface B and C were nice. Since we already have these coded what about leaving some of this in the "options" menu? For Default on Steam Deck I would go Z4 and interface B.

## Verdict and its boundary

> **CTRL-R1 PASS — 8/8 physical acceptance criteria satisfied**

This verdict applies **only to the research runtime `79307c4`** and its package above. The CTRL-R2 production candidate is a separate build. It has **not** been physically evaluated on a Steam Deck and must not be described as physically accepted. Owner evaluation of the production candidate is prepared in [OWNER_EVALUATION.md](OWNER_EVALUATION.md), but it has not been requested.

## How CTRL-R2 used this record

| Owner input | Production result |
| --- | --- |
| Desktop preference: Z3 | Desktop default camera is **Dynamic** (Z3) |
| Steam Deck preference: Z4 first, Z2 second | Handheld default camera is **Look-Ahead** (Z4); **Close** (Z2) stays available in Options |
| Steam Deck default interface B | Default controller presentation is **Native Console** (B) on every profile |
| B and C both "nice" | **Native Console** and **Adaptive Arcade** are both offered in Options |
| "Leave some of this in the Options menu" | Options › Camera & Display and Options › Controls & Interface |
| Baseline 2/5 | Baseline retired as a choice (internally named Legacy); keyboard and mouse behaviour unchanged |
| A 3/5 | **Minimalist** kept: it shares all infrastructure with B and C, so keeping it costs no extra logic (see [CONTROLLER_INTEGRATION.md](CONTROLLER_INTEGRATION.md)) |
| Z0 2/5, Z1 3/5 | **Classic** and **Moderate** kept as choices, as the task required |

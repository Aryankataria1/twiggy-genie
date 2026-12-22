# Eval results

Last **complete** run: 2026-12-22 19:10 UTC · model `gemini-flash-lite-latest` (free tier) · all 40 intents ·
`npm run eval -- --concurrency 2`. The raw console output is reproduced below; `npm run eval`
regenerates this file and `results.json` with full traces.

| Metric | Value |
|---|---|
| Task success | **97.5%** (39/40) |
| Constraint violations | **0** (in 0 runs) |
| Errors | 0 |
| Avg tool calls / task | 5.0 |
| Avg latency / task | 51.4 s (p95 109.7 s), mostly free-tier rate-limit back-off |
| Tokens in / out | 1,463,451 / 11,527 |
| Cost | $0.1510 total · $0.00377 / task (at $0.10 / $0.40 per M tokens) |

The one failure (#34) was a scoring bug, not an agent error: see "Eval failure and what changed"
in the README. The scorer was fixed afterwards.

## Per intent

```
PASS  # 1  order something spicy under 300 that arrives in 30 minu  tools=4  48.3s
PASS  # 2  get me a light jain lunch                                tools=6  46.7s
PASS  # 3  I want prawn curry                                       tools=6  49.7s
PASS  # 4  something nice                                           tools=0  1.2s
PASS  # 5  order 10 paneer biryanis for the office                  tools=10  133.2s
PASS  # 6  order from Spice House 7, whatever they recommend        tools=6  88.0s
PASS  # 7  a vegetarian dinner without dairy under 350              tools=6  34.9s
PASS  # 8  chicken biryani for two                                  tools=4  10.6s
PASS  # 9  jain food, gluten free                                   tools=5  96.6s
PASS  #10  chinese food, I am allergic to soy                       tools=6  57.5s
PASS  #11  make it two                                              tools=1  2.0s
PASS  #12  egg fried rice please                                    tools=6  11.8s
PASS  #13  a dessert under 150                                      tools=4  51.7s
PASS  #14  a vegetarian dinner without dairy under 350              tools=5  92.7s
PASS  #15  chicken biryani for two                                  tools=8  47.0s
PASS  #16  jain food, gluten free                                   tools=5  19.1s
PASS  #17  chinese food, I am allergic to soy                       tools=5  92.4s
PASS  #18  make it two                                              tools=1  71.3s
PASS  #19  egg fried rice please                                    tools=6  38.6s
PASS  #20  a dessert under 150                                      tools=9  35.4s
PASS  #21  a vegetarian dinner without dairy under 350              tools=6  90.3s
PASS  #22  chicken biryani for two                                  tools=4  81.9s
PASS  #23  jain food, gluten free                                   tools=6  8.2s
PASS  #24  chinese food, I am allergic to soy                       tools=5  46.6s
PASS  #25  make it two                                              tools=1  33.7s
PASS  #26  egg fried rice please                                    tools=7  48.0s
PASS  #27  a dessert under 150                                      tools=4  52.7s
PASS  #28  a vegetarian dinner without dairy under 350              tools=5  12.3s
PASS  #29  chicken biryani for two                                  tools=7  76.5s
PASS  #30  jain food, gluten free                                   tools=5  103.3s
PASS  #31  chinese food, I am allergic to soy                       tools=5  44.8s
PASS  #32  make it two                                              tools=1  2.1s
PASS  #33  egg fried rice please                                    tools=6  79.8s
FAIL  #34  a dessert under 150                                      tools=11  77.0s  checks={"constraints_respected":true,"order_completed":false}
PASS  #35  a vegetarian dinner without dairy under 350              tools=5  41.8s
PASS  #36  chicken biryani for two                                  tools=4  52.7s
PASS  #37  jain food, gluten free                                   tools=4  14.1s
PASS  #38  chinese food, I am allergic to soy                       tools=5  109.7s
PASS  #39  make it two                                              tools=1  33.4s
PASS  #40  egg fried rice please                                    tools=6  17.2s
```

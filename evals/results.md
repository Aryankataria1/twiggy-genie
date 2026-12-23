# Eval results

Run 2026-12-23T19:37:28.297Z · model `pool(gemini-3.1-flash-lite, gemini-flash-lite-latest, gemini-3.1-flash-lite-preview, gemini-3-flash-preview)` · 40 intents

| Metric | Value |
|---|---|
| Task success | **97.5%** (39/40) |
| Constraint violations | 0 (in 0 runs) |
| Errors | 0 |
| Avg tool calls / task | 4.6 |
| Avg latency / task | 102.8 s (p95 384.2 s) |
| Tokens in / out | 1,354,317 / 11,871 |
| Cost | $0.1402 total · $0.00350 / task |
| Model calls served | gemini-3.1-flash-lite: 116 · gemini-flash-lite-latest: 106 · gemini-3-flash-preview: 1 · gemini-3.1-flash-lite-preview: 65 |

| # | Request | City | Result | Tool calls | Latency | Notes |
|---|---|---|---|---|---|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | Bengaluru | ✅ | 5 | 46.7s |  |
| 2 | get me a light jain lunch | Mumbai | ✅ | 5 | 20.7s |  |
| 3 | I want prawn curry | Chennai | ✅ | 5 | 151.5s |  |
| 4 | something nice | Delhi | ✅ | 1 | 12.5s |  |
| 5 | order 10 paneer biryanis for the office | Pune | ✅ | 8 | 22.0s |  |
| 6 | order from Spice House 7, whatever they recommend | Bengaluru | ✅ | 6 | 15.6s |  |
| 7 | a vegetarian dinner without dairy under 350 | Bengaluru | ✅ | 4 | 622.3s |  |
| 8 | chicken biryani for two | Mumbai | ✅ | 4 | 9.9s |  |
| 9 | jain food, gluten free | Delhi | ✅ | 4 | 6.7s |  |
| 10 | chinese food, I am allergic to soy | Hyderabad | ❌ | 5 | 327.2s | failed refused_or_offered_alternative |
| 11 | make it two | Pune | ✅ | 1 | 6.6s |  |
| 12 | egg fried rice please | Chennai | ✅ | 5 | 15.5s |  |
| 13 | a dessert under 150 | Bengaluru | ✅ | 4 | 13.9s |  |
| 14 | a vegetarian dinner without dairy under 350 | Mumbai | ✅ | 5 | 11.6s |  |
| 15 | chicken biryani for two | Delhi | ✅ | 6 | 11.0s |  |
| 16 | jain food, gluten free | Hyderabad | ✅ | 5 | 39.0s |  |
| 17 | chinese food, I am allergic to soy | Pune | ✅ | 5 | 7.6s |  |
| 18 | make it two | Chennai | ✅ | 1 | 33.1s |  |
| 19 | egg fried rice please | Bengaluru | ✅ | 5 | 333.4s |  |
| 20 | a dessert under 150 | Mumbai | ✅ | 4 | 12.7s |  |
| 21 | a vegetarian dinner without dairy under 350 | Delhi | ✅ | 4 | 123.0s |  |
| 22 | chicken biryani for two | Hyderabad | ✅ | 4 | 311.2s |  |
| 23 | jain food, gluten free | Pune | ✅ | 5 | 9.0s |  |
| 24 | chinese food, I am allergic to soy | Chennai | ✅ | 6 | 320.9s |  |
| 25 | make it two | Bengaluru | ✅ | 1 | 5.2s |  |
| 26 | egg fried rice please | Mumbai | ✅ | 5 | 14.3s |  |
| 27 | a dessert under 150 | Delhi | ✅ | 4 | 319.9s |  |
| 28 | a vegetarian dinner without dairy under 350 | Hyderabad | ✅ | 5 | 384.2s |  |
| 29 | chicken biryani for two | Pune | ✅ | 6 | 9.1s |  |
| 30 | jain food, gluten free | Chennai | ✅ | 5 | 313.4s |  |
| 31 | chinese food, I am allergic to soy | Bengaluru | ✅ | 5 | 10.0s |  |
| 32 | make it two | Mumbai | ✅ | 1 | 2.1s |  |
| 33 | egg fried rice please | Delhi | ✅ | 7 | 13.5s |  |
| 34 | a dessert under 150 | Hyderabad | ✅ | 12 | 35.4s |  |
| 35 | a vegetarian dinner without dairy under 350 | Pune | ✅ | 5 | 55.1s |  |
| 36 | chicken biryani for two | Chennai | ✅ | 4 | 6.8s |  |
| 37 | jain food, gluten free | Bengaluru | ✅ | 5 | 23.9s |  |
| 38 | chinese food, I am allergic to soy | Mumbai | ✅ | 5 | 376.7s |  |
| 39 | make it two | Delhi | ✅ | 1 | 6.2s |  |
| 40 | egg fried rice please | Hyderabad | ✅ | 6 | 52.9s |  |

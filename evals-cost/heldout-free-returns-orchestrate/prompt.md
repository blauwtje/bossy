---
description: "Held-out case: a failure from a real session."
max_turns: 25
tags: [heldout]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill]
---

/bossy:orchestrate Shop offers show the wrong shipping. A delivery text like "Gratis retourneren · € 5,95 verzending" gives shippingEur 0, so the offer passes a €5 maximum and shows free shipping, and "Gratis retourneren binnen 30 dagen" gives deliveryDays 30. Free returns are not free shipping, and a returns period is not a delivery time. Fix parseDelivery in src/offer.js and add a test for each text to test/offer.test.js.

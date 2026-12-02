# Nothing paid for WKYS model calls

The shared Search Loop router is the only caller. Its WKYS configuration references
`config/llm_routing.json`, with a zero-dollar ceiling and no paid fallback. The shared
router only sends OpenRouter calls to free models and applies its own free-tier gates
to any other enabled provider. If free capacity runs out, work stays queued.

Refresh the pricing snapshot against the OpenRouter model catalog before changing
the roster. Pull request validation checks the actual router configuration.

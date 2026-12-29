"""m16_14 (artifacts/decisions/m16_14_plan.md): R7 of m14_7 as a separate AI service, run in shadow on the live node.

service.py + model.py: the `ai` HTTP service (FastAPI) that alone loads the R7 model (manifest, SHA256, feature names
checked, invariant 7). features.py: the m14_5 node features, ported. client.py: urllib client. shadow.py: the
`ai_shadow` process that scores the live node per hour and writes ai_score. The worker never reads ai_score.
m17_7: R7 is the main forecast of the one node inside its training domain (HYD_AI_2025); the worker asks the service through
client.py and features.py and falls back to WSR. Every other live node is OUT_OF_DOMAIN: WSR stays the rule, R7 in shadow.
Experimental prototype on simulated data; no operational claim.
"""

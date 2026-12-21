"""Read-only HTTP API of the operator app (m17_1, lews-system artifacts/decisions/m17_1_fe_be_plan.md section 5).

FastAPI over the live tables of m16_12 (lews.live.store) and the static map pack: GET only, a read-only database
connection, no AI shadow score (the AI service stays out of the operator pages). The React operator app (frontend/)
polls it every 5 s. Experimental prototype on simulated data; no operational claim.
"""

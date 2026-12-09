#!/usr/bin/env python3
"""Run the whole Crowell pipeline: drawings (Part 1) then takeoff (Part 2).

usage: python3 run_all.py [permit_set.pdf] [draft_takeoff.xlsx]
With no arguments the files in ./inputs are used.  All assumed values live in
crowell_model.py (ASSUME); change one there and re-run to update everything.
"""
import sys
import make_views, make_takeoff

if __name__ == '__main__':
    pdf = sys.argv[1] if len(sys.argv) > 1 else None
    xlsx = sys.argv[2] if len(sys.argv) > 2 else None
    make_views.main(pdf)
    make_takeoff.main(pdf, xlsx)

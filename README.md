# Fahad Anwar's personal site

Live at https://fahad21-nocode.github.io/fahad-anwar-site/

Plain HTML, CSS and JavaScript in `docs/`. No frameworks, no trackers.

The sponsor tracker is built with DuckDB from the Home Office register of licensed sponsors.
The SQL is in `sql/tracker.sql`. `build.py` writes the full list into `docs/tracker.html`,
so it can be read without JavaScript.

    pip install duckdb
    python build.py <folder with register-DATE.csv and new-sponsors-DATE.csv>

The free tools on the projects page:

- `docs/starter.html`: type a new starter once and get four forms. `docs/files/new-starter-n8n.json` is the n8n version.
- `docs/checker.html`: thirteen checks on a CSV of employee records. `docs/files/hr_check.py` runs the same checks
  in Python, and works as an MCP tool for AI agents with `--mcp`.
- `docs/golive.html`: a go-live planner with a critical path and a go or wait decision.
- `docs/job-search.html`: a prompt for job hunters that finds adverts and scores them against real experience.

The sample employees are made up.

Register data: Open Government Licence v3.0. Fonts (Archivo, Caveat): SIL Open Font License, in `docs/fonts`.

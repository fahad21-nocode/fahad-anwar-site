# Fahad Anwar's personal site

Live at https://fahad21-nocode.github.io/fahad-anwar-site/

Plain HTML, CSS and JavaScript in `docs/`. No frameworks, no trackers.

The sponsor tracker is built with DuckDB from the Home Office register of licensed sponsors.
The SQL is in `sql/tracker.sql`. `build.py` writes the full list into `docs/tracker.html`,
so it can be read without JavaScript.

    pip install duckdb
    python build.py <folder with register-DATE.csv and new-sponsors-DATE.csv>

Register data: Open Government Licence v3.0. Fonts (Archivo, Caveat): SIL Open Font License, in `docs/fonts`.

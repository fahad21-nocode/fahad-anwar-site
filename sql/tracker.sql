-- name: load
CREATE TABLE register AS SELECT * FROM read_csv('{dir}/register-{date}.csv', header=true, all_varchar=true);
CREATE TABLE new_sponsors AS SELECT * FROM read_csv('{dir}/new-sponsors-{date}.csv', header=true, all_varchar=true);

-- name: clean
CREATE VIEW clean AS
WITH t AS (
  SELECT trim("Organisation Name", ' "') AS name,
         coalesce(trim(regexp_replace(regexp_replace("Town/City", '-(on|upon|under|le|in)-', ' \1 ', 'gi'),
                               '\s+', ' ', 'g'), ' ,.'), '') AS raw_town,
         coalesce(trim("County"), '') AS county,
         "Route" AS route, "Type & Rating" AS rating
  FROM new_sponsors
)
SELECT name,
  CASE
    WHEN raw_town = '' THEN 'Not stated'
    WHEN regexp_matches(lower(raw_town), '^(city of )?londonl?(, england)?$|, london$') THEN 'London'
    ELSE array_to_string(list_transform(string_split(lower(raw_town), ' '),
           lambda w: CASE WHEN w IN ('upon','on','under','and','in') THEN w ELSE upper(w[1]) || w[2:] END), ' ')
  END AS town,
  county, route, rating
FROM t;

-- name: missing_from_register
SELECT count(*) FROM new_sponsors n
ANTI JOIN register r
  ON n."Organisation Name" = r."Organisation Name" AND n."Route" = r."Route";

-- name: totals
SELECT (SELECT count(*) FROM clean) AS new_sponsors,
       (SELECT count(DISTINCT town) FROM clean WHERE town <> 'Not stated') AS towns,
       (SELECT count(DISTINCT "Organisation Name") FROM register WHERE "Route" = 'Skilled Worker') AS all_skilled_worker;

-- name: by_town
SELECT town, count(*) AS n FROM clean GROUP BY town ORDER BY n DESC, town;

-- name: rows
SELECT name, town, county, rating FROM clean ORDER BY lower(name), town;

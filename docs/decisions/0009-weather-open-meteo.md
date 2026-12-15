# ADR-0009 · Weather from Open-Meteo, behind an adapter, computed and cached on the server

- **Status:** Accepted (provider chosen 2026-12-11; built 2026-12-15)
- **Date:** 2026-12-15
- **Answers:** the weather part of [Q7](../10-open-questions.md#q7--map-tiles-and-geocoding)

## Context
My Trip shows the weather at the step in focus as a painted scene of the city ([plan](../plans/weather-scenes.md)): for the days ahead, for days gone by (memories show the day as it was) and for dates beyond any forecast. The docs had proposed SMHI for Sweden and Open-Meteo elsewhere. Members' places must not leave the installation, and the app must keep working when the provider is slow or down.

## Decision
- **Open-Meteo** for all three: the forecast API (today −7 to +15 days, which also covers the recent past), the archive (ERA5) for older days, and ten whole years of the archive, summarised per week of the year and hour, for **typical** weather beyond the forecast. Always marked "≈" and called typical, never shown as a forecast.
- **An adapter** (`apps/server/src/cloud/dayOf/weather/openMeteo.ts`) maps WMO codes to the app's nine conditions in `packages/shared` (`weather/conditions.ts`), so an SMHI adapter can be added later without touching the app.
- **Only rounded places leave**: two decimals (about a kilometre), the trip's time zone and dates. Never a member, a trip, or a member's shared location.
- **Server-side cache** `WeatherCache` (master only, unique key, TTL): the forecast per zone and place refreshed after an hour and kept six more for provider failures; recorded days and typical summaries kept a year. A provider failure leaves the hours out; it never fails `tripWeather`.
- **Sunrise, sunset and day or night are computed** in `shared` (`weather/sun.ts`, NOAA's solar position equations) for every source, rather than taken from the provider: typical weather needs them computed anyway, and the scene then switches to night to the minute in every case.
- **Settings**: `WEATHER_URL`, `WEATHER_ARCHIVE_URL` and `WEATHER_API_KEY` (Open-Meteo's commercial hosts). Unset, weather is off; development uses the public endpoints.

## Consequences
- ➕ One provider, no account or key for development, recorded and typical weather from the same model as the forecast.
- ➕ Privacy by construction: the server asks for a place, never for a person.
- ➕ The cache keeps My Trip's scene through provider outages and keeps calls low (one forecast call per place and hour, one archive call per recorded day, one typical summary per place and year).
- ➖ Open-Meteo's free API is for **non-commercial use** (CC BY 4.0, attribution shown in the hourly sheet). A commercial pilot needs their paid plan (`WEATHER_API_KEY`) or a self-hosted copy of Open-Meteo.
- ➖ ERA5 lags a few days; the forecast API's past days cover that gap.
- ➖ The typical summary asks for ten years of hours at once (a heavy call by Open-Meteo's weighting), once per place a year.

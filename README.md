# Chicago Traffic Analytics

**Team:** Anna Koziol, Sayam Ghani, Kayetan Jarzabek

**Live Application:** https://chicago-traffic-analytics.web.app/

## Overview

Chicago Traffic Analytics is a cloud based web app that allows users to analyze the historical traffic volumes, recorded traffic speeds, and even weather conditions throughout Chicago. Our project combines 3 independent data sources into a MongoDB database and then provides six analytical queries through an interactive web app.

Users can explore the traffic conditions through an interactive map, chart, table, geographic search, and/or historical date ranges.

## Tech Stack

| Component | Tech |
|---|---|
| Database | MongoDB Atlas |
| Backend | Python, Flask, PyMongo |
| Frontend | React, TypeScript, Vite, shadcn/ui |
| Mapping | MapLibre, OpenFreeMap, OpenStreetMap |
| Backend Hosting | Google Cloud Run |
| Frontend Hosting | Firebase Hosting |
| Scheduled Data Collection | Google Cloud Scheduler |

## Data Sources

Our app uses 3 separate data sources:

- **City of Chicago:** Historical average daily traffic volumes, road segment identifiers, directions, and geographic cords.
- **TomTom Traffic API:** Recorded traffic speeds, free flow speeds, and road geometries.
- **National Weather Service (NWS):** Weather observations, including temperature, wind speed, visibility, humidity, and precipitation.

Traffic and weather observations are collected periodically through a chron job. The app also supports on-demand TomTom data collection.

## Database Design

We selected MongoDB because its flexible document-oriented data model allows us to accommodate the different structures of our three data sources.

Our database contains three primary collections:

| Collection | Description |
|---|---|
| `historic_traffic_observations` | Historical traffic volumes and road segment information |
| `current_traffic_observations` | Recorded TomTom traffic speeds and road geometries |
| `current_weather_observations` | Recorded NWS weather measurements |

Geographic cords are standardized using GeoJSON and the timestamps are stored as MongoDB dates.

Geospatial and compound indexes support geographic searches, historical lookups, and aggregation operations.

## Application Architecture

The React frontend is hosted through Firebase Hosting and is connected with a Flask REST API deployed on Google Cloud Run.

The backend connects with MongoDB Atlas to get and analyze stored observations. Scheduled chron jobs collect traffic and weather data.

Cloud Run supports scaling to zero when the application is not receiving requests which helps in reducing unnecessary costs.

## Analytical Queries

### Q1 – Nearby Traffic

Retrieves historical road segments within a user given radius and associates them with stored TomTom traffic observations wherever possible.

Results include historical traffic volumes, recorded speeds, free flow speeds, observation timestamps, and geographic information.

### Q2 – Historical Segment Trends

Analyzes historical traffic volumes for a selected road segment over a given date range.

Provides monthly averages, minimums, maximums, record counts, and a visualization of the historical traffic trends.

### Q3 – Top Ten Busiest Road Segments

Finds the 10 road segments with the highest average reported daily traffic volume within a given geographic radius and date range.

### Q4 – Traffic Volume Changes

Compares average reported daily traffic volumes between two date ranges and identifies the segments with the largest percentage increases and decreases.

### Q5 – Directional Traffic Comparison

Compares the traffic volumes between opposite directions along a selected road.

Provides directional averages, percentage differences, segment level averages, and a visualization of traffic volume along the road.

### Q6 – Weather Conditions and Traffic Slowdowns

Ranks the road segments by their recorded traffic slowdown per their free flow speeds and associates them with nearby weather observations.

Slowdown is calculated as:

`Slowdown (%) = (1 - Recorded Speed / Free-Flow Speed) × 100`

Weather observations are associated based on the geographic proximity to the traffic observation.


## Acknowledgments and AI Usage

The frontend was built using the open-source shadcn-admin template.

Gen AI was used to assist with the frontend development by connectign query calls into the existing frontend template's UI.



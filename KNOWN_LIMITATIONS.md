# Known limitations and risks

1. **Experimental source coverage:** TrafficLiveNPC, Padvark Gauteng, CityRadar verified GeoJSON, Arrive Alive RSS and Live Roads Gauteng are public-source prototypes. Page structure, source freshness, terms and availability can change; a successful HTTP response does not prove complete incident coverage. If an HTML item has no timestamp, the collector uses collection time as a fallback, not a verified report time.
2. **Waze and i-TRAFFIC:** Direct automated extraction from Waze Live Map and i-TRAFFIC is disabled pending written permission or an authorised feed. The existing Apify/Waze adapter remains optional and is subject to Waze terms.
3. **Source cadence:** Cloudflare Worker collection targets one minute. The Android app refreshes every 30 seconds only while foregrounded. Mobile background execution, upstream caching, publisher delays and push delivery are not guaranteed.
4. **HTML parsing:** TrafficLiveNPC and Padvark pages may render data client-side or change markup. Their adapters may return zero items until their public HTML exposes incident text in a supported format. Check /sources for last success and parsed item count.
5. **Coordinates:** HTML/RSS articles often do not expose coordinates. Those reports remain visible in the feed and use a road-name search for navigation; they are not plotted until a source provides coordinates. The app never fabricates a pin.
6. **Classification:** MAJOR/MINOR/UNKNOWN is a conservative text heuristic, not an assessment of injuries or official severity. UNKNOWN is preferred when source wording is insufficient. Road hazards, closures, congestion and roadworks are separate event types.
7. **CityRadar attribution:** The verified open GeoJSON feed is a hazards feed, not an accident feed. Keep its source attribution and current usage terms visible; its cache is approximately 60 seconds.
8. **RSS relevance:** Arrive Alive is a road-safety RSS feed, not a guaranteed live traffic feed. Live Roads Gauteng is a third-party aggregator that credits SANRAL and TomTom; its automated-extraction and onward-use terms must be reviewed before production or commercial use. It is not a live road-incident feed and can contain delayed news reports.
9. **Cross-source deduplication:** Reports are grouped by event type, road and a short time window. Distinct incidents on the same road may occasionally be merged or duplicates may remain.
10. **Confirmation proxy:** Waze nThumbsUp is a thumbs-up / confirmation proxy, not a literal count of independent reports.
11. **POPIA and device data:** Expo push tokens are personal/device-linked data. Apply POPIA principles: document purpose and retention, restrict access, protect tokens, provide a deletion path, and do not log raw tokens. Device location remains foreground-only and is never transmitted to the Worker.
12. **No emergency role:** Oopsie Daisy is not an emergency service, dispatch system, road authority or verified traffic source. Call 112 in an emergency.
13. **Map tiles:** OpenStreetMap raster tiles are for low-volume personal testing and must follow the tile usage policy. Public tile servers have no availability SLA.
14. **Webhook acknowledgement:** Apify pipeline exceptions are recorded in KV and acknowledged with HTTP 200 to avoid retry storms; invalid webhook secrets receive 401.
15. **Push receipts:** Expo receipts are asynchronous. A device may be unreachable or notifications disabled even after a push ticket is accepted.
16. **Public device registration:** The personal MVP has no end-user account system. Device registration is public; add authenticated registration, abuse controls and a deletion endpoint before wider distribution.

17. **Tow-job history:** En route, arrival, completion, not-attended status and optional notes are stored locally in AsyncStorage for this prototype. Date/status filters work on the device. Records do not sync between phones or provide a dispatch/assignment system.

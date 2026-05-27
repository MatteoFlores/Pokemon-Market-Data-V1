# Diagrams

Mermaid diagrams of the system. GitHub, VS Code, and most markdown viewers render these inline.

---

## 1. System architecture

The four runtime pieces and how data flows between them.

```mermaid
flowchart LR
    subgraph shared["shared/"]
        cards[("cards.json<br/>~7800 cards")]
        sets[("sets.json<br/>172 sets")]
        cfg[/"config/<br/>default.json<br/>detail-fetch.json"/]
    end

    subgraph runtime["data/ (gitignored)"]
        scraperdb[("scraper.db")]
        coorddb[("coordinator.db")]
        images[/"images/<br/>{shard}/{itemId}/{n}.jpg"/]
    end

    coord["apps/coordinator<br/>(Fastify + SQLite,<br/>optional)"]
    scraper["apps/scraper<br/>(Playwright)"]
    ml["apps/ml-pipeline<br/>(YOLO + TrOCR)"]

    cards --> scraper
    sets --> scraper
    cfg --> scraper
    cfg --> ml

    scraper -- "claim / heartbeat / done<br/>(HTTP, optional)" --> coord
    coord --> coorddb

    scraper --> scraperdb
    scraper --> images

    scraperdb --> ml
    images --> ml
    ml -- "extractions table" --> scraperdb

    classDef store fill:#1f3a4d,stroke:#5599bb,color:#fff
    classDef app fill:#2d4a2d,stroke:#7bbd7b,color:#fff
    classDef cfg fill:#4d3a1f,stroke:#bb9955,color:#fff
    class scraperdb,coorddb,cards,sets store
    class coord,scraper,ml app
    class cfg,images cfg
```

---

## 2. Scraper per-card flow

What happens when the scraper processes one card. The 9-variant query loop runs against eBay's sold-search page; results are classified, persisted, then (for graded listings or detail-fetch triggers) the listing page is re-visited to download images and enrich item-specifics.

```mermaid
flowchart TB
    start([scrape card]) --> q["buildQueries(card, set)<br/>→ 9 variants"]
    q --> loop{for each query<br/>1..maxPages}

    loop -->|next page| fetch["page.goto(soldSearchUrl)<br/>cheerio parse"]
    fetch --> pardon{Pardon /<br/>Checking?}
    pardon -->|yes| backoff[sleep 6s] --> fetch
    pardon -->|no| parse["parseSearchResults(html)<br/>→ raw listings"]

    parse --> cutoff{all results<br/>≤ cutoffDate?}
    cutoff -->|yes| nextquery[next query]
    cutoff -->|no| dedupe["dedupe by itemId"]
    dedupe --> hasnext{hasNext page?}
    hasnext -->|yes| loop
    hasnext -->|no| nextquery
    nextquery --> loop

    loop -->|done| classify["classify each listing<br/>• detectGrading<br/>• detectEdition<br/>• detectCondition<br/>• detectMismatchFlags"]
    classify --> upsert["listings_sold:<br/>UPSERT batch"]

    upsert --> enrich{for each listing}
    enrich --> trig{graded OR<br/>detail trigger?}
    trig -->|no| skip[bump detail_skipped]
    trig -->|yes| visit["page.goto listing URL"]
    visit --> extract["fetchListingDetail()<br/>→ imageUrls + detail"]
    extract --> hasdetail{wanted detail?}
    hasdetail -->|yes| patch["listings_sold.patchDetail()<br/>specifics/shipping/seller"]
    hasdetail -->|no| imagesQ
    patch --> imagesQ
    imagesQ{graded?}
    imagesQ -->|yes| dl["downloadListingImages()<br/>4-parallel HTTPS<br/>→ data/images/{shard}/{itemId}/"]
    dl --> imgrow["images: INSERT rows"]
    imagesQ -->|no| done
    imgrow --> done
    skip --> done([progressRepo.markDone])
```

---

## 3. scraper.db schema (entity-relationship)

```mermaid
erDiagram
    scrape_runs ||--o{ listings_sold : "writes"
    scrape_runs ||--o{ listings_active_psa : "writes"
    listings_sold ||--o{ images : "has"
    listings_active_psa ||--o{ images : "has"
    card_progress ||--o{ listings_sold : "tracks (card_id, set_id)"

    scrape_runs {
        int id PK
        text started_at
        text completed_at
        text mode "standalone | coordinator"
        text worker_id
    }
    listings_sold {
        text item_id PK
        text set_id
        text card_id
        text title
        int price_cents
        text grader "PSA | BGS | CGC | Other | NULL"
        real grade
        text edition
        text cond_label
        text sold_date
        int potential_mismatch
        text mismatch_flags_json
        text item_specifics_json
        int shipping_cost_cents
        text seller_name
        int seller_feedback
        text detail_fetched_at
        text scraped_at
    }
    listings_active_psa {
        text item_id PK
        text set_id
        text card_id
        int price_cents
        real psa_grade
        text psa_cert_number "set by ML pipeline"
        int psa_cert_verified
        text last_seen_at
    }
    images {
        int id PK
        text item_id FK
        text source "sold | active_psa"
        int position
        text file_path "data/images/{shard}/{itemId}/{n}.jpg"
        text source_url
        int bytes
    }
    card_progress {
        text card_id PK
        text set_id
        text last_sold_date_seen "drives incremental cutoff"
        text last_scraped_at
        int listings_count
        text status "pending | done | failed | dead"
        int consecutive_failures
    }
    detail_fetch_log {
        text day PK "YYYY-MM-DD"
        int scraped
        int detail_fetched
        int detail_skipped
        int detail_failed
    }
    extractions {
        text item_id PK "written by ml-pipeline"
        text label_bbox_json
        text grader_predicted
        real grader_confidence
        text ocr_cert_number
        text ocr_grade
        real ocr_confidence
    }
```

---

## 4. Coordinator claim state machine

A claim row lives in `coordinator.db.claims`. Workers transition it through these states via HTTP. The background reclaim job (every 30s) handles lease expiry without worker involvement.

```mermaid
stateDiagram-v2
    [*] --> active: POST /claim
    active --> active: POST /heartbeat<br/>(extends lease_expires_at)
    active --> active: POST /extend-lease<br/>(manual extension)
    active --> done: POST /done
    active --> released: POST /release<br/>(failed_attempts++)
    active --> released: background job<br/>(lease_expires_at &lt; now)<br/>(failed_attempts++)
    released --> active: another worker<br/>POST /claim
    released --> dead: failed_attempts ≥<br/>COORDINATOR_DEAD_AFTER_FAILED_ATTEMPTS
    done --> [*]
    dead --> [*]: human review

    note right of released
        Available for any worker
        to re-claim, including the
        same one.
    end note
    note right of dead
        Default threshold: 3 failed
        attempts. Surfaced via
        GET /status.
    end note
```

---

## 5. Coordinator vs standalone mode (sequence)

The scraper picks its mode based on `COORDINATOR_URL` at startup. The two flows produce the same DB writes — the difference is who decides which set to scrape next.

```mermaid
sequenceDiagram
    autonumber
    participant CLI as scraper CLI
    participant Mode as coordinator-client/mode
    participant Local as local fallback<br/>(card_progress)
    participant Remote as remote client
    participant Coord as coordinator service
    participant DB as scraper.db

    CLI->>Mode: makeCoordinatorClient()
    alt COORDINATOR_URL set
        Mode->>Remote: instantiate
        loop until no more work
            Remote->>Coord: POST /claim {worker_id, work_type:'set'}
            Coord-->>Remote: { claim_id, work_key }
            Note over CLI,DB: scrape set, write listings + images
            Remote-->>Coord: POST /heartbeat (every ~60s)
            Remote->>Coord: POST /done {stats}
        end
    else COORDINATOR_URL unset
        Mode->>Local: instantiate
        loop until no more open sets
            Local->>DB: SELECT card_progress WHERE status != 'done'
            Local-->>CLI: next open set
            Note over CLI,DB: scrape set, write listings + images, mark done
        end
    end
```

---

## 6. ML pipeline (planned shape)

Currently all stubs. The arrows show the contract each module is being scaffolded for.

```mermaid
flowchart LR
    db[("scraper.db<br/>listings_sold<br/>WHERE grader IS NOT NULL")] --> reader["data/reader.py<br/>iter_graded_listings()"]
    images[/"data/images/{shard}/{itemId}/{n}.jpg"/] --> reader

    reader --> ldetect["detect/label_detector.py<br/>YOLO model 1<br/>→ bbox(label_region)"]
    ldetect --> crop["crop label region"]
    crop --> gclass["detect/grader_classifier.py<br/>YOLO model 2<br/>→ PSA | BGS | CGC | Other"]

    gclass --> isPSA{grader<br/>== PSA?}
    isPSA -->|yes| trocr["ocr/trocr.py<br/>TrOCR inference<br/>→ raw_text"]
    isPSA -->|no| skip[skip OCR]

    trocr --> post["ocr/postprocess.py<br/>extract_cert_number()<br/>extract_grade()"]

    post --> write["writer.py<br/>UPSERT into extractions"]
    skip --> write
    write --> dbout[("scraper.db<br/>extractions table")]

    classDef todo stroke-dasharray:5 5
    class ldetect,gclass,trocr todo
```

Dashed boxes are the `TODO`-stubbed inference modules.

---

## 7. Detail-fetch trigger logic

Every scraped listing is evaluated for whether it's worth a second page visit. Trigger thresholds live in [shared/config/detail-fetch.json](shared/config/detail-fetch.json).

```mermaid
flowchart TB
    in["listing<br/>{ price_cents, title, grader, mismatchFlags }"] --> a{"price > $50<br/>AND grader set?"}
    a -->|yes| TRIG[trigger detail fetch]
    a -->|no| b{"title word count<br/>&lt; 5?"}
    b -->|yes| TRIG
    b -->|no| c{"any mismatch flag in<br/>{japanese_card, bundle_or_lot,<br/>proxy_or_reprint,<br/>suspiciously_low_graded_price}?"}
    c -->|yes| TRIG
    c -->|no| SKIP[skip — bump detail_skipped]

    TRIG --> visit["page.goto(/itm/itemId)<br/>fetchListingDetail()"]
    visit --> ok{success?}
    ok -->|yes| patch["patchDetail():<br/>item_specifics_json<br/>shipping_cost_cents<br/>seller_name<br/>seller_feedback"]
    ok -->|no| fail[bump detail_failed]
    patch --> done([continue])
    fail --> done
    SKIP --> done
```

Old repo measured this at ~29% selectivity — without the daily counters in `detail_fetch_log` it's hard to tell if the trigger config is firing too often.

---

## 8. Image storage layout

```mermaid
flowchart LR
    item["itemId<br/>e.g. 287308587793"] --> shard["shard = first 2 chars<br/>'28'"]
    shard --> path["data/images/28/287308587793/"]
    path --> files["1.jpg<br/>2.jpg<br/>3.jpg<br/>...<br/>up to maxImages (8)"]

    note["Sharding prevents data/images/<br/>from holding 100k+ subfolders.<br/>Windows is notably slow at that scale."]:::n

    classDef n fill:#3a3a1f,stroke:#bbbb55,color:#fff
```

# SmartRoute AI — Pitch Outline (BharatGen Embeddathon, IIT Bombay)

1. **The Problem**: India commutes in 22+ languages, yet traffic alerts remain siloed by language and rigid keywords.
2. **The Solution**: SmartRoute AI matches multilingual traffic reports by meaning using **BharatGen Param 2 Embedding** as the sole AI model, paired with conventional **A* & Dijkstra** graph routing and a **3D Smart City Twin**.
3. **Live Demo Flow**:
   - Show the 3D Mumbai corridor twin (IIT Bombay / Powai → BKC → CSMT) with animated traffic flows and pulsing incident beacons.
   - Submit a live traffic alert in Hindi or Tamil on the **Report Incident** page.
   - Search in English on **Semantic Traffic Search** to retrieve cross-lingual Hindi, Tamil, Marathi, Bengali, Telugu, and Kannada reports with cosine similarity scores and auditable Param 2 call logs.
   - Switch to **Route Planner** to see A* & Dijkstra automatically compute an alternative corridor avoiding the impacted road segment.
4. **Evaluation Proof**: Highlight `evaluation/accuracy-results.md` comparing the lexical keyword baseline (0% recall on cross-lingual queries) against BharatGen Param 2 Embedding.

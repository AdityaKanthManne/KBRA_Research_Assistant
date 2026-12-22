# Performance benchmarks

The latest measured results are in [browser-benchmark.json](../research/reports/browser-benchmark.json). Run the benchmark script described in reproducibility.md to refresh the measurements.

The benchmark uses a local static preview, headless Chromium, one tab and a 1440 × 1000 viewport. Simulation times include the UI debounce and worker overhead. Animation frame counts indicate that the main thread continued rendering during execution. The reported heap is the main JavaScript heap only and excludes worker memory and browser process overhead.

The benchmark measures initial load, fitting and rendering, initial simulation, 10k/50k/100k simulations, scenario recalculation and PDF download. Results are single-run observations and should not be treated as performance guarantees.

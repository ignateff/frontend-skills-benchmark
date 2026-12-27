# Does Google Modern Web Guidance improve AI-generated frontends?

Independent experiment · December 26, 2026

[GitHub](https://github.com/ignateff) · [Setka](https://setka.ru/users/019d371e-95b8-7d43-88ae-1913eff1a1c9) · [LinkedIn](https://www.linkedin.com/in/vasiliy-ignatiev/)

DeepSeek V4.1 Flash (OpenCode Go), React + TypeScript + Vite, 300-product shop. Five matched A/B repetitions, 33 equally weighted checks per successful build. A: ordinary task. B: same task plus access to Google Modern Web Guidance and an explicit instruction to consult it. The model, starter, dependencies, evaluation and generation limits were frozen.

| Metric (4 complete pairs) | A: without | B: with |
|---|---:|---:|
| Checks passed | 93.9% | 98.5% |
| Accessibility checks | 78.1% | 96.9% |
| Mean generation time | 8:53 | 17:09 |
| Mean Go quota consumed | $0.040 | $0.079 |
| JavaScript gzip | 70.7 KiB | 71.8 KiB |
| LCP (lab) | 409 ms | 411 ms |
| Lighthouse Performance | 100 | 100 |

All assigned runs: five successful A builds, four successful B builds. B4 reached the 32,000-token response ceiling; all unmeasured checks remain missing, not zero. Functional checks passed in all nine successful builds. The native skill loader failed due to ripgrep; group B consulted the skill through direct file reads and CLI commands. This confirms consultation, not causal attribution for individual fixes.

**Conclusion:** explicit guidance helped accessibility on this task, but nearly doubled generation time and quota usage across completed pairs. We observed no performance uplift. The full experiment used approximately $0.527 in Go subscription quota, not real cash spending. One model, one task, small sample, single lab measurements and no blinded source-quality review. This is not a replication of Google's own benchmark or a claim of statistical significance.

[Original task](task.md) · [Task with guidance](task-B.md) · [Protocol](protocol.md) · [Data](data.json) · [Evidence](evidence.json) · [Google's study](https://developer.chrome.com/blog/top-10-things-ai-gets-wrong-in-web-dev)

**Supplementary retry B4-R:** 30/33 checks (6/8 accessibility), 14:05 generation, $0.071 Go quota. It does not replace failed B4 or enter the main paired averages.

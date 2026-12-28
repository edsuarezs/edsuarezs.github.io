# edwardsuarez.com

Personal site of **Edward Suarez** — DevOps & Site Reliability Engineer focused on banking production operations, Bash automation, OpenShift and Dynatrace observability.

🌐 **[edwardsuarez.com](https://edwardsuarez.com)** · 📄 [Resume (PDF)](https://edwardsuarez.com/assets/EdwardSuarezResume.pdf) · 💼 [LinkedIn](https://www.linkedin.com/in/edsuarezs/)

## Case studies

| Case | Stack |
| --- | --- |
| [Fixing about 84 deployments with one script, mid-incident](https://edwardsuarez.com/portfolio-2.html) — UST / Banco Santander | Bash, OpenShift, ConfigMaps |
| [Taking SRE from definition to two banking channels](https://edwardsuarez.com/portfolio-3.html) — Pragma / Bancolombia | Dynatrace, Golden Signals, SLI/SLO, Azure Pipelines |
| [Running chaos engineering through the pipeline](https://edwardsuarez.com/portfolio-4.html) — Pragma / Bancolombia | Azure Pipelines, Chaos Monkey, AWS |
| [Moving on-premises workloads to AWS](https://edwardsuarez.com/portfolio-1.html) — SETI | AWS, VPC, Active Directory |

## How the site is built

- Static HTML, one hand-written stylesheet (`css/style.css`) one small script (`js/app.js`), a real-time WebGL2 background film (`js/film.js`) and a simulated live signals panel (`js/signals.js`) — no framework, no build step, no video files.
- Bilingual: English at the root, Spanish in `es/`, linked with `hreflang`. Text changes must be made in both.
- Hosted on GitHub Pages with a custom domain (`CNAME`).
- SEO: canonical URLs, Open Graph cards, `schema.org` Person/ProfilePage JSON-LD, `sitemap.xml` and `llms.txt` for AI crawlers.
- Analytics: GA4 with events for resume opens, contact clicks/copies, case-study opens and outbound profile links.
- Accessible by default: skip link, semantic landmarks, keyboard-operable menu, `prefers-reduced-motion` support.

## Run locally

```bash
python -m http.server 8080
# open http://localhost:8080
```

## Contact

Open to remote DevOps, SRE and Platform Engineering roles — [contact@edwardsuarez.com](mailto:contact@edwardsuarez.com).

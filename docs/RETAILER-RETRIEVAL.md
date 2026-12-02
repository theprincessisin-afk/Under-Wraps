# Retailer retrieval evidence

On 2 December 2026 the workspace HTTPS CONNECT proxy denied retailer discovery requests and cross-origin GET probes. Curl reported origin status 000 and proxy status 403. No retailer response reached the client. Browser CORS, source HTML and server retrieval compatibility remain unverified.

| Retailer | Attempted path | Outcome |
| --- | --- | --- |
| Whitcoulls | www.whitcoulls.co.nz/it-ends-with-us-6594630 | Proxy denied. Product URL and metadata unverified. |
| Farmers | www.farmers.co.nz/beauty/fragrance/womens-fragrance/ | Discovery route denied. Product-level test still needed. |
| Kmart NZ | www.kmart.co.nz/product/8-cube-unit-white-42996408/ | Proxy denied. Product URL and metadata unverified. |
| The Warehouse | www.thewarehouse.co.nz/c/toys-baby/toys/lego | Discovery route denied. Product-level test still needed. |
| PB Tech | www.pbtech.co.nz/product/KEYLOG4200/Logitech-G213-Prodigy-RGB-Gaming-Keyboard | Proxy denied. Product URL and metadata unverified. |

Use an approved environment with outbound access to discover a current NZ product page for each retailer. Record origin response, redirects, readable metadata and browser CORS from the real app origin. Test the capture UI with each verified URL. Browser fixtures here exercise success and failure on synthetic sites only.

## Retrieval and delivery options

A local server can perform HTTP retrieval without browser CORS, but origin policies and script-rendered pages still apply. The static Spark app has no trusted application server. Public retrieval would need reviewed hosting, restricted retailer destinations, network and redirect validation, request limits and abuse controls before release.

Gemini URL Context could help with public pages; its documentation and pricing endpoints were also blocked. Free quota, supported models and coverage were not verified. Neither a silent billing-backed fallback nor a browser API key is appropriate. No Gemini integration or public proxy was added. [URL Context](https://ai.google.dev/gemini-api/docs/url-context) · [Pricing](https://ai.google.dev/gemini-api/docs/pricing)

Manual entry, photo URL, link-only inbox save and browser metadata extraction remain available. Home also accepts plain text as an editable idea. Screenshot OCR and durable photo uploads need a verified free option. Email remains a user-initiated draft or native share. Automatic delivery is not configured.

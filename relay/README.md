# Careerjet fixed-IP relay

Careerjet's API only answers calls from server IPs declared in the publisher account. GitHub Actions and
Vercel have no fixed IP, so both Khaleej Rozgar (`scraper/aggregators.ts`) and PakJobs Daily
(`proxy/api/jobs.js`) call this relay, which forwards `GET /v4/query` with the caller's Basic auth
(no key stored here).

Host: Oracle Cloud Always Free VM (shahidjabbarpk@gmail.com), reserved public IP.

Setup (once):
1. Create VM (Ubuntu, Always Free shape), paste `cloud-init.yaml` as the cloud-init script.
2. VCN security list: add ingress TCP 80 and 443 from 0.0.0.0/0.
3. Check `https://cj.<IP>.sslip.io/v4/query` returns `{"error":"missing auth"}`.
4. Careerjet publisher account: declare `<IP>` on each website's "Server IP addresses" tab.
5. GitHub secret `CAREERJET_URL=https://cj.<IP>.sslip.io/v4/query` (khaleej-rozgar), and the same
   relay URL in PakJobs `proxy/api/jobs.js` / its Vercel env.

Update relay code: copy `relay.mjs` to `/opt/careerjet-relay/` and `sudo systemctl restart careerjet-relay`.

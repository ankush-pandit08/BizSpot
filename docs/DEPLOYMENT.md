# BizSpot pilot deployment

The release stack packages Next.js, FastAPI and Caddy. Caddy publishes the web and `/api/v1/` routes on one HTTPS origin. The API and web server have no published ports. The API accepts forwarded addresses only from Caddy’s fixed address on its dedicated network. Keep Caddy as the first internet-facing proxy for this configuration.

## Rehearse on loopback

Docker Engine and Docker Compose are required. The default published addresses bind to `127.0.0.1`. To rehearse HTTPS, run from the repository root in PowerShell:

```powershell
$env:BIZSPOT_SITE_ADDRESS = 'https://localhost'
$env:BIZSPOT_ORIGIN = 'https://localhost:8443'
$env:BIZSPOT_DATA_MODE = 'snapshot'
docker compose -f compose.release.yaml -p bizspot-rehearsal up --build --wait
docker compose -f compose.release.yaml -p bizspot-rehearsal exec api python -m bizspot.staff add reviewer
$localCa = Join-Path ([IO.Path]::GetTempPath()) 'bizspot-rehearsal-ca.pem'
docker compose -f compose.release.yaml -p bizspot-rehearsal exec -T edge cat /data/caddy/pki/authorities/local/root.crt | Set-Content -Encoding ascii $localCa
$env:SSL_CERT_FILE = $localCa
& ./.venv/Scripts/python.exe -m bizspot.pilot_preflight $env:BIZSPOT_ORIGIN --snapshot-suite
Remove-Item Env:SSL_CERT_FILE
```

Run the snapshot suite while the bundled evidence meets the [freshness cutoff](DATA_SOURCES.md#audit-district-level-scoring-coverage). The CI release smoke test uses place search and staff session headers so it still runs after a snapshot expires. For a plain HTTP loopback rehearsal, leave the site address and origin at their defaults and use `--local http://127.0.0.1:8080`. To stop the rehearsal while preserving its volumes, run `docker compose -f compose.release.yaml -p bizspot-rehearsal down`.

## Launch on an approved host

Point DNS at the host and open TCP ports 80 and 443. Set these values in a private `.env.release` file, substituting the actual DNS name:

```dotenv
BIZSPOT_SITE_ADDRESS=bizspot.example.org
BIZSPOT_ORIGIN=https://bizspot.example.org
BIZSPOT_BIND_ADDRESS=0.0.0.0
BIZSPOT_HTTP_PORT=80
BIZSPOT_HTTPS_PORT=443
BIZSPOT_DATA_MODE=auto
```

Configure Overpass and tile providers approved for the expected usage. Leave `OPENROUTER_API_KEY` unset to use local extraction. Set it only in the API runtime environment to enable OpenRouter plan autofill and question routing. The street tile URL and attribution are web build arguments, so rebuild the web image when they change. If Docker reports a subnet conflict, update the API network subnet and Caddy address in Compose and the matching trust address in the API Dockerfile together.

```sh
docker compose --env-file .env.release -f compose.release.yaml -p bizspot up -d --build --wait
docker compose --env-file .env.release -f compose.release.yaml -p bizspot exec api python -m bizspot.staff add reviewer
python -m bizspot.pilot_preflight https://bizspot.example.org
```

Keep the `property_data` SQLite volume and the `edge_data` TLS volume persistent across updates. Before publishing, rehearse [property database recovery](../README.md#back-up-and-recover-the-property-store), verify rate-limit log delivery, and set platform limits for the intended traffic. Review provider permissions and complete field validation separately from the HTTPS check. See the [Caddy HTTPS guide](https://caddyserver.com/docs/automatic-https) and [forwarding behavior](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy).

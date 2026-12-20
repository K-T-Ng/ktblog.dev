# Runbook: provision production and first deploy

Owner-only. Agents have no SSH access to the VPS (see [ADR 0008](../adr/0008-single-vps-deployment-behind-cloudflare.md)).
The stack is `infra/compose.prod.yaml`; the `deploy` workflow ships it to `/opt/ktblog` on the VPS.

## 1. Create the VPS

1. In Hetzner Cloud create a server: 4 GB (CX23 or similar), Singapore, Ubuntu LTS, IPv4 + IPv6.
2. Add your personal SSH public key at creation time.

## 2. Create the deploy key

On your machine, generate a key used only by GitHub Actions:

```sh
ssh-keygen -t ed25519 -f ktblog-deploy -C "ktblog-deploy" -N ""
```

Install `ktblog-deploy.pub` as the `deploy` user's `authorized_keys` (step 3). The private key goes into the GitHub Environment (step 8); delete the local copy afterwards.

## 3. Create users

As root over SSH. `deploy` is used only by GitHub Actions; `admin` is your sudo-capable login for later steps.

```sh
adduser --disabled-password --gecos "" deploy
adduser --disabled-password --gecos "" admin
echo 'admin ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/admin && chmod 440 /etc/sudoers.d/admin
install -d -m 700 -o admin -g admin /home/admin/.ssh
cp ~/.ssh/authorized_keys /home/admin/.ssh/authorized_keys    # your personal key
chown admin:admin /home/admin/.ssh/authorized_keys
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
cat ktblog-deploy.pub > /home/deploy/.ssh/authorized_keys     # the deploy key (copy the file to the server first)
chown deploy:deploy /home/deploy/.ssh/authorized_keys
install -d -o deploy -g deploy /opt/ktblog
```

SSH hardening happens last (step 11), so steps 4–10 still run as root.

## 4. Firewall (custom SSH port, 80, 443)

Choose an uncommon SSH port in 1024–65535 (`<ssh-port>` below) and keep it out of the repo and issues. The same value must be used in `ufw`, the Hetzner Cloud Firewall, sshd (steps 4 and 11), the `DEPLOY_KNOWN_HOSTS` keyscan and the `DEPLOY_PORT` secret (step 8). sshd listens on both 22 and `<ssh-port>` until step 11 has been verified, so you cannot lock yourself out.

```sh
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow <ssh-port>/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw enable
```

Optionally also add a Hetzner Cloud Firewall with inbound rules for 22 (temporarily), `<ssh-port>`, 80 and 443. Docker publishes ports around `ufw`; only Caddy publishes ports in `compose.prod.yaml`, so 80/443 are the only exposed ones.

Make sshd listen on both ports now, so steps 8 and 9 can already use `<ssh-port>`. Ubuntu 24.04 starts SSH through a systemd socket that owns the listening ports; check that `systemctl is-active ssh.socket` prints `active`. If it does not, sshd owns the ports itself and `systemctl restart ssh` is enough.

```sh
printf 'Port 22\nPort <ssh-port>\n' > /etc/ssh/sshd_config.d/05-port.conf
systemctl daemon-reload
systemctl restart ssh.socket ssh
ss -tlnp | grep -E ':22 |:<ssh-port> '
```

Confirm that both ports are listed. Once step 3 is done, also confirm from a second terminal that `ssh -p <ssh-port> admin@<host>` works.

## 5. Unattended upgrades

```sh
apt update && apt install -y unattended-upgrades
dpkg-reconfigure -plow unattended-upgrades
```

## 6. Install Docker

Follow the official instructions for Ubuntu (Docker Engine + compose plugin): <https://docs.docker.com/engine/install/ubuntu/>. Then:

```sh
usermod -aG docker deploy
```

## 7. Cloudflare

1. Add the `ktblog.dev` zone and point the registrar nameservers to Cloudflare.
2. DNS: `A` (and `AAAA`) record `ktblog.dev` → the VPS address, proxy status **Proxied**.
3. SSL/TLS mode: **Full (strict)**. Caddy obtains its own certificate for `ktblog.dev` (only the HTTP-01 challenge works through the proxy, because Cloudflare terminates TLS; if issuance fails, create a Cloudflare Origin CA certificate and mount it in Caddy). Leave Cloudflare's "Always Use HTTPS" off until Caddy has issued its certificate, otherwise the HTTP-01 challenge is redirected and fails.

## 8. Grafana Cloud and GitHub Environment

1. In Grafana Cloud open the stack's OpenTelemetry (OTLP) connection page and copy the OTLP endpoint and instance ID; create a token with the `metrics:write`, `logs:write` and `traces:write` scopes.
2. In the GitHub repo create the Environment `production`: required reviewer = you, deployment branches = `main` only.
3. Add these Environment secrets:

| Secret | Value |
| --- | --- |
| `DEPLOY_HOST` | VPS hostname or IP |
| `DEPLOY_PORT` | `<ssh-port>` |
| `DEPLOY_USER` | `deploy` |
| `DEPLOY_SSH_KEY` | contents of `ktblog-deploy` (private key) |
| `DEPLOY_KNOWN_HOSTS` | output of `ssh-keyscan -p <ssh-port> -t ed25519 <host>` (entries look like `[<host>]:<ssh-port> ssh-ed25519 …`; `<host>` must equal `DEPLOY_HOST`), verified against the server's fingerprint in the Hetzner console |
| `DATABASE_USERNAME` | e.g. `ktblog` |
| `DATABASE_PASSWORD` | a strong random password without `'` (values are single-quoted in `.env`); PostgreSQL reads it only when the data volume is first created |
| `OAUTH_GITHUB_CLIENT_ID`, `OAUTH_GITHUB_CLIENT_SECRET` | production GitHub OAuth App (GitHub rejects secret names starting with `GITHUB_`; the deploy writes them to `.env` as `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`) (callback `https://ktblog.dev/api/auth/callback/github`) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | production Google OAuth client (callback `https://ktblog.dev/api/auth/callback/google`) |
| `ADMIN_GITHUB_USER_IDS` | comma-separated numeric GitHub user ids of the admin |
| `GRAFANA_CLOUD_OTLP_ENDPOINT` | OTLP endpoint from Grafana Cloud |
| `GRAFANA_CLOUD_INSTANCE_ID` | Grafana Cloud instance ID |
| `GRAFANA_CLOUD_API_TOKEN` | token from step 1 |

4. Container images are pulled from `ghcr.io/k-t-ng/ktblog-api` and `ktblog-web`. Make both packages public in GitHub (Package settings), or run `docker login ghcr.io` on the VPS as `deploy` with a read-only `read:packages` token.

## 9. First deploy

1. Merge to `main`; the `images` workflow publishes images tagged with the commit SHA.
2. The `deploy` workflow then waits for your approval on the `production` Environment. Approve it. You can also run it by hand from Actions → deploy → Run workflow (on `main`).
3. Verify on the VPS: `cd /opt/ktblog && docker compose -f compose.prod.yaml ps` shows all services healthy/running.
4. Open `https://ktblog.dev` and check that traces arrive in Grafana Cloud.

Rollback: re-run the `deploy` workflow from an earlier successful `images` run, or set `IMAGE_TAG` in `/opt/ktblog/.env` to an earlier SHA and run `docker compose -f compose.prod.yaml up -d`.

## 10. Backups

PostgreSQL data lives in the `postgres-data` volume on a single VPS, so back it up off the machine.

1. Enable Hetzner server backups (daily snapshots, about 20% of the server price).
2. Additionally take a logical dump every night with a script run by cron as `deploy`. As root, create the directory and the script:

```sh
install -d -o deploy -g deploy /opt/ktblog/backups
install -m 755 -o deploy -g deploy /dev/stdin /opt/ktblog/backup.sh <<'SCRIPT'
#!/bin/bash
set -euo pipefail
cd /opt/ktblog
docker compose -f compose.prod.yaml exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" ktblog' \
  | gzip > "backups/ktblog-$(date +%F).sql.gz"
SCRIPT
```

   Schedule it with `crontab -e` as `deploy`: `0 3 * * * /opt/ktblog/backup.sh`. Because of `pipefail`, a failed dump exits non-zero (cron mails or logs it); delete the partial file named in that run if one remains.
3. Copy the dumps off the server, for example to object storage.
4. Test a restore at least once, into a scratch database, never into `ktblog`:

```sh
cd /opt/ktblog
docker compose -f compose.prod.yaml exec -T postgres sh -c 'createdb -U "$POSTGRES_USER" ktblog_restore_test'
gunzip -c backups/<dump>.sql.gz | docker compose -f compose.prod.yaml exec -T postgres \
  sh -c 'psql -U "$POSTGRES_USER" -v ON_ERROR_STOP=1 ktblog_restore_test'
docker compose -f compose.prod.yaml exec -T postgres sh -c 'dropdb -U "$POSTGRES_USER" ktblog_restore_test'
```

## 11. Lock down SSH and close port 22

Last, so earlier steps keep root access. From a second terminal confirm that `ssh -p <ssh-port> admin@<host>` and `sudo -n true` work and that the `deploy` workflow succeeded in step 9. Then, as `admin`, replace the temporary port file with the final configuration:

```sh
sudo rm /etc/ssh/sshd_config.d/05-port.conf
printf 'Port <ssh-port>\nPasswordAuthentication no\nPermitRootLogin no\nKbdInteractiveAuthentication no\n' \
  | sudo tee /etc/ssh/sshd_config.d/10-hardening.conf
sudo systemctl daemon-reload
sudo systemctl restart ssh.socket ssh
sudo ss -tlnp | grep -E ':22 |:<ssh-port> '
```

Only `<ssh-port>` must be listed. Keep your current session open. In a second terminal confirm that `ssh -p <ssh-port> admin@<host>` still works, that `ssh -p <ssh-port> root@<host>` is refused, and that `ssh -p <ssh-port> -o PubkeyAuthentication=no admin@<host>` is refused. Only then close port 22:

```sh
sudo ufw delete allow 22/tcp
```

Also remove the port 22 rule from the Hetzner Cloud Firewall and confirm that port 22 is unreachable from outside.

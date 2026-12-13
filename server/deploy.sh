#!/usr/bin/env bash
# Ubuntu 22.04+. Only the files explicitly owned by this instance are managed.
set -euo pipefail
umask 027
cd -- "$(dirname -- "$0")"
fail(){ printf '%s\n' "$*" >&2; exit 1; }
usage(){
    cat <<'HELP'
sudo bash deploy.sh auth.example.com --cert /full/path/fullchain.pem /full/path/privkey.pem
sudo bash deploy.sh auth.example.com --letsencrypt [contact@example.com]
sudo bash deploy.sh PUBLIC_IPV4 --letsencrypt [contact@example.com]
--letsencrypt accepts the Let's Encrypt subscriber agreement and requests a public certificate.
Set NURSE_ADMIN_USERNAME and NURSE_ADMIN_PASSWORD_FILE for unattended initialization.
The password file must be absolute, root-owned and mode 0600.
Repeat the same command to update this installation. No other site will be replaced.
HELP
}
if [[ ${1:-} == --help ]]; then usage; exit 0; fi
[[ $EUID == 0 ]] || fail '请用 sudo 执行。'
host=${1:-}
mode=${2:-}
if [[ $mode == --cert && $# == 4 ]]; then
    cert=$3; key=$4
    for f in "$cert" "$key"; do
        [[ $f =~ ^/[a-zA-Z0-9./_-]+$ && -r $f ]] || fail '证书和密钥请使用可读取的绝对路径。'
    done
elif [[ $mode == --letsencrypt && ( $# == 2 || $# == 3 ) ]]; then
    contact=(--register-unsafely-without-email)
    if [[ $# == 3 ]]; then
        [[ $3 == *@*.* ]] || fail '请填写有效的证书联系邮箱，或省略邮箱。'
        contact=(--email "$3")
    fi
    cb=$(command -v certbot || true)
    if [[ -z $cb && -x /snap/bin/certbot ]]; then cb=/snap/bin/certbot; fi
    [[ -n $cb ]] || fail '请安装 Certbot 5.4 或更高版本。'
    version=$("$cb" --version | awk '{print $2}')
    dpkg --compare-versions "$version" ge 5.4 || fail '请更新至 Certbot 5.4 或更高版本。'
    cert=/etc/letsencrypt/live/nurseseed-auth/fullchain.pem
    key=/etc/letsencrypt/live/nurseseed-auth/privkey.pem
else
    usage; exit 1
fi
for cmd in python3 nginx openssl systemctl ss curl runuser; do
    command -v "$cmd" >/dev/null || fail "缺少 $cmd，请参考 README.md 安装前置软件。"
done
kind=$(python3 - "$host" <<'PY'
import ipaddress, re, sys
name=sys.argv[1]
if sys.version_info < (3,10): sys.exit('需要 Python 3.10 或以上。')
try:
    ip=ipaddress.IPv4Address(name)
except ValueError:
    if not re.fullmatch(r'(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}',name):
        sys.exit('请提供小写域名或独立公网 IPv4。')
    print('dns')
else:
    if not ip.is_global or ip.is_multicast: sys.exit('请使用可路由的公网 IPv4。')
    print('ip')
PY
)
appdir=/opt/nurseseed-auth
config=/etc/nurseseed
state=/var/lib/nurseseed
site=/etc/nginx/conf.d/nurseseed-auth.conf
unit=/etc/systemd/system/nurseseed-auth.service
account=nurseseed-auth
root=/var/www/nurseseed-acme
marker="# NurseSeed-auth $host $mode"
timer=/etc/systemd/system/nurseseed-cert.timer
renew=/etc/systemd/system/nurseseed-cert.service
hook=/etc/letsencrypt/renewal-hooks/deploy/nurseseed-auth
modifying=no
if [[ -f $appdir/.owner ]]; then
    [[ $(head -n1 "$appdir/.owner") == "$marker" ]] || fail '已有部署的地址或模式不同，未改动。'
    modifying=yes
fi
for f in "$site" "$unit" "$timer" "$renew"; do
    if [[ -e $f || -L $f ]]; then
        [[ $modifying == yes && ! -L $f && $(head -n1 "$f") == "$marker" ]] || fail "冲突，未替换 $f"
    fi
done
if [[ $mode == --letsencrypt && ( -e $hook || -L $hook ) ]]; then
    [[ $modifying == yes && ! -L $hook && $(sed -n '2p' "$hook") == "$marker" ]] || fail '已有同名证书钩子，未替换。'
fi
if [[ $modifying == no ]]; then
    for f in "$appdir" "$state" "$config" "$root"; do
        [[ ! -e $f && ! -L $f ]] || fail "已有其他文件或目录，未替换 $f"
    done
    if [[ $mode == --letsencrypt && -e /etc/letsencrypt/renewal/nurseseed-auth.conf ]]; then
        fail '证书名称已占用，请使用 --cert。'
    fi
    if id "$account" >/dev/null 2>&1; then fail '同名系统用户已存在。'; fi
    [[ -z $(ss -Hln 'sport = :8787') ]] || fail '应用端口 8787 已被占用。'
    if nginx -T 2>/dev/null | awk '/^[[:space:]]*server_name /{print}' | tr -d ';' | tr ' ' '\n' | grep -Fx "$host" >/dev/null; then
        fail 'Nginx 已有同名站点，请单独安排反代。'
    fi
    if [[ $kind == ip ]] && { [[ -n $(ss -Hln 'sport = :443') ]] ||
        nginx -T 2>/dev/null | grep -E '^[[:space:]]*listen[[:space:]]+([^;]*:)?443([ ;]|$)' >/dev/null; }; then
        fail '裸 IP 证书需要独立的默认 TLS 站点。443 已使用，请用域名或手动配置。'
    fi
fi
nginx -t
if [[ $modifying == no ]]; then
    install -d -m 0755 "$appdir"
    printf '%s\n' "$marker" > "$appdir/.owner"
fi
if ! id "$account" >/dev/null 2>&1; then
    useradd --system --user-group --home-dir "$state" --shell /usr/sbin/nologin "$account"
fi
install -d -o root -g "$account" -m 0750 "$config"
install -d -o "$account" -g "$account" -m 0700 "$state"
install -d -m 0755 "$appdir"/{templates,static} "$root/.well-known/acme-challenge"
# Ubuntu nginx workers must traverse the challenge directory.
chmod 0755 "$root" "$root/.well-known"
umask 022
python3 -m venv "$appdir/venv"
python="$appdir/venv/bin/python"
pip_source=()
if [[ -d wheelhouse ]]; then
    "$python" - <<'PY'
import platform, sys
if sys.version_info[:2] != (3,10) or platform.machine() != "x86_64":
    sys.exit('此包离线依赖适用于 Python 3.10 x86_64，其他环境请使用源码包。')
PY
    sha256sum --check SHA256SUMS
    pip_source=(--no-index --find-links=wheelhouse)
fi
"$python" -m pip install --disable-pip-version-check --only-binary=:all: "${pip_source[@]}" -r requirements.txt
"$python" -m pip check
"$python" -m unittest -q test_auth test_literature test_mini_code
install -m 0644 app.py storage.py literature.py mini_code.py requirements.txt "$appdir/"
install -m 0644 templates/*.html "$appdir/templates/"
install -m 0644 static/admin.css "$appdir/static/"
if [[ -s web/index.html ]]; then
    # Install only generated client assets. Keep server code, secrets and the
    # database outside the Nginx document root. Change the link as one operation.
    install -d -m 0755 "$appdir/public"
    bundle=$(mktemp -d "$appdir/client.XXXXXXXX")
    chmod 0755 "$bundle"
    install -m 0644 web/* "$bundle/"
    ln -s "$bundle" "$bundle.link"
    mv -Tf "$bundle.link" "$appdir/public/app"
fi
unset NURSE_CONFIG NURSE_DB
if [[ ! -e $config/config.json ]]; then
    password=()
    username=${NURSE_ADMIN_USERNAME:-}
    if [[ -z $username && -t 0 ]]; then
        read -r -p '设置后台账号（3 至 32 位英文、数字、点、短横线或下划线） ' username
    fi
    [[ $username =~ ^[a-zA-Z0-9._-]{3,32}$ ]] || fail '请指定有效的 NURSE_ADMIN_USERNAME。'
    if [[ -n ${NURSE_ADMIN_PASSWORD_FILE:-} ]]; then
        [[ $NURSE_ADMIN_PASSWORD_FILE == /* ]] || fail '口令文件请使用绝对路径。'
        password=(--password-file "$NURSE_ADMIN_PASSWORD_FILE")
    fi
    "$python" "$appdir/app.py" init --origin "https://$host" --username "$username" "${password[@]}"
fi
chown "root:$account" "$config/config.json"
chmod 0640 "$config/config.json"
cat > "$unit" <<UNIT
$marker
[Unit]
Description=NurseSeed phone authorization
After=network.target
[Service]
User=$account
Group=$account
WorkingDirectory=$appdir
Environment=PYTHONDONTWRITEBYTECODE=1
ExecStart=$python $appdir/app.py serve
Restart=on-failure
RestartSec=3
UMask=0077
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
ReadWritePaths=$state
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable nurseseed-auth.service
systemctl restart nurseseed-auth.service
for attempt in {1..12}; do
    if curl --noproxy '*' -fs -H "Host: $host" -H 'X-Forwarded-Proto: https' -o /dev/null http://127.0.0.1:8787/admin; then break; fi
    [[ $attempt != 12 ]] || fail '本机服务未就绪，请检查 systemctl status nurseseed-auth。'
    sleep 1
done
configure_nginx(){
    local temp backup
    temp=$(mktemp /etc/nginx/conf.d/.nurseseed-draft.XXXXXX)
    backup=''
    cat > "$temp"
    if [[ -e $site ]]; then
        backup=$(mktemp /etc/nginx/conf.d/.nurseseed-before.XXXXXX)
        cp -p -- "$site" "$backup"
    fi
    mv -f -- "$temp" "$site"
    if ! nginx -t || ! systemctl reload nginx; then
        if [[ $backup ]]; then mv -f -- "$backup" "$site"; else rm -f -- "$site"; fi
        fail 'Nginx 配置检查或重载失败，已撤销本站点改动。'
    fi
    if [[ $backup ]]; then rm -f -- "$backup"; fi
}
http_block(){
cat <<HTTP
$marker
server {
    listen 80;
    server_name $host;
    access_log off;
    error_log /dev/null crit;
    location ^~ /.well-known/acme-challenge/ { root $root; }
    location / { return 404; }
}
HTTP
}
if [[ $mode == --letsencrypt ]]; then
    if [[ ! -s $cert || ! -s $key ]]; then
        http_block | configure_nginx
        args=(-d "$host")
        if [[ $kind == ip ]]; then args=(--ip-address "$host" --preferred-profile shortlived); fi
        "$cb" certonly --webroot --webroot-path "$root" --non-interactive --agree-tos \
          --cert-name nurseseed-auth "${contact[@]}" "${args[@]}"
    fi
    # The distribution's Certbot timer can renew first. Whichever timer wins,
    # reload only for this certificate, without touching anyone else's hooks.
    mkdir -p "$(dirname "$hook")"
    printf '%s\n' '#!/bin/sh' "$marker" > "$hook"
    cat >> "$hook" <<'HOOK'
if [ "$RENEWED_LINEAGE" = /etc/letsencrypt/live/nurseseed-auth ]; then
    /usr/sbin/nginx -t && /usr/bin/systemctl reload nginx
fi
HOOK
    chmod 0755 "$hook"
    cat > "$renew" <<UNIT
$marker
[Unit]
Description=Renew NurseSeed TLS certificate
After=network-online.target
[Service]
Type=oneshot
ExecStart=$cb renew --non-interactive --cert-name nurseseed-auth --deploy-hook $hook
UNIT
    cat > "$timer" <<UNIT
$marker
[Unit]
Description=Check NurseSeed certificate twice daily
[Timer]
OnCalendar=*-*-* 03,15:00:00
RandomizedDelaySec=1800
Persistent=true
[Install]
WantedBy=timers.target
UNIT
    systemctl daemon-reload
    systemctl enable --now nurseseed-cert.timer
fi
web_block(){
    [[ -s $appdir/public/app/index.html ]] || return 0
    cat <<CLIENT
    location = / { return 302 /app/; }
    location = /app { return 301 /app/; }
    location ^~ /app/ {
        root $appdir/public;
        index index.html;
        autoindex off;
        charset utf-8;
        gzip on;
        gzip_comp_level 5;
        gzip_vary on;
        gzip_types text/css application/javascript text/javascript image/svg+xml;
        add_header Strict-Transport-Security "max-age=86400" always;
        add_header Referrer-Policy "same-origin" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header Content-Security-Policy "frame-ancestors 'none'; object-src 'none'" always;
        add_header Cache-Control "private, no-cache" always;
    }
CLIENT
}
if [[ $kind == ip ]]; then verify=(-verify_ip "$host"); listen='443 ssl default_server'
else verify=(-verify_hostname "$host"); listen='443 ssl'; fi
if nginx -V 2>&1 | grep -q -- '--with-http_v2_module'; then
    listen="$listen http2"
fi
openssl verify -untrusted "$cert" "${verify[@]}" "$cert"
{
    if [[ $mode == --letsencrypt ]]; then http_block; else printf '%s\n' "$marker"; fi
    cat <<NGINX
server {
    listen $listen;
    server_name $host;
    ssl_certificate $cert;
    ssl_certificate_key $key;
    ssl_protocols TLSv1.2 TLSv1.3;
    access_log off;
    error_log /dev/null crit;
    client_max_body_size 64k;
    add_header Strict-Transport-Security "max-age=86400" always;
    proxy_http_version 1.1;
    proxy_set_header Host \$host;
    proxy_set_header X-Forwarded-For \$remote_addr;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header Connection "";
    proxy_read_timeout 30s;
$(web_block)
    # 2 MiB image plus up to 16 KiB of multipart framing, only on this exact path.
    location = /admin/mini-code/upload {
        client_max_body_size 2064k;
        proxy_pass http://127.0.0.1:8787;
    }
    location / {
        proxy_pass http://127.0.0.1:8787;
    }
}
NGINX
} | configure_nginx
curl --noproxy '*' --resolve "$host:443:127.0.0.1" -fsS -o /dev/null "https://$host/admin"
printf '授权服务已就绪，管理入口 https://%s/admin\n' "$host"
if [[ -s $appdir/public/app/index.html ]]; then
    # nginx reload is asynchronous. The previous workers can still answer the
    # first request with the old configuration when upgrading a 1.4 installation.
    for attempt in {1..10}; do
        if curl --noproxy '*' --resolve "$host:443:127.0.0.1" -fs -o /dev/null "https://$host/app/"; then break; fi
        [[ $attempt != 10 ]] || fail '网页版入口尚未就绪，请核对 Nginx 配置。'
        sleep 1
    done
    printf '浏览器入口 https://%s/app/\n' "$host"
fi

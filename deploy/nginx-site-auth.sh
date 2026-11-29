#!/usr/bin/env bash
# Пишет /etc/nginx/snippets/shelkovitsa-site-auth.conf
# Включение: BASIC_AUTH_USER_FILE=/path/to/htpasswd
# Выключение: не задавать переменную (сниппет пустой — прод без пароля).
#
# Создать пользователя (один раз на стенде):
#   sudo apt-get install -y apache2-utils
#   sudo htpasswd -c /etc/nginx/.htpasswd-shelkovitsa team
#   # следующих пользователей: sudo htpasswd /etc/nginx/.htpasswd-shelkovitsa other

write_site_auth_snippet() {
	local snippet_dir="/etc/nginx/snippets"
	local snippet="${snippet_dir}/shelkovitsa-site-auth.conf"
	mkdir -p "$snippet_dir"

	if [[ -n "${BASIC_AUTH_USER_FILE:-}" ]]; then
		[[ -f "$BASIC_AUTH_USER_FILE" ]] || {
			echo "[nginx-site-auth] нет файла: $BASIC_AUTH_USER_FILE" >&2
			return 1
		}
		cat >"$snippet" <<EOF
# HTTP Basic Auth — закрытый стенд (BASIC_AUTH_USER_FILE)
auth_basic "Shelkovitsa (закрытый стенд)";
auth_basic_user_file ${BASIC_AUTH_USER_FILE};
add_header X-Robots-Tag "noindex, nofollow, noarchive" always;
EOF
		echo "[nginx-site-auth] Basic Auth ВКЛ → $BASIC_AUTH_USER_FILE"
	else
		cat >"$snippet" <<'EOF'
# Basic Auth выключен (не задан BASIC_AUTH_USER_FILE)
EOF
		echo "[nginx-site-auth] Basic Auth выкл"
	fi
}

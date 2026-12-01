#!/bin/sh
set -eu

: "${ICECAST_SOURCE_PASSWORD:?Set ICECAST_SOURCE_PASSWORD}"
: "${ICECAST_ADMIN_PASSWORD:?Set ICECAST_ADMIN_PASSWORD}"

if [ "${#ICECAST_SOURCE_PASSWORD}" -lt 32 ] || [ "${#ICECAST_ADMIN_PASSWORD}" -lt 32 ]; then
  echo "Icecast passwords must contain at least 32 characters." >&2
  exit 1
fi

case "${ICECAST_SOURCE_PASSWORD}${ICECAST_ADMIN_PASSWORD}" in
  *[!A-Za-z0-9_-]*)
    echo "Icecast passwords may contain only letters, numbers, underscore and hyphen." >&2
    exit 1
    ;;
esac

sed \
  -e "s/__ICECAST_SOURCE_PASSWORD__/${ICECAST_SOURCE_PASSWORD}/g" \
  -e "s/__ICECAST_ADMIN_PASSWORD__/${ICECAST_ADMIN_PASSWORD}/g" \
  /etc/icecast2/icecast.xml.template > /run/icecast.xml

mkdir -p /var/log/icecast2
touch /var/log/icecast2/access.log /var/log/icecast2/error.log
chown -R icecast2:icecast /var/log/icecast2
tail -F /var/log/icecast2/error.log >&2 &
exec icecast2 -c /run/icecast.xml

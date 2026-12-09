# تست خودکار تونل لینوکس در یک شبکهٔ مجازی (نیاز به root، iproute2، nc، curl):  sudo unshare -n bash tools/linux-tun-selftest.sh
set -e
unshare -n sleep 60 & P2=$!; sleep 0.5
ip link add v0 type veth peer name v1 netns $P2
ip addr add 10.0.0.1/24 dev v0; ip link set v0 up; ip link set lo up
nsenter -t $P2 -n sh -c 'ip addr add 10.0.0.2/24 dev v1; ip link set v1 up; ip link set lo up; ip addr add 198.51.100.9/32 dev lo; ip addr add 203.0.113.5/32 dev lo; ip route add default dev v1 2>/dev/null; (while true; do printf "HTTP/1.0 200 OK\r\n\r\nHELLO-FROM-SERVER\n" | nc -l -p 8080 -q1 2>/dev/null; done) &' &
sleep 0.5
ip route add default via 10.0.0.2 dev v0
ip route add 198.51.100.9/32 via 10.0.0.2 dev v0 2>/dev/null || true
ip route del 198.51.100.9/32 2>/dev/null || true
ip route
IWANA_TEST_NOPKEXEC=1 node "$(dirname "$0")/linux-tun-selftest.js"
kill $P2 2>/dev/null || true

#!/usr/bin/env python3
"""geoip.dat کمینه (فقط PRIVATE) برای وقتی که دانلود geoip واقعی ممکن نیست. فرمت: GeoIPList{entry=1: GeoIP{country_code=1, cidr=2: CIDR{ip=1, prefix=2}}}"""
import sys, ipaddress
def varint(n):
    out = bytearray()
    while True:
        b = n & 0x7F; n >>= 7
        if n: out.append(b | 0x80)
        else: out.append(b); return bytes(out)
def field(num, data): return varint(num << 3 | 2) + varint(len(data)) + data
def cidr(net):
    ip = net.network_address.packed
    return field(2, field(1, ip) + varint(2 << 3) + varint(net.prefixlen))
nets = ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16','172.16.0.0/12','192.0.0.0/24','192.168.0.0/16','198.18.0.0/15','224.0.0.0/4','240.0.0.0/4','::1/128','fc00::/7','fe80::/10']
geo = field(1, b'PRIVATE') + b''.join(cidr(ipaddress.ip_network(n)) for n in nets)
open(sys.argv[1], 'wb').write(field(1, geo))

// soar-client: کلاینت خط فرمان Soar (getlantern/soar، Apache-2.0) با یک SOCKS5 محلی.
// SOCKS فقط وقتی باز می‌شود که تونل واقعاً یک اتصال آزمایشی را رد کرده باشد.
package main

import (
	"context"
	"crypto/ed25519"
	"encoding/base64"
	"flag"
	"fmt"
	"io"
	"net"
	"os"
	"os/signal"
	"strings"
	"time"

	"github.com/getlantern/soar"
)

func main() {
	zone := flag.String("zone", "", "delegated zone")
	key := flag.String("key", "", "server public key (base64)")
	res := flag.String("resolvers", "", "comma-separated resolvers")
	resFile := flag.String("resolvers-file", "", "file with one resolver per line")
	listen := flag.String("listen", "127.0.0.1:18000", "SOCKS5 listen address")
	disc := flag.Bool("discovery", false, "enable resolver discovery")
	country := flag.String("country", "", "country code for discovery")
	probe := flag.String("probe", "www.gstatic.com:443", "host:port used to verify the tunnel")
	flag.Parse()
	raw, err := base64.StdEncoding.DecodeString(strings.TrimSpace(*key))
	if err != nil || len(raw) != ed25519.PublicKeySize {
		fmt.Fprintln(os.Stderr, "bad key")
		os.Exit(2)
	}
	list := *res
	if *resFile != "" {
		if b, err := os.ReadFile(*resFile); err == nil {
			list += "," + strings.ReplaceAll(string(b), "\n", ",")
		}
	}
	var rs []string
	for _, r := range strings.Split(list, ",") {
		r = strings.TrimSpace(strings.TrimSuffix(r, "\r"))
		if r == "" {
			continue
		}
		if !strings.Contains(r, ":") {
			r += ":53"
		}
		rs = append(rs, r)
	}
	c, err := soar.NewClient(soar.Config{Zone: *zone, ServerKey: ed25519.PublicKey(raw), Resolvers: rs,
		Discovery: soar.Discovery{Enabled: *disc, Country: strings.ToUpper(*country)}})
	if err != nil {
		fmt.Fprintln(os.Stderr, "client:", err)
		os.Exit(1)
	}
	defer c.Close()
	// تا وقتی تونل واقعاً کار نکرده، پورت باز نمی‌شود (برنامه از باز شدن پورت به‌عنوان «آماده» استفاده می‌کند)
	for {
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		cn, err := c.DialContext(ctx, "tcp", *probe)
		cancel()
		if err == nil {
			cn.Close()
			break
		}
		fmt.Fprintln(os.Stderr, "probe failed:", err)
		time.Sleep(2 * time.Second)
	}
	ln, err := net.Listen("tcp", *listen)
	if err != nil {
		fmt.Fprintln(os.Stderr, "listen:", err)
		os.Exit(1)
	}
	fmt.Fprintln(os.Stderr, "READY", *listen)
	go func() { sig := make(chan os.Signal, 1); signal.Notify(sig, os.Interrupt); <-sig; ln.Close(); os.Exit(0) }()
	for {
		cn, err := ln.Accept()
		if err != nil {
			return
		}
		go serve(c, cn)
	}
}

func serve(c *soar.Client, cn net.Conn) {
	defer cn.Close()
	cn.SetDeadline(time.Now().Add(15 * time.Second))
	h := make([]byte, 2)
	if _, err := io.ReadFull(cn, h); err != nil || h[0] != 5 {
		return
	}
	if _, err := io.CopyN(io.Discard, cn, int64(h[1])); err != nil {
		return
	}
	cn.Write([]byte{5, 0})
	r := make([]byte, 4)
	if _, err := io.ReadFull(cn, r); err != nil || r[0] != 5 || r[1] != 1 {
		cn.Write([]byte{5, 7, 0, 1, 0, 0, 0, 0, 0, 0})
		return
	}
	var host string
	switch r[3] {
	case 1:
		b := make([]byte, 4)
		if _, err := io.ReadFull(cn, b); err != nil {
			return
		}
		host = net.IP(b).String()
	case 4:
		b := make([]byte, 16)
		if _, err := io.ReadFull(cn, b); err != nil {
			return
		}
		host = net.IP(b).String()
	case 3:
		l := make([]byte, 1)
		if _, err := io.ReadFull(cn, l); err != nil {
			return
		}
		b := make([]byte, int(l[0]))
		if _, err := io.ReadFull(cn, b); err != nil {
			return
		}
		host = string(b)
	default:
		return
	}
	p := make([]byte, 2)
	if _, err := io.ReadFull(cn, p); err != nil {
		return
	}
	port := int(p[0])<<8 | int(p[1])
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	up, err := c.DialContext(ctx, "tcp", net.JoinHostPort(host, fmt.Sprint(port)))
	cancel()
	if err != nil {
		cn.Write([]byte{5, 5, 0, 1, 0, 0, 0, 0, 0, 0})
		return
	}
	defer up.Close()
	cn.Write([]byte{5, 0, 0, 1, 0, 0, 0, 0, 0, 0})
	cn.SetDeadline(time.Time{})
	done := make(chan struct{}, 2)
	go func() { io.Copy(up, cn); done <- struct{}{} }()
	go func() { io.Copy(cn, up); done <- struct{}{} }()
	<-done
}

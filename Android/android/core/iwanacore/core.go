// Package iwanacore: Xray-core as an Android library (gomobile bind).
// Two independent instances: a tunnel instance (fed by the VpnService TUN fd) and a test instance
// (many local HTTP inbounds, used to really test configs before connecting).
package iwanacore

import (
	"errors"
	"os"
	"strconv"
	"strings"
	"sync"
	"syscall"

	"github.com/xtls/xray-core/core"
	"github.com/xtls/xray-core/features/stats"
	"github.com/xtls/xray-core/infra/conf/serial"
	_ "github.com/xtls/xray-core/main/distro/all"
	_ "golang.org/x/mobile/bind" // gomobile bind needs this module in go.mod
)

var (
	mu       sync.Mutex
	tunInst  *core.Instance
	testInst *core.Instance
)

func build(config, assetDir string) (*core.Instance, error) {
	if assetDir != "" {
		os.Setenv("XRAY_LOCATION_ASSET", assetDir)
		os.Setenv("xray.location.asset", assetDir)
	}
	cfg, err := serial.LoadJSONConfig(strings.NewReader(config))
	if err != nil {
		return nil, err
	}
	inst, err := core.New(cfg)
	if err != nil {
		return nil, err
	}
	if err := inst.Start(); err != nil {
		inst.Close()
		return nil, err
	}
	return inst, nil
}

var tunFdNum int

// closeTunFd closes the TUN descriptor if Xray left it open. Android keeps the VPN (key icon) alive while ANY descriptor
// of the interface is open; the process used to be killed after disconnect which hid this leak. Only closes if the
// descriptor still points at a tun device (guards against closing a reused number).
func closeTunFd() {
	fd := tunFdNum
	tunFdNum = 0
	if fd <= 0 {
		return
	}
	if l, err := os.Readlink("/proc/self/fd/" + strconv.Itoa(fd)); err == nil && strings.Contains(l, "tun") {
		syscall.Close(fd)
	}
}

// Start runs the tunnel instance. tunFd is the descriptor from VpnService (ownership passes to Xray).
func Start(config, assetDir string, tunFd int) (err error) {
	defer func() {
		if r := recover(); r != nil {
			err = errors.New("xray panic")
		}
	}()
	mu.Lock()
	defer mu.Unlock()
	if tunInst != nil {
		tunInst.Close()
		tunInst = nil
	}
	tunFdNum = tunFd
	if tunFd > 0 {
		os.Setenv("XRAY_TUN_FD", strconv.Itoa(tunFd))
		os.Setenv("xray.tun.fd", strconv.Itoa(tunFd))
	}
	inst, err := build(config, assetDir)
	if err != nil {
		closeTunFd()
		return err
	}
	tunInst = inst
	return nil
}

func Stop() {
	mu.Lock()
	defer mu.Unlock()
	if tunInst != nil {
		tunInst.Close()
		tunInst = nil
	}
	closeTunFd()
	os.Unsetenv("XRAY_TUN_FD")
	os.Unsetenv("xray.tun.fd")
}

// SweepTun closes any descriptor of this process that still points at a tun device (call only after the Java-side
// ParcelFileDescriptor is closed). Android keeps the VPN key icon until every descriptor of the interface is gone.
func SweepTun() {
	ents, err := os.ReadDir("/proc/self/fd")
	if err != nil {
		return
	}
	for _, e := range ents {
		n, err := strconv.Atoi(e.Name())
		if err != nil || n < 3 {
			continue
		}
		if l, err := os.Readlink("/proc/self/fd/" + e.Name()); err == nil && (l == "/dev/tun" || l == "/dev/net/tun") {
			syscall.Close(n)
		}
	}
}

// StartTest runs the test instance (no TUN); inbounds are plain local HTTP ports.
func StartTest(config, assetDir string) (err error) {
	defer func() {
		if r := recover(); r != nil {
			err = errors.New("xray panic")
		}
	}()
	mu.Lock()
	defer mu.Unlock()
	if testInst != nil {
		testInst.Close()
		testInst = nil
	}
	inst, err := build(config, assetDir)
	if err != nil {
		return err
	}
	testInst = inst
	return nil
}

func StopTest() {
	mu.Lock()
	defer mu.Unlock()
	if testInst != nil {
		testInst.Close()
		testInst = nil
	}
}

// Running reports whether the tunnel instance is alive.
func Running() bool {
	mu.Lock()
	defer mu.Unlock()
	return tunInst != nil
}

// Stats returns "up,down" bytes of outbound "proxy" for the tunnel instance (needs stats in config).
func Stats() string {
	mu.Lock()
	defer mu.Unlock()
	if tunInst == nil {
		return "0,0"
	}
	m, _ := tunInst.GetFeature(stats.ManagerType()).(stats.Manager)
	if m == nil {
		return "0,0"
	}
	get := func(n string) int64 {
		if c := m.GetCounter(n); c != nil {
			return c.Value()
		}
		return 0
	}
	return strconv.FormatInt(get("outbound>>>proxy>>>traffic>>>uplink"), 10) + "," + strconv.FormatInt(get("outbound>>>proxy>>>traffic>>>downlink"), 10)
}

func Version() string { return core.Version() }

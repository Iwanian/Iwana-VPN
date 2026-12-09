module soarclient

go 1.25.0

require (
	github.com/getlantern/soar v0.2.3
	golang.org/x/crypto v0.52.0
	golang.org/x/sys v0.45.0
)

replace github.com/getlantern/soar => ../soar

replace golang.org/x/crypto => github.com/golang/crypto v0.52.0

replace golang.org/x/sys => github.com/golang/sys v0.45.0

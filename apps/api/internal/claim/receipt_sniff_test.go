package claim

import (
	"bytes"
	"testing"
)

// F11-TEST-13 (F11-AC-03, F11-AC-04): each of the four types matches only its own first bytes, and other content
// matches none.
func TestF11TEST13ContentMatchesOnlyItsType(t *testing.T) {
	prefixes := map[string][]byte{
		"image/jpeg":      {0xFF, 0xD8, 0xFF, 0xE0, 0, 0x10, 'J', 'F', 'I', 'F'},
		"image/png":       []byte("\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR"),
		"image/webp":      []byte("RIFF\x24\x00\x00\x00WEBPVP8 "),
		"application/pdf": []byte("%PDF-1.7\n"),
		"zip":             []byte("PK\x03\x04\x14\x00\x00\x00"),
		"html":            []byte("<!DOCTYPE html><html></html>"),
		"empty":           {},
		"pdf in text":     append(bytes.Repeat([]byte(" "), 4), []byte("%PDF-1.7")...),
	}

	for _, contentType := range []string{"image/jpeg", "image/png", "image/webp", "application/pdf"} {
		for name, prefix := range prefixes {
			if got, want := matchesType(prefix, contentType), name == contentType; got != want {
				t.Errorf("matchesType(%s, %s) = %v, want %v", name, contentType, got, want)
			}
		}
	}
}

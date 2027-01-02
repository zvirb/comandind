package main

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestHandsOutTheGameOnly(t *testing.T) {
	root := t.TempDir()
	folder := filepath.Join(root, "game")
	os.MkdirAll(folder, 0o755)
	for name, text := range map[string]string{"game/index.html": "page", "game/a.js": "code", "game/p.webp": "picture", "secret.txt": "secret"} {
		os.WriteFile(filepath.Join(root, name), []byte(text), 0o644)
	}
	serve := handler(folder)
	for _, c := range []struct {
		path, kind string
		status     int
	}{
		{"/", "text/html; charset=utf-8", 200},
		{"/a.js", "text/javascript; charset=utf-8", 200},
		{"/p.webp", "image/webp", 200},
		{"/missing.png", "text/plain; charset=utf-8", 404},
		{"/../secret.txt", "", 404},
		{"/%2e%2e/secret.txt", "", 404},
	} {
		answer := httptest.NewRecorder()
		serve.ServeHTTP(answer, httptest.NewRequest("GET", "http://localhost:4949"+c.path, nil))
		if answer.Code != c.status && !(c.status == 404 && answer.Code >= 300) {
			t.Errorf("%s: status %d", c.path, answer.Code)
		}
		if c.kind != "" && answer.Header().Get("Content-Type") != c.kind {
			t.Errorf("%s: type %q", c.path, answer.Header().Get("Content-Type"))
		}
		if c.status == 200 && answer.Header().Get("Cache-Control") != "no-store" {
			t.Errorf("%s: may be cached", c.path)
		}
		if answer.Body.String() == "secret" {
			t.Errorf("%s: left the game folder", c.path)
		}
	}
}

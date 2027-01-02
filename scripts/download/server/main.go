// The small server in the download for friends: shows the game in the folder
// beside it at http://localhost:4949 and opens the browser there.
// Only this computer can reach it, and it only hands out the game's own files.
package main

import (
	"fmt"
	"io"
	"mime"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"time"
)

// Always the same address: the browser keeps saved matches and settings per address.
const address = "localhost:4949"
const link = "http://" + address + "/"

// Windows takes these from its registry, where other programs sometimes change them;
// a browser refuses to run a script that arrives as plain text.
var types = map[string]string{
	".html":  "text/html; charset=utf-8",
	".js":    "text/javascript; charset=utf-8",
	".css":   "text/css; charset=utf-8",
	".json":  "application/json",
	".wasm":  "application/wasm",
	".svg":   "image/svg+xml",
	".png":   "image/png",
	".jpg":   "image/jpeg",
	".webp":  "image/webp",
	".mp3":   "audio/mpeg",
	".ogg":   "audio/ogg",
	".m4a":   "audio/mp4",
	".webm":  "video/webm",
	".mp4":   "video/mp4",
	".woff2": "font/woff2",
}

func main() {
	quiet := len(os.Args) > 1 && os.Args[1] == "--no-browser"
	folder, err := gameFolder()
	if err != nil {
		stop("The game files are missing. Unzip the whole download first, then start this program from the unzipped folder.")
	}
	version, _ := os.ReadFile(filepath.Join(folder, "version.json"))

	listener, err := net.Listen("tcp4", "127.0.0.1:4949")
	if err != nil {
		if running := ask(link + "version.json"); running != "" && running == string(version) {
			fmt.Println("The game is already running. Opening " + link)
			open(link, quiet)
			return
		}
		stop("Another program, perhaps an older version of this game, is using " + address + ". Close it and start this one again.")
	}
	fmt.Println("Command & Independence")
	fmt.Println()
	fmt.Println("Play at " + link + " in Chrome or Edge.")
	fmt.Println("Keep this window open while you play. Close it to stop the game.")
	go open(link, quiet)
	stop("The game stopped: " + http.Serve(listener, handler(folder)).Error())
}

// gameFolder finds the folder "game" beside this program.
func gameFolder() (string, error) {
	program, err := os.Executable()
	if err != nil {
		return "", err
	}
	folder := filepath.Join(filepath.Dir(program), "game")
	_, err = os.Stat(filepath.Join(folder, "index.html"))
	return folder, err
}

func handler(folder string) http.Handler {
	for extension, kind := range types {
		mime.AddExtensionType(extension, kind)
	}
	files := http.FileServer(http.Dir(folder))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// A newer download uses the same address, so the browser must not keep files of the old one
		w.Header().Set("Cache-Control", "no-store")
		files.ServeHTTP(w, r)
	})
}

// ask returns what the address answers, or nothing.
func ask(url string) string {
	client := http.Client{Timeout: 2 * time.Second}
	answer, err := client.Get(url)
	if err != nil {
		return ""
	}
	defer answer.Body.Close()
	text, _ := io.ReadAll(io.LimitReader(answer.Body, 1000))
	return string(text)
}

func open(url string, quiet bool) {
	if quiet {
		return
	}
	var err error
	switch runtime.GOOS {
	case "windows":
		err = exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	case "darwin":
		err = exec.Command("open", url).Start()
	default:
		err = exec.Command("xdg-open", url).Start()
	}
	if err != nil {
		fmt.Println("Open " + url + " yourself: the browser did not start.")
	}
}

// stop shows why, and waits so that the window does not vanish before it is read.
func stop(reason string) {
	fmt.Println(reason)
	fmt.Println("Press Enter to close.")
	fmt.Scanln()
	os.Exit(1)
}

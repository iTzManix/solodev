package main

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"os"

	wp "github.com/SherClockHolmes/webpush-go"
)

func main() {
	privateKey, publicKey, err := wp.GenerateVAPIDKeys()
	if err != nil {
		fmt.Fprintf(os.Stderr, "error generating VAPID keys: %v\n", err)
		os.Exit(1)
	}

	secretBytes := make([]byte, 32)
	if _, err := rand.Read(secretBytes); err != nil {
		fmt.Fprintf(os.Stderr, "error generating JOBS_API_SECRET: %v\n", err)
		os.Exit(1)
	}

	fmt.Println("VAPID_PUBLIC_KEY=" + publicKey)
	fmt.Println("VAPID_PRIVATE_KEY=" + privateKey)
	fmt.Println("JOBS_API_SECRET=" + hex.EncodeToString(secretBytes))
}

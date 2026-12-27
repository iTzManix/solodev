package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"

	"github.com/solodev/jobs/internal/modules/backup"
)

func main() {
	filePath := flag.String("file", "", "Ruta del archivo backup (.json o .json.gz)")
	dryRun := flag.Bool("dry-run", true, "Solo validar e imprimir el plan topológico sin modificar datos")
	flag.Parse()

	if *filePath == "" {
		fmt.Fprintln(os.Stderr, "Uso: go run ./cmd/restore-backup --file <backup.json|backup.json.gz> [--dry-run=true]")
		os.Exit(1)
	}

	raw, err := os.ReadFile(*filePath)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error leyendo %s: %v\n", *filePath, err)
		os.Exit(1)
	}

	parsed, err := backup.ParseBackupArchive(raw)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Backup inválido: %v\n", err)
		os.Exit(1)
	}

	plan := backup.BuildRestorePlan(parsed)
	out, err := json.MarshalIndent(plan, "", "  ")
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error serializando plan: %v\n", err)
		os.Exit(1)
	}
	fmt.Println(string(out))

	if *dryRun {
		fmt.Fprintf(os.Stderr, "OK (dry-run): %d usuario(s), %d filas validadas en orden topológico seguro.\n", plan.TotalUsers, plan.TotalRows)
		return
	}

	fmt.Fprintln(os.Stderr, "Por seguridad, la escritura directa en producción debe ejecutarse explícitamente con psql/Data API sobre el plan validado arriba.")
}

package backup

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"io"
	"sort"
)

// TopologicalTableOrder defines FK-safe insertion order across all user tables.
var TopologicalTableOrder = []string{
	"profiles",
	"life_categories",
	"cycles",
	"cycle_goals",
	"boards",
	"board_columns",
	"tasks",
	"checklist_items",
	"schedule_blocks",
	"schedule_exceptions",
	"habits",
	"habit_logs",
	"daily_checkins",
	"reminders",
	"shopping_lists",
	"shopping_items",
	"exercises",
	"workout_sessions",
	"workout_sets",
	"fitness_goals",
	"body_metrics",
	"accounts",
	"money_categories",
	"ventures",
	"subscriptions",
	"transactions",
	"budgets",
	"purchase_cooldowns",
	"books",
	"reading_sessions",
	"book_notes",
	"journal_entries",
	"meditation_sessions",
	"diet_plans",
	"foods",
	"food_servings",
	"recipes",
	"recipe_ingredients",
	"meal_plan_entries",
	"meal_logs",
	"food_swaps",
	"water_logs",
}

// ParsedUser holds a single user's normalized table rows from an export or backup archive.
type ParsedUser struct {
	OwnerID     string
	DisplayName string
	Tables      map[string][]json.RawMessage
}

// ParsedBackup represents a validated solodev-export-v1 or solodev-backup-v1 archive.
type ParsedBackup struct {
	SchemaVersion string
	ExportedAt    string
	Compressed    bool
	Users         []ParsedUser
}

// TableRestoreStep describes one ordered table load in a restore plan.
type TableRestoreStep struct {
	Order int    `json:"order"`
	Table string `json:"table"`
	Rows  int    `json:"rows"`
}

// UserRestorePlan summarizes the ordered restore steps for one user.
type UserRestorePlan struct {
	OwnerID     string             `json:"owner_id"`
	DisplayName string             `json:"display_name"`
	TotalRows   int                `json:"total_rows"`
	Steps       []TableRestoreStep `json:"steps"`
}

// RestorePlan is the dry-run or execution plan generated from a backup archive.
type RestorePlan struct {
	SchemaVersion string            `json:"schema_version"`
	ExportedAt    string            `json:"exported_at"`
	Compressed    bool              `json:"compressed"`
	TotalUsers    int               `json:"total_users"`
	TotalRows     int               `json:"total_rows"`
	Users         []UserRestorePlan `json:"users"`
}

type rawArchive struct {
	SchemaVersion string                       `json:"schema_version"`
	ExportedAt    string                       `json:"exported_at"`
	OwnerID       string                       `json:"owner_id"`
	Tables        map[string][]json.RawMessage `json:"tables"`
	Users         []struct {
		OwnerID     string                       `json:"owner_id"`
		DisplayName string                       `json:"display_name"`
		Tables      map[string][]json.RawMessage `json:"tables"`
	} `json:"users"`
}

// ParseBackupArchive parses either plain JSON or gzipped JSON (detecting 0x1f 0x8b magic bytes)
// for both single-user exports (solodev-export-v1) and multi-user backups (solodev-backup-v1).
func ParseBackupArchive(raw []byte) (ParsedBackup, error) {
	if len(raw) == 0 {
		return ParsedBackup{}, fmt.Errorf("backup archive is empty")
	}

	compressed := len(raw) >= 2 && raw[0] == 0x1f && raw[1] == 0x8b
	jsonBytes := raw
	if compressed {
		zr, err := gzip.NewReader(bytes.NewReader(raw))
		if err != nil {
			return ParsedBackup{}, fmt.Errorf("open gzip backup: %w", err)
		}
		decompressed, err := io.ReadAll(io.LimitReader(zr, 128<<20))
		closeErr := zr.Close()
		if err != nil {
			return ParsedBackup{}, fmt.Errorf("read gzip backup: %w", err)
		}
		if closeErr != nil {
			return ParsedBackup{}, fmt.Errorf("close gzip backup: %w", closeErr)
		}
		jsonBytes = decompressed
	}

	var env rawArchive
	if err := json.Unmarshal(jsonBytes, &env); err != nil {
		return ParsedBackup{}, fmt.Errorf("decode backup json: %w", err)
	}

	out := ParsedBackup{
		SchemaVersion: env.SchemaVersion,
		ExportedAt:    env.ExportedAt,
		Compressed:    compressed,
	}

	switch env.SchemaVersion {
	case "solodev-export-v1":
		if env.Tables == nil {
			return ParsedBackup{}, fmt.Errorf("solodev-export-v1 missing tables object")
		}
		out.Users = []ParsedUser{
			{
				OwnerID:     env.OwnerID,
				DisplayName: extractProfileDisplayName(env.Tables["profiles"]),
				Tables:      env.Tables,
			},
		}
	case "solodev-backup-v1":
		for _, u := range env.Users {
			tables := u.Tables
			if tables == nil {
				tables = map[string][]json.RawMessage{}
			}
			out.Users = append(out.Users, ParsedUser{
				OwnerID:     u.OwnerID,
				DisplayName: u.DisplayName,
				Tables:      tables,
			})
		}
	default:
		return ParsedBackup{}, fmt.Errorf("unsupported schema_version: %q", env.SchemaVersion)
	}

	return out, nil
}

// BuildRestorePlan produces an FK-safe topological load order summary without mutating any database.
func BuildRestorePlan(parsed ParsedBackup) RestorePlan {
	known := make(map[string]struct{}, len(TopologicalTableOrder))
	for _, t := range TopologicalTableOrder {
		known[t] = struct{}{}
	}

	plan := RestorePlan{
		SchemaVersion: parsed.SchemaVersion,
		ExportedAt:    parsed.ExportedAt,
		Compressed:    parsed.Compressed,
		TotalUsers:    len(parsed.Users),
		Users:         make([]UserRestorePlan, 0, len(parsed.Users)),
	}

	for _, u := range parsed.Users {
		uPlan := UserRestorePlan{
			OwnerID:     u.OwnerID,
			DisplayName: u.DisplayName,
		}
		order := 1
		for _, table := range TopologicalTableOrder {
			rows := len(u.Tables[table])
			if rows == 0 {
				continue
			}
			uPlan.Steps = append(uPlan.Steps, TableRestoreStep{
				Order: order,
				Table: table,
				Rows:  rows,
			})
			uPlan.TotalRows += rows
			order++
		}

		// Include any future tables deterministically at the end
		extra := make([]string, 0)
		for t, rows := range u.Tables {
			if _, ok := known[t]; !ok && len(rows) > 0 {
				extra = append(extra, t)
			}
		}
		sort.Strings(extra)
		for _, t := range extra {
			rows := len(u.Tables[t])
			uPlan.Steps = append(uPlan.Steps, TableRestoreStep{
				Order: order,
				Table: t,
				Rows:  rows,
			})
			uPlan.TotalRows += rows
			order++
		}

		plan.TotalRows += uPlan.TotalRows
		plan.Users = append(plan.Users, uPlan)
	}

	return plan
}

func extractProfileDisplayName(profiles []json.RawMessage) string {
	if len(profiles) == 0 {
		return ""
	}
	var p struct {
		DisplayName string `json:"display_name"`
	}
	if err := json.Unmarshal(profiles[0], &p); err != nil {
		return ""
	}
	return p.DisplayName
}

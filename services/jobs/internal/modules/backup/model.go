package backup

// BackupEvent is the EventBridge Scheduler / manual invocation payload for weekly-backup.
type BackupEvent struct {
	DryRun bool `json:"dry_run,omitempty"`
}

// BackupSummary summarizes a single weekly-backup execution.
type BackupSummary struct {
	DryRun     bool   `json:"dry_run"`
	Bucket     string `json:"bucket"`
	Key        string `json:"key"`
	RawBytes   int    `json:"raw_bytes"`
	GzipBytes  int    `json:"gzip_bytes"`
	UsersCount int    `json:"users_count"`
	Uploaded   bool   `json:"uploaded"`
}

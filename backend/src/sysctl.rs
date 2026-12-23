use crate::model::{CommandOutcome, SysctlItem};

/// Map a sysctl key (net.ipv4.tcp_*) to its procfs path (/proc/sys/net/ipv4/tcp_*).
pub fn key_to_proc_path(key: &str) -> String {
    format!("/proc/sys/{}", key.trim().replace('.', "/"))
}

/// Native Rust equivalent of `sysctl -p <file>`:
/// parse `key = value` lines (skip comments/empty lines) and write values to /proc/sys.
pub async fn apply_file(file: &str) -> Vec<CommandOutcome> {
    let mut out = Vec::new();
    let content = match tokio::fs::read_to_string(file).await {
        Ok(c) => c,
        Err(e) => {
            out.push(CommandOutcome {
                name: format!("sysctl read {file}"),
                executed: false,
                success: false,
                detail: e.to_string(),
            });
            return out;
        }
    };
    for line in content.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') || line.starts_with(';') {
            continue;
        }
        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        let key = key.trim().to_string();
        if key.is_empty() || key.contains('\'') || key.len() > 120 {
            continue;
        }
        let value = value.trim().to_string();
        let path = key_to_proc_path(&key);
        match tokio::fs::write(&path, format!("{value}\n").as_bytes()).await {
            Ok(()) => out.push(CommandOutcome {
                name: format!("sysctl {key}"),
                executed: true,
                success: true,
                detail: format!("{path} <- {value}"),
            }),
            Err(e) => out.push(CommandOutcome {
                name: format!("sysctl {key}"),
                executed: true,
                success: false,
                detail: format!("{path}: {e}"),
            }),
        }
    }
    out
}

/// Native Rust equivalent of `sysctl -n <key>` for UI display.
pub async fn read_values(file: &str) -> Vec<SysctlItem> {
    let mut items = Vec::new();
    let Ok(content) = tokio::fs::read_to_string(file).await else {
        return items;
    };
    for line in content.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') || line.starts_with(';') {
            continue;
        }
        let Some((key, _)) = line.split_once('=') else {
            continue;
        };
        let key = key.trim().to_string();
        if key.is_empty() || key.len() > 120 {
            continue;
        }
        let value = tokio::fs::read_to_string(key_to_proc_path(&key))
            .await
            .map(|s| s.trim().replace('\t', " "))
            .unwrap_or_default();
        items.push(SysctlItem { name: key, value });
    }
    items
}

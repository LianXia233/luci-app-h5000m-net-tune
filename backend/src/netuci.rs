use crate::model::CommandOutcome;
use std::path::Path;

/// Pure Rust reader/writer for network.globals.packet_steering in /etc/config/network.
/// Semantics mirror `uci -q get network.@globals[0].packet_steering` and
/// `uci set network.globals.packet_steering=1 && uci commit network`.
const NETWORK_UCI: &str = "/etc/config/network";

pub fn parse_packet_steering(text: &str) -> String {
    let mut in_globals = false;
    for line in text.lines() {
        let t = line.trim();
        if t.starts_with("config ") {
            let rest = t.trim_start_matches("config ").trim();
            let first = rest.split_whitespace().next().unwrap_or("");
            in_globals = first == "globals";
            continue;
        }
        if !in_globals || t.is_empty() || t.starts_with('#') {
            continue;
        }
        if let Some(rest) = t.strip_prefix("option packet_steering") {
            let raw = rest.trim().trim_matches('\'').trim_matches('"');
            return raw.to_string();
        }
    }
    String::new()
}

pub fn set_packet_steering_one(text: &str) -> String {
    let mut out_lines: Vec<String> = Vec::new();
    let mut in_globals = false;
    let mut replaced = false;
    let mut found_globals = false;

    for line in text.lines() {
        let t = line.trim();
        if t.starts_with("config ") {
            if in_globals && !replaced {
                out_lines.push("\toption packet_steering '1'".to_string());
            }
            in_globals = false;
            let rest = t.trim_start_matches("config ").trim();
            let first = rest.split_whitespace().next().unwrap_or("");
            if first == "globals" {
                in_globals = true;
                found_globals = true;
                out_lines.push(line.to_string());
                out_lines.push("\toption packet_steering '1'".to_string());
                replaced = true;
                continue;
            }
            out_lines.push(line.to_string());
            continue;
        }
        if in_globals {
            if t.starts_with("option packet_steering") {
                if !replaced {
                    out_lines.push("\toption packet_steering '1'".to_string());
                    replaced = true;
                }
                continue;
            }
        }
        out_lines.push(line.to_string());
    }
    if in_globals && !replaced {
        out_lines.push("\toption packet_steering '1'".to_string());
    }
    if !found_globals {
        if !out_lines.last().map(|l| l.trim().is_empty()).unwrap_or(true) {
            out_lines.push(String::new());
        }
        out_lines.push("config globals".to_string());
        out_lines.push("\toption packet_steering '1'".to_string());
    }
    format!("{}\n", out_lines.join("\n").trim_end_matches('\n')).replace("\r\n", "\n")
}

pub async fn get_packet_steering() -> String {
    tokio::fs::read_to_string(NETWORK_UCI)
        .await
        .map(|t| parse_packet_steering(&t))
        .unwrap_or_default()
}

pub async fn ensure_packet_steering_enabled() -> Vec<CommandOutcome> {
    let mut results = Vec::new();
    let text = match tokio::fs::read_to_string(NETWORK_UCI).await {
        Ok(t) => t,
        Err(e) => {
            results.push(CommandOutcome {
                name: "uci set packet_steering".into(),
                executed: false,
                success: false,
                detail: format!("read {NETWORK_UCI}: {e}"),
            });
            return results;
        }
    };
    if parse_packet_steering(&text).trim() == "1" {
        return results; // Already 1, matches original `if ... != '1'` guard.
    }
    let _ = tokio::fs::write(format!("{NETWORK_UCI}.h5000m-net-tune.bak"), text.as_bytes()).await;
    let updated = set_packet_steering_one(&text);
    let tmp = format!("{NETWORK_UCI}.tmp.h5000m-net-tune.{}", std::process::id());
    let w = tokio::fs::write(&tmp, updated.as_bytes()).await;
    match w {
        Ok(()) => {
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let _ = tokio::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o644)).await;
            }
            match tokio::fs::rename(&tmp, NETWORK_UCI).await {
                Ok(()) => results.push(CommandOutcome {
                    name: "uci set+commit packet_steering=1".into(),
                    executed: true,
                    success: true,
                    detail: "network.globals.packet_steering set to 1 (atomic write)".into(),
                }),
                Err(e) => results.push(CommandOutcome {
                    name: "uci commit network".into(),
                    executed: false,
                    success: false,
                    detail: e.to_string(),
                }),
            }
        }
        Err(e) => results.push(CommandOutcome {
            name: "uci set packet_steering".into(),
            executed: false,
            success: false,
            detail: e.to_string(),
        }),
    }
    if !Path::new(NETWORK_UCI).exists() {
        results.push(CommandOutcome {
            name: "network uci verify".into(),
            executed: false,
            success: false,
            detail: "missing /etc/config/network after write".into(),
        });
    }
    results
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn packet_steering_preserve_other_sections() {
        let src = "config interface 'lan'\n\toption proto 'static'\n\toption packet_steering '0'\n\nconfig globals\n\toption ula_prefix 'auto'\n";
        assert_eq!(parse_packet_steering(src), "");
        let out = set_packet_steering_one(src);
        assert_eq!(parse_packet_steering(&out), "1");
        assert!(out.contains("config interface 'lan'"));
        assert!(out.contains("\toption packet_steering '0'"));
        assert!(out.contains("\toption ula_prefix 'auto'"));

        let src2 = "config globals 'globals'\n\toption packet_steering '0'\n";
        assert_eq!(parse_packet_steering(src2), "0");
        let out2 = set_packet_steering_one(src2);
        assert_eq!(parse_packet_steering(&out2), "1");
        assert_eq!(out2.matches("option packet_steering").count(), 1);

        let src3 = "config interface 'wan'\n\toption proto 'dhcp'\n";
        let out3 = set_packet_steering_one(src3);
        assert_eq!(parse_packet_steering(&out3), "1");
        assert!(out3.contains("config interface 'wan'"));
    }
}

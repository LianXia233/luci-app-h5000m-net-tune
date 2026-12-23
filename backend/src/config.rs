use crate::model::{IrqRule, TuneConfig};
use std::collections::BTreeSet;

pub const UCI_PATH: &str = "/etc/config/h5000m_net_tune";

/// Defaults identical to the original /etc/init.d/h5000m-net-tune apply_tune().
pub fn default_config() -> TuneConfig {
    TuneConfig {
        packet_steering: true,
        sysctl_enabled: true,
        sysctl_file: "/etc/sysctl.d/99-h5000m-stability.conf".to_string(),
        log_tag: "h5000m-net-tune".to_string(),
        rules: vec![
            IrqRule {
                enabled: true,
                label: "USB xHCI (5G NCM)".to_string(),
                pattern: "xhci-hcd:".to_string(),
                cpus: "1".to_string(),
            },
            IrqRule {
                enabled: true,
                label: "Wi-Fi mt7996e".to_string(),
                pattern: "mt7996e".to_string(),
                cpus: "2".to_string(),
            },
            IrqRule {
                enabled: true,
                label: "Ethernet 15100000.ethernet".to_string(),
                pattern: "15100000.ethernet".to_string(),
                cpus: "3".to_string(),
            },
            IrqRule {
                enabled: true,
                label: "eMMC 11230000.mmc".to_string(),
                pattern: "11230000.mmc".to_string(),
                cpus: "3".to_string(),
            },
        ],
    }
}

/// Valid Linux cpulist syntax such as "1", "0-3" or "0,2-3".
pub fn valid_cpulist(s: &str) -> bool {
    let s = s.trim();
    if s.is_empty() || s.len() > 64 {
        return false;
    }
    let bytes = s.as_bytes();
    if !bytes.iter().all(|b| b.is_ascii_digit() || *b == b',' || *b == b'-') {
        return false;
    }
    for part in s.split(',') {
        if part.is_empty() {
            return false;
        }
        let dash = part.matches('-').count();
        if dash > 1 || part.starts_with('-') || part.ends_with('-') {
            return false;
        }
    }
    true
}

/// Expand a cpulist into a set for order/format-independent comparison.
pub fn cpulist_to_set(s: &str) -> Option<BTreeSet<u32>> {
    if !valid_cpulist(s) {
        return None;
    }
    let mut set = BTreeSet::new();
    for part in s.trim().split(',') {
        if let Some((a, b)) = part.split_once('-') {
            let start: u32 = a.parse().ok()?;
            let end: u32 = b.parse().ok()?;
            if start > end || end - start > 4096 {
                return None;
            }
            for n in start..=end {
                set.insert(n);
            }
        } else {
            set.insert(part.parse().ok()?);
        }
    }
    Some(set)
}

fn clean_token(s: &str) -> String {
    s.replace(['\r', '\n', '\''], " ").trim().to_string()
}

pub fn validate(cfg: &TuneConfig) -> Result<(), String> {
    if cfg.rules.len() > 64 {
        return Err("rules count exceeds limit (64)".into());
    }
    if !cfg.sysctl_file.starts_with('/') || cfg.sysctl_file.contains('\'') || cfg.sysctl_file.contains('\n') {
        return Err("sysctl_file must be an absolute path".into());
    }
    if cfg.sysctl_file.len() > 200 {
        return Err("sysctl_file path too long".into());
    }
    if clean_token(&cfg.log_tag).is_empty() {
        return Err("log_tag must not be empty".into());
    }
    for (idx, r) in cfg.rules.iter().enumerate() {
        if r.pattern.trim().is_empty() || r.pattern.len() > 128 || r.pattern.contains('\'') {
            return Err(format!("rule #{idx}: invalid pattern"));
        }
        if !valid_cpulist(&r.cpus) {
            return Err(format!("rule #{idx}: invalid cpus cpulist '{}'", r.cpus));
        }
    }
    Ok(())
}

fn unquote(raw: &str) -> String {
    let t = raw.trim();
    if t.len() >= 2 && ((t.starts_with('\'') && t.ends_with('\'')) || (t.starts_with('"') && t.ends_with('"'))) {
        t[1..t.len() - 1].to_string()
    } else {
        t.to_string()
    }
}

fn parse_bool(v: &str, default: bool) -> bool {
    match v.trim() {
        "1" | "true" | "on" | "yes" => true,
        "0" | "false" | "off" | "no" => false,
        _ => default,
    }
}

/// Parse our UCI file format (config tune 'global' + config rule sections).
pub fn parse_uci(text: &str) -> Option<TuneConfig> {
    let mut cfg = TuneConfig {
        packet_steering: true,
        sysctl_enabled: true,
        sysctl_file: "/etc/sysctl.d/99-h5000m-stability.conf".to_string(),
        log_tag: "h5000m-net-tune".to_string(),
        rules: Vec::new(),
    };
    let mut in_global = false;
    let mut cur_rule: Option<IrqRule> = None;
    let mut saw_global = false;

    for line in text.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        if let Some(rest) = line.strip_prefix("config ") {
            if let Some(r) = cur_rule.take() {
                cfg.rules.push(r);
            }
            let tokens: Vec<&str> = rest.split_whitespace().collect();
            match tokens.first().copied() {
                Some("rule") => {
                    in_global = false;
                    cur_rule = Some(IrqRule {
                        enabled: true,
                        label: String::new(),
                        pattern: String::new(),
                        cpus: String::new(),
                    });
                }
                _ => {
                    in_global = true;
                    saw_global = true;
                }
            }
            let _ = tokens;
            continue;
        }
        if let Some(rest) = line.strip_prefix("option ") {
            let mut kv = rest.splitn(2, char::is_whitespace);
            let key = kv.next().unwrap_or("").trim();
            let val = unquote(kv.next().unwrap_or(""));
            if in_global {
                match key {
                    "packet_steering" => cfg.packet_steering = parse_bool(&val, true),
                    "sysctl_enabled" => cfg.sysctl_enabled = parse_bool(&val, true),
                    "sysctl_file" => cfg.sysctl_file = val,
                    "log_tag" => cfg.log_tag = val,
                    _ => {}
                }
            } else if let Some(r) = cur_rule.as_mut() {
                match key {
                    "enabled" => r.enabled = parse_bool(&val, true),
                    "label" => r.label = val,
                    "pattern" => r.pattern = val,
                    "cpus" => r.cpus = val,
                    _ => {}
                }
            }
        }
    }
    if let Some(r) = cur_rule.take() {
        cfg.rules.push(r);
    }
    if !saw_global {
        return None;
    }
    cfg.sysctl_file = clean_token(&cfg.sysctl_file);
    cfg.log_tag = clean_token(&cfg.log_tag);
    Some(cfg)
}

pub fn render_uci(cfg: &TuneConfig) -> String {
    let b = |v: bool| if v { '1' } else { '0' };
    let mut out = String::new();
    out.push_str("config tune 'global'\n");
    out.push_str(&format!("\toption packet_steering '{}'\n", b(cfg.packet_steering)));
    out.push_str(&format!("\toption sysctl_enabled '{}'\n", b(cfg.sysctl_enabled)));
    out.push_str(&format!("\toption sysctl_file '{}'\n", clean_token(&cfg.sysctl_file)));
    out.push_str(&format!("\toption log_tag '{}'\n\n", clean_token(&cfg.log_tag)));
    for r in &cfg.rules {
        out.push_str("config rule\n");
        out.push_str(&format!("\toption enabled '{}'\n", b(r.enabled)));
        out.push_str(&format!("\toption label '{}'\n", clean_token(&r.label)));
        out.push_str(&format!("\toption pattern '{}'\n", clean_token(&r.pattern)));
        out.push_str(&format!("\toption cpus '{}'\n\n", clean_token(&r.cpus)));
    }
    // Enforce LF line endings explicitly.
    out.replace("\r\n", "\n")
}

pub async fn load() -> (TuneConfig, &'static str) {
    match tokio::fs::read_to_string(UCI_PATH).await {
        Ok(text) => match parse_uci(&text) {
            Some(cfg) if validate(&cfg).is_ok() => (cfg, "uci"),
            _ => (default_config(), "default_fallback"),
        },
        Err(_) => (default_config(), "default"),
    }
}

pub async fn save(cfg: &TuneConfig) -> Result<(), String> {
    validate(cfg)?;
    if let Ok(old) = tokio::fs::read(UCI_PATH).await {
        let _ = tokio::fs::write(format!("{}.bak", UCI_PATH), old).await;
    }
    let content = render_uci(cfg);
    let tmp = format!("{}.tmp.{}", UCI_PATH, std::process::id());
    tokio::fs::write(&tmp, content.as_bytes())
        .await
        .map_err(|e| format!("write {} failed: {e}", tmp))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = tokio::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o644)).await;
    }
    tokio::fs::rename(&tmp, UCI_PATH).await.map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        format!("rename {} -> {} failed: {e}", tmp, UCI_PATH)
    })?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_matches_original_and_roundtrips() {
        let d = default_config();
        assert!(validate(&d).is_ok());
        assert_eq!(d.rules.len(), 4);
        assert_eq!(d.rules[0].pattern, "xhci-hcd:");
        assert_eq!(d.rules[0].cpus, "1");
        assert_eq!(d.rules[1].pattern, "mt7996e");
        assert_eq!(d.rules[1].cpus, "2");
        assert_eq!(d.rules[2].cpus, "3");
        assert_eq!(d.rules[3].pattern, "11230000.mmc");
        let text = render_uci(&d);
        assert!(!text.contains('\r'));
        let back = parse_uci(&text).expect("parse back");
        assert_eq!(back.rules.len(), 4);
        assert_eq!(back.sysctl_file, d.sysctl_file);
        assert_eq!(back.rules[1].cpus, "2");
        assert_eq!(back.packet_steering, true);
    }

    #[test]
    fn cpulist_validation_and_sets() {
        assert!(valid_cpulist("2"));
        assert!(valid_cpulist("0-3"));
        assert!(valid_cpulist("0,2-3"));
        assert!(!valid_cpulist(""));
        assert!(!valid_cpulist("abc"));
        assert!(!valid_cpulist("2;id"));
        assert_eq!(cpulist_to_set("0-3"), cpulist_to_set("0,1,2,3"));
        assert_ne!(cpulist_to_set("2"), cpulist_to_set("0-3"));
    }
}

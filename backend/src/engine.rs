use crate::logger;
use crate::model::{ApplyReport, CommandOutcome, RuleApplyResult, TuneConfig};
use crate::netuci;
use crate::procfs::{parse_interrupts, unix_time, write_and_verify};
use crate::sysctl;
use regex::Regex;
use std::process::Stdio;
use tokio::process::Command;
use tokio::time::{timeout, Duration};

const LOG_MESSAGE: &str = "Applied IRQ affinity + packet steering + TCP sysctl stability tune";

async fn run_cmd(name: &str, program: &str, args: &[&str], timeout_secs: u64) -> CommandOutcome {
    let fut = Command::new(program)
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .output();
    match timeout(Duration::from_secs(timeout_secs), fut).await {
        Ok(Ok(out)) => CommandOutcome {
            name: name.to_string(),
            executed: true,
            success: out.status.success(),
            detail: String::from_utf8_lossy(&out.stdout)
                .lines()
                .chain(String::from_utf8_lossy(&out.stderr).lines())
                .map(str::trim)
                .filter(|l| !l.is_empty())
                .take(6)
                .collect::<Vec<_>>()
                .join("; ")
                .chars()
                .take(400)
                .collect(),
        },
        Ok(Err(e)) => CommandOutcome {
            name: name.to_string(),
            executed: false,
            success: false,
            detail: format!("spawn failed: {e}"),
        },
        Err(_) => CommandOutcome {
            name: name.to_string(),
            executed: true,
            success: false,
            detail: format!("timeout after {timeout_secs}s"),
        },
    }
}

fn is_executable(path: &str) -> bool {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::metadata(path)
            .map(|m| m.is_file() && (m.permissions().mode() & 0o111 != 0))
            .unwrap_or(false)
    }
    #[cfg(not(unix))]
    {
        std::path::Path::new(path).is_file()
    }
}

/// Reproduce the original apply_tune() order and commands, collecting structured diagnostics.
pub async fn apply(cfg: &TuneConfig) -> ApplyReport {
    let mut rules_report = Vec::new();

    for rule in cfg.rules.iter().filter(|r| r.enabled) {
        // Original awk matched against the whole line ($0) of /proc/interrupts.
        let text = crate::procfs::read_proc_interrupts().await;
        let raw_irqs = parse_interrupts(&text);
        let (regex, fallback) = match Regex::new(&rule.pattern) {
            Ok(re) => (Some(re), false),
            Err(_) => (None, true),
        };
        let matched_irqs: Vec<u32> = raw_irqs
            .iter()
            .filter(|ir| match &regex {
                Some(re) => re.is_match(&ir.raw),
                None => ir.raw.contains(&rule.pattern),
            })
            .map(|ir| ir.irq)
            .collect();

        let mut results = Vec::new();
        for irq in &matched_irqs {
            let smp_path = format!("/proc/irq/{irq}/smp_affinity_list");
            if tokio::fs::metadata(&smp_path).await.is_ok() {
                results.push(write_and_verify(*irq, &rule.cpus).await);
            }
        }
        rules_report.push(RuleApplyResult {
            label: rule.label.clone(),
            pattern: rule.pattern.clone(),
            target_cpus: rule.cpus.clone(),
            pattern_fallback: fallback,
            matched_irqs,
            results,
        });
    }

    // Native packet steering block (same semantic as uci set/commit + reload script).
    let mut steering = Vec::new();
    if cfg.packet_steering {
        if netuci::get_packet_steering().await.trim() != "1" {
            steering.extend(netuci::ensure_packet_steering_enabled().await);
        }
        if is_executable("/etc/init.d/packet_steering") {
            steering.push(run_cmd("packet_steering reload", "/etc/init.d/packet_steering", &["reload"], 30).await);
        }
    }

    // sysctl block: native Rust write to /proc/sys when the configured file exists.
    let mut sysctl_report = Vec::new();
    if cfg.sysctl_enabled && tokio::fs::metadata(&cfg.sysctl_file).await.is_ok() {
        sysctl_report = sysctl::apply_file(&cfg.sysctl_file).await;
    }

    // syslog message with original tag and text.
    let log_tag = if cfg.log_tag.trim().is_empty() {
        "h5000m-net-tune".to_string()
    } else {
        cfg.log_tag.clone()
    };
    let logger = Some(logger::write_log(&log_tag, LOG_MESSAGE).await);

    let writes_ok = rules_report.iter().all(|r| r.results.iter().all(|w| w.write_ok));
    let cmds_ok = steering.iter().all(|c| c.success) && sysctl_report.iter().all(|c| c.success);

    ApplyReport {
        ok: writes_ok && cmds_ok,
        unix_time: unix_time(),
        rules: rules_report,
        steering,
        sysctl: sysctl_report,
        logger,
    }
}

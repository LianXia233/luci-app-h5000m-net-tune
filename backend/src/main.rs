//! Rust/Tokio backend for luci-app-h5000m-net-tune.
//!
//! Exposed to LuCI through `fs.exec('/usr/sbin/h5000m-net-tune', [ ... ])` (rpcd file.exec,
//! authorized by rpcd ACL). Every business outcome prints a single-line JSON document on
//! stdout and exits with code 0 so that fs.exec resolves the structured payload; exit code
//! is non-zero only for unknown subcommands or fatal process startup errors.

mod config;
mod engine;
mod logger;
mod model;
mod netuci;
mod procfs;
mod sysctl;

use model::{ManualBindResponse, StatusResponse, TuneConfig};
use serde_json::json;

async fn build_status() -> StatusResponse {
    let (cfg, source) = config::load().await;
    let irqs = procfs::collect_irqs(&cfg.rules).await;
    let steering = netuci::get_packet_steering().await;

    let mut sysctls = if cfg.sysctl_enabled {
        sysctl::read_values(&cfg.sysctl_file).await
    } else {
        Vec::new()
    };
    sysctls.sort_by(|a, b| a.name.cmp(&b.name));

    let tag = if cfg.log_tag.is_empty() { "h5000m-net-tune" } else { cfg.log_tag.as_str() };
    let logs = read_logs(tag).await;

    let sysctl_file_exists = tokio::fs::metadata(&cfg.sysctl_file).await.is_ok();
    StatusResponse {
        ok: true,
        unix_time: procfs::unix_time(),
        cpu_count: procfs::cpu_count(),
        cpu_model: procfs::cpu_model(),
        config: cfg,
        default_config: config::default_config(),
        config_source: source.to_string(),
        packet_steering_uci: steering,
        sysctl_file_exists,
        sysctls,
        irqs,
        recent_logs: logs,
    }
}

async fn read_logs(tag: &str) -> Vec<String> {
    use std::process::Stdio;
    use tokio::time::{timeout, Duration};
    async fn call(args: &[&str]) -> String {
        let fut = tokio::process::Command::new("logread")
            .args(args)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .output();
        match timeout(Duration::from_secs(8), fut).await {
            Ok(Ok(out)) if out.status.success() => String::from_utf8_lossy(&out.stdout).into_owned(),
            _ => String::new(),
        }
    }
    let mut text = call(&["-e", tag]).await;
    if text.trim().is_empty() {
        let all = call(&[]).await;
        text = all.lines().filter(|l| l.contains(tag)).collect::<Vec<_>>().join("\n");
    }
    let mut lines: Vec<String> = text.lines().rev().take(10).map(str::to_string).collect();
    lines.reverse();
    lines
}

fn print_json<T: serde::Serialize>(val: &T) {
    match serde_json::to_string(val) {
        Ok(s) => println!("{s}"),
        Err(e) => println!("{{\"ok\":false,\"error\":\"serialize failed: {e}\"}}"),
    }
}

async fn dispatch(args: &[String]) -> i32 {
    let cmd = args.first().map(String::as_str).unwrap_or("");
    match cmd {
        "status" => {
            print_json(&build_status().await);
            0
        }
        "apply" => {
            let (cfg, _) = config::load().await;
            let rep = engine::apply(&cfg).await;
            print_json(&rep);
            0
        }
        "get-config" => {
            let (cfg, _) = config::load().await;
            print_json(&json!({ "ok": true, "config": cfg }));
            0
        }
        "set-config" => {
            let raw = args.get(1).map(String::as_str).unwrap_or("");
            let resp = match serde_json::from_str::<TuneConfig>(raw) {
                Ok(cfg) => match config::save(&cfg).await {
                    Ok(()) => json!({ "ok": true, "config": cfg }),
                    Err(e) => json!({ "ok": false, "error": e }),
                },
                Err(e) => json!({ "ok": false, "error": format!("invalid config JSON: {e}") }),
            };
            print_json(&resp);
            0
        }
        "bind-irq" => {
            let irq = args.get(1).and_then(|s| s.parse::<u32>().ok());
            let cpus = args.get(2).map(String::as_str).unwrap_or("");
            let resp = match irq {
                Some(irq) if config::valid_cpulist(cpus) => {
                    let path = format!("/proc/irq/{irq}/smp_affinity_list");
                    if tokio::fs::metadata(&path).await.is_err() {
                        json!({ "ok": false, "error": format!("IRQ {irq} not found") })
                    } else {
                        let res = procfs::write_and_verify(irq, cpus).await;
                        let ok = res.write_ok;
                        serde_json::to_value(ManualBindResponse { ok, result: res })
                            .unwrap_or_else(|_| json!({ "ok": ok }))
                    }
                }
                Some(_) => json!({ "ok": false, "error": "invalid cpus cpulist" }),
                None => json!({ "ok": false, "error": "invalid irq number" }),
            };
            print_json(&resp);
            0
        }
        "init-config" => {
            if tokio::fs::metadata(config::UCI_PATH).await.is_err() {
                let code = match config::save(&config::default_config()).await {
                    Ok(()) => 0,
                    Err(e) => {
                        eprintln!("init-config failed: {e}");
                        1
                    }
                };
                code
            } else {
                0
            }
        }
        "help" | "--help" | "-h" => {
            println!("usage: h5000m-net-tune <status|apply|get-config|set-config JSON|bind-irq IRQ CPUS|init-config>");
            0
        }
        _ => {
            eprintln!("unknown or missing subcommand '{cmd}'; try --help");
            2
        }
    }
}

#[tokio::main(flavor = "current_thread")]
async fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    std::process::exit(dispatch(&args).await);
}

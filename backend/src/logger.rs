use crate::model::CommandOutcome;
use std::process::Stdio;
use tokio::process::Command;

/// Prefer native Rust UnixDatagram to /dev/log (logd/syslogd), fall back to `logger`.
pub async fn write_log(tag: &str, message: &str) -> CommandOutcome {
    let tag = tag.replace(['\r', '\n'], " ");
    let message = message.replace(['\r', '\n'], " ");
    #[cfg(unix)]
    {
        use std::os::unix::net::UnixDatagram;
        if let Ok(sock) = UnixDatagram::unbound() {
            let line = format!("<30>{tag}[{}]: {message}", std::process::id());
            if sock.send_to(line.as_bytes(), "/dev/log").is_ok() {
                return CommandOutcome {
                    name: "syslog (/dev/log)".into(),
                    executed: true,
                    success: true,
                    detail: format!("{tag}: {message}"),
                };
            }
        }
    }
    let out = Command::new("logger")
        .args(["-t", tag.as_str(), message.as_str()])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .output()
        .await;
    match out {
        Ok(o) => CommandOutcome {
            name: "logger".into(),
            executed: true,
            success: o.status.success(),
            detail: String::from_utf8_lossy(&o.stderr).trim().to_string(),
        },
        Err(e) => CommandOutcome {
            name: "logger".into(),
            executed: false,
            success: false,
            detail: e.to_string(),
        },
    }
}

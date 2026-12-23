use serde::{Deserialize, Serialize};

/// One IRQ affinity rule, equivalent to a set_irq_cpu '<pattern>' <cpu> line.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IrqRule {
    pub enabled: bool,
    pub label: String,
    pub pattern: String,
    pub cpus: String,
}

/// Plugin configuration, persisted in UCI /etc/config/h5000m_net_tune.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TuneConfig {
    pub packet_steering: bool,
    pub sysctl_enabled: bool,
    pub sysctl_file: String,
    pub log_tag: String,
    pub rules: Vec<IrqRule>,
}

#[derive(Debug, Clone, Serialize)]
pub struct IrqEntry {
    pub irq: u32,
    pub raw: String,
    pub desc: String,
    pub counts: Vec<u64>,
    pub affinity: String,
    pub affinity_list: String,
    pub effective_affinity: String,
    pub effective_affinity_list: String,
    pub matched_rules: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SysctlItem {
    pub name: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct StatusResponse {
    pub ok: bool,
    pub unix_time: u64,
    pub cpu_count: usize,
    pub cpu_model: String,
    pub config: TuneConfig,
    pub default_config: TuneConfig,
    pub config_source: String,
    pub packet_steering_uci: String,
    pub sysctl_file_exists: bool,
    pub sysctls: Vec<SysctlItem>,
    pub irqs: Vec<IrqEntry>,
    pub recent_logs: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct IrqWriteResult {
    pub irq: u32,
    pub target_cpus: String,
    pub write_ok: bool,
    pub affinity_match: bool,
    pub effective_match: bool,
    pub smp_affinity_list: String,
    pub effective_affinity_list: String,
    pub error: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct RuleApplyResult {
    pub label: String,
    pub pattern: String,
    pub target_cpus: String,
    pub pattern_fallback: bool,
    pub matched_irqs: Vec<u32>,
    pub results: Vec<IrqWriteResult>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CommandOutcome {
    pub name: String,
    pub executed: bool,
    pub success: bool,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ApplyReport {
    pub ok: bool,
    pub unix_time: u64,
    pub rules: Vec<RuleApplyResult>,
    pub steering: Vec<CommandOutcome>,
    pub sysctl: Vec<CommandOutcome>,
    pub logger: Option<CommandOutcome>,
}

#[derive(Debug, Serialize)]
pub struct ManualBindResponse {
    pub ok: bool,
    pub result: IrqWriteResult,
}

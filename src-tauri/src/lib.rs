use serde_json::{Value, json};
use std::{
    fs,
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    path::{Path, PathBuf},
    process::Command,
    sync::{Arc, Mutex},
    thread,
};
use tauri::State;

#[derive(Default)]
struct BridgeState {
    mcp_state: Option<Value>,
    commands: Vec<Value>,
}

fn absolute_local_path(value: &str) -> Result<PathBuf, String> {
    let path = PathBuf::from(value);
    if !path.is_absolute() || value.contains('\0') || value.contains('"') {
        return Err("请选择本机磁盘上已存在的文件夹。".into());
    }
    Ok(path)
}

fn default_backup_directory() -> PathBuf {
    std::env::var_os("USERPROFILE")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."))
        .join("Note One")
        .join("Backups")
}

fn open_folder(path: &Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer.exe")
            .arg(path)
            .spawn()
            .map_err(|_| "未能确认文件夹已打开。".to_string())?;
        return Ok(());
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = path;
        Err("当前桌面端只支持 Windows。".into())
    }
}

fn pick_folder() -> Result<Option<String>, String> {
    #[cfg(target_os = "windows")]
    {
        let script = "$ErrorActionPreference='Stop'; $shell=New-Object -ComObject Shell.Application; $choice=$shell.BrowseForFolder(0,'选择 Note One 项目工作区',0x51,17); if($choice){[Console]::Write($choice.Self.Path)}";
        let output = Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-STA", "-Command", script])
            .output()
            .map_err(|_| "无法打开文件夹选择窗口。".to_string())?;
        if !output.status.success() {
            return Err("无法打开文件夹选择窗口。".into());
        }
        let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
        return Ok((!path.is_empty()).then_some(path));
    }
    #[cfg(not(target_os = "windows"))]
    {
        Err("当前桌面端只支持 Windows。".into())
    }
}

#[tauri::command]
fn local_action(action: String, payload: Value) -> Result<Value, String> {
    match action.as_str() {
        "backup" => {
            let notes = payload
                .get("notes")
                .cloned()
                .filter(Value::is_array)
                .ok_or("备份数据格式不正确。")?;
            let directory = payload
                .get("directory")
                .and_then(Value::as_str)
                .map(PathBuf::from)
                .unwrap_or_else(default_backup_directory);
            if !directory.is_absolute() {
                return Err("请选择本机磁盘上已存在的文件夹。".into());
            }
            fs::create_dir_all(&directory)
                .map_err(|_| "没有访问权限，请选择其他文件夹。".to_string())?;
            if !directory.is_dir() {
                return Err("请选择本机磁盘上已存在的文件夹。".into());
            }
            let name = format!(
                "Note-One-{}-{}.json",
                chrono_like_timestamp(),
                &uuid::Uuid::new_v4().to_string()[..8]
            );
            let target = directory.join(&name);
            let content = serde_json::to_vec(&json!({"format":"note-one/1","notes":notes}))
                .map_err(|_| "备份数据格式不正确。".to_string())?;
            fs::write(target, content).map_err(|_| "备份写入失败，请检查备份目录。".to_string())?;
            Ok(json!({"name":name}))
        }
        "open" => {
            let kind = payload.get("kind").and_then(Value::as_str).unwrap_or("");
            if kind == "pick" {
                return Ok(match pick_folder()? {
                    Some(path) => json!({"ok":true,"path":path}),
                    None => json!({"cancelled":true}),
                });
            }
            let path = if kind == "project" {
                std::env::current_exe()
                    .ok()
                    .and_then(|path| path.parent().map(Path::to_path_buf))
                    .unwrap_or_else(|| PathBuf::from("."))
            } else if kind == "backups" {
                payload
                    .get("directory")
                    .and_then(Value::as_str)
                    .map(PathBuf::from)
                    .unwrap_or_else(default_backup_directory)
            } else {
                absolute_local_path(
                    payload
                        .get("path")
                        .and_then(Value::as_str)
                        .ok_or("请选择本机磁盘上已存在的文件夹。")?,
                )?
            };
            let canonical = fs::canonicalize(&path).map_err(|e| {
                if e.kind() == std::io::ErrorKind::NotFound {
                    "找不到这个文件夹，请检查路径是否正确。".to_string()
                } else {
                    "没有访问权限，请选择其他文件夹。".to_string()
                }
            })?;
            if !canonical.is_dir() {
                return Err("请选择本机磁盘上已存在的文件夹。".into());
            }
            open_folder(&canonical)?;
            Ok(json!({"ok":true,"path":canonical.to_string_lossy()}))
        }
        _ => Err("未知的本地操作。".into()),
    }
}

fn chrono_like_timestamp() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs().to_string())
        .unwrap_or_else(|_| "backup".into())
}

#[tauri::command]
fn apply_mcp_payload(payload: Value, state: &Mutex<BridgeState>) -> Result<Value, String> {
    let mut bridge = state.lock().map_err(|_| "MCP 状态锁定失败。".to_string())?;
    match payload.get("kind").and_then(Value::as_str).unwrap_or("") {
        "state" => {
            bridge.mcp_state = Some(payload);
            Ok(json!({"ok":true}))
        }
        "read" => bridge.mcp_state.clone().ok_or_else(|| "no-state".into()),
        "command" => {
            let id = uuid::Uuid::new_v4().to_string();
            bridge
                .commands
                .push(json!({"id":id,"op":payload.get("op"),"args":payload.get("args")}));
            Ok(json!({"id":id,"queued":true}))
        }
        "poll" => Ok(json!({"commands":std::mem::take(&mut bridge.commands)})),
        _ => Err("未知的 MCP 操作。".into()),
    }
}

#[tauri::command]
fn mcp_bridge(payload: Value, state: State<'_, Arc<Mutex<BridgeState>>>) -> Result<Value, String> {
    apply_mcp_payload(payload, state.inner())
}

fn write_http_json(mut stream: TcpStream, status: &str, value: Value) {
    let body = value.to_string();
    let response = format!(
        "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        body.len(),
        body
    );
    let _ = stream.write_all(response.as_bytes());
}

fn serve_mcp_http(stream: TcpStream, state: Arc<Mutex<BridgeState>>) {
    let mut stream = stream;
    let mut headers = Vec::new();
    let mut byte = [0u8; 1];
    while headers.len() < 16 * 1024 {
        if stream.read_exact(&mut byte).is_err() {
            return;
        }
        headers.push(byte[0]);
        if headers.ends_with(b"\r\n\r\n") {
            break;
        }
    }
    let header_text = String::from_utf8_lossy(&headers);
    let mut lines = header_text.lines();
    let request = lines.next().unwrap_or("");
    if !request.starts_with("POST /local/mcp ") {
        write_http_json(stream, "404 Not Found", json!({}));
        return;
    }
    let content_length = lines
        .find_map(|line| {
            line.strip_prefix("Content-Length:")
                .or_else(|| line.strip_prefix("content-length:"))
        })
        .and_then(|value| value.trim().parse::<usize>().ok())
        .unwrap_or(0);
    if content_length > 128 * 1024 * 1024 {
        write_http_json(stream, "413 Payload Too Large", json!({}));
        return;
    }
    let mut body = vec![0u8; content_length];
    if content_length > 0 && stream.read_exact(&mut body).is_err() {
        return;
    }
    let input: Value = match serde_json::from_slice(&body) {
        Ok(value) => value,
        Err(_) => {
            write_http_json(stream, "400 Bad Request", json!({}));
            return;
        }
    };
    match apply_mcp_payload(input, &state) {
        Ok(value) => write_http_json(stream, "200 OK", value),
        Err(error) if error == "no-state" => {
            write_http_json(stream, "404 Not Found", json!({"error":"no-state"}))
        }
        Err(error) => write_http_json(stream, "400 Bad Request", json!({"error":error})),
    }
}

fn start_mcp_http_bridge(state: Arc<Mutex<BridgeState>>) {
    let port = if cfg!(debug_assertions) { 5187 } else { 5186 };
    thread::spawn(move || {
        let listener = match TcpListener::bind(("127.0.0.1", port)) {
            Ok(listener) => listener,
            Err(_) => return,
        };
        for stream in listener.incoming().flatten() {
            let state = state.clone();
            thread::spawn(move || serve_mcp_http(stream, state));
        }
    });
}

pub fn run() {
    let bridge_state = Arc::new(Mutex::new(BridgeState::default()));
    start_mcp_http_bridge(bridge_state.clone());
    tauri::Builder::default()
        .manage(bridge_state)
        .invoke_handler(tauri::generate_handler![local_action, mcp_bridge])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}

use rand::distributions::{Alphanumeric, DistString};
use reqwest::header::CONTENT_TYPE;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::path::Path;
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{ActivationPolicy, AppHandle, Manager, State, WebviewWindow, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_positioner::{Position, WindowExt};
use tokio::fs::{create_dir_all, read, read_to_string, write};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::time::{timeout, Duration};
use url::Url;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct GoogleCredentials {
    client_id: String,
    client_secret: String,
    refresh_token: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct GoogleCredentialsView {
    client_id: String,
    client_secret: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct GoogleAuthStatus {
    connected: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct S3GenericConfig {
    endpoint: String,
    region: String,
    access_key_id: String,
    secret_access_key: String,
    bucket: String,
    public_url_base: Option<String>,
    force_path_style: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct S3SupabaseConfig {
    project_id: String,
    region: String,
    access_key_id: String,
    secret_access_key: String,
    bucket: String,
    public_url_base: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
enum AvailableProvider {
    #[serde(rename = "googledrive")]
    GoogleDrive,
    #[serde(rename = "0x0")]
    ZeroXZero,
    #[serde(rename = "s3_supabase")]
    S3Supabase,
    #[serde(rename = "s3_generic")]
    S3Generic,
}

impl Default for AvailableProvider {
    fn default() -> Self {
        Self::ZeroXZero
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UploadHistoryItem {
    path: String,
    name: String,
    state: String,
    progress: u8,
    url: Option<String>,
    error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct AppConfig {
    google_credentials: Option<GoogleCredentials>,
    auto_copy: Option<bool>,
    upload_history: Option<Vec<UploadHistoryItem>>,
    s3_generic: Option<S3GenericConfig>,
    s3_supabase: Option<S3SupabaseConfig>,
    selected_provider: Option<AvailableProvider>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GoogleTokenResponse {
    access_token: String,
    refresh_token: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GoogleFileResponse {
    id: String,
}

#[derive(Default)]
struct NativeDialogState {
    is_open: Mutex<bool>,
}

fn set_native_dialog_open(state: &State<'_, NativeDialogState>, value: bool) -> Result<(), String> {
    let mut is_open = state
        .is_open
        .lock()
        .map_err(|_| "Falha ao acessar estado do dialog nativo".to_string())?;
    *is_open = value;
    Ok(())
}

fn is_native_dialog_open(app: &AppHandle) -> bool {
    app.state::<NativeDialogState>()
        .is_open
        .lock()
        .map(|is_open| *is_open)
        .unwrap_or(false)
}

fn config_dir() -> Result<std::path::PathBuf, String> {
    dirs::home_dir()
        .map(|home| home.join(".fastdrop"))
        .ok_or_else(|| "Home directory not found".to_string())
}

fn config_path() -> Result<std::path::PathBuf, String> {
    Ok(config_dir()?.join("config.json"))
}

async fn ensure_config_dir() -> Result<(), String> {
    create_dir_all(config_dir()?)
        .await
        .map_err(|error| format!("Failed to create config dir: {error}"))
}

async fn read_app_config() -> Result<AppConfig, String> {
    let path = config_path()?;
    if !path.exists() {
        return Ok(AppConfig::default());
    }

    let data = read_to_string(path)
        .await
        .map_err(|error| format!("Failed to read config: {error}"))?;

    serde_json::from_str(&data).map_err(|error| format!("Failed to parse config: {error}"))
}

async fn write_app_config(config: &AppConfig) -> Result<(), String> {
    ensure_config_dir().await?;
    let serialized =
        serde_json::to_string_pretty(config).map_err(|error| format!("Failed to encode config: {error}"))?;
    write(config_path()?, serialized)
        .await
        .map_err(|error| format!("Failed to write config: {error}"))
}

async fn patch_app_config<F>(mutator: F) -> Result<(), String>
where
    F: FnOnce(&mut AppConfig),
{
    let mut config = read_app_config().await?;
    mutator(&mut config);
    write_app_config(&config).await
}

fn file_name_from_path(file_path: &str) -> String {
    Path::new(file_path)
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or(file_path)
        .to_string()
}

fn random_string(len: usize) -> String {
    Alphanumeric.sample_string(&mut rand::thread_rng(), len)
}

async fn upload_to_zero_x_zero(file_buffer: Vec<u8>, file_name: &str) -> Result<String, String> {
    let client = reqwest::Client::new();
    let response = client
        .post("https://0x0.st")
        .header("User-Agent", "FastDrop/2.0 (Tauri)")
        .multipart(
            reqwest::multipart::Form::new().part(
                "file",
                reqwest::multipart::Part::bytes(file_buffer).file_name(file_name.to_string()),
            ),
        )
        .send()
        .await
        .map_err(|error| format!("Upload to 0x0.st failed: {error}"))?;

    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().await.unwrap_or_default();
        return Err(format!("Upload to 0x0.st failed: {status} - {body}"));
    }

    response
        .text()
        .await
        .map(|value| value.trim().to_string())
        .map_err(|error| format!("Failed to parse 0x0.st response: {error}"))
}

async fn write_oauth_response(stream: &mut tokio::net::TcpStream, body: &str) -> Result<(), String> {
    let response = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        body.len(),
        body
    );

    stream
        .write_all(response.as_bytes())
        .await
        .map_err(|error| format!("Failed to write OAuth response: {error}"))
}

async fn wait_for_google_oauth_code(listener: TcpListener, expected_state: &str) -> Result<String, String> {
    let (mut stream, _) = timeout(Duration::from_secs(180), listener.accept())
        .await
        .map_err(|_| "Tempo esgotado aguardando o callback do Google".to_string())?
        .map_err(|error| format!("Failed to accept OAuth callback: {error}"))?;

    let mut buffer = vec![0_u8; 8192];
    let read = stream
        .read(&mut buffer)
        .await
        .map_err(|error| format!("Failed to read OAuth callback: {error}"))?;

    let request = String::from_utf8_lossy(&buffer[..read]);
    let request_line = request
        .lines()
        .next()
        .ok_or_else(|| "OAuth callback request inválida".to_string())?;
    let path = request_line
        .split_whitespace()
        .nth(1)
        .ok_or_else(|| "OAuth callback sem path".to_string())?;
    let url = Url::parse(&format!("http://localhost{path}"))
        .map_err(|error| format!("OAuth callback inválida: {error}"))?;

    let query: std::collections::HashMap<String, String> =
        url.query_pairs().into_owned().collect();

    if let Some(error) = query.get("error") {
        let _ = write_oauth_response(
            &mut stream,
            "<html><body><h1>Autorização negada</h1><p>Você pode fechar esta janela.</p></body></html>",
        )
        .await;
        return Err(format!("Google OAuth error: {error}"));
    }

    if query.get("state").map(String::as_str) != Some(expected_state) {
        let _ = write_oauth_response(
            &mut stream,
            "<html><body><h1>Estado inválido</h1><p>Você pode fechar esta janela.</p></body></html>",
        )
        .await;
        return Err("State inválido ao conectar com o Google Drive".to_string());
    }

    let code = query
        .get("code")
        .cloned()
        .ok_or_else(|| "Código OAuth ausente no callback".to_string())?;

    write_oauth_response(
        &mut stream,
        "<html><body><h1>FastDrop conectado</h1><p>Você pode fechar esta janela e voltar ao app.</p></body></html>",
    )
    .await?;

    Ok(code)
}

async fn exchange_google_code_for_token(
    credentials: &GoogleCredentials,
    redirect_uri: &str,
    code: &str,
) -> Result<GoogleTokenResponse, String> {
    let client = reqwest::Client::new();
    let response = client
        .post("https://oauth2.googleapis.com/token")
        .form(&[
            ("client_id", credentials.client_id.as_str()),
            ("client_secret", credentials.client_secret.as_str()),
            ("code", code),
            ("grant_type", "authorization_code"),
            ("redirect_uri", redirect_uri),
        ])
        .send()
        .await
        .map_err(|error| format!("Falha ao trocar código OAuth: {error}"))?;

    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().await.unwrap_or_default();
        return Err(format!("Falha ao trocar código OAuth: {status} - {body}"));
    }

    response
        .json::<GoogleTokenResponse>()
        .await
        .map_err(|error| format!("Falha ao decodificar resposta OAuth: {error}"))
}

async fn refresh_google_access_token(credentials: &GoogleCredentials) -> Result<String, String> {
    let refresh_token = credentials
        .refresh_token
        .as_deref()
        .ok_or_else(|| "Google Drive não conectado. Conecte sua conta nas configurações.".to_string())?;

    let client = reqwest::Client::new();
    let response = client
        .post("https://oauth2.googleapis.com/token")
        .form(&[
            ("client_id", credentials.client_id.as_str()),
            ("client_secret", credentials.client_secret.as_str()),
            ("refresh_token", refresh_token),
            ("grant_type", "refresh_token"),
        ])
        .send()
        .await
        .map_err(|error| format!("Falha ao renovar token do Google: {error}"))?;

    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().await.unwrap_or_default();
        return Err(format!("Falha ao renovar token do Google: {status} - {body}"));
    }

    response
        .json::<GoogleTokenResponse>()
        .await
        .map(|response| response.access_token)
        .map_err(|error| format!("Falha ao decodificar token do Google: {error}"))
}

async fn upload_to_google_drive(file_buffer: Vec<u8>, file_name: &str) -> Result<String, String> {
    let config = read_app_config().await?;
    let credentials = config
        .google_credentials
        .ok_or_else(|| "Google Drive não configurado".to_string())?;

    if credentials.client_id.is_empty() || credentials.client_secret.is_empty() {
        return Err("Credenciais do Google Drive não configuradas".to_string());
    }

    let access_token = refresh_google_access_token(&credentials).await?;
    let boundary = format!("fastdrop-{}", random_string(24));
    let metadata =
        serde_json::to_vec(&json!({ "name": file_name })).map_err(|error| format!("Falha ao gerar metadados do Google: {error}"))?;

    let mut body = Vec::new();
    body.extend_from_slice(
        format!(
            "--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"
        )
        .as_bytes(),
    );
    body.extend_from_slice(&metadata);
    body.extend_from_slice(
        format!("\r\n--{boundary}\r\nContent-Type: application/octet-stream\r\n\r\n").as_bytes(),
    );
    body.extend_from_slice(&file_buffer);
    body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());

    let client = reqwest::Client::new();
    let response = client
        .post("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart")
        .bearer_auth(&access_token)
        .header(CONTENT_TYPE, format!("multipart/related; boundary={boundary}"))
        .body(body)
        .send()
        .await
        .map_err(|error| format!("Falha ao enviar arquivo ao Google Drive: {error}"))?;

    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().await.unwrap_or_default();
        return Err(format!("Falha ao enviar arquivo ao Google Drive: {status} - {body}"));
    }

    let file = response
        .json::<GoogleFileResponse>()
        .await
        .map_err(|error| format!("Falha ao ler resposta do Google Drive: {error}"))?;

    client
        .post(format!(
            "https://www.googleapis.com/drive/v3/files/{}/permissions",
            file.id
        ))
        .bearer_auth(&access_token)
        .json(&json!({ "role": "reader", "type": "anyone" }))
        .send()
        .await
        .map_err(|error| format!("Falha ao publicar arquivo do Google Drive: {error}"))?;

    Ok(format!("https://drive.google.com/file/d/{}/view", file.id))
}

#[tauri::command]
async fn upload_file(file_path: String, service: AvailableProvider) -> Result<String, String> {
    let file_buffer = read(&file_path)
        .await
        .map_err(|error| format!("Failed to read file: {error}"))?;
    let file_name = file_name_from_path(&file_path);

    match service {
        AvailableProvider::ZeroXZero => upload_to_zero_x_zero(file_buffer, &file_name).await,
        AvailableProvider::GoogleDrive => upload_to_google_drive(file_buffer, &file_name).await,
        AvailableProvider::S3Generic | AvailableProvider::S3Supabase => {
            Err("S3 uploads are handled by the Tauri frontend bridge".to_string())
        }
    }
}

#[tauri::command]
async fn read_file_bytes(file_path: String) -> Result<Vec<u8>, String> {
    read(file_path)
        .await
        .map_err(|error| format!("Failed to read file bytes: {error}"))
}

#[tauri::command]
async fn show_file_dialog(
    app: AppHandle,
    dialog_state: State<'_, NativeDialogState>,
) -> Result<Vec<String>, String> {
    set_native_dialog_open(&dialog_state, true)?;

    let files = app
        .dialog()
        .file()
        .blocking_pick_files()
        .unwrap_or_default()
        .into_iter()
        .map(|file_path| {
            file_path
                .into_path()
                .map(|path| path.to_string_lossy().to_string())
                .map_err(|error| format!("Falha ao resolver arquivo selecionado: {error}"))
        })
        .collect::<Result<Vec<_>, _>>();

    set_native_dialog_open(&dialog_state, false)?;
    files
}

#[tauri::command]
async fn save_google_credentials(client_id: String, client_secret: String) -> Result<(), String> {
    patch_app_config(|config| {
        config.google_credentials = Some(GoogleCredentials {
            client_id,
            client_secret,
            refresh_token: None,
        });
    })
    .await
}

#[tauri::command]
async fn get_google_credentials() -> Result<Option<GoogleCredentialsView>, String> {
    Ok(read_app_config()
        .await?
        .google_credentials
        .filter(|credentials| !credentials.client_id.is_empty() && !credentials.client_secret.is_empty())
        .map(|credentials| GoogleCredentialsView {
            client_id: credentials.client_id,
            client_secret: credentials.client_secret,
        }))
}

#[tauri::command]
async fn get_google_auth_status() -> Result<GoogleAuthStatus, String> {
    let connected = read_app_config()
        .await?
        .google_credentials
        .and_then(|credentials| credentials.refresh_token)
        .is_some();

    Ok(GoogleAuthStatus { connected })
}

#[tauri::command]
async fn connect_google_drive() -> Result<bool, String> {
    let config = read_app_config().await?;
    let credentials = config
        .google_credentials
        .ok_or_else(|| "Salve o Client ID e o Client Secret antes de conectar o Google Drive.".to_string())?;

    if credentials.client_id.is_empty() || credentials.client_secret.is_empty() {
        return Err("Credenciais do Google Drive incompletas.".to_string());
    }

    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|error| format!("Falha ao abrir porta local para OAuth: {error}"))?;
    let port = listener
        .local_addr()
        .map_err(|error| format!("Falha ao descobrir porta local: {error}"))?
        .port();
    let redirect_uri = format!("http://127.0.0.1:{port}/callback");
    let state = random_string(32);

    let auth_url = Url::parse_with_params(
        "https://accounts.google.com/o/oauth2/v2/auth",
        &[
            ("client_id", credentials.client_id.as_str()),
            ("redirect_uri", redirect_uri.as_str()),
            ("response_type", "code"),
            ("scope", "https://www.googleapis.com/auth/drive.file"),
            ("access_type", "offline"),
            ("prompt", "consent"),
            ("state", state.as_str()),
        ],
    )
    .map_err(|error| format!("Falha ao montar URL de autorização: {error}"))?;

    open::that(auth_url.as_str())
        .map_err(|error| format!("Falha ao abrir o navegador para autenticação: {error}"))?;

    let code = wait_for_google_oauth_code(listener, &state).await?;
    let token = exchange_google_code_for_token(&credentials, &redirect_uri, &code).await?;
    let refresh_token = token
        .refresh_token
        .ok_or_else(|| "O Google não retornou refresh token. Tente reconectar novamente.".to_string())?;

    patch_app_config(|config| {
        if let Some(google_credentials) = config.google_credentials.as_mut() {
            google_credentials.refresh_token = Some(refresh_token);
        }
    })
    .await?;

    Ok(true)
}

#[tauri::command]
async fn save_s3_generic_config(cfg: S3GenericConfig) -> Result<bool, String> {
    patch_app_config(|config| {
        config.s3_generic = Some(cfg);
    })
    .await?;

    Ok(true)
}

#[tauri::command]
async fn get_s3_generic_config() -> Result<Option<S3GenericConfig>, String> {
    Ok(read_app_config().await?.s3_generic)
}

#[tauri::command]
async fn save_s3_supabase_config(cfg: S3SupabaseConfig) -> Result<bool, String> {
    patch_app_config(|config| {
        config.s3_supabase = Some(cfg);
    })
    .await?;

    Ok(true)
}

#[tauri::command]
async fn get_s3_supabase_config() -> Result<Option<S3SupabaseConfig>, String> {
    Ok(read_app_config().await?.s3_supabase)
}

#[tauri::command]
async fn set_selected_provider(provider: AvailableProvider) -> Result<bool, String> {
    patch_app_config(|config| {
        config.selected_provider = Some(provider);
    })
    .await?;

    Ok(true)
}

#[tauri::command]
async fn get_selected_provider() -> Result<AvailableProvider, String> {
    Ok(read_app_config()
        .await?
        .selected_provider
        .unwrap_or_default())
}

#[tauri::command]
async fn set_auto_copy(enabled: bool) -> Result<bool, String> {
    patch_app_config(|config| {
        config.auto_copy = Some(enabled);
    })
    .await?;

    Ok(true)
}

#[tauri::command]
async fn get_auto_copy() -> Result<bool, String> {
    Ok(read_app_config().await?.auto_copy.unwrap_or(false))
}

#[tauri::command]
async fn save_upload_history(files: Vec<UploadHistoryItem>) -> Result<(), String> {
    patch_app_config(|config| {
        config.upload_history = Some(files);
    })
    .await
}

#[tauri::command]
async fn get_upload_history() -> Result<Vec<UploadHistoryItem>, String> {
    Ok(read_app_config().await?.upload_history.unwrap_or_default())
}

fn show_main_window(window: &WebviewWindow) {
    let _ = window.as_ref().window().move_window(Position::TrayCenter);
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
}

fn toggle_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        if window.is_visible().unwrap_or(false) {
            let _ = window.hide();
        } else {
            show_main_window(&window);
        }
    }
}

fn create_tray(app: &mut tauri::App) -> tauri::Result<()> {
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&quit])?;
    let icon = app
        .default_window_icon()
        .cloned()
        .ok_or_else(|| tauri::Error::AssetNotFound("default window icon".into()))?;

    TrayIconBuilder::with_id("main")
        .icon(icon)
        .icon_as_template(true)
        .tooltip("FastDrop - Click to upload")
        .show_menu_on_left_click(false)
        .menu(&menu)
        .on_menu_event(|app, event| {
            if event.id().as_ref() == "quit" {
                app.exit(0);
            }
        })
        .on_tray_icon_event(|tray, event| {
            tauri_plugin_positioner::on_tray_event(tray.app_handle(), &event);

            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_main_window(tray.app_handle());
            }
        })
        .build(app)?;

    Ok(())
}

fn configure_main_window(app: &mut tauri::App) {
    if let Some(window) = app.get_webview_window("main") {
        let handle = window.clone();
        let app_handle = app.handle().clone();
        window.on_window_event(move |event| {
            if let WindowEvent::Focused(false) = event {
                if !is_native_dialog_open(&app_handle) {
                    let _ = handle.hide();
                }
            }
        });
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(NativeDialogState::default())
        .plugin(tauri_plugin_positioner::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None::<Vec<&'static str>>,
        ))
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(ActivationPolicy::Accessory);

            create_tray(app)?;
            configure_main_window(app);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            upload_file,
            read_file_bytes,
            show_file_dialog,
            save_google_credentials,
            get_google_credentials,
            connect_google_drive,
            get_google_auth_status,
            save_s3_generic_config,
            get_s3_generic_config,
            save_s3_supabase_config,
            get_s3_supabase_config,
            set_selected_provider,
            get_selected_provider,
            set_auto_copy,
            get_auto_copy,
            save_upload_history,
            get_upload_history
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

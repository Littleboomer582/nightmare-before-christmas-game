// Dead End Depot for Windows: the game (zombies.html, with its fonts, three.js, sounds and voice lines)
// is built into this exe and runs in the Microsoft Edge WebView2 engine that Windows 10 and 11 include.
// It opens full screen; F11 or Alt+Enter switches to a window and back, and the choice is remembered.

// no console window behind the game in a release build
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io::Write;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

/// What the desktop app adds to the game page: Quit, full screen, pausing when you switch away.
const DESKTOP_JS: &str = include_str!("desktop.js");

/// A file in the app's settings folder that exists while the player prefers a window to full screen.
fn windowed_flag(app: &tauri::AppHandle) -> Option<std::path::PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("windowed"))
}

#[tauri::command]
fn quit(app: tauri::AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn toggle_fullscreen(window: tauri::WebviewWindow) -> bool {
    let full = !window.is_fullscreen().unwrap_or(false);
    let _ = window.set_fullscreen(full);
    if let Some(flag) = windowed_flag(window.app_handle()) {
        if full {
            let _ = std::fs::remove_file(&flag);
        } else if let Some(dir) = flag.parent() {
            let _ = std::fs::create_dir_all(dir);
            let _ = std::fs::write(&flag, b"1");
        }
    }
    full
}

/// Lines from the page go to the file named by DED_LOG, when it is set (the build's test run uses it).
#[tauri::command]
fn log(line: String) {
    write_log(&line);
}

fn write_log(line: &str) {
    if let Some(path) = std::env::var_os("DED_LOG") {
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(path) {
            let _ = writeln!(f, "{line}");
        }
    }
}

fn main() {
    match tauri::webview_version() {
        Ok(v) => write_log(&format!("webview2 {v}")),
        Err(_) => {
            no_webview();
            return;
        }
    }
    // DED_SMOKE makes the page play a short scripted match by itself, for the build's test run
    let smoke = std::env::var_os("DED_SMOKE").is_some();
    let script = format!("{}{}", if smoke { "window.__DED_SMOKE = 1;\n" } else { "" }, DESKTOP_JS);

    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![quit, toggle_fullscreen, log])
        .setup(move |app| {
            let windowed = windowed_flag(app.handle()).map_or(false, |f| f.exists());
            let builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Dead End Depot")
                .inner_size(1280.0, 720.0)
                .min_inner_size(800.0, 450.0)
                .center()
                .fullscreen(!windowed)
                .background_color(tauri::webview::Color(5, 6, 10, 255))
                .use_https_scheme(true)
                .initialization_script(&script);
            // Tauri's own defaults, plus music and sound that start without a click first
            #[cfg(windows)]
            let builder = builder.additional_browser_args(
                "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required",
            );
            builder.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Dead End Depot could not start");
}

/// Without the WebView2 runtime there is nothing to run the game in: say so and offer the download.
#[cfg(windows)]
fn no_webview() {
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, IDYES, MB_ICONWARNING, MB_YESNO, SW_SHOWNORMAL};
    let wide = |s: &str| s.encode_utf16().chain(Some(0)).collect::<Vec<u16>>();
    let text = wide(
        "Dead End Depot needs the Microsoft Edge WebView2 Runtime, which Windows 10 and 11 normally \
         include, and it isn't on this PC.\n\nOpen Microsoft's download page now? \
         (Or run DeadEndDepot-Setup.exe, which installs it for you.)",
    );
    let title = wide("Dead End Depot");
    let answer = unsafe { MessageBoxW(std::ptr::null_mut(), text.as_ptr(), title.as_ptr(), MB_ICONWARNING | MB_YESNO) };
    if answer == IDYES {
        let open = wide("open");
        let url = wide("https://developer.microsoft.com/microsoft-edge/webview2/");
        unsafe { ShellExecuteW(std::ptr::null_mut(), open.as_ptr(), url.as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL) };
    }
}

#[cfg(not(windows))]
fn no_webview() {
    eprintln!("Dead End Depot needs a system web view (WebView2 on Windows).");
}

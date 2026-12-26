fn main() {
    // Recompile the Windows executable resources even for an icon-only change.
    println!("cargo:rerun-if-changed=icons/icon.ico");
    tauri_build::build()
}

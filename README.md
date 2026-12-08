# Sammy Prime

**Smart Accounting & Management Made Yours**  
*Your Business. Your Numbers. Your Control.*

Sammy Prime is a local-first Windows desktop accounting application built with **Tauri 2**, **Rust**, **React**, **TypeScript**, and **SQLite**, featuring TallyPrime 6.2 keyboard shortcut compatibility, a centralized local-network Host/Client API, Argon2id user authentication, concurrency-safe voucher numbering, multi-page A4 invoice PDF export, and a 13-category Excel import system.

## Latest Release (Windows Installers)
Download the latest Windows NSIS (`.exe`) and `.msi` installers from:  
https://github.com/queenhunter/Sammy-Prime/releases/latest

## Technology Stack
- **Desktop Shell & Backend:** Tauri 2, Rust, Axum (Host API), Rusqlite (bundled SQLite), Argon2id
- **Frontend:** React 18, TypeScript, Vite, SheetJS (`xlsx`), jsPDF

## Windows Development Prerequisites
1. [Node.js](https://nodejs.org/) (v20+ recommended) & `npm`
2. [Rust & Cargo](https://rustup.rs/) (stable MSVC toolchain)
3. [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) & WebView2 Runtime (included on Windows 11)

## Office Computer Setup
```bash
git clone https://github.com/queenhunter/Sammy-Prime.git
cd Sammy-Prime
npm install
```

### Run in Development Mode
```bash
npm run tauri dev
```

### Run Tests
```bash
cargo test --manifest-path src-tauri/Cargo.toml
npm run build
```

### Build Windows Installers (NSIS & MSI)
```bash
npm run tauri build
```
Installers are generated in:
- `src-tauri/target/release/bundle/nsis/Sammy Prime_0.1.0_x64-setup.exe`
- `src-tauri/target/release/bundle/msi/Sammy Prime_0.1.0_x64_en-US.msi`

## Host Mode & Client Mode (Local Office Network Only)
- **Host Mode (Main Office PC):** Open **Network (Host/Client)**, configure the API port (default `8765`), and click **Start Host**. Allow private-network inbound TCP on port `8765` in Windows Firewall. Keep the Host PC running on the office LAN.
- **Client Mode (Employee PCs):** Install Sammy Prime, open **Network (Host/Client)**, enter `http://<HOST_LAN_IP>:8765`, click **Test**, and log in with your employee account. Clients never access the Host's SQLite file directly over SMB.

## Data & Backup Safety
- Sammy Prime stores its SQLite database (`sammy_prime.db`) and verified backups (`backups/`) in the OS app-data directory (`%APPDATA%\com.sammyprime.desktop`).
- Original Tally company data and `.001` backups are **never** modified or committed to Git.

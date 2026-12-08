# Sammy Prime (v0.1.0)

**Smart Accounting & Management Made Yours**  
*Your Business. Your Numbers. Your Control.*

Sammy Prime is a local-first Windows desktop accounting application built with **Tauri 2**, **Rust**, **React**, **TypeScript**, and **SQLite**. It is designed for independent business accounting with TallyPrime 6.2 keyboard shortcut compatibility, a centralized local-network Host/Client API, Argon2id user authentication, concurrency-safe voucher numbering, multi-page A4 invoice PDF export, and a 13-category Excel import system.

---

## A. Project Overview

### Key Features
- **Local-First SQLite Database:** Persistent storage with WAL mode, foreign keys, and versioned migrations.
- **TallyPrime 6.2 Keyboard Shortcuts:** Familiar navigation (`F1`–`F12`, `Alt+F3`, `Ctrl+F3`, `Alt+G`, `Ctrl+G`, `Alt+C`, `Ctrl+P`, `Ctrl+Q`, `Esc`) with a searchable shortcut reference under **Settings**.
- **Centralized Local Network (Host & Client Mode):** One permanent office PC hosts the central SQLite database via an embedded HTTP/JSON API (`0.0.0.0:8765`), while employee PCs connect over the office LAN without sharing SQLite files over SMB.
- **User Management & Security:** Argon2id password hashing, Super Admin setup, 7 default roles (`Super Admin`, `Administrator`, `Accountant`, `Sales`, `Purchase`, `Inventory`, `Viewer`), per-company access control, and audit logs.
- **Multi-User Voucher Numbering:** Server-controlled atomic voucher numbering inside SQLite transactions with idempotency protection.
- **13-Category Excel Import System:** Downloadable `.xlsx` sample templates, row-level preview/validation, duplicate skipping, and Host API import support.
- **Multi-Page A4 Invoice PDF Export:** Configurable per-company details, Bangladesh currency (`BDT`) formatting, amount-in-words, repeating headers/table headings, and `Page X of Y` numbering.
- **Backup & Restore:** Timestamped SQLite snapshots with `PRAGMA integrity_check` verification.

### Technology Stack
- **Desktop & Backend:** Tauri 2, Rust, Axum, Rusqlite (bundled SQLite), Argon2id (`argon2`)
- **Frontend:** React 18, TypeScript, Vite, SheetJS (`xlsx`), jsPDF

---

## B. Windows Development Setup

### Prerequisites
1. [Node.js](https://nodejs.org/) (v20+ recommended) and `npm`
2. [Rust & Cargo](https://rustup.rs/) (stable MSVC toolchain)
3. [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/)
4. WebView2 Runtime (pre-installed on Windows 11)

### Clone & Install
```bash
git clone https://github.com/queenhunter/Sammy-Prime.git
cd Sammy-Prime
npm install
```

### Run in Development Mode
```bash
npm run tauri dev
```

### Run Tests & Build Checks
```bash
cargo test --manifest-path src-tauri/Cargo.toml
npm run build
```

### Build Windows Installers (NSIS & MSI)
```bash
npm run tauri build
```
Generated installers:
- **NSIS:** `src-tauri/target/release/bundle/nsis/Sammy Prime_0.1.0_x64-setup.exe`
- **MSI:** `src-tauri/target/release/bundle/msi/Sammy Prime_0.1.0_x64_en-US.msi`

---

## C. Installation and Network Setup (Office LAN)

### 1. Host Mode (Main Office Computer)
1. Install Sammy Prime using the NSIS `.exe` or `.msi` installer.
2. Open **Network (Host/Client)** from the sidebar.
3. Set the **API Port** (default `8765`) and click **Start Host**.
4. Copy the displayed **Local Network API Address** (e.g., `http://192.168.1.100:8765`).
5. Allow inbound TCP traffic on port `8765` for your **Private** network in Windows Firewall (run PowerShell as Administrator):
   ```powershell
   New-NetFirewallRule -DisplayName "Sammy Prime Host API" -Direction Inbound -Protocol TCP -LocalPort 8765 -Profile Private -Action Allow
   ```
6. Keep the Host computer powered on and connected to the office LAN.

### 2. Client Mode (Employee Computers)
1. Install Sammy Prime on each employee computer.
2. Open **Network (Host/Client)**.
3. Enter the Host API Address (e.g., `http://192.168.1.100:8765`) and click **Test**.
4. Log in with your individual employee account. Clients never access the Host's SQLite file directly over Windows file sharing (SMB).

### 3. Database & Backup Locations
- **Database:** `%APPDATA%\com.sammyprime.desktop\sammy_prime.db`
- **Backups:** `%APPDATA%\com.sammyprime.desktop\backups\`
- **Data Safety:** Original Tally company data and `.001` backup files are **never** modified, overwritten, or committed to Git.

---

## D. Complete TallyPrime 6.2 Connection Guide

> **Important:** Sammy Prime connects to a **running** TallyPrime 6.2 instance via its local XML/ODBC server (`localhost:9000`). A successful TCP connection alone does not prove XML extraction works—TallyPrime must have a company loaded and respond to XML Collection requests.

### 1. Prerequisites
- TallyPrime 6.2 installed on your Windows computer.
- The company you want to read must be **open/loaded** in TallyPrime.

### 2. Enable XML/ODBC Server in TallyPrime 6.2
1. Open **TallyPrime 6.2** and load your target company.
2. Press **F1 (Help)** → **Settings** → **Connectivity** → **Client/Server Configuration** (or press **F12** depending on your screen).
3. Set **TallyPrime acts as:** `Both` (or `Server`).
4. Set **Port:** `9000` (default).
5. Save the configuration and restart TallyPrime if prompted.

### 3. Verify TallyPrime Port `9000` in PowerShell
Check that TallyPrime is listening on port `9000`:
```powershell
Test-NetConnection -ComputerName localhost -Port 9000
```
Test an actual XML request:
```powershell
Invoke-RestMethod -Uri "http://localhost:9000" -Method Post -ContentType "text/xml" -Body '<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>List of Companies</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT></STATICVARIABLES></DESC></BODY></ENVELOPE>'
```

### 4. Connect Inside Sammy Prime
1. Open **Backup & Restore** in Sammy Prime.
2. Under **TallyPrime Bridge Connection (XML / Local)**, verify Host is `localhost` and Port is `9000`.
3. Click **Test & Connect**.
4. Sammy Prime will query `List of Companies` and populate the **Tally Company Name** dropdown with accessible companies.
5. Select the company, set the Financial Year dates, click **Preview Data** to inspect counts, and click **Start Import** to import supported masters into Sammy Prime's SQLite database.

### 5. Troubleshooting
- **Connection refused / unreachable:** Ensure TallyPrime 6.2 is open, XML/ODBC is enabled on port `9000`, and no other app is using port `9000`.
- **Empty company list:** Make sure at least one company is currently loaded in TallyPrime.
- **Original `.001` backups:** Sammy Prime scans `.001` files read-only for visibility, but live XML extraction requires the company to be opened in TallyPrime 6.2.

---

## E. Application Releases

Download the latest Windows installers from **GitHub Releases**:  
https://github.com/queenhunter/Sammy-Prime/releases/latest

- **NSIS Installer (`.exe`):** Recommended for most Windows users.
- **MSI Installer (`.msi`):** For enterprise/managed Windows deployments.

### Known Limitations & Pending Physical Tests
- Multi-computer physical LAN testing between two separate office PCs is pending user verification.
- Live TallyPrime 6.2 XML extraction should be verified on the office PC with TallyPrime 6.2 running and the target company loaded.


#!/usr/bin/env python3
# GoJak TechOps QR Bridge
# Hanya melayani localhost dan origin resmi TechOps UI.

import atexit
import base64
import hashlib
import hmac
import json
import os
import shutil
import subprocess
import sys
import tempfile
import secrets
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

HOST = "127.0.0.1"
PORT = 47832
ALLOWED_ORIGIN = "https://git-gojak.github.io"
APPROVED_QR_SCRIPT_SHA256 = "e9250b4ba30e148c4a01f09872c1e4ed1e36e4acb8e8aa7455c62c8e4f0823bf"

#APPROVED_QR_SCRIPT_SHA256 = "8b590c7ddff93708294d8df199a68c1dd4d720ec5f6f868ba9eeedefc5d1eb64"
TOKEN = secrets.token_urlsafe(32)
RUNTIME_DIR = Path(tempfile.mkdtemp(prefix="gojak_techops_qr_"))
SCRIPT_PATH = RUNTIME_DIR / "qr.py"
INPUT_PATH = RUNTIME_DIR / "qr_input.json"

selected_folder = ""
script_uploaded = False


def cleanup():
    try:
        shutil.rmtree(RUNTIME_DIR, ignore_errors=True)
    except Exception:
        pass


atexit.register(cleanup)


def choose_folder_windows():
    code = (
        "import tkinter as tk;"
        "from tkinter import filedialog;"
        "r=tk.Tk();r.withdraw();"
        "r.attributes('-topmost', True);"
        "p=filedialog.askdirectory(title='Pilih folder penyimpanan PDF QR');"
        "print(p or '');r.destroy()"
    )

    result = subprocess.run(
        [sys.executable, "-c", code],
        capture_output=True,
        text=True,
        timeout=300,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )

    if result.returncode != 0:
        message = (result.stderr or result.stdout or "Dialog folder gagal dibuka.")
        raise RuntimeError(message.strip())

    return result.stdout.strip().splitlines()[-1] if result.stdout.strip() else ""


class Handler(BaseHTTPRequestHandler):
    server_version = "GoJakTechOpsQR/1.0"

    def log_message(self, fmt, *args):
        # Jangan mencetak token atau isi data perangkat ke terminal.
        print("[QR Bridge] " + (fmt % args))

    def origin_allowed(self):
        return self.headers.get("Origin", "") == ALLOWED_ORIGIN

    def cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", ALLOWED_ORIGIN)
        self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-TechOps-Token")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        if not self.origin_allowed():
            self.send_error(403, "Origin tidak diizinkan.")
            return

        self.send_response(204)
        self.cors_headers()
        self.end_headers()

    def do_GET(self):
        if not self.origin_allowed():
            self.send_error(403, "Origin tidak diizinkan.")
            return

        if urlparse(self.path).path != "/health":
            self.send_json(404, {"success": False, "message": "Endpoint tidak ditemukan."})
            return

        self.send_json(200, {
            "success": True,
            "service": "GoJak TechOps QR Bridge",
            "host": HOST,
            "port": PORT,
        })

    def read_json(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            raise ValueError("Ukuran permintaan tidak valid.")

        if length <= 0 or length > 15 * 1024 * 1024:
            raise ValueError("Ukuran permintaan kosong atau melebihi batas 15 MB.")

        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8"))
        except Exception:
            raise ValueError("Isi permintaan JSON tidak valid.")

    def check_auth(self):
        supplied = self.headers.get("X-TechOps-Token", "")
        return bool(supplied) and hmac.compare_digest(supplied, TOKEN)

    def do_POST(self):
        global selected_folder, script_uploaded

        if not self.origin_allowed():
            self.send_json(403, {"success": False, "message": "Origin tidak diizinkan."})
            return

        if not self.check_auth():
            self.send_json(401, {"success": False, "message": "Token lokal salah atau belum diisi."})
            return

        try:
            payload = self.read_json()
            endpoint = urlparse(self.path).path

            if endpoint == "/status":
                self.send_json(200, {
                    "success": True,
                    "folder": selected_folder,
                    "scriptUploaded": script_uploaded,
                })
                return

            if endpoint == "/choose-folder":
                folder = choose_folder_windows()
                if not folder:
                    self.send_json(200, {
                        "success": True,
                        "cancelled": True,
                        "folder": selected_folder,
                    })
                    return

                path = Path(folder).resolve()
                if not path.is_dir():
                    raise RuntimeError("Folder tujuan tidak ditemukan.")

                selected_folder = str(path)
                self.send_json(200, {
                    "success": True,
                    "cancelled": False,
                    "folder": selected_folder,
                })
                return

            if endpoint == "/upload-script":
                filename = str(payload.get("filename", ""))
                encoded = payload.get("contentBase64", "")

                if not filename.lower().endswith(".py"):
                    raise ValueError("File generator harus berekstensi .py.")

                if not isinstance(encoded, str) or not encoded:
                    raise ValueError("Isi file Python kosong.")

                try:
                    raw_script = base64.b64decode(encoded, validate=True)
                    source = raw_script.decode("utf-8-sig")
                except Exception:
                    raise ValueError("File Python harus menggunakan UTF-8.")

                # Normalisasi BOM dan CRLF agar cocok dengan hash skrip resmi.
                normalized = source.replace("\r\n", "\n").replace("\r", "\n").encode("utf-8")
                digest = hashlib.sha256(normalized).hexdigest()

                if digest != APPROVED_QR_SCRIPT_SHA256:
                    raise ValueError(
                        "Skrip tidak cocok dengan versi QR Generator GoJak yang disetujui. "
                        "Gunakan file qr.py resmi yang disediakan."
                    )

                SCRIPT_PATH.write_bytes(normalized)
                script_uploaded = True

                self.send_json(200, {
                    "success": True,
                    "filename": "qr.py",
                    "sha256": digest,
                    "message": "Skrip QR resmi berhasil diverifikasi dan dimuat.",
                })
                return

            if endpoint == "/generate":
                if not script_uploaded or not SCRIPT_PATH.is_file():
                    raise RuntimeError("Upload dan verifikasi file qr.py terlebih dahulu.")

                if not selected_folder or not Path(selected_folder).is_dir():
                    raise RuntimeError("Pilih folder penyimpanan PDF terlebih dahulu.")

                computers = payload.get("computers") or []
                printers = payload.get("printers") or []
                icons = payload.get("icons") or {}

                if not isinstance(computers, list) or not isinstance(printers, list):
                    raise ValueError("Format daftar perangkat tidak valid.")

                if not computers and not printers:
                    raise ValueError("Belum ada perangkat yang dipilih.")

                if len(computers) > 2000 or len(printers) > 2000:
                    raise ValueError("Jumlah perangkat melebihi batas yang diizinkan.")

                seen = set()
                for group in (computers, printers):
                    for item in group:
                        if not isinstance(item, dict):
                            raise ValueError("Format data perangkat tidak valid.")

                        serial = str(item.get("serial", "")).strip()
                        name = str(item.get("name", "")).strip()

                        if not serial:
                            raise ValueError("Ada perangkat terpilih tanpa serial.")
                        if not name:
                            raise ValueError("Ada perangkat terpilih tanpa nama/unit.")

                        key = serial.casefold()
                        if key in seen:
                            raise ValueError("Ada serial duplikat pada pilihan QR.")
                        seen.add(key)

                for icon_key in ("computer", "printer"):
                    group = computers if icon_key == "computer" else printers
                    if not group:
                        continue

                    encoded_icon = icons.get(icon_key, "")
                    try:
                        icon_bytes = base64.b64decode(encoded_icon, validate=True)
                    except Exception:
                        raise ValueError("Ikon " + icon_key + " tidak valid.")

                    if not icon_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
                        raise ValueError("Ikon " + icon_key + " bukan PNG yang valid.")

                input_data = {
                    "computers": computers,
                    "printers": printers,
                    "icons": icons,
                }
                INPUT_PATH.write_text(
                    json.dumps(input_data, ensure_ascii=False),
                    encoding="utf-8",
                )

                output_dir = Path(selected_folder)
                computer_pdf = output_dir / "Cetak_Stiker_Komputer.pdf"
                printer_pdf = output_dir / "Cetak_Stiker_Printer.pdf"

                # Hapus keluaran lama agar tidak salah dianggap sebagai hasil baru.
                if computers and computer_pdf.exists():
                    computer_pdf.unlink()
                if printers and printer_pdf.exists():
                    printer_pdf.unlink()

                try:
                    result = subprocess.run(
                        [
                            sys.executable,
                            str(SCRIPT_PATH),
                            "--input",
                            str(INPUT_PATH),
                            "--output-dir",
                            str(output_dir),
                        ],
                        cwd=str(RUNTIME_DIR),
                        capture_output=True,
                        text=True,
                        timeout=300,
                    )
                except subprocess.TimeoutExpired:
                    raise RuntimeError("Pembuatan PDF melewati batas waktu 5 menit.")

                if result.returncode != 0:
                    detail = (result.stderr or result.stdout or "Tidak ada detail kesalahan.")
                    raise RuntimeError("Generator gagal: " + detail[-2500:])

                files = []

                if computers:
                    if not computer_pdf.is_file() or computer_pdf.stat().st_size == 0:
                        raise RuntimeError("PDF komputer tidak berhasil dibuat.")
                    files.append({
                        "type": "computer",
                        "name": computer_pdf.name,
                        "path": str(computer_pdf),
                        "count": len(computers),
                    })

                if printers:
                    if not printer_pdf.is_file() or printer_pdf.stat().st_size == 0:
                        raise RuntimeError("PDF printer tidak berhasil dibuat.")
                    files.append({
                        "type": "printer",
                        "name": printer_pdf.name,
                        "path": str(printer_pdf),
                        "count": len(printers),
                    })

                self.send_json(200, {
                    "success": True,
                    "folder": str(output_dir),
                    "files": files,
                    "message": "PDF berhasil dibuat.",
                })
                return

            if endpoint == "/open-folder":
                if not selected_folder or not Path(selected_folder).is_dir():
                    raise RuntimeError("Folder penyimpanan belum dipilih.")

                if not hasattr(os, "startfile"):
                    raise RuntimeError("Membuka folder otomatis hanya didukung di Windows.")

                os.startfile(selected_folder)
                self.send_json(200, {"success": True, "message": "Folder dibuka."})
                return

            self.send_json(404, {"success": False, "message": "Endpoint tidak ditemukan."})

        except Exception as error:
            self.send_json(400, {
                "success": False,
                "message": str(error) or "Permintaan gagal diproses.",
            })


def main():
    if os.name != "nt":
        print("QR Bridge ini dirancang untuk Windows.")
        input("Tekan Enter untuk keluar...")
        return

    try:
        server = ThreadingHTTPServer((HOST, PORT), Handler)
    except OSError as error:
        print(f"Gagal menjalankan QR Bridge pada {HOST}:{PORT}: {error}")
        input("Tekan Enter untuk keluar...")
        return

    server.daemon_threads = True

    print("=" * 58)
    print("GOJAK TECHOPS — QR BRIDGE")
    print("=" * 58)
    print(f"Alamat lokal : http://{HOST}:{PORT}")
    print(f"Origin resmi : {ALLOWED_ORIGIN}")
    print("")
    print("TOKEN LOKAL (masukkan ke halaman QR Generator):")
    print(TOKEN)
    print("")
    print("Jangan bagikan token ini kepada orang lain.")
    print("Biarkan jendela ini tetap terbuka selama membuat PDF.")
    print("Tekan Ctrl+C untuk menghentikan layanan.")
    print("=" * 58)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nMenghentikan QR Bridge...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()

import os
import shutil
import subprocess
from typing import Optional
import pypdf

class PdfEngineError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message

class InvalidPasswordError(PdfEngineError):
    def __init__(self, message: str = "Invalid password for encrypted document."):
        super().__init__("INVALID_PASSWORD", message)

class PasswordRequiredError(PdfEngineError):
    def __init__(self, message: str = "Document is encrypted. Password is required."):
        super().__init__("PASSWORD_REQUIRED", message)

class ProcessingTimeoutError(PdfEngineError):
    def __init__(self, message: str = "Processing exceeded time limit."):
        super().__init__("PROCESSING_TIMEOUT", message)

def find_ghostscript_binary() -> Optional[str]:
    """Detects gs or gswin64c binary on system PATH."""
    for binary in ["gs", "gswin64c", "gswin32c"]:
        path = shutil.which(binary)
        if path:
            return path
    return None

def find_qpdf_binary() -> Optional[str]:
    """Detects qpdf binary on system PATH."""
    return shutil.which("qpdf")

def compress_pdf(
    input_path: str,
    output_path: str,
    preset: str = "ebook",
    timeout_seconds: int = 60,
) -> int:
    """
    Compresses a PDF document using Ghostscript if available,
    or falls back to pypdf stream compression.
    Presets: 'screen' (low DPI), 'ebook' (medium DPI), 'prepress' (high quality).
    """
    gs_bin = find_ghostscript_binary()

    if gs_bin:
        gs_preset_map = {
            "screen": "/screen",
            "ebook": "/ebook",
            "prepress": "/prepress",
        }
        gs_setting = gs_preset_map.get(preset, "/ebook")

        cmd = [
            gs_bin,
            "-sDEVICE=pdfwrite",
            "-dCompatibilityLevel=1.4",
            f"-dPDFSETTINGS={gs_setting}",
            "-dNOPAUSE",
            "-dQUIET",
            "-dBATCH",
            f"-sOutputFile={output_path}",
            input_path,
        ]

        try:
            subprocess.run(
                cmd,
                capture_output=True,
                check=True,
                timeout=timeout_seconds,
            )
        except subprocess.TimeoutExpired:
            raise ProcessingTimeoutError("Ghostscript compression timed out.")
        except subprocess.CalledProcessError:
            raise PdfEngineError("PROCESSING_FAILED", "Ghostscript compression failed.")

    else:
        # High-compatibility pypdf stream optimizer fallback
        try:
            reader = pypdf.PdfReader(input_path)
            if reader.is_encrypted:
                raise PasswordRequiredError("Cannot compress password-protected PDF without unlocking first.")

            writer = pypdf.PdfWriter()
            for page in reader.pages:
                page.compress_content_streams()
                writer.add_page(page)

            writer.add_metadata(reader.metadata or {})
            with open(output_path, "wb") as f_out:
                writer.write(f_out)

        except PdfEngineError:
            raise
        except Exception as e:
            raise PdfEngineError("PROCESSING_FAILED", f"Compression failed: {str(e)}")

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "Compression produced empty output.")

    return os.path.getsize(output_path)

def protect_pdf(
    input_path: str,
    output_path: str,
    password: str,
    timeout_seconds: int = 30,
) -> int:
    """
    Encrypts a PDF document with 128/256-bit AES encryption using qpdf or pypdf fallback.
    """
    if not password:
        raise PdfEngineError("PASSWORD_REQUIRED", "Password cannot be empty.")

    qpdf_bin = find_qpdf_binary()

    if qpdf_bin:
        cmd = [
            qpdf_bin,
            "--encrypt",
            password,
            password,
            "256",
            "--",
            input_path,
            output_path,
        ]
        try:
            subprocess.run(
                cmd,
                capture_output=True,
                check=True,
                timeout=timeout_seconds,
            )
        except subprocess.TimeoutExpired:
            raise ProcessingTimeoutError("Encryption timed out.")
        except subprocess.CalledProcessError:
            raise PdfEngineError("PROCESSING_FAILED", "qpdf encryption failed.")

    else:
        try:
            reader = pypdf.PdfReader(input_path)
            writer = pypdf.PdfWriter()
            for page in reader.pages:
                writer.add_page(page)

            writer.encrypt(password, algorithm="AES-256")
            with open(output_path, "wb") as f_out:
                writer.write(f_out)

        except Exception as e:
            raise PdfEngineError("PROCESSING_FAILED", f"Encryption failed: {str(e)}")

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "Encryption produced empty output.")

    return os.path.getsize(output_path)

def unlock_pdf(
    input_path: str,
    output_path: str,
    password: str,
    timeout_seconds: int = 30,
) -> int:
    """
    Decrypts a password-protected PDF document.
    """
    if not password:
        raise PasswordRequiredError("Password is required to decrypt this document.")

    qpdf_bin = find_qpdf_binary()

    if qpdf_bin:
        cmd = [
            qpdf_bin,
            f"--password={password}",
            "--decrypt",
            input_path,
            output_path,
        ]
        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                timeout=timeout_seconds,
            )
            if proc.returncode != 0:
                stderr = proc.stderr.decode("utf-8", errors="ignore").lower()
                if "invalid password" in stderr or "password" in stderr:
                    raise InvalidPasswordError("Invalid password provided.")
                raise PdfEngineError("PROCESSING_FAILED", "Decryption failed.")
        except subprocess.TimeoutExpired:
            raise ProcessingTimeoutError("Decryption timed out.")

    else:
        try:
            reader = pypdf.PdfReader(input_path)
            if not reader.is_encrypted:
                # File is already unencrypted
                shutil.copyfile(input_path, output_path)
                return os.path.getsize(output_path)

            decrypt_res = reader.decrypt(password)
            if decrypt_res == 0: # 0 means decryption failed in pypdf
                raise InvalidPasswordError("Invalid password provided.")

            writer = pypdf.PdfWriter()
            for page in reader.pages:
                writer.add_page(page)

            with open(output_path, "wb") as f_out:
                writer.write(f_out)

        except PdfEngineError:
            raise
        except Exception as e:
            raise PdfEngineError("PROCESSING_FAILED", f"Decryption failed: {str(e)}")

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "Decryption produced empty output.")

    return os.path.getsize(output_path)

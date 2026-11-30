
#!/usr/bin/env python3
# GOJAK_TECHOPS_QR_GENERATOR_V1
# Generator QR stiker GoJak TechOps.
# Input JSON berasal dari TechOps QR Bridge; tidak membaca CSV.

import argparse
import base64
import io
import json
import os
import tempfile
from pathlib import Path

import qrcode
from qrcode.image.styledpil import StyledPilImage
from qrcode.image.styles.moduledrawers import RoundedModuleDrawer
from PIL import Image, ImageDraw, ImageFont

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas


def load_font(draw, text, max_width, bold=True, initial_size=36):
    candidates = (
        [r"C:\Windows\Fonts\arialbd.ttf", r"C:\Windows\Fonts\Arial.ttf"]
        if bold else
        [r"C:\Windows\Fonts\arial.ttf"]
    )
    for font_path in candidates:
        if not os.path.exists(font_path):
            continue
        size = initial_size
        while size >= 8:
            try:
                font = ImageFont.truetype(font_path, size)
                bbox = draw.textbbox((0, 0), text, font=font)
                if bbox[2] - bbox[0] <= max_width:
                    return font
                size -= 2
            except Exception:
                break
    return ImageFont.load_default()


def create_qr_image(serial, label, icon_bytes, output_path):
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_H,
        box_size=10,
        border=2,
    )
    qr.add_data(serial)
    qr.make(fit=True)

    qr_image = qr.make_image(
        image_factory=StyledPilImage,
        module_drawer=RoundedModuleDrawer(),
    ).convert("RGBA")

    qr_w, qr_h = qr_image.size

    if icon_bytes:
        try:
            icon = Image.open(io.BytesIO(icon_bytes)).convert("RGBA")
            icon_size = max(24, int(qr_w * 0.18))
            icon = icon.resize(
                (icon_size, icon_size),
                Image.Resampling.LANCZOS,
            )

            bg_size = int(icon_size * 1.30)
            circle = Image.new("RGBA", (bg_size, bg_size), (0, 0, 0, 0))
            ImageDraw.Draw(circle).ellipse(
                (0, 0, bg_size - 1, bg_size - 1),
                fill="white",
            )

            bg_pos = ((qr_w - bg_size) // 2, (qr_h - bg_size) // 2)
            icon_pos = ((qr_w - icon_size) // 2, (qr_h - icon_size) // 2)

            qr_image.alpha_composite(circle, bg_pos)
            qr_image.alpha_composite(icon, icon_pos)
        except Exception as error:
            raise RuntimeError(f"Ikon QR tidak dapat diproses: {error}")

    label_padding = 120
    final_image = Image.new(
        "RGBA",
        (qr_w, qr_h + label_padding),
        "white",
    )
    final_image.alpha_composite(qr_image, (0, 0))

    draw = ImageDraw.Draw(final_image)
    max_text_width = int(qr_w * 0.96)

    font_serial = load_font(
        draw, serial, max_text_width, bold=True, initial_size=36
    )
    font_label = load_font(
        draw, label, max_text_width, bold=True, initial_size=28
    )

    bbox_serial = draw.textbbox((0, 0), serial, font=font_serial)
    serial_width = bbox_serial[2] - bbox_serial[0]
    serial_height = bbox_serial[3] - bbox_serial[1]

    draw.text(
        ((qr_w - serial_width) // 2, qr_h + 6),
        serial,
        fill="black",
        font=font_serial,
    )

    bbox_label = draw.textbbox((0, 0), label, font=font_label)
    label_width = bbox_label[2] - bbox_label[0]

    draw.text(
        ((qr_w - label_width) // 2, qr_h + serial_height + 16),
        label,
        fill="black",
        font=font_label,
    )

    final_image.save(output_path, format="PNG")


def generate_pdf(rows, icon_bytes, output_pdf):
    if not rows:
        return 0

    page_w, page_h = A4
    margin_left = 4 * mm
    margin_top = 4 * mm

    sticker_w = 18.8 * mm
    sticker_h = 25.5 * mm
    gap_x = 1.5 * mm
    gap_y = 1.2 * mm

    cols = 10
    rows_per_page = 11
    items_per_page = cols * rows_per_page

    # Pastikan seluruh grid masih berada di area A4.
    used_w = margin_left + cols * sticker_w + (cols - 1) * gap_x
    used_h = margin_top + rows_per_page * sticker_h + (rows_per_page - 1) * gap_y
    if used_w > page_w or used_h > page_h:
        raise RuntimeError("Ukuran grid stiker melebihi area kertas A4.")

    output_pdf = Path(output_pdf)
    output_pdf.parent.mkdir(parents=True, exist_ok=True)

    pdf = canvas.Canvas(str(output_pdf), pagesize=A4)

    with tempfile.TemporaryDirectory(prefix="gojak_qr_") as temp_dir:
        for index, item in enumerate(rows):
            serial = str(item.get("serial", "")).strip()
            label = str(item.get("name", "")).strip()

            if not serial:
                raise ValueError("Ada data terpilih tanpa serial.")
            if not label:
                label = "Nama tidak tersedia"

            image_path = os.path.join(temp_dir, f"qr_{index:05d}.png")
            create_qr_image(serial, label, icon_bytes, image_path)

            position = index % items_per_page
            col_index = position % cols
            row_index = position // cols

            x = margin_left + col_index * (sticker_w + gap_x)
            y = page_h - margin_top - (row_index + 1) * sticker_h - row_index * gap_y

            pdf.drawImage(
                image_path,
                x,
                y,
                width=sticker_w,
                height=sticker_h,
                preserveAspectRatio=False,
                mask="auto",
            )

            pdf.setLineWidth(0.25)
            pdf.setDash(1, 1)
            pdf.rect(x, y, sticker_w, sticker_h)

            if position == items_per_page - 1 and index < len(rows) - 1:
                pdf.showPage()

    pdf.save()
    return len(rows)


def decode_icon(value, label):
    if not value:
        raise ValueError(f"Ikon {label} tidak dikirim dari TechOps.")
    try:
        return base64.b64decode(value, validate=True)
    except Exception as error:
        raise ValueError(f"Data ikon {label} tidak valid: {error}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output-dir", required=True)
    args = parser.parse_args()

    input_path = Path(args.input)
    output_dir = Path(args.output_dir)

    with input_path.open("r", encoding="utf-8") as file:
        payload = json.load(file)

    computers = payload.get("computers") or []
    printers = payload.get("printers") or []
    icons = payload.get("icons") or {}

    output_dir.mkdir(parents=True, exist_ok=True)

    results = {}

    if computers:
        computer_icon = decode_icon(icons.get("computer"), "komputer")
        target = output_dir / "Cetak_Stiker_Komputer.pdf"
        results["computers"] = generate_pdf(
            computers,
            computer_icon,
            target,
        )

    if printers:
        printer_icon = decode_icon(icons.get("printer"), "printer")
        target = output_dir / "Cetak_Stiker_Printer.pdf"
        results["printers"] = generate_pdf(
            printers,
            printer_icon,
            target,
        )

    print(json.dumps({
        "success": True,
        "results": results,
        "output_dir": str(output_dir),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()

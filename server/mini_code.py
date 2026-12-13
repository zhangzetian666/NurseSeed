"""Decode only bounded raster images. Client-facing files contain pixels, never the uploaded bytes."""
from io import BytesIO

from PIL import Image, ImageOps

from storage import Refused

MAX_FILE = 2 * 1024 * 1024
MAX_REQUEST = MAX_FILE + 16 * 1024  # Allow multipart headers, CSRF token and version.
MAX_OUTPUT = 1024 * 1024
MAX_SIDE = 2048


def normalize_code(upload):
    if not upload:
        raise Refused("请选择正式小程序码图片。")
    raw = upload.stream.read(MAX_FILE + 1)
    if len(raw) > MAX_FILE:
        raise Refused("图片不能超过 2 MB。", 413)
    try:
        with Image.open(BytesIO(raw), formats=("PNG", "JPEG")) as source:
            if max(source.size) > MAX_SIDE:
                raise Refused("图片宽高均不能超过 2048 像素。")
            if getattr(source, "is_animated", False):
                raise Refused("请上传单帧静态图片。")
            # Reject oversized dimensions before decompressing pixel data. Flatten
            # transparency onto white and never pass through EXIF, text, ICC or a filename.
            pixels = ImageOps.exif_transpose(source).convert("RGBA")
            clean = Image.new("RGB", pixels.size, "white")
            clean.paste(pixels, mask=pixels.getchannel("A"))
            clean.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        raise Refused("请上传完整、可识别的 PNG 或 JPEG 图片。") from None
    encoded = BytesIO()
    clean.save(encoded, "PNG")
    if encoded.tell() <= MAX_OUTPUT:
        return "image/png", encoded.getvalue()
    encoded = BytesIO()
    clean.save(encoded, "JPEG", quality=92)
    if encoded.tell() > MAX_OUTPUT:
        raise Refused("图片处理后仍超过 1 MB，请选择更小的原图。", 413)
    return "image/jpeg", encoded.getvalue()

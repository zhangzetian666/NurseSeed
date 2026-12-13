package com.nurseseed.studio;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.media.ExifInterface;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;
import org.xmlpull.v1.XmlPullParser;
import org.xmlpull.v1.XmlPullParserFactory;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** Storage Access Framework documents stay in memory. No provider path is used for filesystem I/O. */
final class Imports {
    private Imports() {}

    private static final int MB = 1024 * 1024;
    private static final int ROW_LIMIT = 50_001; // header and 50,000 data rows
    private static final int COL_LIMIT = 250;
    private static final int SIZE_LIMIT = 9_000_000;
    private static final String TABLE_LIMIT = "请限制在 250 列、5 万行以内。";
    private static final String TOO_BIG = "表格过大，请拆分后重试。";
    private static final String BAD_XLSX = "无法读取首张工作表，请用 Excel 重新保存为 XLSX 或 CSV。";

    static Object read(Context context, Uri uri, String op) throws Exception {
        if (uri == null) return null;
        if (!ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) throw new Exception("请使用系统文件选择器。");
        int limit;
        String error;
        switch (op) {
            case "bibliography": limit = 3 * MB; error = "请分批导入，每批文件不超过 3 MB。"; break;
            case "mini": limit = 2 * MB; error = "请使用 2 MB 以内的小程序码图片。"; break;
            case "coverPhoto": limit = 12 * MB; error = "照片应在 12 MB 以内。"; break;
            case "sheet": limit = 20 * MB; error = "请将表格分为每个文件不超过 20 MB。"; break;
            default: throw new Exception("不支持的导入操作。");
        }
        ContentResolver resolver = context.getContentResolver();
        String name = "数据表";
        try (Cursor cursor = resolver.query(uri, new String[] {OpenableColumns.DISPLAY_NAME},
                null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && !cursor.isNull(0)) name = cursor.getString(0);
        } catch (RuntimeException ignored) {
            // Some document providers expose a stream but no name or content length.
        }
        byte[] data;
        try (InputStream in = resolver.openInputStream(uri)) {
            if (in == null) throw new IOException("无法打开文件。");
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[16384];
            int n;
            while ((n = in.read(chunk)) != -1) {
                if (n + buffer.size() > limit) throw new Exception(error);
                buffer.write(chunk, 0, n);
            }
            data = buffer.toByteArray();
        }
        if (data.length == 0) throw new Exception("所选文件为空。");
        if (op.equals("bibliography")) return decode(data);
        if (op.equals("sheet")) return sheet(data, name);
        return image(data, op.equals("mini"));
    }

    private static String decode(byte[] bytes) throws Exception {
        int start = 0;
        Charset charset = StandardCharsets.UTF_8;
        if (bytes.length >= 3 && bytes[0] == (byte) 0xef && bytes[1] == (byte) 0xbb && bytes[2] == (byte) 0xbf) {
            start = 3;
        } else if (bytes.length >= 2 && bytes[0] == (byte) 0xff && bytes[1] == (byte) 0xfe) {
            start = 2;
            charset = StandardCharsets.UTF_16LE;
        } else if (bytes.length >= 2 && bytes[0] == (byte) 0xfe && bytes[1] == (byte) 0xff) {
            start = 2;
            charset = StandardCharsets.UTF_16BE;
        }
        try {
            return charset.newDecoder().decode(ByteBuffer.wrap(bytes, start, bytes.length - start)).toString();
        } catch (CharacterCodingException invalid) {
            if (start == 0) {
                try {
                    return Charset.forName("GB18030").newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
                } catch (CharacterCodingException malformed) {
                    // Report a readable error below instead of retaining corrupted data.
                }
            }
            throw new Exception("无法识别文本编码，请转存为 UTF-8 后重试。");
        }
    }

    private static String image(byte[] bytes, boolean mini) throws Exception {
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
        int w = options.outWidth, h = options.outHeight, longest = Math.max(w, h);
        if (w < 1 || h < 1 || !("image/png".equals(options.outMimeType) || "image/jpeg".equals(options.outMimeType)))
            throw new Exception("请选择有效的 PNG 或 JPEG 图片。");
        if (mini && longest > 2400) throw new Exception("图片尺寸不能超过 2400 像素。");
        if ((long) w * h > 40_000_000) throw new Exception("照片尺寸过大，请缩小后重试。");
        int orientation = 1;
        try {
            ExifInterface exif = new ExifInterface(new ByteArrayInputStream(bytes));
            orientation = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, 1);
        } catch (IOException ignored) {
            // Decodable files without EXIF still have a valid default orientation.
        }
        if (orientation < 1 || orientation > 8) orientation = 1;
        options.inJustDecodeBounds = false;
        options.inSampleSize = 1;
        if (!mini) while (longest / options.inSampleSize >= 3840) options.inSampleSize *= 2;
        Bitmap source = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
        if (source == null) throw new Exception("无法解码图片。");
        double scale = mini ? 1.0 : Math.min(1.0, 1920.0 / longest);
        int width = Math.max(1, (int) (w * scale)), height = Math.max(1, (int) (h * scale));
        boolean swap = orientation >= 5;
        Bitmap dest = Bitmap.createBitmap(swap ? height : width, swap ? width : height, Bitmap.Config.ARGB_8888);
        try {
            try {
                Canvas canvas = new Canvas(dest);
                if (!mini) canvas.drawColor(Color.WHITE);
                canvas.translate(dest.getWidth() / 2f, dest.getHeight() / 2f);
                if (orientation == 2 || orientation == 5 || orientation == 7) canvas.scale(-1, 1);
                if (orientation == 4) canvas.scale(1, -1);
                if (orientation == 3) canvas.rotate(180);
                if (orientation == 5 || orientation == 6) canvas.rotate(90);
                if (orientation == 7 || orientation == 8) canvas.rotate(270);
                RectF rect = new RectF(-width / 2f, -height / 2f, width / 2f, height / 2f);
                canvas.drawBitmap(source, null, rect, new Paint(Paint.FILTER_BITMAP_FLAG));
            } finally {
                source.recycle();
            }
            // Re-encoding a fresh bitmap removes EXIF location and camera metadata.
            ByteArrayOutputStream encoded = new ByteArrayOutputStream();
            Bitmap.CompressFormat format = mini ? Bitmap.CompressFormat.PNG : Bitmap.CompressFormat.JPEG;
            if (!dest.compress(format, 88, encoded)) throw new Exception("图片保存失败。");
            return (mini ? "data:image/png;base64," : "data:image/jpeg;base64,")
                    + Base64.encodeToString(encoded.toByteArray(), Base64.NO_WRAP);
        } finally {
            dest.recycle();
        }
    }

    private static JSONObject sheet(byte[] bytes, String name) throws Exception {
        String normalized = name.toLowerCase(Locale.ROOT);
        Rows rows = new Rows();
        if (normalized.endsWith(".xls") || (bytes.length > 2 && bytes[0] == (byte) 0xd0 && bytes[1] == (byte) 0xcf))
            throw new Exception("请先将旧版 XLS 文件另存为 XLSX 或 CSV。");
        if (normalized.endsWith(".xlsx") || (bytes.length > 2 && bytes[0] == 'P' && bytes[1] == 'K' && bytes[2] == 3)) {
            try {
                new Workbook().read(bytes, rows);
            } catch (IllegalArgumentException invalid) {
                throw invalid;
            } catch (Exception malformed) {
                throw new Exception(BAD_XLSX);
            }
        } else {
            String text = decode(bytes);
            if (text.indexOf(0) >= 0) throw new Exception("请选择 CSV、TSV 或 XLSX 文件。");
            csv(text, normalized.endsWith(".tsv") ? '\t' : separator(text), rows);
        }
        return rows.result(name);
    }

    private static final class Rows {
        final JSONArray data = new JSONArray();
        int width;
        int characters;

        void add(List<String> values) {
            if (values.size() > COL_LIMIT) throw new IllegalArgumentException(TABLE_LIMIT);
            boolean empty = true;
            for (String value : values) if (!value.isEmpty()) { empty = false; break; }
            if (empty) return;
            if (data.length() >= ROW_LIMIT) throw new IllegalArgumentException(TABLE_LIMIT);
            width = Math.max(width, values.size());
            JSONArray row = new JSONArray();
            for (String value : values) {
                characters += value.length();
                row.put(value);
            }
            data.put(row);
            if (characters + data.length() * width * 3 > SIZE_LIMIT)
                throw new IllegalArgumentException(TOO_BIG);
        }

        JSONObject result(String name) throws Exception {
            if (data.length() < 2) throw new Exception("首张表需包含表头及至少一行数据。");
            for (int i = 0; i < data.length(); i++) {
                JSONArray row = data.getJSONArray(i);
                while (row.length() < width) row.put("");
            }
            return new JSONObject().put("name", name).put("rows", data);
        }
    }

    private static char separator(String text) {
        int commas = 0, tabs = 0, semis = 0;
        boolean quoted = false;
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (ch == '"') quoted = !quoted;
            if (quoted) continue;
            if (ch == ',') commas++;
            if (ch == '\t') tabs++;
            if (ch == ';') semis++;
            if ((ch == '\n' || ch == '\r') && commas + tabs + semis > 0) break;
        }
        return tabs > commas && tabs >= semis ? '\t' : semis > commas ? ';' : ',';
    }

    private static void csv(String text, char separator, Rows rows) {
        List<String> row = new ArrayList<>();
        StringBuilder field = new StringBuilder();
        boolean quoted = false;
        for (int i = 0; i <= text.length(); i++) {
            char ch = i == text.length() ? '\n' : text.charAt(i);
            if (ch == '"') {
                if (quoted && i + 1 < text.length() && text.charAt(i + 1) == '"') {
                    field.append('"');
                    i++;
                } else if (quoted || field.length() == 0) {
                    quoted = !quoted;
                } else {
                    field.append(ch);
                }
            } else if (!quoted && (ch == separator || ch == '\r' || ch == '\n')) {
                row.add(field.toString().trim());
                if (row.size() > COL_LIMIT) throw new IllegalArgumentException(TABLE_LIMIT);
                field.setLength(0);
                if (ch != separator) {
                    rows.add(row);
                    row.clear();
                    if (ch == '\r' && i + 1 < text.length() && text.charAt(i + 1) == '\n') i++;
                }
            } else {
                field.append(ch);
            }
            if (field.length() > SIZE_LIMIT) throw new IllegalArgumentException(TOO_BIG);
        }
        if (quoted) throw new IllegalArgumentException("表格引号不完整，请检查原文件。");
    }

    // Bound both passes, including entries skipped before a selected XML part. No ZIP entry
    // is ever extracted to disk and external workbook relationships are never dereferenced.
    private static final class BoundedZipPart extends FilterInputStream {
        private int remaining = 48 * MB;
        BoundedZipPart(ZipInputStream zip) { super(zip); }

        @Override public int read(byte[] buffer, int off, int len) throws IOException {
            int n = in.read(buffer, off, Math.min(len, remaining + 1));
            if (n > 0 && (remaining -= n) < 0) throw new IllegalArgumentException(TOO_BIG);
            return n;
        }

        @Override public int read() throws IOException {
            int b = in.read();
            if (b >= 0 && --remaining < 0) throw new IllegalArgumentException(TOO_BIG);
            return b;
        }

        @Override public void close() {
            // Each pull parser sees only this part. The owner closes the entire archive.
        }
    }

    private static final class Workbook {
        private final List<String> strings = new ArrayList<>();
        private final List<Boolean> dates = new ArrayList<>();
        private final Map<String, String> relationships = new HashMap<>();
        private String sheetId;
        private boolean date1904;

        void read(byte[] bytes, Rows rows) throws Exception {
            visit(bytes, null, rows);
            String target = relationships.get(sheetId);
            if (target == null) throw new IllegalArgumentException(BAD_XLSX);
            URI path = new URI("/xl/workbook.xml").resolve(new URI(target)).normalize();
            if (path.isAbsolute() || path.getRawAuthority() != null || path.getRawQuery() != null
                    || path.getRawFragment() != null || !path.getPath().startsWith("/xl/"))
                throw new IllegalArgumentException(BAD_XLSX);
            visit(bytes, path.getPath().substring(1), rows);
        }

        private void visit(byte[] bytes, String target, Rows rows) throws Exception {
            try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(bytes))) {
                BoundedZipPart part = new BoundedZipPart(zip);
                Set<String> seen = new HashSet<>();
                byte[] buffer = new byte[8192];
                ZipEntry entry;
                while ((entry = zip.getNextEntry()) != null) {
                    String name = entry.getName();
                    if (seen.size() >= 4096 || name.length() > 512 || !seen.add(name))
                        throw new IllegalArgumentException(BAD_XLSX);
                    if (target == null) {
                        switch (name) {
                            case "xl/workbook.xml": workbook(xml(part)); break;
                            case "xl/_rels/workbook.xml.rels": links(xml(part)); break;
                            case "xl/sharedStrings.xml": sharedStrings(xml(part)); break;
                            case "xl/styles.xml": styles(xml(part)); break;
                        }
                    } else if (name.equals(target)) {
                        worksheet(xml(part), rows);
                        return;
                    }
                    while (part.read(buffer) != -1) { /* consume through the same inflated byte limit */ }
                }
            }
            if (target != null) throw new IllegalArgumentException(BAD_XLSX);
        }

        private static XmlPullParser xml(InputStream part) throws Exception {
            XmlPullParserFactory f = XmlPullParserFactory.newInstance();
            f.setNamespaceAware(true);
            XmlPullParser p = f.newPullParser();
            // Some KXml versions reject setting unsupported features even to false.
            if (p.getFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL))
                p.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL, false);
            p.setInput(part, null);
            return p;
        }

        private static int next(XmlPullParser p) throws Exception {
            int type = p.nextToken();
            if (type == XmlPullParser.DOCDECL || p.getDepth() > 96
                    || (type == XmlPullParser.ENTITY_REF && p.getText() == null))
                throw new IllegalArgumentException(BAD_XLSX);
            return type;
        }

        private static String attr(XmlPullParser p, String name) {
            for (int i = 0; i < p.getAttributeCount(); i++)
                if (name.equals(p.getAttributeName(i))) return p.getAttributeValue(i);
            return "";
        }

        private void workbook(XmlPullParser p) throws Exception {
            int e;
            while ((e = next(p)) != XmlPullParser.END_DOCUMENT) {
                if (e != XmlPullParser.START_TAG) continue;
                if ("workbookPr".equals(p.getName()))
                    date1904 = "1".equals(attr(p, "date1904")) || "true".equals(attr(p, "date1904"));
                if (sheetId == null && "sheet".equals(p.getName())) sheetId = attr(p, "id");
            }
        }

        private void links(XmlPullParser p) throws Exception {
            int e;
            while ((e = next(p)) != XmlPullParser.END_DOCUMENT) {
                if (e != XmlPullParser.START_TAG || !"Relationship".equals(p.getName())) continue;
                if (attr(p, "Type").endsWith("/worksheet") && !"External".equalsIgnoreCase(attr(p, "TargetMode"))) {
                    if (relationships.size() >= 4096) throw new IllegalArgumentException(TOO_BIG);
                    relationships.put(attr(p, "Id"), attr(p, "Target"));
                }
            }
        }

        private void sharedStrings(XmlPullParser p) throws Exception {
            int e, size = 0;
            while ((e = next(p)) != XmlPullParser.END_DOCUMENT) {
                if (e != XmlPullParser.START_TAG || !"si".equals(p.getName())) continue;
                String text = richText(p);
                size += text.length() + 3;
                if (size > SIZE_LIMIT || strings.size() >= 250_000) throw new IllegalArgumentException(TOO_BIG);
                strings.add(text);
            }
        }

        private static String richText(XmlPullParser p) throws Exception {
            int depth = p.getDepth();
            StringBuilder text = new StringBuilder();
            boolean phonetics = false;
            while (true) {
                int e = next(p);
                if (e == XmlPullParser.END_DOCUMENT) throw new IllegalArgumentException(BAD_XLSX);
                if (e == XmlPullParser.END_TAG && p.getDepth() == depth) return text.toString();
                if ("rPh".equals(p.getName())) phonetics = e == XmlPullParser.START_TAG;
                if (!phonetics && e == XmlPullParser.START_TAG && "t".equals(p.getName())) {
                    text.append(p.nextText());
                    if (text.length() > 65536) throw new IllegalArgumentException(TOO_BIG);
                }
            }
        }

        private void styles(XmlPullParser p) throws Exception {
            Set<Integer> customDates = new HashSet<>();
            boolean cellStyles = false;
            int e;
            while ((e = next(p)) != XmlPullParser.END_DOCUMENT) {
                if ("cellXfs".equals(p.getName())) cellStyles = e == XmlPullParser.START_TAG;
                if (e != XmlPullParser.START_TAG) continue;
                String id = attr(p, "numFmtId");
                if (id.isEmpty() && !(cellStyles && "xf".equals(p.getName()))) continue;
                int n = id.isEmpty() ? 0 : Integer.parseInt(id);
                if ("numFmt".equals(p.getName())) {
                    String format = attr(p, "formatCode").toLowerCase(Locale.ROOT)
                            .replaceAll("\"[^\"]*\"|\\[[^\\]]*\\]|\\\\.", "");
                    if (format.contains("y") || format.contains("d")) customDates.add(n);
                }
                if (cellStyles && "xf".equals(p.getName())) {
                    if (dates.size() >= 65536) throw new IllegalArgumentException(TOO_BIG);
                    dates.add((n >= 14 && n <= 22) || (n >= 27 && n <= 36)
                            || (n >= 45 && n <= 47) || (n >= 50 && n <= 58) || customDates.contains(n));
                }
            }
        }

        private static int column(String reference, int sequential) {
            if (reference.isEmpty()) return sequential;
            int index = 0;
            for (int i = 0; i < reference.length(); i++) {
                char ch = reference.charAt(i);
                if (ch < 'A' || ch > 'Z') break;
                index = index * 26 + ch - 'A' + 1;
                if (index > COL_LIMIT) throw new IllegalArgumentException(TABLE_LIMIT);
            }
            if (index <= sequential) throw new IllegalArgumentException(BAD_XLSX);
            return index - 1;
        }

        private void worksheet(XmlPullParser p, Rows rows) throws Exception {
            List<String> row = null;
            int e;
            while ((e = next(p)) != XmlPullParser.END_DOCUMENT) {
                if (e == XmlPullParser.START_TAG && "row".equals(p.getName())) row = new ArrayList<>();
                if (row == null) continue;
                if (e == XmlPullParser.START_TAG && "c".equals(p.getName())) {
                    int x = column(attr(p, "r"), row.size());
                    if (x >= COL_LIMIT) throw new IllegalArgumentException(TABLE_LIMIT);
                    while (row.size() < x) row.add("");
                    row.add(cell(p).trim());
                } else if (e == XmlPullParser.END_TAG && "row".equals(p.getName())) {
                    rows.add(row);
                    row = null;
                }
            }
        }

        private String cell(XmlPullParser p) throws Exception {
            String type = attr(p, "t"), style = attr(p, "s"), value = "";
            int depth = p.getDepth();
            // Never evaluate formulas. Only use the workbook's saved value.
            while (true) {
                int e = next(p);
                if (e == XmlPullParser.END_DOCUMENT) throw new IllegalArgumentException(BAD_XLSX);
                if (e == XmlPullParser.END_TAG && p.getDepth() == depth) break;
                if (e != XmlPullParser.START_TAG) continue;
                if ("v".equals(p.getName())) value = p.nextText();
                if ("is".equals(p.getName())) value = richText(p);
            }
            if (value.isEmpty()) return "";
            if ("s".equals(type)) return strings.get(Integer.parseInt(value));
            if ("b".equals(type)) return "1".equals(value) ? "True" : "False";
            if ("d".equals(type) && value.length() >= 10) return value.substring(0, 10);
            if (!style.isEmpty() && (type.isEmpty() || "n".equals(type))) {
                int index = Integer.parseInt(style);
                if (index >= 0 && index < dates.size() && dates.get(index)) {
                    long days = (long) Math.floor(Double.parseDouble(value));
                    if (days >= 0 && days <= 2958465) {
                        if (date1904) return LocalDate.of(1904, 1, 1).plusDays(days).toString();
                        // Excel reserves the non-existent 1900-02-29 at serial 60.
                        return LocalDate.of(1899, 12, 31).plusDays(days > 59 ? days - 1 : days).toString();
                    }
                }
            }
            return value;
        }
    }
}

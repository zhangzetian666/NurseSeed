using System.Globalization;
using System.Text;
using ExcelDataReader;
namespace NurseSeed;

internal sealed partial class Studio
{
    string? ChooseFile(string raw)
    {
        var name = string.Concat(raw.Select(c => Path.GetInvalidFileNameChars().Contains(c) ? '_' : c));
        string ext = Path.GetExtension(name).ToLowerInvariant();
        if (!new[] { ".png", ".svg", ".docx", ".pptx", ".txt", ".csv", ".pdf", ".zip", ".json", ".r" }.Contains(ext)) throw new Exception("不支持该格式。");
        if (test) return Path.Combine(root, name);
        using var dlg = new SaveFileDialog { FileName = name, Filter = $"{ext[1..].ToUpperInvariant()} 文件|*{ext}", DefaultExt = ext[1..], AddExtension = true, RestoreDirectory = true };
        if (dlg.ShowDialog(this) != DialogResult.OK) return null;
        if (!dlg.FileName.EndsWith(ext, StringComparison.OrdinalIgnoreCase)) throw new Exception("请保留原始扩展名。");
        return dlg.FileName;
    }
    bool Export(string name, string b64)
    {
        var path = ChooseFile(name); if (path == null) return false;
        File.WriteAllBytes(path, Convert.FromBase64String(b64)); return true;
    }
    string? OpenBibliography()
    {
        if (test) return "TY  - JOUR\nTI  - 护理题录导入测试\nPY  - 2025\nER  -";
        using var dlg = new OpenFileDialog { Filter = "题录文件|*.ris;*.enw;*.txt;*.nbib;*.net;*.ref;*.csv;*.tsv", RestoreDirectory = true };
        if (dlg.ShowDialog(this) != DialogResult.OK) return null;
        using var stream = dlg.OpenFile();
        if (stream.Length > 3145728) throw new Exception("请分批导入，每批文件不超过 3 MB。");
        try { using var r = new StreamReader(stream, new UTF8Encoding(false, true), true, 4096, true); return r.ReadToEnd(); }
        catch (DecoderFallbackException) { stream.Position = 0; using var gb = new StreamReader(stream, Encoding.GetEncoding("GB18030")); return gb.ReadToEnd(); }
    }
    string? ChooseMini()
    {
        if (test) return null;
        using var dialog = new OpenFileDialog { Filter = "nursebuddy 小程序码 |*.png;*.jpg;*.jpeg", RestoreDirectory = true };
        if (dialog.ShowDialog(this) != DialogResult.OK) return null;
        using var stream = dialog.OpenFile();
        if (stream.Length > 2 * 1024 * 1024) throw new Exception("请使用 2 MB 以内的小程序码图片。");
        using var image = Image.FromStream(stream, true, true);
        if (image.Width > 2400 || image.Height > 2400) throw new Exception("图片尺寸不能超过 2400 像素。");
        using var output = new MemoryStream(); image.Save(output, System.Drawing.Imaging.ImageFormat.Png);
        return "data:image/png;base64," + Convert.ToBase64String(output.ToArray());
    }
    object? OpenSheet()
    {
        if (test) return ParseSheet(new MemoryStream(Encoding.UTF8.GetBytes("分组,得分\r\n甲,1\r\n甲,2\r\n乙,3\r\n乙,4")), "sample.csv");
        using var dlg = new OpenFileDialog { Filter = "数据表 |*.csv;*.xlsx;*.xls;*.tsv", RestoreDirectory = true };
        if (dlg.ShowDialog(this) != DialogResult.OK) return null;
        using var stream = File.Open(dlg.FileName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
        return ParseSheet(stream, dlg.SafeFileName);
    }
    internal static object ParseSheet(Stream stream, string name)
    {
        if (stream.Length > 20 * 1024 * 1024) throw new Exception("请将表格分为每个文件不超过 20 MB。");
        var opt = new ExcelReaderConfiguration { FallbackEncoding = Encoding.GetEncoding(936), AutodetectSeparators = [',', '\t', ';'] };
        using var reader = Path.GetExtension(name).ToLowerInvariant() is ".csv" or ".tsv" ? ExcelReaderFactory.CreateCsvReader(stream, opt) : ExcelReaderFactory.CreateReader(stream, opt);
        List<string[]> rows = [];
        int size = 0;
        while (reader.Read())
        {
            if (reader.FieldCount > 250 || rows.Count > 50000) throw new Exception("请限制在 250 列、5 万行以内。");
            var row = new string[reader.FieldCount];
            for (int c = 0; c < row.Length; c++)
            {
                row[c] = reader.GetValue(c) switch { null => "", DateTime d => d.ToString("yyyy-MM-dd"), var v => Convert.ToString(v, CultureInfo.InvariantCulture)?.Trim() ?? "" };
                size += row[c].Length + 3;
            }
            if (size > 9000000) throw new Exception("表格过大，请拆分后重试。");
            if (row.Any(x => x != "")) rows.Add(row);
        }
        if (rows.Count < 2) throw new Exception("首张表需包含表头及至少一行数据。");
        return new { name, rows };
    }
}

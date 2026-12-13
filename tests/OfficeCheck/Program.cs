using System.IO.Compression;
using System.Buffers.Binary;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Validation;
var path = args[0];
var validator = new OpenXmlValidator();
void Validate(OpenXmlPackage doc)
{
    var errors = validator.Validate(doc).ToList();
    if (errors.Count != 0) throw new Exception(string.Join("\n", errors.Take(4).Select(x => x.Description + " " + x.Path?.XPath)));
}
var docs = Directory.GetFiles(path, "*.docx");
if (docs.Length < 2) throw new Exception("Missing DOCX");
if (args.Length > 1) { var library = Directory.GetFiles(args[1], "*.docx"); if (library.Length != 52) throw new Exception("Incomplete library"); docs = docs.Concat(library).ToArray(); }
foreach (var file in docs)
{
    using var doc = WordprocessingDocument.Open(file, false);
    Validate(doc);
    if (!doc.MainDocumentPart.Document.InnerText.Contains("护研智核")) throw new Exception("Missing document marking");
}
var decks = Directory.GetFiles(path, "*.pptx"); if (decks.Length < 2) throw new Exception("Missing PPTX");
bool hasEditableChart = false;
foreach (var file in decks) using (var deck = PresentationDocument.Open(file, false))
{
    Validate(deck);
    var slides = deck.PresentationPart.SlideParts.ToArray();
    if (deck.PresentationPart.NotesMasterPart?.ThemePart?.Uri == deck.PresentationPart.SlideMasterParts.First().ThemePart?.Uri)
        throw new Exception("Notes and slide themes must be separate for PowerPoint");
    hasEditableChart |= slides.Any(s => s.ChartParts.Any(c => c.EmbeddedPackagePart != null));
    if (slides.Length == 14 && (!slides.Any(s => s.Slide.Descendants<DocumentFormat.OpenXml.Drawing.Table>().Any())
        || !slides.Any(s => s.Slide.Descendants<DocumentFormat.OpenXml.Drawing.HyperlinkOnClick>().Any())))
        throw new Exception("Missing table or slide links");
    if (!slides.Any(s => s.ImageParts.Any()) || slides.Length < 7 || slides.Any(s => !s.Slide.InnerText.Contains("护研智核") || s.NotesSlidePart == null)) throw new Exception("Missing PPTX content");
    Console.WriteLine($"{slides.Length} editable slides with notes, {docs.Length} documents validated");
}
if (!hasEditableChart) throw new Exception("Missing editable chart with embedded data");
using (var zip = ZipFile.OpenRead(Path.Combine(path, "科研成果包.zip")))
{
    int n = 0;
    foreach (var item in zip.Entries.Where(x => x.Name.EndsWith(".docx")))
    {
        using var data = new MemoryStream(); using var input = item.Open(); input.CopyTo(data); data.Position = 0;
        using var doc = WordprocessingDocument.Open(data, false); Validate(doc); n++;
    }
    if (n < 12) throw new Exception("Missing project outputs");
    Console.WriteLine($"{n} documents validated in ZIP");
}
var png = File.ReadAllBytes(Path.Combine(path, "统计图.png"));
if (BinaryPrimitives.ReadUInt32BigEndian(png.AsSpan(41)) != 11811 || BinaryPrimitives.ReadUInt32BigEndian(png.AsSpan(45)) != 11811) throw new Exception("PNG resolution");
var pdf = File.ReadAllBytes(Path.Combine(path, "统计图.pdf"));
if (!pdf.AsSpan().StartsWith("%PDF"u8) || pdf.Length < 5000) throw new Exception("PDF");
Console.WriteLine("300 dpi PNG and PDF header passed");

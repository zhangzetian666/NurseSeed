// dotnet run --project tests/MetadataCheck
// Use --online to exercise a small set of public lookups with no user data.
using System.Text.Json;
using System.Xml.Linq;

namespace NurseSeed;

internal static partial class Sources
{
    static void Require(bool test, string name)
    {
        if (!test) throw new InvalidOperationException(name);
    }

    static void LocalChecks()
    {
        foreach (var input in new[] { "18332052", "PMID:18332052", "PMID： 18332052", "18332052[uid]", "18332052[PMID]",
            "https://pubmed.ncbi.nlm.nih.gov/18332052/?ref=check", "https://europepmc.org/article/MED/18332052" })
            Require(ExactPmid(input) == "18332052", input);
        foreach (var input in new[] { "2026", "18332052 OR nursing", "PMID:0", "https://example.net/18332052" })
            Require(ExactPmid(input) == "", input);
        Require(NormalizeDoi("DOI：10.1136/bmj.39499.546030.BE。") == "10.1136/bmj.39499.546030.BE", "DOI punctuation");
        Require(NormalizeDoi("https://doi.org/10.1136%2Fbmj.39499.546030.BE?a=1") == "10.1136/bmj.39499.546030.BE", "DOI link");
        Require(NormalizeDoi("10.1234/../a") == "", "invalid DOI");

        var xml = XDocument.Parse("""
            <PubmedArticleSet>
              <PubmedBookArticle><BookDocument>
                <PMID>31971747</PMID>
                <Book><BookTitle>StatPearls</BookTitle><PubDate><Year>2026</Year></PubDate></Book>
                <ArticleTitle>Pressure Injury</ArticleTitle>
                <AuthorList Type="authors"><Author><LastName>Zaidi</LastName><Initials>SRH</Initials></Author></AuthorList>
                <PublicationType>Study Guide</PublicationType>
                <ReferenceList><Reference><ArticleIdList><ArticleId IdType="doi">10.1234/notmine</ArticleId>
                </ArticleIdList></Reference></ReferenceList>
              </BookDocument><PubmedBookData/></PubmedBookArticle>
              <PubmedArticle><MedlineCitation><PMID>456</PMID><Article>
                <VernacularTitle>防跌倒</VernacularTitle>
                <ELocationID EIdType="doi" ValidYN="N">10.1234/invalid</ELocationID>
                <ELocationID EIdType="doi">10.1234/primary</ELocationID>
                <Abstract><AbstractText Label="目的">第一段</AbstractText><AbstractText>第二段</AbstractText></Abstract>
              </Article></MedlineCitation><PubmedData><ReferenceList><Reference><ArticleIdList>
                <ArticleId IdType="doi">10.1234/other</ArticleId><ArticleId IdType="pmc">PMC12345</ArticleId>
              </ArticleIdList></Reference></ReferenceList></PubmedData></PubmedArticle>
              <PubmedArticle><MedlineCitation><PMID>987</PMID><Article><ArticleTitle>Excluded</ArticleTitle></Article></MedlineCitation></PubmedArticle>
            </PubmedArticleSet>
            """);
        var records = PubMedRecords(xml, ["31971747", "456"]);
        Require(records.Count == 2 && records[0].pmid == "31971747" && records[0].journal == "StatPearls"
            && records[0].year == "2026" && records[0].doi == "" && records[0].authors == "Zaidi SRH", "book entry");
        Require(records[1].title == "防跌倒" && records[1].doi == "10.1234/primary" && records[1].full == ""
            && records[1].summary == "目的　第一段\n第二段", "article metadata and abstract");

        using var european = JsonDocument.Parse("""
            {"hitCount":37,"nextCursorMark":"next==","resultList":{"result":[
              {"source":"MED","id":"18332052","title":"Hospital falls","doi":"10.1136/bmj.39499.546030.be","pmcid":"PMC2287238"},
              {"source":"MED","pmid":"645","id":"645","title":"Additional title"},
              {"source":"PPR","id":"18332052","title":"Preprint"}
            ]}}
            """);
        var exact = EuropeRecords(european.RootElement, "18332052", "pmid", 1, "");
        Require(exact.rows.Single().pmid == "18332052" && exact.rows.Single().full.EndsWith("/PMC2287238/")
            && !exact.hasMore, "Europe PMC match primary MED only");
        var page1 = EuropeRecords(european.RootElement, "falls", "any", 1, "");
        Require(page1.cursor == "next==" && page1.hasMore, "Europe PMC cursor");
        Require(!EuropeRecords(european.RootElement, "falls", "any", 2, "next==").hasMore, "cursor loop");
        Require(!EuropeRecords(european.RootElement, "falls", "any", 3, "last").hasMore, "cursor last page");

        using var comma = JsonDocument.Parse("""
            {"title":"Nursing report","authorships":[{"raw_author_name":"Dykes, Patricia C."},{"raw_author_name":"Other, Ronald"}]}
            """);
        Require(Matched([OpenAlexPaper(comma.RootElement)], "Dykes PC", "author").Count==1, "comma inside author");
        var sample = records[0];
        var alternatives = new[] { "Patricia C. Dykes", "P C Dykes", "Dykes P.C.", "Dykes PW", "Matthew Dykes", "Lee P, Chan C, Dykes T" };
        var bylines = alternatives.Select(name => sample with { authors = name });
        foreach (var input in new[] { "Dykes PC", "Dykes P. C.", "Dykes, P.C." })
            Require(Matched(bylines, input, "author").Count == 3, "initials " + input);
        var zh = new[] { sample with { authors = "李小君, 林妹" }, sample with { authors = "李 小妹" } };
        Require(Matched(zh, "李小妹", "author").Single().authors == "李 小妹", "separate authors");
        Require(FilteredPage(zh, "无结果", "title", 1, "35") is { rows.Count: 0, hasMore: true }, "filtered page is not the end");
        Require(FilteredPage(zh, "李小妹", "author", 3, "35") is { rows.Count: 1, hasMore: false }, "last page");
        Require(!FilteredPage(zh, "李小妹", "author", 10, "20000").hasMore, "page limit");
        Console.WriteLine("PASS Windows article/chapters, abstracts, identifiers, author initials, filtered pages and cursor checks.");
    }

    static async Task Online(string source)
    {
        async Task<Batch> Read(string field, string query, int page = 1, string cursor = "")
        {
            var result = await SearchPage(source, query, field, page, cursor);
            Console.WriteLine($"{source} {field} {query} page {page}: {result.rows.Count} records, hasMore={result.hasMore}");
            Require(result.rows.Count <= (source=="OpenAlex" && field=="any" ? PageSize*2 : PageSize), "oversized page");
            await Task.Delay(1100);
            return result;
        }

        var first = await Read("title", "pressure injury");
        Require(first.rows.Count > 0 && first.hasMore, source + " page 1");
        var second = await Read("title", "pressure injury", 2, first.cursor);
        Require(second.rows.Count > 0 && second.rows.Any(x => !first.rows.Any(y => x.link == y.link)), source + " page 2");
        if (source is "PubMed" or "Europe PMC")
        {
            var exact = await Read("any", "18332052[uid]");
            Require(exact.rows.Single().pmid == "18332052" && exact.rows[0].full.EndsWith("/PMC2287238/") && !exact.hasMore, "PMID");
            if (source == "PubMed")
                Require((await Read("pmid", "31971747")).rows.Single().title == "Pressure Injury", "book");
        }
        else
        {
            var exact = await Read("doi", "https://doi.org/10.1136/bmj.39499.546030.BE");
            Require(exact.rows.Single().doi.Equals("10.1136/bmj.39499.546030.BE", StringComparison.OrdinalIgnoreCase)
                && !exact.hasMore, "DOI");
            if (source == "OpenAlex")
            {
                Require((await Read("author", "李小妹")).rows.Count > 0, "中文作者");
                Require((await Read("author", "Dykes PC")).rows.Count > 0, "author initials");
                Require((await Read("doi", "10.3760/cma.j.issn.1674-2907.2012.07.049")).rows.Single().title.Contains("预防住院患者跌倒"), "中文 DOI");
            }
            else Require((await Read("author", "Patricia C Dykes")).rows.Count > 0, "full author");
        }
    }

    static async Task Main(string[] args)
    {
        LocalChecks();
        foreach (var (source, page) in new[] { ("PubMed", 0), ("OpenAlex", 11), ("Europe PMC", 2) })
        {
            try { await SearchPage(source, "nursing", "any", page); }
            catch (ArgumentException) { continue; }
            throw new InvalidOperationException("Invalid page accepted");
        }
        if (args.Length > 0 && args[0] == "--online")
        {
            string[] providers = args.Length == 1 ? ["Crossref", "OpenAlex", "PubMed", "Europe PMC"] : args[1..];
            await Task.WhenAll(providers.Select(Online));
            Console.WriteLine("PASS Windows public metadata lookups.");
        }
    }
}

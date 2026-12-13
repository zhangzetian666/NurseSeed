using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace NurseSeed;

// The public metadata services receive only the search terms. Never follow publisher
// links from a record or send an AI credential with a literature request.
internal static partial class Sources
{
    static JsonElement Value(this JsonElement e, string field) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(field, out var item) ? item : default;

    static IEnumerable<JsonElement> Items(this JsonElement e) =>
        e.ValueKind == JsonValueKind.Array ? e.EnumerateArray() : [];

    static string NormalizeDoi(string text)
    {
        var raw = Regex.Replace(text.Trim(), @"^doi\s*[:：]\s*", "", RegexOptions.IgnoreCase);
        if (Regex.IsMatch(raw, @"^https?://(?:dx\.)?doi\.org/", RegexOptions.IgnoreCase) &&
            Uri.TryCreate(raw, UriKind.Absolute, out var url))
            raw = Uri.UnescapeDataString(url.AbsolutePath.TrimStart('/'));
        return Regex.IsMatch(raw, @"^10\.\d{4,9}/[^\s""\\]{1,225}$") ? raw : "";
    }

    static string DoiLink(string doi) => doi == "" ? "" : "https://doi.org/" + Esc(doi).Replace("%2F", "/");
    static string PmcLink(string id) => Regex.IsMatch(id, @"\APMC[0-9]+\z") ? "https://pmc.ncbi.nlm.nih.gov/articles/" + id + "/" : "";

    static async Task<string?> PublicText(string address, bool singleton = false)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, address);
        request.Headers.UserAgent.ParseAdd("NurseSeed/1.6 (+https://github.com/zhangzetian666/NurseSeed)");
        request.Version = HttpVersion.Version20;
        request.VersionPolicy = HttpVersionPolicy.RequestVersionOrLower;
        using var response = await Client.SendAsync(request);
        if (singleton && response.StatusCode == HttpStatusCode.NotFound) return null;
        if (response.StatusCode == HttpStatusCode.TooManyRequests)
            throw new HttpRequestException("开放索引访问频率或共享额度受限，请稍后重试或切换来源。");
        if (!response.IsSuccessStatusCode)
            throw new HttpRequestException($"文献索引返回 {(int)response.StatusCode}，请检查检索条件或稍后重试。");
        return await response.Content.ReadAsStringAsync();
    }

    static async Task<JsonDocument?> PublicMetadata(string address, bool singleton) =>
        await PublicText(address, singleton) is string text ? JsonDocument.Parse(text) : null;

    static string Key(string s) => Regex.Replace(s, @"[^\p{L}\p{N}]", "").ToLowerInvariant();
    static bool Chinese(string s) => Regex.IsMatch(s, @"[\u3400-\u9fff]");

    // Crossref's query.author and query.title are relevance searches. A hit on a
    // single common Chinese character is not a match for the requested name.
    static List<Paper> Matched(IEnumerable<Paper> records, string query, string field)
    {
        var terms = Regex.Split(query.Trim(), @"[\s,，]+").Select(Key).Where(s => s != "").ToList();
        var key = Key(query);
        bool Includes(string value)
        {
            var target = Key(value);
            return key.Length > 0 && (target.Contains(key) || (terms.Count > 1 && terms.All(target.Contains)));
        }
        var chineseName = field == "author" && Chinese(query);
        var plainChinese = field == "any" && Regex.IsMatch(query, @"^[\u3400-\u9fff]{2,}$");
        var hits = records.Where(p => p.title.Length > 0 && (field switch
        {
            "doi" => p.doi.Equals(query, StringComparison.OrdinalIgnoreCase),
            "title" => Includes(p.title),
            "author" when chineseName => p.authors.Split(", ").Any(Includes),
            "any" when plainChinese => Includes(p.title) || Includes(p.authors) || Includes(p.journal) || Includes(p.summary),
            _ => true
        }));
        // Author names can refer to researchers in different disciplines. Prefer
        // nursing records without claiming these authors are the same person.
        if (chineseName)
            hits = hits.OrderByDescending(p => Regex.IsMatch(p.title, "护理|护士|护生|临床|患者|病房|康复|重症|病人"));
        else if (plainChinese)
            hits = hits.OrderByDescending(p => Includes(p.title) || Includes(p.authors));
        return hits.Take(15).ToList();
    }

    static string CrossrefName(JsonElement author)
    {
        string family = author.V("family").Trim(), given = author.V("given").Trim();
        if (family == "" && given == "") return author.V("name");
        if (family == given) return family;
        return Chinese(family) ? family + given : (given + " " + family).Trim();
    }

    static Paper CrossrefPaper(JsonElement item)
    {
        var doi = NormalizeDoi(item.V("DOI"));
        var year = item.Value("issued").Value("date-parts").Items().FirstOrDefault().Items().FirstOrDefault().ToString();
        var authors = item.Value("author").Items().Select(CrossrefName).Where(a => a != "");
        string First(string key) => Clean(item.Value(key).Items().FirstOrDefault().ToString());
        return new("Crossref", "", doi, First("title"), string.Join(", ", authors), First("container-title"),
            year, Clean(item.V("abstract")), DoiLink(doi), "", item.V("type"));
    }

    static async Task<List<Paper>> Crossref(string query, string field)
    {
        const string works = "https://api.crossref.org/works";
        var single = field == "doi";
        var parameter = field is "title" or "author" ? "query." + field : "query.bibliographic";
        var address = single ? works + "/" + Esc(query) :
            $"{works}?{parameter}={Esc(query)}&rows=30&select=DOI,title,author,abstract,container-title,issued,type";
        using var doc = await PublicMetadata(address, single);
        if (doc == null) return [];
        var message = doc.RootElement.GetProperty("message");
        IEnumerable<JsonElement> worksFound = single ? [message] : message.GetProperty("items").Items();
        return Matched(worksFound.Select(CrossrefPaper), query, field);
    }

    static string OpenAlexAbstract(JsonElement index)
    {
        if (index.ValueKind != JsonValueKind.Object) return "";
        // Reuse only tokens and positions supplied by the index. No generated summaries.
        var tokens = index.EnumerateObject()
            .SelectMany(term => term.Value.Items(), (term, position) => (term.Name, Index: position.GetInt32()))
            .OrderBy(pair => pair.Index).Select(pair => pair.Name);
        return Clean(string.Join(" ", tokens));
    }

    static Paper OpenAlexPaper(JsonElement item)
    {
        var doi = NormalizeDoi(item.V("doi"));
        var pmid = Regex.Match(item.Value("ids").V("pmid"), @"\d{1,10}/?$").Value.TrimEnd('/');
        var location = item.Value("primary_location");
        var journal = location.Value("source").V("display_name");
        var authors = item.Value("authorships").Items().Select(a =>
        {
            var raw = a.V("raw_author_name").Trim();
            return raw == "" ? a.Value("author").V("display_name") : raw;
        }).Where(s => s != "");
        var source = item.V("id");
        var link = Regex.IsMatch(source, @"^https://openalex\.org/W\d+$") ? source : "";
        if (doi != "") link = DoiLink(doi);
        // Some Chinese records list a publisher landing page but have no Crossref record.
        if (Uri.TryCreate(location.V("landing_page_url"), UriKind.Absolute, out var page) &&
            page.Scheme is "http" or "https" && page.UserInfo == "" && page.IsDefaultPort &&
            page.Host is "rs.yiigle.com" or "www.yiigle.com" or "kns.cnki.net" or "qikan.cqvip.com" or "d.wanfangdata.com.cn")
            link = "https://" + page.Host + page.PathAndQuery;
        var type = item.Value("is_retracted").ValueKind == JsonValueKind.True ? "Retracted Publication" : item.V("type");
        return new("OpenAlex", pmid, doi, Clean(item.V("title")), string.Join(", ", authors),
            journal == "" ? location.V("raw_source_name") : journal, item.V("publication_year"),
            OpenAlexAbstract(item.Value("abstract_inverted_index")), link, "", type);
    }

    static async Task<List<Paper>> OpenAlex(string query, string field)
    {
        const string works = "https://api.openalex.org/works";
        const string select = "select=id,title,authorships,doi,publication_year,abstract_inverted_index,primary_location,ids,is_retracted,type";
        // In a filter a comma denotes a second field. Search the words on either side instead.
        var phrase = Esc(Regex.Replace(query, @"[,|:]", " "));
        var address = field switch
        {
            "doi" => $"{works}/https://doi.org/{Esc(query)}?{select}",
            "author" => $"{works}?filter=raw_author_name.search:%22{phrase}%22&per_page=20&{select}",
            "title" => $"{works}?filter=title.search:{phrase}&per_page=20&{select}",
            _ => $"{works}?search={Esc(query)}&per_page=15&{select}"
        };
        var single = field == "doi";
        using var doc = await PublicMetadata(address, single);
        if (doc == null) return [];
        IEnumerable<JsonElement> worksFound = single ? [doc.RootElement] : doc.RootElement.GetProperty("results").Items();
        var hits = Matched(worksFound.Select(OpenAlexPaper), query, field);
        // OpenAlex's general search does not index author names. When a short
        // Chinese query has no matching titles, try the author field as well.
        if (field == "any" && Regex.IsMatch(query, @"^[\u3400-\u9fff]{2,4}$") &&
            !hits.Any(p => Key(p.title).Contains(query)))
        {
            var authors = await OpenAlex(query, "author");
            return authors.Concat(hits).DistinctBy(p => (p.title, p.year, p.doi)).Take(15).ToList();
        }
        return hits;
    }
}

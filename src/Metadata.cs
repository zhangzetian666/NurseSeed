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
        raw = raw.TrimEnd('。', '，', '；');
        return Regex.IsMatch(raw, @"^10\.[0-9]{4,9}/[^\s""\\\x00-\x1f\x7f]{1,225}$") &&
            !Regex.IsMatch(raw, @"/\.{1,2}(?:/|$)") ? raw : "";
    }

    static string DoiLink(string doi) => doi == "" ? "" : "https://doi.org/" + Esc(doi).Replace("%2F", "/");
    static string PmcLink(string id) => Regex.IsMatch(id, @"\APMC[0-9]+\z") ? "https://pmc.ncbi.nlm.nih.gov/articles/" + id + "/" : "";

    static async Task<string?> PublicText(string address, bool singleton = false)
    {
        // Bound the wait on transient upstream failures. Only retry idempotent public reads.
        for (int attempt=0; ; attempt++)
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, address);
            request.Headers.UserAgent.ParseAdd("NurseSeed/1.8 (+https://github.com/zhangzetian666/NurseSeed)");
            request.Version = HttpVersion.Version20;
            request.VersionPolicy = HttpVersionPolicy.RequestVersionOrLower;
            // Europe PMC returns abstracts in core records and may need more than 15s.
            int seconds = request.RequestUri!.Host == "www.ebi.ac.uk" ? (attempt == 0 ? 27 : 20) : 15;
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(seconds));
            try
            {
                using var response = await Client.SendAsync(request, timeout.Token);
                if (singleton && response.StatusCode == HttpStatusCode.NotFound) return null;
                if (response.StatusCode == HttpStatusCode.TooManyRequests)
                    throw new HttpRequestException("开放索引访问频率或共享额度受限，请稍后重试或切换来源。", null, response.StatusCode);
                if (!response.IsSuccessStatusCode)
                    throw new HttpRequestException($"文献索引返回 {(int)response.StatusCode}，请检查检索条件或稍后重试。", null, response.StatusCode);
                return await response.Content.ReadAsStringAsync(timeout.Token);
            }
            catch (TaskCanceledException) when (attempt==0 && timeout.IsCancellationRequested) {}
            catch (HttpRequestException e) when (attempt==0 && e.StatusCode is HttpStatusCode.BadGateway
                    or HttpStatusCode.ServiceUnavailable or HttpStatusCode.GatewayTimeout or HttpStatusCode.RequestTimeout) {}
            await Task.Delay(900);
        }
    }

    static async Task<JsonDocument?> PublicMetadata(string address, bool singleton) =>
        await PublicText(address, singleton) is string text ? JsonDocument.Parse(text) : null;

    static string Key(string s) => Regex.Replace(s, @"[^\p{L}\p{N}]", "").ToLowerInvariant();
    static bool Chinese(string s) => Regex.IsMatch(s, @"[\u3400-\u9fff]");

    // Bibliographies commonly abbreviate a given name, e.g. Dykes PC or Dykes P.C.
    // Avoid interpreting the final word in an ordinary full name as a set of initials.
    static (string family, string initials)? Initials(string query)
    {
        var m = Regex.Match(query.Trim(), @"^([A-Za-z][A-Za-z'’\-]{1,40}),?\s+((?:[A-Z]\.?\s*){1,3})$");
        return m.Success ? (m.Groups[1].Value, Key(m.Groups[2].Value)) : null;
    }

    static bool InitialsMatch(string author, string family, string initials)
    {
        var parts = Regex.Split(author.Trim(), @"[\s.,\-]+").Where(s => s != "").ToList();
        if (parts.Count < 2) return false;
        if (parts[^1].Equals(family, StringComparison.OrdinalIgnoreCase)) parts.RemoveAt(parts.Count - 1);
        else if (parts[0].Equals(family, StringComparison.OrdinalIgnoreCase)) parts.RemoveAt(0);
        else return false;
        if (parts.Count == 1 && parts[0].Length <= 3 && parts[0].All(char.IsUpper))
            return parts[0].StartsWith(initials, StringComparison.OrdinalIgnoreCase);
        var letters = string.Concat(parts.Select(s => s[0]));
        return letters.StartsWith(initials, StringComparison.OrdinalIgnoreCase);
    }

    static Batch FilteredPage(IEnumerable<Paper> records, string query, string field, int page, string total)
    {
        var rows = Matched(records, query, field);
        var more = page < MaxPage && field is not ("doi" or "pmid") &&
            long.TryParse(total, out var count) && count > page * PageSize;
        return new(rows, more);
    }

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
        var initials = field == "author" ? Initials(query) : null;
        var chineseName = field == "author" && Chinese(query);
        var plainChinese = field == "any" && Regex.IsMatch(query, @"^[\u3400-\u9fff]{2,}$");
        var hits = records.Where(p => p.title.Length > 0 && (field switch
        {
            "doi" => p.doi.Equals(query, StringComparison.OrdinalIgnoreCase),
            "pmid" => p.pmid == query,
            "title" => Includes(p.title),
            "author" when chineseName => p.authors.Split(", ").Any(Includes),
            "author" when initials is { } author => p.authors.Split(", ").Any(name =>
                InitialsMatch(name, author.family, author.initials)),
            "author" => p.authors.Split(", ").Any(Includes),
            "any" when plainChinese => Includes(p.title) || Includes(p.authors) || Includes(p.journal) || Includes(p.summary),
            _ => true
        }));
        // Author names can refer to researchers in different disciplines. Prefer
        // nursing records without claiming these authors are the same person.
        if (chineseName)
            hits = hits.OrderByDescending(p => Regex.IsMatch(p.title, "护理|护士|护生|临床|患者|病房|康复|重症|病人"));
        else if (plainChinese)
            hits = hits.OrderByDescending(p => Includes(p.title) || Includes(p.authors));
        return hits.Take(PageSize).ToList();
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

    static async Task<Batch> Crossref(string query, string field, int page)
    {
        const string works = "https://api.crossref.org/works";
        var single = field == "doi";
        var parameter = field is "title" or "author" ? "query." + field : "query.bibliographic";
        var address = single ? works + "/" + Esc(query) :
            $"{works}?{parameter}={Esc(query)}&rows={PageSize}&offset={(page-1)*PageSize}&select=DOI,title,author,abstract,container-title,issued,type";
        using var doc = await PublicMetadata(address, single);
        if (doc == null) return new([]);
        var message = doc.RootElement.GetProperty("message");
        IEnumerable<JsonElement> worksFound = single ? [message] : message.GetProperty("items").Items();
        return FilteredPage(worksFound.Select(CrossrefPaper), query, field, page, message.V("total-results"));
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
            // A comma inside an OpenAlex name must not create an extra author.
            return Regex.Replace(raw == "" ? a.Value("author").V("display_name") : raw, @"[,，]\s*", " ");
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

    static async Task<string> OpenAlexAuthorFilter(string query, string phrase)
    {
        // The works endpoint treats "Dykes PC" as one literal name. The author
        // index recognizes separately tokenized initials. Keep all matching IDs
        // on this short list and check the byline again on each returned work.
        if (Initials(query) is { } author)
        {
            var name = author.family + " " + string.Join(" ", author.initials.ToUpperInvariant().ToCharArray());
            using var doc = await PublicMetadata("https://api.openalex.org/authors?search=" + Esc(name) +
                "&per_page=10&select=id,display_name", false);
            var ids = doc!.RootElement.GetProperty("results").Items()
                .Where(a => InitialsMatch(a.V("display_name"), author.family, author.initials))
                .Select(a => Regex.Match(a.V("id"), @"^https://openalex\.org/(A[0-9]+)$").Groups[1].Value)
                .Where(id => id != "").Distinct().Take(10).ToArray();
            if (ids.Length > 0) return "author.id:" + string.Join("|", ids);
        }
        return "raw_author_name.search:%22" + phrase + "%22";
    }

    static async Task<Batch> OpenAlex(string query, string field, int page, string cursor)
    {
        const string works = "https://api.openalex.org/works";
        const string select = "select=id,title,authorships,doi,publication_year,abstract_inverted_index,primary_location,ids,is_retracted,type";
        var authorFallback = field == "any" && Regex.IsMatch(query, @"^[\u3400-\u9fff]{2,4}$");
        if (authorFallback && page > 1 && cursor == "author") field = "author";
        var paging = $"per_page={PageSize}&page={page}&{select}";
        // In a filter a comma denotes a second field. Search the words on either side instead.
        var phrase = Esc(Regex.Replace(query, @"[,|:]", " "));
        var address = field switch
        {
            "doi" => $"{works}/https://doi.org/{Esc(query)}?{select}",
            "pmid" => $"{works}/pmid:{Esc(query)}?{select}",
            "author" => $"{works}?filter={await OpenAlexAuthorFilter(query, phrase)}&{paging}",
            "title" => $"{works}?filter=title.search{(Chinese(query) ? "" : ".exact")}:{phrase}&{paging}",
            _ => $"{works}?search={Esc(query)}&{paging}"
        };
        var single = field is "doi" or "pmid";
        using var doc = await PublicMetadata(address, single);
        if (doc == null) return new([]);
        IEnumerable<JsonElement> worksFound = single ? [doc.RootElement] : doc.RootElement.GetProperty("results").Items();
        var hits = FilteredPage(worksFound.Select(OpenAlexPaper), query, field, page, doc.RootElement.Value("meta").V("count"));
        // OpenAlex's general search does not index author names. When a short
        // Chinese query has no matching titles, try the author field as well.
        if (authorFallback && field == "author") return hits with { cursor = hits.hasMore ? "author" : "" };
        if (authorFallback && (cursor == "both" || page == 1 && !hits.rows.Any(p => Key(p.title).Contains(query))))
        {
            try
            {
                var authors = await OpenAlex(query, "author", page, "");
                // Both author and general search have their own 15-record window.
                // Retain both complete pages, advancing only the remaining streams.
                if (authors.rows.Count > 0 || authors.hasMore)
                    return new(authors.rows.Concat(hits.rows).DistinctBy(p => (p.title, p.year, p.doi)).ToList(),
                        authors.hasMore || hits.hasMore, authors.hasMore ? (hits.hasMore ? "both" : "author") : "");
            }
            catch (Exception e) when (hits.rows.Count > 0 && e is HttpRequestException or TaskCanceledException or JsonException)
            {
                // A second lookup must not erase valid journal or abstract matches.
            }
        }
        return hits;
    }
}

"""Public bibliographic indexes for the web client. Never fetch URLs from user input or records."""
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout
from dataclasses import dataclass
from html import unescape
from http.client import HTTPSConnection, HTTPException
import json
import re
from threading import BoundedSemaphore, Lock
import time
from urllib.parse import quote, unquote, urlencode, urlsplit
from xml.etree import ElementTree

from flask import request

from storage import Refused


HOSTS = {
    "Crossref": "api.crossref.org",
    "OpenAlex": "api.openalex.org",
    "PubMed": "eutils.ncbi.nlm.nih.gov",
    "Europe PMC": "www.ebi.ac.uk",
}
JOURNALS = {"rs.yiigle.com", "www.yiigle.com", "kns.cnki.net", "qikan.cqvip.com", "d.wanfangdata.com.cn"}
LIMIT = 8 * 1024 * 1024
DEADLINE = 27  # Leave time to send the error before the proxy's 30-second timeout.
WORKERS = 4
AGENT = "NurseSeed/1.5 (+https://github.com/zhangzetian666/NurseSeed)"
PRIVATE = re.compile(
    r"姓名\s*[:：]|(?:住院号|床号|病历号|身份证|电话|手机号|家庭住址)\s*[:：]?\s*[a-zA-Z0-9一-龥]"
    r"|(?<!\d)(?:1[3-9]\d{9}|\d{17}[0-9Xx])(?!\d)|[\w.%-]+@[\w.-]+\.\w+"
)
CHINESE = r"[\u3400-\u9fff]"
PMID = re.compile(r"[0-9]{1,10}")
PAGE_SIZE = 15
MAX_PAGE = 10
_pubmed_lock = Lock()
_next_pubmed = 0


@dataclass
class _Page:
    number: int
    cursor: str = ""
    has_more: bool = False
    next_cursor: str = ""

    @property
    def offset(self):
        return (self.number - 1) * PAGE_SIZE

    def count(self, total, raw_size):
        # Advance by the provider's raw page. Filtering after retrieval can
        # leave a page empty even though the next one contains exact matches.
        value = _text(total)
        remaining = int(value) > self.offset + PAGE_SIZE if re.fullmatch(r"[0-9]{1,20}", value) else raw_size == PAGE_SIZE
        self.has_more = self.number < MAX_PAGE and raw_size > 0 and remaining

    def payload(self, rows):
        return {"rows": rows, "hasMore": self.has_more, "cursor": self.next_cursor if self.has_more else ""}


def _pace_pubmed():
    # Share the unauthenticated NCBI request budget across simultaneous users in this worker.
    global _next_pubmed
    with _pubmed_lock:
        delay = _next_pubmed - time.monotonic()
        if delay > 0:
            time.sleep(delay)
        _next_pubmed = time.monotonic() + 0.4


class Index:
    """One deadline covers both requests of a search or a DOI verification fallback."""
    def __init__(self):
        self.deadline = time.monotonic() + DEADLINE
        self.connections = {}

    def run(self, operation, data):
        try:
            return operation(self, data)
        finally:
            for connection in self.connections.values():
                connection.close()

    def remaining(self):
        seconds = self.deadline - time.monotonic()
        if seconds <= 0:
            raise TimeoutError
        return min(20, seconds)

    def get(self, source, path, params=None, *, single=False, xml=False):
        if source == "PubMed":
            _pace_pubmed()
        if params:
            path += "?" + urlencode(params, quote_via=quote, safe=",:")
        # HTTPSConnection sends no browser cookies or credentials and never follows redirects.
        # Reuse the TLS connection for PubMed's fetch after search, never across users.
        if source not in self.connections:
            self.connections[source] = HTTPSConnection(HOSTS[source], timeout=self.remaining())
        connection = self.connections[source]
        connection.timeout = self.remaining()
        if connection.sock:
            connection.sock.settimeout(self.remaining())
        connection.request("GET", path, headers={"User-Agent": AGENT, "Accept-Encoding": "identity"})
        connection.sock.settimeout(self.remaining())
        with connection.getresponse() as response:
            if single and response.status == 404:
                return None
            if response.status == 429:
                raise Refused("开放索引访问频率或共享额度受限，请稍后重试或切换来源。", 429)
            if response.status != 200:
                raise Refused(f"文献索引返回 {response.status}，请稍后重试或切换来源。", 502)
            raw = bytearray()
            while True:
                remaining = self.remaining()
                if connection.sock:
                    connection.sock.settimeout(remaining)
                chunk = response.read1(65536)
                if not chunk:
                    break
                raw.extend(chunk)
                if len(raw) > LIMIT:
                    raise Refused("文献索引返回数据过多，请缩小检索范围。", 502)
        text = raw.decode("utf-8-sig")
        if xml:
            # PubMed normally declares an external DTD. Discard that declaration without
            # resolving it, and reject internal subsets or entity declarations before parsing.
            text = re.sub(r'<!DOCTYPE\s+PubmedArticleSet\s+PUBLIC\s+"[^"<>]*"\s+"[^"<>]*"\s*>', "", text)
            if "<!DOCTYPE" in text or "<!ENTITY" in text or "\0" in text:
                raise Refused("文献索引返回了不支持的 XML。", 502)
            root = ElementTree.fromstring(text)
            if root.tag != "PubmedArticleSet":
                raise ValueError
            return root
        result = json.loads(text)
        if not isinstance(result, dict):
            raise ValueError
        return result


def _text(value):
    return str(value) if isinstance(value, (str, int)) else ""


def _clean(value):
    return " ".join(unescape(re.sub(r"</?[a-zA-Z][^>]{0,500}>", " ", _text(value))).split())


def _doi(raw):
    text = re.sub(r"^doi\s*[:：]\s*", "", _text(raw).strip(), flags=re.I)
    if re.match(r"^https?://(?:dx\.)?doi\.org/", text, re.I):
        text = unquote(urlsplit(text).path.lstrip("/"))
    return text if re.fullmatch(r'10\.[0-9]{4,9}/[^\s"\\\x00-\x1f\x7f]{1,225}', text) else ""


def _paper(source, title, *, doi="", pmid="", authors="", journal="", year="", summary="",
           link="", pmc="", kind=""):
    doi = _doi(doi)
    if not link and doi:
        link = "https://doi.org/" + quote(doi, safe="/;():")
    full = f"https://pmc.ncbi.nlm.nih.gov/articles/{pmc}/" if re.fullmatch(r"PMC[0-9]+", _text(pmc)) else ""
    return dict(source=source, pmid=_text(pmid) if PMID.fullmatch(_text(pmid)) else "", doi=doi,
                title=_clean(title), authors=_text(authors), journal=_text(journal), year=_text(year),
                summary=_text(summary), link=link, full=full, kind=_text(kind))


def _crossref(work):
    def name(author):
        family = _text(author.get("family")).strip()
        given = _text(author.get("given")).strip()
        if not (family or given):
            return _text(author.get("name"))
        if family == given:
            return family
        return family + given if re.search(CHINESE, family) else (given + " " + family).strip()

    authors = [name(a) for a in work.get("author") or []]
    dates = (work.get("issued") or {}).get("date-parts") or []
    title = _clean((work.get("title") or [""])[0])
    for key in ("subtitle", "original-title"):
        part = _clean((work.get(key) or [""])[0])
        if part and _key(part) not in _key(title):
            title = " · ".join(filter(None, [title, part]))
    return _paper("Crossref", title, doi=work.get("DOI"),
                  authors=", ".join(filter(None, authors)), journal=_clean((work.get("container-title") or [""])[0]),
                  year=dates[0][0] if dates and dates[0] else "", summary=_clean(work.get("abstract")),
                  kind=work.get("type")), authors


def _landing(raw):
    try:
        url = urlsplit(_text(raw))
        if (url.scheme in ("http", "https") and url.hostname in JOURNALS and url.username is None
                and url.port in (None, 80 if url.scheme == "http" else 443) and "\\" not in raw):
            return "https://" + url.hostname + url.path + ("?" + url.query if url.query else "")
    except ValueError:
        pass
    return ""


def _abstract(index):
    # Bound expansion even when a single large token has many positions.
    words = []
    size = 0
    for word, positions in (index or {}).items():
        for pos in positions:
            if type(pos) is int and pos >= 0:
                size += len(word) + 1
                if size > 65536 or len(words) == 10000:
                    return ""
                words.append((pos, word))
    return _clean(" ".join(word for _, word in sorted(words)))


def _openalex(work):
    location = work.get("primary_location") or {}
    authors = [_text(a.get("raw_author_name")).strip() or _text((a.get("author") or {}).get("display_name"))
               for a in work.get("authorships") or []]
    pmid = _text((work.get("ids") or {}).get("pmid")).rstrip("/").split("/")[-1]
    link = _landing(location.get("landing_page_url"))
    if not link and not _doi(work.get("doi")) and re.fullmatch(r"https://openalex\.org/W[0-9]+", _text(work.get("id"))):
        link = work["id"]
    return _paper("OpenAlex", work.get("title"), pmid=pmid, doi=work.get("doi"),
                  authors=", ".join(filter(None, authors)), year=work.get("publication_year"),
                  journal=(location.get("source") or {}).get("display_name") or location.get("raw_source_name"),
                  summary=_abstract(work.get("abstract_inverted_index")), link=link,
                  kind="Retracted Publication" if work.get("is_retracted") is True else work.get("type")), authors


def _key(value):
    return "".join(c for c in value.lower() if c.isalnum())


def _initials(query):
    match = re.fullmatch(r"([A-Za-z][A-Za-z'’\-]{1,40}),?\s+((?:[A-Z]\.?\s*){1,3})", query)
    return (match[1], _key(match[2])) if match else None


def _matches_initials(name, family, initials):
    parts = name.replace(",", " ").split()
    if len(parts) < 2:
        return False
    if _key(parts[0]) == _key(family):
        given = parts[1:]
    elif _key(parts[-1]) == _key(family):
        given = parts[:-1]
    else:
        return False
    if len(given) == 1 and len(_key(given[0])) <= 3 and given[0].isupper():
        return _key(given[0]).startswith(initials)
    return "".join(word[0].lower() for word in re.split(r"[\s.-]+", " ".join(given)) if word).startswith(initials)


def _openalex_author_filter(index, query, phrase):
    initials = _initials(query)
    if initials:
        # A raw-name search for "Dykes PC" misses "Dykes, Patricia C.".
        # Retrieve candidate author IDs, then recheck each returned work's
        # byline instead of assuming these names all refer to one person.
        family, letters = initials
        names = index.get("OpenAlex", "/authors", {
            "search": family + " " + " ".join(letters.upper()), "per_page": 10, "select": "id,display_name",
        })
        ids = []
        for item in names["results"][:10]:
            match = re.fullmatch(r"https://openalex\.org/(A[0-9]+)", _text(item.get("id")))
            if match and match[1] not in ids and _matches_initials(_text(item.get("display_name")), *initials):
                ids.append(match[1])
        if ids:
            return "author.id:" + "|".join(ids)
        phrase = family
    return f'raw_author_name.search:"{phrase}"'


def _matched(rows, query, field):
    key = _key(query)
    terms = list(filter(None, map(_key, re.split(r"[\s,，]+", query))))
    name = field == "author" and re.search(CHINESE, query)
    initials = _initials(query) if field == "author" else None
    chinese = field == "any" and re.fullmatch(CHINESE + "{2,}", query)
    if chinese:
        parts = list(filter(None, re.split(r"(患者|护士|护理|老年|病人|住院|术后|儿童|照护者|重症)", query)))
        if len(parts) > 1 and all(len(word) >= 2 for word in parts):
            terms = parts

    def includes(text):
        target = _key(text)
        return key and (key in target or (len(terms) > 1 and all(t in target for t in terms)))

    def matches(row, authors):
        if field == "doi":
            return row["doi"].casefold() == query.casefold()
        if field == "pmid":
            return row["pmid"] == query
        if field == "title":
            return includes(row["title"])
        # Keep the API's actual author boundaries: a comma can be part of
        # "Dykes, Patricia C." or separate two different people on screen.
        if initials:
            return any(_matches_initials(a, *initials) for a in authors)
        if field == "author":
            return any(includes(a) for a in authors)
        if chinese:
            return any(includes(row[k]) for k in ("title", "authors", "journal", "summary"))
        return True

    hits = [row for row, authors in rows if row["title"] and matches(row, authors)]
    if name:
        hits.sort(key=lambda r: not re.search("护理|护士|护生|临床|患者|病房|康复|重症|病人", r["title"]))
    elif chinese:
        hits.sort(key=lambda r: not (includes(r["title"]) or includes(r["authors"])))
    return hits[:PAGE_SIZE]


def _metadata(index, source, query, field, page=None):
    single = field in ("doi", "pmid")
    path = "/works"
    if source == "Crossref":
        if single:
            doc = index.get(source, path + "/" + quote(query, safe=""), single=True)
            works = [] if doc is None else [doc["message"]]
        else:
            key = "query." + (field if field in ("author", "title") else "bibliographic")
            params = {key: query, "rows": 30,
                      "select": "DOI,title,subtitle,original-title,author,abstract,container-title,issued,type"}
            if page:
                params.update(rows=PAGE_SIZE, offset=page.offset)
            message = index.get(source, path, params)["message"]
            works = message["items"][:params["rows"]]
            if page:
                page.count(message.get("total-results"), len(works))
        return _matched(map(_crossref, works), query, field)

    params = {"select": "id,title,authorships,doi,publication_year,abstract_inverted_index,primary_location,ids,is_retracted,type"}
    short_name = field == "any" and re.fullmatch(CHINESE + "{2,4}", query)
    if page and short_name and page.cursor == "author":
        field = "author"
    if field == "doi":
        path += "/https://doi.org/" + quote(query, safe="")
    elif field == "pmid":
        path += "/pmid:" + query
    elif field in ("title", "author"):
        phrase = re.sub(r"[,|:]", " ", query)
        params["filter"] = (_openalex_author_filter(index, query, phrase) if field == "author"
                            else "title.search:" + phrase)
        params["per_page"] = 20
    else:
        params.update(search=query, per_page=15)
    if page and not single:
        params.update(per_page=PAGE_SIZE, page=page.number)
    doc = index.get(source, path, params, single=single)
    works = [] if doc is None else [doc] if single else doc["results"][:params["per_page"]]
    if page and not single:
        page.count((doc.get("meta") or {}).get("count"), len(works))
    hits = _matched(map(_openalex, works), query, field)
    if page and short_name and field == "author":
        page.next_cursor = "author"
        return hits
    if short_name and ((page and page.cursor == "both") or
                       ((not page or page.number == 1) and not any(query in _key(row["title"]) for row in hits))):
        # For short Chinese names the works search may match only abstracts.
        # Keep both streams while both have another page; never drop a tail of
        # one page just because an author search supplied extra records.
        author_page = _Page(page.number) if page else None
        try:
            authors = _metadata(index, source, query, "author", author_page)
        except (Refused, OSError, HTTPException, KeyError, ValueError, TypeError):
            if not hits:
                raise
            return hits
        merged = {}
        for row in authors + hits:
            merged.setdefault((row["title"], row["year"], row["doi"]), row)
        if page and author_page.has_more:
            page.next_cursor = "both" if page.has_more else "author"
            page.has_more = True
        return list(merged.values()) if page else list(merged.values())[:PAGE_SIZE]
    return hits


def _pubmed(index, query, field, page=None):
    term = {"title": query + "[Title]", "author": query + "[Author]", "doi": f'"{query}"[AID]'}.get(field, query)
    base = "/entrez/eutils/"
    if field == "pmid":
        ids = [query]
    else:
        result = index.get("PubMed", base + "esearch.fcgi", {
            "db": "pubmed", "retmode": "json", "retmax": PAGE_SIZE, "sort": "relevance", "term": term,
            "retstart": page.offset if page else 0,
        })["esearchresult"]
        raw_ids = result["idlist"][:PAGE_SIZE]
        ids = [v for v in raw_ids if isinstance(v, str) and PMID.fullmatch(v)]
        if page and field != "doi":
            page.count(result.get("count"), len(raw_ids))
    if not ids:
        return []
    root = index.get("PubMed", base + "efetch.fcgi",
                     {"db": "pubmed", "retmode": "xml", "id": ",".join(ids)}, xml=True)

    def content(element):
        return "".join(element.itertext()).strip() if element is not None else ""

    def author(a):
        return a.findtext("CollectiveName") or (a.findtext("LastName", "") + " " +
                                                (a.findtext("ForeName") or a.findtext("Initials", ""))).strip()

    rows = []
    # Articles and chapters share one EFetch response. Restrict every lookup to
    # its record's direct paths; a ReferenceList may itself contain a full record.
    for entry in root:
        book = entry.tag == "PubmedBookArticle"
        if not book and entry.tag != "PubmedArticle":
            continue
        citation = entry.find("BookDocument" if book else "MedlineCitation")
        if citation is None:
            continue
        article = citation if book else citation.find("Article")
        pmid = content(citation.find("PMID"))
        if article is None or pmid not in ids:
            continue
        metadata = "PubmedBookData" if book else "PubmedData"
        identifiers = entry.findall(metadata + "/ArticleIdList/ArticleId") + article.findall("ArticleIdList/ArticleId")
        doi_values = [content(e) for e in identifiers if e.get("IdType") == "doi"]
        doi_values.extend(content(e) for e in article.findall("ELocationID")
                          if e.get("EIdType") == "doi" and e.get("ValidYN") != "N")
        doi = next(filter(None, map(_doi, doi_values)), "")
        pmc = next((content(e) for e in identifiers if e.get("IdType") == "pmc"), "")
        journal = content(article.find("Book/BookTitle" if book else "Journal/Title"))
        title = (content(article.find("ArticleTitle")) or content(article.find("VernacularTitle"))
                 or (journal if book else ""))
        date = (content(article.find("Book/PubDate" if book else "Journal/JournalIssue/PubDate"))
                or content(article.find("ArticleDate")) or content(article.find("ContributionDate")))
        year = re.search(r"[0-9]{4}", date)
        authors = [author(a) for group in article.findall("AuthorList") if group.get("Type") != "editors"
                   for a in group.findall("Author")]
        summary = "\n".join((e.get("Label") + "　" if e.get("Label") else "") + content(e)
                            for e in article.findall("Abstract/AbstractText"))
        types = article.findall("PublicationType" if book else "PublicationTypeList/PublicationType")
        rows.append(_paper("PubMed", title, pmid=pmid, doi=doi, pmc=pmc,
                           authors=", ".join(filter(None, authors)), journal=journal, year=year[0] if year else "",
                           summary=summary, link=f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
                           kind=", ".join(content(e) for e in types)))
        if len(rows) == PAGE_SIZE:
            break
    return rows


def _europe(index, query, field, page=None):
    tag = {"author": "AUTH", "title": "TITLE", "doi": "DOI"}.get(field)
    term = f'EXT_ID:{query} AND SRC:MED' if field == "pmid" else f'{tag}:"{query}"' if tag else query
    params = {"format": "json", "resultType": "core", "pageSize": PAGE_SIZE, "query": term}
    if page and page.number > 1:
        params["cursorMark"] = page.cursor
    doc = index.get("Europe PMC", "/europepmc/webservices/rest/search", params)
    items = [] if doc.get("hitCount") == 0 else doc["resultList"]["result"][:PAGE_SIZE]
    if page and field not in ("doi", "pmid"):
        cursor = _text(doc.get("nextCursorMark"))
        if _valid_cursor(cursor) and cursor != page.cursor:
            page.count(doc.get("hitCount"), len(items))
            page.next_cursor = cursor
    rows = []
    for item in items:
        source, uid = _text(item.get("source")), _text(item.get("id"))
        pmid = _text(item.get("pmid")) or (uid if source == "MED" else "")
        if field == "pmid" and (source != "MED" or pmid != query):
            continue
        link = ""
        if re.fullmatch("[A-Z]+", source) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", uid):
            link = f"https://europepmc.org/article/{source}/{uid}"
        journal = (item.get("journalInfo") or {}).get("journal") or {}
        types = (item.get("pubTypeList") or {}).get("pubType") or []
        rows.append(_paper("Europe PMC", item.get("title"), pmid=pmid, doi=item.get("doi"),
                           authors=item.get("authorString"), journal=journal.get("title"), year=item.get("pubYear"),
                           summary=_clean(item.get("abstractText")), link=link, pmc=item.get("pmcid"),
                           kind=", ".join(types) if isinstance(types, list) else types))
    return rows


def _input(data, name, limit):
    value = data.get(name, "")
    if not isinstance(value, str) or len(value) > limit or re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff]", value):
        raise Refused(f"请检查输入格式，长度限 {limit} 字。")
    return value.strip()


def _privacy(value):
    if PRIVATE.search(value):
        raise Refused("检测到可能的身份信息，请脱敏后再发送。")


def _valid_cursor(value):
    return isinstance(value, str) and value != "*" and bool(re.fullmatch(r"[\x21-\x7e]{1,2048}", value))


def _page(data, source, query, field):
    if "page" not in data:
        return None
    number, cursor = data["page"], data.get("cursor", "")
    if type(number) is not int or not 1 <= number <= MAX_PAGE:
        raise Refused("文献检索页码须在 1 至 10 之间。")
    if number > 1 and source == "Europe PMC" and field not in ("doi", "pmid"):
        if not _valid_cursor(cursor):
            raise Refused("Europe PMC 的翻页标记无效，请重新检索。")
    elif cursor != "" and not (source == "OpenAlex" and number > 1 and field == "any"
                               and re.fullmatch(CHINESE + "{2,4}", query) and cursor in ("both", "author")):
        raise Refused("翻页标记无效，请重新检索。")
    return _Page(number, cursor)


def _exact_pmid(query, field):
    if field not in ("any", "pmid"):
        return ""
    if field == "pmid" and re.fullmatch(r"[1-9][0-9]{0,9}", query):
        return query
    for pattern in (r"([1-9][0-9]{0,9})\s*\[(?:uid|pmid)]", r"pmid\s*[:：]?\s*([1-9][0-9]{0,9})",
                    r"https?://(?:pubmed\.ncbi\.nlm\.nih\.gov/|(?:www\.)?ncbi\.nlm\.nih\.gov/pubmed/)"
                    r"([1-9][0-9]{0,9})/?(?:[?#].*)?"):
        match = re.fullmatch(pattern, query, re.I)
        if match:
            return match[1]
    return ""


def search(index, data):
    source = _input(data, "source", 20)
    query = _input(data, "query", 900)
    field = _input(data, "field", 12) or "any"
    if source not in HOSTS or field not in ("author", "title", "doi", "any", "pmid"):
        raise Refused("不支持的文献来源或检索字段。")
    if not query:
        raise Refused("请输入检索词。")
    doi = _doi(query)
    pmid = _exact_pmid(query, field)
    if doi:
        query, field = doi, "doi"
    elif pmid:
        query, field = pmid, "pmid"
    elif field == "pmid":
        raise Refused("请输入有效的 PMID 或 PubMed 文章链接。")
    elif field == "doi" or re.match(r"^(?:https?://|doi\s*[:：])", query, re.I):
        raise Refused("请输入完整 DOI 或 doi.org 链接。")
    if field in ("title", "author"):
        query = query.replace('"', "").strip(" “”")
        if not _key(query):
            raise Refused("请填写作者或部分题名。")
    _privacy(query)
    page = _page(data, source, query, field)
    if page and page.number > 1 and field in ("pmid", "doi"):
        return page.payload([])
    if source == "Crossref" and field == "pmid":
        raise Refused("请使用 PubMed 或 Europe PMC 查 PMID。")
    if source in ("Crossref", "OpenAlex"):
        rows = _metadata(index, source, query, field, page)
    else:
        run = _pubmed if source == "PubMed" else _europe
        rows = [row for row in run(index, query, field, page)
                if row["title"] and (not doi or row["doi"].casefold() == doi.casefold())]
    return page.payload(rows) if page else rows


def verify(index, data):
    doi = _doi(_input(data, "doi", 900))
    pmid = _input(data, "pmid", 10)

    def citation(paper):
        return {k: paper[k] for k in ("title", "doi", "source")}

    if doi:
        _privacy(doi)
        for source in ("Crossref", "OpenAlex"):
            hits = _metadata(index, source, doi, "doi")
            if hits:
                return citation(hits[0])
        if not pmid:
            raise Refused("Crossref 与 OpenAlex 均未查到此 DOI。请核对原文。", 404)
    if not PMID.fullmatch(pmid):
        raise Refused("需要有效的 DOI 或 PMID。")
    for row in _pubmed(index, pmid + "[uid]", "any"):
        if row["pmid"] == pmid and row["title"]:
            return citation(row)
    raise Refused("没有找到此 PMID。", 404)


def register_literature(app, require_web_session):
    capacity = BoundedSemaphore(WORKERS)
    executor = ThreadPoolExecutor(max_workers=WORKERS, thread_name_prefix="literature")

    def run(operation):
        account = require_web_session()
        store = app.extensions["auth_store"]
        store.rate("web-literature-ip", request.remote_addr or "unknown", 60, 60)
        store.rate("web-literature", account["phone"], 30, 60)
        data = request.get_json()
        if not isinstance(data, dict):
            raise Refused("请发送 JSON 对象。")
        if not capacity.acquire(blocking=False):
            raise Refused("当前检索较多，请稍后重试。", 429)
        # A slow DNS lookup can outlive a socket timeout. Hold its slot until the actual
        # worker exits, but always release the HTTP request within the proxy budget.
        try:
            job = executor.submit(Index().run, operation, data)
        except RuntimeError:
            capacity.release()
            raise Refused("检索服务暂时不可用。", 503) from None
        job.add_done_callback(lambda _: capacity.release())
        try:
            return job.result(timeout=DEADLINE)
        except (TimeoutError, FutureTimeout):
            raise Refused("文献检索超时，请稍后重试或切换来源。", 504) from None
        except (OSError, HTTPException):
            raise Refused("暂时无法连接文献索引，请稍后重试。", 502) from None
        except (ValueError, TypeError, IndexError, KeyError, AttributeError, RecursionError, ElementTree.ParseError):
            raise Refused("文献索引返回的数据无法解析，请稍后重试。", 502) from None

    @app.post("/api/web/search")
    def web_search():
        return run(search)

    @app.post("/api/web/verify")
    def web_verify():
        return run(verify)

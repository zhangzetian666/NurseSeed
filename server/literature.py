"""Public bibliographic indexes for the web client. Never fetch URLs from user input or records."""
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout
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
_pubmed_lock = Lock()
_next_pubmed = 0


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

    authors = (name(a) for a in work.get("author") or [])
    dates = (work.get("issued") or {}).get("date-parts") or []
    return _paper("Crossref", (work.get("title") or [""])[0], doi=work.get("DOI"),
                  authors=", ".join(filter(None, authors)), journal=_clean((work.get("container-title") or [""])[0]),
                  year=dates[0][0] if dates and dates[0] else "", summary=_clean(work.get("abstract")),
                  kind=work.get("type"))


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
    authors = (_text(a.get("raw_author_name")).strip() or _text((a.get("author") or {}).get("display_name"))
               for a in work.get("authorships") or [])
    pmid = _text((work.get("ids") or {}).get("pmid")).rstrip("/").split("/")[-1]
    link = _landing(location.get("landing_page_url"))
    if not link and not _doi(work.get("doi")) and re.fullmatch(r"https://openalex\.org/W[0-9]+", _text(work.get("id"))):
        link = work["id"]
    return _paper("OpenAlex", work.get("title"), pmid=pmid, doi=work.get("doi"),
                  authors=", ".join(filter(None, authors)), year=work.get("publication_year"),
                  journal=(location.get("source") or {}).get("display_name") or location.get("raw_source_name"),
                  summary=_abstract(work.get("abstract_inverted_index")), link=link,
                  kind="Retracted Publication" if work.get("is_retracted") is True else work.get("type"))


def _key(value):
    return "".join(c for c in value.lower() if c.isalnum())


def _matched(rows, query, field):
    key = _key(query)
    terms = list(filter(None, map(_key, re.split(r"[\s,，]+", query))))
    name = field == "author" and re.search(CHINESE, query)
    chinese = field == "any" and re.fullmatch(CHINESE + "{2,}", query)

    def includes(text):
        target = _key(text)
        return key and (key in target or (len(terms) > 1 and all(t in target for t in terms)))

    def matches(row):
        if field == "doi":
            return row["doi"].casefold() == query.casefold()
        if field == "title":
            return includes(row["title"])
        if name:
            return any(includes(a) for a in row["authors"].split(", "))
        if chinese:
            return any(includes(row[k]) for k in ("title", "authors", "journal", "summary"))
        return True

    hits = [row for row in rows if row["title"] and matches(row)]
    if name:
        hits.sort(key=lambda r: not re.search("护理|护士|护生|临床|患者|病房|康复|重症|病人", r["title"]))
    elif chinese:
        hits.sort(key=lambda r: not (includes(r["title"]) or includes(r["authors"])))
    return hits[:15]


def _metadata(index, source, query, field):
    single = field == "doi"
    path = "/works"
    if source == "Crossref":
        if single:
            doc = index.get(source, path + "/" + quote(query, safe=""), single=True)
            works = [] if doc is None else [doc["message"]]
        else:
            key = "query." + (field if field in ("author", "title") else "bibliographic")
            doc = index.get(source, path, {key: query, "rows": 30,
                            "select": "DOI,title,author,abstract,container-title,issued,type"})
            works = doc["message"]["items"]
        return _matched(map(_crossref, works[:30]), query, field)

    params = {"select": "id,title,authorships,doi,publication_year,abstract_inverted_index,primary_location,ids,is_retracted,type"}
    if single:
        path += "/https://doi.org/" + quote(query, safe="")
    elif field in ("title", "author"):
        phrase = re.sub(r"[,|:]", " ", query)
        params["filter"] = f'raw_author_name.search:"{phrase}"' if field == "author" else "title.search:" + phrase
        params["per_page"] = 20
    else:
        params.update(search=query, per_page=15)
    doc = index.get(source, path, params, single=single)
    works = [] if doc is None else [doc] if single else doc["results"]
    hits = _matched(map(_openalex, works[:20]), query, field)
    if (field == "any" and re.fullmatch(CHINESE + "{2,4}", query)
            and not any(query in _key(row["title"]) for row in hits)):
        authors = _metadata(index, source, query, "author")
        merged = {}
        for row in authors + hits:
            merged.setdefault((row["title"], row["year"], row["doi"]), row)
        return list(merged.values())[:15]
    return hits


def _pubmed(index, query, field):
    term = {"title": query + "[Title]", "author": query + "[Author]", "doi": f'"{query}"[AID]'}.get(field, query)
    base = "/entrez/eutils/"
    result = index.get("PubMed", base + "esearch.fcgi", {
        "db": "pubmed", "retmode": "json", "retmax": 15, "sort": "relevance", "term": term,
    })
    ids = [v for v in result["esearchresult"]["idlist"][:15] if isinstance(v, str) and PMID.fullmatch(v)]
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
    for entry in root.findall("PubmedArticle")[:15]:
        # A nested correction or reference can carry another article's PMID.
        pmid = entry.findtext("./MedlineCitation/PMID")
        if pmid not in ids:
            continue
        identifiers = {e.get("IdType"): content(e) for e in entry.findall("./PubmedData/ArticleIdList/ArticleId")}
        year = re.search(r"[0-9]{4}", content(entry.find(".//PubDate")))
        rows.append(_paper("PubMed", content(entry.find(".//ArticleTitle")), pmid=pmid,
                           doi=identifiers.get("doi"), pmc=identifiers.get("pmc"),
                           authors=", ".join(author(a) for a in entry.findall(".//Article/AuthorList/Author")),
                           journal=content(entry.find(".//Journal/Title")), year=year[0] if year else "",
                           summary="\n".join(content(e) for e in entry.findall(".//Abstract/AbstractText")),
                           link=f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
                           kind=", ".join(content(e) for e in entry.findall(".//PublicationType"))))
    return rows


def _europe(index, query, field):
    tag = {"author": "AUTH", "title": "TITLE", "doi": "DOI"}.get(field)
    doc = index.get("Europe PMC", "/europepmc/webservices/rest/search", {
        "format": "json", "resultType": "core", "pageSize": 15, "query": f'{tag}:"{query}"' if tag else query,
    })
    rows = []
    for item in doc["resultList"]["result"][:15]:
        source, uid = _text(item.get("source")), _text(item.get("id"))
        link = ""
        if re.fullmatch("[A-Z]+", source) and re.fullmatch(r"[A-Za-z0-9._-]+", uid):
            link = f"https://europepmc.org/article/{source}/{uid}"
        journal = (item.get("journalInfo") or {}).get("journal") or {}
        types = (item.get("pubTypeList") or {}).get("pubType") or []
        rows.append(_paper("Europe PMC", item.get("title"), pmid=item.get("pmid"), doi=item.get("doi"),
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


def search(index, data):
    source = _input(data, "source", 20)
    query = _input(data, "query", 900)
    field = _input(data, "field", 12) or "any"
    if source not in HOSTS or field not in ("author", "title", "doi", "any"):
        raise Refused("不支持的文献来源或检索字段。")
    if not query:
        raise Refused("请输入检索词。")
    doi = _doi(query)
    if doi:
        query, field = doi, "doi"
    elif field == "doi" or re.match(r"^(?:https?://|doi\s*[:：])", query, re.I):
        raise Refused("请输入完整 DOI 或 doi.org 链接。")
    if field in ("title", "author"):
        query = query.replace('"', "").strip(" “”")
        if not _key(query):
            raise Refused("请填写作者或部分题名。")
    _privacy(query)
    if source in ("Crossref", "OpenAlex"):
        return _metadata(index, source, query, field)
    rows = _pubmed(index, query, field) if source == "PubMed" else _europe(index, query, field)
    return [row for row in rows if not doi or row["doi"].casefold() == doi.casefold()]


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

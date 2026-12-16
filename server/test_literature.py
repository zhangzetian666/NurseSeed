"""Web literature contract tests with real temporary sessions and no network traffic."""
from io import BytesIO
import json
from pathlib import Path
import tempfile
from threading import Event
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from cryptography.fernet import Fernet
from werkzeug.security import generate_password_hash

from app import create_app


ORIGIN = "https://library.test"
DEVICE = "a" * 32
PHONE = "13900000001"
DOI = "10.1234/nurse.A"
PAPER = {"source", "title", "authors", "journal", "year", "summary", "kind", "doi", "pmid", "link", "full"}
XML = f'''<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE PubmedArticleSet PUBLIC "-//NLM//DTD PubMedArticle//EN" "https://example.invalid/unused.dtd">
<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID>123</PMID>
<Article><Journal><JournalIssue><PubDate><Year>2023</Year></PubDate></JournalIssue><Title>Journal</Title></Journal>
<ArticleTitle>Pressure <i>injury</i></ArticleTitle>
<AuthorList><Author><LastName>Lee</LastName><Initials>J</Initials></Author>
<Author><CollectiveName>Team</CollectiveName></Author></AuthorList>
<Abstract><AbstractText>First</AbstractText><AbstractText>Second</AbstractText></Abstract>
<PublicationTypeList><PublicationType>Review</PublicationType></PublicationTypeList></Article>
</MedlineCitation><PubmedData><ArticleIdList><ArticleId IdType="doi">{DOI}</ArticleId>
<ArticleId IdType="pmc">PMC357</ArticleId></ArticleIdList></PubmedData></PubmedArticle></PubmedArticleSet>'''


class Response(BytesIO):
    def __init__(self, body, status=200):
        self.status = status
        super().__init__((body if isinstance(body, str) else json.dumps(body)).encode())


class LiteratureTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        config = dict(origin=ORIGIN, key=Fernet.generate_key().decode(),
                      admin_hash=generate_password_hash(Fernet.generate_key().decode(), method="pbkdf2:sha256:500"))
        self.app = create_app(config, Path(temp.name) / "library.sqlite")
        self.store = self.app.extensions["auth_store"]
        self.store.authorize(PHONE)
        self.client = self.app.test_client()
        self.headers = {"Origin": ORIGIN, "X-Nurse-Device": DEVICE}
        self.assertEqual(self.post("login", phone=PHONE, deviceId=DEVICE, deviceName="Test").status_code, 200)
        transport = patch("literature.HTTPSConnection")
        self.https = transport.start()
        self.addCleanup(transport.stop)
        pause = patch("literature._pace_pubmed")
        pause.start()
        self.addCleanup(pause.stop)
        self.connection = self.https.return_value

    def post(self, operation, **data):
        return self.client.post("/api/web/" + operation, json=data, base_url=ORIGIN, headers=self.headers)

    def search(self, source, query, field="any"):
        result = self.post("search", source=source, query=query, field=field)
        self.assertEqual(result.status_code, 200, result.json if result.status_code != 200 else "")
        self.assertIsInstance(result.json, list)
        for row in result.json:
            self.assertEqual(set(row), PAPER)
            self.assertTrue(all(isinstance(v, str) for v in row.values()))
        return result.json

    def params(self, index=0):
        path = self.connection.request.call_args_list[index].args[1]
        return {k: vals[0] for k, vals in parse_qs(urlsplit(path).query).items()}

    def page(self, source, query, number, field="any", cursor=""):
        result = self.post("search", source=source, query=query, field=field, page=number, cursor=cursor)
        self.assertEqual(result.status_code, 200, result.json)
        self.assertEqual(set(result.json), {"rows", "hasMore", "cursor"})
        for row in result.json["rows"]:
            self.assertEqual(set(row), PAPER)
        return result.json

    def test_pagination_validation_before_contacting_index(self):
        for value in (0, -1, 11, "1", 1.1, True, None):
            self.assertEqual(self.post("search", source="PubMed", query="nurse", page=value).status_code, 400)
        for value in ("", "*", "wrong\ncursor", "\rmark", "x" * 2049, 1, None, {"next": "token"}):
            self.assertEqual(self.post("search", source="Europe PMC", query="nurse", page=2,
                                       cursor=value).status_code, 400)
        self.assertEqual(self.post("search", source="Crossref", query="nurse", page=2, cursor="bad").status_code, 400)
        self.assertEqual(self.post("search", source="Crossref", query="123[uid]", page=1).status_code, 400)
        self.assertEqual(self.post("search", source="PubMed", field="pmid", query="12X", page=1).status_code, 400)
        self.assertEqual(self.page("PubMed", "123[uid]", 2), {"rows": [], "hasMore": False, "cursor": ""})
        self.assertEqual(self.page("Europe PMC", DOI, 2), {"rows": [], "hasMore": False, "cursor": ""})
        self.https.assert_not_called()

    def test_crossref_offsets_use_unfiltered_results(self):
        items = [{"title": [f"Other {n}"]} for n in range(15)]
        hit = {"title": ["社区老年住院患者跌倒预防护理"]}
        self.connection.getresponse.side_effect = [
            Response({"message": {"items": items, "total-results": 16}}),
            Response({"message": {"items": [hit], "total-results": 16}}),
            Response({"message": {"items": [hit], "total-results": 500}}),
        ]
        self.assertEqual(self.page("Crossref", "老年患者跌倒", 1), {"rows": [], "hasMore": True, "cursor": ""})
        result = self.page("Crossref", "老年患者跌倒", 2)
        self.assertEqual(result["rows"][0]["title"], hit["title"][0])
        self.assertFalse(result["hasMore"])
        self.assertFalse(self.page("Crossref", "老年患者跌倒", 10)["hasMore"])
        self.assertEqual([self.params(i)["offset"] for i in range(3)], ["0", "15", "135"])
        self.assertEqual(self.params()["rows"], "15")

    def test_crossref_subtitles_and_author_initials(self):
        item = {"title": ["Evaluation"], "subtitle": ["Quality of nursing care"],
                "author": [{"given": "Linda H.", "family": "Aiken"}]}
        other = {"title": ["Other"], "author": [{"given": "Linda T.", "family": "Aiken"},
                                                 {"given": "Linda H.", "family": "Jones"}]}
        data = {"message": {"items": [item, other], "total-results": 2}}
        self.connection.getresponse.side_effect = [Response(data), Response(data)]
        row, = self.page("Crossref", "Aiken LH", 1, "author")["rows"]
        self.assertEqual(row["authors"], "Linda H. Aiken")
        row, = self.page("Crossref", "nursing care", 1, "title")["rows"]
        self.assertIn("Quality of nursing care", row["title"])

    def test_openalex_comma_in_one_author_is_not_a_byline_boundary(self):
        works = [{"title": "Care", "authorships": [{"raw_author_name": "Dykes, Patricia C."}]},
                 {"title": "Wrong initials", "authorships": [{"raw_author_name": "Dykes, Peter T."}]},
                 {"title": "Co-authors", "authorships": [{"raw_author_name": "Dykes"},
                                                          {"raw_author_name": "Patricia C."}]}]
        candidates = [{"id": "https://openalex.org/A10", "display_name": "Patricia C. Dykes"},
                      {"id": "https://openalex.org/A11", "display_name": "P C Dykes"},
                      {"id": "https://openalex.org/A12", "display_name": "Peter Dykes"},
                      {"id": "https://other.invalid/A13", "display_name": "P C Dykes"}]
        self.connection.getresponse.side_effect = [
            Response({"results": candidates}), Response({"results": works, "meta": {"count": 3}})]
        row, = self.page("OpenAlex", "Dykes PC", 1, "author")["rows"]
        self.assertEqual((row["title"], row["authors"]), ("Care", "Dykes, Patricia C."))
        self.assertEqual(self.params()["search"], "Dykes P C")
        self.assertEqual(self.params(1)["filter"], "author.id:A10|A11")

    def test_interleaved_pubmed_books_and_articles_only_use_primary_record(self):
        book = """<PubmedBookArticle><BookDocument>
          <PMID>456</PMID>
          <ReferenceList><Reference><PMID>123</PMID><ArticleTitle>Wrong title</ArticleTitle>
          <ArticleIdList><ArticleId IdType="doi">10.1234/wrong</ArticleId></ArticleIdList>
          <Abstract><AbstractText>Wrong abstract</AbstractText></Abstract></Reference></ReferenceList>
          <Book><BookTitle>Care handbook</BookTitle><PubDate><Year>2024</Year></PubDate>
          <AuthorList><Author><LastName>Publisher</LastName></Author></AuthorList></Book>
          <ArticleTitle>Nursing <i>chapter</i></ArticleTitle>
          <ArticleIdList><ArticleId IdType="doi">10.1234/chapter</ArticleId></ArticleIdList>
          <AuthorList Type="editors"><Author><LastName>Editor</LastName></Author></AuthorList>
          <AuthorList><Author><LastName>Chen</LastName><Initials>AB</Initials></Author></AuthorList>
          <PublicationType>Book Chapter</PublicationType>
          <Abstract><AbstractText Label="Aim">Primary</AbstractText></Abstract>
        </BookDocument><PubmedBookData><ArticleIdList><ArticleId IdType="pmc">PMC543</ArticleId>
          </ArticleIdList></PubmedBookData></PubmedBookArticle>"""
        ignored = book.replace("<PMID>456</PMID>", "")
        xml = XML.replace("<PubmedArticle>", ignored + book + "<PubmedArticle>")
        self.connection.getresponse.side_effect = [
            Response({"esearchresult": {"idlist": ["456", "123"]}}), Response(xml)]
        chapter, article = self.page("PubMed", "nursing", 1)["rows"]
        self.assertEqual(article["pmid"], "123")
        self.assertEqual(chapter, dict(
            source="PubMed", title="Nursing chapter", pmid="456", doi="10.1234/chapter",
            authors="Chen AB", journal="Care handbook", year="2024", summary="Aim　Primary",
            link="https://pubmed.ncbi.nlm.nih.gov/456/", full="https://pmc.ncbi.nlm.nih.gov/articles/PMC543/",
            kind="Book Chapter"))

    def test_book_title_fallback_and_valid_article_e_location(self):
        book = """<PubmedBookArticle><BookDocument><PMID>111</PMID><Book><BookTitle>Handbook</BookTitle></Book>
          <ReferenceList><Reference><ArticleTitle>Foreign</ArticleTitle>
            <ArticleIdList><ArticleId IdType="doi">10.1234/wrong</ArticleId></ArticleIdList>
          </Reference></ReferenceList></BookDocument></PubmedBookArticle>"""
        xml = XML.replace('IdType="doi"', 'IdType="other"').replace("<PubmedArticle>", book + "<PubmedArticle>")
        xml = xml.replace("</Article>", '<ELocationID EIdType="doi" ValidYN="N">10.1234/invalid</ELocationID>'
                          '<ELocationID EIdType="doi">10.1234/location</ELocationID></Article>')
        self.connection.getresponse.side_effect = [
            Response({"esearchresult": {"idlist": ["111", "123"]}}), Response(xml)]
        chapter, article = self.search("PubMed", "care")
        self.assertEqual((chapter["title"], chapter["doi"]), ("Handbook", ""))
        self.assertEqual(article["doi"], "10.1234/location")

    def test_pubmed_paging_and_exact_pmid(self):
        found = {"esearchresult": {"idlist": ["123"], "count": "32"}}
        self.connection.getresponse.side_effect = [Response(found), Response(XML), Response(XML)]
        result = self.page("PubMed", "care", 2)
        self.assertTrue(result["hasMore"])
        self.assertEqual((self.params()["retstart"], self.params()["retmax"]), ("15", "15"))
        exact = self.page("PubMed", "123[uid]", 1)
        self.assertFalse(exact["hasMore"])
        self.assertEqual(exact["rows"][0]["pmid"], "123")
        self.assertEqual(self.params(2)["id"], "123")
        self.assertEqual(self.connection.getresponse.call_count, 3)

    def test_europe_pmc_opaque_cursor_and_exact_med_identifier(self):
        token = "AoI+/=&ignored=1"
        record = {"source": "MED", "id": "123", "title": "Nurse"}
        first = {"hitCount": 36, "nextCursorMark": token, "resultList": {"result": [record]}}
        index = {"resultList": {"result": [record, dict(record, id="124"), dict(record, source="AGR")]}}
        self.connection.getresponse.side_effect = [Response(first), Response(first), Response(index)]
        start = self.page("Europe PMC", "care", 1)
        self.assertTrue(start["hasMore"])
        self.assertEqual(start["cursor"], token)
        second = self.page("Europe PMC", "care", 2, cursor=start["cursor"])
        self.assertFalse(second["hasMore"])  # do not repeat a cursor
        self.assertEqual(self.params(1)["cursorMark"], token)
        self.assertNotIn("ignored", self.params(1))
        row, = self.page("Europe PMC", "123[uid]", 1)["rows"]
        self.assertEqual(row["pmid"], "123")
        self.assertEqual(self.params(2)["query"], "EXT_ID:123 AND SRC:MED")

    def test_openalex_pagination_and_author_fallback(self):
        item = {"title": "Study", "authorships": [{"raw_author_name": "张华"}]}
        items = [{"title": f"Title {n}", "primary_location": {"raw_source_name": "张华"}} for n in range(15)]
        self.connection.getresponse.side_effect = [
            Response({"results": items, "meta": {"count": 15}}),
            Response({"results": [item], "meta": {"count": 18}}),
            Response({"results": [dict(item, title="Follow-up")], "meta": {"count": 18}}),
            Response({"title": "Incorrect", "ids": {"pmid": "https://pubmed.ncbi.nlm.nih.gov/125/"}}),
        ]
        start = self.page("OpenAlex", "张华", 1)
        self.assertEqual(len(start["rows"]), 16)  # fallback must not hide a main-query result
        self.assertTrue(start["hasMore"])
        self.assertEqual(start["cursor"], "author")
        second = self.page("OpenAlex", "张华", 2, cursor=start["cursor"])
        self.assertEqual(second["rows"][0]["title"], "Follow-up")
        self.assertFalse(second["hasMore"])
        self.assertEqual((self.params(2)["per_page"], self.params(2)["page"]), ("15", "2"))
        self.assertEqual(self.params(2)["filter"], 'raw_author_name.search:"张华"')
        self.assertEqual(self.page("OpenAlex", "123[uid]", 1)["rows"], [])
        self.assertTrue(self.connection.request.call_args_list[3].args[1].startswith("/works/pmid:123?"))

    def test_session_and_origin_before_network(self):
        for operation in ("search", "verify"):
            path = "/api/web/" + operation
            anonymous = self.app.test_client().post(path, json={}, base_url=ORIGIN, headers=self.headers)
            self.assertEqual(anonymous.status_code, 401)
            for headers, expected in (({"Origin": ORIGIN}, 401),
                                      (dict(self.headers, Origin="https://other.test"), 403),
                                      (self.headers | {"X-Nurse-Device": "b" * 32}, 401)):
                result = self.client.post(path, base_url=ORIGIN, headers=headers, json={})
                self.assertEqual(result.status_code, expected)
        self.store.manage(self.store.overview()["accounts"][0]["id"], "disable")
        self.assertEqual(self.post("verify", doi=DOI).status_code, 401)
        self.https.assert_not_called()

    def test_validation_and_privacy(self):
        for data in ({"source": "https://other.test", "query": "护理"}, {"field": "custom"},
                     {"query": ""}, {"query": "x"*901}, {"query": []}, {"query": "张三 手机号：" + PHONE},
                     {"query": "report@test.invalid"}, {"query": "https://example.test"},
                     {"query": "无", "field": "doi"}, {"query": "……", "field": "title"}):
            result = self.post("search", **({"source": "PubMed", "query": "护理"} | data))
            self.assertEqual(result.status_code, 400)
            self.assertNotIn(PHONE, result.text)
        for data in ({"doi": "https://doi.org/10.1234/%31" + PHONE[1:]},
                     {"pmid": "123x"}, {"doi": "file:///bad"}, {"pmid": "1" * 11}):
            self.assertEqual(self.post("verify", **data).status_code, 400)
        self.https.assert_not_called()

    def test_pubmed_search_and_verify(self):
        ids = {"esearchresult": {"idlist": ["123", "unexpected&arg=1"]}}
        self.connection.getresponse.side_effect = [Response(ids), Response(XML), Response(ids), Response(XML)]
        row, = self.search("PubMed", "pressure injury", "title")
        self.assertEqual(row, dict(source="PubMed", pmid="123", doi=DOI, title="Pressure injury",
                                   authors="Lee J, Team", journal="Journal", year="2023", summary="First\nSecond",
                                   kind="Review", link="https://pubmed.ncbi.nlm.nih.gov/123/",
                                   full="https://pmc.ncbi.nlm.nih.gov/articles/PMC357/"))
        self.assertEqual(self.params()["term"], "pressure injury[Title]")
        self.assertEqual(self.params(1)["id"], "123")
        result = self.post("verify", pmid="123")
        self.assertEqual(result.json, dict(source="PubMed", title="Pressure injury", doi=DOI))
        self.assertEqual(self.params(2)["term"], "123[uid]")
        self.assertEqual(self.https.call_args.args, ("eutils.ncbi.nlm.nih.gov",))
        self.assertEqual(self.https.call_count, 2)
        self.assertEqual(self.connection.getresponse.call_count, 4)

    def test_pubmed_ignores_related_article_identifiers(self):
        ids = {"esearchresult": {"idlist": ["123"]}}
        other = XML.replace("<ArticleIdList>", "<ReferenceList><Reference><ArticleIdList>") \
                   .replace("</ArticleIdList>", "</ArticleIdList></Reference></ReferenceList>")
        missing = other.replace("<PMID>123</PMID>", "<CommentsCorrections><PMID>123</PMID></CommentsCorrections>")
        self.connection.getresponse.side_effect = [Response(ids), Response(other), Response(ids), Response(missing)]
        row, = self.search("PubMed", "pressure injury")
        self.assertEqual((row["pmid"], row["doi"], row["full"]), ("123", "", ""))
        self.assertEqual(self.search("PubMed", "pressure injury"), [])

    def test_pubmed_empty_and_forbidden_dtd(self):
        self.connection.getresponse.side_effect = [
            Response({"esearchresult": {"idlist": []}}),
            Response({"esearchresult": {"idlist": ["123"]}}),
            Response('<!DOCTYPE PubmedArticleSet [<!ENTITY q "invalid">]><PubmedArticleSet/>'),
        ]
        self.assertEqual(self.search("PubMed", "Lee", "author"), [])
        self.assertEqual(self.params()["term"], "Lee[Author]")
        self.assertEqual(self.post("verify", pmid="123").status_code, 502)

    def test_europe_pmc_exact_doi(self):
        record = {"doi": DOI.lower(), "pmid": "123", "pmcid": "PMC37", "title": "<b>Care</b>",
                  "source": "MED", "id": "123", "abstractText": "Q &amp; A", "pubYear": 2022,
                  "pubTypeList": {"pubType": ["Review"]}, "journalInfo": {"journal": {"title": "J"}}}
        self.connection.getresponse.return_value = Response({"resultList": {"result": [record, {"doi": DOI+"x"}]}})
        row, = self.search("Europe PMC", "https://doi.org/" + DOI)
        self.assertEqual((row["title"], row["summary"], row["kind"], row["journal"]), ("Care", "Q & A", "Review", "J"))
        self.assertEqual(self.params()["query"], f'DOI:"{DOI}"')
        self.assertEqual(self.https.call_args.args, ("www.ebi.ac.uk",))

    def test_crossref_chinese_and_no_credential_forwarding(self):
        item = dict(DOI=DOI, title=["护理干预"], author=[dict(family="张", given="华")],
                    issued={"date-parts": [[2020, 3]]}, abstract="<p>文摘</p>")
        rows = [dict(item, title=["其他"]), item, dict(item, author=[dict(family="张", given="明")])]
        self.connection.getresponse.return_value = Response({"message": {"items": rows}})
        results = self.search("Crossref", "张华", "author")
        self.assertEqual([p["title"] for p in results], ["护理干预", "其他"])
        self.assertEqual(results[0]["year"], "2020")
        self.assertEqual(self.params()["query.author"], "张华")
        self.assertEqual(self.https.call_args.args, ("api.crossref.org",))
        self.assertEqual(set(self.connection.request.call_args.kwargs["headers"]), {"Accept-Encoding", "User-Agent"})

    def test_openalex_short_name_and_abstract(self):
        work = dict(doi="https://doi.org/" + DOI, title="护士工作", is_retracted=True,
                    authorships=[{"raw_author_name": "张华"}], ids={"pmid": "https://pubmed.ncbi.nlm.nih.gov/123/"},
                    abstract_inverted_index={"work": [1], "nursing": [0]},
                    primary_location={"landing_page_url": "http://rs.yiigle.com/a?b=1", "raw_source_name": "医学"})
        self.connection.getresponse.side_effect = [Response({"results": [work]}), Response({"results": [work]})]
        row, = self.search("OpenAlex", "张华")
        self.assertEqual(self.params(1)["filter"], 'raw_author_name.search:"张华"')
        self.assertEqual((row["summary"], row["link"]), ("nursing work", "https://rs.yiigle.com/a?b=1"))
        self.assertEqual((row["kind"], row["pmid"]), ("Retracted Publication", "123"))

    def test_doi_fallback_and_title_match(self):
        self.connection.getresponse.side_effect = [
            Response({}, 404), Response({"doi": DOI, "title": "安全护理"}),
            Response({"message": {"items": [{"title": ["安全护理"]}, {"title": ["其他"]}]}}),
        ]
        hit = self.post("verify", doi="DOI：https://dx.doi.org/10.1234%2Fnurse.A?ignored=x")
        self.assertEqual(hit.json, {"source": "OpenAlex", "doi": DOI, "title": "安全护理"})
        self.assertEqual(self.connection.request.call_args_list[0].args[1], "/works/10.1234%2Fnurse.A")
        self.assertEqual(self.https.call_args.args, ("api.openalex.org",))
        row, = self.search("Crossref", "“安全护理”", "title")
        self.assertEqual(row["title"], "安全护理")

    def test_untrusted_landing_pages_and_result_cap(self):
        works = [dict(id=f"https://openalex.org/W{n}", title=f"护理 {n}",
                      primary_location={"landing_page_url": "https://rs.yiigle.com@other.test/record"})
                 for n in range(20)]
        self.connection.getresponse.return_value = Response({"results": works})
        rows = self.search("OpenAlex", "护理", "title")
        self.assertEqual(len(rows), 15)
        self.assertTrue(all(row["link"].startswith("https://openalex.org/W") for row in rows))
        self.assertEqual(self.params()["filter"], "title.search:护理")
        self.assertEqual(self.https.call_count, 1)

    def test_missing_or_mismatched_doi_falls_back_to_exact_pmid(self):
        self.connection.getresponse.side_effect = [
            Response({"message": {"DOI": DOI + "other", "title": ["Unrelated"]}}), Response({}, 404),
            Response({"esearchresult": {"idlist": ["123"]}}), Response(XML),
            Response({}, 404), Response({}, 404),
        ]
        match = self.post("verify", doi=DOI, pmid="123")
        self.assertEqual(match.json, {"source": "PubMed", "title": "Pressure injury", "doi": DOI})
        self.assertEqual(self.post("verify", doi=DOI).status_code, 404)

    def test_safe_upstream_errors_and_limits(self):
        self.connection.getresponse.side_effect = [
            Response("sensitive", 302), Response("sensitive", 429), TimeoutError("sensitive"),
            Response("invalid sensitive"), Response("too large"),
        ]
        for expected in (502, 429, 504, 502):
            response = self.post("search", source="Crossref", query="护理")
            self.assertEqual(response.status_code, expected)
            self.assertNotIn("sensitive", response.text)
        with patch("literature.LIMIT", 4):
            self.assertEqual(self.post("verify", doi=DOI).status_code, 502)
        self.assertEqual(self.connection.request.call_count, 5)

    def test_account_quota_shared_across_routes(self):
        for _ in range(30):
            self.store.rate("web-literature", PHONE, 30, 60)
        self.assertEqual(self.post("search", query="护理", source="OpenAlex").status_code, 429)
        self.assertEqual(self.post("verify", doi=DOI).status_code, 429)
        self.https.assert_not_called()

    def test_timed_out_jobs_still_count_against_capacity(self):
        gate = Event()
        with patch("literature.DEADLINE", 0.02), patch("literature.search", side_effect=lambda *_: gate.wait(10)):
            try:
                for _ in range(4):
                    self.assertEqual(self.post("search", source="Crossref", query="护理").status_code, 504)
                self.assertEqual(self.post("verify", doi=DOI).status_code, 429)
            finally:
                gate.set()
        self.https.assert_not_called()


if __name__ == "__main__":
    unittest.main()

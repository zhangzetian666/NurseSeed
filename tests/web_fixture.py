"""Local HTTPS fixture for browser tests. Run after generating build/web/."""
from pathlib import Path
import secrets
import sys
from tempfile import TemporaryDirectory
from threading import Thread
from unittest.mock import patch
from urllib.parse import unquote
from xml.etree.ElementTree import fromstring

from cryptography.fernet import Fernet
from werkzeug.exceptions import NotFound
from werkzeug.security import generate_password_hash
from werkzeug.serving import make_server, WSGIRequestHandler
from werkzeug.utils import send_from_directory
from werkzeug.wrappers import Response

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "build" / "web"
sys.path.insert(0, str(ROOT / "server"))
from app import create_app
from literature import Index

HOST, PORT = "127.0.0.1", 18996
ORIGIN = f"https://{HOST}:{PORT}"
TITLE = "护理交接班记录质量评价（测试文献）"
DOI = "10.0000/nurseseed.demo"
PMID = "999999999"
ABSTRACT = "护理交接班记录质量评价的本地模拟摘要，仅用于浏览器测试。"
AUTHOR = "演示作者"
JOURNAL = "模拟护理期刊"


def simulated_index(source, path, params=None, *, single=False, xml=False):
    """Keep the real search, normalization and verification code; replace only outbound I/O."""
    if single and not unquote(path).lower().endswith("/" + DOI):
        return None
    if source == "Crossref":
        work = {"title": [TITLE], "DOI": DOI, "abstract": ABSTRACT, "author": [{"name": AUTHOR}],
                "container-title": [JOURNAL], "issued": {"date-parts": [[2026]]}, "type": "journal-article"}
        return {"message": work if single else {"items": [work]}}
    if source == "OpenAlex":
        work = {"title": TITLE, "doi": DOI, "abstract_inverted_index": {ABSTRACT: [0]},
                "authorships": [{"raw_author_name": AUTHOR}], "publication_year": 2026,
                "primary_location": {"raw_source_name": JOURNAL}}
        return work if single else {"results": [work]}
    if source == "Europe PMC":
        work = {"title": TITLE, "doi": DOI, "pmid": PMID, "abstractText": ABSTRACT, "authorString": AUTHOR,
                "pubYear": "2026", "journalInfo": {"journal": {"title": JOURNAL}}}
        if params.get("query") == "nursing education":
            if params.get("cursorMark") == "page2==":
                return {"hitCount": 16, "resultList": {"result": [work, {**work, "title": "Teaching case",
                        "pmid": "777777777", "doi": "10.0000/teaching"}]}}
            return {"hitCount": 16, "nextCursorMark": "page2==", "resultList": {"result": [work]}}
        return {"resultList": {"result": [work]}}
    if source == "PubMed":
        if not xml:
            return {"esearchresult": {"idlist": [PMID]}}
        return fromstring(f"""<PubmedArticleSet><PubmedArticle>
            <MedlineCitation><PMID>{PMID}</PMID><Article><ArticleTitle>{TITLE}</ArticleTitle>
              <Journal><Title>{JOURNAL}</Title><PubDate><Year>2026</Year></PubDate></Journal>
              <AuthorList><Author><CollectiveName>{AUTHOR}</CollectiveName></Author></AuthorList>
              <Abstract><AbstractText>{ABSTRACT}</AbstractText></Abstract>
            </Article></MedlineCitation>
            <PubmedData><ArticleIdList><ArticleId IdType="doi">{DOI}</ArticleId></ArticleIdList></PubmedData>
          </PubmedArticle></PubmedArticleSet>""")
    raise AssertionError("Unexpected index")


class Quiet(WSGIRequestHandler):
    def log(self, *args):
        pass


def mount_assets(application):
    def serve(environ, start_response):
        path = environ.get("PATH_INFO", "")
        if not path.startswith("/app/"):
            return application(environ, start_response)
        resource = path[len("/app/"):] or "index.html"
        mime = {".js": "text/javascript", ".css": "text/css", ".html": "text/html"}.get(Path(resource).suffix)
        try:
            response = send_from_directory(ASSETS, resource, environ, mimetype=mime)
        except NotFound:
            response = Response("Not found", status=404)
        response.headers["Cache-Control"] = "no-store"
        response.headers["Referrer-Policy"] = "same-origin"
        return response(environ, start_response)

    return serve


def main():
    config = {"origin": ORIGIN, "username": "fixture", "key": Fernet.generate_key().decode(),
              "admin_hash": generate_password_hash(secrets.token_urlsafe(32), method="pbkdf2:sha256:1000")}
    with TemporaryDirectory() as folder, patch.object(Index, "get", staticmethod(simulated_index)):
        app = create_app(config, Path(folder) / "web.sqlite3")
        app.extensions["auth_store"].batch("13900000000\n13900000001")
        with make_server(HOST, PORT, mount_assets(app), threaded=True,
                         ssl_context="adhoc", request_handler=Quiet) as server:
            worker = Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                print("READY", flush=True)
                for command in sys.stdin:
                    if command.strip().lower() == "stop":
                        break
            finally:
                server.shutdown()
                worker.join()


if __name__ == "__main__":
    main()

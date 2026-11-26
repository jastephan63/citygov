#!/usr/bin/env python3
"""Harvest the live service portal services.sh.ch READ-ONLY into ../SHEP/live-<date>/ for
scripts/load_portal.py and scripts/load_online.py. Only plain GETs a visitor's browser makes —
no login, no POST, no form; one request at a time with a pause.

    python3 scripts/harvest_portal.py seiten <out-dir>   # overview, every service page, the sh.ch files they link
    python3 scripts/harvest_portal.py online <out-dir>   # what «Online erledigen» leads to (not the eForms themselves)
    python3 scripts/capture_eforms.py ziele|abrufen <out-dir>/online   # then the eForms, read-only

<out-dir> is ../SHEP/live-<YYYY-MM-DD>; a rerun of «seiten» on the same day keeps the pages and
files already saved and fetches only what is missing (after a network failure); a rerun of
«online» fetches every target and document again and rewrites online/. «seiten» writes services.html (the overview /de/services),
slugs.txt, codes.txt (the HTTP status per slug, same order), pages/<slug>.html and
links/<name>.bin|.headers with links/manifest.json ({url: {datei, status, bytes, content_type,
dateiname, sha256, abgerufen}}) for every file on sh.ch a page links (load_shep.parse: datei_links).
«online» reads the saved pages and writes online/ziele.json (one entry per «Online erledigen»:
slug, service_id, titel, url), online/pages/migrationsamt-<slug>.html with
online/migrationsamt_links.json (slug -> [[url, text]]) for the intermediate migrationsamt.sh.ch
pages, online/dateien/NN.bin with dateien/manifest.json for the documents those pages link and
the documents the link annotations inside those PDFs point to (pypdf), and online/andere/<slug>.html
with andere/codes.txt for every other target («<slug> LEER» for a button without target). eForms
(eforms.sh.ch) are only listed here; capture_eforms.py opens them.
"""
import hashlib, html, json, os, re, sqlite3, sys, time, urllib.error, urllib.parse, urllib.request

from citygov.core.common import DB_PATH
from citygov.load.load_shep import parse, link_label

BASE = "https://services.sh.ch"
UA = "Mozilla/5.0 (citygov read-only check)"
PAUSE = 0.6


def holen(url, versuche=3):
    """(status, final_url, headers_text, bytes) of one GET; never raises."""
    for i in range(versuche):
        time.sleep(PAUSE)
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "de-CH,de;q=0.9"})
        try:
            with urllib.request.urlopen(req, timeout=45) as r:
                body = r.read()
                hdr = f"HTTP {r.status}\n" + "".join(f"{k}: {v}\n" for k, v in r.headers.items())
                return r.status, r.geturl(), hdr, body
        except urllib.error.HTTPError as e:
            body = e.read() if hasattr(e, "read") else b""
            hdr = f"HTTP {e.code}\n" + "".join(f"{k}: {v}\n" for k, v in (e.headers or {}).items())
            return e.code, url, hdr, body
        except Exception as e:                       # network: retry, then report
            if i == versuche - 1:
                FEHLER.append(f"{url} — {e!r}"[:200])
                return None, url, f"FEHLER {e!r}\n", b""
            time.sleep(3 * (i + 1))


FEHLER = []


def pruefen(schritt, n):
    """A failed request is listed; a run in which most requests failed stops (network, certificates)."""
    if FEHLER:
        print(f"{len(FEHLER)} von {n} Abrufen ohne Antwort:", *FEHLER[:10], sep="\n  ")
    if n and len(FEHLER) > n / 2:
        sys.exit(f"ABBRUCH ({schritt}): die meisten Abrufe scheiterten — Netz oder Zertifikate prüfen "
                 "(ein Python von python.org braucht «Install Certificates.command» oder SSL_CERT_FILE)")


def dateiname(hdr, url):
    m = re.search(r'filename\*?=(?:UTF-8\'\')?"?([^";\n]+)', hdr, re.I)
    if m:
        try:
            return urllib.parse.unquote(m.group(1)).strip()
        except Exception:
            return m.group(1).strip()
    return os.path.basename(urllib.parse.urlparse(url).path) or None


def seiten(out):
    os.makedirs(os.path.join(out, "pages"), exist_ok=True)
    st, _, _, body = holen(f"{BASE}/de/services")
    if st != 200:
        sys.exit(f"ABBRUCH: /de/services antwortet {st}")
    page = body.decode("utf-8", "replace")
    open(os.path.join(out, "services.html"), "w", encoding="utf-8").write(page)
    slugs = sorted(set(re.findall(r'href="/de/services/([a-z0-9][a-z0-9-]*)"', page)))
    gedruckt = re.search(r"(\d+)\s*(?:<!--[^>]*-->\s*)*Services", page)
    print(len(slugs), "Slugs auf der Übersicht", f"(die Seite nennt {gedruckt.group(1)})" if gedruckt else "")
    codes = []
    for i, s in enumerate(slugs, 1):
        ziel = os.path.join(out, "pages", f"{s}.html")
        if os.path.exists(ziel):                     # a rerun keeps what an earlier run saved (status 200)
            codes.append("200"); continue
        st, _, _, body = holen(f"{BASE}/de/services/{s}")
        codes.append(str(st))
        if st == 200:
            open(ziel, "w", encoding="utf-8").write(body.decode("utf-8", "replace"))
        if i % 25 == 0:
            print(f"  {i}/{len(slugs)}", flush=True)
    open(os.path.join(out, "slugs.txt"), "w").write("\n".join(slugs) + "\n")
    open(os.path.join(out, "codes.txt"), "w").write("\n".join(codes) + "\n")
    print("Seiten:", codes.count("200"), "mit 200,", len(codes) - codes.count("200"), "andere")
    pruefen("Seiten", len(slugs))
    # the files on sh.ch the pages link, each fetched once
    L = os.path.join(out, "links"); os.makedirs(L, exist_ok=True)
    urls = []
    for s in slugs:
        p = os.path.join(out, "pages", f"{s}.html")
        if os.path.exists(p):
            for x in parse(open(p, encoding="utf-8").read())["datei_links"]:
                if x["url"] not in urls:
                    urls.append(x["url"])
    mf = os.path.join(L, "manifest.json")
    alt = json.load(open(mf, encoding="utf-8"))["dateien"] if os.path.exists(mf) else {}
    dateien = {}
    for u in urls:
        if (alt.get(u) or {}).get("status") == 200:  # a rerun keeps a file already fetched
            dateien[u] = alt[u]; continue
        m = re.search(r"/get/file/([0-9a-f-]{36})", u)
        name = m.group(1) if m else hashlib.sha256(u.encode()).hexdigest()[:16]
        st, _, hdr, body = holen(u)
        open(os.path.join(L, name + ".headers"), "w", encoding="utf-8").write(hdr)
        if st == 200:
            open(os.path.join(L, name + ".bin"), "wb").write(body)
        ct = re.search(r"content-type:\s*([^\n;]+)", hdr, re.I)
        dateien[u] = {"datei": name + ".bin", "status": st, "bytes": len(body),
                      "content_type": ct.group(1).strip() if ct else None, "dateiname": dateiname(hdr, u),
                      "sha256": hashlib.sha256(body).hexdigest() if st == 200 else None,
                      "abgerufen": time.strftime("%Y-%m-%d")}
    json.dump({"hinweis": "Dateien auf sh.ch, die die Live-Seiten von services.sh.ch verlinken; je URL ein GET (nur lesend), Bytes in <datei>.",
               "dateien": dateien}, open(os.path.join(L, "manifest.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("verlinkte Dateien:", len(dateien), "davon mit 200:", sum(1 for d in dateien.values() if d["status"] == 200))


class Anker(__import__("html.parser").parser.HTMLParser):
    def __init__(self):
        super().__init__(); self.links, self._u, self._t = [], None, []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self._u = dict(attrs).get("href"); self._t = []

    def handle_data(self, data):
        if self._u is not None:
            self._t.append(data)

    def handle_endtag(self, tag):
        if tag == "a" and self._u is not None:
            self.links.append([self._u, re.sub(r"\s+", " ", "".join(self._t)).strip()]); self._u = None


def pdf_ziele(body):
    """URIs of the link annotations of a PDF (pypdf); [] when the PDF cannot be read."""
    import io
    from pypdf import PdfReader                    # required: a missing pypdf must not skip silently
    try:
        r = PdfReader(io.BytesIO(body))
    except Exception:
        return []
    out = []
    for pg in r.pages:
        for a in pg.get("/Annots") or []:
            try:
                a = a.get_object()
                act = a.get("/A")
                act = act.get_object() if act is not None else None
                uri = act.get("/URI") if act is not None else None
            except Exception:
                continue
            if uri and str(uri) not in out:
                out.append(str(uri))
    return out


DOK = re.compile(r"sh\.ch/CMS/get/file/|\.(pdf|docx?|xlsx?)(\?|$)", re.I)


def online(out):
    try:
        import pypdf  # noqa: F401  (the Hilfsblätter link the real forms only through link annotations)
    except ImportError:
        sys.exit("ABBRUCH: pypdf fehlt — mit dem Interpreter der Loader ausführen (requirements.txt)")
    O = os.path.join(out, "online")
    for d in ("pages", "dateien", "andere"):
        os.makedirs(os.path.join(O, d), exist_ok=True)
    c = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True)
    sid = {r[0]: r[1] for r in c.execute("SELECT slug, service_id FROM dvsh_service WHERE service_id IS NOT NULL")}
    try:
        sid.update({r[0]: r[1] for r in c.execute("SELECT slug, service_id FROM portal_service WHERE service_id IS NOT NULL")})
    except sqlite3.Error:
        pass
    ziele = []
    for f in sorted(os.listdir(os.path.join(out, "pages"))):
        d = parse(open(os.path.join(out, "pages", f), encoding="utf-8").read())
        for a in d["aktionen"]:
            if a["art"] == "Online erledigen":
                ziele.append({"slug": f[:-5], "service_id": sid.get(f[:-5]), "titel": d["title"], "url": a["url"]})
    json.dump(ziele, open(os.path.join(O, "ziele.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(len(ziele), "Schaltflächen «Online erledigen»")
    mlinks, codes, dok = {}, [], {}
    for z in ziele:
        u = (z["url"] or "").strip()
        if not u or u in ("https://", "http://"):
            codes.append(f"{z['slug']} LEER"); continue
        host = urllib.parse.urlparse(u).netloc
        if host.endswith("eforms.sh.ch"):
            continue                                   # opened by capture_eforms.py
        st, fin, _, body = holen(u)
        if host.endswith("migrationsamt.sh.ch"):
            key = z["slug"]                                # the slugs of these pages begin with «migrationsamt-»
            open(os.path.join(O, "pages", key + ".html"), "w", encoding="utf-8").write(body.decode("utf-8", "replace"))
            p = Anker(); p.feed(body.decode("utf-8", "replace"))
            ls = []
            for h, t in p.links:
                h = urllib.parse.urljoin(fin, html.unescape(h or ""))
                if h.startswith("http") and [h, t] not in ls:
                    ls.append([h, t])
            mlinks[key] = ls
            for h, t in ls:
                if DOK.search(h):
                    dok.setdefault(h, []).append({"slug": key, "label": t})
        else:
            open(os.path.join(O, "andere", z["slug"] + ".html"), "wb").write(body)
            codes.append(f"{z['slug']} {st} {len(body)} {u}")
            if st == 200 and b"<html" in body[:5000].lower():
                text = body.decode("utf-8", "replace")
                p = Anker(); p.feed(text)
                for h, t in p.links:
                    h = urllib.parse.urljoin(fin, html.unescape(h or ""))
                    if h.startswith("http") and DOK.search(h):
                        dok.setdefault(h, []).append({"slug": z["slug"], "label": t, "via": "Seite"})
                if host.endswith("sh.ch"):
                    # the sh.ch CMS renders its file links with JavaScript; the page embeds them in
                    # window.CONTENT_LIST_DATA as /CMS/get/file/<uuid> with "originalname"
                    for m in re.finditer(r'\\?/CMS\\?/get\\?/file\\?/([0-9a-f-]{36})', text):
                        nm = re.search(r'\\?"originalname\\?"\s*:\s*\\?"([^"\\]+)', text[m.end():m.end() + 800])
                        if nm and re.search(r"\.(pdf|docx?|xlsx?)$", nm.group(1), re.I):
                            h = f"https://sh.ch/CMS/get/file/{m.group(1)}"
                            if not any(q["slug"] == z["slug"] for q in dok.get(h, [])):
                                dok.setdefault(h, []).append({"slug": z["slug"], "label": nm.group(1), "via": "Seite"})
    json.dump(mlinks, open(os.path.join(O, "migrationsamt_links.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    open(os.path.join(O, "andere", "codes.txt"), "w", encoding="utf-8").write("\n".join(codes) + "\n")
    # the documents of the migrationsamt pages, then the documents their PDFs link (link annotations)
    man, n, offen = {}, 0, list(dok.items())
    while offen:
        u, quellen = offen.pop(0)
        if u in man:
            man[u]["quellen"] += quellen; continue
        n += 1
        st, _, hdr, body = holen(u)
        name = f"{n:02d}"
        open(os.path.join(O, "dateien", name + ".headers"), "w", encoding="utf-8").write(hdr)
        if st == 200:
            open(os.path.join(O, "dateien", name + ".bin"), "wb").write(body)
        man[u] = {"datei": name + ".bin", "bytes": len(body), "sha256": hashlib.sha256(body).hexdigest() if st == 200 else None,
                  "status": st, "quellen": quellen, "dateiname": dateiname(hdr, u)}
        if st == 200 and body[:4] == b"%PDF":
            for t in pdf_ziele(body):
                if DOK.search(t) and t not in man and t not in [x for x, _ in offen]:
                    offen.append((t, [{"slug": quellen[0]["slug"], "label": None, "via": f"verlinkt in {man[u]['dateiname'] or name}"}]))
    json.dump({"hinweis": "PDFs, die die Seiten von migrationsamt.sh.ch (Ziel der Schaltflächen «Online erledigen» auf services.sh.ch) "
                          "verlinken, und die Dokumente, auf die deren Verweise zeigen; je URL ein GET.", "dateien": man},
              open(os.path.join(O, "dateien", "manifest.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("migrationsamt-Seiten:", len(mlinks), "| andere Ziele:", len(codes), "| Dokumente:", len(man))
    pruefen("Online-Ziele", len(ziele) + len(man))


def main():
    a = sys.argv[1:]
    if len(a) != 2 or a[0] not in ("seiten", "online"):
        print(__doc__); sys.exit(2)
    if not re.search(r"live-\d{4}-\d{2}-\d{2}/?$", a[1]):
        sys.exit("ABBRUCH: <out-dir> muss ../SHEP/live-<YYYY-MM-DD> heissen")
    os.makedirs(a[1], exist_ok=True)
    (seiten if a[0] == "seiten" else online)(a[1])


if __name__ == "__main__":
    main()

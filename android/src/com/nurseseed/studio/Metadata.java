package com.nurseseed.studio;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.net.URI;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static com.nurseseed.studio.Sources.clean;
import static com.nurseseed.studio.Sources.escape;
import static com.nurseseed.studio.Sources.getJson;
import static com.nurseseed.studio.Sources.paper;
import static com.nurseseed.studio.Sources.value;

/** The same public indexes, query fields and matching rules as the Windows client. */
final class Metadata {
    private Metadata() {}

    private static final String CROSSREF = "https://api.crossref.org/works";
    private static final String OPEN_ALEX = "https://api.openalex.org/works";
    private static final String SELECT = "select=id,title,authorships,doi,publication_year,"
            + "abstract_inverted_index,primary_location,ids,is_retracted,type";
    private static final Pattern CHINESE = Pattern.compile("[\u3400-\u9fff]");
    private static final Pattern NURSING = Pattern.compile("护理|护士|护生|临床|患者|病房|康复|重症|病人");
    private static final Pattern DOI_URL = Pattern.compile("^https?://(?:dx\\.)?doi\\.org/", Pattern.CASE_INSENSITIVE);
    private static final Pattern DOI = Pattern.compile("10\\.[0-9]{4,9}/[^\\s\"\\\\]{1,225}");
    private static final Pattern NON_WORD = Pattern.compile("[^\\p{L}\\p{N}]");

    static String normalizeDoi(String text) {
        if (text == null) return "";
        String raw = text.trim().replaceFirst("(?i)^doi\\s*[:：]\\s*", "");
        if (DOI_URL.matcher(raw).find()) {
            try {
                raw = new URI(raw).getPath().replaceFirst("^/+", "");
            } catch (Exception invalid) {
                return "";
            }
        }
        return DOI.matcher(raw).matches() ? raw : "";
    }

    private static String key(String text) {
        return NON_WORD.matcher(text).replaceAll("").toLowerCase(Locale.ROOT);
    }

    private static final class Match {
        final String key;
        final List<String> terms = new ArrayList<>();
        Match(String query) {
            key = key(query);
            for (String part : query.trim().split("[\\s,，]+")) {
                String term = key(part);
                if (!term.isEmpty()) terms.add(term);
            }
        }
        boolean includes(String text) {
            if (key.isEmpty()) return false;
            String target = key(text);
            if (target.contains(key)) return true;
            if (terms.size() < 2) return false;
            for (String word : terms) if (!target.contains(word)) return false;
            return true;
        }
        boolean authorMatches(String authors) {
            for (String author : authors.split(", ")) if (includes(author)) return true;
            return false;
        }
    }

    private static JSONArray matched(List<JSONObject> records, String query, String field) {
        Match match = new Match(query);
        boolean chineseName = field.equals("author") && CHINESE.matcher(query).find();
        boolean plainChinese = field.equals("any") && query.matches("[\u3400-\u9fff]{2,}");
        List<JSONObject> preferred = new ArrayList<>();
        List<JSONObject> other = new ArrayList<>();
        for (JSONObject item : records) {
            String title = value(item, "title"), authors = value(item, "authors");
            if (title.isEmpty()) continue;
            if (field.equals("doi") && !query.equalsIgnoreCase(value(item, "doi"))) continue;
            if (field.equals("title") && !match.includes(title)) continue;
            if (chineseName && !match.authorMatches(authors)) continue;
            boolean directHit = plainChinese && (match.includes(title) || match.includes(authors));
            if (plainChinese && !directHit && !match.includes(value(item, "journal"))
                    && !match.includes(value(item, "summary"))) continue;
            // Stable ordering keeps the provider's ranking within each priority group.
            if (directHit || (chineseName && NURSING.matcher(title).find())) preferred.add(item);
            else other.add(item);
        }
        preferred.addAll(other);
        JSONArray hits = new JSONArray();
        for (JSONObject item : preferred) {
            hits.put(item);
            if (hits.length() == 15) break;
        }
        return hits;
    }

    private static String crossrefName(JSONObject author) {
        String family = value(author, "family").trim(), given = value(author, "given").trim();
        if (family.isEmpty() && given.isEmpty()) return value(author, "name");
        if (family.equals(given)) return family;
        return CHINESE.matcher(family).find() ? family + given : (given + " " + family).trim();
    }

    private static String first(JSONArray array) {
        return array == null || array.isNull(0) ? "" : array.optString(0, "");
    }

    static String doiLink(String doi) throws Exception {
        return doi.isEmpty() ? "" : "https://doi.org/" + escape(doi).replace("%2F", "/");
    }

    private static JSONObject crossrefPaper(JSONObject item) throws Exception {
        String doi = normalizeDoi(value(item, "DOI"));
        JSONObject issued = item.optJSONObject("issued");
        JSONArray dates = issued == null ? null : issued.optJSONArray("date-parts");
        String year = dates == null ? "" : first(dates.optJSONArray(0));
        List<String> authors = new ArrayList<>();
        JSONArray names = item.optJSONArray("author");
        if (names != null) {
            for (int i = 0; i < names.length(); i++) {
                String name = crossrefName(names.optJSONObject(i));
                if (!name.isEmpty()) authors.add(name);
            }
        }
        return paper("Crossref", "", doi, clean(first(item.optJSONArray("title"))),
                String.join(", ", authors), clean(first(item.optJSONArray("container-title"))),
                year, clean(value(item, "abstract")), doiLink(doi),
                "", value(item, "type"));
    }

    static JSONArray crossref(String query, String field) throws Exception {
        boolean single = field.equals("doi");
        String parameter = field.equals("author") || field.equals("title") ? "query." + field : "query.bibliographic";
        String address = single ? CROSSREF + "/" + escape(query)
                : CROSSREF + "?" + parameter + "=" + escape(query)
                  + "&rows=30&select=DOI,title,author,abstract,container-title,issued,type";
        JSONObject response = getJson(address, single);
        if (response == null) return new JSONArray();
        JSONObject message = response.getJSONObject("message");
        JSONArray records = single ? new JSONArray().put(message) : message.getJSONArray("items");
        List<JSONObject> paperList = new ArrayList<>();
        for (int i = 0; i < records.length() && i < 30; i++)
            paperList.add(crossrefPaper(records.getJSONObject(i)));
        return matched(paperList, query, field);
    }

    private static String abstractText(JSONObject index) {
        if (index == null) return "";
        // Index by supplied positions only. Never allocate an array based on an untrusted offset.
        TreeMap<Integer, String> tokens = new TreeMap<>();
        Iterator<String> terms = index.keys();
        int chars = 0;
        while (terms.hasNext()) {
            String term = terms.next();
            JSONArray positions = index.optJSONArray(term);
            if (positions == null) continue;
            for (int i = 0; i < positions.length(); i++) {
                int position = positions.optInt(i, -1);
                if (position < 0) continue;
                chars += term.length() + 1;
                if (chars > 500_000 || tokens.size() > 75_000) return "";
                tokens.put(position, term);
            }
        }
        return clean(String.join(" ", tokens.values()));
    }

    // Returned URLs are for the user's explicit browser action only, never a network fetch here.
    private static String landingPage(String value, String fallback) {
        if (value.isEmpty()) return fallback;
        try {
            URI page = new URI(value);
            String host = page.getHost();
            boolean http = "http".equalsIgnoreCase(page.getScheme());
            if (host == null || page.getRawUserInfo() != null || (!http && !"https".equalsIgnoreCase(page.getScheme())))
                return fallback;
            if (page.getPort() != -1 && page.getPort() != (http ? 80 : 443)) return fallback;
            host = host.toLowerCase(Locale.ROOT);
            switch (host) {
                case "rs.yiigle.com":
                case "www.yiigle.com":
                case "kns.cnki.net":
                case "qikan.cqvip.com":
                case "d.wanfangdata.com.cn":
                    return "https://" + host + (page.getRawPath().isEmpty() ? "/" : page.getRawPath())
                            + (page.getRawQuery() == null ? "" : "?" + page.getRawQuery());
                default:
                    return fallback;
            }
        } catch (Exception invalid) {
            return fallback;
        }
    }

    private static JSONObject openAlexPaper(JSONObject item) throws Exception {
        String doi = normalizeDoi(value(item, "doi"));
        Matcher id = Pattern.compile("([0-9]{1,10})/?$").matcher(value(item.optJSONObject("ids"), "pmid"));
        String pmid = id.find() ? id.group(1) : "";
        JSONObject location = item.optJSONObject("primary_location");
        String journal = location == null ? "" : value(location.optJSONObject("source"), "display_name");
        if (journal.isEmpty()) journal = value(location, "raw_source_name");
        List<String> authors = new ArrayList<>();
        JSONArray names = item.optJSONArray("authorships");
        if (names != null) {
            for (int i = 0; i < names.length(); i++) {
                JSONObject author = names.optJSONObject(i);
                if (author == null) continue;
                String name = value(author, "raw_author_name").trim();
                if (name.isEmpty()) name = value(author.optJSONObject("author"), "display_name");
                if (!name.isEmpty()) authors.add(name);
            }
        }
        String source = value(item, "id");
        String link = source.matches("https://openalex\\.org/W[0-9]+") ? source : "";
        if (!doi.isEmpty()) link = doiLink(doi);
        link = landingPage(value(location, "landing_page_url"), link);
        String type = Boolean.TRUE.equals(item.opt("is_retracted")) ? "Retracted Publication" : value(item, "type");
        return paper("OpenAlex", pmid, doi, clean(value(item, "title")), String.join(", ", authors),
                journal, value(item, "publication_year"), abstractText(item.optJSONObject("abstract_inverted_index")),
                link, "", type);
    }

    static JSONArray openAlex(String query, String field) throws Exception {
        String phrase = escape(query.replaceAll("[,|:]", " "));
        String address;
        switch (field) {
            case "doi": address = OPEN_ALEX + "/https://doi.org/" + escape(query) + "?" + SELECT; break;
            case "author": address = OPEN_ALEX + "?filter=raw_author_name.search:%22" + phrase
                    + "%22&per_page=20&" + SELECT; break;
            case "title": address = OPEN_ALEX + "?filter=title.search:" + phrase + "&per_page=20&" + SELECT; break;
            default: address = OPEN_ALEX + "?search=" + escape(query) + "&per_page=15&" + SELECT;
        }
        boolean single = field.equals("doi");
        JSONObject response = getJson(address, single);
        if (response == null) return new JSONArray();
        JSONArray records = single ? new JSONArray().put(response) : response.getJSONArray("results");
        List<JSONObject> paperList = new ArrayList<>();
        for (int i = 0; i < records.length() && i < 20; i++)
            paperList.add(openAlexPaper(records.getJSONObject(i)));
        JSONArray hits = matched(paperList, query, field);
        if (!field.equals("any") || !query.matches("[\u3400-\u9fff]{2,4}")) return hits;
        for (int i = 0; i < hits.length(); i++)
            if (key(value(hits.getJSONObject(i), "title")).contains(query)) return hits;

        // General OpenAlex searches may miss Chinese author names.
        JSONArray authors = openAlex(query, "author");
        Set<String> seen = new HashSet<>();
        JSONArray merged = new JSONArray();
        for (JSONArray group : new JSONArray[] {authors, hits}) {
            for (int i = 0; i < group.length() && merged.length() < 15; i++) {
                JSONObject hit = group.getJSONObject(i);
                String identity = value(hit, "title") + "\u0000" + value(hit, "year") + "\u0000" + value(hit, "doi");
                if (seen.add(identity)) merged.put(hit);
            }
        }
        return merged;
    }
}

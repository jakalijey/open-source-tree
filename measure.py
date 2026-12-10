import collections
import datetime as dt
import json
import math
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request


def get(url, token=True, raw=False):
    h = {"User-Agent": "open-source-tree", "Accept": "application/vnd.github+json"}
    if token and "api.github.com" in url and os.environ.get("GITHUB_TOKEN"):
        h["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
    with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=30) as r:
        return r.read() if raw else json.load(r)


def search_all(q, cap=1000):
    items, page = [], 1
    while True:
        d = get("https://api.github.com/search/issues?per_page=100&page=%d&q=%s" % (page, urllib.parse.quote(q)))
        items += d.get("items", [])
        if len(items) >= min(d.get("total_count", 0), cap) or not d.get("items"):
            return items, d.get("total_count", len(items))
        page += 1


def safe(f, default):
    try:
        return f()
    except Exception:
        return default


def measure(user, extra):
    try:
        get(f"https://api.github.com/users/{user}")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            sys.exit(f"GitHub user not found: {user}")
        raise
    since = (dt.date.today() - dt.timedelta(days=365)).isoformat()
    m = {}

    items, total = safe(lambda: search_all(f"author:{user} type:pr is:merged -user:{user} merged:>={since}"), ([], 0))
    m["prs"] = total
    m["seeds"] = sorted((i["pull_request"].get("merged_at") or i["closed_at"], i["repository_url"].split("/repos/")[1])
                        for i in items)

    ext, _ = safe(lambda: search_all(f"user:{user} type:pr is:merged -author:{user} merged:>={since}"), ([], 0))
    per = collections.defaultdict(set)
    for i in ext:
        who = (i.get("user") or {}).get("login", "")
        if who and not who.endswith("[bot]"):
            per[i["repository_url"].split("/repos/")[1]].add(who)
    best = max(per.items(), key=lambda x: len(x[1]), default=("", set()))
    m["contributors"], m["contributors_repo"] = len(best[1]), best[0].split("/")[-1]

    pkgs = set()
    npm = safe(lambda: get(f"https://registry.npmjs.org/-/v1/search?text=maintainer:{user}&size=100"), {})
    owners = {user.lower()} | {o["login"].lower() for o in safe(lambda: get(f"https://api.github.com/users/{user}/orgs?per_page=100"), [])}
    for o in npm.get("objects", []):
        repo = ((o["package"].get("links") or {}).get("repository") or "").lower()
        hit = re.search(r"github\.com[/:]([^/]+)/", repo)
        if hit and hit.group(1) in owners:
            pkgs.add(("npm", o["package"]["name"]))
    cu = safe(lambda: get(f"https://crates.io/api/v1/users/{user}")["user"]["id"], None)
    if cu:
        cr = safe(lambda: get(f"https://crates.io/api/v1/crates?user_id={cu}&per_page=100"), {})
        pkgs |= {("crates", c["name"]) for c in cr.get("crates", [])}
    for e in extra:
        if ":" in e:
            pkgs.add(tuple(e.split(":", 1)))
    dependents = downloads = 0
    for sysname, name in sorted(pkgs):
        system = {"npm": "npm", "pypi": "pypi", "crates": "cargo"}.get(sysname)
        if not system:
            continue
        def deps():
            info = get(f"https://api.deps.dev/v3alpha/systems/{system}/packages/{urllib.parse.quote(name, safe='')}")
            ver = next((v["versionKey"]["version"] for v in info["versions"] if v.get("isDefault")), info["versions"][-1]["versionKey"]["version"])
            return get(f"https://api.deps.dev/v3alpha/systems/{system}/packages/{urllib.parse.quote(name, safe='')}/versions/{urllib.parse.quote(ver, safe='')}:dependents").get("directDependentCount", 0)
        dependents += safe(deps, 0)
        if sysname == "npm":
            downloads += safe(lambda: get(f"https://api.npmjs.org/downloads/point/last-month/{name}")["downloads"], 0)
        elif sysname == "pypi":
            downloads += safe(lambda: get(f"https://pypistats.org/api/packages/{name}/recent")["data"]["last_month"], 0)
        elif sysname == "crates":
            downloads += safe(lambda: get(f"https://crates.io/api/v1/crates/{name}")["crate"]["recent_downloads"] // 3, 0)
    m["dependents"], m["downloads"], m["packages"] = dependents, downloads, len(pkgs)
    m["used_by"] = repo_dependents(user)
    m["foundations"] = foundation_orgs(user)
    m["criticality"], m["criticality_repo"] = criticality(user)
    return m


PIKE = [("created_since", 1, 120, False), ("updated_since", 1, 120, True), ("contributor_count", 2, 5000, False),
        ("org_count", 1, 10, False), ("commit_frequency", 1, 1000, False), ("recent_release_count", .5, 26, False),
        ("updated_issues_count", .5, 5000, False), ("closed_issues_count", .5, 5000, False),
        ("issue_comment_frequency", 1, 15, False), ("github_mention_count", 2, 500000, False)]


def pike(sig):
    tot = wsum = 0.0
    for name, w, up, smaller in PIKE:
        if name not in sig:
            continue
        v = min(max(sig[name], 0), up)
        if smaller:
            v = up - v
        tot += w * math.log(1 + v) / math.log(1 + up)
        wsum += w
    return tot / wsum if wsum else 0.0


def count_pages(url):
    h = {"User-Agent": "open-source-tree", "Accept": "application/vnd.github+json",
         "Authorization": "Bearer " + os.environ.get("GITHUB_TOKEN", "")}
    with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=30) as r:
        link = r.headers.get("Link") or ""
        body = json.load(r)
    m_ = [p for p in link.split(",") if 'rel="last"' in p]
    if m_:
        return int(urllib.parse.parse_qs(urllib.parse.urlparse(m_[0].split(";")[0].strip(" <>")).query)["page"][0])
    return len(body)


def repo_signals(full, info):
    now = dt.datetime.now(dt.timezone.utc)
    p = lambda s: dt.datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc)
    created, updated = p(info["created_at"]), p(info["updated_at"])
    sig = {"created_since": (now - created).days // 30, "updated_since": (now - updated).days // 30}
    api = "https://api.github.com/repos/" + full
    try:
        sig["contributor_count"] = count_pages(api + "/contributors?per_page=1&anon=true")
    except urllib.error.HTTPError as e:
        if e.code != 403:
            raise
        sig["contributor_count"] = 5000
    top = [] if sig["contributor_count"] >= 5000 else safe(lambda: get(api + "/contributors?per_page=15"), [])
    orgs = set()
    for c in top:
        if c.get("login", "").endswith("[bot]"):
            continue
        comp = safe(lambda: get("https://api.github.com/users/" + c["login"]).get("company") or "", "")
        comp = comp.lower().replace("inc.", "").replace("llc", "").replace("@", "").replace(" ", "").rstrip(",")
        if comp:
            orgs.add(comp)
    sig["org_count"] = 10 if sig["contributor_count"] >= 5000 else len(orgs)
    year = (now - dt.timedelta(days=365)).strftime("%Y-%m-%dT%H:%M:%SZ")
    sig["commit_frequency"] = round(safe(lambda: count_pages(api + f"/commits?per_page=1&since={year}"), 0) / 52, 2)
    rel = safe(lambda: get(api + "/releases?per_page=100"), [])
    recent = sum(1 for r in rel if (r.get("published_at") or "") >= year[:10])
    if recent == 0:
        days = max(1, (now - created).days)
        recent = safe(lambda: count_pages(api + "/tags?per_page=1"), 0) * 365 // days
    sig["recent_release_count"] = recent
    d90 = (now - dt.timedelta(days=90)).date().isoformat()
    sig["closed_issues_count"] = safe(lambda: get("https://api.github.com/search/issues?per_page=1&q=" + urllib.parse.quote(f"repo:{full} closed:>={d90}"))["total_count"], 0)
    upd = safe(lambda: get("https://api.github.com/search/issues?per_page=100&q=" + urllib.parse.quote(f"repo:{full} updated:>={d90}")), {})
    sig["updated_issues_count"] = upd.get("total_count", 0)
    items = upd.get("items", [])
    sig["issue_comment_frequency"] = round(sum(i.get("comments", 0) for i in items) / len(items), 2) if items else 0
    sig["github_mention_count"] = safe(lambda: get("https://api.github.com/search/commits?per_page=1&q=" + urllib.parse.quote(f'"github.com/{full}"'))["total_count"], 0)
    return sig


def criticality(user):
    repos = safe(lambda: get(f"https://api.github.com/users/{user}/repos?per_page=100&type=owner&sort=pushed"), [])
    repos = [r for r in repos if not r.get("fork") and not r.get("archived")]
    repos = sorted(repos, key=lambda r: (r.get("stargazers_count", 0), r.get("pushed_at") or ""), reverse=True)[:6]
    best = (0.0, "")
    for r in repos:
        sc = safe(lambda: pike(repo_signals(r["full_name"], r)), 0.0)
        if sc > best[0]:
            best = (sc, r["name"])
    return best


FOUNDATIONS = {"python", "pypa", "rust-lang", "nodejs", "openjs-foundation", "apache", "kubernetes", "cncf", "django",
               "rails", "golang", "denoland", "llvm", "gcc-mirror", "numpy", "scipy", "pandas-dev", "jupyter",
               "eclipse", "linuxfoundation", "openssf", "ruby", "php", "dotnet", "JuliaLang", "nixos", "debian",
               "gnome", "kde", "mozilla", "w3c", "tc39", "webassembly", "pytorch", "tensorflow", "envoyproxy",
               "prometheus", "grafana", "helm", "istio", "etcd-io", "containerd", "opencontainers"}


def foundation_orgs(user):
    orgs = safe(lambda: get(f"https://api.github.com/users/{user}/orgs?per_page=100"), [])
    low = {f.lower() for f in FOUNDATIONS}
    return [o["login"] for o in orgs if o["login"].lower() in low]


def repo_dependents(user):
    repos = safe(lambda: get(f"https://api.github.com/users/{user}/repos?per_page=100&type=owner&sort=pushed"), [])
    repos = sorted((r for r in repos if not r.get("fork")), key=lambda r: r.get("stargazers_count", 0), reverse=True)[:6]
    total = 0
    for r in repos:
        html = safe(lambda: get(f"https://github.com/{r['full_name']}/network/dependents", token=False, raw=True).decode("utf-8", "replace"), "")
        mm = re.search(r"([\d,]+)\s*\n?\s*Repositor(?:y|ies)\s*</a>", html)
        if mm:
            total += int(mm.group(1).replace(",", ""))
    return total


def main():
    user = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else "tree.json"
    extra = [e for a in sys.argv[3:] for e in a.split(",") if e]
    m = measure(user, extra)
    m["user"] = user
    m["generated"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump(m, f)
    print(json.dumps({k: v for k, v in m.items() if k != "seeds"}))


if __name__ == "__main__":
    main()
